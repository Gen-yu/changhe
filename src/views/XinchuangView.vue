<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { Wifi, WifiOff, ShieldCheck, RefreshCw, Database, Eye, Lock, Users, Plus, RotateCcw, Monitor, Trash2 } from 'lucide-vue-next'
import AppShell from '../components/AppShell.vue'
import GeoMap from '../components/GeoMap.vue'
import ChangheCity3D from '../components/ChangheCity3D.vue'
import {
  store, COMMUNITIES, COCKPIT_MODULES, PATROL_VIEW_SCOPES,
  getAllRoles, getCurrentRole, switchRole, resetRoleConfigs, addCustomRole, addPatrolStaff,
  addAuditLog, showToast, nowStr
} from '../store/appStore'

const router = useRouter()
const role = computed(() => getCurrentRole())
const roleList = computed(() => getAllRoles())
const xc = store.xinchuang
const xcMapView = ref('city3d') // city3d | flat

const scopeOptions = ['全街道', ...COMMUNITIES.map((c) => c.name)]

// 新增自定义角色表单
const showNewRoleForm = ref(false)
const newRoleForm = ref({
  name: '',
  userName: '',
  scope: '全街道',
  defaultCockpitModule: 3,
  patrolViewScope: 'all'
})

function submitNewRole() {
  if (!newRoleForm.value.name.trim()) {
    showToast('请填写岗位角色名称（如：物业专班负责人）')
    return
  }
  addCustomRole({
    ...newRoleForm.value,
    allowedCockpitModules: [0, Number(newRoleForm.value.defaultCockpitModule)]
  })
  newRoleForm.value.name = ''
  newRoleForm.value.userName = ''
  showNewRoleForm.value = false
}

function onRoleScopeChange(r, nextScope) {
  r.scope = nextScope
  if (store.roleId === r.id) {
    store.selectedCommunity = nextScope
  }
  addAuditLog(`调整角色「${r.name}」管辖范围为「${nextScope}」`, '权限变更')
  showToast(`已将「${r.name}」管辖范围调整为「${nextScope}」`)
}

function onRoleDefaultModuleChange(r, nextIdx) {
  const idx = Number(nextIdx)
  r.defaultCockpitModule = idx
  if (!Array.isArray(r.allowedCockpitModules)) r.allowedCockpitModules = [0, 1, 2, 3, 4]
  if (!r.allowedCockpitModules.includes(idx)) {
    r.allowedCockpitModules.push(idx)
    r.allowedCockpitModules.sort((a, b) => a - b)
  }
  const modLabel = COCKPIT_MODULES.find((m) => m.idx === idx)?.label || '全域总览'
  addAuditLog(`设置角色「${r.name}」大屏默认主题为「${modLabel}」`, '权限变更')
  showToast(`已将「${r.name}」大屏默认主题设为「${modLabel}」`)
}

const MODULE_ROUTE_MAP = {
  1: ['/party', '/armed-forces'],
  2: ['/economy'],
  3: ['/governance'],
  4: ['/safety']
}

function syncModuleAllowedRoutes(r) {
  if (!Array.isArray(r.allowedRoutes)) r.allowedRoutes = ['/portal']
  const mods = Array.isArray(r.allowedCockpitModules) ? r.allowedCockpitModules : []
  Object.entries(MODULE_ROUTE_MAP).forEach(([k, paths]) => {
    const enabled = mods.includes(Number(k))
    paths.forEach((p) => {
      const idx = r.allowedRoutes.indexOf(p)
      if (enabled && idx < 0) r.allowedRoutes.push(p)
      else if (!enabled && idx >= 0) r.allowedRoutes.splice(idx, 1)
    })
  })
}

