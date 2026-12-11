<script setup>
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  Camera, MapPin, ShieldAlert, CheckCircle2, Bell, Navigation, ClipboardCheck, Send, Users, ArrowUpRight, RefreshCw
} from 'lucide-vue-next'
import AppShell from '../components/AppShell.vue'
import AppSelect from '../components/AppSelect.vue'
import EvidencePhoto from '../components/EvidencePhoto.vue'
import CcLeaderPicker from '../components/CcLeaderPicker.vue'
import {
  store, COMMUNITIES, EVENT_CATEGORIES, FALLBACK_SUBTYPE_LABEL, getCurrentRole, getEffectiveCommunity,
  getDefaultCcForEvent, resolveRuleCcLabels, matchEventRule,
  addAuditLog, showToast, nowStr
} from '../store/appStore'
import { buildScenePhoto } from '../utils/sampleImages'

const router = useRouter()
const role = computed(() => getCurrentRole())
const scope = computed(() => getEffectiveCommunity())

const mTab = ref('todo') // todo | report | verify | patrol
const todoSubTab = ref('active') // active | selfClosed
const checkedIn = ref(true)
const sensitiveAlertOpen = ref(false)

const defaultComm = scope.value !== '全街道' ? scope.value : '德馨社区'

function getSubTypeOptionsForCat(cat) {
  const specifics = store.eventRules
    .filter((r) => r.category === cat && !r.isFallback)
    .map((r) => r.subType)
  return [...specifics, FALLBACK_SUBTYPE_LABEL]
}

// 15 秒现场直报表单（支持「自办闭环」与「无法处理·上报领导」双路径 + 事项子类 + 抄送领导）
const reportForm = ref({
  handleMode: '自办闭环', // 自办闭环 | 上报协调
  category: '安全生产',
  subType: getSubTypeOptionsForCat('安全生产')[0] || FALLBACK_SUBTYPE_LABEL,
  title: '',
  community: defaultComm,
  address: `${defaultComm} · 第一网格巡查片区（定位自动反推）`,
  description: '现场巡查发现消防通道堆放杂物，已拍照留痕并核实责任点位。',
  selfResult: '已当场联系当事人并联合小区物业清理完毕，恢复通道畅通并留存前后双图。',
  escalateTo: '街道分管领导提级督办',
  ccLeaders: getDefaultCcForEvent(defaultComm, '安全生产', '网格自报'),
  photoAttached: true
})

const subTypeOptions = computed(() => getSubTypeOptionsForCat(reportForm.value.category))

function computeRecommendedCc(comm, cat, subType) {
  const { rule } = matchEventRule(store.eventRules, { category: cat, subType, source: '网格自报' })
  if (rule?.defaultCc?.length) {
    return resolveRuleCcLabels(rule.defaultCc, comm)
  }
  return getDefaultCcForEvent(comm, cat, '网格自报')
}

function resetRecommendedCc() {
  reportForm.value.ccLeaders = computeRecommendedCc(
    reportForm.value.community,
    reportForm.value.category,
    reportForm.value.subType
  )
  showToast('已按当前社区与权责规则恢复推荐抄送名单')
}

watch(
  () => reportForm.value.category,
  (cat) => {
    const opts = getSubTypeOptionsForCat(cat)
    if (!opts.includes(reportForm.value.subType)) {
      reportForm.value.subType = opts[0] || FALLBACK_SUBTYPE_LABEL
    }
  }
)

watch(
  () => [reportForm.value.community, reportForm.value.category, reportForm.value.subType],
  ([comm, cat, sub]) => {
    reportForm.value.address = `${comm} · 重点巡查片区（定位自动反推）`
    reportForm.value.ccLeaders = computeRecommendedCc(comm, cat, sub)
  }
)

// 走访核验记录（R46）
const visitChange = ref('居住状态无变化')
const visitNote = ref('入户探访独居长者王秀兰，身体状况良好，燃气烟感正常在线。')

// 退回工单补报（R47）
const supplementNote = ref('已补核涉及业主联系方式并联动小区物业上门送达整改告知书。')

const myReturnedEvents = computed(() =>
  store.events.filter((e) => e.stage === '待补充' && (scope.value === '全街道' || e.community === scope.value))
)
const myActiveEvents = computed(() =>
  store.events.filter((e) => e.stage !== '已办结' && (scope.value === '全街道' || e.community === scope.value))
)
const mySelfClosedEvents = computed(() =>
  store.events.filter((e) => e.handleMode === '自办闭环' && (scope.value === '全街道' || e.community === scope.value))
)
const currentPatrol = computed(() =>
  store.patrolRecords.find((p) => p.staff === role.value.userName) ||
  store.patrolRecords.find((p) => scope.value === '全街道' || p.community === scope.value) ||
  store.patrolRecords[0]
)
const myPendingSupervise = computed(() =>
  store.patrolRecords.find(
    (p) =>
      p.superviseStatus === '已发督办' &&
      (role.value.scope === '全街道' || p.staff === role.value.userName || p.community === scope.value)
  )
)

