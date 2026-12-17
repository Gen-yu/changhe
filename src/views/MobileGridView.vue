<script setup>
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  Camera, MapPin, ShieldAlert, CheckCircle2, Bell, Navigation, Send, Users, ArrowUpRight, RefreshCw, BarChart3, ChevronDown, ChevronUp, Building2, Car
} from 'lucide-vue-next'
import AppShell from '../components/AppShell.vue'
import AppSelect from '../components/AppSelect.vue'
import EvidencePhoto from '../components/EvidencePhoto.vue'
import CcLeaderPicker from '../components/CcLeaderPicker.vue'
import {
  store, COMMUNITIES, GRID_DUTIES, SAFETY_HAZARD_SUBTYPES, VEHICLE_RISK_TYPES, CARE_TAG_OPTIONS, FALLBACK_SUBTYPE_LABEL,
  getDutyMeta, getCurrentRole, getEffectiveCommunity,
  getDefaultCcForEvent, resolveRuleCcLabels, matchEventRule,
  addAuditLog, showToast, nowStr
} from '../store/appStore'
import {
  getCommunityBuildingsList, buildBuildingDetail, applyBuildingFloorRecordUpdate
} from '../utils/cockpitBuildingIndex'
import { buildScenePhoto } from '../utils/sampleImages'

const router = useRouter()
const role = computed(() => getCurrentRole())
const scope = computed(() => getEffectiveCommunity())

const mTab = ref('report') // report | todo | patrol | summary
const todoSubTab = ref('active') // active | selfClosed
const checkedIn = ref(true)
const sensitiveAlertOpen = ref(false)
const ccExpanded = ref(false)

const defaultComm = scope.value !== '全街道' ? scope.value : '德馨社区'

const PROMO_FORMATS = ['入户发放', '广场宣讲', '商户走访', '线上群宣']
const ROOM_STATUS_OPTIONS = ['自住', '出租', '空置']
const SAFETY_STATUS_OPTIONS = ['达标', '待复查', '重点整改']
const SHOP_STATUS_OPTIONS = ['正常在营', '变更经营者', '停业注销']
const VEHICLE_OP_TYPES = ['新增登记', '状态更新', '驶离核销']
const KEY_PERSON_STATES = ['情绪稳定·活动轨迹正常', '近期情绪波动·需重点关注', '发现反常苗头·立即预警']

const DUTY_PRESET_DEFAULTS = {
  基础信息采集维护: {
    defaultMode: '自办闭环',
    placeholderSelf: '如：核实本网格流动人口迁入及房屋租住信息',
    placeholderUp: '如：居民集中反映背街路灯偏暗，上报社情民意诉求',
    desc: '入户采集核验网格内实有人口、房屋、单位及重点车辆变动信息，同步收集社情民意。',
    selfResult: '已完成基础台账核实更新，同步写回社区底数。'
  },
  矛盾纠纷排查化解: {
    defaultMode: '自办闭环',
    placeholderSelf: '如：单元楼道杂物引发邻里口角，现场就地调解化解',
    placeholderUp: '如：物业费及渗水争议复杂，申请社区调委会联动化解',
    desc: '走访排查婚姻家庭、邻里、房产物业、劳动社保等矛盾纠纷，核实双方诉求。',
    selfResult: '经现场耐心沟通劝导，双方已达成和解共识，实现小矛盾不出网格就地化解。'
  },
  公共安全隐患排查: {
    defaultMode: '上报协调',
    placeholderSelf: '如：楼道电动车违规停放，已现场劝改移至充电棚',
    placeholderUp: '如：3号楼消防通道堵塞/沿街餐饮软管老化/围墙裂缝隐患',
    desc: '开展消防、交通、市场、人身四类公共安全隐患排查，已拍照定位并标记风险点。',
    selfResult: '已当场督促责任人清理隐患、消除安全风险，并留存整改前后对比照。'
  },
  治安防范协管: {
    defaultMode: '自办闭环',
    placeholderSelf: '如：完成辖区出租房屋 6 户租户信息巡查核对无异常',
    placeholderUp: '如：城中村出租院落疑似无证非法加工，直报警网联勤',
    desc: '巡查流动人口、出租房屋及城中村/校园周边重点区域，掌握治安动态与可疑线索。',
    selfResult: '已完成重点区域治安巡查与出租屋用途核对，未发现违法犯罪异常线索。'
  },
  重点人员协管: {
    defaultMode: '自办闭环',
    placeholderSelf: '如：完成重点协管对象常态走访，近期活动轨迹平稳',
    placeholderUp: '如：重点协管对象情绪反常并扬言滋事，红色预警直报',
    desc: '【隐私脱敏】按职责走访掌握重点人员基本情况与日常活动轨迹，不录入身份证号。',
    selfResult: '已完成例行走访，该重点协管对象（已脱敏）近期生活与活动轨迹平稳无异常。'
  },
  法律法规政策宣传: {
    defaultMode: '自办闭环',
    placeholderSelf: '如：在社区广场开展平安法治反诈与文明公约入户宣讲',
    placeholderUp: '如：申请街道普法办联合社区开展大型法治专场宣讲',
    desc: '面向居民与商户开展平安法治、治安防范、平安家庭创建及社会主义核心价值观宣传。',
    selfResult: '已完成现场宣传活动并拍照留痕，自动计入本月工作量统计。'
  }
}

function getSubTypeOptionsForCat(cat) {
  const duty = getDutyMeta(cat)
  const ruleSubs = store.eventRules
    .filter((r) => r.category === cat && !r.isFallback)
    .map((r) => r.subType)
  const merged = Array.from(new Set([...(duty.subTypes || []), ...ruleSubs]))
  return [...merged, FALLBACK_SUBTYPE_LABEL]
}

// 模板 1（基础采集）专属状态：直连三维地图楼栋档案 + 重点车辆单车登记 + 社情民意上报
const baseSubMode = ref('building') // building（地图楼栋直连） | vehicle（重点车辆单车） | appeal（社情民意）
const selectedBldgIdx = ref('')
const selectedUnit = ref('一单元')
const selectedFloorKey = ref('')
const selectedRoomKey = ref('')
const selectedShopDoor = ref('')

const bldgEditForm = ref({
  status: '自住',
  peopleCount: 2,
  tenant: '',
  careTags: [],
  company: '',
  employees: 20,
  safety: '达标',
  shopStatus: '正常在营',
  note: '',
  attachPhoto: false
})

const vehicleForm = ref({
  opType: '新增登记',
  plate: '鲁N·85A21',
  vehicleType: VEHICLE_RISK_TYPES[0],
  location: '',
  note: '巡查发现该重点车辆近期夜间停放本网格路段，已核对所属单位与联系方式。',
  attachPhoto: false
})

function maskOwnerName(name) {
  if (!name) return '—'
  if (name.length <= 2) return `${name[0]}*`
  return `${name[0]}*${name[name.length - 1]}`
}

// 模板 3（治安协管 / 重点人员）专属状态
const patrolClueForm = ref({
  keyCode: 'DX-K08',
  keyState: '情绪稳定·活动轨迹正常',
  attachPhoto: false
})

// 模板 4（法治宣传）专属状态
const promoForm = ref({
  format: '广场宣讲',
  audienceCount: 45,
  materialCount: 40
})

const reportForm = ref({
  handleMode: '自办闭环', // 自办闭环 | 上报协调
  category: '基础信息采集维护',
  subType: '实有人口与房屋信息更新',
  title: '',
  community: defaultComm,
  address: `${defaultComm} · 第一网格巡查片区`,
  buildingIndex: '',
  description: DUTY_PRESET_DEFAULTS['基础信息采集维护'].desc,
  selfResult: DUTY_PRESET_DEFAULTS['基础信息采集维护'].selfResult,
  escalateTo: '按权责清单自动分拨处置',
  ccLeaders: [],
  photoAttached: true
})

const reportCoord = ref({ lat: null, lng: null, source: '' })

const activeTemplateType = computed(() => {
  const c = reportForm.value.category
  if (c === '基础信息采集维护') return 'base'
  if (c === '矛盾纠纷排查化解' || c === '公共安全隐患排查') return 'issue'
  if (c === '治安防范协管' || c === '重点人员协管') return 'patrol_clue'
  return 'promo'
})

// 读取当前社区在三维地图上的真实楼栋列表
const communityBuildings = computed(() => getCommunityBuildingsList(reportForm.value.community, 24))

const buildingSelectOptions = computed(() =>
  communityBuildings.value.map((b) => {
    const tag = b.category === 'commercial' ? '商务楼宇' : b.category === 'district' ? '沿街商铺' : '住宅楼'
    const star = b.profileKey ? '★ ' : ''
    return {
      value: b.index,
      label: `${star}${b.name}（${b.floors}层·${tag}）`
    }
  })
)

const issueBuildingOptions = computed(() => [
  { value: '', label: '不关联楼栋（按手填/当前定位落点）' },
  ...buildingSelectOptions.value
])

function fillCurrentLocation(target = 'report') {
  if (!gpsEnabled.value) {
    showToast('当前未开启定位权限，请先点击顶部「授权开启」后再填入当前位置')
    return
  }
  const pt = latestTrackPt.value
  const placeText = pt?.place || `${reportForm.value.community} · 当前巡查点位`
  if (target === 'vehicle') {
    vehicleForm.value.location = placeText
  } else {
    reportForm.value.address = placeText
    reportForm.value.buildingIndex = ''
  }
  reportCoord.value = {
    lat: pt?.lat ?? null,
    lng: pt?.lng ?? null,
    source: 'gps'
  }
  showToast(`已填入当前定位：${placeText}`)
}

const selectedBldg = computed(() =>
  communityBuildings.value.find((b) => b.index === selectedBldgIdx.value) || communityBuildings.value[0] || null
)

const selectedBldgDetail = computed(() => {
  // 显式追踪响应式档案与覆盖层，确保修改后地图档案摘要实时刷新
  void store.buildingOverrides
  void store.buildingProfiles
  return selectedBldg.value ? buildBuildingDetail(selectedBldg.value, store) : null
})

// 住宅楼层选项
const residentialUnits = computed(() => {
  const d = selectedBldgDetail.value
  if (d?.mode === 'residential-full') return d.profile.units || ['一单元', '二单元']
  return []
})

const residentialFloorOptions = computed(() => {
  const d = selectedBldgDetail.value
  if (!d) return []
  if (d.mode === 'residential-full') {
    return (d.profile.floors || []).map((f) => ({ value: String(f), label: `${f} 层` }))
  }
  if (d.mode === 'residential-lite') {
    return (d.generatedFloors || []).map((f) => ({ value: String(f.floor), label: `${f.floor} 层` }))
  }
  return []
})

