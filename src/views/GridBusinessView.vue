<script setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Inbox, Map, GitBranch, Navigation, BarChart3, Play, Pause,
  Square, RotateCcw, CheckCircle2, AlertTriangle, Download, Plus, Bell,
  ShieldAlert, PhoneCall, Users, Clock, Edit3, Save, Trash2, X, Printer, MapPin, List
} from 'lucide-vue-next'
import AppShell from '../components/AppShell.vue'
import AppSelect from '../components/AppSelect.vue'
import GeoMap from '../components/GeoMap.vue'
import ChangheCity3D from '../components/ChangheCity3D.vue'
import EvidencePhoto from '../components/EvidencePhoto.vue'
import CcLeaderPicker from '../components/CcLeaderPicker.vue'
import {
  store, COMMUNITIES, GRID_DUTIES, EVENT_CATEGORIES, EVENT_STAGES, FALLBACK_SUBTYPE_LABEL,
  getDutyMeta, resolveEventRecordType, getCurrentRole, getEffectiveCommunity,
  findPersonnelByCcLabel, resolveRuleCcLabels, simulate12345Intake, matchEventRule, formatStayDuration,
  addAuditLog, showToast, nowStr
} from '../store/appStore'
import { exportRealCsv } from '../utils/exportFile'
import { buildScenePhoto } from '../utils/sampleImages'

const route = useRoute()
const router = useRouter()
const role = computed(() => getCurrentRole())
const scope = computed(() => getEffectiveCommunity())

const GRID_TABS = new Set(['triage', 'rules', 'patrol', 'analysis'])
function resolveGridTab(t) {
  const val = String(t || 'triage')
  if (val === 'onemap' || val === 'building') return 'triage'
  return GRID_TABS.has(val) ? val : 'triage'
}

const activeTab = ref(resolveGridTab(route.query.tab)) // triage | rules | patrol | analysis
const triageDisplayMode = ref(route.query.tab === 'onemap' ? 'map' : 'list') // list | map
const evViewFilter = ref(String(route.query.view || '全部')) // 全部 | 12345热线 | 自办闭环 | 抄送知晓
const evCatFilter = ref(String(route.query.cat || ''))
const evStatusFilter = ref('全部')
const evKeyword = ref('')
const selectedEvId = ref(String(route.query.eventId || store.events[0]?.id || ''))
const oneMapView = ref('flat') // flat | city3d
const singleMapView = ref('city3d') // city3d | flat
const patrolMapView = ref('city3d') // city3d | flat

function toggleBoxSelect() {
  if (!boxActive.value) {
    oneMapView.value = 'flat'
    boxActive.value = true
  } else {
    boxActive.value = false
  }
}

watch(() => route.query.tab, (t) => {
  if (t === 'onemap') triageDisplayMode.value = 'map'
  const next = resolveGridTab(t)
  if (activeTab.value !== next) activeTab.value = next
})
watch(activeTab, (tab) => {
  if (route.path !== '/grid') return
  const next = resolveGridTab(tab)
  if (String(route.query.tab || '') !== next) {
    const nextQuery = { ...route.query, tab: next }
    if (next !== 'triage') {
      delete nextQuery.eventId
      delete nextQuery.cat
      delete nextQuery.view
    }
    delete nextQuery.btype
    router.replace({ path: '/grid', query: nextQuery })
  }
})
watch(() => route.query.cat, (c) => {
  evCatFilter.value = c ? String(c) : ''
})
watch(() => route.query.eventId, (id) => {
  if (id) {
    activeTab.value = 'triage'
    triageDisplayMode.value = 'list'
    evViewFilter.value = '全部'
    evCatFilter.value = ''
    evStatusFilter.value = '全部'
    evKeyword.value = ''
    selectedEvId.value = String(id)
  }
})

// ==================== 1. 事件办理中心 ====================
const returnReasonInput = ref('')
const showReturnBox = ref(false)
const showCcPicker = ref(false)
const actionNote = ref('已按权责清单核实现场坐标与责任归属，请限期整改并回传带水印验收照片。')

const scopedAllEvents = computed(() =>
  store.events.filter((e) => scope.value === '全街道' || e.community === scope.value)
)

const triageSummary = computed(() => {
  const list = scopedAllEvents.value
  const hotlineAll = list.filter((e) => e.source === '12345热线')
  const hotlineOpen = hotlineAll.filter((e) => e.stage !== '已办结')
  const hotlineWarn = hotlineOpen.filter((e) => Number(e.elapsedHours) >= Number(e.deadlineHours || 24) * 0.7)
  const selfClosed = list.filter((e) => e.handleMode === '自办闭环')
  const ccEvents = list.filter((e) => Array.isArray(e.ccLeaders) && e.ccLeaders.length > 0)
  return {
    hotlineTotal: hotlineAll.length,
    hotlineOpen: hotlineOpen.length,
    hotlineWarn: hotlineWarn.length,
    selfClosed: selfClosed.length,
    ccCount: ccEvents.length
  }
})

const visibleEvents = computed(() =>
  scopedAllEvents.value.filter((e) => {
    if (evCatFilter.value && e.category !== evCatFilter.value) return false
    if (evViewFilter.value === '12345热线' && e.source !== '12345热线') return false
    if (evViewFilter.value === '自办闭环' && e.handleMode !== '自办闭环') return false
    if (evViewFilter.value === '抄送知晓' && !(Array.isArray(e.ccLeaders) && e.ccLeaders.length > 0)) return false
    if (evStatusFilter.value === '在办') {
      if (e.stage !== '处置中' && e.stage !== '待复核') return false
    } else if (evStatusFilter.value !== '全部' && e.stage !== evStatusFilter.value) {
      return false
    }
    const kw = evKeyword.value.trim()
    if (kw && !`${e.title}${e.community}${e.address}${e.owner}${e.hotlineNo || ''}${(e.ccLeaders || []).join('')}`.includes(kw)) return false
    return true
  })
)

const activeEv = computed(() => visibleEvents.value.find((e) => e.id === selectedEvId.value) || visibleEvents.value[0] || null)

function getCcLeaderMeta(label) {
  const person = findPersonnelByCcLabel(label)
  if (!person) return null
  return `${person.postCategoryLabel} · ${person.dept}${person.phone ? ` · ${person.phone}` : ''}`
}

watch(
  () => role.value.canViewCc,
  (allowed) => {
    if (!allowed && evViewFilter.value === '抄送知晓') {
      evViewFilter.value = '全部'
    }
  }
)

function getSlaMeta(ev) {
  const deadline = Math.max(1, Number(ev.deadlineHours) || 24)
  const elapsed = Number(ev.elapsedHours) || 0
  if (ev.stage === '已办结') {
    if (ev.handleMode === '自办闭环') {
      return { text: `自办闭环 · ${elapsed}h`, cls: 'st-ok', pct: 100 }
    }
    return {
      text: ev.source === '12345热线' ? `24h内办结(${elapsed}h)` : `已办结(${elapsed}h)`,
      cls: 'st-ok',
      pct: 100
    }
  }
  const rem = +(deadline - elapsed).toFixed(1)
  const pct = Math.min(100, Math.round((elapsed / deadline) * 100))
  if (rem < 0) return { text: `已超时 ${Math.abs(rem)}h`, cls: 'st-bad', pct: 100 }
  if (pct >= 70) return { text: `临期余 ${rem}h`, cls: 'st-warn', pct }
  return { text: `余 ${rem}h`, cls: 'st-run', pct }
}

function handleSimulate12345() {
  const created = simulate12345Intake(scope.value)
  if (created) {
    evViewFilter.value = '12345热线'
    evStatusFilter.value = '全部'
    evKeyword.value = ''
    selectedEvId.value = created.id
    showReturnBox.value = false
    showCcPicker.value = false
  }
}

const canManageCc = computed(() =>
  Boolean(role.value.canViewCc && (role.value.canDispatch || role.value.canCloseEvent || role.value.canReturnEvent))
)
const canSupervisePatrol = computed(() =>
  Boolean(
    role.value.patrolViewScope !== 'none' &&
    role.value.patrolViewScope !== 'self' &&
    (role.value.canDispatch || role.value.canCloseEvent || role.value.canReturnEvent)
  )
)

function doBatchAppendCc(ev, leaderLabels) {
  if (!canManageCc.value) {
    showToast('当前岗位无追加抄送权限')
    return
  }
  if (!ev || !Array.isArray(leaderLabels) || !leaderLabels.length) return
  if (!Array.isArray(ev.ccLeaders)) ev.ccLeaders = []
  const added = leaderLabels.filter((lbl) => lbl && !ev.ccLeaders.includes(lbl))
  if (!added.length) return
  ev.ccLeaders.push(...added)
  ev.history.push({
    node: '按岗位筛选追加抄送',
    operator: `${role.value.userName}（${role.value.name}）`,
    detail: `已从人员库筛选并追加抄送至「${added.join('、')}」，同步推送领导抄送知晓列表`,
    time: nowStr()
  })
  addAuditLog(`将事件「${ev.title}」追加抄送至 ${added.join('、')}`, '抄送知晓')
  showToast(`已追加抄送 ${added.length} 位领导：${added.map((l) => l.split('（')[0]).join('、')}`)
  showCcPicker.value = false
}

function doRemoveCc(ev, leaderLabel) {
  if (!canManageCc.value) {
    showToast('当前岗位无调整抄送名单权限')
    return
  }
  if (!ev || !Array.isArray(ev.ccLeaders)) return
  const idx = ev.ccLeaders.indexOf(leaderLabel)
  if (idx < 0) return
  ev.ccLeaders.splice(idx, 1)
  ev.history.push({
    node: '调整抄送领导名单',
    operator: `${role.value.userName}（${role.value.name}）`,
    detail: `已将「${leaderLabel}」移出本事件抄送知晓名单`,
    time: nowStr()
  })
  addAuditLog(`调整事件「${ev.title}」抄送名单，移除 ${leaderLabel}`, '抄送调整')
  showToast(`已移出抄送对象「${leaderLabel.split('（')[0]}」`)
}

const matchedRuleResult = computed(() => {
  if (!activeEv.value) return { rule: null, matchType: 'fallback', matchLabel: '命中大类兜底规则' }
  return matchEventRule(store.eventRules, {
    category: activeEv.value.category,
    subType: activeEv.value.subType,
    source: activeEv.value.source
  })
})

const matchedRule = computed(() => matchedRuleResult.value.rule)

function doReturnSupplement(ev) {
  if (!returnReasonInput.value.trim()) {
    showToast('请填写退回补充或退回重办原因')
    return
  }
  const isReviewReturn = ev.stage === '待复核'
  if (isReviewReturn) {
    ev.stage = '处置中'
    ev.returned = false
  } else {
    ev.stage = '待受理'
    ev.returned = true
  }
  ev.returnReason = returnReasonInput.value.trim()
  ev.history.push({
    node: isReviewReturn ? '复核退回重办' : '受理退回补充',
    operator: `${role.value.userName}（${role.value.name}）`,
    detail: `退回意见：${ev.returnReason}`,
    time: nowStr()
  })
  addAuditLog(`退回事件「${ev.title}」：${ev.returnReason}`, isReviewReturn ? '退回重办' : '退回补充')
  showToast(isReviewReturn ? '已退回处置单位重新整改' : '已标记待补材料，网格员掌上端已即时收到提醒')
  returnReasonInput.value = ''
  showReturnBox.value = false
}

function doAcceptAndDispatch(ev) {
  if (!role.value.canDispatch && !role.value.canReturnEvent) {
    showToast('当前岗位无受理派单权限')
    return
  }
  const targetOwner = matchedRule.value?.dispatchOwner || '街道综治中心'
  ev.owner = targetOwner
  ev.deadlineHours = Number(matchedRule.value?.deadlineHours) || (ev.source === '12345热线' ? 24 : 24)
  ev.stage = '处置中'
  ev.returned = false
  ev.returnReason = ''
  const ruleCcs = resolveRuleCcLabels(matchedRule.value?.defaultCc || [], ev.community)
  if (!Array.isArray(ev.ccLeaders)) ev.ccLeaders = []
  const newlyAdded = ruleCcs.filter((c) => !ev.ccLeaders.includes(c))
  if (newlyAdded.length) ev.ccLeaders.push(...newlyAdded)
  ev.history.push({
    node: '受理并按责派单',
    operator: `${role.value.userName}（${role.value.name}）`,
    detail: `【${matchedRuleResult.value.matchLabel}：${matchedRule.value?.subType || '通用'}】自动分拨至「${targetOwner}」，办结时限 ${ev.deadlineHours} 小时${newlyAdded.length ? `，自动抄送：${newlyAdded.join('、')}` : ''} · ${actionNote.value}`,
    time: nowStr()
  })
  addAuditLog(`受理并按责派单「${ev.title}」至 ${targetOwner}（时限 ${ev.deadlineHours}h）`, '已派单')
  showToast(`已一键受理并派发至「${targetOwner}」${newlyAdded.length ? `，抄送 ${newlyAdded.length} 位领导` : ''}`)
}

function getStageStepIndex(ev) {
  if (!ev) return 0
  if (ev.stage === '已办结') return 3
  if (ev.stage === '待复核') return 2
  if (ev.stage === '处置中') return 1
  return 0
}

function doUploadRectifyPhoto(ev) {
  ev.afterPhoto = buildScenePhoto({
    scene: 'after',
    title: `${ev.title.slice(0, 12)} · 已整改验收`,
    location: ev.address,
    time: nowStr(),
    person: `${ev.owner} 经办人`
  })
  ev.stage = '待复核'
  ev.history.push({
    node: '处置完成回传凭证',
    operator: ev.owner || role.value.userName,
    detail: '已完成现场整改并回传带时间地点水印的整改后照片，提请街道复核销号',
    time: nowStr()
  })
  addAuditLog(`回传「${ev.title}」整改后水印验收照`, '待复核')
  showToast('已回传整改后水印照，请左右对比双图后复核销号')
}

function doCloseEvent(ev) {
  if (!role.value.canCloseEvent) {
    showToast('仅街道管理员具备最终复核销号权限')
    return
  }
  if (!ev.afterPhoto) {
    showToast('未上传整改后现场照片，禁止口头销号')
    return
  }
  ev.stage = '已办结'
  ev.history.push({
    node: '双图比对通过·销号归档',
    operator: `${role.value.userName}（街道管理员）`,
    detail: '整改前后水印照片核验一致，归档至长河街道独立达梦信创库',
    time: nowStr()
  })
  addAuditLog(`双图核验通过并销号归档事件「${ev.title}」`, '已办结')
  showToast('复核通过并归档办结')
}

// ==================== 2. 地图落点与框选联动（面向事件办理与双向悬停定位） ====================
const boxActive = ref(false)
const boxedComms = ref([])
const hoveredMapEvId = ref('')
const hoveredMapComm = ref('')
const mapFocusCoord = ref(null)

const catFilterSelectOptions = computed(() => [
  { value: '', label: `全部六类 (${scopedAllEvents.value.length})` },
  ...GRID_DUTIES.map((d) => ({
    value: d.name,
    label: `${d.short} (${scopedAllEvents.value.filter((e) => e.category === d.name).length})`
  }))
])

const mapAreaBaseEvents = computed(() =>
  scopedAllEvents.value.filter((e) => !boxedComms.value.length || boxedComms.value.includes(e.community))
)

const mapVisibleEvents = computed(() =>
  visibleEvents.value.filter((e) => !boxedComms.value.length || boxedComms.value.includes(e.community))
)

const mapAreaStats = computed(() => {
  const base = mapAreaBaseEvents.value
  const pending = base.filter((e) => e.stage === '待受理').length
  const processing = base.filter((e) => e.stage === '处置中' || e.stage === '待复核').length
  const hotline = base.filter((e) => e.source === '12345热线').length
  const done = base.filter((e) => e.stage === '已办结').length
  const closeRate = base.length ? Math.round((done / base.length) * 100) : 100
  const names = boxedComms.value.length
    ? boxedComms.value
    : (scope.value === '全街道' ? COMMUNITIES.map((c) => c.name) : [scope.value])
  const dutyBreakdown = GRID_DUTIES.map((d) => {
    const matched = base.filter((e) => e.category === d.name)
    return {
      ...d,
      count: matched.length,
      open: matched.filter((e) => e.stage !== '已办结').length
    }
  })
  return {
    commCount: names.length,
    names,
    total: base.length,
    pending,
    processing,
    hotline,
    done,
    closeRate,
    dutyBreakdown
  }
})

function handleMapSelectCommunity(name) {
  if (role.value.scope !== '全街道' && name !== role.value.scope) return
  boxedComms.value = []
  boxActive.value = false
  store.selectedCommunity = store.selectedCommunity === name ? '全街道' : name
}

function focusMapEvent(ev) {
  if (!ev) return
  hoveredMapEvId.value = ev.id
  if (Number.isFinite(Number(ev.lat)) && Number.isFinite(Number(ev.lng))) {
    mapFocusCoord.value = [Number(ev.lat), Number(ev.lng)]
  }
}

function toggleMapStatusFilter(stage) {
  evViewFilter.value = '全部'
  evStatusFilter.value = evStatusFilter.value === stage ? '全部' : stage
}

function resetMapSelection() {
  boxedComms.value = []
  boxActive.value = false
  evCatFilter.value = ''
  evStatusFilter.value = '全部'
  evViewFilter.value = '全部'
  if (role.value.scope === '全街道') store.selectedCommunity = '全街道'
}

// ==================== 2. 权责清单规则试算与在线配置（对齐 6 项基本职责） ====================
const RULE_CATEGORIES = [...EVENT_CATEGORIES, '12345热线']
const ruleCatFilter = ref('公共安全隐患排查')