const matchedRuleResult = computed(() =>
  matchEventRule(store.eventRules, {
    category: reportForm.value.category,
    subType: reportForm.value.subType,
    source: '网格自报'
  })
)
const matchedRuleTip = computed(() => matchedRuleResult.value.rule || store.eventRules[0])

function submitMobileReport() {
  const isSelf = reportForm.value.handleMode === '自办闭环'
  const title = reportForm.value.title.trim() || (isSelf
    ? `${reportForm.value.community}${reportForm.value.category}现场劝改自办闭环`
    : `${reportForm.value.community}${reportForm.value.category}上报协调处置`)
  const targetComm = COMMUNITIES.find((c) => c.name === reportForm.value.community) || COMMUNITIES[0]
  const ccList = [...reportForm.value.ccLeaders]
  const stamp = nowStr()
  const ccNote = ccList.length ? `，同步抄送：${ccList.join('、')}` : ''

  const newEv = {
    id: 'ev-m-' + Date.now(),
    title,
    category: reportForm.value.category,
    subType: reportForm.value.subType || FALLBACK_SUBTYPE_LABEL,
    community: targetComm.name,
    grid: '第一网格',
    address: reportForm.value.address,
    lat: +(targetComm.center[0] + (Math.random() - 0.5) * 0.002).toFixed(5),
    lng: +(targetComm.center[1] + (Math.random() - 0.5) * 0.002).toFixed(5),
    reporter: role.value.userName,
    owner: isSelf ? '网格员现场自办闭环' : '待分派',
    stage: isSelf ? '已办结' : '待受理',
    source: '网格自报',
    hotlineNo: '',
    handleMode: reportForm.value.handleMode,
    escalateTo: isSelf ? '' : reportForm.value.escalateTo,
    ccLeaders: ccList,
    urgency: isSelf ? '一般' : matchedRuleTip.value.urgency || '紧急',
    deadlineHours: matchedRuleTip.value.deadlineHours,
    elapsedHours: isSelf ? 0.5 : 0.1,
    createdAt: stamp,
    description: isSelf
      ? `${reportForm.value.description}【现场处置结果】${reportForm.value.selfResult}`
      : `${reportForm.value.description}【申请协调】现场超出网格员单人处置权限，提请「${reportForm.value.escalateTo}」。`,
    beforePhoto: buildScenePhoto({ scene: 'before', title, location: reportForm.value.address, time: stamp, person: `掌上网格 ${role.value.userName}` }),
    afterPhoto: isSelf
      ? buildScenePhoto({ scene: 'after', title: `自办闭环：${title}`, location: reportForm.value.address, time: stamp, person: `网格员 ${role.value.userName}` })
      : '',
    returnReason: '',
    reminded: false,
    history: isSelf
      ? [
          {
            node: '网格员现场自办闭环',
            operator: `${role.value.userName}（政务微信端）`,
            detail: `${reportForm.value.selfResult}；已上传处理前后水印对比照直接归档${ccNote}`,
            time: stamp
          }
        ]
      : [
          {
            node: '掌上网格上报领导协调',
            operator: `${role.value.userName}（政务微信端）`,
            detail: `无法现场单人处置，已上报「${reportForm.value.escalateTo}」；${matchedRuleResult.value.matchLabel}，建议派单：${matchedRuleTip.value.dispatchOwner}${ccNote}`,
            time: stamp
          }
        ]
  }
  store.events.unshift(newEv)
  if (isSelf) {
    addAuditLog(`网格员 ${role.value.userName} 完成「${title}」现场自办闭环${ccList.length ? `并抄送 ${ccList.length} 位领导` : ''}`, '自办闭环')
    showToast(`自办闭环提交成功！已计入月度自办工作量${ccList.length ? `，并抄送 ${ccList.length} 位领导知晓` : ''}`)
    todoSubTab.value = 'selfClosed'
  } else {
    addAuditLog(`网格员 ${role.value.userName} 上报协调「${title}」至${reportForm.value.escalateTo}${ccList.length ? `，抄送 ${ccList.length} 位领导` : ''}`, '上报协调')
    showToast(`已上报领导协调！研判台、驾驶舱与领导「抄送知晓」已实时同步`)
    todoSubTab.value = 'active'
  }
  reportForm.value.title = ''
  mTab.value = 'todo'
}

function submitSupplement(ev) {
  ev.stage = '待受理'
  ev.returnReason = ''
  ev.history.push({
    node: '掌上网格补充材料回传',
    operator: `${role.value.userName}（政务微信端）`,
    detail: supplementNote.value,
    time: nowStr()
  })
  addAuditLog(`掌上网格补报退回工单「${ev.title}」`, '重入受理')
  showToast('补充材料与现场照已回传社区综治端')
}