function toggleRoleModule(r, modIdx) {
  if (!Array.isArray(r.allowedCockpitModules)) r.allowedCockpitModules = [0, 1, 2, 3, 4]
  const pos = r.allowedCockpitModules.indexOf(modIdx)
  if (pos >= 0) {
    if (r.allowedCockpitModules.length <= 1) {
      showToast('每个角色至少保留 1 个可见大屏板块')
      return
    }
    r.allowedCockpitModules.splice(pos, 1)
    if (r.defaultCockpitModule === modIdx) {
      r.defaultCockpitModule = r.allowedCockpitModules[0]
    }
  } else {
    r.allowedCockpitModules.push(modIdx)
    r.allowedCockpitModules.sort((a, b) => a - b)
  }
  syncModuleAllowedRoutes(r)
  const modLabel = COCKPIT_MODULES.find((m) => m.idx === modIdx)?.label
  addAuditLog(`${pos >= 0 ? '关闭' : '开通'}角色「${r.name}」的大屏「${modLabel}」板块权限`, '权限变更')
}

function onPatrolScopeChange(r, nextScope) {
  r.patrolViewScope = nextScope
  const lbl = PATROL_VIEW_SCOPES.find((s) => s.value === nextScope)?.label || nextScope
  addAuditLog(`调整角色「${r.name}」轨迹查看权限为「${lbl}」`, '权限变更')
  showToast(`已更新「${r.name}」轨迹权限：${lbl}`)
}

function toggleRolePerm(r, key, label) {
  r[key] = !r[key]
  if (key === 'canDispatch') r.canReturnEvent = r[key]
  addAuditLog(`${r[key] ? '授予' : '收回'}角色「${r.name}」的「${label}」权限`, '权限变更')
}

function toggleRolePlatform(r, routePath, label) {
  if (!Array.isArray(r.allowedRoutes)) r.allowedRoutes = []
  const idx = r.allowedRoutes.indexOf(routePath)
  if (idx >= 0) {
    if (routePath === '/xinchuang' && r.id === 'street_admin') {
      showToast('街道主要领导须保留权限配置台入口')
      return
    }
    r.allowedRoutes.splice(idx, 1)
    if (routePath === '/xinchuang') r.canManagePermissions = false
    if (routePath === '/grid') {
      const mIdx = r.allowedRoutes.indexOf('/mobile')
      if (mIdx >= 0) r.allowedRoutes.splice(mIdx, 1)
    }
    addAuditLog(`收回角色「${r.name}」的公共平台「${label}」访问权限`, '权限变更')
  } else {
    r.allowedRoutes.push(routePath)
    if (routePath === '/xinchuang') r.canManagePermissions = true
    if (routePath === '/grid' && !r.allowedRoutes.includes('/mobile')) {
      r.allowedRoutes.push('/mobile')
    }
    addAuditLog(`开通角色「${r.name}」的公共平台「${label}」访问权限`, '权限变更')
  }
}

// 演示网格员与管辖网格维护
const showNewStaffForm = ref(false)
const newStaffForm = ref({
  staff: '',
  community: '畅和产业社区',
  grid: '商务楼宇二网格'
})

function submitNewStaff() {
  if (!newStaffForm.value.staff.trim()) {
    showToast('请填写新增网格员姓名')
    return
  }
  addPatrolStaff(newStaffForm.value)
  newStaffForm.value.staff = ''
  showNewStaffForm.value = false
}

function removePatrolStaff(id) {
  if (store.patrolRecords.length <= 2) {
    showToast('至少保留 2 名在岗演示网格员')
    return
  }
  const idx = store.patrolRecords.findIndex((p) => p.id === id)
  if (idx >= 0) {
    const [removed] = store.patrolRecords.splice(idx, 1)
    addAuditLog(`移出演示网格员「${removed.staff}（${removed.community}）」`, '人员变更')
    showToast(`已移除网格员「${removed.staff}」`)
  }
}

function toggleOfflineTest() {
  xc.offlineSimulated = !xc.offlineSimulated
  addAuditLog(
    xc.offlineSimulated ? '切换至政务内网纯离线模式，本地信创矢量底图无缝接管' : '恢复政务在线影像底图模式',
    '离线兜底正常'
  )
  showToast(xc.offlineSimulated ? '已切换至纯内网离线态，本地信创矢量底图已无缝接管' : '已恢复在线影像底图模式')
}