function getSimOptionsForFilter(filter) {
  if (filter === '全部') {
    const opts = []
    RULE_CATEGORIES.forEach((cat) => {
      store.eventRules
        .filter((r) => r.category === cat && !r.isFallback)
        .forEach((r) => {
          opts.push({ value: `${cat}||${r.subType}`, label: `${cat} · ${r.subType}` })
        })
      opts.push({ value: `${cat}||${FALLBACK_SUBTYPE_LABEL}`, label: `${cat} · ${FALLBACK_SUBTYPE_LABEL}` })
    })
    return opts
  }
  const specifics = store.eventRules
    .filter((r) => r.category === filter && !r.isFallback)
    .map((r) => ({ value: `${filter}||${r.subType}`, label: r.subType }))
  specifics.push({ value: `${filter}||${FALLBACK_SUBTYPE_LABEL}`, label: FALLBACK_SUBTYPE_LABEL })
  return specifics
}

const simSubTypeOptions = computed(() => getSimOptionsForFilter(ruleCatFilter.value))
const simSubTypeKey = ref(getSimOptionsForFilter('公共安全隐患排查')[0]?.value || `公共安全隐患排查||${FALLBACK_SUBTYPE_LABEL}`)

watch(ruleCatFilter, (val) => {
  const opts = getSimOptionsForFilter(val)
  if (!opts.some((o) => o.value === simSubTypeKey.value)) {
    simSubTypeKey.value = opts[0]?.value || `公共安全隐患排查||${FALLBACK_SUBTYPE_LABEL}`
  }
})

const simRuleResult = computed(() => {
  const [cat = '公共安全隐患排查', sub = FALLBACK_SUBTYPE_LABEL] = String(simSubTypeKey.value || '').split('||')
  return matchEventRule(store.eventRules, {
    category: cat,
    subType: sub,
    source: cat === '12345热线' ? '12345热线' : '网格自报'
  })
})
const simRuleMatch = computed(() => simRuleResult.value.rule || store.eventRules[0])

const filteredRules = computed(() => {
  return ruleCatFilter.value === '全部'
    ? store.eventRules
    : store.eventRules.filter((r) => r.category === ruleCatFilter.value)
})

const editingRuleId = ref('')
const ruleDraft = ref(null)
const showNewRuleForm = ref(false)
const newRuleDraft = ref({
  category: '公共安全隐患排查',
  subType: '',
  urgency: '紧急',
  acceptRole: '社区安全专干',
  dispatchOwner: '街道应急管理办 + 属地社区',
  deadlineHours: 24,
  yellowPct: 70,
  reviewRole: '街道安全生产分管领导',
  defaultCc: ['所属社区书记', '街道安全生产分管领导']
})

function startEditRule(r) {
  if (!role.value.canConfigRules) {
    showToast('当前岗位无权责规则配置权限，仅街道管理员可在线调整')
    return
  }
  editingRuleId.value = r.id
  ruleDraft.value = {
    ...r,
    defaultCc: Array.isArray(r.defaultCc) ? [...r.defaultCc] : []
  }
}

function saveRuleEdit() {
  if (!role.value.canConfigRules) {
    showToast('当前岗位无权责规则配置权限')
    return
  }
  if (!ruleDraft.value) return
  const target = store.eventRules.find((r) => r.id === editingRuleId.value)
  if (!target) return
  const hrs = Math.max(1, Math.min(240, Number(ruleDraft.value.deadlineHours) || 24))
  const yp = Math.max(30, Math.min(95, Number(ruleDraft.value.yellowPct) || 70))
  target.category = ruleDraft.value.category
  target.subType = ruleDraft.value.subType.trim() || target.subType
  target.urgency = ruleDraft.value.urgency
  target.acceptRole = ruleDraft.value.acceptRole.trim() || target.acceptRole
  target.dispatchOwner = ruleDraft.value.dispatchOwner.trim() || target.dispatchOwner
  target.deadlineHours = hrs
  target.yellowPct = yp
  target.reviewRole = ruleDraft.value.reviewRole.trim() || target.reviewRole
  target.defaultCc = [...(ruleDraft.value.defaultCc || [])]
  addAuditLog(`调整权责分拨规则「${target.subType}」：处置单位「${target.dispatchOwner}」，时限 ${hrs} 小时`, '规则生效')
  showToast(`权责规则「${target.subType}」已保存并即时生效`)
  editingRuleId.value = ''
  ruleDraft.value = null
}

function cancelEditRule() {
  editingRuleId.value = ''
  ruleDraft.value = null
}

function createNewRule() {
  if (!role.value.canConfigRules) {
    showToast('当前岗位无新增权责规则权限')
    return
  }
  if (!newRuleDraft.value.subType.trim()) {
    showToast('请填写事项子类名称')
    return
  }
  const created = {
    id: 'rule-' + Date.now(),
    category: newRuleDraft.value.category,
    subType: newRuleDraft.value.subType.trim(),
    isFallback: false,
    urgency: newRuleDraft.value.urgency,
    acceptRole: newRuleDraft.value.acceptRole.trim() || '社区网格长',
    dispatchOwner: newRuleDraft.value.dispatchOwner.trim() || '街道综合治理办',
    deadlineHours: Math.max(1, Math.min(240, Number(newRuleDraft.value.deadlineHours) || 24)),
    yellowPct: Math.max(30, Math.min(95, Number(newRuleDraft.value.yellowPct) || 70)),
    reviewRole: newRuleDraft.value.reviewRole.trim() || '街道综治中心',
    defaultCc: [...(newRuleDraft.value.defaultCc || [])]
  }
  store.eventRules.unshift(created)
  ruleCatFilter.value = created.category
  simSubTypeKey.value = `${created.category}||${created.subType}`
  addAuditLog(`新增权责分拨规则「${created.subType}」（${created.dispatchOwner} · ${created.deadlineHours}h）`, '规则新增')
  showToast(`已新增权责规则「${created.subType}」`)
  newRuleDraft.value.subType = ''
  showNewRuleForm.value = false
}

function deleteRule(id) {
  if (!role.value.canConfigRules) {
    showToast('当前岗位无删除权责规则权限')
    return
  }
  const target = store.eventRules.find((r) => r.id === id)
  if (target?.isFallback) {
    showToast('大类兜底规则不可删除，可直接点击「在线调整」修改处置部门与时限')
    return
  }
  if (store.eventRules.length <= 1) {
    showToast('至少保留一条权责分拨规则')
    return
  }
  const idx = store.eventRules.findIndex((r) => r.id === id)
  if (idx >= 0) {
    const [removed] = store.eventRules.splice(idx, 1)
    addAuditLog(`删除权责分拨规则「${removed.subType}」`, '规则变更')
    showToast(`已删除规则「${removed.subType}」`)
  }
}

// ==================== 5. 巡查轨迹回放与自定义停留阈值防挂机督办（R42） ====================
const PATROL_THRESHOLD_PRESETS = [
  { minutes: 30, label: '30分钟' },
  { minutes: 60, label: '1小时' },
  { minutes: 100, label: '1小时40分' },
  { minutes: 120, label: '2小时' }
]
const customHours = ref(Math.floor((store.patrolThreshold || 30) / 60))
const customMins = ref((store.patrolThreshold || 30) % 60)

function applyPatrolThreshold(totalMinutes) {
  if (!canSupervisePatrol.value) {
    showToast('当前岗位无全街道巡查异常阈值调整权限')
    return
  }
  const safe = Math.max(5, Math.min(480, Math.round(Number(totalMinutes) || 30)))
  store.patrolThreshold = safe
  customHours.value = Math.floor(safe / 60)
  customMins.value = safe % 60
  const hitCount = scopedPatrolRecords.value.filter(
    (p) => p.stayMinutes > safe && p.superviseStatus !== '豁免正常'
  ).length
  addAuditLog(`调整网格员异常停留告警阈值为「${formatStayDuration(safe)}（${safe}分钟）」，当前标红异常 ${hitCount} 人`, '阈值变更')
  showToast(`停留阈值已设为 ${formatStayDuration(safe)}（${safe} 分钟），当前触发标红异常 ${hitCount} 人`)
}

function applyCustomThresholdInputs() {
  const total = (Math.max(0, Number(customHours.value) || 0) * 60) + Math.max(0, Number(customMins.value) || 0)
  if (total < 5) {
    showToast('停留异常阈值不能低于 5 分钟')
    return
  }
  applyPatrolThreshold(total)
}

const scopedPatrolRecords = computed(() => {
  const viewScope = role.value?.patrolViewScope || 'all'
  if (viewScope === 'none') return []
  if (viewScope === 'self') {
    return store.patrolRecords.filter((p) => p.staff === role.value.userName)
  }
  if (viewScope === 'community') {
    const comm = role.value.scope !== '全街道' ? role.value.scope : scope.value
    return store.patrolRecords.filter((p) => comm === '全街道' || p.community === comm)
  }
  return store.patrolRecords.filter((p) => scope.value === '全街道' || p.community === scope.value)
})

const patrolAnomalyCount = computed(() =>
  scopedPatrolRecords.value.filter((p) => p.stayMinutes > store.patrolThreshold && p.superviseStatus !== '豁免正常').length
)

const selectedPatrolId = ref('pt-3') // 默认聚焦有 1小时55分（115分钟）长停留案例的赵磊
const patrolStep = ref(1)
const patrolPlaying = ref(false)
const superviseInput = ref('')
let patrolTimer = null

const activePatrol = computed(() =>
  scopedPatrolRecords.value.find((p) => p.id === selectedPatrolId.value) ||
  scopedPatrolRecords.value[0] ||
  store.patrolRecords[0]
)

const isPatrolAnomaly = computed(() =>
  Boolean(activePatrol.value && activePatrol.value.stayMinutes > store.patrolThreshold && activePatrol.value.superviseStatus !== '豁免正常')
)

watch(
  activePatrol,
  (pt) => {
    if (!pt) return
    const anomIdx = pt.track.findIndex((t) => (t.stayMinutes || 0) > store.patrolThreshold || t.isStayAnomaly)
    patrolStep.value = anomIdx >= 0 ? anomIdx : Math.max(0, pt.track.length - 1)
    superviseInput.value = `请说明在「${pt.stayPlace}」连续停留 ${formatStayDuration(pt.stayMinutes)} 的具体原因，并回传现场工作照片。`
  },
  { immediate: true }
)

function selectPatrolStaff(p) {
  selectedPatrolId.value = p.id
  const anomIdx = p.track.findIndex((t) => (t.stayMinutes || 0) > store.patrolThreshold || t.isStayAnomaly)
  patrolStep.value = anomIdx >= 0 ? anomIdx : Math.max(0, p.track.length - 1)
}

function togglePatrolPlay() {
  if (patrolPlaying.value) {
    clearInterval(patrolTimer)
    patrolPlaying.value = false
    return
  }
  patrolPlaying.value = true
  patrolStep.value = 0
  patrolTimer = setInterval(() => {
    if (!activePatrol.value) return
    if (patrolStep.value >= activePatrol.value.track.length - 1) {
      clearInterval(patrolTimer)
      patrolPlaying.value = false
      return
    }
    patrolStep.value += 1
  }, 1100)
}

function sendPatrolSupervise() {
  if (!canSupervisePatrol.value) {
    showToast('当前岗位无巡查督办下发权限')
    return
  }
  if (!activePatrol.value) return
  activePatrol.value.superviseStatus = '已发督办'
  activePatrol.value.superviseNote = superviseInput.value.trim()
  addAuditLog(`向网格员 ${activePatrol.value.staff} 下发停留超时（${formatStayDuration(activePatrol.value.stayMinutes)}）核查督办单`, '已推掌上端')
  showToast(`已向「${activePatrol.value.staff}」掌上网格推送红色核查督办单`)
}

function resolvePatrolSupervise(verdict) {
  if (!canSupervisePatrol.value) {
    showToast('当前岗位无异常核查认定权限')
    return
  }
  if (!activePatrol.value) return
  activePatrol.value.superviseStatus = verdict
  activePatrol.value.staffReply = verdict === '豁免正常' ? '已核实系现场协助居民调解漏水纠纷并附调解照片' : '核查无正当理由脱岗，记入月度考核扣分'
  addAuditLog(`完成网格员 ${activePatrol.value.staff} 停留异常核查认定：${verdict}`, '闭环归档')
  showToast(`核查认定完成：${verdict}，已同步月度考核统计`)
}

// ==================== 6. 工作量直观统计、明细导出与一键打印（R35/R41/R43） ====================
const PERIOD_OPTIONS = [
  { id: 'today', label: '今日实时', baseMult: 0, kmMult: 1 },
  { id: 'month', label: '本月（月度）', baseMult: 1, kmMult: 22 },
  { id: 'halfyear', label: '近半年（半年度）', baseMult: 6, kmMult: 128 }
]
const analysisPeriodId = ref('month')
const activePeriodMeta = computed(() => PERIOD_OPTIONS.find((p) => p.id === analysisPeriodId.value) || PERIOD_OPTIONS[1])
const printPreviewOpen = ref(false)

const workloadRows = computed(() => {
  const pm = activePeriodMeta.value
  return scopedPatrolRecords.value.map((p, idx) => {
    const staffEvents = scopedAllEvents.value.filter((e) => e.reporter === p.staff)
    const liveSelf = staffEvents.filter((e) => e.handleMode === '自办闭环').length
    const liveUp = staffEvents.filter((e) => e.handleMode !== '自办闭环').length
    const liveOpen = staffEvents.filter((e) => e.stage !== '已办结').length
    const liveDone = staffEvents.filter((e) => e.stage === '已办结').length

    // 严格按客户 6 项基本职责分列统计（实时事件 + 周期历史归档基数，手机端申报即时 +1）
    const baseSeed = [4, 2, 3, 2, 2, 3]
    const dutyCounts = GRID_DUTIES.map((d, dIdx) => {
      const liveCount = staffEvents.filter((e) => e.category === d.name).length
      const histCount = pm.baseMult * (baseSeed[dIdx] + ((idx + dIdx) % 3))
      return liveCount + histCount
    })
    const histTotal = pm.baseMult * baseSeed.reduce((acc, v, dIdx) => acc + v + ((idx + dIdx) % 3), 0)
    const histSelf = Math.round(histTotal * 0.72)
    const histUp = Math.max(0, histTotal - histSelf)
    const selfClosed = liveSelf + histSelf
    const escalated = liveUp + histUp
    const openCount = liveOpen
    const doneCount = liveDone + histTotal
    const totalCount = dutyCounts.reduce((a, b) => a + b, 0)
    const kmTotal = +(p.km * pm.kmMult).toFixed(1)
    const isAnom = p.stayMinutes > store.patrolThreshold && p.superviseStatus !== '豁免正常'
    const score = p.superviseStatus === '违规扣分'
      ? 82
      : isAnom
        ? 88
        : p.mustPointsDone === p.mustPointsTotal
          ? 98
          : 93
    return {
      ...p,
      dutyCounts,
      selfClosed,
      escalated,
      openCount,
      doneCount,
      totalCount,
      kmTotal,
      isAnom,
      score
    }
  })
})

const workloadTotals = computed(() => {
  const rows = workloadRows.value
  const dutyTotals = GRID_DUTIES.map((d, idx) => ({
    ...d,
    count: rows.reduce((a, r) => a + (r.dutyCounts[idx] || 0), 0)
  }))
  return {
    dutyTotals,
    totalCount: rows.reduce((a, r) => a + r.totalCount, 0),
    selfClosed: rows.reduce((a, r) => a + r.selfClosed, 0),
    escalated: rows.reduce((a, r) => a + r.escalated, 0),
    openCount: rows.reduce((a, r) => a + r.openCount, 0),
    doneCount: rows.reduce((a, r) => a + r.doneCount, 0),
    anomalyCount: rows.filter((r) => r.isAnom).length,
    hotlineCount: scopedAllEvents.value.filter((e) => e.source === '12345热线').length
  }
})

function exportWorkloadCsv() {
  exportRealCsv(
    `长河街道网格员工作量分类统计_${scope.value}_${activePeriodMeta.value.label}`,
    ['网格员', '所属社区', '责任网格', ...GRID_DUTIES.map((d) => `${d.short}(件)`), '事件合计(件)', '自办闭环(件)', '巡查里程(公里)', '最长停留', '考核得分'],
    workloadRows.value.map((r) => [
      r.staff, r.community, r.grid, ...r.dutyCounts, r.totalCount, r.selfClosed, r.kmTotal,
      formatStayDuration(r.stayMinutes), r.score
    ])
  )
  addAuditLog(`导出「${activePeriodMeta.value.label}」网格员工作量分类统计表（${workloadRows.value.length} 人）`, '授权导出')
  showToast(`已导出「${activePeriodMeta.value.label}」网格员工作量统计 CSV`)
}

function exportEventsReal() {
  exportRealCsv(
    `长河街道网格事件闭环明细_${scope.value}_${activePeriodMeta.value.label}`,
    ['来源', '12345工单号', '事项标题', '事件分类', '事项子类', '所属社区', '处置路径', '抄送领导', '处置单位', '当前状态', '已耗/时限(h)', '上报时间'],
    scopedAllEvents.value.map((e) => [
      e.source || '网格自报',
      e.hotlineNo || '-',
      e.title,
      e.category,
      e.subType || FALLBACK_SUBTYPE_LABEL,
      e.community,
      e.handleMode || '上报协调',
      (e.ccLeaders || []).join('、') || '-',
      e.owner,
      e.handleMode === '自办闭环' ? '自办闭环' : e.returned ? '待补材料' : e.stage,
      `${e.elapsedHours}/${e.deadlineHours}`,
      e.createdAt
    ])
  )
  addAuditLog(`按周期「${activePeriodMeta.value.label}」导出网格事件明细台账（${scopedAllEvents.value.length} 条）`, '授权导出')
  showToast(`已导出 ${scopedAllEvents.value.length} 条网格事件明细 CSV`)
}