function submitVisitLog() {
  const room = store.buildingProfiles.residential.rooms['一单元-301']
  if (room) {
    room.lastVerify = nowStr().slice(0, 10)
    if (visitChange.value === '房屋转为空置') {
      room.status = '空置'
      room.peopleCount = 0
    } else if (visitChange.value === '新迁入流动租户') {
      room.status = '出租'
      room.peopleCount = Math.max(room.peopleCount || 0, 2)
    }
    room.careLogs.unshift({
      time: nowStr(),
      operator: `${role.value.userName}（掌上网格）`,
      action: `入户走访核验：${visitChange.value}`,
      reason: visitNote.value
    })
  }
  addAuditLog(`掌上网格登记 ${store.buildingProfiles.residential.buildingName} 301 室入户走访核验记录`, '台账同步')
  showToast('入户走访与房态变更已同步至楼栋一户一档')
}

function triggerSensitiveIntercept() {
  sensitiveAlertOpen.value = true
  addAuditLog('移动端尝试查阅居民完整身份证号及高敏档案，触发安全边界拦截引导至授权电脑端', '合规拦截')
}

const MOBILE_GPS_POINTS = [
  { place: '金辰云河赋东门消防通道', task: '通道畅通巡检并拍照留痕', dLat: 0.0007, dLng: 0.0009 },
  { place: '崇德公馆沿街九小商铺带', task: '燃气报警器抽检复核', dLat: -0.0005, dLng: 0.0011 },
  { place: '德馨北路非机动车充电棚', task: '飞线充电隐患排查', dLat: 0.0009, dLng: -0.0006 },
  { place: '社区党群便民驿站周边', task: '网格必到点实时打卡', dLat: -0.0004, dLng: -0.0008 }
]
const gpsStepCounter = ref(0)

const gpsEnabled = computed(() => currentPatrol.value?.locationPermission !== false)
const latestTrackPt = computed(() => {
  const tr = currentPatrol.value?.track || []
  return tr[tr.length - 1] || null
})

function toggleGpsPermission() {
  const pt = currentPatrol.value
  if (!pt) return
  pt.locationPermission = pt.locationPermission === false
  addAuditLog(
    `${pt.staff} 在掌上网格 APP ${pt.locationPermission ? '开启' : '关闭'}实时定位权限`,
    pt.locationPermission ? '定位已授权' : '定位已暂停'
  )
  showToast(pt.locationPermission ? '已授权 APP 实时定位权限，后台轨迹实时接收已恢复' : '已关闭 APP 定位权限，后台将暂停接收实时定位')
}

function doPatrolCheckin() {
  const pt = currentPatrol.value
  if (!pt) return
  if (pt.locationPermission === false) {
    showToast('请先开启掌上网格 APP 定位权限后再执行定位签到')
    return
  }
  checkedIn.value = true
  const basePt = pt.track[pt.track.length - 1] || { lat: 37.458, lng: 116.342 }
  const tpl = MOBILE_GPS_POINTS[gpsStepCounter.value % MOBILE_GPS_POINTS.length]
  gpsStepCounter.value += 1
  const nowHm = nowStr().slice(11)
  const nextLat = +(basePt.lat + tpl.dLat).toFixed(5)
  const nextLng = +(basePt.lng + tpl.dLng).toFixed(5)
  pt.km = +(pt.km + 0.4).toFixed(1)
  pt.signInTime = pt.signInTime || nowHm
  pt.mustPointsDone = Math.min(pt.mustPointsTotal || 8, (pt.mustPointsDone || 0) + 1)
  pt.track.push({
    lat: nextLat,
    lng: nextLng,
    time: nowHm,
    endTime: nowHm,
    stayMinutes: 4,
    place: `${pt.community} · ${tpl.place}`,
    note: `掌上 APP 实时定位上报：${tpl.place}（${nextLat}, ${nextLng}）`,
    task: tpl.task,
    isCheckpoint: true
  })
  addAuditLog(`${pt.staff} 通过掌上 APP 上报实时定位点「${tpl.place}」（${nextLat}, ${nextLng}）`, '轨迹同步')
  showToast(`实时定位已上报至「${tpl.place}」，后台轨迹地图与分时段明细已同步更新`)
}

function replyPatrolSupervise(pt) {
  pt.superviseStatus = '已回传待认'
  pt.staffReply = '现场协助处理楼道漏水邻里协商，已附现场调解照片回传。'
  addAuditLog(`网格员 ${pt.staff} 通过掌上端回传停留异常核查说明与现场照`, '督办回传')
  showToast('核查说明与现场照片已回传街道巡查督办台')
}
</script>