const residentialRoomOptions = computed(() => {
  const d = selectedBldgDetail.value
  if (!d) return []
  if (d.mode === 'residential-full') {
    const u = selectedUnit.value || d.profile.units?.[0] || '一单元'
    const fl = String(selectedFloorKey.value || d.profile.floors?.[0] || 18)
    const keys = Object.keys(d.profile.rooms || {}).filter((k) => k.startsWith(`${u}-${fl}`) && k.length === `${u}-${fl}`.length + 2)
    return keys.map((k) => {
      const r = d.profile.rooms[k]
      return { value: k, label: `${r.room} 室（${r.status}·${r.peopleCount}人）` }
    })
  }
  if (d.mode === 'residential-lite') {
    const flObj = (d.generatedFloors || []).find((f) => String(f.floor) === String(selectedFloorKey.value)) || d.generatedFloors?.[0]
    return (flObj?.rooms || []).map((r) => ({
      value: r.room,
      label: `${r.room} 室（${r.status}·${r.peopleCount}人）`
    }))
  }
  return []
})

const currentResidentialRoom = computed(() => {
  const d = selectedBldgDetail.value
  if (!d) return null
  if (d.mode === 'residential-full') {
    return d.profile.rooms?.[selectedRoomKey.value] || null
  }
  if (d.mode === 'residential-lite') {
    for (const fl of d.generatedFloors || []) {
      const found = fl.rooms.find((r) => r.room === selectedRoomKey.value)
      if (found) return found
    }
  }
  return null
})

// 商务楼宇楼层列表与当前楼层
const commercialFloorList = computed(() => {
  const d = selectedBldgDetail.value
  if (!d) return []
  if (d.mode === 'commercial-full') return d.profile.floors || []
  if (d.mode === 'commercial-lite') return d.generatedFloors || []
  return []
})

const commercialFloorOptions = computed(() =>
  commercialFloorList.value.map((f) => ({
    value: f.floor,
    label: `${f.floor} · ${f.company}`
  }))
)

const currentCommercialFloor = computed(() =>
  commercialFloorList.value.find((f) => f.floor === selectedFloorKey.value) || commercialFloorList.value[0] || null
)

// 沿街商铺列表与当前商铺
const districtShopList = computed(() => {
  const d = selectedBldgDetail.value
  if (d?.mode !== 'district-full') return []
  return [...(d.profile.northShops || []), ...(d.profile.southShops || [])]
})

const districtShopOptions = computed(() =>
  districtShopList.value.map((s) => ({
    value: s.door,
    label: `${s.door} · ${s.name}`
  }))
)

const currentDistrictShop = computed(() =>
  districtShopList.value.find((s) => s.door === selectedShopDoor.value) || districtShopList.value[0] || null
)

function syncBuildingSelectionDefaults() {
  const d = selectedBldgDetail.value
  if (!d) return
  if (d.mode === 'residential-full') {
    selectedUnit.value = d.profile.units?.[0] || '一单元'
    selectedFloorKey.value = String(d.profile.floors?.[0] || 18)
    const firstRm = residentialRoomOptions.value[0]?.value || ''
    selectedRoomKey.value = firstRm
  } else if (d.mode === 'residential-lite') {
    selectedFloorKey.value = String(d.generatedFloors?.[0]?.floor || '')
    const firstRm = residentialRoomOptions.value[0]?.value || ''
    selectedRoomKey.value = firstRm
  } else if (d.mode === 'commercial-full' || d.mode === 'commercial-lite') {
    selectedFloorKey.value = commercialFloorList.value[0]?.floor || ''
  } else if (d.mode === 'district-full') {
    selectedShopDoor.value = districtShopList.value[0]?.door || ''
  }
}

function hydrateEditFormFromCurrentRecord() {
  const d = selectedBldgDetail.value
  if (!d) return
  if (d.mode.startsWith('residential') && currentResidentialRoom.value) {
    const r = currentResidentialRoom.value
    bldgEditForm.value.status = r.status || '自住'
    bldgEditForm.value.peopleCount = Number(r.peopleCount ?? 0)
    bldgEditForm.value.tenant = r.tenant || ''
    bldgEditForm.value.careTags = [...(r.careTags || [])]
    bldgEditForm.value.note = ''
  } else if (d.mode.startsWith('commercial') && currentCommercialFloor.value) {
    const fl = currentCommercialFloor.value
    bldgEditForm.value.company = fl.company || ''
    bldgEditForm.value.employees = Number(fl.employees ?? 0)
    bldgEditForm.value.safety = fl.safety || '达标'
    bldgEditForm.value.note = ''
  } else if (d.mode === 'district-full' && currentDistrictShop.value) {
    const s = currentDistrictShop.value
    bldgEditForm.value.company = s.name || ''
    bldgEditForm.value.shopStatus = s.status || '正常在营'
    bldgEditForm.value.safety = s.safety || '达标'
    bldgEditForm.value.note = ''
  }
}

function toggleCareTag(tag) {
  const idx = bldgEditForm.value.careTags.indexOf(tag)
  if (idx >= 0) bldgEditForm.value.careTags.splice(idx, 1)
  else bldgEditForm.value.careTags.push(tag)
}

watch(
  communityBuildings,
  (list) => {
    if (!list.length) {
      selectedBldgIdx.value = ''
      return
    }
    if (!list.some((b) => b.index === selectedBldgIdx.value)) {
      selectedBldgIdx.value = list[0].index
    }
  },
  { immediate: true }
)

watch(
  selectedBldgIdx,
  () => {
    syncBuildingSelectionDefaults()
    hydrateEditFormFromCurrentRecord()
  },
  { immediate: true }
)

watch(
  [selectedUnit, selectedFloorKey],
  () => {
    const d = selectedBldgDetail.value
    if (d?.mode?.startsWith('residential')) {
      const opts = residentialRoomOptions.value
      if (opts.length && !opts.some((o) => o.value === selectedRoomKey.value)) {
        selectedRoomKey.value = opts[0].value
      }
    }
    hydrateEditFormFromCurrentRecord()
  }
)

watch([selectedRoomKey, selectedShopDoor], () => {
  hydrateEditFormFromCurrentRecord()
})

watch(
  () => bldgEditForm.value.status,
  (st) => {
    if (st === '空置') bldgEditForm.value.peopleCount = 0
    else if (bldgEditForm.value.peopleCount === 0) bldgEditForm.value.peopleCount = 2
  }
)

const activeDutyMeta = computed(() => getDutyMeta(reportForm.value.category))
const activeDutyPreset = computed(() => DUTY_PRESET_DEFAULTS[reportForm.value.category] || DUTY_PRESET_DEFAULTS['公共安全隐患排查'])
const subTypeOptions = computed(() => getSubTypeOptionsForCat(reportForm.value.category))

function shouldAutoCc() {
  const t = activeTemplateType.value
  if (t === 'base') return baseSubMode.value === 'appeal'
  if (t === 'promo') return false
  if (t === 'patrol_clue') return reportForm.value.handleMode === '上报协调'
  return true
}

function syncDefaultCc() {
  if (!shouldAutoCc()) {
    reportForm.value.ccLeaders = []
    return
  }
  const sub = activeTemplateType.value === 'base' && baseSubMode.value === 'appeal'
    ? '社情民意与治理诉求上报'
    : reportForm.value.subType
  reportForm.value.ccLeaders = computeRecommendedCc(reportForm.value.community, reportForm.value.category, sub)
}

function selectDuty(dutyName) {
  reportForm.value.category = dutyName
  ccExpanded.value = false
  const preset = DUTY_PRESET_DEFAULTS[dutyName]
  if (preset) {
    reportForm.value.handleMode = preset.defaultMode
    reportForm.value.description = preset.desc
    reportForm.value.selfResult = preset.selfResult
  }
  const opts = getSubTypeOptionsForCat(dutyName)
  reportForm.value.subType = opts[0] || FALLBACK_SUBTYPE_LABEL
  if (dutyName === '基础信息采集维护') {
    baseSubMode.value = 'building'
    bldgEditForm.value.attachPhoto = false
    vehicleForm.value.attachPhoto = false
  }
  if (dutyName === '治安防范协管' || dutyName === '重点人员协管') {
    patrolClueForm.value.attachPhoto = false
    patrolClueForm.value.keyState = KEY_PERSON_STATES[0]
  }
  syncDefaultCc()
}

function computeRecommendedCc(comm, cat, subType) {
  const { rule } = matchEventRule(store.eventRules, { category: cat, subType, source: '网格自报' })
  if (rule?.defaultCc?.length) {
    return resolveRuleCcLabels(rule.defaultCc, comm)
  }
  return getDefaultCcForEvent(comm, cat, '网格自报')
}

function resetRecommendedCc() {
  const sub = activeTemplateType.value === 'base' && baseSubMode.value === 'appeal'
    ? '社情民意与治理诉求上报'
    : reportForm.value.subType
  reportForm.value.ccLeaders = computeRecommendedCc(reportForm.value.community, reportForm.value.category, sub)
  showToast('已按当前社区与权责规则恢复推荐抄送名单')
}

watch(
  () => reportForm.value.community,
  (comm) => {
    reportForm.value.buildingIndex = ''
    reportCoord.value = { lat: null, lng: null, source: '' }
    reportForm.value.address = reportForm.value.category === '重点人员协管'
      ? `${comm} · 第一网格（脱敏片区）`
      : `${comm} · 重点巡查片区`
    vehicleForm.value.location = `${comm}沿街停车位及小区出入口`
  }
)

watch(
  () => reportForm.value.buildingIndex,
  (idx) => {
    if (typeof idx !== 'number') return
    const b = communityBuildings.value.find((item) => item.index === idx)
    if (!b) return
    reportForm.value.address = `${b.community} · ${b.name}`
    reportCoord.value = { lat: b.lat ?? null, lng: b.lng ?? null, source: 'building' }
  }
)

watch(
  () => [reportForm.value.community, reportForm.value.category, reportForm.value.subType, reportForm.value.handleMode, baseSubMode.value],
  ([comm, cat]) => {
    if (cat === '重点人员协管') {
      reportForm.value.address = `${comm} · 第一网格（脱敏片区）`
      reportForm.value.buildingIndex = ''
    }
    syncDefaultCc()
  }
)

// 退回工单补报
const supplementNote = ref('已补核现场点位说明与物业初查记录，重新提交受理。')