function executeOfficialPrint() {
  const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const printTime = nowStr()
  const dutyHeaders = GRID_DUTIES.map((d) => `<th>${esc(d.short)}</th>`).join('')
  const workloadTrs = workloadRows.value.map((r, i) => `
    <tr>
      <td class="c">${i + 1}</td>
      <td><b>${esc(r.staff)}</b></td>
      <td>${esc(r.community)}·${esc(r.grid)}</td>
      ${r.dutyCounts.map((n) => `<td class="r">${n}</td>`).join('')}
      <td class="r"><b>${r.totalCount}</b></td>
      <td class="r">${r.selfClosed}</td>
      <td class="r">${r.kmTotal}km</td>
      <td class="r"><b>${r.score}分</b></td>
    </tr>`).join('')

  const eventTrs = scopedAllEvents.value.slice(0, 20).map((e, i) => `
    <tr>
      <td class="c">${i + 1}</td>
      <td class="c">${esc(getDutyMeta(e.category).short)}</td>
      <td>${esc(e.title)}${e.hotlineNo ? `<br/><small>${esc(e.hotlineNo)}</small>` : ''}</td>
      <td>${esc(e.community)}</td>
      <td class="c">${esc(e.handleMode || '上报协调')}</td>
      <td>${esc((e.ccLeaders || []).map((l) => l.split('（')[0]).join('、') || '-')}</td>
      <td class="c">${esc(e.handleMode === '自办闭环' ? '自办闭环' : e.returned ? '待补材料' : e.stage)}</td>
      <td class="c">${esc(e.elapsedHours)}/${esc(e.deadlineHours)}h</td>
    </tr>`).join('')

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>长河街道网格员工作量分类考核表</title>
<style>
  @page { size: A4 portrait; margin: 14mm 10mm; }
  body { font-family: "Microsoft YaHei", "PingFang SC", sans-serif; color: #111827; font-size: 11px; line-height: 1.5; margin: 0; }
  .red-head { text-align: center; border-bottom: 2.5px solid #b81c28; padding-bottom: 10px; margin-bottom: 12px; }
  .red-head h1 { margin: 0 0 4px; font-size: 20px; color: #b81c28; letter-spacing: 2px; }
  .red-head p { margin: 0; font-size: 12px; color: #4b5563; }
  .meta-row { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; font-size: 11.5px; color: #374151; }
  .summary-box { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
  .sum-cell { border: 1px solid #d1d5db; padding: 7px 10px; border-radius: 4px; background: #f9fafb; }
  .sum-cell span { display: block; font-size: 10.5px; color: #6b7280; }
  .sum-cell strong { font-size: 16px; color: #111827; }
  h2 { font-size: 13.5px; margin: 14px 0 6px; padding-left: 8px; border-left: 3px solid #b81c28; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
  th, td { border: 1px solid #9ca3af; padding: 5px 5px; vertical-align: middle; }
  th { background: #f3f4f6; font-weight: 700; text-align: center; }
  td.c { text-align: center; }
  td.r { text-align: right; font-variant-numeric: tabular-nums; }
  small { color: #6b7280; font-size: 10px; }
  .sign-row { display: flex; justify-content: space-between; margin-top: 22px; padding-top: 10px; border-top: 1px dashed #9ca3af; font-size: 12px; }
</style>
</head>
<body>
  <div class="red-head">
    <h1>德州市天衢新区长河街道办事处</h1>
    <p>网格化管理工作量分类考核与事件闭环明细报表（电子归档替代纸质台账）</p>
  </div>
  <div class="meta-row">
    <span><b>辖区范围：</b>${esc(scope.value)}</span>
    <span><b>统计周期：</b>${esc(activePeriodMeta.value.label)}</span>
    <span><b>停留异常阈值：</b>${esc(formatStayDuration(store.patrolThreshold))}</span>
    <span><b>制表人：</b>${esc(role.value.userName)}（${esc(role.value.name)}）</span>
    <span><b>打印时间：</b>${esc(printTime)}</span>
  </div>
  <div class="summary-box">
    <div class="sum-cell"><span>周期事件总数</span><strong>${workloadTotals.value.totalCount} 件</strong></div>
    <div class="sum-cell"><span>自办闭环量</span><strong>${workloadTotals.value.selfClosed} 件</strong></div>
    <div class="sum-cell"><span>上报协调量</span><strong>${workloadTotals.value.escalated} 件</strong></div>
    <div class="sum-cell"><span>12345热线 / 停留异常</span><strong>${workloadTotals.value.hotlineCount} 件 / ${workloadTotals.value.anomalyCount} 人</strong></div>
  </div>
  <h2>一、网格员分类工作量考核明细表</h2>
  <table>
    <thead>
      <tr><th>序号</th><th>网格员</th><th>社区与网格</th>${dutyHeaders}<th>合计</th><th>自办</th><th>里程</th><th>得分</th></tr>
    </thead>
    <tbody>${workloadTrs}</tbody>
  </table>
  <h2>二、近期网格事件与 12345 闭环明细（前 ${Math.min(20, scopedAllEvents.value.length)} 条）</h2>
  <table>
    <thead>
      <tr><th>序号</th><th>分类</th><th>事项标题 / 工单号</th><th>社区</th><th>路径</th><th>抄送领导</th><th>状态</th><th>耗时/时限</th></tr>
    </thead>
    <tbody>${eventTrs}</tbody>
  </table>
  <div class="sign-row">
    <span>网格办经办人签字：_______________</span>
    <span>社区书记复核签字：_______________</span>
    <span>分管领导审签：_______________</span>
  </div>
</body>
</html>`

  const iframe = document.createElement('iframe')
  iframe.style.position = 'fixed'
  iframe.style.right = '0'
  iframe.style.bottom = '0'
  iframe.style.width = '0'
  iframe.style.height = '0'
  iframe.style.border = '0'
  document.body.appendChild(iframe)
  const doc = iframe.contentWindow?.document
  if (doc) {
    doc.open()
    doc.write(html)
    doc.close()
    setTimeout(() => {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe)
      }, 1000)
    }, 150)
  }
  addAuditLog(`打印「${activePeriodMeta.value.label}」网格工作量与事件闭环公文明细报表`, '报表打印')
  showToast('已调起公文明细报表打印视图，可直接打印或另存为 PDF 归档')
}

onBeforeUnmount(() => clearInterval(patrolTimer))
</script>

<template>
  <AppShell title="网格治理中心" :subtitle="`${scope}网格闭环工作台 · 发现上报 → 按责分拨 → 核验销号 → 工作统计`">
    <!-- 顶部精简 4 大闭环工作台页签 -->
    <nav class="ui-tabs">
      <button type="button" :class="{ active: activeTab === 'triage' }" @click="activeTab = 'triage'"><Inbox :size="15" /> 事件办理中心</button>
      <button type="button" :class="{ active: activeTab === 'rules' }" @click="activeTab = 'rules'"><GitBranch :size="15" /> 权责分拨清单</button>
      <button type="button" :class="{ active: activeTab === 'patrol' }" @click="activeTab = 'patrol'"><Navigation :size="15" /> 巡查轨迹与督办</button>
      <button type="button" :class="{ active: activeTab === 'analysis' }" @click="activeTab = 'analysis'"><BarChart3 :size="15" /> 工作统计与打印</button>
    </nav>

    <!-- ==================== 1. 事件办理中心（6类网格事件 + 12345 24h督办 + 列表/地图落点切换） ==================== -->
    <template v-if="activeTab === 'triage'">
      <!-- 单行一体化筛选与视图切换栏（零双行堆叠） -->
      <section class="panel triage-kpi-strip triage-single-bar">
        <div class="tks-metrics">
          <button
            type="button"
            class="tks-pill"
            :class="{ active: evViewFilter === '全部' && !evCatFilter && evStatusFilter === '全部' }"
            @click="evViewFilter = '全部'; evCatFilter = ''; evStatusFilter = '全部'"
          >
            <span>全部</span>
            <strong class="num">{{ scopedAllEvents.length }}</strong>
          </button>
          <button
            type="button"
            class="tks-pill is-hotline"
            :class="{ active: evViewFilter === '12345热线' }"
            @click="evViewFilter = evViewFilter === '12345热线' ? '全部' : '12345热线'; evStatusFilter = '全部'"
          >
            <PhoneCall :size="13" />
            <span>12345 (24h)</span>
            <strong class="num">{{ triageSummary.hotlineTotal }}</strong>
            <em v-if="triageSummary.hotlineWarn" class="tks-warn">临期 {{ triageSummary.hotlineWarn }}</em>
          </button>
          <button
            type="button"
            class="tks-pill is-self"
            :class="{ active: evViewFilter === '自办闭环' }"
            @click="evViewFilter = evViewFilter === '自办闭环' ? '全部' : '自办闭环'; evStatusFilter = '全部'"
          >
            <CheckCircle2 :size="13" />
            <span>自办闭环</span>
            <strong class="num">{{ triageSummary.selfClosed }}</strong>
          </button>
          <button
            v-if="role.canViewCc"
            type="button"
            class="tks-pill is-cc"
            :class="{ active: evViewFilter === '抄送知晓' }"
            @click="evViewFilter = evViewFilter === '抄送知晓' ? '全部' : '抄送知晓'; evStatusFilter = '全部'"
          >
            <Users :size="13" />
            <span>抄送</span>
            <strong class="num">{{ triageSummary.ccCount }}</strong>
          </button>

          <span class="tks-divider" aria-hidden="true"></span>

          <div class="tks-cat-select">
            <i
              class="duty-dot"
              :style="{ background: evCatFilter ? getDutyMeta(evCatFilter).color : '#94a3b8' }"
            ></i>
            <AppSelect
              v-model="evCatFilter"
              size="sm"
              style="width: 146px"
              :options="catFilterSelectOptions"
            />
          </div>
        </div>

        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap">
          <div class="ui-tabs" style="padding: 2px">
            <button type="button" :class="{ active: triageDisplayMode === 'list' }" @click="triageDisplayMode = 'list'">
              <List :size="13" /> 列表办理
            </button>
            <button type="button" :class="{ active: triageDisplayMode === 'map' }" @click="triageDisplayMode = 'map'">
              <Map :size="13" /> 地图落点·框选
            </button>
          </div>
          <button v-if="role.canDispatch || role.canReturnEvent" type="button" class="btn sm primary tks-sim-btn" @click="handleSimulate12345">
            <PhoneCall :size="14" /> 模拟 12345 派单
          </button>
        </div>
      </section>

      <!-- 方案 A：内置地图落点与矩形框选统计视图（面向事件办理 + 地图双向悬停定位联动） -->
      <div v-if="triageDisplayMode === 'map'" class="onemap-grid">
        <section class="panel" style="display: flex; flex-direction: column">
          <div class="panel-head">
            <h2>事件空间落点与框选调度（悬停看详情 · 点击直达办理）</h2>
            <div style="display: flex; gap: 6px; flex-wrap: wrap; align-items: center">
              <div class="ui-tabs" style="padding: 2px">
                <button type="button" :class="{ active: oneMapView === 'flat' }" @click="oneMapView = 'flat'">平面框选图</button>
                <button type="button" :class="{ active: oneMapView === 'city3d' }" @click="oneMapView = 'city3d'; boxActive = false">三维沙盘</button>
              </div>
              <button type="button" class="btn sm" :class="{ primary: boxActive }" @click="toggleBoxSelect">
                <Square :size="13" /> {{ boxActive ? '框选中（在图上拖拽）' : '矩形框选' }}
              </button>
              <button
                v-if="boxedComms.length || evCatFilter || evStatusFilter !== '全部' || evViewFilter !== '全部' || (role.scope === '全街道' && scope !== '全街道')"
                type="button"
                class="btn sm"
                @click="resetMapSelection"
              >
                <RotateCcw :size="13" /> 重置选区
              </button>
            </div>
          </div>
          <div style="height: 540px">
            <ChangheCity3D
              v-if="oneMapView === 'city3d'"
              mode="grid"
              :dark="false"
              :compact="true"
              :selected-community="scope"
              :hovered-community="hoveredMapComm"
              :selected-event-id="hoveredMapEvId"
              :slice="evCatFilter === '公共安全隐患排查' ? 'safety' : 'governance'"
              :events="mapVisibleEvents"
              @select-community="handleMapSelectCommunity"
              @select-event="(ev) => { selectedEvId = ev.id; triageDisplayMode = 'list' }"
              @webgl-fallback="oneMapView = 'flat'"
            />
            <GeoMap
              v-else
              mode="grid"
              :selected-community="scope"
              :hovered-community="hoveredMapComm"
              :highlighted-event-id="hoveredMapEvId"
              :focus-coord="mapFocusCoord"
              :events="mapVisibleEvents"
              :box-select-active="boxActive"
              @box-selected="(arr) => { boxedComms = arr; boxActive = false; showToast(`已框选命中 ${arr.length} 个社区，右侧事件态势已实时联动`) }"
              @select-community="handleMapSelectCommunity"
              @hover-community="(name) => { hoveredMapComm = name || '' }"
              @hover-event="(ev) => { hoveredMapEvId = ev?.id || '' }"
              @select-event="(ev) => { selectedEvId = ev.id; triageDisplayMode = 'list' }"
            />
          </div>
        </section>

        <aside class="panel map-side-panel">
          <div class="panel-head">
            <h2>{{ boxedComms.length ? `框选区域（${boxedComms.length} 社区）` : scope === '全街道' ? '全街道事件态势' : `${scope}事件态势` }}</h2>
            <span class="tag st-run num">{{ mapVisibleEvents.length }} / {{ mapAreaStats.total }} 件</span>
          </div>
          <div class="panel-body map-side-body">
            <div v-if="boxedComms.length" class="map-box-chips">
              <span>已框选：{{ boxedComms.join('、') }}</span>
            </div>

            <!-- 1. 选区事件办理态势 4 格（点击直接联动过滤地图落点） -->
            <div class="map-ev-kpi4">
              <button
                type="button"
                class="mek-card is-bad"
                :class="{ active: evStatusFilter === '待受理' }"
                @click="toggleMapStatusFilter('待受理')"
              >
                <span>待受理</span>
                <strong class="num">{{ mapAreaStats.pending }}</strong>
              </button>
              <button
                type="button"
                class="mek-card is-warn"
                :class="{ active: evStatusFilter === '在办' }"
                @click="toggleMapStatusFilter('在办')"
              >
                <span>在办/复核</span>
                <strong class="num">{{ mapAreaStats.processing }}</strong>
              </button>
              <button
                type="button"
                class="mek-card is-run"
                :class="{ active: evViewFilter === '12345热线' }"
                @click="evViewFilter = evViewFilter === '12345热线' ? '全部' : '12345热线'; evStatusFilter = '全部'"
              >
                <span>12345热线</span>
                <strong class="num">{{ mapAreaStats.hotline }}</strong>
              </button>
              <button
                type="button"
                class="mek-card is-ok"
                :class="{ active: evStatusFilter === '已办结' }"
                @click="toggleMapStatusFilter('已办结')"
              >
                <span>已办结({{ mapAreaStats.closeRate }}%)</span>
                <strong class="num">{{ mapAreaStats.done }}</strong>
              </button>
            </div>

            <!-- 2. 选区六类事件分布（点击联动筛选地图与下方列表） -->
            <div class="map-duty-grid">
              <button
                v-for="d in mapAreaStats.dutyBreakdown"
                :key="d.id"
                type="button"
                class="mdg-pill"
                :class="{ active: evCatFilter === d.name }"
                @click="evCatFilter = evCatFilter === d.name ? '' : d.name"
              >
                <i class="duty-dot" :style="{ background: d.color }"></i>
                <span>{{ d.short }}</span>
                <strong class="num">{{ d.count }}</strong>
              </button>
            </div>

            <!-- 3. 选区命中事件列表（悬停高亮地图点位 · 点定位缩放 · 点卡片直达办理） -->
            <div class="tl-head" style="display: flex; justify-content: space-between; align-items: center">
              <span>命中事件（悬停联动地图）</span>
              <small v-if="evStatusFilter !== '全部' || evCatFilter || evViewFilter !== '全部'" style="color: var(--primary); cursor: pointer" @click="evCatFilter = ''; evStatusFilter = '全部'; evViewFilter = '全部'">
                清除过滤
              </small>
            </div>
            <div class="inbox-list map-ev-list">
              <div
                v-for="e in mapVisibleEvents"
                :key="e.id"
                class="inbox-item map-ev-row"
                :class="{ 'is-map-hl': hoveredMapEvId === e.id }"
                @mouseenter="hoveredMapEvId = e.id"
                @mouseleave="hoveredMapEvId = ''"
                @click="selectedEvId = e.id; triageDisplayMode = 'list'"
              >
                <div class="ii-top">
                  <span class="tag" :class="e.stage === '已办结' ? 'st-ok' : (e.stage === '待受理' || e.returned) ? 'st-bad' : 'st-warn'">
                    {{ e.handleMode === '自办闭环' ? '自办闭环' : e.returned ? '待补材料' : e.stage }}
                  </span>
                  <small>{{ getDutyMeta(e.category).short }} · {{ e.community }}</small>
                  <button
                    type="button"
                    class="map-loc-btn"
                    title="在地图中居中定位该事件"
                    @click.stop="focusMapEvent(e)"
                  >
                    <MapPin :size="11" /> 定位
                  </button>
                </div>
                <strong>{{ e.title }}</strong>
                <small style="color: var(--ink-soft)">{{ e.subType || e.owner }} · {{ e.elapsedHours }}/{{ e.deadlineHours }}h</small>
              </div>
              <div v-if="!mapVisibleEvents.length" style="padding: 20px 10px; text-align: center; font-size: 12px; color: var(--ink-soft)">
                当前选区与筛选条件下暂无命中事件
              </div>
            </div>
          </div>
        </aside>
      </div>

      <div v-else class="triage-grid">
        <section class="panel inbox-panel">
          <div class="panel-head">
            <h2>事件收件箱<small v-if="evCatFilter" class="head-sub"> · {{ getDutyMeta(evCatFilter).short }}</small></h2>
            <span class="num">{{ visibleEvents.length }} 件</span>
          </div>
          <div class="inbox-filter-bar">
            <input v-model="evKeyword" type="search" class="field-input" placeholder="搜索事项、子类、12345单号、社区或抄送领导" style="margin-bottom: 8px" />
            <div style="display: flex; gap: 4px; flex-wrap: wrap">
              <button
                v-for="st in ['全部', ...EVENT_STAGES]"
                :key="st"
                type="button"
                class="btn sm"
                :class="{ primary: evStatusFilter === st }"
                @click="evStatusFilter = st"
              >
                {{ st }}
              </button>
            </div>
          </div>
          <div class="inbox-list">
            <button
              v-for="e in visibleEvents"
              :key="e.id"
              type="button"
              class="inbox-item"
              :class="{ active: activeEv?.id === e.id }"
              @click="selectedEvId = e.id; showReturnBox = false; showCcPicker = false"
            >
              <div class="ii-top">
                <span class="tag" :class="e.stage === '已办结' ? 'st-ok' : (e.stage === '待受理' || e.returned) ? 'st-bad' : 'st-warn'">
                  {{ e.handleMode === '自办闭环' ? '自办闭环' : e.returned ? '待补材料' : e.stage }}
                </span>
                <span v-if="e.source === '12345热线'" class="tag st-run">12345</span>
                <span v-if="e.stage !== '已办结'" class="tag" :class="getSlaMeta(e).cls">{{ getSlaMeta(e).text }}</span>
                <span class="num" style="margin-left: auto; font-size: 11px; color: var(--ink-soft)">{{ e.createdAt.slice(5) }}</span>
              </div>
              <strong>{{ e.title }}</strong>
              <small>
                {{ e.community }} · {{ getDutyMeta(e.category).short }} · {{ e.subType || e.owner }}
                <template v-if="e.ccLeaders?.length"> · 抄送{{ e.ccLeaders.length }}人</template>
              </small>
            </button>
            <div v-if="!visibleEvents.length" style="padding: 24px 14px; text-align: center; color: var(--ink-soft); font-size: 13px">
              当前筛选条件下暂无事件记录
            </div>
          </div>
        </section>

        <section v-if="activeEv" class="panel">
          <div class="panel-head">
            <h2>卷宗详情与闭环进度</h2>
            <div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap">
              <span class="tag st-run">{{ getDutyMeta(activeEv.category).short }}</span>
              <span v-if="activeEv.source === '12345热线'" class="tag st-run">12345{{ activeEv.hotlineNo ? ` · ${activeEv.hotlineNo}` : '' }}</span>
              <span class="tag" :class="activeEv.handleMode === '自办闭环' ? 'st-ok' : 'st-neutral'">{{ activeEv.handleMode || '上报协调' }}</span>
              <span class="tag" :class="activeEv.stage === '已办结' ? 'st-ok' : activeEv.returned ? 'st-bad' : 'st-warn'">
                {{ activeEv.handleMode === '自办闭环' ? '自办闭环' : activeEv.returned ? '待补材料' : activeEv.stage }}
              </span>
            </div>
          </div>
          <div class="panel-body">
            <!-- 4 步极简闭环进度条（按记录类型动态文案） -->
            <div class="closed-loop-bar">
              <div
                v-for="(stepLabel, sIdx) in (
                  resolveEventRecordType(activeEv) === 'data_update'
                    ? ['1. 选定基础台账项', '2. 录入变更数值与备注', '3. 同步刷新社区底数', '4. 自动归档计入工作量']
                    : resolveEventRecordType(activeEv) === 'promo'
                      ? ['1. 确定法治宣传主题', '2. 开展现场宣讲发动', '3. 登记人数与现场照', '4. 直接归档计入工作量']
                      : resolveEventRecordType(activeEv) === 'patrol_clue' && activeEv.handleMode === '自办闭环'
                        ? ['1. 巡查/走访到位', '2. 核对片区与状态', '3. 确认平稳无异常', '4. 留痕归档免打扰']
                        : activeEv.handleMode === '自办闭环'
                          ? ['1. 网格员现场发现', '2. 现场调解/劝改', '3. 对比照上传留痕', '4. 自动闭环计入统计']
                          : ['1. 网格发现上报', '2. 一键按责派单', '3. 处置回传凭证', '4. 复核销号归档']
                )"
                :key="stepLabel"
                class="clb-step"
                :class="{ done: getStageStepIndex(activeEv) > sIdx || activeEv.stage === '已办结', current: getStageStepIndex(activeEv) === sIdx && activeEv.stage !== '已办结' }"
              >
                <span>{{ stepLabel }}</span>
              </div>
            </div>

            <div v-if="activeEv.category === '重点人员协管'" class="privacy-notice-bar">
              <ShieldAlert :size="14" />
              <span><strong>隐私脱敏保护：</strong>重点人员协管事项按保密口径仅展示脱敏编号与片区风险研判，不暴露个人真实姓名与身份证号。</span>
            </div>

            <h3 style="margin: 0 0 6px; font-size: 16px">{{ activeEv.title }}</h3>
            <p style="margin: 0 0 12px; color: var(--ink-muted)">{{ activeEv.description }}</p>

            <!-- 24h / 办结时限倒计时监控条 -->
            <div class="sla-banner" :class="getSlaMeta(activeEv).cls">
              <div class="sla-head">
                <span>
                  <Clock :size="13" />
                  {{ activeEv.source === '12345热线' ? '12345 热线 24 小时刚性办结时限' : '权责清单办结时限监控' }}
                </span>
                <strong class="num">{{ getSlaMeta(activeEv).text }}（已耗时 {{ activeEv.elapsedHours }} / {{ activeEv.deadlineHours }}h）</strong>
              </div>
              <div class="sla-track">
                <i :style="{ width: getSlaMeta(activeEv).pct + '%' }"></i>
              </div>
            </div>

            <!-- 抄送领导知晓（CC）栏 + 按岗位筛选人员库追加抄送 -->
            <div class="cc-panel-bar">
              <div class="cc-pb-head">
                <span><Users :size="13" /> 抄送领导知晓（{{ activeEv.ccLeaders?.length || 0 }} 人）</span>
                <button
                  v-if="canManageCc"
                  type="button"
                  class="btn sm"
                  :class="{ primary: showCcPicker }"
                  @click="showCcPicker = !showCcPicker"
                >
                  <Plus :size="12" /> {{ showCcPicker ? '收起人员库' : '按岗位选人抄送' }}
                </button>
              </div>
              <div class="cc-tags">
                <span
                  v-for="leader in (activeEv.ccLeaders || [])"
                  :key="leader"
                  class="cc-pill"
                  :title="getCcLeaderMeta(leader) || leader"
                >
                  <span>{{ leader }}</span>
                  <button
                    v-if="canManageCc"
                    type="button"
                    class="cc-pill-rm"
                    title="移出抄送名单"
                    aria-label="移出抄送名单"
                    @click="doRemoveCc(activeEv, leader)"
                  >
                    <X :size="11" />
                  </button>
                </span>
                <span v-if="!activeEv.ccLeaders?.length" class="cc-empty">{{ canManageCc ? '暂未设置抄送领导，点击右侧「按岗位选人抄送」从人员库筛选添加' : '暂未设置抄送领导' }}</span>
              </div>
              <CcLeaderPicker
                v-if="showCcPicker && canManageCc"
                mode="append"
                :existing="activeEv.ccLeaders || []"
                :community="activeEv.community"
                @confirm="(picked) => doBatchAppendCc(activeEv, picked)"
                @cancel="showCcPicker = false"
              />
            </div>

            <div v-if="activeEv.returnReason" class="return-alert">
              <strong>退回补充 / 重办意见：</strong>{{ activeEv.returnReason }}
            </div>

            <!-- 按记录类型自适应展示：楼栋/车辆数据变更单 / 宣传留痕卡 / 巡查协管卡 / 双图对比核验 -->
            <div v-if="resolveEventRecordType(activeEv) === 'data_update'" class="record-typed-card is-data">
              <template v-if="activeEv.extraData?.subKind === 'vehicle'">
                <div class="rtc-head">
                  <strong>重点车辆单车登记台账</strong>
                  <span class="tag st-ok">{{ activeEv.extraData?.opType || '车辆登记' }}</span>
                </div>
                <div class="rtc-diff-grid">
                  <div><span>车牌号码</span><strong class="num">{{ activeEv.extraData.plate }}</strong></div>
                  <div><span>重点车辆类型</span><strong>{{ activeEv.extraData.vehicleType }}</strong></div>
                  <div><span>常停位置</span><strong>{{ activeEv.extraData.location || activeEv.address }}</strong></div>
                </div>
              </template>
              <template v-else-if="activeEv.extraData?.changes?.length">
                <div class="rtc-head">
                  <strong>地图楼栋档案变更对照（已同步底图）</strong>
                  <span class="tag st-ok">{{ activeEv.extraData?.changeType || '楼栋更新' }}</span>
                </div>
                <div class="rtc-bldg-bar">
                  <span>建筑楼栋：<b>{{ activeEv.extraData.buildingName || activeEv.address }}</b></span>
                  <span v-if="activeEv.extraData.unitLabel">目标楼层/户室：<b>{{ activeEv.extraData.unitLabel }}</b></span>
                </div>
                <div class="rtc-changes-list">
                  <div v-for="(ch, idx) in activeEv.extraData.changes" :key="idx" class="rtc-change-row">
                    <span class="rcr-field">{{ ch.field }}</span>
                    <span class="rcr-before">{{ ch.before }}</span>
                    <span class="rcr-arrow">→</span>
                    <strong class="rcr-after">{{ ch.after }}</strong>
                  </div>
                </div>
              </template>
              <template v-else>
                <div class="rtc-head">
                  <strong>基础信息台账变更对照</strong>
                  <span class="tag st-ok">{{ activeEv.extraData?.changeType || '数据更新' }}</span>
                </div>
                <div class="rtc-diff-grid">
                  <div><span>更新数据项</span><strong>{{ activeEv.extraData?.fieldLabel || activeEv.subType }}</strong></div>
                  <div><span>更新前原值</span><strong class="num">{{ activeEv.extraData?.beforeVal?.toLocaleString?.() ?? '—' }} {{ activeEv.extraData?.unit || '' }}</strong></div>
                  <div><span>更新后新值</span><strong class="num" style="color: #15803d">{{ activeEv.extraData?.afterVal?.toLocaleString?.() ?? '—' }} {{ activeEv.extraData?.unit || '' }}</strong></div>
                </div>
              </template>
              <p v-if="activeEv.extraData?.note" class="rtc-note"><strong>核实备注：</strong>{{ activeEv.extraData.note }}</p>
              <EvidencePhoto
                v-if="activeEv.beforePhoto"
                :src="activeEv.beforePhoto"
                :title="activeEv.title"
                tone="neutral"
                :location="activeEv.address || `${activeEv.community} · ${activeEv.grid}`"
                :time="activeEv.createdAt"
                :person="`网格员 ${activeEv.reporter}`"
              />
            </div>

            <div v-else-if="resolveEventRecordType(activeEv) === 'promo'" class="record-typed-card is-promo">
              <div class="rtc-head">
                <strong>法律法规政策宣传留痕</strong>
                <span class="tag st-ok">{{ activeEv.extraData?.format || '现场宣传' }}</span>
              </div>
              <div class="rtc-diff-grid">
                <div><span>宣传主题</span><strong>{{ activeEv.extraData?.theme || activeEv.subType }}</strong></div>
                <div><span>覆盖群众</span><strong class="num">{{ activeEv.extraData?.audienceCount ?? 45 }} 人次</strong></div>
                <div><span>发放资料</span><strong class="num">{{ activeEv.extraData?.materialCount ?? 40 }} 份</strong></div>
              </div>
              <EvidencePhoto
                v-if="activeEv.beforePhoto"
                :src="activeEv.beforePhoto"
                :title="activeEv.title"
                tone="edu"
                :location="activeEv.address || `${activeEv.community} · ${activeEv.grid}`"
                :time="activeEv.createdAt"
                :person="`网格员 ${activeEv.reporter}`"
              />
            </div>

            <div v-else-if="resolveEventRecordType(activeEv) === 'patrol_clue'" class="record-typed-card is-clue">
              <div class="rtc-head">
                <strong>{{ activeEv.category === '重点人员协管' ? '重点人员走访与轨迹研判（脱敏）' : '治安防范协管巡查记录' }}</strong>
                <span class="tag" :class="activeEv.extraData?.policeLinked ? 'st-bad' : 'st-ok'">
                  {{ activeEv.extraData?.riskStatus || (activeEv.handleMode === '自办闭环' ? '常态平稳' : '警网直报') }}
                </span>
              </div>
              <div class="rtc-diff-grid">
                <div><span>对象 / 片区</span><strong>{{ activeEv.extraData?.targetLabel || activeEv.subType }}</strong></div>
                <div><span>警网联勤</span><strong>{{ activeEv.extraData?.policeLinked ? '已同步警网联勤通报' : '常态巡查无异常' }}</strong></div>
                <div><span>责任协同</span><strong>{{ activeEv.owner }}</strong></div>
              </div>
              <EvidencePhoto
                v-if="activeEv.beforePhoto"
                :src="activeEv.beforePhoto"
                :title="activeEv.title"
                tone="visit"
                :location="activeEv.address || `${activeEv.community} · ${activeEv.grid}`"
                :time="activeEv.createdAt"
                :person="`网格员 ${activeEv.reporter}`"
              />
            </div>

            <!-- 矛盾化解 / 安全隐患 / 社情民意 / 12345：完整双图水印对比核验器 -->
            <div v-else class="dual-photo-box">
              <div class="dp-card">
                <div class="dp-label">
                  <span>{{ activeEv.category === '矛盾纠纷排查化解' ? '调解现场水印照（处置前）' : '上报现场水印照（整改前）' }}</span>
                  <small>点击查看大图</small>
                </div>
                <EvidencePhoto
                  :src="activeEv.beforePhoto"
                  :title="activeEv.title"
                  tone="before"
                  :location="activeEv.address || `${activeEv.community} · ${activeEv.grid}`"
                  :time="activeEv.createdAt"
                  :person="`网格员 ${activeEv.reporter}`"
                  priority="high"
                />
              </div>
              <div class="dp-card">
                <div class="dp-label">
                  <span>{{ activeEv.category === '矛盾纠纷排查化解' ? '和解留痕水印照（处置后）' : '处置回传水印照（整改后）' }}</span>
                  <small v-if="activeEv.afterPhoto">点击查看大图</small>
                </div>
                <EvidencePhoto
                  v-if="activeEv.afterPhoto"
                  :src="activeEv.afterPhoto"
                  :title="`${activeEv.title} · 验收留痕`"
                  tone="after"
                  :location="activeEv.address || `${activeEv.community} · ${activeEv.grid}`"
                  :time="activeEv.history[activeEv.history.length - 1]?.time || activeEv.createdAt"
                  :person="activeEv.owner || '街道处置组'"
                />
                <div v-else class="dp-empty">
                  <span>尚未回传整改验收照（未传照禁止销号）</span>
                  <button v-if="activeEv.stage === '处置中'" type="button" class="btn sm ok-soft" @click="doUploadRectifyPhoto(activeEv)">
                    回传处置整改验收照
                  </button>
                </div>
              </div>
            </div>

            <div class="fact-4">
              <div><span>社区与网格</span><strong>{{ activeEv.community }} · {{ activeEv.grid }}</strong></div>
              <div><span>事件来源与大类</span><strong>{{ activeEv.source || '网格自报' }} · {{ activeEv.category }}</strong></div>
              <div><span>事项子类</span><strong>{{ activeEv.subType || FALLBACK_SUBTYPE_LABEL }}</strong></div>
              <div><span>上报人 / 路径</span><strong>{{ activeEv.reporter }} · {{ activeEv.handleMode || '上报协调' }}</strong></div>
            </div>

            <div class="single-map-card">
              <div class="sm-head">
                <strong>事件三维实景定位</strong>
                <div class="ui-tabs" style="padding: 2px">
                  <button type="button" :class="{ active: singleMapView === 'city3d' }" @click="singleMapView = 'city3d'">三维实景</button>
                  <button type="button" :class="{ active: singleMapView === 'flat' }" @click="singleMapView = 'flat'">平面定位</button>
                </div>
              </div>
              <div class="sm-body">
                <ChangheCity3D
                  v-if="singleMapView === 'city3d'"
                  mode="single"
                  :dark="false"
                  :compact="true"
                  :single-event="activeEv"
                  @webgl-fallback="singleMapView = 'flat'"
                />
                <GeoMap v-else mode="single" :single-event="activeEv" />
              </div>
            </div>
          </div>
        </section>

        <section v-if="activeEv" class="panel">
          <div class="panel-head">
            <h2>权责调度与岗位控权</h2>
            <span class="tag st-neutral">{{ role.name }}</span>
          </div>
          <div class="panel-body">
            <div class="rule-hint" v-if="matchedRule && activeEv.stage !== '已办结'">
              <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 4px; flex-wrap: wrap">
                <span class="tag" :class="matchedRuleResult.matchType === 'exact' ? 'st-ok' : 'st-warn'">
                  {{ matchedRuleResult.matchLabel }}
                </span>
                <small style="color: var(--ink-muted)">{{ matchedRule.subType }}</small>
              </div>
              <div><strong>自动分拨单位：</strong>{{ matchedRule.dispatchOwner }}</div>
              <small>标准办结时限 {{ matchedRule.deadlineHours }} 小时 · 复核权限：{{ matchedRule.reviewRole }}</small>
              <small v-if="matchedRule.defaultCc?.length" style="display: block; margin-top: 2px">
                默认抄送：{{ resolveRuleCcLabels(matchedRule.defaultCc, activeEv.community).join('、') }}
              </small>
            </div>

            <div v-if="activeEv.escalateTo && activeEv.stage !== '已办结'" class="escalate-note">
              <strong>网格员提级申请：</strong>{{ activeEv.escalateTo }}
            </div>

            <div class="action-box" v-if="activeEv.stage !== '已办结'">
              <div class="form-field" style="margin-bottom: 10px">
                <label>调度批示 / 经办意见</label>
                <textarea v-model="actionNote" class="field-textarea" rows="2"></textarea>
              </div>

              <div class="action-btns">
                <button v-if="activeEv.stage === '待受理'" type="button" class="btn primary" :disabled="!role.canDispatch && !role.canReturnEvent" @click="doAcceptAndDispatch(activeEv)">
                  一键受理并按责派单
                </button>
                <button v-if="activeEv.stage === '处置中'" type="button" class="btn ok" @click="doUploadRectifyPhoto(activeEv)">
                  回传整改后水印照并提请复核
                </button>
                <button v-if="activeEv.stage === '待复核'" type="button" class="btn ok" :disabled="!role.canCloseEvent || !activeEv.afterPhoto" @click="doCloseEvent(activeEv)">
                  双图核验通过并销号归档
                </button>
                <button
                  v-if="(activeEv.stage === '待受理' || activeEv.stage === '待复核') && role.canReturnEvent"
                  type="button"
                  class="btn bad-soft"
                  @click="showReturnBox = !showReturnBox"
                >
                  {{ activeEv.stage === '待复核' ? '退回重办' : '退回补充材料' }}
                </button>
              </div>

              <div v-if="!role.canCloseEvent && activeEv.stage === '待复核'" class="perm-warn">
                当前角色「{{ role.name }}」无最终销号权限，仅街道管理员可执行复核归档。
              </div>

              <div v-if="showReturnBox" class="return-form">
                <textarea v-model="returnReasonInput" class="field-textarea" rows="2" placeholder="输入退回意见（如：现场照片模糊，请补充具体楼层门牌）"></textarea>
                <button type="button" class="btn bad-soft sm" @click="doReturnSupplement(activeEv)">确认退回并推送经办人</button>
              </div>
            </div>

            <div v-else class="done-box">
              <CheckCircle2 :size="16" />
              <span v-if="activeEv.handleMode === '自办闭环'">
                该事项已由网格员现场自行处理并附双图闭环，已同步抄送领导知晓并计入月度自办工作量。
              </span>
              <span v-else>
                该事项已完成双图核验并归档至达梦信创库。
              </span>
            </div>

            <div class="tl-head">办理流转时间轴</div>
            <div class="tl-list">
              <div v-for="(h, i) in activeEv.history" :key="i" class="tl-item">
                <strong>{{ h.node }}</strong>
                <small>{{ h.operator }} · {{ h.time }}</small>
                <p>{{ h.detail }}</p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </template>

    <!-- ==================== 4. 权责清单自动分拨规则（支持大类兜底 + 在线动态调整） ==================== -->
    <template v-else-if="activeTab === 'rules'">
      <section class="panel">
        <div class="panel-head">
          <h2>派单路由试算验证器与权责在线配置</h2>
          <button v-if="role.canConfigRules" type="button" class="btn sm primary" @click="showNewRuleForm = !showNewRuleForm">
            <Plus :size="14" /> {{ showNewRuleForm ? '取消新增' : '新增权责规则' }}
          </button>
          <span v-else class="tag st-neutral">当前岗位仅可试算与查阅规则</span>
        </div>

        <!-- 唯一大类切换栏：同时控制下方规则列表与试算子类范围 -->
        <div class="rule-filter-strip">
          <button
            type="button"
            class="btn sm"
            :class="{ primary: ruleCatFilter === '全部' }"
            @click="ruleCatFilter = '全部'"
          >
            全部规则 ({{ store.eventRules.length }})
          </button>
          <button
            v-for="cat in RULE_CATEGORIES"
            :key="cat"
            type="button"
            class="btn sm"
            :class="{ primary: ruleCatFilter === cat }"
            @click="ruleCatFilter = cat"
          >
            {{ cat }} ({{ store.eventRules.filter((r) => r.category === cat).length }})
          </button>
        </div>

        <!-- 试算验证栏：左选子类，右结构化四列完整展示派单闭环信息 -->
        <div class="rule-sim-bar">
          <div class="rule-sim-controls">
            <label class="rule-sim-field">
              <span class="rsf-label">试算事项子类</span>
              <AppSelect v-model="simSubTypeKey" size="sm" style="width: 100%" :options="simSubTypeOptions" />
            </label>
            <div class="rsf-meta">
              <span class="tag st-neutral">{{ simRuleMatch.category }}</span>
              <span class="tag" :class="simRuleMatch.urgency === '紧急' ? 'st-bad' : 'st-ok'">{{ simRuleMatch.urgency }}件</span>
            </div>
          </div>
          <div class="rule-sim-result" :class="simRuleResult.matchType === 'exact' ? 'is-exact' : 'is-fallback'">
            <div class="rsr-top">
              <span class="tag" :class="simRuleResult.matchType === 'exact' ? 'st-ok' : 'st-warn'">
                {{ simRuleResult.matchLabel }}
              </span>
              <strong class="rsr-title">{{ simRuleMatch.subType }}</strong>
              <span class="num rsr-sla">办结时限 {{ simRuleMatch.deadlineHours }}h（{{ simRuleMatch.yellowPct }}% 黄牌预警）</span>
            </div>
            <div class="rsr-kv-grid">
              <div class="rsr-kv">
                <span class="rsr-k">① 受理岗位</span>
                <strong class="rsr-v">{{ simRuleMatch.acceptRole }}</strong>
              </div>
              <div class="rsr-kv">
                <span class="rsr-k">② 自动分拨单位</span>
                <strong class="rsr-v">{{ simRuleMatch.dispatchOwner }}</strong>
              </div>
              <div class="rsr-kv">
                <span class="rsr-k">③ 复核销号</span>
                <strong class="rsr-v">{{ simRuleMatch.reviewRole }}</strong>
              </div>
              <div class="rsr-kv">
                <span class="rsr-k">④ 默认抄送（{{ scope === '全街道' ? '以德馨社区为例' : scope }}）</span>
                <strong class="rsr-v">
                  {{ simRuleMatch.defaultCc?.length ? simRuleMatch.defaultCc.join('、') : '未设置' }}
                </strong>
                <small v-if="simRuleMatch.defaultCc?.length" class="rsr-sub">
                  推送至：{{ resolveRuleCcLabels(simRuleMatch.defaultCc, scope === '全街道' ? '德馨社区' : scope).map((l) => l.split('（')[0]).join('、') }}
                </small>
              </div>
            </div>
          </div>
        </div>

        <div v-if="showNewRuleForm && role.canConfigRules" class="panel-body rule-editor-box" style="border-top: 1px solid var(--line)">
          <div class="rule-form-grid">
            <div class="form-field">
              <label>事件条线 / 来源</label>
              <AppSelect v-model="newRuleDraft.category" :options="RULE_CATEGORIES" />
            </div>
            <div class="form-field">
              <label>事项子类名称</label>
              <input v-model="newRuleDraft.subType" class="field-input" placeholder="如：高层飞线充电与车棚消防隐患" />
            </div>
            <div class="form-field">
              <label>紧急程度</label>
              <AppSelect v-model="newRuleDraft.urgency" :options="['紧急', '一般']" />
            </div>
            <div class="form-field">
              <label>责任处置单位</label>
              <input v-model="newRuleDraft.dispatchOwner" class="field-input" placeholder="如：街道应急管理办 + 物业联动组" />
            </div>
            <div class="form-field">
              <label>办结时限（小时）</label>
              <div style="display: flex; gap: 6px; align-items: center">
                <input v-model.number="newRuleDraft.deadlineHours" type="number" min="1" max="240" class="field-input" style="width: 84px" />
                <button v-for="h in [12, 24, 48]" :key="h" type="button" class="btn sm" @click="newRuleDraft.deadlineHours = h">{{ h }}h</button>
              </div>
            </div>
            <div class="form-field">
              <label>受理与复核岗位</label>
              <div style="display: flex; gap: 6px">
                <input v-model="newRuleDraft.acceptRole" class="field-input" placeholder="受理岗位" />
                <input v-model="newRuleDraft.reviewRole" class="field-input" placeholder="复核岗位" />
              </div>
            </div>
          </div>
          <div class="form-field" style="margin-top: 8px">
            <label>默认抄送对象（动态岗位 / 人员库按岗位指定）</label>
            <CcLeaderPicker v-model="newRuleDraft.defaultCc" mode="rule" :community="scope" />
          </div>
          <div style="display: flex; gap: 8px; justify-content: flex-end; margin-top: 10px">
            <button type="button" class="btn sm" @click="showNewRuleForm = false">取消</button>
            <button type="button" class="btn sm primary" @click="createNewRule"><Save :size="13" /> 保存新增规则</button>
          </div>
        </div>
      </section>

      <div class="grid-2">
        <section
          v-for="r in filteredRules"
          :key="r.id"
          class="panel panel-body rule-card"
          :class="{
            'is-editing': editingRuleId === r.id,
            'is-sim-hit': simRuleMatch?.id === r.id && editingRuleId !== r.id,
            'is-fallback-card': r.isFallback
          }"
        >
          <template v-if="editingRuleId === r.id && ruleDraft">
            <div class="rc-head">
              <strong style="font-size: 13.5px">编辑权责规则{{ r.isFallback ? '（大类兜底）' : '' }}</strong>
              <div style="margin-left: auto; display: flex; gap: 6px">
                <button type="button" class="btn sm" @click="cancelEditRule"><X :size="13" /> 取消</button>
                <button type="button" class="btn sm primary" @click="saveRuleEdit"><Save :size="13" /> 保存生效</button>
              </div>
            </div>
            <div class="rule-form-grid is-compact">
              <div class="form-field">
                <label>归属条线</label>
                <AppSelect v-model="ruleDraft.category" :options="RULE_CATEGORIES" />
              </div>
              <div class="form-field">
                <label>紧急程度</label>
                <AppSelect v-model="ruleDraft.urgency" :options="['紧急', '一般']" />
              </div>
              <div class="form-field" style="grid-column: 1 / -1">
                <label>事项子类</label>
                <input v-model="ruleDraft.subType" class="field-input" />
              </div>
              <div class="form-field" style="grid-column: 1 / -1">
                <label>责任处置单位</label>
                <input v-model="ruleDraft.dispatchOwner" class="field-input" />
              </div>
              <div class="form-field">
                <label>办结时限（小时）</label>
                <div style="display: flex; gap: 5px; align-items: center">
                  <input v-model.number="ruleDraft.deadlineHours" type="number" min="1" max="240" class="field-input" style="width: 76px" />
                  <button v-for="h in [12, 24, 48]" :key="h" type="button" class="btn sm" @click="ruleDraft.deadlineHours = h">{{ h }}h</button>
                </div>
              </div>
              <div class="form-field">
                <label>黄牌预警（%）</label>
                <input v-model.number="ruleDraft.yellowPct" type="number" min="30" max="95" class="field-input" />
              </div>
              <div class="form-field">
                <label>受理岗位</label>
                <input v-model="ruleDraft.acceptRole" class="field-input" />
              </div>
              <div class="form-field">
                <label>复核角色</label>
                <input v-model="ruleDraft.reviewRole" class="field-input" />
              </div>
            </div>
            <div class="form-field" style="margin-top: 8px">
              <label>默认抄送对象（动态岗位 / 人员库按岗位指定）</label>
              <CcLeaderPicker v-model="ruleDraft.defaultCc" mode="rule" :community="scope" />
            </div>
          </template>

          <template v-else>
            <div class="rc-head">
              <span class="tag" :class="r.category === '12345热线' ? 'st-bad' : 'st-run'">{{ r.category }}</span>
              <span v-if="r.isFallback" class="tag st-warn">大类兜底</span>
              <strong>{{ r.subType }}</strong>
              <span v-if="simRuleMatch?.id === r.id" class="tag st-ok" style="margin-left: auto">当前试算命中</span>
              <span class="tag" :class="r.urgency === '紧急' ? 'st-bad' : 'st-neutral'" :style="simRuleMatch?.id === r.id ? '' : 'margin-left: auto'">{{ r.urgency }}</span>
            </div>
            <div class="rule-flow">
              <span>① 受理：{{ r.acceptRole }}</span>
              <span>→ ② 自动派单：<b>{{ r.dispatchOwner }}</b></span>
              <span>→ ③ 限时：<b class="num">{{ r.deadlineHours }} 小时</b>（{{ r.yellowPct }}% 黄牌）</span>
              <span>→ ④ 复核：{{ r.reviewRole }}</span>
            </div>
            <div class="rule-card-foot">
              <div class="rule-cc-summary">
                <Users :size="12" />
                <span>默认抄送：{{ (r.defaultCc && r.defaultCc.length) ? r.defaultCc.join('、') : '未设置' }}</span>
              </div>
              <div style="display: flex; gap: 6px; align-items: center">
                <template v-if="role.canConfigRules">
                  <button type="button" class="btn sm" @click="startEditRule(r)"><Edit3 :size="12" /> 在线调整</button>
                  <button v-if="!r.isFallback" type="button" class="btn sm bad-soft" title="删除该规则" @click="deleteRule(r.id)"><Trash2 :size="12" /></button>
                  <span v-else class="fallback-lock-tip">兜底保留</span>
                </template>
                <span v-else class="fallback-lock-tip">只读参照</span>
              </div>
            </div>
          </template>
        </section>
      </div>
    </template>

    <!-- ==================== 5. 巡查轨迹回放与自定义停留阈值督办（R42） ==================== -->
    <template v-else-if="activeTab === 'patrol'">
      <section v-if="role.patrolViewScope === 'none'" class="panel panel-body" style="text-align: center; padding: 40px 20px">
        <ShieldAlert :size="30" style="color: var(--status-bad); margin-bottom: 8px" />
        <h3 style="margin: 0 0 6px; font-size: 16px">当前角色「{{ role.name }}」未获网格员轨迹查看权限</h3>
        <p style="margin: 0 0 14px; color: var(--ink-muted); font-size: 13px">
          依据长河街道网格分级授权规范，该角色的轨迹权限已设为「禁止查看」。如需开通，请在权限配置台勾选放行。
        </p>
        <button v-if="role.allowedRoutes.includes('/xinchuang')" type="button" class="btn sm primary" @click="$router.push('/xinchuang')">前往动态权限配置台调整 ›</button>
      </section>

      <template v-else>
      <!-- 顶部自定义停留时长阈值配置条（支持快捷档位含 1小时40分 + 自由输入小时/分钟） -->
      <section class="panel patrol-threshold-bar">
        <div class="ptb-left">
          <span class="ptb-title"><Clock :size="15" /> 异常停留标红阈值</span>
          <strong class="num ptb-current">
            {{ formatStayDuration(store.patrolThreshold) }}<small v-if="store.patrolThreshold >= 60">（{{ store.patrolThreshold }} 分钟）</small>
          </strong>
          <span class="tag" :class="patrolAnomalyCount > 0 ? 'st-bad' : 'st-ok'">
            当前触发标红异常 {{ patrolAnomalyCount }} / {{ scopedPatrolRecords.length }} 人
          </span>
        </div>

        <div v-if="canSupervisePatrol" class="ptb-controls">
          <div class="ptb-presets">
            <button
              v-for="pr in PATROL_THRESHOLD_PRESETS"
              :key="pr.minutes"
              type="button"
              class="btn sm"
              :class="{ primary: store.patrolThreshold === pr.minutes }"
              @click="applyPatrolThreshold(pr.minutes)"
            >
              {{ pr.label }}
            </button>
          </div>
          <div class="ptb-custom">
            <span class="ptb-custom-lbl">自定义</span>
            <div class="ptb-time-capsule">
              <input v-model.number="customHours" type="number" min="0" max="8" class="ptb-num" aria-label="阈值小时" />
              <em>时</em>
              <i class="ptb-sep" aria-hidden="true"></i>
              <input v-model.number="customMins" type="number" min="0" max="59" class="ptb-num" aria-label="阈值分钟" />
              <em>分</em>
            </div>
            <button type="button" class="btn sm primary" @click="applyCustomThresholdInputs">应用阈值</button>
          </div>
        </div>
        <span v-else class="tag st-neutral">当前岗位仅可查看本人轨迹，阈值由街道统一配置</span>
      </section>

      <div class="triage-grid">
        <section class="panel inbox-panel">
          <div class="panel-head">
            <h2>今日在岗巡查榜</h2>
            <span class="num">{{ scopedPatrolRecords.length }} 人</span>
          </div>
          <div class="inbox-list">
            <button
              v-for="p in scopedPatrolRecords"
              :key="p.id"
              type="button"
              class="inbox-item"
              :class="{
                active: activePatrol?.id === p.id,
                'is-anom-item': p.stayMinutes > store.patrolThreshold && p.superviseStatus !== '豁免正常'
              }"
              @click="selectPatrolStaff(p)"
            >
              <div class="ii-top">
                <strong>{{ p.staff }}（{{ p.community }}）</strong>
                <span class="tag" :class="p.stayMinutes > store.patrolThreshold && p.superviseStatus !== '豁免正常' ? 'st-bad' : 'st-ok'">
                  {{ p.superviseStatus === '豁免正常' ? '豁免正常' : p.stayMinutes > store.patrolThreshold ? `停留异常 ${formatStayDuration(p.stayMinutes)}` : `最长停留 ${formatStayDuration(p.stayMinutes)}` }}
                </span>
              </div>
              <small>
                签到 {{ p.signInTime }} · {{ p.km }} km · 必到点 {{ p.mustPointsDone }}/{{ p.mustPointsTotal }}
                · <b :style="{ color: p.locationPermission === false ? 'var(--status-bad)' : 'var(--ok, #16a34a)' }">{{ p.locationPermission === false ? '定位未授权' : 'APP定位在线' }}</b>
              </small>
            </button>
          </div>
        </section>

        <section v-if="activePatrol" class="panel" style="display: flex; flex-direction: column">
          <div class="panel-head">
            <h2>{{ activePatrol.staff }} · 实时定位与分时段轨迹回放</h2>
            <div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap">
              <div class="ui-tabs" style="padding: 2px">
                <button type="button" :class="{ active: patrolMapView === 'city3d' }" @click="patrolMapView = 'city3d'">三维沙盘</button>
                <button type="button" :class="{ active: patrolMapView === 'flat' }" @click="patrolMapView = 'flat'">平面轨迹</button>
              </div>
              <button type="button" class="btn sm primary" @click="togglePatrolPlay">
                <component :is="patrolPlaying ? Pause : Play" :size="13" />
                <span>{{ patrolPlaying ? '暂停回放' : '回放轨迹' }}</span>
              </button>
              <span class="num" style="font-size: 12px">{{ activePatrol.track[patrolStep]?.time }}</span>
            </div>
          </div>
          <div style="height: 360px">
            <ChangheCity3D
              v-if="patrolMapView === 'city3d'"
              mode="patrol"
              :dark="false"
              :compact="true"
              :patrol-record="activePatrol"
              :patrol-step-idx="patrolStep"
              :patrol-threshold="store.patrolThreshold"
              @select-patrol-step="(idx) => { patrolStep = idx }"
              @webgl-fallback="patrolMapView = 'flat'"
            />
            <GeoMap
              v-else
              mode="patrol"
              :patrol-record="activePatrol"
              :patrol-step-idx="patrolStep"
              :patrol-threshold="store.patrolThreshold"
            />
          </div>
          <div class="patrol-slider-bar">
            <input
              v-model.number="patrolStep"
              type="range"
              min="0"
              :max="Math.max(0, activePatrol.track.length - 1)"
              style="width: 100%"
            />
            <div style="font-size: 12px; color: var(--ink-muted); margin-top: 3px">
              当前回放点：<strong>{{ activePatrol.track[patrolStep]?.time }}–{{ activePatrol.track[patrolStep]?.endTime || activePatrol.track[patrolStep]?.time }}</strong>
              · {{ activePatrol.track[patrolStep]?.place || activePatrol.track[patrolStep]?.note }}
            </div>
          </div>

          <!-- 分时段行动轨迹与停留时长明细表 -->
          <div class="patrol-seg-wrap">
            <div class="patrol-seg-head">
              <strong><MapPin :size="13" /> 分时段轨迹与停留时长明细（点击行定位地图）</strong>
              <small>超 {{ formatStayDuration(store.patrolThreshold) }} 自动标红预警</small>
            </div>
            <div class="table-wrapper" style="max-height: 220px; overflow: auto">
              <table class="data-table patrol-seg-table">
                <thead>
                  <tr>
                    <th scope="col">时间段</th>
                    <th scope="col">停留 / 巡查地点</th>
                    <th scope="col" class="num">停留时长</th>
                    <th scope="col">期间办理事项</th>
                    <th scope="col">状态</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="(pt, idx) in activePatrol.track"
                    :key="idx"
                    :class="{
                      'is-active-row': patrolStep === idx,
                      'is-anom-row': (pt.stayMinutes || 0) > store.patrolThreshold && activePatrol.superviseStatus !== '豁免正常'
                    }"
                    @click="patrolStep = idx"
                  >
                    <th scope="row" class="num">{{ pt.time }}–{{ pt.endTime || pt.time }}</th>
                    <td>{{ pt.place || pt.note }}</td>
                    <td class="num">
                      <strong>{{ formatStayDuration(pt.stayMinutes || 5) }}</strong>
                    </td>
                    <td>{{ pt.task || pt.note }}</td>
                    <td>
                      <span
                        class="tag"
                        :class="(pt.stayMinutes || 0) > store.patrolThreshold && activePatrol.superviseStatus !== '豁免正常' ? 'st-bad' : 'st-ok'"
                      >
                        {{ (pt.stayMinutes || 0) > store.patrolThreshold && activePatrol.superviseStatus !== '豁免正常' ? `超时 +${(pt.stayMinutes || 0) - store.patrolThreshold}分` : '正常' }}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section v-if="activePatrol" class="panel">
          <div class="panel-head">
            <h2>停留超时异常核查与督办</h2>
            <span class="tag" :class="isPatrolAnomaly ? 'st-bad' : 'st-ok'">{{ isPatrolAnomaly ? '超阈值异常' : activePatrol.superviseStatus }}</span>
          </div>
          <div class="panel-body">
            <div v-if="isPatrolAnomaly" class="return-alert">
              <strong><AlertTriangle :size="14" /> 触发防挂机异常标红告警：</strong>
              {{ activePatrol.staff }} 在「{{ activePatrol.stayPlace }}」连续停留 <b>{{ formatStayDuration(activePatrol.stayMinutes) }}</b>，超出当前设定阈值（{{ formatStayDuration(store.patrolThreshold) }}）达 {{ activePatrol.stayMinutes - store.patrolThreshold }} 分钟。
            </div>
            <div v-else class="done-box">
              当前阈值（{{ formatStayDuration(store.patrolThreshold) }}）下，{{ activePatrol.staff }} 最长停留 {{ formatStayDuration(activePatrol.stayMinutes) }}，无超时滞留异常。
            </div>

            <div class="patrol-mini-facts">
              <div><span>定位权限</span><strong :style="{ color: activePatrol.locationPermission === false ? 'var(--status-bad)' : 'var(--ok, #16a34a)' }">{{ activePatrol.locationPermission === false ? '未授权' : '已开启高精度定位' }}</strong></div>
              <div><span>今日里程</span><strong class="num">{{ activePatrol.km }} 公里</strong></div>
              <div><span>必到点位</span><strong class="num">{{ activePatrol.mustPointsDone }}/{{ activePatrol.mustPointsTotal }} 处</strong></div>
              <div><span>轨迹点数</span><strong class="num">{{ activePatrol.track.length }} 个节点</strong></div>
            </div>

            <template v-if="canSupervisePatrol">
              <div class="form-field" style="margin: 10px 0">
                <label>异常核查督办要求</label>
                <textarea v-model="superviseInput" class="field-textarea" rows="3"></textarea>
              </div>
              <div style="display: grid; gap: 8px">
                <button type="button" class="btn primary" :disabled="!isPatrolAnomaly" @click="sendPatrolSupervise">
                  <Bell :size="14" /> 发送异常核查督办单至掌上端
                </button>
                <div style="display: flex; gap: 8px">
                  <button type="button" class="btn sm ok-soft" style="flex: 1" @click="resolvePatrolSupervise('豁免正常')">核查属实·豁免</button>
                  <button type="button" class="btn sm bad-soft" style="flex: 1" @click="resolvePatrolSupervise('违规扣分')">确认脱岗·扣分</button>
                </div>
              </div>
            </template>
            <div v-else class="perm-warn" style="margin-top: 10px">
              当前角色「{{ role.name }}」仅可查看本人巡查轨迹，异常核查与豁免认定由社区/街道管理员执行。
            </div>
            <div v-if="activePatrol.staffReply" class="tenant-box" style="margin-top: 12px">
              核查归档结论：{{ activePatrol.staffReply }}
            </div>
          </div>
        </section>
      </div>
      </template>
    </template>

    <!-- ==================== 6. 工作量直观统计、明细报表导出与一键打印（R35/R41/R43） ==================== -->
    <template v-else>
      <!-- 周期切换与导出打印工具栏 -->
      <section class="panel analysis-toolbar-bar">
        <div class="atb-periods">
          <span class="atb-label">统计周期</span>
          <div class="ui-tabs" style="padding: 2px">
            <button
              v-for="po in PERIOD_OPTIONS"
              :key="po.id"
              type="button"
              :class="{ active: analysisPeriodId === po.id }"
              @click="analysisPeriodId = po.id"
            >
              {{ po.label }}
            </button>
          </div>
        </div>
        <div class="atb-actions">
          <button type="button" class="btn sm" @click="exportWorkloadCsv">
            <Download :size="14" /> 导出工作量 (CSV)
          </button>
          <button type="button" class="btn sm" @click="exportEventsReal">
            <Download :size="14" /> 导出事件明细 (CSV)
          </button>
          <button type="button" class="btn sm primary" @click="printPreviewOpen = true">
            <Printer :size="14" /> 预览并打印明细报表
          </button>
        </div>
      </section>

      <!-- 4 张直观工作量汇总卡 -->
      <div class="grid-4" style="margin-bottom: 0">
        <div class="sit-card">
          <span>{{ activePeriodMeta.label }} · 累计处理事件</span>
          <strong class="num" style="font-size: 22px">{{ workloadTotals.totalCount }} 件</strong>
          <span class="tag st-run">已办结 {{ workloadTotals.doneCount }} · 在办 {{ workloadTotals.openCount }}</span>
        </div>
        <div class="sit-card">
          <span>网格员现场自办闭环</span>
          <strong class="num" style="font-size: 22px; color: var(--ok, #16a34a)">{{ workloadTotals.selfClosed }} 件</strong>
          <span class="tag st-ok">占比 {{ workloadTotals.totalCount ? Math.round((workloadTotals.selfClosed / workloadTotals.totalCount) * 100) : 0 }}% · 一线减负</span>
        </div>
        <div class="sit-card">
          <span>无法处理·上报领导协调</span>
          <strong class="num" style="font-size: 22px; color: var(--brand)">{{ workloadTotals.escalated }} 件</strong>
          <span class="tag st-warn">按权责清单流转督办</span>
        </div>
        <div class="sit-card">
          <span>12345 热线 / 停留异常预警</span>
          <strong class="num" style="font-size: 22px">{{ workloadTotals.hotlineCount }} 件 / {{ workloadTotals.anomalyCount }} 人</strong>
          <span class="tag" :class="workloadTotals.anomalyCount > 0 ? 'st-bad' : 'st-ok'">当前阈值 {{ formatStayDuration(store.patrolThreshold) }}</span>
        </div>
      </div>

      <!-- 网格员工作量分类考核表 -->
      <section class="panel">
        <div class="panel-head">
          <h2>网格员工作量分类统计表（{{ activePeriodMeta.label }} · {{ scope }}）</h2>
          <span class="tag st-neutral">掌上端上报/自办实时 +1</span>
        </div>
        <div class="table-wrapper" tabindex="0" role="region" aria-label="网格员工作量分类统计">
          <table class="data-table">
            <thead>
              <tr>
                <th scope="col">网格员</th>
                <th scope="col">社区与网格</th>
                <th v-for="d in GRID_DUTIES" :key="d.id" scope="col" class="num">{{ d.short }}</th>
                <th scope="col" class="num">事件合计</th>
                <th scope="col" class="num">自办闭环</th>
                <th scope="col" class="num">巡查里程</th>
                <th scope="col">停留核查</th>
                <th scope="col" class="num">得分</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in workloadRows" :key="r.id">
                <th scope="row">{{ r.staff }}</th>
                <td>{{ r.community }}·{{ r.grid }}</td>
                <td v-for="(cnt, dIdx) in r.dutyCounts" :key="dIdx" class="num">{{ cnt }}</td>
                <td class="num"><strong>{{ r.totalCount }} 件</strong></td>
                <td class="num"><strong style="color: var(--ok, #16a34a)">{{ r.selfClosed }}</strong></td>
                <td class="num">{{ r.kmTotal }}km</td>
                <td>
                  <span class="tag" :class="r.superviseStatus === '违规扣分' || r.isAnom ? 'st-bad' : 'st-ok'">
                    {{ r.superviseStatus === '违规扣分' ? '违规扣分' : r.isAnom ? `异常 ${formatStayDuration(r.stayMinutes)}` : '正常' }}
                  </span>
                </td>
                <td class="num">
                  <strong>{{ r.score }} 分</strong>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- 周期事件闭环明细台账（电子留存替代纸质台账） -->
      <section class="panel">
        <div class="panel-head">
          <h2>事件闭环与 12345 督办明细台账（替代纸质留存）</h2>
          <span class="num">共 {{ scopedAllEvents.length }} 条</span>
        </div>
        <div class="table-wrapper" tabindex="0" role="region" aria-label="事件闭环明细台账" style="max-height: 340px; overflow: auto">
          <table class="data-table">
            <thead>
              <tr>
                <th scope="col">来源 / 单号</th>
                <th scope="col">事项标题</th>
                <th scope="col">所属社区</th>
                <th scope="col">处置路径</th>
                <th scope="col">抄送领导</th>
                <th scope="col">当前状态</th>
                <th scope="col" class="num">耗时 / 时限</th>
                <th scope="col">上报时间</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="e in scopedAllEvents" :key="e.id">
                <td>
                  <span class="tag" :class="e.source === '12345热线' ? 'st-run' : 'st-neutral'">{{ e.source || '网格自报' }}</span>
                  <div v-if="e.hotlineNo" class="num" style="font-size: 11px; color: var(--ink-soft); margin-top: 2px">{{ e.hotlineNo }}</div>
                </td>
                <td><strong>{{ e.title }}</strong></td>
                <td>{{ e.community }}</td>
                <td>
                  <span class="tag" :class="e.handleMode === '自办闭环' ? 'st-ok' : 'st-neutral'">{{ e.handleMode || '上报协调' }}</span>
                </td>
                <td style="font-size: 12px">{{ (e.ccLeaders || []).map((l) => l.split('（')[0]).join('、') || '-' }}</td>
                <td>
                  <span class="tag" :class="e.stage === '已办结' ? 'st-ok' : 'st-warn'">{{ e.handleMode === '自办闭环' ? '自办闭环' : e.stage }}</span>
                </td>
                <td class="num">{{ e.elapsedHours }}/{{ e.deadlineHours }}h</td>
                <td class="num">{{ e.createdAt.slice(5) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- 规范公文明细报表打印预览弹窗 -->
      <div v-if="printPreviewOpen" class="print-modal-mask" @click.self="printPreviewOpen = false">
        <div class="print-modal-shell">
          <div class="print-modal-bar">
            <strong><Printer :size="15" /> 明细报表打印预览（A4 公文规范排版 · 替代纸质台账）</strong>
            <div style="display: flex; gap: 8px">
              <button type="button" class="btn sm primary" @click="executeOfficialPrint">
                <Printer :size="14" /> 立即打印 / 另存 PDF
              </button>
              <button type="button" class="btn sm" @click="printPreviewOpen = false"><X :size="14" /> 关闭</button>
            </div>
          </div>
          <div class="print-a4-sheet">
            <div class="a4-red-head">
              <h3>德州市天衢新区长河街道办事处</h3>
              <p>网格化管理工作量分类考核与事件闭环明细报表</p>
            </div>
            <div class="a4-meta">
              <span><b>辖区范围：</b>{{ scope }}</span>
              <span><b>统计周期：</b>{{ activePeriodMeta.label }}</span>
              <span><b>停留阈值：</b>{{ formatStayDuration(store.patrolThreshold) }}</span>
              <span><b>制表人：</b>{{ role.userName }}</span>
              <span><b>打印时间：</b>{{ nowStr() }}</span>
            </div>
            <div class="a4-sec-title">一、网格员分类工作量考核明细</div>
            <table class="a4-table">
              <thead>
                <tr>
                  <th>网格员</th>
                  <th>社区/网格</th>
                  <th v-for="d in GRID_DUTIES" :key="d.id">{{ d.short }}</th>
                  <th>合计</th>
                  <th>自办</th>
                  <th>里程</th>
                  <th>得分</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in workloadRows" :key="r.id">
                  <td><b>{{ r.staff }}</b></td>
                  <td>{{ r.community }}·{{ r.grid }}</td>
                  <td v-for="(cnt, dIdx) in r.dutyCounts" :key="dIdx" class="num">{{ cnt }}</td>
                  <td class="num"><b>{{ r.totalCount }}</b></td>
                  <td class="num">{{ r.selfClosed }}</td>
                  <td class="num">{{ r.kmTotal }}km</td>
                  <td class="num"><b>{{ r.score }}</b></td>
                </tr>
              </tbody>
            </table>
            <div class="a4-sec-title">二、事件闭环明细（前 {{ Math.min(10, scopedAllEvents.length) }} 条预览，打印输出完整 20 条）</div>
            <table class="a4-table">
              <thead>
                <tr><th>来源</th><th>事项标题</th><th>社区</th><th>路径</th><th>抄送</th><th>状态</th></tr>
              </thead>
              <tbody>
                <tr v-for="e in scopedAllEvents.slice(0, 10)" :key="e.id">
                  <td>{{ e.source || '网格自报' }}</td>
                  <td>{{ e.title }}</td>
                  <td>{{ e.community }}</td>
                  <td>{{ e.handleMode || '上报协调' }}</td>
                  <td>{{ (e.ccLeaders || []).map((l) => l.split('（')[0]).join('、') || '-' }}</td>
                  <td>{{ e.handleMode === '自办闭环' ? '自办闭环' : e.stage }}</td>
                </tr>
              </tbody>
            </table>
            <div class="a4-signs">
              <span>网格办经办人：___________</span>
              <span>社区书记复核：___________</span>
              <span>分管领导审签：___________</span>
            </div>
          </div>
        </div>
      </div>
    </template>
  </AppShell>
</template>

<style scoped>
.grid-subnav {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.grid-subnav button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 13px;
  border-radius: 6px;
  border: 1px solid var(--line);
  background: var(--surface);
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-muted);
}

.grid-subnav button.active {
  background: var(--brand);
  border-color: var(--brand);
  color: #ffffff;
}

.triage-grid {
  display: grid;
  grid-template-columns: 300px minmax(0, 1.35fr) 320px;
  gap: 14px;
  align-items: stretch;
}

.triage-grid > .panel,
.onemap-grid > .panel {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.triage-grid > .panel > .panel-body,
.onemap-grid > .panel > .panel-body {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.onemap-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) 360px;
  gap: 14px;
  align-items: stretch;
}

.building-2col {
  display: grid;
  grid-template-columns: minmax(0, 1.65fr) 370px;
  gap: 14px;
  align-items: stretch;
  height: clamp(600px, calc(100vh - 210px), 740px);
}

.triage-grid > .panel.inbox-panel {
  height: 0;
  min-height: 100%;
  overflow: hidden;
}

.inbox-filter-bar {
  flex: 0 0 auto;
  padding: 12px 14px 10px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
}

.inbox-list {
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
}

@media (max-width: 1240px) {
  .triage-grid, .onemap-grid, .building-2col {
    grid-template-columns: 1fr;
  }
  .triage-grid > .panel.inbox-panel {
    height: auto;
    min-height: 0;
  }
  .inbox-list {
    max-height: 420px;
  }
  .building-2col {
    height: auto;
  }
  .bldg-main-panel {
    height: 620px;
  }
  .bldg-detail-panel {
    max-height: 540px;
  }
}

.inbox-item {
  flex: 0 0 auto;
  text-align: left;
  padding: 10px 14px;
  border: none;
  border-bottom: 1px solid var(--line);
  background: transparent;
  cursor: pointer;
}

.inbox-item:hover { background: var(--sunken); }
.inbox-item.active { background: var(--brand-soft); }

.ii-top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 4px;
}

.ii-top .tag {
  padding: 1px 6px;
  font-size: 11px;
  white-space: nowrap;
}

.inbox-item strong {
  display: block;
  font-size: 13px;
  margin-bottom: 2px;
}

.inbox-item small {
  color: var(--ink-soft);
  font-size: 11.5px;
}

.dual-photo-box {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-bottom: 12px;
}

.dp-card {
  border: 1px solid var(--line);
  border-radius: 6px;
  overflow: hidden;
  background: var(--sunken);
}

.dp-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 10px;
  font-size: 12px;
  font-weight: 650;
  background: var(--sunken);
  border-bottom: 1px solid var(--line);
}
.dp-label small {
  font-size: 10.5px;
  font-weight: 500;
  color: var(--ink-soft);
}

.dp-empty {
  aspect-ratio: 16 / 10;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px;
  text-align: center;
  font-size: 12px;
  color: var(--ink-soft);
}

.single-map-card {
  margin-top: 12px;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid var(--line);
  background: var(--surface);
  display: flex;
  flex-direction: column;
}

.sm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  background: var(--sunken);
  border-bottom: 1px solid var(--line);
}

.sm-head strong {
  font-size: 12px;
  font-weight: 650;
  color: var(--ink);
}

.sm-body {
  height: 224px;
}

.fact-4 {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.fact-4 > div {
  padding: 8px 10px;
  border-radius: 5px;
  background: var(--sunken);
}

.fact-4 span {
  display: block;
  font-size: 11px;
  color: var(--ink-soft);
}

.fact-4 strong {
  font-size: 12.5px;
}

.rule-hint {
  padding: 10px 12px;
  border-radius: 6px;
  background: var(--brand-soft);
  color: var(--brand);
  font-size: 12.5px;
  margin-bottom: 12px;
}

.rule-hint small {
  display: block;
  margin-top: 2px;
  color: var(--ink-muted);
}

.action-btns {
  display: grid;
  gap: 8px;
}

.return-alert {
  padding: 9px 12px;
  border-radius: 6px;
  background: var(--bad-soft);
  color: var(--bad);
  font-size: 12.5px;
  margin-bottom: 10px;
}

.return-form {
  margin-top: 10px;
  display: grid;
  gap: 8px;
}

.perm-warn {
  margin-top: 8px;
  padding: 8px 10px;
  border-radius: 5px;
  background: var(--warn-soft);
  color: var(--warn);
  font-size: 12px;
}

.done-box {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 12px;
  border-radius: 6px;
  background: var(--ok-soft);
  color: var(--ok);
  font-weight: 600;
  font-size: 12.5px;
}

.tl-head {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--ink);
  margin: 14px 0 8px;
}

.tl-list {
  display: grid;
  gap: 8px;
}

.tl-item {
  padding: 8px 10px;
  border-left: 2.5px solid var(--brand-2);
  background: var(--sunken);
  border-radius: 0 5px 5px 0;
}

.tl-item strong { display: block; font-size: 12.5px; }
.tl-item small { color: var(--ink-soft); font-size: 11px; }
.tl-item p { margin: 3px 0 0; font-size: 12px; color: var(--ink-muted); }

.stat-mini {
  padding: 10px 12px;
  border-radius: 6px;
  background: var(--sunken);
}
.stat-mini span { display: block; font-size: 11.5px; color: var(--ink-soft); }
.stat-mini strong { font-size: 18px; }

/* 立体楼栋房态图（限高建筑立面工作台） */
.bldg-top-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.grid-type-bar {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.bldg-kpi-strip {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding: 6px 12px;
  border-radius: var(--r-sm);
  background: var(--surface);
  border: 1px solid var(--line);
  font-size: 12px;
  color: var(--ink-muted);
}

.bldg-kpi-strip strong {
  color: var(--ink);
  font-weight: 700;
  margin-left: 2px;
}

.bldg-kpi-strip .kpi-care strong { color: var(--status-wait); }
.bldg-kpi-strip .kpi-haz strong { color: var(--status-bad); }

.bldg-main-panel,
.bldg-detail-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.bldg-head-title {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.bldg-type-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: var(--r-tag);
  background: var(--sunken);
  border: 1px solid var(--line);
  color: var(--ink-muted);
  white-space: nowrap;
}

.legend-row {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 12px;
  color: var(--ink-muted);
  flex-wrap: wrap;
}

.lg-sq {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 2px;
  margin-right: 4px;
  vertical-align: middle;
}
.lg-sq.self { background: var(--surface); border: 1px solid var(--control-line); }
.lg-sq.rent { background: var(--status-run-soft); border: 1px solid var(--dot-run); }
.lg-sq.vac { background: var(--sunken); border: 1px dashed var(--control-line); }

.lg-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
}
.lg-dot.care { background: var(--dot-wait); }
.lg-dot.haz { background: var(--dot-bad); }

.bldg-compact-head {
  padding: 10px 14px;
  gap: 8px;
}

.bldg-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
  padding: 6px 12px;
  border-bottom: 1px solid var(--line);
  background: var(--sunken);
  flex-shrink: 0;
}

.bldg-filter-group {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.seg-pills {
  display: inline-flex;
  align-items: center;
  padding: 2px;
  border-radius: 7px;
  background: var(--surface);
  border: 1px solid var(--line);
  gap: 1px;
}

.seg-pills button {
  border: none;
  background: transparent;
  color: var(--ink-muted);
  font-size: 11px;
  font-weight: 500;
  padding: 3px 6px;
  border-radius: 5px;
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease;
  white-space: nowrap;
}

.seg-pills button:hover {
  background: var(--state-hover);
  color: var(--ink);
}

.seg-pills button.active {
  background: var(--primary);
  color: var(--on-primary);
  font-weight: 600;
}

.bldg-search-box {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 0 8px;
  height: 25px;
  border-radius: 7px;
  background: var(--surface);
  border: 1px solid var(--line-strong);
  color: var(--ink-soft);
  width: 118px;
  flex-shrink: 0;
}

.bldg-search-box input {
  border: none;
  outline: none;
  background: transparent;
  color: var(--ink);
  font-size: 11.5px;
  width: 100%;
}

/* 建筑立面主舞台（左侧电梯速达尺 + 右侧可滚动楼层剖面） */
.bldg-stage {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 40px minmax(0, 1fr);
  overflow: hidden;
  background: var(--frame);
}

.floor-rail {
  display: flex;
  flex-direction: column;
  border-right: 1px solid var(--line);
  background: var(--surface);
  overflow: hidden;
}

.rail-cap {
  font-size: 10px;
  font-weight: 600;
  color: var(--ink-soft);
  text-align: center;
  padding: 5px 2px 4px;
  border-bottom: 1px solid var(--line);
  flex-shrink: 0;
}

.rail-list {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 3px 2px;
  overflow-y: auto;
  scrollbar-width: none;
}

.rail-list::-webkit-scrollbar { display: none; }

.rail-btn {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 21px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--ink-muted);
  font-size: 10.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.14s ease, color 0.14s ease;
}

.rail-btn:hover {
  background: var(--state-hover);
  color: var(--ink);
}

.rail-btn.active {
  background: var(--primary);
  color: var(--on-primary);
}

.rail-btn.dim {
  opacity: 0.35;
}

.rail-dot {
  position: absolute;
  right: 2px;
  top: 2px;
  width: 4px;
  height: 4px;
  border-radius: 50%;
}

.rail-dot.haz { background: var(--dot-bad); }
.rail-dot.care { background: var(--dot-wait); }

.bldg-scroll-viewport {
  height: 100%;
  overflow-y: auto;
  padding: 8px 10px 12px;
  scrollbar-width: thin;
  scrollbar-color: var(--line-strong) transparent;
}

/* 建筑屋顶女儿墙 */
.bldg-roof {
  border-radius: var(--r-sm) var(--r-sm) 0 0;
  border: 1px solid var(--line-strong);
  border-bottom: none;
  background: var(--surface);
  overflow: hidden;
}

.roof-parapet {
  height: 4px;
  background: linear-gradient(90deg, var(--primary), var(--inverse-surface) 50%, var(--primary));
  opacity: 0.85;
}

.roof-info {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 10px;
  font-size: 11px;
  color: var(--ink-muted);
  white-space: nowrap;
  overflow: hidden;
}

.roof-info strong {
  font-size: 12.5px;
  color: var(--ink);
  flex-shrink: 0;
}

.roof-info span {
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 吸顶单元标头 */
.bldg-unit-header {
  position: sticky;
  top: -8px;
  z-index: 4;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 68px minmax(0, 1fr);
  background: var(--inverse-surface);
  color: var(--inverse-ink);
  border-left: 1px solid var(--line-strong);
  border-right: 1px solid var(--line-strong);
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.08);
}

.buh-unit {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 6px 8px;
  font-size: 12px;
  font-weight: 700;
}

.buh-unit small {
  font-size: 10.5px;
  font-weight: 400;
  opacity: 0.72;
}

.buh-shaft {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  font-size: 10.5px;
  font-weight: 600;
  border-left: 1px solid rgba(255, 255, 255, 0.14);
  border-right: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.06);
}

.bldg-elevation-body {
  border: 1px solid var(--line-strong);
  border-top: none;
  border-radius: 0 0 var(--r-sm) var(--r-sm);
  background: var(--surface);
  overflow: hidden;
}

.zone-divider-band {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 3px 10px;
  background: var(--sunken);
  border-bottom: 1px solid var(--line);
  font-size: 10.5px;
  font-weight: 600;
  color: var(--ink-soft);
}

.elevation-floor-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 68px minmax(0, 1fr);
  align-items: stretch;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
  transition: background 0.22s ease;
}

.elevation-floor-row:hover {
  background: var(--sunken);
}

.elevation-floor-row.pulse {
  background: var(--primary-soft);
}

.unit-pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  padding: 5px 7px;
}

.shaft-cell {
  display: flex;
  align-items: center;
  justify-content: center;
  border-left: 1px solid var(--line);
  border-right: 1px solid var(--line);
  background: var(--sunken);
  font-size: 11.5px;
  color: var(--ink-muted);
}

.shaft-cell.z-hi strong { color: var(--primary); }
.shaft-cell.z-mid strong { color: var(--ink); }
.shaft-cell.z-lo strong { color: var(--status-wait); }

.room-cell {
  position: relative;
  text-align: left;
  padding: 5px 8px 5px 10px;
  border-radius: 7px;
  border: 1px solid var(--line-strong);
  border-left: 3px solid var(--control-line);
  background: var(--surface);
  color: var(--ink);
  cursor: pointer;
  transition: border-color 0.16s ease, box-shadow 0.16s ease, opacity 0.16s ease, background 0.16s ease;
}

.room-cell:hover {
  border-color: var(--primary);
  box-shadow: 0 2px 8px rgba(var(--shade), 0.08);
}

.room-cell.st-self { border-left-color: var(--dot-ok); }
.room-cell.st-rent { background: var(--status-run-soft); border-color: rgba(20, 179, 199, 0.35); border-left-color: var(--dot-run); }
.room-cell.st-vac { background: var(--sunken); border-style: dashed; border-left-style: solid; border-left-color: var(--dot-off); color: var(--ink-soft); }
.room-cell.has-haz { border-left-color: var(--dot-bad); }
.room-cell.selected {
  outline: 2px solid var(--primary);
  outline-offset: -1px;
  border-color: var(--primary);
  box-shadow: 0 3px 10px rgba(var(--shade), 0.12);
}
.room-cell.muted {
  opacity: 0.28;
}

.rc-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  line-height: 1.2;
}

.rc-top strong {
  font-size: 12.5px;
}

.rc-dots {
  display: inline-flex;
  gap: 4px;
}

.rc-sub {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  margin-top: 2px;
  font-size: 11px;
  color: var(--ink-muted);
}

.rc-owner {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rc-cnt {
  flex-shrink: 0;
  color: var(--ink-soft);
}

.bldg-empty {
  padding: 28px 16px;
  text-align: center;
  font-size: 12.5px;
  color: var(--ink-soft);
}

/* 裙房底座：一层沿街底商 + 地下一层 */
.bldg-podium {
  padding: 10px 10px 12px;
  background: var(--sunken);
  border-top: 2px solid var(--line-strong);
}

.podium-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 12px;
  font-weight: 700;
  color: var(--ink);
}

.podium-head span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.podium-head small {
  font-weight: 400;
  color: var(--ink-soft);
}

.podium-shops-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

@media (max-width: 960px) {
  .podium-shops-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.shop-cell {
  text-align: left;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  cursor: pointer;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

.shop-cell:hover {
  border-color: var(--primary);
}

.shop-cell.warn {
  border-color: var(--status-bad);
  background: var(--status-bad-soft);
}

.shop-cell.selected {
  outline: 2px solid var(--primary);
  outline-offset: -1px;
}

.sc-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  margin-bottom: 3px;
}

.sc-top strong {
  font-size: 11.5px;
  color: var(--ink-muted);
}

.sc-badge {
  font-size: 10px;
  font-weight: 600;
  padding: 1px 5px;
  border-radius: 999px;
}

.sc-badge.ok { background: var(--status-ok-soft); color: var(--status-ok); }
.sc-badge.bad { background: var(--status-bad-soft); color: var(--status-bad); }

.sc-name {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--ink);
  margin-bottom: 2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.shop-cell small {
  display: block;
  font-size: 11px;
  color: var(--ink-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.basement-bar {
  margin-top: 8px;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px dashed var(--line-strong);
  background: var(--surface);
  color: var(--ink);
  cursor: pointer;
  text-align: left;
  transition: border-color 0.16s ease;
}

.basement-bar:hover,
.basement-bar.selected {
  border-style: solid;
  border-color: var(--primary);
}

.bs-tag {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 5px;
  background: var(--inverse-surface);
  color: var(--inverse-ink);
}

.bs-name {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 600;
}

.bs-meta {
  margin-left: auto;
  font-size: 11.5px;
  color: var(--ink-muted);
}

/* 右侧档案滚动区 */
.detail-sub {
  display: block;
  font-size: 11.5px;
  color: var(--ink-soft);
  margin-top: 2px;
}

.detail-scroll-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--line-strong) transparent;
}

.status-switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 10px;
  padding: 7px 10px;
  border-radius: 8px;
  background: var(--sunken);
  border: 1px solid var(--line);
}

.sw-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-muted);
}

.tenant-box {
  margin-top: 10px;
  padding: 8px 10px;
  border-radius: var(--r-sm);
  background: var(--primary-soft);
  font-size: 12px;
  line-height: 1.5;
  color: var(--ink);
}

.care-add-box {
  display: grid;
  gap: 7px;
  padding: 10px;
  border-radius: 8px;
  background: var(--sunken);
  border: 1px solid var(--line);
}

/* 商业楼宇限高滚动列表 */
.biz-scroll-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 14px;
  display: grid;
  gap: 8px;
  align-content: start;
  scrollbar-width: thin;
  scrollbar-color: var(--line-strong) transparent;
}

.biz-floor {
  width: 100%;
  text-align: left;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--surface);
  cursor: pointer;
  transition: border-color 0.16s ease, background 0.16s ease;
}

.biz-floor:hover {
  background: var(--sunken);
  border-color: var(--line-strong);
}

.biz-floor.selected {
  border-color: var(--primary);
  background: var(--primary-soft);
}

.biz-floor.warn {
  border-left: 3px solid var(--dot-bad);
}

.bf-no {
  width: 48px;
  height: 32px;
  border-radius: 6px;
  background: var(--primary);
  color: var(--on-primary);
  display: grid;
  place-items: center;
  font-weight: 700;
  font-size: 12.5px;
  flex-shrink: 0;
}

.bf-zone {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--sunken);
  color: var(--ink-muted);
  border: 1px solid var(--line);
  flex-shrink: 0;
}

.bf-main { flex: 1; min-width: 0; }
.bf-main strong { display: block; font-size: 13.5px; color: var(--ink); }
.bf-main small { color: var(--ink-muted); font-size: 11.5px; }

.street-side-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-muted);
  margin-bottom: 8px;
}

.road-divider {
  text-align: center;
  padding: 10px;
  margin: 12px 0;
  background: var(--sunken);
  color: var(--ink-muted);
  font-weight: 600;
  font-size: 12.5px;
  border-radius: var(--r-sm);
  border: 1px dashed var(--line-strong);
}

.district-selected-bar {
  margin-top: 12px;
  padding: 10px 14px;
  border-radius: var(--r-sm);
  background: var(--sunken);
  border: 1px solid var(--line-strong);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.district-selected-bar strong {
  display: block;
  font-size: 13.5px;
  color: var(--ink);
}

.district-selected-bar small {
  font-size: 12px;
  color: var(--ink-muted);
}

.rule-card {
  display: grid;
  gap: 10px;
}

.rc-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.rule-flow {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 9px 12px;
  border-radius: 5px;
  background: var(--sunken);
  font-size: 12.5px;
}

.triage-kpi-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 14px;
}

.tks-metrics {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.tks-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 11px;
  border-radius: 8px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  color: var(--ink-muted);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s ease;
}

.tks-pill strong {
  color: var(--ink);
  font-size: 13px;
}

.tks-pill:hover {
  border-color: var(--brand);
}

.tks-pill.active {
  border-color: var(--brand);
  background: var(--brand-soft);
  color: var(--brand);
}

.tks-pill.active strong {
  color: var(--brand);
}

.tks-pill.is-hotline.active {
  border-color: #2563eb;
  background: rgba(37, 99, 235, 0.1);
  color: #1d4ed8;
}

.tks-pill.is-self.active {
  border-color: var(--ok, #16a34a);
  background: var(--ok-soft, #ecfdf5);
  color: var(--ok, #16a34a);
}

.tks-sub,
.tks-warn {
  font-style: normal;
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 999px;
}

.tks-sub {
  background: rgba(37, 99, 235, 0.12);
  color: #1d4ed8;
}

.tks-warn {
  background: var(--status-bad-soft);
  color: var(--status-bad);
}

.head-sub {
  font-size: 12px;
  font-weight: 600;
  color: var(--brand);
}

.sla-banner {
  padding: 8px 11px;
  border-radius: 7px;
  margin-bottom: 10px;
  border: 1px solid var(--line);
  background: var(--sunken);
}

.sla-banner.st-bad {
  border-color: var(--status-bad);
  background: var(--status-bad-soft);
}

.sla-banner.st-warn {
  border-color: #d97706;
  background: rgba(245, 158, 11, 0.1);
}

.sla-banner.st-ok {
  border-color: var(--ok, #16a34a);
  background: var(--ok-soft, #ecfdf5);
}

.sla-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  font-weight: 600;
  margin-bottom: 5px;
}

.sla-head span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.sla-track {
  height: 5px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.1);
  overflow: hidden;
}

.sla-track i {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--brand);
  transition: width 0.25s ease;
}

.sla-banner.st-bad .sla-track i { background: var(--status-bad); }
.sla-banner.st-warn .sla-track i { background: #d97706; }
.sla-banner.st-ok .sla-track i { background: var(--ok, #16a34a); }

.cc-panel-bar {
  padding: 9px 11px;
  border-radius: 7px;
  border: 1px solid var(--line);
  background: var(--surface);
  margin-bottom: 12px;
}

.cc-pb-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-muted);
  margin-bottom: 6px;
}

.cc-pb-head span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.cc-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.cc-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px 2px 9px;
  border-radius: 999px;
  background: var(--brand-soft);
  color: var(--brand);
  font-size: 11.5px;
  font-weight: 600;
}

.cc-pill-rm {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: currentColor;
  opacity: 0.65;
  cursor: pointer;
  padding: 0;
}

.cc-pill-rm:hover {
  opacity: 1;
  background: rgba(0, 0, 0, 0.08);
}

.cc-empty {
  font-size: 12px;
  color: var(--ink-soft);
}

.cc-picker-row {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed var(--line);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.cc-picker-row small {
  font-size: 11.5px;
  color: var(--ink-soft);
}

.cc-add-chip {
  padding: 3px 8px;
  border-radius: 999px;
  border: 1px dashed var(--brand);
  background: transparent;
  color: var(--brand);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}

.cc-add-chip:hover {
  background: var(--brand);
  color: #ffffff;
}

.escalate-note {
  padding: 7px 10px;
  border-radius: 6px;
  background: rgba(245, 158, 11, 0.1);
  border: 1px solid rgba(217, 119, 6, 0.35);
  color: #92400e;
  font-size: 12px;
  margin-bottom: 10px;
}

.rule-card.is-editing {
  border-color: var(--brand);
  box-shadow: 0 0 0 2px var(--brand-soft);
}

.rule-card.is-sim-hit {
  border-color: var(--ok, #16a34a);
  box-shadow: 0 0 0 2px rgba(22, 163, 74, 0.16);
}

.rule-card.is-fallback-card {
  border-style: dashed;
}

.rule-sim-bar {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  align-items: stretch;
  gap: 12px;
  padding: 12px 16px;
  border-top: 1px solid var(--line);
  background: var(--sunken);
}

.rule-sim-controls {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 7px;
  border: 1px solid var(--line);
  background: var(--surface);
}

.rule-sim-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-muted);
}

.rsf-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.rule-sim-result {
  min-width: 0;
  padding: 10px 14px;
  border-radius: 7px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 8px;
}

.rule-sim-result.is-exact {
  border-color: rgba(22, 163, 74, 0.45);
  background: rgba(22, 163, 74, 0.05);
}

.rule-sim-result.is-fallback {
  border-color: rgba(217, 119, 6, 0.45);
  background: rgba(245, 158, 11, 0.07);
}

.rsr-top {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 13px;
  padding-bottom: 7px;
  border-bottom: 1px dashed rgba(15, 23, 42, 0.1);
}

.rsr-title {
  color: var(--ink);
  font-size: 13.5px;
}

.rsr-sla {
  margin-left: auto;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-muted);
}

.rsr-kv-grid {
  display: grid;
  grid-template-columns: minmax(90px, 0.78fr) minmax(160px, 1.35fr) minmax(90px, 0.82fr) minmax(180px, 1.55fr);
  gap: 10px;
  align-items: start;
}

.rsr-kv {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  padding-right: 8px;
  border-right: 1px solid rgba(15, 23, 42, 0.08);
}

.rsr-kv:last-child {
  border-right: none;
  padding-right: 0;
}

.rsr-k {
  font-size: 11px;
  color: var(--ink-soft);
  line-height: 1.3;
}

.rsr-v {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ink);
  line-height: 1.4;
  word-break: break-word;
}

.rsr-sub {
  font-size: 11px;
  color: var(--ink-soft);
  line-height: 1.35;
}

.rule-filter-strip {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
  padding: 10px 16px;
  border-top: 1px solid var(--line);
  background: var(--surface);
}

@media (max-width: 1180px) {
  .rule-sim-bar {
    grid-template-columns: 1fr;
  }
  .rsr-kv-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .rsr-kv {
    border-right: none;
    padding-right: 0;
  }
}

.fallback-lock-tip {
  font-size: 11px;
  color: var(--ink-soft);
  padding: 2px 6px;
  border-radius: 4px;
  background: var(--sunken);
}

.patrol-threshold-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 10px 14px;
}

.ptb-left {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.ptb-title {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  font-weight: 700;
  color: var(--ink);
}

.ptb-current {
  font-size: 13.5px;
  color: var(--brand);
}

.ptb-controls {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.ptb-presets {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

.ptb-custom {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding-left: 12px;
  border-left: 1px solid var(--line);
  font-size: 12px;
  color: var(--ink-muted);
}

.ptb-custom-lbl {
  font-weight: 600;
  color: var(--ink-soft);
  white-space: nowrap;
}

.ptb-time-capsule {
  display: inline-flex;
  align-items: center;
  height: 30px;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.ptb-time-capsule:focus-within {
  border-color: var(--primary, var(--brand));
  box-shadow: 0 0 0 2px var(--primary-soft, var(--brand-soft));
}

.ptb-time-capsule em {
  font-style: normal;
  font-size: 11.5px;
  color: var(--ink-soft);
  margin-left: 1px;
}

.ptb-sep {
  width: 1px;
  height: 14px;
  background: var(--line);
  margin: 0 7px;
}

.ptb-num {
  width: 34px;
  height: 26px;
  border: none;
  outline: none;
  background: transparent;
  color: var(--ink);
  font-size: 13px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  text-align: center;
  padding: 0;
}

.ptb-num::-webkit-inner-spin-button,
.ptb-num::-webkit-outer-spin-button {
  opacity: 0.55;
}

.ptb-current small {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--ink-soft);
}

.inbox-item.is-anom-item {
  border-left: 3px solid var(--status-bad);
  background: rgba(220, 38, 38, 0.04);
}

.inbox-item.is-anom-item.active {
  background: var(--status-bad-soft);
}

.patrol-slider-bar {
  padding: 8px 14px;
  border-top: 1px solid var(--line);
  background: var(--surface);
}

.patrol-seg-wrap {
  border-top: 1px solid var(--line);
  background: var(--surface);
}

.patrol-seg-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 14px;
  background: var(--sunken);
  border-bottom: 1px solid var(--line);
  font-size: 12px;
}

.patrol-seg-head strong {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--ink);
}

.patrol-seg-head small {
  color: var(--status-bad);
  font-weight: 600;
}

.patrol-seg-table tbody tr {
  cursor: pointer;
}

.patrol-seg-table tbody tr.is-active-row {
  background: var(--brand-soft);
}

.patrol-seg-table tbody tr.is-anom-row {
  background: var(--status-bad-soft);
  color: var(--status-bad);
}

.patrol-seg-table tbody tr.is-anom-row th,
.patrol-seg-table tbody tr.is-anom-row td {
  color: var(--status-bad);
}

.patrol-mini-facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 10px;
}

.patrol-mini-facts > div {
  padding: 7px 9px;
  border-radius: 6px;
  background: var(--sunken);
  border: 1px solid var(--line);
}

.patrol-mini-facts span {
  display: block;
  font-size: 11px;
  color: var(--ink-soft);
}

.patrol-mini-facts strong {
  display: block;
  font-size: 12.5px;
  margin-top: 2px;
}

.analysis-toolbar-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 10px 14px;
}

.atb-periods,
.atb-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.atb-label {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--ink-muted);
}

.print-modal-mask {
  position: fixed;
  inset: 0;
  z-index: 9999;
  background: rgba(15, 23, 42, 0.56);
  backdrop-filter: blur(3px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.print-modal-shell {
  width: min(860px, 100%);
  max-height: 90vh;
  background: var(--surface);
  border-radius: 12px;
  box-shadow: 0 24px 60px rgba(15, 23, 42, 0.32);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.print-modal-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--line);
  background: var(--sunken);
  font-size: 13.5px;
}

.print-modal-bar strong {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.print-a4-sheet {
  padding: 24px 28px;
  overflow-y: auto;
  background: #ffffff;
  color: #111827;
  font-size: 12px;
  line-height: 1.55;
}

.a4-red-head {
  text-align: center;
  border-bottom: 2px solid #b81c28;
  padding-bottom: 10px;
  margin-bottom: 12px;
}

.a4-red-head h3 {
  margin: 0 0 4px;
  font-size: 19px;
  color: #b81c28;
  letter-spacing: 2px;
}

.a4-red-head p {
  margin: 0;
  font-size: 12.5px;
  color: #4b5563;
}

.a4-meta {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
  font-size: 11.5px;
  color: #374151;
}

.a4-sec-title {
  font-size: 13px;
  font-weight: 700;
  margin: 12px 0 6px;
  padding-left: 8px;
  border-left: 3px solid #b81c28;
}

.a4-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 11.5px;
  margin-bottom: 10px;
}

.a4-table th,
.a4-table td {
  border: 1px solid #d1d5db;
  padding: 5px 7px;
  text-align: left;
}

.a4-table th {
  background: #f3f4f6;
  font-weight: 700;
}

.a4-signs {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 20px;
  padding-top: 12px;
  border-top: 1px dashed #9ca3af;
  font-size: 12px;
  color: #374151;
}

.rule-form-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.rule-form-grid.is-compact {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.rule-cc-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.rule-cc-chip {
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  color: var(--ink-muted);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}

.rule-cc-chip.active {
  border-color: var(--brand);
  background: var(--brand);
  color: #ffffff;
}

.rule-card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 6px;
  border-top: 1px dashed var(--line);
}

.rule-cc-summary {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--ink-muted);
}

@media (max-width: 768px) {
  .inbox-list {
    max-height: 280px;
  }
  .dual-photo-box {
    grid-template-columns: 1fr;
  }
  .bldg-main-panel {
    height: 520px;
  }
  .bldg-detail-panel {
    max-height: none;
  }
  .bldg-scroll-viewport {
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
  }
  .bldg-roof,
  .bldg-unit-header,
  .bldg-elevation-body {
    min-width: 500px;
  }
  .bldg-toolbar,
  .bldg-legend-bar,
  .status-switch-row,
  .rc-head {
    flex-wrap: wrap;
    gap: 6px;
  }
  .biz-floor {
    flex-wrap: wrap;
    gap: 8px;
  }
  .bs-meta {
    margin-left: 0;
    width: 100%;
  }
  .district-selected-bar {
    flex-direction: column;
    align-items: stretch;
  }
}

@media (max-width: 460px) {
  .podium-shops-grid {
    grid-template-columns: 1fr;
  }
}

.tks-divider {
  width: 1px;
  height: 20px;
  background: var(--line-strong);
  margin: 0 2px;
}

.tks-cat-select {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.map-side-panel {
  display: flex;
  flex-direction: column;
  max-height: 590px;
}

.map-side-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
}

.map-box-chips {
  padding: 6px 9px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--primary) 8%, transparent);
  border: 1px solid color-mix(in srgb, var(--primary) 26%, transparent);
  font-size: 11.5px;
  color: var(--primary);
  font-weight: 600;
}

.map-ev-kpi4 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}

.mek-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  border-radius: 7px;
  border: 1px solid var(--line);
  background: var(--sunken);
  cursor: pointer;
  transition: all 0.14s ease;
}

.mek-card span {
  font-size: 11.5px;
  color: var(--ink-muted);
  font-weight: 600;
}

.mek-card strong {
  font-size: 16px;
  line-height: 1;
}

.mek-card.is-bad strong { color: #dc2626; }
.mek-card.is-warn strong { color: #d97706; }
.mek-card.is-run strong { color: #1d4ed8; }
.mek-card.is-ok strong { color: #16a34a; }

.mek-card:hover,
.mek-card.active {
  border-color: var(--primary);
  background: color-mix(in srgb, var(--primary) 8%, var(--surface));
}

.map-duty-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 5px;
}

.mdg-pill {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 5px 7px;
  border-radius: 6px;
  border: 1px solid var(--line);
  background: var(--surface);
  font-size: 11.5px;
  color: var(--ink-muted);
  cursor: pointer;
  transition: all 0.14s ease;
}

.mdg-pill strong {
  margin-left: auto;
  color: var(--ink);
  font-size: 12px;
}

.mdg-pill:hover,
.mdg-pill.active {
  border-color: var(--primary);
  background: color-mix(in srgb, var(--primary) 9%, var(--surface));
  color: var(--primary);
}

.map-ev-list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.map-ev-list::-webkit-scrollbar {
  display: none;
}

.map-ev-row {
  cursor: pointer;
  transition: border-color 0.14s ease, background 0.14s ease;
}

.map-ev-row.is-map-hl {
  border-color: var(--primary);
  background: color-mix(in srgb, var(--primary) 7%, var(--surface));
}

.map-loc-btn {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 1px 6px;
  border-radius: 4px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  color: var(--ink-muted);
  font-size: 10.5px;
  font-weight: 600;
  cursor: pointer;
}

.map-loc-btn:hover {
  border-color: var(--primary);
  color: var(--primary);
}

.duty-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.closed-loop-bar {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
  margin-bottom: 12px;
}

.clb-step {
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid var(--line);
  background: var(--sunken);
  font-size: 11.5px;
  color: var(--ink-soft);
  text-align: center;
  font-weight: 600;
}

.clb-step.done {
  border-color: rgba(22, 163, 74, 0.35);
  background: rgba(22, 163, 74, 0.08);
  color: #15803d;
}

.clb-step.current {
  border-color: var(--primary);
  background: color-mix(in srgb, var(--primary) 10%, transparent);
  color: var(--primary);
}

.privacy-notice-bar {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 8px 10px;
  border-radius: 6px;
  border: 1px solid rgba(190, 18, 60, 0.25);
  background: rgba(190, 18, 60, 0.06);
  color: #9f1239;
  font-size: 12px;
  margin-bottom: 10px;
}

@media (max-width: 760px) {
  .closed-loop-bar {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.record-typed-card {
  border: 1px solid var(--line-strong);
  border-radius: 8px;
  background: var(--sunken);
  padding: 11px 13px;
  margin-bottom: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.rtc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
}

.rtc-diff-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.rtc-diff-grid > div {
  padding: 8px 10px;
  border-radius: 6px;
  border: 1px solid var(--line);
  background: var(--surface);
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.rtc-diff-grid span {
  font-size: 11px;
  color: var(--ink-soft);
}

.rtc-diff-grid strong {
  font-size: 13px;
  color: var(--ink);
}

.rtc-bldg-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  padding: 7px 10px;
  border-radius: 6px;
  background: var(--surface);
  border: 1px solid var(--line);
  font-size: 12px;
  color: var(--ink-muted);
}

.rtc-bldg-bar b {
  color: var(--ink);
}

.rtc-changes-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.rtc-change-row {
  display: grid;
  grid-template-columns: 92px minmax(0, 1fr) auto minmax(0, 1.1fr);
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border-radius: 6px;
  background: var(--surface);
  border: 1px solid var(--line);
  font-size: 12px;
}

.rcr-field {
  color: var(--ink-soft);
  font-weight: 600;
}

.rcr-before {
  color: var(--ink-muted);
  text-decoration: line-through;
  opacity: 0.78;
}

.rcr-arrow {
  color: var(--ink-soft);
  font-weight: 700;
}

.rcr-after {
  color: #15803d;
}

.rtc-note {
  margin: 0;
  font-size: 12.5px;
  color: var(--ink-muted);
  line-height: 1.5;
}
</style>