<template>
  <AppShell title="掌上网格协同" subtitle="政务微信现场作业端与街道指挥中枢实时回执">
    <div class="mobile-showcase">
      <!-- 左侧：完整沿用原版 44px 圆角掌上网格真机外壳（R44-R48） -->
      <section class="staff-device" aria-label="掌上网格政务微信端">
        <div class="staff-header">
          <div>
            <h2>掌上网格</h2>
            <small>{{ role.userName }} · {{ scope }}第一网格 · {{ checkedIn ? '巡查在岗' : '未签到' }}</small>
          </div>
          <span class="tag st-ok">已接入</span>
        </div>

        <div class="location-line" :class="{ 'is-off': !gpsEnabled }">
          <span class="loc-text">
            <MapPin :size="12" />
            <template v-if="gpsEnabled">
              定位已授权 · {{ latestTrackPt?.place || `${scope}巡查片区` }}（±5m）
            </template>
            <template v-else>
              APP 定位权限未开启 · 后台暂停接收轨迹
            </template>
          </span>
          <button type="button" class="loc-perm-btn" @click="toggleGpsPermission">
            {{ gpsEnabled ? '关闭权限' : '授权开启' }}
          </button>
        </div>

        <div class="staff-body">
          <!-- Tab 1: 待办与退回红条置顶（R44/R47） -->
          <template v-if="mTab === 'todo'">
            <div v-for="ev in myReturnedEvents" :key="ev.id" class="m-return-bar">
              <div class="mrb-head"><strong>【退回补充】{{ ev.title }}</strong></div>
              <small>退回意见：{{ ev.returnReason }}</small>
              <textarea v-model="supplementNote" class="field-textarea" rows="2" style="margin: 6px 0"></textarea>
              <button type="button" class="btn sm bad-soft" style="width: 100%" @click="submitSupplement(ev)">
                一键补传材料与清晰现场照
              </button>
            </div>

            <div class="m-seg-switch">
              <button type="button" :class="{ active: todoSubTab === 'active' }" @click="todoSubTab = 'active'">
                在办跟踪 ({{ myActiveEvents.length }})
              </button>
              <button type="button" :class="{ active: todoSubTab === 'selfClosed' }" @click="todoSubTab = 'selfClosed'">
                自办闭环 ({{ mySelfClosedEvents.length }})
              </button>
            </div>

            <template v-if="todoSubTab === 'active'">
              <div v-for="ev in myActiveEvents.slice(0, 5)" :key="ev.id" class="m-card">
                <div class="mc-top">
                  <div style="display: flex; gap: 4px; align-items: center; flex-wrap: wrap">
                    <span class="tag st-warn">{{ ev.stage }}</span>
                    <span v-if="ev.source === '12345热线'" class="tag st-run">12345</span>
                  </div>
                  <span class="num" style="font-size: 11px; color: var(--ink-soft)">{{ ev.createdAt.slice(5) }}</span>
                </div>
                <strong>{{ ev.title }}</strong>
                <small>{{ ev.community }} · 责任方：{{ ev.owner }}</small>
                <div v-if="ev.ccLeaders?.length" class="m-cc-line">
                  <Users :size="11" /> 已抄送：{{ ev.ccLeaders.map((l) => l.split('（')[0]).join('、') }}
                </div>
              </div>
            </template>

            <template v-else>
              <div v-for="ev in mySelfClosedEvents.slice(0, 5)" :key="ev.id" class="m-card">
                <div class="mc-top">
                  <span class="tag st-ok">自办闭环</span>
                  <span class="num" style="font-size: 11px; color: var(--ink-soft)">{{ ev.createdAt.slice(5) }}</span>
                </div>
                <strong>{{ ev.title }}</strong>
                <small>{{ ev.community }} · 网格员 {{ ev.reporter }} 现场处理归档</small>
                <div v-if="ev.ccLeaders?.length" class="m-cc-line">
                  <Users :size="11" /> 已抄送：{{ ev.ccLeaders.map((l) => l.split('（')[0]).join('、') }}
                </div>
              </div>
              <div v-if="!mySelfClosedEvents.length" class="m-card" style="text-align: center; color: var(--ink-soft)">
                暂无自办闭环记录，可点击底部「快报」现场自办归档
              </div>
            </template>
          </template>

          <!-- Tab 2: 现场处置双路径快报（自行处理闭环 vs 无法处理上报领导 + 抄送领导） -->
          <form v-else-if="mTab === 'report'" class="m-form" @submit.prevent="submitMobileReport">
            <div class="m-sec-title">第一步：选择现场处置方式</div>
            <div class="m-mode-grid">
              <button
                type="button"
                class="m-mode-btn is-self"
                :class="{ active: reportForm.handleMode === '自办闭环' }"
                @click="reportForm.handleMode = '自办闭环'"
              >
                <CheckCircle2 :size="15" />
                <div>
                  <strong>自行处理并闭环</strong>
                  <small>现场已解决 · 双图归档</small>
                </div>
              </button>
              <button
                type="button"
                class="m-mode-btn is-up"
                :class="{ active: reportForm.handleMode === '上报协调' }"
                @click="reportForm.handleMode = '上报协调'"
              >
                <ArrowUpRight :size="15" />
                <div>
                  <strong>无法处理·上报领导</strong>
                  <small>提请派单 · 跨部门协调</small>
                </div>
              </button>
            </div>

            <div class="m-sec-title">第二步：事件条线、子类与所属社区</div>
            <div class="cat-4grid">
              <button
                v-for="cat in EVENT_CATEGORIES"
                :key="cat"
                type="button"
                class="cat-btn"
                :class="{ active: reportForm.category === cat }"
                @click="reportForm.category = cat"
              >
                {{ cat }}
              </button>
            </div>

            <div class="form-field">
              <label>事项子类（关联权责自动分拨）</label>
              <AppSelect v-model="reportForm.subType" :options="subTypeOptions" />
            </div>

            <div class="form-field">
              <label>所属社区</label>
              <AppSelect v-model="reportForm.community" :options="COMMUNITIES.map((c) => c.name)" />
            </div>
            <div class="form-field">
              <label>现场问题简述</label>
              <input v-model="reportForm.title" class="field-input" :placeholder="reportForm.handleMode === '自办闭环' ? '如：单元门口电动车占道已现场挪移清理' : '如：商铺燃气管道老化需应急办联动整改'" />
            </div>

            <template v-if="reportForm.handleMode === '自办闭环'">
              <div class="form-field">
                <label>现场自行处理结果说明</label>
                <textarea v-model="reportForm.selfResult" class="field-textarea" rows="2"></textarea>
              </div>
              <div class="m-photo-preview">
                <div class="m-photo-head">
                  <Camera :size="14" />
                  <span>自办闭环前后双图水印照已就绪</span>
                </div>
                <div class="m-dual-photos">
                  <EvidencePhoto
                    :src="buildScenePhoto({ scene: 'before', title: reportForm.title || reportForm.category })"
                    :title="reportForm.title || '处理前现场照'"
                    tone="before"
                    :location="reportForm.address"
                    :time="nowStr()"
                    :person="`网格员 ${role.userName}`"
                    :compact="true"
                  />
                  <EvidencePhoto
                    :src="buildScenePhoto({ scene: 'after', title: `已闭环：${reportForm.title || reportForm.category}` })"
                    :title="'处理后验收照'"
                    tone="after"
                    :location="reportForm.address"
                    :time="nowStr()"
                    :person="`网格员 ${role.userName}`"
                    :compact="true"
                  />
                </div>
              </div>
            </template>

            <template v-else>
              <div class="form-field">
                <label>无法自行处理 · 上报协调层级</label>
                <AppSelect
                  v-model="reportForm.escalateTo"
                  :options="['社区书记现场协调', '街道网格办统筹派单', '街道分管领导提级督办']"
                />
              </div>
              <div class="m-auto-tip">
                <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 3px; flex-wrap: wrap">
                  <span class="tag" :class="matchedRuleResult.matchType === 'exact' ? 'st-ok' : 'st-warn'">
                    {{ matchedRuleResult.matchLabel }}
                  </span>
                  <span>时限 {{ matchedRuleTip.deadlineHours }} 小时</span>
                </div>
                预计自动派单：<strong>{{ matchedRuleTip.dispatchOwner }}</strong>
              </div>
              <div class="m-photo-preview">
                <div class="m-photo-head">
                  <Camera :size="14" />
                  <span>现场水印照已就绪（自动压印位置与时间）</span>
                </div>
                <EvidencePhoto
                  :src="buildScenePhoto({ scene: 'before', title: reportForm.title || reportForm.category })"
                  :title="reportForm.title || '现场排查隐患照'"
                  tone="before"
                  :location="reportForm.address"
                  :time="nowStr()"
                  :person="`掌上网格 ${role.userName}`"
                  :compact="true"
                />
              </div>
            </template>

            <!-- 第三步：按岗位筛选人员库选择抄送领导 -->
            <div class="m-sec-title">第三步：按岗位筛选并选择抄送领导</div>
            <CcLeaderPicker
              v-model="reportForm.ccLeaders"
              mode="multi"
              :compact="true"
              :community="reportForm.community"
              :show-reset-default="true"
              @reset-default="resetRecommendedCc"
            />

            <button type="submit" class="btn" :class="reportForm.handleMode === '自办闭环' ? 'ok' : 'primary'" style="width: 100%">
              <component :is="reportForm.handleMode === '自办闭环' ? CheckCircle2 : Send" :size="14" />
              <span>{{ reportForm.handleMode === '自办闭环' ? '提交自办闭环并抄送领导' : '上报领导协调并同步抄送' }}</span>
            </button>
          </form>

          <!-- Tab 3: 入户走访与敏感信息合规边界拦截（R46） -->
          <div v-else-if="mTab === 'verify'" class="m-form">
            <div class="m-card">
              <div class="mc-top"><strong>{{ store.buildingProfiles.residential.buildingName }} 301 室 · 王秀兰</strong><span class="tag st-warn">独居高龄</span></div>
              <small>基础信息已由共享库自动预填免填，入户仅勾选变化项</small>
            </div>
            <div class="form-field">
              <label>本次核验变化情况</label>
              <AppSelect
                v-model="visitChange"
                :options="['居住状态无变化', '新迁入流动租户', '沿街商铺更换经营者', '房屋转为空置']"
              />
            </div>
            <div class="form-field">
              <label>巡查走访记录</label>
              <textarea v-model="visitNote" class="field-textarea" rows="2"></textarea>
            </div>
            <button type="button" class="btn ok" style="width: 100%" @click="submitVisitLog">
              <ClipboardCheck :size="14" /> 提交入户走访核验
            </button>

            <button type="button" class="btn bad-soft sm" style="width: 100%; margin-top: 4px" @click="triggerSensitiveIntercept">
              <ShieldAlert :size="14" /> 尝试查看/修改居民完整身份证与高敏档案
            </button>

            <div v-if="sensitiveAlertOpen" class="m-return-bar">
              <strong>政务数据安全边界拦截：</strong>
              <small>该项涉及居民高敏个人隐私，依据长河街道分级授权规范，移动端仅展示脱敏摘要，请前往社区综治中心授权电脑端办理。</small>
            </div>
          </div>

          <!-- Tab 4: 巡查签到、APP 定位权限与实时轨迹上报 -->
          <div v-else class="m-form">
            <div class="m-card m-gps-perm-card">
              <div class="mc-top">
                <strong>APP 实时定位权限</strong>
                <span class="tag" :class="gpsEnabled ? 'st-ok' : 'st-bad'">{{ gpsEnabled ? '高精度已授权' : '未授权定位' }}</span>
              </div>
              <small v-if="gpsEnabled && latestTrackPt">
                最新回传：{{ latestTrackPt.time }} · {{ latestTrackPt.place }}（{{ latestTrackPt.lat }}, {{ latestTrackPt.lng }}）
              </small>
              <small v-else>关闭定位后后台无法实时追踪轨迹与停留时长，请确保在岗期间保持授权。</small>
              <div style="display: flex; gap: 6px; margin-top: 8px">
                <button type="button" class="btn sm" style="flex: 1" @click="toggleGpsPermission">
                  {{ gpsEnabled ? '模拟关闭定位权限' : '一键授权定位权限' }}
                </button>
                <button type="button" class="btn sm primary" style="flex: 1" :disabled="!gpsEnabled" @click="doPatrolCheckin">
                  <RefreshCw :size="12" /> 刷新定位上报
                </button>
              </div>
            </div>

            <div class="m-card" style="text-align: center; padding: 14px">
              <button type="button" class="checkin-circle" :class="{ 'is-disabled': !gpsEnabled }" @click="doPatrolCheckin">
                <Navigation :size="22" />
                <strong>巡查打卡</strong>
                <small>{{ gpsEnabled ? '实时上报轨迹点' : '请先授权定位' }}</small>
              </button>
              <div style="margin-top: 10px; font-size: 12px; color: var(--ink-muted)">
                今日里程 <b class="num">{{ currentPatrol?.km ?? 0 }} 公里</b> · 必到点 <b class="num">{{ currentPatrol?.mustPointsDone ?? 0 }}/{{ currentPatrol?.mustPointsTotal ?? 8 }}</b> · 轨迹点 <b class="num">{{ currentPatrol?.track?.length ?? 0 }} 个</b>
              </div>
            </div>

            <div class="m-card">
              <div class="mc-top">
                <strong>今日已回传实时轨迹（最近 3 条）</strong>
                <button type="button" class="btn sm" style="height: 22px; font-size: 11px; padding: 0 7px" @click="router.push({ path: '/grid', query: { tab: 'patrol' } })">
                  后台回放 ›
                </button>
              </div>
              <div class="m-track-mini">
                <div v-for="(tp, idx) in (currentPatrol?.track || []).slice(-3).reverse()" :key="idx" class="mtm-row">
                  <span class="num mtm-time">{{ tp.time }}</span>
                  <div class="mtm-info">
                    <b>{{ tp.place || tp.note }}</b>
                    <small>{{ tp.task || tp.note }} · 停留 {{ tp.stayMinutes || 5 }} 分钟</small>
                  </div>
                </div>
              </div>
            </div>

            <div v-if="myPendingSupervise" class="m-return-bar">
              <strong><Bell :size="13" /> 收到街道停留超时核查督办单</strong>
              <small>{{ myPendingSupervise.superviseNote }}</small>
              <button type="button" class="btn sm primary" style="width: 100%; margin-top: 6px" @click="replyPatrolSupervise(myPendingSupervise)">
                上传现场调解照并回传核查说明
              </button>
            </div>
          </div>
        </div>

        <nav class="staff-bottom-nav" aria-label="移动端导航">
          <button type="button" :class="{ active: mTab === 'todo' }" @click="mTab = 'todo'">待办 ({{ myActiveEvents.length }})</button>
          <button type="button" :class="{ active: mTab === 'report' }" @click="mTab = 'report'">快报</button>
          <button type="button" :class="{ active: mTab === 'verify' }" @click="mTab = 'verify'">走访核验</button>
          <button type="button" :class="{ active: mTab === 'patrol' }" @click="mTab = 'patrol'">巡查签到</button>
        </nav>
      </section>

      <!-- 右侧：端云同屏实时回执监控台 -->
      <div style="display: flex; flex-direction: column; gap: 14px">
        <section class="panel">
          <div class="panel-head">
            <h2>街道指挥中枢 · 端云实时同步监控台</h2>
            <span class="tag st-ok">政务移动接入区实时在线</span>
          </div>
          <div class="panel-body">
            <p style="margin: 0 0 12px; color: var(--ink-muted); font-size: 13px">
              在左侧掌上网格发起任意 15 秒现场直报、补传退回材料、登记入户走访或巡查打卡，右侧街道后台、事件研判台与综合治理驾驶舱将实时落库刷新。
            </p>
            <div style="display: flex; gap: 8px; flex-wrap: wrap">
              <button v-if="role.allowedRoutes.includes('/grid')" type="button" class="btn sm primary" @click="router.push('/grid')">前往事件办理中心验收 ›</button>
              <button v-if="role.allowedRoutes.includes('/cockpit')" type="button" class="btn sm" @click="router.push('/cockpit')">前往驾驶舱大屏查看 ›</button>
              <button v-if="role.allowedRoutes.includes('/xinchuang')" type="button" class="btn sm" @click="router.push('/xinchuang')">查看安全审计留痕 ›</button>
            </div>
          </div>
        </section>

        <section class="panel" style="flex: 1; display: flex; flex-direction: column">
          <div class="panel-head">
            <h2>实时端云双向作业回执流水</h2>
            <span class="num">{{ store.xinchuang.auditLogs.length }} 条</span>
          </div>
          <div class="table-wrapper" tabindex="0" role="region" aria-label="端云实时同步日志">
            <table class="data-table">
              <thead>
                <tr>
                  <th scope="col">同步时间</th>
                  <th scope="col">经办人</th>
                  <th scope="col">端云同步动态</th>
                  <th scope="col">结果</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(lg, idx) in store.xinchuang.auditLogs.slice(0, 10)" :key="idx">
                  <th scope="row" class="num">{{ lg.time.slice(5) }}</th>
                  <td>{{ lg.operator }}</td>
                  <td>{{ lg.action }}</td>
                  <td><span class="tag" :class="lg.result.includes('拦截') ? 'st-bad' : 'st-ok'">{{ lg.result }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  </AppShell>
</template>

<style scoped>
.mobile-2col {
  display: grid;
  grid-template-columns: 380px minmax(0, 1fr);
  gap: 18px;
  align-items: stretch;
}

@media (max-width: 1024px) {
  .mobile-2col { grid-template-columns: 1fr; }
}

.phone-frame {
  border: 6px solid #1e293b;
  border-radius: 26px;
  background: var(--canvas);
  overflow: hidden;
  box-shadow: var(--shadow-lg);
  display: flex;
  flex-direction: column;
  height: 640px;
}

.pf-top {
  background: var(--brand);
  color: #ffffff;
  padding: 14px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.pf-top strong { display: block; font-size: 14px; }
.pf-top small { display: block; font-size: 11px; color: var(--cta-sub); margin-top: 2px; }

.pf-gps {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  background: var(--primary-soft);
  color: var(--brand-text);
  font-size: 11.5px;
  font-weight: 600;
  border-bottom: 1px solid var(--line);
}

.pf-body {
  flex: 1;
  overflow: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.m-return-bar {
  padding: 10px 12px;
  border-radius: var(--r-sm);
  background: var(--status-bad-soft);
  border: 1px solid var(--status-bad);
  color: var(--status-bad);
  font-size: 12px;
}

.m-return-bar small {
  display: block;
  margin-top: 3px;
  color: var(--status-bad);
}

.m-sec-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-muted);
}

.m-card {
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--surface);
  border: 1px solid var(--line);
}