function toggleWatermark() {
  xc.watermarkEnabled = !xc.watermarkEnabled
  addAuditLog(`${xc.watermarkEnabled ? '开启' : '关闭'}全屏实名动态防拍水印`, '安全策略变更')
}

function runSyncReconcile() {
  const delta = Math.floor(Math.random() * 18) + 12
  xc.lastSyncTime = nowStr()
  xc.lastSyncCount += delta
  xc.syncChannels[0].todayCount += delta
  addAuditLog(`手动执行与天衢新区大数据局双向对账校验，新增无差错同步 ${delta} 条`, '零差错通过')
  showToast(`对账校验完成！新增同步 ${delta} 条增量数据，异常待复核 0 条`)
}
</script>

<template>
  <AppShell title="权限配置与安全保障中心" subtitle="角色权限与大屏主题在线配置 · 网格人员管辖维护 · 离线矢量兜底与国密审计">
    <!-- 顶部全栈信创体检带 -->
    <div class="grid-4 xc-kpi-grid" style="margin-bottom: 0">
      <div class="sit-card">
        <span>动态权限与人员库</span>
        <strong class="num" style="font-size: 20px">{{ roleList.length }} 角色 · {{ store.personnelDirectory?.length || 0 }} 人</strong>
        <span class="tag st-ok">当前：{{ role.name }}</span>
      </div>
      <div class="sit-card">
        <span>在岗监控网格员</span>
        <strong class="num" style="font-size: 20px">{{ store.patrolRecords.length }} 名样例</strong>
        <span class="tag st-run">支持在线增改管辖网格</span>
      </div>
      <div class="sit-card">
        <span>街道独立信创数据库</span>
        <strong style="font-size: 20px">达梦主备集群</strong>
        <span class="tag st-ok">银河麒麟·统信兼容</span>
      </div>
      <div class="sit-card">
        <span>政务数据主权与同步</span>
        <strong style="font-size: 20px">新区双向互联</strong>
        <span class="tag st-ok">异常待复核 0 条</span>
      </div>
    </div>

    <!-- 核心功能一：可视化动态权限与领导大屏主题配置台（所见即所得 · 即时生效） -->
    <section class="panel">
      <div class="panel-head">
        <h2><Users :size="15" /> 可视化动态权限与领导大屏主题配置台（点击即改 · 即时生效）</h2>
        <div style="display: flex; gap: 6px; flex-wrap: wrap">
          <button type="button" class="btn sm primary" @click="showNewRoleForm = !showNewRoleForm">
            <Plus :size="13" /> {{ showNewRoleForm ? '收起表单' : '新增自定义角色' }}
          </button>
          <button type="button" class="btn sm" @click="resetRoleConfigs">
            <RotateCcw :size="13" /> 恢复默认权限
          </button>
          <button type="button" class="btn sm" :class="{ 'ok-soft': xc.watermarkEnabled }" @click="toggleWatermark">
            <Eye :size="13" /> {{ xc.watermarkEnabled ? '防拍水印开' : '开启水印' }}
          </button>
          <button type="button" class="btn sm" @click="router.push('/cockpit')">
            <Monitor :size="13" /> 去大屏验证效果 ›
          </button>
        </div>
      </div>

      <!-- 新增自定义角色表单 -->
      <div v-if="showNewRoleForm" class="panel-body perm-add-bar">
        <div class="perm-add-grid">
          <div class="form-field">
            <label>角色 / 岗位名称</label>
            <input v-model="newRoleForm.name" class="field-input" placeholder="如：物业专班分管负责人" />
          </div>
          <div class="form-field">
            <label>人员姓名</label>
            <input v-model="newRoleForm.userName" class="field-input" placeholder="如：孙明" />
          </div>
          <div class="form-field">
            <label>管辖范围</label>
            <select v-model="newRoleForm.scope" class="field-input">
              <option v-for="sc in scopeOptions" :key="sc" :value="sc">{{ sc }}</option>
            </select>
          </div>
          <div class="form-field">
            <label>大屏默认主题</label>
            <select v-model.number="newRoleForm.defaultCockpitModule" class="field-input">
              <option v-for="m in COCKPIT_MODULES" :key="m.idx" :value="m.idx">{{ m.label }}</option>
            </select>
          </div>
          <div class="form-field">
            <label>轨迹查看权限</label>
            <select v-model="newRoleForm.patrolViewScope" class="field-input">
              <option v-for="ps in PATROL_VIEW_SCOPES" :key="ps.value" :value="ps.value">{{ ps.label }}</option>
            </select>
          </div>
        </div>
        <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px">
          <button type="button" class="btn sm" @click="showNewRoleForm = false">取消</button>
          <button type="button" class="btn sm primary" @click="submitNewRole">保存并添加角色</button>
        </div>
      </div>

      <div class="table-wrapper" tabindex="0" role="region" aria-label="可视化动态权限配置矩阵">
        <table class="data-table perm-matrix-table">
          <thead>
            <tr>
              <th scope="col">岗位角色与人员</th>
              <th scope="col">管辖社区范围</th>
              <th scope="col">大屏默认主题</th>
              <th scope="col">大屏与后台板块（点按开关）</th>
              <th scope="col">公共能力平台（点按开关）</th>
              <th scope="col">网格员轨迹权限</th>
              <th scope="col">事件操作权限</th>
              <th scope="col">切换体验</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in roleList" :key="r.id" :class="{ 'is-cur-role': store.roleId === r.id }">
              <th scope="row">
                <div class="pm-role-cell">
                  <strong>{{ r.name }}</strong>
                  <small>{{ r.userName }} · {{ r.dept }}</small>
                </div>
              </th>
              <td>
                <select
                  class="pm-select"
                  :value="r.scope"
                  @change="onRoleScopeChange(r, $event.target.value)"
                >
                  <option v-for="sc in scopeOptions" :key="sc" :value="sc">{{ sc }}</option>
                </select>
              </td>
              <td>
                <select
                  class="pm-select"
                  :value="r.defaultCockpitModule"
                  @change="onRoleDefaultModuleChange(r, $event.target.value)"
                >
                  <option v-for="m in COCKPIT_MODULES" :key="m.idx" :value="m.idx">{{ m.label }}</option>
                </select>
              </td>
              <td>
                <div class="pm-chip-group">
                  <button
                    v-for="m in COCKPIT_MODULES"
                    :key="m.idx"
                    type="button"
                    class="pm-chip"
                    :class="{ active: (r.allowedCockpitModules || []).includes(m.idx) }"
                    :title="`点击${(r.allowedCockpitModules || []).includes(m.idx) ? '隐藏' : '开通'}「${m.label}」板块`"
                    @click="toggleRoleModule(r, m.idx)"
                  >
                    {{ m.short }}
                  </button>
                </div>
              </td>
              <td>
                <div class="pm-chip-group">
                  <button type="button" class="pm-chip is-plat" :class="{ active: (r.allowedRoutes || []).includes('/grid') }" @click="toggleRolePlatform(r, '/grid', '网格治理中心')">网格</button>
                  <button type="button" class="pm-chip is-plat" :class="{ active: (r.allowedRoutes || []).includes('/data-direct') }" @click="toggleRolePlatform(r, '/data-direct', '数据直达')">直达</button>
                  <button type="button" class="pm-chip is-plat" :class="{ active: (r.allowedRoutes || []).includes('/xinchuang') }" @click="toggleRolePlatform(r, '/xinchuang', '权限与安全保障')">权限台</button>
                </div>
              </td>
              <td>
                <select
                  class="pm-select"
                  :value="r.patrolViewScope || 'all'"
                  @change="onPatrolScopeChange(r, $event.target.value)"
                >
                  <option v-for="ps in PATROL_VIEW_SCOPES" :key="ps.value" :value="ps.value">{{ ps.label }}</option>
                </select>
              </td>
              <td>
                <div class="pm-chip-group">
                  <button type="button" class="pm-chip is-biz" :class="{ active: r.canDispatch }" @click="toggleRolePerm(r, 'canDispatch', '事件派单')">派单</button>
                  <button type="button" class="pm-chip is-biz" :class="{ active: r.canCloseEvent }" @click="toggleRolePerm(r, 'canCloseEvent', '复核销号')">销号</button>
                  <button type="button" class="pm-chip is-biz" :class="{ active: r.canViewCc }" @click="toggleRolePerm(r, 'canViewCc', '抄送知晓')">抄送</button>
                  <button type="button" class="pm-chip is-biz" :class="{ active: r.canConfigRules }" @click="toggleRolePerm(r, 'canConfigRules', '调规则')">调规则</button>
                </div>
              </td>
              <td>
                <button
                  type="button"
                  class="btn sm"
                  :class="store.roleId === r.id ? 'ok-soft' : 'primary'"
                  @click="switchRole(r.id)"
                >
                  {{ store.roleId === r.id ? '当前视角' : '切换体验' }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 核心功能二：演示网格员与管辖网格在线维护 -->
    <section class="panel">
      <div class="panel-head">
        <h2>网格员与管辖社区在线维护（实时同步轨迹台与工作量考核）</h2>
        <button type="button" class="btn sm primary" @click="showNewStaffForm = !showNewStaffForm">
          <Plus :size="13" /> {{ showNewStaffForm ? '收起表单' : '新增网格员' }}
        </button>
      </div>
      <div v-if="showNewStaffForm" class="panel-body perm-add-bar">
        <div class="perm-add-grid is-staff">
          <div class="form-field">
            <label>网格员姓名</label>
            <input v-model="newStaffForm.staff" class="field-input" placeholder="如：林浩" />
          </div>
          <div class="form-field">
            <label>分配社区（17+1 社区）</label>
            <select v-model="newStaffForm.community" class="field-input">
              <option v-for="c in COMMUNITIES" :key="c.id" :value="c.name">{{ c.name }}</option>
            </select>
          </div>
          <div class="form-field">
            <label>责任网格</label>
            <input v-model="newStaffForm.grid" class="field-input" placeholder="如：第二网格" />
          </div>
          <div style="display: flex; align-items: flex-end; gap: 6px">
            <button type="button" class="btn sm primary" @click="submitNewStaff">确认添加</button>
            <button type="button" class="btn sm" @click="showNewStaffForm = false">取消</button>
          </div>
        </div>
      </div>
      <div class="table-wrapper" tabindex="0" role="region" aria-label="网格员管辖范围配置表">
        <table class="data-table">
          <thead>
            <tr>
              <th scope="col">网格员姓名</th>
              <th scope="col">所属社区（可调）</th>
              <th scope="col">责任网格（可调）</th>
              <th scope="col">APP 定位授权</th>
              <th scope="col" class="num">今日巡查里程</th>
              <th scope="col">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in store.patrolRecords" :key="p.id">
              <th scope="row">{{ p.staff }}</th>
              <td>
                <select
                  class="pm-select"
                  :value="p.community"
                  @change="p.community = $event.target.value; addAuditLog(`调整网格员「${p.staff}」归属社区为「${p.community}」`, '人员调配'); showToast(`已将 ${p.staff} 调配至 ${p.community}`)"
                >
                  <option v-for="c in COMMUNITIES" :key="c.id" :value="c.name">{{ c.name }}</option>
                </select>
              </td>
              <td>
                <input
                  v-model="p.grid"
                  class="pm-input"
                  @change="addAuditLog(`调整网格员「${p.staff}」责任网格为「${p.grid}」`, '人员调配')"
                />
              </td>
              <td>
                <button
                  type="button"
                  class="pm-chip"
                  :class="{ active: p.locationPermission !== false }"
                  @click="p.locationPermission = p.locationPermission === false; addAuditLog(`${p.locationPermission ? '开启' : '关闭'}网格员「${p.staff}」定位权限`, '定位管控')"
                >
                  {{ p.locationPermission === false ? '定位已关' : '定位已授权' }}
                </button>
              </td>
              <td class="num">{{ p.km }} 公里</td>
              <td>
                <button type="button" class="btn sm bad-soft" title="移除网格员" @click="removePatrolStaff(p.id)">
                  <Trash2 :size="12" /> 移除
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 政务内网离线底图与信创库对账 -->
    <div class="grid-2" style="margin-bottom: 0">
      <section class="panel" style="display: flex; flex-direction: column">
        <div class="panel-head">
          <h2>政务内网离线底图应急切换</h2>
          <div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap">
            <div class="ui-tabs" style="padding: 2px">
              <button type="button" :class="{ active: xcMapView === 'city3d' }" @click="xcMapView = 'city3d'">本地三维</button>
              <button type="button" :class="{ active: xcMapView === 'flat' }" @click="xcMapView = 'flat'">平面矢量</button>
            </div>
            <button
              type="button"
              class="btn sm"
              :class="xc.offlineSimulated ? 'bad-soft' : 'primary'"
              @click="toggleOfflineTest"
            >
              <component :is="xc.offlineSimulated ? Wifi : WifiOff" :size="14" />
              <span>{{ xc.offlineSimulated ? '恢复在线影像底图' : '切换纯内网离线底图' }}</span>
            </button>
          </div>
        </div>
        <div class="xc-map-box">
          <ChangheCity3D
            v-if="xcMapView === 'city3d'"
            mode="hub"
            :dark="false"
            :compact="true"
            :events="store.events"
            @webgl-fallback="xcMapView = 'flat'"
          />
          <GeoMap v-else mode="hub" :base-mode="xc.offlineSimulated ? 'gov' : 'aerial'" />
        </div>
        <div class="panel-body" style="border-top: var(--hair) solid var(--line); font-size: 12.5px; color: var(--ink-muted)">
          当前运行态：{{ xc.offlineSimulated ? '纯内网离线模式运行中，本地 4,205 栋三维白模与信创矢量底图零外网依赖无缝接管。' : '政务常态运行中，本地离线三维白模与在线影像均可一键切换，保障政务内网断联不中断。' }}
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <h2><Database :size="15" /> 存量数据回迁与信创库对账</h2>
          <span class="tag st-ok">原公网库已停写</span>
        </div>
        <div class="table-wrapper" tabindex="0" role="region" aria-label="存量数据迁移对账表">
          <table class="data-table">
            <thead>
              <tr>
                <th scope="col">存量数据域</th>
                <th scope="col" class="num">原公网库</th>
                <th scope="col" class="num">清洗</th>
                <th scope="col" class="num">达梦入库</th>
                <th scope="col">结论</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="m in xc.migrationTables" :key="m.domain">
                <th scope="row">{{ m.domain }}</th>
                <td class="num">{{ m.oldCount.toLocaleString() }}</td>
                <td class="num">{{ m.cleaned }}</td>
                <td class="num"><strong>{{ m.newCount.toLocaleString() }}</strong></td>
                <td><span class="tag st-ok">{{ m.status }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <!-- 天衢新区大数据局双向同步实况 -->
    <section class="panel">
      <div class="panel-head">
        <h2><ShieldCheck :size="15" /> 天衢新区大数据局双向同步实况</h2>
        <button type="button" class="btn sm primary" @click="runSyncReconcile">
          <RefreshCw :size="13" /> 立即执行一次对账校验
        </button>
      </div>
      <div class="panel-body" style="padding-bottom: 8px; font-size: 12.5px; color: var(--brand-text)">
        最近同步：<strong>{{ xc.lastSyncTime }}</strong> · 本日累计无差错同步 <strong class="num">{{ xc.lastSyncCount }}</strong> 条 · 异常 0 条
      </div>
      <div class="table-wrapper" tabindex="0" role="region" aria-label="区大数据局同步通道">
        <table class="data-table">
          <thead>
            <tr>
              <th scope="col">共享数据通道</th>
              <th scope="col">流向</th>
              <th scope="col">今日增量</th>
              <th scope="col">基层减负成效</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="ch in xc.syncChannels" :key="ch.name">
              <th scope="row">{{ ch.name }}</th>
              <td>{{ ch.direction }}</td>
              <td class="num">{{ ch.todayCount }} 条</td>
              <td><span class="tag st-ok">{{ ch.exemptItems }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 关键操作不可篡改安全审计台账（R49） -->
    <section class="panel">
      <div class="panel-head">
        <h2><Lock :size="15" /> 全系统关键操作国密安全审计台账</h2>
        <span class="num">实时记录 {{ xc.auditLogs.length }} 条</span>
      </div>
      <div class="table-wrapper" tabindex="0" role="region" aria-label="安全审计日志">
        <table class="data-table">
          <thead>
            <tr>
              <th scope="col">操作时间</th>
              <th scope="col">操作人与角色</th>
              <th scope="col">辖区范围</th>
              <th scope="col">操作事项明细</th>
              <th scope="col">审计结果</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(lg, idx) in xc.auditLogs" :key="idx">
              <th scope="row" class="num">{{ lg.time }}</th>
              <td>{{ lg.operator }}（{{ lg.role }}）</td>
              <td>{{ lg.scope }}</td>
              <td>{{ lg.action }}</td>
              <td><span class="tag" :class="lg.result.includes('拦截') ? 'st-bad' : 'st-ok'">{{ lg.result }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </AppShell>
</template>

<style scoped>
.xc-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.xc-card > span:first-child {
  font-size: 12px;
  color: var(--ink-soft);
}

.xc-card strong {
  font-size: 15px;
  color: var(--ink);
}

.xc-map-box {
  height: 330px;
  overflow: hidden;
  flex-shrink: 0;
}

.perm-add-bar {
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
  background: var(--sunken);
}

.perm-add-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
}

.perm-add-grid.is-staff {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.perm-matrix-table tbody tr.is-cur-role {
  background: var(--brand-soft);
}

.pm-role-cell {
  max-width: 154px;
}

.pm-role-cell strong {
  display: block;
  font-size: 12.5px;
  white-space: nowrap;
}

.pm-role-cell small {
  display: block;
  font-size: 11px;
  color: var(--ink-soft);
  margin-top: 2px;
  white-space: normal;
  line-height: 1.3;
}

.pm-select,
.pm-input {
  height: 30px;
  padding: 0 20px 0 7px;
  border-radius: 6px;
  border: 1px solid var(--line-strong);
  background-color: var(--surface);
  color: var(--ink);
  font-size: 12px;
  min-width: 92px;
  max-width: 126px;
  white-space: nowrap;
}

.pm-input {
  padding: 0 8px;
}

.perm-matrix-table thead th {
  white-space: nowrap;
}

.perm-matrix-table :deep(th),
.perm-matrix-table :deep(td),
.perm-matrix-table th,
.perm-matrix-table td {
  padding: 8px 7px;
}

.pm-chip-group {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  min-width: 96px;
}

.pm-chip {
  padding: 3px 8px;
  border-radius: 6px;
  border: 1px solid var(--line);
  background: var(--sunken);
  color: var(--ink-soft);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.14s ease;
}

.pm-chip:hover {
  border-color: var(--line-strong);
  color: var(--ink);
}

.pm-chip.active {
  border-color: rgba(29, 78, 216, 0.34);
  background: rgba(29, 78, 216, 0.09);
  color: #1d4ed8;
}

.pm-chip.is-biz.active {
  border-color: rgba(21, 128, 61, 0.34);
  background: rgba(22, 163, 74, 0.1);
  color: #15803d;
}

.pm-chip.is-plat.active {
  border-color: rgba(180, 83, 9, 0.34);
  background: rgba(217, 119, 6, 0.1);
  color: #b45309;
}

:deep(.data-table th),
:deep(.data-table td) {
  padding: 8px 9px;
  font-size: 12.5px;
}

@media (max-width: 1100px) {
  .perm-add-grid,
  .perm-add-grid.is-staff {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .xc-kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .xc-kpi-grid .sit-card strong {
    font-size: 16px !important;
  }
  .xc-map-box {
    height: 260px;
  }
}
</style>