const myReturnedEvents = computed(() =>
  store.events.filter((e) => e.returned && e.stage !== '已办结' && (scope.value === '全街道' || e.community === scope.value))
)
const myActiveEvents = computed(() =>
  store.events.filter((e) => e.stage !== '已办结' && (scope.value === '全街道' || e.community === scope.value))
)
const mySelfClosedEvents = computed(() =>
  store.events.filter((e) => (e.handleMode === '自办闭环' || e.stage === '已办结') && (scope.value === '全街道' || e.community === scope.value))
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

// 我的本月分类工作统计（实时联动 store.events，与后台统计表口径一致）
const myDutyProgress = computed(() => {
  const staffName = currentPatrol.value?.staff || role.value.userName
  const myEvents = store.events.filter((e) => e.reporter === staffName || e.reporter === role.value.userName)
  const baseSeed = [4, 2, 3, 2, 2, 3]
  return GRID_DUTIES.map((d, idx) => {
    const live = myEvents.filter((e) => e.category === d.name).length
    const total = live + baseSeed[idx]
    return { ...d, live, total }
  })
})

const matchedRuleResult = computed(() =>
  matchEventRule(store.eventRules, {
    category: reportForm.value.category,
    subType: reportForm.value.subType,
    source: '网格自报'
  })
)
const matchedRuleTip = computed(() => matchedRuleResult.value.rule || store.eventRules[0])

function submitMobileReport() {
  const tpl = activeTemplateType.value
  const dutyMeta = activeDutyMeta.value
  const targetComm = COMMUNITIES.find((c) => c.name === reportForm.value.community) || COMMUNITIES[0]
  const ccList = [...reportForm.value.ccLeaders]
  const stamp = nowStr()
  const ccNote = ccList.length ? `，同步抄送：${ccList.join('、')}` : ''
  const reporterName = currentPatrol.value?.staff || role.value.userName
  const gridName = currentPatrol.value?.grid || '第一网格'
  const baseCoord = {
    lat: +(targetComm.center[0] + (Math.random() - 0.5) * 0.002).toFixed(5),
    lng: +(targetComm.center[1] + (Math.random() - 0.5) * 0.002).toFixed(5)
  }
  const linkedIssueBldg = typeof reportForm.value.buildingIndex === 'number'
    ? communityBuildings.value.find((b) => b.index === reportForm.value.buildingIndex) || null
    : null
  const resolvedCoord = linkedIssueBldg && linkedIssueBldg.lat && linkedIssueBldg.lng
    ? { lat: linkedIssueBldg.lat, lng: linkedIssueBldg.lng }
    : (reportCoord.value.lat != null && reportCoord.value.lng != null
        ? { lat: reportCoord.value.lat, lng: reportCoord.value.lng }
        : baseCoord)
  const finalAddress = (reportForm.value.address || '').trim() || `${targetComm.name} · 第一网格巡查片区`

  // ── 模板 1A：直连三维地图楼栋档案（直接读取并回写具体楼层/户室/企业/商铺）──
  if (tpl === 'base' && baseSubMode.value === 'building') {
    if (!selectedBldg.value || !selectedBldgDetail.value) {
      showToast('当前社区暂未加载到可选楼栋，请切换社区重试')
      return
    }
    const detail = selectedBldgDetail.value
    const note = bldgEditForm.value.note.trim() || '现场核实无误，已同步更新地图楼栋档案。'
    const payload = {
      roomKey: selectedRoomKey.value,
      floorLabel: selectedFloorKey.value,
      shopDoor: selectedShopDoor.value,
      status: bldgEditForm.value.status,
      peopleCount: bldgEditForm.value.peopleCount,
      tenant: bldgEditForm.value.status === '出租' ? bldgEditForm.value.tenant.trim() : '',
      careTags: [...bldgEditForm.value.careTags],
      company: bldgEditForm.value.company.trim(),
      employees: bldgEditForm.value.employees,
      safety: bldgEditForm.value.safety,
      shopStatus: bldgEditForm.value.shopStatus,
      note,
      operator: reporterName,
      time: stamp
    }
    const res = applyBuildingFloorRecordUpdate(store, selectedBldg.value, detail, payload)
    const diffText = (res?.changes || []).map((c) => `${c.field}：${c.before}→${c.after}`).join('；')
    const subTypeLabel = detail.mode.startsWith('residential')
      ? '实有人口与房屋信息更新'
      : '实有单位与市场主体采集'
    const exactAddr = `${detail.title} · ${res.unitLabel}`
    const title = reportForm.value.title.trim() || `${detail.title} ${res.unitLabel}档案更新`
    const newEv = {
      id: 'ev-m-' + Date.now(),
      title,
      category: '基础信息采集维护',
      subType: subTypeLabel,
      recordType: 'data_update',
      buildingIndex: selectedBldg.value.index,
      extraData: res,
      community: targetComm.name,
      grid: selectedBldg.value.gridName || gridName,
      address: exactAddr,
      lat: selectedBldg.value.lat ?? baseCoord.lat,
      lng: selectedBldg.value.lng ?? baseCoord.lng,
      reporter: reporterName,
      owner: '网格员现场更新楼栋档案',
      stage: '已办结',
      source: '网格自报',
      hotlineNo: '',
      handleMode: '自办闭环',
      escalateTo: '',
      ccLeaders: ccList,
      urgency: '一般',
      deadlineHours: 24,
      elapsedHours: 0.2,
      createdAt: stamp,
      description: `已直接更新三维底图「${exactAddr}」档案（${diffText}）；核实备注：${note}`,
      beforePhoto: bldgEditForm.value.attachPhoto
        ? buildScenePhoto({ scene: 'before', title: `${exactAddr}核验凭证`, location: exactAddr, time: stamp, person: `网格员 ${reporterName}` })
        : '',
      afterPhoto: '',
      returned: false,
      returnReason: '',
      reminded: false,
      history: [
        {
          node: '楼栋档案采集更新',
          operator: `${reporterName}（掌上网格）`,
          detail: `同步写回「${exactAddr}」地图档案：${diffText}${ccNote}`,
          time: stamp
        }
      ]
    }
    store.events.unshift(newEv)
    addAuditLog(`掌上网格直接更新地图建筑「${exactAddr}」：${diffText}`, '楼栋更新')
    showToast(`已同步更新三维地图「${exactAddr}」档案！可在驾驶舱点击该楼栋或「查事发楼」实时查看`)
    reportForm.value.title = ''
    bldgEditForm.value.note = ''
    todoSubTab.value = 'selfClosed'
    mTab.value = 'todo'
    return
  }

  // ── 模板 1B：重点车辆单车登记 / 状态核销 ──
  if (tpl === 'base' && baseSubMode.value === 'vehicle') {
    const plate = (vehicleForm.value.plate || '鲁N·85A21').trim().toUpperCase()
    const vType = vehicleForm.value.vehicleType || VEHICLE_RISK_TYPES[0]
    const opType = vehicleForm.value.opType || '新增登记'
    const loc = (vehicleForm.value.location || `${targetComm.name}沿街路段`).trim()
    const note = vehicleForm.value.note.trim() || '现场巡查核对车牌及停放位置，已完成台账登记。'

    if (!Array.isArray(store.keyVehicles)) store.keyVehicles = []
    const existing = store.keyVehicles.find((v) => v.plate === plate)
    if (existing) {
      existing.vehicleType = vType
      existing.community = targetComm.name
      existing.location = loc
      existing.status = opType === '驶离核销' ? '已核销' : '在管'
      existing.note = note
      existing.updatedAt = stamp
      existing.reporter = reporterName
    } else {
      store.keyVehicles.unshift({
        id: 'kv-' + Date.now(),
        plate,
        vehicleType: vType,
        community: targetComm.name,
        location: loc,
        status: opType === '驶离核销' ? '已核销' : '在管',
        note,
        updatedAt: stamp,
        reporter: reporterName
      })
    }

    const title = reportForm.value.title.trim() || `${targetComm.name}重点车辆 ${plate} ${opType}`
    const newEv = {
      id: 'ev-m-' + Date.now(),
      title,
      category: '基础信息采集维护',
      subType: '重点场所与重点车辆登记',
      recordType: 'data_update',
      extraData: {
        subKind: 'vehicle',
        plate,
        vehicleType: vType,
        opType,
        location: loc,
        note
      },
      community: targetComm.name,
      grid: gridName,
      address: loc,
      ...resolvedCoord,
      reporter: reporterName,
      owner: '网格员现场登记台账',
      stage: '已办结',
      source: '网格自报',
      hotlineNo: '',
      handleMode: '自办闭环',
      escalateTo: '',
      ccLeaders: ccList,
      urgency: '一般',
      deadlineHours: 24,
      elapsedHours: 0.2,
      createdAt: stamp,
      description: `【重点车辆${opType}】车牌 ${plate}（${vType}），常停位置：${loc}；核查备注：${note}`,
      beforePhoto: vehicleForm.value.attachPhoto
        ? buildScenePhoto({ scene: 'before', title: `重点车辆登记：${plate}`, location: loc, time: stamp, person: `网格员 ${reporterName}` })
        : '',
      afterPhoto: '',
      returned: false,
      returnReason: '',
      reminded: false,
      history: [
        {
          node: `重点车辆${opType}`,
          operator: `${reporterName}（掌上网格）`,
          detail: `车牌 ${plate}（${vType}）已记入重点车辆动态台账（当前在管 ${store.keyVehicles.filter((v) => v.status !== '已核销').length} 辆）${ccNote}`,
          time: stamp
        }
      ]
    }
    store.events.unshift(newEv)
    addAuditLog(`掌上网格${opType}重点车辆 ${plate}（${vType}）`, '车辆登记')
    showToast(`重点车辆 ${plate} 已完成${opType}并记入单车台账`)
    reportForm.value.title = ''
    todoSubTab.value = 'selfClosed'
    mTab.value = 'todo'
    return
  }

  // ── 模板 4：法律法规政策宣传（单张活动现场照，直接归档）──
  if (tpl === 'promo') {
    const aud = Math.max(1, Number(promoForm.value.audienceCount) || 30)
    const mat = Math.max(0, Number(promoForm.value.materialCount) || 30)
    const title = reportForm.value.title.trim() || `${targetComm.name}开展「${reportForm.value.subType}」${promoForm.value.format}活动`
    const newEv = {
      id: 'ev-m-' + Date.now(),
      title,
      category: '法律法规政策宣传',
      subType: reportForm.value.subType,
      recordType: 'promo',
      extraData: {
        theme: reportForm.value.subType,
        format: promoForm.value.format,
        audienceCount: aud,
        materialCount: mat
      },
      community: targetComm.name,
      grid: gridName,
      address: finalAddress,
      ...resolvedCoord,
      reporter: reporterName,
      owner: '网格员现场留痕闭环',
      stage: '已办结',
      source: '网格自报',
      hotlineNo: '',
      handleMode: '自办闭环',
      escalateTo: '',
      ccLeaders: ccList,
      urgency: '一般',
      deadlineHours: 48,
      elapsedHours: 0.5,
      createdAt: stamp,
      description: `采用「${promoForm.value.format}」形式开展${reportForm.value.subType}，覆盖群众约 ${aud} 人次，发放宣传资料 ${mat} 份。${reportForm.value.selfResult}`,
      beforePhoto: buildScenePhoto({ scene: 'before', title: `法治宣传现场：${title}`, location: reportForm.value.address, time: stamp, person: `网格员 ${reporterName}` }),
      afterPhoto: '',
      returned: false,
      returnReason: '',
      reminded: false,
      history: [
        {
          node: '法治宣传活动留痕',
          operator: `${reporterName}（掌上网格）`,
          detail: `${promoForm.value.format}覆盖 ${aud} 人次、发放资料 ${mat} 份，已上传活动现场照归档计入工作量${ccNote}`,
          time: stamp
        }
      ]
    }
    store.events.unshift(newEv)
    addAuditLog(`掌上网格登记法治宣传「${title}」（覆盖 ${aud} 人次）`, '宣传归档')
    showToast(`法治宣传活动已归档（覆盖 ${aud} 人次），工作统计表已实时 +1`)
    reportForm.value.title = ''
    todoSubTab.value = 'selfClosed'
    mTab.value = 'todo'
    return
  }

  // ── 模板 3：治安防范协管 / 重点人员协管（常态留痕 vs 异常线索直报警网）──
  if (tpl === 'patrol_clue') {
    const isSelf = reportForm.value.handleMode === '自办闭环'
    const isKeyPerson = reportForm.value.category === '重点人员协管'
    const codeTag = isKeyPerson ? `（编号 ${(patrolClueForm.value.keyCode || 'DX-K08').trim()}·已脱敏）` : ''
    const title = reportForm.value.title.trim() || (
      isSelf
        ? `${targetComm.name}${isKeyPerson ? `重点人员${codeTag}常态走访无异常` : `${reportForm.value.subType}常态巡查无异常`}`
        : `${targetComm.name}${isKeyPerson ? `重点人员${codeTag}反常预警直报` : `${reportForm.value.subType}线索直报警网`}`
    )
    const riskStatus = isSelf
      ? (isKeyPerson ? patrolClueForm.value.keyState : '常态巡查平稳无异常')
      : (isKeyPerson ? '发现反常行为·红色预警' : '违法犯罪线索·警网直报')
    const newEv = {
      id: 'ev-m-' + Date.now(),
      title,
      category: reportForm.value.category,
      subType: reportForm.value.subType,
      recordType: 'patrol_clue',
      extraData: {
        targetLabel: isKeyPerson ? `${reportForm.value.subType}${codeTag}` : `${targetComm.name} · ${reportForm.value.subType}`,
        riskStatus,
        policeLinked: !isSelf
      },
      community: targetComm.name,
      grid: gridName,
      address: finalAddress,
      ...resolvedCoord,
      reporter: reporterName,
      owner: isSelf ? '网格员常态巡查留痕' : '待分派',
      stage: isSelf ? '已办结' : '待受理',
      source: '网格自报',
      hotlineNo: '',
      handleMode: reportForm.value.handleMode,
      escalateTo: isSelf ? '' : (matchedRuleTip.value?.dispatchOwner || '辖区派出所 + 警网联勤专班'),
      ccLeaders: ccList,
      urgency: isSelf ? '一般' : '紧急',
      deadlineHours: isSelf ? 24 : (matchedRuleTip.value?.deadlineHours || 6),
      elapsedHours: 0.2,
      createdAt: stamp,
      description: isSelf
        ? `【${riskStatus}】${reportForm.value.selfResult}`
        : `【${riskStatus}】${reportForm.value.description} 已按协管职责第一时间直报「${matchedRuleTip.value?.dispatchOwner || '辖区派出所'}」联合核查。`,
      beforePhoto: patrolClueForm.value.attachPhoto
        ? buildScenePhoto({ scene: 'before', title: isKeyPerson ? '外围走访定位留痕（已脱敏）' : title, location: reportForm.value.address, time: stamp, person: `网格员 ${reporterName}` })
        : '',
      afterPhoto: '',
      returned: false,
      returnReason: '',
      reminded: false,
      history: [
        {
          node: isSelf ? `${dutyMeta.short}·常态留痕` : `${dutyMeta.short}·警网直报预警`,
          operator: `${reporterName}（掌上网格）`,
          detail: isSelf
            ? `研判：${riskStatus}；已完成巡查走访留痕归档${ccNote}`
            : `研判：${riskStatus}；同步推送警网联勤通报，建议分拨：${matchedRuleTip.value?.dispatchOwner}${ccNote}`,
          time: stamp
        }
      ]
    }
    store.events.unshift(newEv)
    if (!isSelf) {
      store.policeAlerts.unshift({
        id: 'pa-m-' + Date.now(),
        type: isKeyPerson ? '重点人员预警' : '治安防范协管',
        community: targetComm.name,
        time: stamp,
        summary: `网格员 ${reporterName} 掌上直报：${title}，已同步联动辖区派出所与街道综治中心介入核查。`,
        status: '警网联动中'
      })
      addAuditLog(`掌上网格直报警网「${title}」，已同步警网联勤通报`, '警网直报')
      showToast('已直报警网联勤！事件中心、社会治理总览与驾驶舱警网通报已同步刷新')
      todoSubTab.value = 'active'
    } else {
      addAuditLog(`掌上网格完成「${dutyMeta.short}」常态留痕：${title}`, '常态留痕')
      showToast(`「${dutyMeta.short}」常态巡查/走访留痕已归档，工作统计表已实时 +1`)
      todoSubTab.value = 'selfClosed'
    }
    reportForm.value.title = ''
    mTab.value = 'todo'
    return
  }

  // ── 模板 2（矛盾化解 / 安全隐患）与 模板 1B（社情民意上报）──
  const isAppeal = tpl === 'base' && baseSubMode.value === 'appeal'
  const isSelf = !isAppeal && reportForm.value.handleMode === '自办闭环'
  const effectiveSub = isAppeal ? '社情民意与治理诉求上报' : (reportForm.value.subType || FALLBACK_SUBTYPE_LABEL)
  const subLabel = effectiveSub === FALLBACK_SUBTYPE_LABEL ? dutyMeta.short : effectiveSub
  const title = reportForm.value.title.trim() || (isSelf
    ? `${targetComm.name}${subLabel}现场自办闭环`
    : `${targetComm.name}${subLabel}上报协调处置`)
  const isDispute = reportForm.value.category === '矛盾纠纷排查化解'
  const newEv = {
    id: 'ev-m-' + Date.now(),
    title,
    category: reportForm.value.category,
    subType: effectiveSub,
    recordType: 'issue',
    extraData: null,
    community: targetComm.name,
    grid: linkedIssueBldg?.gridName || gridName,
    address: finalAddress,
    ...(linkedIssueBldg ? { buildingIndex: linkedIssueBldg.index } : {}),
    ...resolvedCoord,
    reporter: reporterName,
    owner: isSelf ? '网格员现场自办闭环' : '待分派',
    stage: isSelf ? '已办结' : '待受理',
    source: '网格自报',
    hotlineNo: '',
    handleMode: isSelf ? '自办闭环' : '上报协调',
    escalateTo: isSelf ? '' : (matchedRuleTip.value?.dispatchOwner || reportForm.value.escalateTo),
    ccLeaders: ccList,
    urgency: isSelf ? '一般' : (matchedRuleTip.value?.urgency || '紧急'),
    deadlineHours: matchedRuleTip.value?.deadlineHours || 24,
    elapsedHours: isSelf ? 0.5 : 0.1,
    createdAt: stamp,
    description: isSelf
      ? `${reportForm.value.description}【现场处置结果】${reportForm.value.selfResult}`
      : `${reportForm.value.description}【申请分拨】提请按权责清单派单至「${matchedRuleTip.value?.dispatchOwner || reportForm.value.escalateTo}」。`,
    beforePhoto: buildScenePhoto({ scene: 'before', title: isDispute ? `调解现场：${title}` : title, location: reportForm.value.address, time: stamp, person: `掌上网格 ${reporterName}` }),
    afterPhoto: isSelf
      ? buildScenePhoto({ scene: 'after', title: isDispute ? `和解留痕：${title}` : `自办闭环：${title}`, location: reportForm.value.address, time: stamp, person: `网格员 ${reporterName}` })
      : '',
    returned: false,
    returnReason: '',
    reminded: false,
    history: isSelf
      ? [
          {
            node: `${dutyMeta.short}·现场自办闭环`,
            operator: `${reporterName}（掌上网格）`,
            detail: `${reportForm.value.selfResult}；已上传前后对比照直接归档${ccNote}`,
            time: stamp
          }
        ]
      : [
          {
            node: `${dutyMeta.short}·掌上上报分拨`,
            operator: `${reporterName}（掌上网格）`,
            detail: `归类「${reportForm.value.category} / ${subLabel}」；${matchedRuleResult.value.matchLabel}，建议派单：${matchedRuleTip.value.dispatchOwner}${ccNote}`,
            time: stamp
          }
        ]
  }
  store.events.unshift(newEv)
  if (isSelf) {
    addAuditLog(`掌上网格完成「${dutyMeta.short}」自办闭环：${title}`, '自办闭环')
    showToast(`「${dutyMeta.short}」自办闭环提交成功！总览、驾驶舱与工作统计表已实时 +1`)
    todoSubTab.value = 'selfClosed'
  } else {
    addAuditLog(`掌上网格上报「${dutyMeta.short}」：${title}（建议派单：${matchedRuleTip.value.dispatchOwner}）`, '上报分拨')
    showToast(`已上报「${dutyMeta.short}」！事件办理中心、条线总览与驾驶舱地图已实时同步`)
    todoSubTab.value = 'active'
  }
  reportForm.value.title = ''
  mTab.value = 'todo'
}

function submitSupplement(ev) {
  ev.stage = '待受理'
  ev.returned = false
  ev.returnReason = ''
  ev.history.push({
    node: '掌上网格补充材料回传',
    operator: `${role.value.userName}（掌上网格）`,
    detail: supplementNote.value,
    time: nowStr()
  })
  addAuditLog(`掌上网格补报退回工单「${ev.title}」`, '重入受理')
  showToast('补充材料与现场照已回传网格治理中心')
}

function triggerSensitiveIntercept() {
  sensitiveAlertOpen.value = true
  addAuditLog('移动端尝试查阅重点人员完整身份证号及高敏档案，触发安全边界拦截引导至授权电脑端', '合规拦截')
}

const PATROL_DUTY_SCENES = [
  { duty: '公共安全隐患排查', place: '高层消防通道与电动车充电棚', task: '消防安全隐患巡检并拍照留痕', dLat: 0.0007, dLng: 0.0009 },
  { duty: '治安防范协管', place: '流动人口出租房屋与校园周边重点区', task: '出租屋用途与治安重点区域巡查', dLat: -0.0005, dLng: 0.0011 },
  { duty: '重点人员协管', place: '重点协管对象走访片区（脱敏）', task: '特殊群体常态走访与轨迹掌握', dLat: 0.0009, dLng: -0.0006 },
  { duty: '矛盾纠纷排查化解', place: '小区物业与沿街商铺网格片区', task: '邻里及物业矛盾排查回访', dLat: -0.0004, dLng: -0.0008 },
  { duty: '法律法规政策宣传', place: '社区口袋公园与党群驿站', task: '平安法治与反诈文明公约宣传打卡', dLat: 0.0006, dLng: 0.0005 },
  { duty: '基础信息采集维护', place: '沿街实有单位与临街商铺带', task: '人房企六要素信息动态采集更新', dLat: -0.0006, dLng: 0.0004 }
]
const selectedPatrolSceneIdx = ref(0)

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
  const tpl = PATROL_DUTY_SCENES[selectedPatrolSceneIdx.value % PATROL_DUTY_SCENES.length]
  selectedPatrolSceneIdx.value = (selectedPatrolSceneIdx.value + 1) % PATROL_DUTY_SCENES.length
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
    note: `【${getDutyMeta(tpl.duty).short}】掌上定位打卡：${tpl.place}`,
    task: tpl.task,
    isCheckpoint: true
  })
  addAuditLog(`${pt.staff} 通过掌上 APP 完成「${getDutyMeta(tpl.duty).short}」巡查打卡（${tpl.place}）`, '轨迹同步')
  showToast(`已上报「${getDutyMeta(tpl.duty).short}」定位打卡，后台轨迹与驾驶舱网格员坐标已同步`)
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
            <MapPin :size="12" style="flex-shrink: 0" />
            <span class="loc-label">
              <template v-if="gpsEnabled">
                定位已授权 · {{ latestTrackPt?.place || `${scope}巡查片区` }}（±5m）
              </template>
              <template v-else>
                APP 定位权限未开启 · 后台暂停接收轨迹
              </template>
            </span>
          </span>
          <button type="button" class="loc-perm-btn" @click="toggleGpsPermission">
            {{ gpsEnabled ? '关闭权限' : '授权开启' }}
          </button>
        </div>

        <div class="staff-body">
          <!-- Tab 1: 按 4 套真实业务模板差异化上报 -->
          <form v-if="mTab === 'report'" class="m-form" @submit.prevent="submitMobileReport">
            <div class="m-sec-title">第一步：选择事件分类</div>
            <div class="duty-6grid">
              <button
                v-for="d in GRID_DUTIES"
                :key="d.id"
                type="button"
                class="duty-m-btn"
                :class="{ active: reportForm.category === d.name }"
                @click="selectDuty(d.name)"
              >
                <span class="dmb-dot" :style="{ background: d.color }"></span>
                <strong>{{ d.seq }}. {{ d.short }}</strong>
              </button>
            </div>
            <div class="m-duty-hint">{{ activeDutyMeta.summary }}</div>

            <!-- ==================== 模板 1：基础信息采集维护（直连地图楼栋 / 重点车辆 / 社情民意） ==================== -->
            <template v-if="activeTemplateType === 'base'">
              <div class="m-sec-title">第二步：选择采集对象（直连地图档案 / 单车登记）</div>
              <div class="m-pill-3">
                <button
                  type="button"
                  class="m-mini-pill m-sub-pill"
                  :class="{ active: baseSubMode === 'building' }"
                  @click="baseSubMode = 'building'"
                >
                  <Building2 :size="13" />
                  <span>楼栋人房/单位</span>
                </button>
                <button
                  type="button"
                  class="m-mini-pill m-sub-pill"
                  :class="{ active: baseSubMode === 'vehicle' }"
                  @click="baseSubMode = 'vehicle'"
                >
                  <Car :size="13" />
                  <span>重点车辆</span>
                </button>
                <button
                  type="button"
                  class="m-mini-pill m-sub-pill"
                  :class="{ active: baseSubMode === 'appeal' }"
                  @click="baseSubMode = 'appeal'"
                >
                  <ArrowUpRight :size="13" />
                  <span>社情民意</span>
                </button>
              </div>

              <div class="form-field">
                <label>所属社区</label>
                <AppSelect v-model="reportForm.community" :options="COMMUNITIES.map((c) => c.name)" />
              </div>

              <!-- 1A：直连三维地图楼栋/楼层/户室/企业/商铺档案 -->
              <template v-if="baseSubMode === 'building'">
                <div class="form-field">
                  <label>选择地图实有楼栋（已同步 {{ communityBuildings.length }} 栋底图建筑）</label>
                  <AppSelect v-model="selectedBldgIdx" :options="buildingSelectOptions" />
                </div>

                <!-- 住宅楼：选单元（标杆楼）/ 楼层 / 户室 -->
                <template v-if="selectedBldgDetail?.mode?.startsWith('residential')">
                  <div v-if="selectedBldgDetail.mode === 'residential-full'" class="form-field">
                    <label>选择单元</label>
                    <div class="m-pill-2">
                      <button
                        v-for="u in residentialUnits"
                        :key="u"
                        type="button"
                        class="m-mini-pill"
                        :class="{ active: selectedUnit === u }"
                        @click="selectedUnit = u"
                      >
                        {{ u }}
                      </button>
                    </div>
                  </div>
                  <div class="m-2col-fields">
                    <div class="form-field">
                      <label>选择楼层</label>
                      <AppSelect v-model="selectedFloorKey" :options="residentialFloorOptions" />
                    </div>
                    <div class="form-field">
                      <label>选择户室</label>
                      <AppSelect v-model="selectedRoomKey" :options="residentialRoomOptions" />
                    </div>
                  </div>

                  <!-- 只读：从三维地图直接读出的当前户室档案 -->
                  <div v-if="currentResidentialRoom" class="m-map-snapshot">
                    <div class="mms-head">
                      <strong>地图当前户室档案 · {{ currentResidentialRoom.room }} 室</strong>
                      <span class="tag st-run">{{ currentResidentialRoom.status }}</span>
                    </div>
                    <div class="mms-grid">
                      <div><span>户主（脱敏）</span><b>{{ maskOwnerName(currentResidentialRoom.owner) }}</b></div>
                      <div><span>当前居住</span><b class="num">{{ currentResidentialRoom.peopleCount }} 人</b></div>
                      <div><span>特殊人群</span><b>{{ currentResidentialRoom.careTags?.length ? currentResidentialRoom.careTags.join('、') : '无' }}</b></div>
                      <div><span>上次核验</span><b class="num">{{ currentResidentialRoom.lastVerify || '待核验' }}</b></div>
                    </div>
                  </div>

                  <div class="form-field">
                    <label>核实后房屋状态</label>
                    <div class="m-pill-3">
                      <button
                        v-for="st in ROOM_STATUS_OPTIONS"
                        :key="st"
                        type="button"
                        class="m-mini-pill"
                        :class="{ active: bldgEditForm.status === st }"
                        @click="bldgEditForm.status = st"
                      >
                        {{ st }}
                      </button>
                    </div>
                  </div>

                  <div class="m-2col-fields">
                    <div class="form-field">
                      <label>实住人数（人）</label>
                      <input
                        v-model.number="bldgEditForm.peopleCount"
                        type="number"
                        min="0"
                        max="20"
                        :disabled="bldgEditForm.status === '空置'"
                        class="field-input"
                      />
                    </div>
                    <div v-if="bldgEditForm.status === '出租'" class="form-field">
                      <label>租户信息（脱敏）</label>
                      <input v-model="bldgEditForm.tenant" class="field-input" placeholder="如：王*（务工租户）" />
                    </div>
                  </div>

                  <div class="form-field">
                    <label>特殊人群关怀标签（可多选，直接同步地图关怀图层）</label>
                    <div class="m-care-pills">
                      <button
                        v-for="tag in CARE_TAG_OPTIONS"
                        :key="tag"
                        type="button"
                        class="m-care-chip"
                        :class="{ active: bldgEditForm.careTags.includes(tag) }"
                        @click="toggleCareTag(tag)"
                      >
                        {{ tag }}
                      </button>
                    </div>
                  </div>
                </template>

                <!-- 商务楼宇：选楼层 → 读当前企业/员工/安检 → 修改 -->
                <template v-else-if="selectedBldgDetail?.mode?.startsWith('commercial')">
                  <div class="form-field">
                    <label>选择商务楼层（读取底图企业档案）</label>
                    <AppSelect v-model="selectedFloorKey" :options="commercialFloorOptions" />
                  </div>

                  <div v-if="currentCommercialFloor" class="m-map-snapshot">
                    <div class="mms-head">
                      <strong>地图当前楼层档案 · {{ currentCommercialFloor.floor }}</strong>
                      <span class="tag" :class="currentCommercialFloor.safety === '达标' ? 'st-ok' : 'st-warn'">{{ currentCommercialFloor.safety || '达标' }}</span>
                    </div>
                    <div class="mms-grid">
                      <div style="grid-column: 1 / -1"><span>入驻企业</span><b>{{ currentCommercialFloor.company }}</b></div>
                      <div><span>所属行业</span><b>{{ currentCommercialFloor.industry || '商务服务' }}</b></div>
                      <div><span>从业员工</span><b class="num">{{ currentCommercialFloor.employees }} 人</b></div>
                    </div>
                  </div>

                  <div class="form-field">
                    <div class="m-label-row">
                      <label>更新后入驻企业名称</label>
                      <button type="button" class="m-inline-act" @click="bldgEditForm.company = '退租空置（待招商）'; bldgEditForm.employees = 0">
                        标记退租空置
                      </button>
                    </div>
                    <input v-model="bldgEditForm.company" class="field-input" placeholder="录入新入驻企业全称或变更后名称" />
                  </div>

                  <div class="m-2col-fields">
                    <div class="form-field">
                      <label>从业人数（人）</label>
                      <input v-model.number="bldgEditForm.employees" type="number" min="0" max="999" class="field-input" />
                    </div>
                    <div class="form-field">
                      <label>楼层安全状态</label>
                      <AppSelect v-model="bldgEditForm.safety" :options="SAFETY_STATUS_OPTIONS" />
                    </div>
                  </div>
                </template>

                <!-- 沿街商铺示范段：选门牌 → 读当前商铺 → 修改 -->
                <template v-else-if="selectedBldgDetail?.mode === 'district-full'">
                  <div class="form-field">
                    <label>选择沿街门牌商铺（读取底图商铺档案）</label>
                    <AppSelect v-model="selectedShopDoor" :options="districtShopOptions" />
                  </div>

                  <div v-if="currentDistrictShop" class="m-map-snapshot">
                    <div class="mms-head">
                      <strong>地图当前商铺档案 · {{ currentDistrictShop.door }}</strong>
                      <span class="tag" :class="currentDistrictShop.safety === '达标' ? 'st-ok' : 'st-warn'">{{ currentDistrictShop.safety || '达标' }}</span>
                    </div>
                    <div class="mms-grid">
                      <div><span>商铺名称</span><b>{{ currentDistrictShop.name }}</b></div>
                      <div><span>经营业态</span><b>{{ currentDistrictShop.type || '沿街商业' }}</b></div>
                    </div>
                  </div>

                  <div class="form-field">
                    <label>更新后商铺名称</label>
                    <input v-model="bldgEditForm.company" class="field-input" />
                  </div>

                  <div class="m-2col-fields">
                    <div class="form-field">
                      <label>经营状态</label>
                      <AppSelect v-model="bldgEditForm.shopStatus" :options="SHOP_STATUS_OPTIONS" />
                    </div>
                    <div class="form-field">
                      <label>安全状态</label>
                      <AppSelect v-model="bldgEditForm.safety" :options="SAFETY_STATUS_OPTIONS" />
                    </div>
                  </div>
                </template>

                <div class="form-field">
                  <label>核实备注（说明变更原因与核验依据）</label>
                  <textarea
                    v-model="bldgEditForm.note"
                    class="field-textarea"
                    rows="2"
                    placeholder="如：入户核对新租户入住，或走访确认该楼层企业更名搬迁"
                  ></textarea>
                </div>

                <label class="m-check-opt">
                  <input v-model="bldgEditForm.attachPhoto" type="checkbox" />
                  <span>附带 1 张核验凭证照（可选，非必填）</span>
                </label>

                <div v-if="bldgEditForm.attachPhoto" class="m-photo-preview">
                  <div class="m-photo-head"><Camera :size="14" /><span>核验凭证水印照已就绪</span></div>
                  <EvidencePhoto
                    :src="buildScenePhoto({ scene: 'before', title: `${selectedBldgDetail?.title || '楼栋'}核验凭证` })"
                    :title="`${selectedBldgDetail?.title || '楼栋'}档案核验凭证`"
                    tone="neutral"
                    :location="selectedBldgDetail?.title || reportForm.address"
                    :time="nowStr()"
                    :person="`网格员 ${role.userName}`"
                    :compact="true"
                  />
                </div>
              </template>

              <!-- 1B：重点车辆单车登记（不填总数，只登记单辆重点车） -->
              <template v-else-if="baseSubMode === 'vehicle'">
                <div class="form-field">
                  <label>登记类型</label>
                  <div class="m-pill-3">
                    <button
                      v-for="op in VEHICLE_OP_TYPES"
                      :key="op"
                      type="button"
                      class="m-mini-pill"
                      :class="{ active: vehicleForm.opType === op }"
                      @click="vehicleForm.opType = op"
                    >
                      {{ op }}
                    </button>
                  </div>
                </div>

                <div class="m-2col-fields">
                  <div class="form-field">
                    <label>车牌号码</label>
                    <input v-model="vehicleForm.plate" class="field-input" placeholder="如：鲁N·85A21" />
                  </div>
                  <div class="form-field">
                    <label>重点车辆类别</label>
                    <AppSelect v-model="vehicleForm.vehicleType" :options="VEHICLE_RISK_TYPES" />
                  </div>
                </div>

                <div class="form-field">
                  <div class="m-label-row">
                    <label>常停楼栋 / 路段位置</label>
                    <button type="button" class="m-inline-act m-loc-fill-btn" @click="fillCurrentLocation('vehicle')">
                      <MapPin :size="11" /> 填入当前位置
                    </button>
                  </div>
                  <input v-model="vehicleForm.location" class="field-input" placeholder="如：德馨社区金辰云河赋南门沿街车位" />
                </div>

                <div class="form-field">
                  <label>核查备注（所属单位/车主联系与停放情况）</label>
                  <textarea v-model="vehicleForm.note" class="field-textarea" rows="2"></textarea>
                </div>

                <label class="m-check-opt">
                  <input v-model="vehicleForm.attachPhoto" type="checkbox" />
                  <span>附带 1 张车辆特征核验照（可选，非必填）</span>
                </label>

                <div v-if="vehicleForm.attachPhoto" class="m-photo-preview">
                  <div class="m-photo-head"><Camera :size="14" /><span>重点车辆核验照已就绪</span></div>
                  <EvidencePhoto
                    :src="buildScenePhoto({ scene: 'before', title: `重点车辆：${vehicleForm.plate}` })"
                    :title="`重点车辆：${vehicleForm.plate}`"
                    tone="neutral"
                    :location="vehicleForm.location || reportForm.address"
                    :time="nowStr()"
                    :person="`网格员 ${role.userName}`"
                    :compact="true"
                  />
                </div>
              </template>

              <!-- 1C：社情民意上报（走工单分拨闭环） -->
              <template v-else>
                <div class="form-field">
                  <div class="m-label-row">
                    <label>涉及具体位置</label>
                    <button type="button" class="m-inline-act m-loc-fill-btn" @click="fillCurrentLocation('report')">
                      <MapPin :size="11" /> 填入当前位置
                    </button>
                  </div>
                  <input v-model="reportForm.address" class="field-input" placeholder="如：八里庄北侧背街路段或小区东门" />
                </div>
                <div class="form-field">
                  <label>群众诉求 / 社情民意简述</label>
                  <input v-model="reportForm.title" class="field-input" :placeholder="activeDutyPreset.placeholderUp" />
                </div>
                <div class="form-field">
                  <label>详细说明</label>
                  <textarea v-model="reportForm.description" class="field-textarea" rows="2"></textarea>
                </div>
                <div class="m-auto-tip">
                  预计转办：<strong>街道网格办 + 对应业务科室协同办理</strong>（36h）
                </div>
                <div class="m-photo-preview">
                  <div class="m-photo-head"><Camera :size="14" /><span>现场情况照（单张）</span></div>
                  <EvidencePhoto
                    :src="buildScenePhoto({ scene: 'before', title: reportForm.title || '社情民意现场' })"
                    :title="reportForm.title || '社情民意现场照'"
                    tone="before"
                    :location="reportForm.address"
                    :time="nowStr()"
                    :person="`掌上网格 ${role.userName}`"
                    :compact="true"
                  />
                </div>
              </template>
            </template>

            <!-- ==================== 模板 2：问题处置闭环型（矛盾化解 & 安全隐患 复用） ==================== -->
            <template v-else-if="activeTemplateType === 'issue'">
              <div class="m-sec-title">第二步：选择处置方式与具体场景</div>
              <div class="m-mode-grid">
                <button
                  type="button"
                  class="m-mode-btn is-self"
                  :class="{ active: reportForm.handleMode === '自办闭环' }"
                  @click="reportForm.handleMode = '自办闭环'"
                >
                  <CheckCircle2 :size="15" />
                  <div>
                    <strong>{{ reportForm.category === '矛盾纠纷排查化解' ? '小矛盾就地调解' : '轻微隐患现场劝改' }}</strong>
                    <small>前后对比照 · 直接闭环</small>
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
                    <strong>{{ reportForm.category === '矛盾纠纷排查化解' ? '复杂/涉稳上报' : '隐患上报按责销号' }}</strong>
                    <small>按权责清单自动分拨</small>
                  </div>
                </button>
              </div>

              <template v-if="reportForm.category === '公共安全隐患排查'">
                <div class="form-field">
                  <label>选择四类公共安全隐患</label>
                  <div class="hz-4grid">
                    <button
                      v-for="hz in SAFETY_HAZARD_SUBTYPES"
                      :key="hz.name"
                      type="button"
                      class="hz-m-btn"
                      :class="{ active: reportForm.subType === hz.name }"
                      @click="reportForm.subType = hz.name"
                    >
                      <i :style="{ background: hz.color }"></i>
                      <span>{{ hz.short }}</span>
                    </button>
                  </div>
                </div>
              </template>
              <div v-else class="form-field">
                <label>矛盾纠纷类型</label>
                <AppSelect v-model="reportForm.subType" :options="subTypeOptions" />
              </div>

              <div class="form-field">
                <label>所属社区</label>
                <AppSelect v-model="reportForm.community" :options="COMMUNITIES.map((c) => c.name)" />
              </div>

              <div class="form-field">
                <div class="m-label-row">
                  <label>{{ reportForm.category === '公共安全隐患排查' ? '隐患具体位置' : '事发具体位置' }}</label>
                  <button type="button" class="m-inline-act m-loc-fill-btn" @click="fillCurrentLocation('report')">
                    <MapPin :size="11" /> 填入当前位置
                  </button>
                </div>
                <input
                  v-model="reportForm.address"
                  class="field-input"
                  :placeholder="reportForm.category === '公共安全隐患排查' ? '填写具体楼栋单元/商铺门牌/路段，或点右上角填入当前位置' : '填写纠纷涉及楼栋/门牌位置，或点右上角填入当前位置'"
                />
              </div>

              <div class="form-field">
                <label>关联地图楼栋（可选，提交后直连驾驶舱「查事发楼」）</label>
                <AppSelect v-model="reportForm.buildingIndex" :options="issueBuildingOptions" />
              </div>

              <div class="form-field">
                <label>事件简述</label>
                <input
                  v-model="reportForm.title"
                  class="field-input"
                  :placeholder="reportForm.handleMode === '自办闭环' ? activeDutyPreset.placeholderSelf : activeDutyPreset.placeholderUp"
                />
              </div>

              <template v-if="reportForm.handleMode === '自办闭环'">
                <div class="form-field">
                  <label>{{ reportForm.category === '矛盾纠纷排查化解' ? '现场调解与和解结果' : '现场劝改与消除情况' }}</label>
                  <textarea v-model="reportForm.selfResult" class="field-textarea" rows="2"></textarea>
                </div>
                <div class="m-photo-preview">
                  <div class="m-photo-head">
                    <Camera :size="14" />
                    <span>{{ reportForm.category === '矛盾纠纷排查化解' ? '调解现场照 / 和解留痕照已就绪' : '隐患现场照 / 整改验收照已就绪' }}</span>
                  </div>
                  <div class="m-dual-photos">
                    <EvidencePhoto
                      :src="buildScenePhoto({ scene: 'before', title: reportForm.title || activeDutyMeta.short })"
                      :title="reportForm.category === '矛盾纠纷排查化解' ? '调解现场照' : '隐患现场照'"
                      tone="before"
                      :location="reportForm.address"
                      :time="nowStr()"
                      :person="`网格员 ${role.userName}`"
                      :compact="true"
                    />
                    <EvidencePhoto
                      :src="buildScenePhoto({ scene: 'after', title: `闭环：${reportForm.title || activeDutyMeta.short}` })"
                      :title="reportForm.category === '矛盾纠纷排查化解' ? '和解留痕照' : '整改验收照'"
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
                <div class="m-auto-tip">
                  <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 3px; flex-wrap: wrap">
                    <span class="tag" :class="matchedRuleResult.matchType === 'exact' ? 'st-ok' : 'st-warn'">
                      {{ matchedRuleResult.matchLabel }}
                    </span>
                    <span>时限 {{ matchedRuleTip.deadlineHours }} 小时</span>
                  </div>
                  预计分拨单位：<strong>{{ matchedRuleTip.dispatchOwner }}</strong>
                </div>
                <div class="m-photo-preview">
                  <div class="m-photo-head">
                    <Camera :size="14" />
                    <span>现场定位水印照（单张）</span>
                  </div>
                  <EvidencePhoto
                    :src="buildScenePhoto({ scene: 'before', title: reportForm.title || activeDutyMeta.short })"
                    :title="reportForm.title || '现场核查水印照'"
                    tone="before"
                    :location="reportForm.address"
                    :time="nowStr()"
                    :person="`掌上网格 ${role.userName}`"
                    :compact="true"
                  />
                </div>
              </template>
            </template>

            <!-- ==================== 模板 3：巡查协管与异常直报型（治安协管 & 重点人员 复用） ==================== -->
            <template v-else-if="activeTemplateType === 'patrol_clue'">
              <div v-if="reportForm.category === '重点人员协管'" class="m-privacy-tip">
                <ShieldAlert :size="12" />
                <span>隐私保护：仅填脱敏编号与轨迹研判，严禁录入姓名与身份证号，免拍人脸。</span>
              </div>

              <div class="m-sec-title">第二步：选择巡查结果（常态留痕 / 异常直报警网）</div>
              <div class="m-mode-grid">
                <button
                  type="button"
                  class="m-mode-btn is-self"
                  :class="{ active: reportForm.handleMode === '自办闭环' }"
                  @click="reportForm.handleMode = '自办闭环'; patrolClueForm.keyState = KEY_PERSON_STATES[0]"
                >
                  <CheckCircle2 :size="15" />
                  <div>
                    <strong>{{ reportForm.category === '重点人员协管' ? '常态走访平稳' : '常态巡查无异常' }}</strong>
                    <small>留痕归档 · 不打扰领导</small>
                  </div>
                </button>
                <button
                  type="button"
                  class="m-mode-btn is-up"
                  :class="{ active: reportForm.handleMode === '上报协调' }"
                  @click="reportForm.handleMode = '上报协调'; patrolClueForm.keyState = KEY_PERSON_STATES[2]"
                >
                  <ArrowUpRight :size="15" />
                  <div>
                    <strong>{{ reportForm.category === '重点人员协管' ? '反常行为预警' : '违法线索直报' }}</strong>
                    <small>直报警网联勤 · 强抄送</small>
                  </div>
                </button>
              </div>

              <div class="form-field">
                <label>{{ reportForm.category === '重点人员协管' ? '重点人员群体类别' : '治安巡查区域 / 线索类型' }}</label>
                <AppSelect v-model="reportForm.subType" :options="subTypeOptions" />
              </div>

              <div class="form-field">
                <label>所属社区</label>
                <AppSelect v-model="reportForm.community" :options="COMMUNITIES.map((c) => c.name)" />
              </div>

              <div v-if="reportForm.category !== '重点人员协管'" class="form-field">
                <div class="m-label-row">
                  <label>巡查 / 线索具体位置</label>
                  <button type="button" class="m-inline-act m-loc-fill-btn" @click="fillCurrentLocation('report')">
                    <MapPin :size="11" /> 填入当前位置
                  </button>
                </div>
                <input v-model="reportForm.address" class="field-input" placeholder="如：城中村东片出租院落或校园南门沿街" />
              </div>

              <template v-if="reportForm.category === '重点人员协管'">
                <div class="m-2col-fields">
                  <div class="form-field">
                    <label>脱敏档案编号</label>
                    <input v-model="patrolClueForm.keyCode" class="field-input" placeholder="如 DX-K08" />
                  </div>
                  <div class="form-field">
                    <label>轨迹与状态研判</label>
                    <AppSelect v-model="patrolClueForm.keyState" :options="KEY_PERSON_STATES" />
                  </div>
                </div>
              </template>

              <div class="form-field">
                <label>{{ reportForm.handleMode === '自办闭环' ? '巡查 / 走访情况记录' : '异常线索 / 预警情况说明' }}</label>
                <textarea
                  v-if="reportForm.handleMode === '自办闭环'"
                  v-model="reportForm.selfResult"
                  class="field-textarea"
                  rows="2"
                ></textarea>
                <textarea
                  v-else
                  v-model="reportForm.description"
                  class="field-textarea"
                  rows="2"
                ></textarea>
              </div>

              <div v-if="reportForm.handleMode === '上报协调'" class="m-auto-tip">
                <strong>警网绿色通道：</strong>将直报 <b>{{ matchedRuleTip.dispatchOwner }}</b>（{{ matchedRuleTip.deadlineHours }}h），并同步写入「警网联勤通报」。
              </div>

              <label class="m-check-opt">
                <input v-model="patrolClueForm.attachPhoto" type="checkbox" />
                <span>{{ reportForm.category === '重点人员协管' ? '附带 1 张外围定位签到照（可选，免拍人脸）' : '附带 1 张外围巡查佐证照（可选）' }}</span>
              </label>

              <div v-if="patrolClueForm.attachPhoto" class="m-photo-preview">
                <div class="m-photo-head"><Camera :size="14" /><span>外围留痕水印照（单张）</span></div>
                <EvidencePhoto
                  :src="buildScenePhoto({ scene: 'before', title: reportForm.category === '重点人员协管' ? '外围走访留痕（已脱敏）' : reportForm.subType })"
                  :title="reportForm.category === '重点人员协管' ? '外围定位留痕照' : '巡查佐证照'"
                  tone="visit"
                  :location="reportForm.address"
                  :time="nowStr()"
                  :person="`网格员 ${role.userName}`"
                  :compact="true"
                />
              </div>
            </template>

            <!-- ==================== 模板 4：法治宣传活动记录型 ==================== -->
            <template v-else>
              <div class="m-sec-title">第二步：登记宣传活动要素与现场留痕</div>
              <div class="form-field">
                <label>宣传主题</label>
                <AppSelect v-model="reportForm.subType" :options="subTypeOptions" />
              </div>

              <div class="form-field">
                <label>宣传形式</label>
                <div class="m-pill-4">
                  <button
                    v-for="fm in PROMO_FORMATS"
                    :key="fm"
                    type="button"
                    class="m-mini-pill"
                    :class="{ active: promoForm.format === fm }"
                    @click="promoForm.format = fm"
                  >
                    {{ fm }}
                  </button>
                </div>
              </div>

              <div class="form-field">
                <label>所属社区</label>
                <AppSelect v-model="reportForm.community" :options="COMMUNITIES.map((c) => c.name)" />
              </div>

              <div class="form-field">
                <div class="m-label-row">
                  <label>活动开展地点</label>
                  <button type="button" class="m-inline-act m-loc-fill-btn" @click="fillCurrentLocation('report')">
                    <MapPin :size="11" /> 填入当前位置
                  </button>
                </div>
                <input v-model="reportForm.address" class="field-input" placeholder="如：社区党群广场 / 口袋公园 / 沿街商铺" />
              </div>

              <div class="m-2col-fields">
                <div class="form-field">
                  <label>覆盖群众（人次）</label>
                  <input v-model.number="promoForm.audienceCount" type="number" min="1" max="5000" class="field-input" />
                </div>
                <div class="form-field">
                  <label>发放资料（份）</label>
                  <input v-model.number="promoForm.materialCount" type="number" min="0" max="5000" class="field-input" />
                </div>
              </div>

              <div class="form-field">
                <label>活动情况简述</label>
                <input v-model="reportForm.title" class="field-input" :placeholder="activeDutyPreset.placeholderSelf" />
              </div>

              <div class="m-photo-preview">
                <div class="m-photo-head"><Camera :size="14" /><span>活动现场留痕照（单张）</span></div>
                <EvidencePhoto
                  :src="buildScenePhoto({ scene: 'before', title: reportForm.title || reportForm.subType })"
                  :title="reportForm.title || '法治宣传活动现场照'"
                  tone="edu"
                  :location="reportForm.address"
                  :time="nowStr()"
                  :person="`网格员 ${role.userName}`"
                  :compact="true"
                />
              </div>
            </template>

            <!-- 默认折叠的紧凑抄送栏（不再占满手机屏） -->
            <div class="m-cc-collapse">
              <button type="button" class="m-cc-toggle" @click="ccExpanded = !ccExpanded">
                <span class="mct-left">
                  <Users :size="13" />
                  <template v-if="reportForm.ccLeaders.length">
                    已选抄送 {{ reportForm.ccLeaders.length }} 人：<b>{{ reportForm.ccLeaders.map((l) => l.split('（')[0]).join('、') }}</b>
                  </template>
                  <template v-else>
                    抄送领导：常规留痕默认免打扰（可选添加）
                  </template>
                </span>
                <span class="mct-act">
                  {{ ccExpanded ? '收起' : '调整' }}
                  <component :is="ccExpanded ? ChevronUp : ChevronDown" :size="13" />
                </span>
              </button>
              <div v-if="ccExpanded" class="m-cc-body">
                <CcLeaderPicker
                  v-model="reportForm.ccLeaders"
                  mode="multi"
                  :compact="true"
                  :community="reportForm.community"
                  :show-reset-default="true"
                  @reset-default="resetRecommendedCc"
                />
              </div>
            </div>

            <button
              type="submit"
              class="btn"
              :class="(activeTemplateType === 'base' && baseSubMode !== 'appeal') || activeTemplateType === 'promo' || reportForm.handleMode === '自办闭环' ? 'ok' : 'primary'"
              style="width: 100%"
            >
              <component
                :is="(activeTemplateType === 'base' && baseSubMode !== 'appeal') || activeTemplateType === 'promo' || reportForm.handleMode === '自办闭环' ? CheckCircle2 : Send"
                :size="14"
              />
              <span v-if="activeTemplateType === 'base' && baseSubMode === 'building'">保存并同步写回地图楼栋档案</span>
              <span v-else-if="activeTemplateType === 'base' && baseSubMode === 'vehicle'">提交重点车辆{{ vehicleForm.opType }}</span>
              <span v-else-if="activeTemplateType === 'base'">提交社情民意诉求转办</span>
              <span v-else-if="activeTemplateType === 'promo'">提交法治宣传留痕归档</span>
              <span v-else-if="activeTemplateType === 'patrol_clue'">
                {{ reportForm.handleMode === '自办闭环' ? '提交常态巡查/走访留痕' : '紧急直报警网联勤' }}
              </span>
              <span v-else>
                {{ reportForm.handleMode === '自办闭环' ? `提交「${activeDutyMeta.short}」自办闭环` : `上报「${activeDutyMeta.short}」按责分拨` }}
              </span>
            </button>
          </form>

          <!-- Tab 2: 我的待办与退回红条置顶 -->
          <template v-else-if="mTab === 'todo'">
            <div v-for="ev in myReturnedEvents" :key="ev.id" class="m-return-bar">
              <div class="mrb-head"><strong>【退回补材】{{ ev.title }}</strong></div>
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
                已闭环记录 ({{ mySelfClosedEvents.length }})
              </button>
            </div>

            <template v-if="todoSubTab === 'active'">
              <div v-for="ev in myActiveEvents.slice(0, 6)" :key="ev.id" class="m-card">
                <div class="mc-top">
                  <div style="display: flex; gap: 4px; align-items: center; flex-wrap: wrap">
                    <span class="tag" :class="ev.returned ? 'st-bad' : 'st-warn'">{{ ev.returned ? '待补材料' : ev.stage }}</span>
                    <span class="tag st-run">{{ getDutyMeta(ev.category).short }}</span>
                    <span v-if="ev.source === '12345热线'" class="tag st-bad">12345</span>
                  </div>
                  <span class="num" style="font-size: 11px; color: var(--ink-soft)">{{ ev.createdAt.slice(5) }}</span>
                </div>
                <strong>{{ ev.title }}</strong>
                <small>{{ ev.community }} · {{ ev.subType || ev.owner }}</small>
                <div v-if="ev.ccLeaders?.length" class="m-cc-line">
                  <Users :size="11" /> 已抄送：{{ ev.ccLeaders.map((l) => l.split('（')[0]).join('、') }}
                </div>
              </div>
            </template>

            <template v-else>
              <div v-for="ev in mySelfClosedEvents.slice(0, 6)" :key="ev.id" class="m-card">
                <div class="mc-top">
                  <div style="display: flex; gap: 4px; align-items: center">
                    <span class="tag st-ok">{{ ev.handleMode === '自办闭环' ? '自办闭环' : '已办结' }}</span>
                    <span class="tag st-neutral">{{ getDutyMeta(ev.category).short }}</span>
                  </div>
                  <span class="num" style="font-size: 11px; color: var(--ink-soft)">{{ ev.createdAt.slice(5) }}</span>
                </div>
                <strong>{{ ev.title }}</strong>
                <small>{{ ev.community }} · {{ ev.subType || ev.owner }}</small>
                <div v-if="ev.ccLeaders?.length" class="m-cc-line">
                  <Users :size="11" /> 已抄送：{{ ev.ccLeaders.map((l) => l.split('（')[0]).join('、') }}
                </div>
              </div>
            </template>
          </template>

          <!-- Tab 3: 巡查打卡（绑定 6 项职责巡查场景 + 定位权限） -->
          <div v-else-if="mTab === 'patrol'" class="m-form">
            <div class="m-card m-gps-perm-card">
              <div class="mc-top">
                <strong>APP 实时定位权限</strong>
                <span class="tag" :class="gpsEnabled ? 'st-ok' : 'st-bad'">{{ gpsEnabled ? '高精度已授权' : '未授权定位' }}</span>
              </div>
              <small v-if="gpsEnabled && latestTrackPt">
                最新回传：{{ latestTrackPt.time }} · {{ latestTrackPt.place }}
              </small>
              <small v-else>关闭定位后后台无法实时追踪轨迹与停留时长，请在岗期间保持授权。</small>
              <div style="display: flex; gap: 6px; margin-top: 8px">
                <button type="button" class="btn sm" style="flex: 1" @click="toggleGpsPermission">
                  {{ gpsEnabled ? '模拟关闭定位权限' : '一键授权定位权限' }}
                </button>
                <button type="button" class="btn sm primary" style="flex: 1" :disabled="!gpsEnabled" @click="doPatrolCheckin">
                  <RefreshCw :size="12" /> 刷新定位上报
                </button>
              </div>
            </div>

            <div class="form-field">
              <label>本次巡查重点职责场景</label>
              <select v-model.number="selectedPatrolSceneIdx" class="field-input">
                <option v-for="(sc, idx) in PATROL_DUTY_SCENES" :key="sc.duty" :value="idx">
                  {{ getDutyMeta(sc.duty).short }} · {{ sc.place }}
                </option>
              </select>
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
                上传现场工作照并回传核查说明
              </button>
            </div>
          </div>

          <!-- Tab 4: 工作统计（本月分类工作量 + 高敏数据合规拦截） -->
          <div v-else class="m-form">
            <div class="m-card">
              <div class="mc-top">
                <strong><BarChart3 :size="13" /> 本月个人分类工作统计</strong>
                <span class="tag st-ok">同步统计表</span>
              </div>
              <small>每在「事件上报」提交 1 条记录，下方对应分类计数与后台工作量统计表实时 +1。</small>
            </div>

            <div class="m-duty-stats">
              <div v-for="dp in myDutyProgress" :key="dp.id" class="mds-card">
                <div class="mds-top">
                  <span class="dmb-dot" :style="{ background: dp.color }"></span>
                  <strong>{{ dp.seq }}. {{ dp.short }}</strong>
                </div>
                <div class="mds-num num">{{ dp.total }} <small>件</small></div>
                <small class="mds-sub">今日新增 {{ dp.live }} 件</small>
              </div>
            </div>

            <button type="button" class="btn bad-soft sm" style="width: 100%; margin-top: 4px" @click="triggerSensitiveIntercept">
              <ShieldAlert :size="14" /> 尝试查阅重点人员完整身份证与高敏档案
            </button>

            <div v-if="sensitiveAlertOpen" class="m-return-bar">
              <strong>政务数据安全边界拦截：</strong>
              <small>重点人员协管涉及高敏个人隐私，依据长河街道分级授权规范，移动端仅允许脱敏编号上报与轨迹留痕，请前往社区综治中心授权电脑端查阅。</small>
            </div>
          </div>
        </div>

        <nav class="staff-bottom-nav" aria-label="移动端导航">
          <button type="button" :class="{ active: mTab === 'report' }" @click="mTab = 'report'">事件上报</button>
          <button type="button" :class="{ active: mTab === 'todo' }" @click="mTab = 'todo'">待办 ({{ myActiveEvents.length }})</button>
          <button type="button" :class="{ active: mTab === 'patrol' }" @click="mTab = 'patrol'">巡查打卡</button>
          <button type="button" :class="{ active: mTab === 'summary' }" @click="mTab = 'summary'">工作统计</button>
        </nav>
      </section>

      <!-- 右侧：端云同屏实时回执监控台 -->
      <div style="display: flex; flex-direction: column; gap: 14px">
        <section class="panel">
          <div class="panel-head">
            <h2>街道指挥中枢 · 端云实时同步监控台</h2>
            <span class="tag st-ok">全站数据实时联动</span>
          </div>
          <div class="panel-body">
            <p style="margin: 0 0 12px; color: var(--ink-muted); font-size: 13px">
              在左侧掌上网格提交自办闭环、上报四类安全隐患、协报治安/重点人员线索或完成巡查打卡后，后台事件办理中心、社会治理/安全生产总览、驾驶舱地图与工作统计表将同步实时刷新。
            </p>
            <div style="display: flex; gap: 8px; flex-wrap: wrap">
              <button v-if="role.allowedRoutes.includes('/grid')" type="button" class="btn sm primary" @click="router.push('/grid')">事件办理中心 ›</button>
              <button type="button" class="btn sm" @click="router.push('/governance')">社会治理总览 ›</button>
              <button type="button" class="btn sm" @click="router.push('/safety')">安全生产总览 ›</button>
              <button v-if="role.allowedRoutes.includes('/cockpit')" type="button" class="btn sm" @click="router.push('/cockpit')">驾驶舱大屏 ›</button>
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