.mc-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 4px;
}

.m-card strong { display: block; font-size: 13px; margin-bottom: 3px; }
.m-card small { font-size: 11.5px; color: var(--ink-soft); }

.m-form {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  min-width: 0;
  max-width: 100%;
}

.m-form > * {
  min-width: 0;
  max-width: 100%;
}

.m-seg-switch {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  padding: 3px;
  border-radius: 8px;
  background: var(--surface-2, #f1f5f9);
  border: 1px solid var(--line);
}

.m-seg-switch button {
  height: 30px;
  border: none;
  border-radius: 6px;
  background: transparent;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-muted);
  cursor: pointer;
}

.m-seg-switch button.active {
  background: var(--surface);
  color: var(--brand);
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
}

.m-mode-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.m-mode-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 8px 7px;
  border-radius: 8px;
  border: 1.5px solid var(--line-strong);
  background: var(--surface);
  text-align: left;
  cursor: pointer;
  color: var(--ink-muted);
  transition: all 0.16s ease;
}

.m-mode-btn > svg {
  flex: 0 0 auto;
}

.m-mode-btn > div {
  min-width: 0;
  flex: 1;
}

.m-mode-btn strong {
  display: block;
  font-size: 11.5px;
  line-height: 1.25;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.m-mode-btn small {
  display: block;
  font-size: 10px;
  color: var(--ink-soft);
  margin-top: 2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.m-mode-btn.is-self.active {
  border-color: var(--ok, #16a34a);
  background: var(--ok-soft, #ecfdf5);
  color: var(--ok, #16a34a);
}

.m-mode-btn.is-self.active strong {
  color: var(--ok, #16a34a);
}

.m-mode-btn.is-up.active {
  border-color: var(--brand);
  background: var(--brand-soft);
  color: var(--brand);
}

.m-mode-btn.is-up.active strong {
  color: var(--brand);
}

.m-dual-photos {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  padding: 6px;
}

.m-cc-box {
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--surface);
}

.m-cc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--ink-muted);
  margin-bottom: 6px;
}

.m-cc-head span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.m-cc-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.m-cc-chip {
  padding: 3px 8px;
  border-radius: 999px;
  border: 1px solid var(--line-strong);
  background: var(--surface-2, #f8fafc);
  color: var(--ink-muted);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.14s ease;
}

.m-cc-chip.active {
  border-color: var(--brand);
  background: var(--brand);
  color: #ffffff;
}

.m-cc-line {
  margin-top: 5px;
  padding-top: 4px;
  border-top: 1px dashed var(--line);
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: var(--brand);
  font-weight: 600;
}

.cat-4grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.cat-btn {
  height: 36px;
  border-radius: 6px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  font-weight: 600;
  font-size: 13px;
}

.cat-btn.active {
  background: var(--brand-2);
  border-color: var(--brand-2);
  color: #ffffff;
}

.m-auto-tip {
  padding: 8px 10px;
  border-radius: 6px;
  background: var(--brand-soft);
  color: var(--brand);
  font-size: 12px;
}

.m-photo-preview {
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid var(--line);
  background: var(--surface);
}

.m-photo-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  background: var(--ok-soft);
  color: var(--ok);
  font-size: 11.5px;
  font-weight: 600;
  border-bottom: 1px solid var(--line);
}

.checkin-circle {
  width: 112px;
  height: 112px;
  border-radius: 50%;
  border: 4px solid #bbf7d0;
  background: var(--ok);
  color: #ffffff;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
}

.checkin-circle strong { font-size: 14px; color: #ffffff; margin-bottom: 0; }
.checkin-circle small { font-size: 11px; color: rgba(255, 255, 255, 0.94); }

.checkin-circle.is-disabled {
  background: var(--ink-soft);
  border-color: var(--line-strong);
  opacity: 0.72;
  cursor: not-allowed;
}

.location-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.location-line.is-off {
  background: var(--status-bad-soft) !important;
  color: var(--status-bad) !important;
}

.loc-text {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.loc-perm-btn {
  flex: 0 0 auto;
  border: 1px solid currentColor;
  background: transparent;
  color: inherit;
  border-radius: 999px;
  padding: 1px 8px;
  font-size: 10.5px;
  font-weight: 700;
  cursor: pointer;
}

.m-track-mini {
  display: grid;
  gap: 6px;
  margin-top: 6px;
}

.mtm-row {
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr);
  gap: 6px;
  padding: 5px 6px;
  border-radius: 6px;
  background: var(--sunken);
  font-size: 11.5px;
}

.mtm-time {
  font-weight: 700;
  color: var(--brand);
}

.mtm-info b {
  display: block;
  font-size: 11.5px;
  color: var(--ink);
}

.mtm-info small {
  display: block;
  font-size: 10.5px;
  color: var(--ink-soft);
}

.pf-nav {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  border-top: 1px solid var(--line);
  background: var(--surface);
}

.pf-nav button {
  height: 44px;
  border: none;
  background: transparent;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-muted);
}

.pf-nav button.active {
  color: var(--brand-2);
  background: var(--brand-soft);
}

@media (max-width: 640px) {
  .phone-frame {
    width: 100%;
    max-width: 100%;
    height: auto;
    min-height: 460px;
    border: var(--hair) solid var(--line-strong);
    border-radius: var(--r-card);
    box-shadow: var(--e1);
  }
  .pf-body {
    overflow: visible;
  }
  .pf-nav {
    position: sticky;
    bottom: 0;
    padding-bottom: env(safe-area-inset-bottom, 0px);
  }
}
</style>