.duty-6grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 5px;
}

.duty-m-btn {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  padding: 6px 5px;
  border-radius: 7px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  font-size: 11px;
  white-space: nowrap;
  color: var(--ink);
  cursor: pointer;
  transition: all 0.14s ease;
}

.duty-m-btn.active {
  border-color: var(--primary);
  background: color-mix(in srgb, var(--primary) 10%, var(--surface));
  color: var(--primary);
}

.dmb-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.m-duty-hint {
  font-size: 11px;
  line-height: 1.45;
  color: var(--ink-muted);
  background: var(--sunken);
  border: 1px solid var(--line);
  border-radius: 6px;
  padding: 6px 8px;
}

.m-privacy-tip {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: #9f1239;
  background: rgba(190, 18, 60, 0.07);
  border: 1px solid rgba(190, 18, 60, 0.25);
  border-radius: 6px;
  padding: 6px 8px;
}

.hz-4grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.hz-m-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 9px;
  border-radius: 6px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  font-size: 12px;
  font-weight: 600;
  color: var(--ink);
  cursor: pointer;
}

.hz-m-btn i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.hz-m-btn.active {
  border-color: var(--primary);
  background: color-mix(in srgb, var(--primary) 10%, var(--surface));
  color: var(--primary);
}

.m-duty-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.mds-card {
  padding: 9px 10px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--surface);
}

.mds-top {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  color: var(--ink-muted);
  margin-bottom: 4px;
}

.mds-num {
  font-size: 18px;
  font-weight: 700;
  color: var(--ink);
}

.mds-num small {
  font-size: 11px;
  font-weight: 500;
  color: var(--ink-soft);
}

.mds-sub {
  font-size: 11px;
  color: var(--ink-soft);
}

.staff-body {
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.staff-body::-webkit-scrollbar {
  display: none;
  width: 0;
  height: 0;
}

.loc-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.m-data-diff-box {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  padding: 9px 10px;
  border-radius: 8px;
  border: 1px solid var(--line-strong);
  background: var(--sunken);
}

.mdd-col {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.mdd-col span {
  font-size: 10.5px;
  color: var(--ink-soft);
}

.mdd-col strong {
  font-size: 16px;
  color: var(--ink);
}

.mdd-col.is-next strong {
  color: var(--ok, #16a34a);
}

.mdd-col small {
  font-size: 11px;
  font-weight: 500;
  color: var(--ink-soft);
}

.mdd-arrow {
  font-size: 15px;
  font-weight: 700;
  color: var(--ink-soft);
}

.m-pill-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.m-pill-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.m-sub-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 7px 4px;
  font-size: 11px;
  white-space: nowrap;
}

.m-map-snapshot {
  padding: 9px 10px;
  border-radius: 8px;
  border: 1px solid color-mix(in srgb, var(--primary) 26%, var(--line));
  background: color-mix(in srgb, var(--primary) 5%, var(--surface));
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.mms-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11.5px;
  color: var(--ink);
}

.mms-head strong {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mms-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px 8px;
}

.mms-grid > div {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.mms-grid span {
  font-size: 10px;
  color: var(--ink-soft);
}

.mms-grid b {
  font-size: 11.5px;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.m-care-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.m-care-chip {
  padding: 4px 8px;
  border-radius: 999px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  font-size: 11px;
  font-weight: 600;
  color: var(--ink-muted);
  cursor: pointer;
}

.m-care-chip.active {
  border-color: var(--primary);
  background: var(--primary);
  color: #ffffff;
}

.m-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.m-inline-act {
  border: none;
  background: transparent;
  padding: 0;
  font-size: 11px;
  font-weight: 600;
  color: var(--primary);
  cursor: pointer;
}

.m-loc-fill-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 7px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--primary) 10%, var(--surface));
  border: 1px solid color-mix(in srgb, var(--primary) 26%, transparent);
}

.m-loc-fill-btn:hover {
  background: color-mix(in srgb, var(--primary) 16%, var(--surface));
}

.m-pill-4 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.m-mini-pill {
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  font-size: 11.5px;
  font-weight: 600;
  color: var(--ink-muted);
  cursor: pointer;
}

.m-mini-pill.active {
  border-color: var(--primary);
  background: color-mix(in srgb, var(--primary) 10%, var(--surface));
  color: var(--primary);
}

.m-2col-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.m-check-opt {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  color: var(--ink-muted);
  padding: 6px 8px;
  border-radius: 6px;
  background: var(--sunken);
  border: 1px solid var(--line);
  cursor: pointer;
}

.m-cc-collapse {
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
  overflow: hidden;
}

.m-cc-toggle {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border: none;
  background: transparent;
  cursor: pointer;
  font-size: 11.5px;
  color: var(--ink-muted);
  text-align: left;
}

.mct-left {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mct-left b {
  color: var(--ink);
}

.mct-act {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
  color: var(--primary);
  font-weight: 600;
}

.m-cc-body {
  padding: 8px;
  border-top: 1px solid var(--line);
  background: var(--sunken);
}
</style>
