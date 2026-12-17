import { reactive, ref, watch } from 'vue'
import { buildScenePhoto, isLegacySvgPhoto, isBuiltInScenePhoto } from '../utils/sampleImages'
import { evaluateFormula } from '../utils/validators'
import { CHANGHE_COMMUNITY_GEO } from '../utils/changheGeo'

const STORAGE_KEY = 'changhe-smart-community-v17'
const SESSION_AUTH_KEY = 'changhe-auth-session-v3'

function hasSessionAuth() {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(SESSION_AUTH_KEY) === '1'
  } catch {
    return false
  }
}

export function nowStr() {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function formatStayDuration(totalMinutes) {
  const m = Math.max(0, Math.round(Number(totalMinutes) || 0))
  const h = Math.floor(m / 60)
  const rem = m % 60
  if (h <= 0) return `${rem}分钟`
  if (rem === 0) return `${h}小时`
  return `${h}小时${rem}分`
}

export const PRESETS = [
  { id: 'vermilion-seal', label: '宣瓷墨印', sw1: '#b81c28', sw2: '#b58d42' },
  { id: 'cloud-portal', label: '晴蓝云智', sw1: '#1464e6', sw2: '#3b9ef8' },
  { id: 'pearl-glass', label: '珍珠玻璃', sw1: '#236de9', sw2: '#82dd2d' },
  { id: 'civic-trust', label: '政务端庄', sw1: '#1a56b8', sw2: '#17703a' },
  { id: 'jade-emerald', label: '翠松玉青', sw1: '#0f766e', sw2: '#f59e0b' },
  { id: 'command-dark', label: '星曜深色', sw1: '#0e1726', sw2: '#4fd3f2' }
]

export const COCKPIT_MODULES = [
  { idx: 0, key: 'overview', label: '全域总览', short: '总览' },
  { idx: 1, key: 'party', label: '党的建设', short: '党建' },
  { idx: 2, key: 'economy', label: '经济发展', short: '经济' },
  { idx: 3, key: 'governance', label: '社会治理', short: '治理' },
  { idx: 4, key: 'safety', label: '安全生产', short: '安全' }
]

export const PATROL_VIEW_SCOPES = [
  { value: 'all', label: '全街道轨迹' },
  { value: 'community', label: '仅本社区轨迹' },
  { value: 'self', label: '仅本人轨迹' },
  { value: 'none', label: '禁止查看' }
]

export const DEFAULT_ROLES = [
  {
    id: 'street_admin',
    name: '街道主要领导',
    userName: '张志国',
    dept: '长河街道党政综合办',
    scope: '全街道',
    landingMode: 'leader',
    defaultCockpitModule: 0,
    allowedCockpitModules: [0, 1, 2, 3, 4],
    patrolViewScope: 'all',
    desc: '全街道 17+1 社区全局统筹、跨条线派单、复核销号、权限与组织动态配置',
    allowedRoutes: ['/portal', '/cockpit', '/party', '/armed-forces', '/economy', '/governance', '/safety', '/data-hub', '/think-tank', '/grid', '/data-direct', '/mobile', '/xinchuang'],
    canDispatch: true,
    canCloseEvent: true,
    canReturnEvent: true,
    canViewCc: true,
    canConfigRules: true,
    canManagePermissions: true,
    canDeleteLedgerRow: true,
    canManageArmedDocs: true,
    canViewArmedRoster: true,
    canViewSensitiveSpecial: true,
    rowIsolationOnlySelf: false
  },
  {
    id: 'leader_party',
    name: '党建分管领导',
    userName: '赵卫军',
    dept: '长河街道党建办 · 武装部',
    scope: '全街道',
    landingMode: 'leader',
    defaultCockpitModule: 1,
    allowedCockpitModules: [0, 1],
    patrolViewScope: 'none',
    desc: '分管党的建设与数字武装专题，大屏与后台聚焦全域总览、党的建设与数字武装',
    allowedRoutes: ['/portal', '/cockpit', '/data-hub', '/think-tank', '/party', '/armed-forces'],
    canDispatch: false,
    canCloseEvent: false,
    canReturnEvent: false,
    canViewCc: true,
    canConfigRules: false,
    canManagePermissions: false,
    canDeleteLedgerRow: false,
    canManageArmedDocs: true,
    canViewArmedRoster: true,
    canViewSensitiveSpecial: true,
    rowIsolationOnlySelf: false
  },
  {
    id: 'leader_economy',
    name: '经济分管领导',
    userName: '刘文清',
    dept: '长河街道经济发展办公室',
    scope: '全街道',
    landingMode: 'leader',
    defaultCockpitModule: 2,
    allowedCockpitModules: [0, 2],
    patrolViewScope: 'none',
    desc: '分管楼宇经济、规上企业与畅和产业社区，大屏与后台聚焦经济发展与企业一表通',
    allowedRoutes: ['/portal', '/cockpit', '/data-hub', '/think-tank', '/economy', '/data-direct'],
    canDispatch: false,
    canCloseEvent: false,
    canReturnEvent: false,
    canViewCc: true,
    canConfigRules: false,
    canManagePermissions: false,
    canDeleteLedgerRow: false,
    canManageArmedDocs: false,
    canViewArmedRoster: false,
    canViewSensitiveSpecial: false,
    rowIsolationOnlySelf: false
  },
  {
    id: 'leader_governance',
    name: '综治分管领导',
    userName: '李建明',
    dept: '长河街道社会治理综合指挥中心',
    scope: '全街道',
    landingMode: 'leader',
    defaultCockpitModule: 3,
    allowedCockpitModules: [0, 3],
    patrolViewScope: 'all',
    desc: '分管社会治理、12345 热线 24h 督办、全街道网格轨迹考核与权限统筹',
    allowedRoutes: ['/portal', '/cockpit', '/data-hub', '/think-tank', '/governance', '/grid', '/data-direct', '/xinchuang'],
    canDispatch: true,
    canCloseEvent: true,
    canReturnEvent: true,
    canViewCc: true,
    canConfigRules: true,
    canManagePermissions: true,
    canDeleteLedgerRow: false,
    canManageArmedDocs: false,
    canViewArmedRoster: false,
    canViewSensitiveSpecial: true,
    rowIsolationOnlySelf: false
  },
  {
    id: 'leader_safety',
    name: '安全分管领导',
    userName: '王海峰',
    dept: '长河街道应急管理与安全生产办',
    scope: '全街道',
    landingMode: 'leader',
    defaultCockpitModule: 4,
    allowedCockpitModules: [0, 4],
    patrolViewScope: 'all',
    desc: '分管安全生产、九小场所核查与隐患销号，大屏与后台聚焦安全生产及事件处置',
    allowedRoutes: ['/portal', '/cockpit', '/data-hub', '/think-tank', '/safety', '/grid', '/data-direct'],
    canDispatch: true,
    canCloseEvent: true,
    canReturnEvent: true,
    canViewCc: true,
    canConfigRules: true,
    canManagePermissions: false,
    canDeleteLedgerRow: false,
    canManageArmedDocs: false,
    canViewArmedRoster: false,
    canViewSensitiveSpecial: false,
    rowIsolationOnlySelf: false
  },
  {
    id: 'grid_office',
    name: '街道网格办主任',
    userName: '陈秀华',
    dept: '长河街道网格化服务管理中心',
    scope: '全街道',
    landingMode: 'leader',
    defaultCockpitModule: 3,
    allowedCockpitModules: [0, 3, 4],
    patrolViewScope: 'all',
    desc: '统筹全街道 17+1 社区网格考核、12345 24h 督办、停留阈值与动态权限调整',
    allowedRoutes: ['/portal', '/cockpit', '/data-hub', '/think-tank', '/governance', '/safety', '/grid', '/data-direct', '/mobile', '/xinchuang'],
    canDispatch: true,
    canCloseEvent: true,
    canReturnEvent: true,
    canViewCc: true,
    canConfigRules: true,
    canManagePermissions: true,
    canDeleteLedgerRow: true,
    canManageArmedDocs: false,
    canViewArmedRoster: true,
    canViewSensitiveSpecial: true,
    rowIsolationOnlySelf: false
  },
  {
    id: 'community_admin',
    name: '德馨社区书记',
    userName: '周建国',
    dept: '德馨社区党总支',
    scope: '德馨社区',
    landingMode: 'staff',
    defaultCockpitModule: 0,
    allowedCockpitModules: [0, 1, 2, 3, 4],
    patrolViewScope: 'community',
    desc: '本社区全业务统筹、事件受理派单、查看本社区网格员轨迹与抄送知晓',
    allowedRoutes: ['/portal', '/cockpit', '/party', '/armed-forces', '/economy', '/governance', '/safety', '/data-hub', '/think-tank', '/grid', '/data-direct', '/mobile'],
    canDispatch: true,
    canCloseEvent: false,
    canReturnEvent: true,
    canViewCc: true,
    canConfigRules: false,
    canManagePermissions: false,
    canDeleteLedgerRow: false,
    canManageArmedDocs: false,
    canViewArmedRoster: true,
    canViewSensitiveSpecial: true,
    rowIsolationOnlySelf: false
  },
  {
    id: 'industrial_secretary',
    name: '畅和产业社区书记',
    userName: '宋明辉',
    dept: '畅和产业社区党总支',
    scope: '畅和产业社区',
    landingMode: 'staff',
    defaultCockpitModule: 2,
    allowedCockpitModules: [0, 1, 2, 3, 4],
    patrolViewScope: 'community',
    desc: '第 18 产业社区写字楼宇统筹，大屏默认聚焦经济发展并锁定畅和产业社区',
    allowedRoutes: ['/portal', '/cockpit', '/party', '/armed-forces', '/economy', '/governance', '/safety', '/data-hub', '/think-tank', '/grid', '/data-direct', '/mobile'],
    canDispatch: true,
    canCloseEvent: false,
    canReturnEvent: true,
    canViewCc: true,
    canConfigRules: false,
    canManagePermissions: false,
    canDeleteLedgerRow: false,
    canManageArmedDocs: false,
    canViewArmedRoster: true,
    canViewSensitiveSpecial: false,
    rowIsolationOnlySelf: false
  },
  {
    id: 'grid_staff',
    name: '专职网格员·李敏',
    userName: '李敏',
    dept: '德馨社区第一网格',
    scope: '德馨社区',
    landingMode: 'staff',
    defaultCockpitModule: 3,
    allowedCockpitModules: [3],
    patrolViewScope: 'self',
    desc: '一线巡查、自办闭环、无法处理上报领导与本人填报（严格行级与轨迹隔离）',
    allowedRoutes: ['/portal', '/governance', '/grid', '/data-direct', '/mobile'],
    canDispatch: false,
    canCloseEvent: false,
    canReturnEvent: false,
    canViewCc: false,
    canConfigRules: false,
    canManagePermissions: false,
    canDeleteLedgerRow: false,
    canManageArmedDocs: false,
    canViewArmedRoster: false,
    canViewSensitiveSpecial: false,
    rowIsolationOnlySelf: true
  }
]

export const ROLES = DEFAULT_ROLES

function cloneRoleList(list) {
  return list.map((r) => ({
    ...r,
    allowedRoutes: [...(r.allowedRoutes || [])],
    allowedCockpitModules: [...(r.allowedCockpitModules || [0, 1, 2, 3, 4])]
  }))
}

function getCommunityGeo(name, fallbackLat, fallbackLng) {
  const hit = CHANGHE_COMMUNITY_GEO[name]
  if (hit) return hit
  return {
    center: [fallbackLat, fallbackLng],
    polygon: [
      [fallbackLat + 0.004, fallbackLng - 0.005],
      [fallbackLat + 0.004, fallbackLng + 0.005],
      [fallbackLat - 0.004, fallbackLng + 0.005],
      [fallbackLat - 0.004, fallbackLng - 0.005]
    ]
  }
}

// 德州市天衢新区长河街道官方 17 个居民社区 + 第 18 个「畅和产业社区」（楼宇经济专属社区）
const RAW_COMMUNITIES = [
  { name: '德馨社区', center: [37.45784, 116.34178], lead: '周建国', phone: '0534-2681001', grids: 8, health: 'ok', pop: 9680, hukou: 7420, party: 214, committees: 9, gridStaff: 8, publicPost: 14, students: 1240, elderly: 1860, malePct: 50.4, special: { elderAlone: 54, lowIncome: 22, disabled: 36, veteran: 48 }, honors: ['山东省和谐示范社区', '德州市红领物业标杆社区'], biz: { large: 14, small: 112, self: 318, school: 6, coBuild: 8, residentUnit: 12, revenue: 18.6, tax: 1.24, growth: 8.4, buildings: 2, occupancy: 88.5, employees: 4120 }, safety: { keyObj: 42, regEnt: 126, nineSmall: 198, hazards: 22, fixed: 21, coverage: 98.4 }, housing: { commercial: 5, resettle: 2, old: 1, buildings: 68, units: 196, homes: 3620, propertyRate: 97, garages: 11, rooms: 14, selfLive: 2540, rent: 820, vacant: 260 }, env: { sites: 2, bareSoil: 1850, farmland: 80, forest: 45, wetland: 18, rivers: 2.1, roads: 8.6, floodPts: 1, firePts: 1 }, gov: { points: 34, passRate: 97.1, hotline12345: 42, hotlineOnTime: 97.6, selfClosed: 86, aidStation: { wheelchair: 6, crutch: 10, medkit: 8, toolbox: 12, umbrella: 30 } }, armed: { militia: 28, militiaCap: '王大勇', recruitReg: 86, recruitApply: 28, recruitPass: 14, veterans: 112, eduPlaces: 2, eduCount: 9, eduPeople: 480 } },
  { name: '八里庄社区', center: [37.45714, 116.35385], lead: '林晓梅', phone: '0534-2681002', grids: 7, health: 'warn', pop: 8420, hukou: 6840, party: 176, committees: 8, gridStaff: 7, publicPost: 12, students: 980, elderly: 1710, malePct: 51.1, special: { elderAlone: 48, lowIncome: 28, disabled: 31, veteran: 42 }, honors: ['天衢新区基层党建先进单位'], biz: { large: 9, small: 88, self: 294, school: 4, coBuild: 6, residentUnit: 9, revenue: 13.2, tax: 0.86, growth: 7.2, buildings: 1, occupancy: 86.0, employees: 2960 }, safety: { keyObj: 39, regEnt: 98, nineSmall: 246, hazards: 26, fixed: 23, coverage: 94.2 }, housing: { commercial: 3, resettle: 3, old: 1, buildings: 56, units: 164, homes: 3120, propertyRate: 91, garages: 8, rooms: 11, selfLive: 2120, rent: 780, vacant: 220 }, env: { sites: 3, bareSoil: 4200, farmland: 180, forest: 68, wetland: 24, rivers: 1.8, roads: 7.4, floodPts: 2, firePts: 2 }, gov: { points: 28, passRate: 92.9, hotline12345: 56, hotlineOnTime: 92.9, selfClosed: 74, aidStation: { wheelchair: 4, crutch: 8, medkit: 6, toolbox: 10, umbrella: 24 } }, armed: { militia: 24, militiaCap: '刘振华', recruitReg: 72, recruitApply: 22, recruitPass: 11, veterans: 96, eduPlaces: 1, eduCount: 6, eduPeople: 320 } },
  { name: '绿城社区', center: [37.45657, 116.36563], lead: '陈建华', phone: '0534-2681003', grids: 7, health: 'ok', pop: 9120, hukou: 7180, party: 196, committees: 8, gridStaff: 7, publicPost: 11, students: 1140, elderly: 1620, malePct: 49.9, special: { elderAlone: 40, lowIncome: 15, disabled: 24, veteran: 45 }, honors: ['德州市红色业委会示范社区', '天衢新区高品质宜居社区'], biz: { large: 13, small: 118, self: 312, school: 4, coBuild: 9, residentUnit: 14, revenue: 21.4, tax: 1.48, growth: 9.6, buildings: 4, occupancy: 89.2, employees: 4680 }, safety: { keyObj: 38, regEnt: 118, nineSmall: 214, hazards: 19, fixed: 19, coverage: 98.2 }, housing: { commercial: 6, resettle: 1, old: 0, buildings: 64, units: 188, homes: 3480, propertyRate: 98, garages: 12, rooms: 14, selfLive: 2510, rent: 760, vacant: 210 }, env: { sites: 2, bareSoil: 1450, farmland: 60, forest: 44, wetland: 16, rivers: 1.5, roads: 8.9, floodPts: 1, firePts: 1 }, gov: { points: 33, passRate: 97.4, hotline12345: 38, hotlineOnTime: 97.4, selfClosed: 82, aidStation: { wheelchair: 6, crutch: 9, medkit: 7, toolbox: 10, umbrella: 28 } }, armed: { militia: 25, militiaCap: '陈志勇', recruitReg: 75, recruitApply: 24, recruitPass: 13, veterans: 104, eduPlaces: 1, eduCount: 8, eduPeople: 420 } },
  { name: '蔚嘉社区', center: [37.45088, 116.34035], lead: '许文静', phone: '0534-2681004', grids: 7, health: 'ok', pop: 8840, hukou: 6960, party: 188, committees: 8, gridStaff: 7, publicPost: 11, students: 1180, elderly: 1540, malePct: 50.1, special: { elderAlone: 42, lowIncome: 16, disabled: 25, veteran: 43 }, honors: ['德州市完整社区建设示范点'], biz: { large: 11, small: 106, self: 286, school: 5, coBuild: 7, residentUnit: 10, revenue: 16.8, tax: 1.12, growth: 8.9, buildings: 3, occupancy: 87.6, employees: 3740 }, safety: { keyObj: 34, regEnt: 104, nineSmall: 188, hazards: 18, fixed: 18, coverage: 98.1 }, housing: { commercial: 5, resettle: 1, old: 0, buildings: 58, units: 174, homes: 3360, propertyRate: 96, garages: 10, rooms: 13, selfLive: 2420, rent: 730, vacant: 210 }, env: { sites: 1, bareSoil: 980, farmland: 0, forest: 32, wetland: 14, rivers: 1.6, roads: 7.8, floodPts: 1, firePts: 1 }, gov: { points: 31, passRate: 96.8, hotline12345: 35, hotlineOnTime: 97.1, selfClosed: 79, aidStation: { wheelchair: 5, crutch: 8, medkit: 7, toolbox: 10, umbrella: 26 } }, armed: { militia: 24, militiaCap: '许建军', recruitReg: 70, recruitApply: 23, recruitPass: 12, veterans: 94, eduPlaces: 1, eduCount: 7, eduPeople: 380 } },
  { name: '杨庄社区', center: [37.44981, 116.35385], lead: '赵明远', phone: '0534-2681005', grids: 6, health: 'ok', pop: 7260, hukou: 5910, party: 158, committees: 7, gridStaff: 6, publicPost: 10, students: 840, elderly: 1490, malePct: 50.8, special: { elderAlone: 39, lowIncome: 19, disabled: 26, veteran: 37 }, honors: ['德州市平安建设示范社区'], biz: { large: 8, small: 76, self: 215, school: 4, coBuild: 5, residentUnit: 7, revenue: 10.8, tax: 0.72, growth: 6.8, buildings: 1, occupancy: 84.5, employees: 2340 }, safety: { keyObj: 29, regEnt: 84, nineSmall: 164, hazards: 17, fixed: 17, coverage: 97.6 }, housing: { commercial: 3, resettle: 2, old: 1, buildings: 48, units: 142, homes: 2680, propertyRate: 93, garages: 7, rooms: 9, selfLive: 1860, rent: 610, vacant: 210 }, env: { sites: 1, bareSoil: 1400, farmland: 120, forest: 52, wetland: 16, rivers: 1.4, roads: 6.2, floodPts: 1, firePts: 1 }, gov: { points: 25, passRate: 96.0, hotline12345: 31, hotlineOnTime: 96.8, selfClosed: 64, aidStation: { wheelchair: 5, crutch: 6, medkit: 6, toolbox: 8, umbrella: 20 } }, armed: { militia: 22, militiaCap: '杨志刚', recruitReg: 65, recruitApply: 19, recruitPass: 10, veterans: 84, eduPlaces: 1, eduCount: 7, eduPeople: 340 } },
  { name: '堤口社区', center: [37.44714, 116.3336], lead: '孙雅琴', phone: '0534-2681006', grids: 7, health: 'bad', pop: 8640, hukou: 6520, party: 184, committees: 8, gridStaff: 7, publicPost: 13, students: 980, elderly: 1740, malePct: 50.2, special: { elderAlone: 52, lowIncome: 25, disabled: 33, veteran: 44 }, honors: ['德州市巾帼文明示范社区'], biz: { large: 10, small: 94, self: 282, school: 5, coBuild: 6, residentUnit: 10, revenue: 14.2, tax: 0.94, growth: 7.1, buildings: 2, occupancy: 85.0, employees: 3240 }, safety: { keyObj: 44, regEnt: 109, nineSmall: 238, hazards: 31, fixed: 27, coverage: 91.7 }, housing: { commercial: 4, resettle: 2, old: 2, buildings: 58, units: 168, homes: 3180, propertyRate: 89, garages: 9, rooms: 12, selfLive: 2110, rent: 840, vacant: 230 }, env: { sites: 3, bareSoil: 3650, farmland: 60, forest: 38, wetland: 26, rivers: 3.4, roads: 8.1, floodPts: 3, firePts: 2 }, gov: { points: 32, passRate: 90.6, hotline12345: 64, hotlineOnTime: 90.6, selfClosed: 71, aidStation: { wheelchair: 6, crutch: 9, medkit: 8, toolbox: 11, umbrella: 28 } }, armed: { militia: 26, militiaCap: '陈国强', recruitReg: 78, recruitApply: 25, recruitPass: 12, veterans: 98, eduPlaces: 1, eduCount: 8, eduPeople: 410 } },
  { name: '星凯社区', center: [37.44497, 116.34407], lead: '吴志强', phone: '0534-2681007', grids: 9, health: 'ok', pop: 10820, hukou: 7680, party: 246, committees: 10, gridStaff: 9, publicPost: 15, students: 1380, elderly: 1840, malePct: 49.8, special: { elderAlone: 46, lowIncome: 16, disabled: 28, veteran: 51 }, honors: ['德州市完整社区建设试点', '德州市营商环境先锋社区'], biz: { large: 24, small: 162, self: 412, school: 6, coBuild: 12, residentUnit: 18, revenue: 34.8, tax: 2.46, growth: 11.4, buildings: 6, occupancy: 92.5, employees: 7280 }, safety: { keyObj: 56, regEnt: 188, nineSmall: 294, hazards: 24, fixed: 24, coverage: 99.0 }, housing: { commercial: 8, resettle: 1, old: 0, buildings: 72, units: 216, homes: 4120, propertyRate: 99, garages: 16, rooms: 18, selfLive: 2780, rent: 1100, vacant: 240 }, env: { sites: 2, bareSoil: 1200, farmland: 0, forest: 28, wetland: 12, rivers: 1.2, roads: 11.4, floodPts: 1, firePts: 1 }, gov: { points: 40, passRate: 97.5, hotline12345: 48, hotlineOnTime: 97.9, selfClosed: 98, aidStation: { wheelchair: 8, crutch: 12, medkit: 10, toolbox: 14, umbrella: 40 } }, armed: { militia: 32, militiaCap: '郭胜利', recruitReg: 94, recruitApply: 34, recruitPass: 18, veterans: 126, eduPlaces: 2, eduCount: 12, eduPeople: 680 } },
  { name: '尚德社区', center: [37.44353, 116.35379], lead: '马淑芬', phone: '0534-2681008', grids: 7, health: 'ok', pop: 8860, hukou: 6950, party: 192, committees: 8, gridStaff: 7, publicPost: 11, students: 1120, elderly: 1680, malePct: 49.6, special: { elderAlone: 44, lowIncome: 18, disabled: 25, veteran: 46 }, honors: ['德州市双拥模范社区'], biz: { large: 12, small: 104, self: 278, school: 5, coBuild: 8, residentUnit: 11, revenue: 16.5, tax: 1.10, growth: 8.2, buildings: 2, occupancy: 88.0, employees: 3620 }, safety: { keyObj: 35, regEnt: 116, nineSmall: 192, hazards: 19, fixed: 18, coverage: 96.8 }, housing: { commercial: 5, resettle: 1, old: 1, buildings: 58, units: 172, homes: 3340, propertyRate: 96, garages: 10, rooms: 13, selfLive: 2380, rent: 740, vacant: 220 }, env: { sites: 1, bareSoil: 960, farmland: 40, forest: 34, wetland: 14, rivers: 1.6, roads: 7.9, floodPts: 1, firePts: 1 }, gov: { points: 30, passRate: 96.7, hotline12345: 36, hotlineOnTime: 97.2, selfClosed: 76, aidStation: { wheelchair: 5, crutch: 8, medkit: 7, toolbox: 10, umbrella: 26 } }, armed: { militia: 25, militiaCap: '徐海军', recruitReg: 74, recruitApply: 24, recruitPass: 13, veterans: 118, eduPlaces: 1, eduCount: 9, eduPeople: 440 } },
  { name: '簸箕刘社区', center: [37.4423, 116.36551], lead: '刘庆国', phone: '0534-2681009', grids: 6, health: 'warn', pop: 7480, hukou: 6210, party: 162, committees: 7, gridStaff: 6, publicPost: 10, students: 880, elderly: 1560, malePct: 51.0, special: { elderAlone: 41, lowIncome: 22, disabled: 27, veteran: 38 }, honors: ['天衢新区文明实践先进社区'], biz: { large: 7, small: 78, self: 228, school: 3, coBuild: 5, residentUnit: 8, revenue: 11.4, tax: 0.74, growth: 6.9, buildings: 1, occupancy: 83.2, employees: 2480 }, safety: { keyObj: 31, regEnt: 86, nineSmall: 182, hazards: 20, fixed: 18, coverage: 94.6 }, housing: { commercial: 2, resettle: 3, old: 1, buildings: 48, units: 144, homes: 2780, propertyRate: 91, garages: 7, rooms: 9, selfLive: 1960, rent: 610, vacant: 210 }, env: { sites: 2, bareSoil: 2640, farmland: 180, forest: 56, wetland: 18, rivers: 1.5, roads: 6.8, floodPts: 1, firePts: 2 }, gov: { points: 26, passRate: 93.4, hotline12345: 44, hotlineOnTime: 93.2, selfClosed: 68, aidStation: { wheelchair: 4, crutch: 7, medkit: 6, toolbox: 9, umbrella: 22 } }, armed: { militia: 21, militiaCap: '刘建强', recruitReg: 62, recruitApply: 19, recruitPass: 10, veterans: 82, eduPlaces: 1, eduCount: 6, eduPeople: 310 } },
  { name: '锦绣社区', center: [37.43729, 116.32854], lead: '郑海燕', phone: '0534-2681010', grids: 8, health: 'ok', pop: 9540, hukou: 7480, party: 218, committees: 9, gridStaff: 8, publicPost: 13, students: 1220, elderly: 1780, malePct: 49.9, special: { elderAlone: 49, lowIncome: 19, disabled: 30, veteran: 49 }, honors: ['山东省志愿服务先进社区'], biz: { large: 14, small: 114, self: 298, school: 6, coBuild: 8, residentUnit: 13, revenue: 19.6, tax: 1.32, growth: 8.7, buildings: 2, occupancy: 88.8, employees: 4220 }, safety: { keyObj: 40, regEnt: 128, nineSmall: 206, hazards: 18, fixed: 18, coverage: 98.1 }, housing: { commercial: 6, resettle: 1, old: 1, buildings: 64, units: 188, homes: 3560, propertyRate: 96, garages: 12, rooms: 14, selfLive: 2540, rent: 790, vacant: 230 }, env: { sites: 2, bareSoil: 1620, farmland: 30, forest: 42, wetland: 18, rivers: 2.6, roads: 8.8, floodPts: 1, firePts: 1 }, gov: { points: 34, passRate: 97.1, hotline12345: 39, hotlineOnTime: 97.4, selfClosed: 84, aidStation: { wheelchair: 6, crutch: 10, medkit: 8, toolbox: 11, umbrella: 32 } }, armed: { militia: 28, militiaCap: '钱永刚', recruitReg: 79, recruitApply: 27, recruitPass: 14, veterans: 108, eduPlaces: 2, eduCount: 10, eduPeople: 560 } },
  { name: '泰和社区', center: [37.43683, 116.3387], lead: '李文博', phone: '0534-2681011', grids: 8, health: 'ok', pop: 10240, hukou: 8120, party: 228, committees: 9, gridStaff: 8, publicPost: 14, students: 1340, elderly: 1980, malePct: 50.1, special: { elderAlone: 51, lowIncome: 20, disabled: 32, veteran: 56 }, honors: ['全国综合减灾示范社区', '德州市国防教育示范阵地'], biz: { large: 16, small: 124, self: 342, school: 6, coBuild: 9, residentUnit: 14, revenue: 22.1, tax: 1.54, growth: 9.1, buildings: 3, occupancy: 90.4, employees: 4860 }, safety: { keyObj: 46, regEnt: 140, nineSmall: 228, hazards: 20, fixed: 20, coverage: 98.6 }, housing: { commercial: 6, resettle: 2, old: 0, buildings: 70, units: 208, homes: 3840, propertyRate: 97, garages: 13, rooms: 15, selfLive: 2740, rent: 860, vacant: 240 }, env: { sites: 1, bareSoil: 1100, farmland: 60, forest: 48, wetland: 20, rivers: 1.9, roads: 9.2, floodPts: 1, firePts: 1 }, gov: { points: 36, passRate: 97.2, hotline12345: 41, hotlineOnTime: 97.6, selfClosed: 91, aidStation: { wheelchair: 7, crutch: 11, medkit: 9, toolbox: 12, umbrella: 34 } }, armed: { militia: 30, militiaCap: '孙立新', recruitReg: 82, recruitApply: 29, recruitPass: 15, veterans: 132, eduPlaces: 2, eduCount: 11, eduPeople: 620 } },
  { name: '香港城社区', center: [37.4359, 116.34596], lead: '王晓丽', phone: '0534-2681012', grids: 6, health: 'ok', pop: 7920, hukou: 6180, party: 168, committees: 7, gridStaff: 6, publicPost: 9, students: 960, elderly: 1420, malePct: 49.7, special: { elderAlone: 34, lowIncome: 14, disabled: 21, veteran: 36 }, honors: ['德州市商居融合示范社区'], biz: { large: 12, small: 116, self: 326, school: 3, coBuild: 7, residentUnit: 11, revenue: 18.4, tax: 1.26, growth: 9.3, buildings: 3, occupancy: 89.6, employees: 4080 }, safety: { keyObj: 36, regEnt: 112, nineSmall: 224, hazards: 17, fixed: 16, coverage: 97.2 }, housing: { commercial: 5, resettle: 0, old: 0, buildings: 52, units: 156, homes: 2980, propertyRate: 97, garages: 11, rooms: 12, selfLive: 2080, rent: 710, vacant: 190 }, env: { sites: 1, bareSoil: 720, farmland: 0, forest: 24, wetland: 10, rivers: 1.1, roads: 6.9, floodPts: 1, firePts: 1 }, gov: { points: 29, passRate: 96.5, hotline12345: 37, hotlineOnTime: 97.3, selfClosed: 72, aidStation: { wheelchair: 5, crutch: 8, medkit: 6, toolbox: 9, umbrella: 24 } }, armed: { militia: 21, militiaCap: '王志远', recruitReg: 64, recruitApply: 21, recruitPass: 11, veterans: 86, eduPlaces: 1, eduCount: 7, eduPeople: 360 } },
  { name: '赵辛社区', center: [37.43514, 116.35354], lead: '高建平', phone: '0534-2681013', grids: 6, health: 'warn', pop: 6940, hukou: 5720, party: 148, committees: 7, gridStaff: 6, publicPost: 9, students: 790, elderly: 1460, malePct: 51.3, special: { elderAlone: 41, lowIncome: 24, disabled: 29, veteran: 34 }, honors: ['天衢新区生态宜居社区'], biz: { large: 7, small: 72, self: 198, school: 3, coBuild: 4, residentUnit: 6, revenue: 9.6, tax: 0.62, growth: 6.5, buildings: 1, occupancy: 82.0, employees: 2120 }, safety: { keyObj: 26, regEnt: 74, nineSmall: 156, hazards: 21, fixed: 18, coverage: 93.2 }, housing: { commercial: 2, resettle: 3, old: 1, buildings: 44, units: 132, homes: 2540, propertyRate: 90, garages: 6, rooms: 8, selfLive: 1780, rent: 560, vacant: 200 }, env: { sites: 2, bareSoil: 3200, farmland: 260, forest: 84, wetland: 32, rivers: 2.3, roads: 6.8, floodPts: 2, firePts: 3 }, gov: { points: 24, passRate: 91.7, hotline12345: 46, hotlineOnTime: 91.3, selfClosed: 61, aidStation: { wheelchair: 4, crutch: 6, medkit: 5, toolbox: 8, umbrella: 18 } }, armed: { militia: 20, militiaCap: '赵铁柱', recruitReg: 60, recruitApply: 18, recruitPass: 9, veterans: 76, eduPlaces: 1, eduCount: 5, eduPeople: 260 } },
  { name: '小温社区', center: [37.43425, 116.36491], lead: '温长青', phone: '0534-2681014', grids: 6, health: 'ok', pop: 7620, hukou: 6280, party: 164, committees: 7, gridStaff: 6, publicPost: 10, students: 910, elderly: 1520, malePct: 50.4, special: { elderAlone: 38, lowIncome: 18, disabled: 24, veteran: 39 }, honors: ['德州市老旧小区加梯示范社区'], biz: { large: 11, small: 92, self: 246, school: 4, coBuild: 8, residentUnit: 12, revenue: 15.8, tax: 1.06, growth: 8.0, buildings: 2, occupancy: 87.4, employees: 3420 }, safety: { keyObj: 32, regEnt: 96, nineSmall: 178, hazards: 16, fixed: 15, coverage: 96.9 }, housing: { commercial: 4, resettle: 2, old: 1, buildings: 52, units: 154, homes: 2880, propertyRate: 94, garages: 8, rooms: 11, selfLive: 2040, rent: 640, vacant: 200 }, env: { sites: 2, bareSoil: 1860, farmland: 140, forest: 46, wetland: 18, rivers: 1.7, roads: 7.4, floodPts: 1, firePts: 2 }, gov: { points: 28, passRate: 96.4, hotline12345: 34, hotlineOnTime: 97.1, selfClosed: 69, aidStation: { wheelchair: 5, crutch: 7, medkit: 6, toolbox: 9, umbrella: 22 } }, armed: { militia: 22, militiaCap: '温志刚', recruitReg: 66, recruitApply: 20, recruitPass: 11, veterans: 88, eduPlaces: 1, eduCount: 7, eduPeople: 350 } },
  { name: '明德社区', center: [37.42492, 116.33521], lead: '韩立军', phone: '0534-2681015', grids: 7, health: 'ok', pop: 8380, hukou: 6740, party: 178, committees: 8, gridStaff: 7, publicPost: 11, students: 1020, elderly: 1640, malePct: 50.5, special: { elderAlone: 37, lowIncome: 17, disabled: 24, veteran: 41 }, honors: ['德州市文明实践样板社区', '全龄友好示范社区'], biz: { large: 10, small: 96, self: 258, school: 5, coBuild: 7, residentUnit: 10, revenue: 14.6, tax: 0.98, growth: 7.8, buildings: 2, occupancy: 86.2, employees: 3180 }, safety: { keyObj: 33, regEnt: 102, nineSmall: 196, hazards: 16, fixed: 16, coverage: 98.0 }, housing: { commercial: 5, resettle: 1, old: 1, buildings: 58, units: 168, homes: 3140, propertyRate: 95, garages: 9, rooms: 11, selfLive: 2240, rent: 690, vacant: 210 }, env: { sites: 1, bareSoil: 1150, farmland: 80, forest: 36, wetland: 12, rivers: 1.3, roads: 6.9, floodPts: 1, firePts: 1 }, gov: { points: 29, passRate: 96.6, hotline12345: 33, hotlineOnTime: 97.0, selfClosed: 78, aidStation: { wheelchair: 5, crutch: 7, medkit: 6, toolbox: 9, umbrella: 22 } }, armed: { militia: 24, militiaCap: '韩志勇', recruitReg: 68, recruitApply: 22, recruitPass: 12, veterans: 96, eduPlaces: 1, eduCount: 8, eduPeople: 390 } },
  { name: '岳庄社区', center: [37.42445, 116.35366], lead: '曹国栋', phone: '0534-2681016', grids: 6, health: 'warn', pop: 6820, hukou: 5680, party: 146, committees: 7, gridStaff: 6, publicPost: 9, students: 760, elderly: 1480, malePct: 51.4, special: { elderAlone: 42, lowIncome: 26, disabled: 28, veteran: 33 }, honors: ['天衢新区乡风文明示范点'], biz: { large: 6, small: 68, self: 192, school: 3, coBuild: 5, residentUnit: 6, revenue: 8.8, tax: 0.58, growth: 6.6, buildings: 2, occupancy: 84.0, employees: 1960 }, safety: { keyObj: 24, regEnt: 69, nineSmall: 148, hazards: 19, fixed: 16, coverage: 92.5 }, housing: { commercial: 2, resettle: 3, old: 2, buildings: 44, units: 128, homes: 2480, propertyRate: 88, garages: 6, rooms: 8, selfLive: 1740, rent: 540, vacant: 200 }, env: { sites: 2, bareSoil: 3200, farmland: 340, forest: 96, wetland: 34, rivers: 2.4, roads: 6.1, floodPts: 2, firePts: 3 }, gov: { points: 23, passRate: 91.3, hotline12345: 45, hotlineOnTime: 91.1, selfClosed: 58, aidStation: { wheelchair: 4, crutch: 6, medkit: 5, toolbox: 8, umbrella: 18 } }, armed: { militia: 20, militiaCap: '岳明强', recruitReg: 56, recruitApply: 16, recruitPass: 8, veterans: 72, eduPlaces: 1, eduCount: 5, eduPeople: 240 } },
  { name: '郭家庵社区', center: [37.42441, 116.36504], lead: '郭秀莲', phone: '0534-2681017', grids: 6, health: 'ok', pop: 6480, hukou: 5420, party: 138, committees: 7, gridStaff: 6, publicPost: 9, students: 710, elderly: 1360, malePct: 51.0, special: { elderAlone: 38, lowIncome: 23, disabled: 24, veteran: 31 }, honors: ['德州市农村人居环境示范片区'], biz: { large: 5, small: 62, self: 176, school: 2, coBuild: 4, residentUnit: 5, revenue: 7.4, tax: 0.48, growth: 6.2, buildings: 1, occupancy: 81.5, employees: 1680 }, safety: { keyObj: 23, regEnt: 64, nineSmall: 154, hazards: 15, fixed: 15, coverage: 96.8 }, housing: { commercial: 2, resettle: 3, old: 1, buildings: 42, units: 124, homes: 2360, propertyRate: 90, garages: 5, rooms: 8, selfLive: 1680, rent: 490, vacant: 190 }, env: { sites: 1, bareSoil: 2400, farmland: 460, forest: 112, wetland: 42, rivers: 3.1, roads: 5.8, floodPts: 2, firePts: 3 }, gov: { points: 22, passRate: 95.5, hotline12345: 29, hotlineOnTime: 96.6, selfClosed: 62, aidStation: { wheelchair: 4, crutch: 5, medkit: 5, toolbox: 7, umbrella: 16 } }, armed: { militia: 19, militiaCap: '郭振国', recruitReg: 54, recruitApply: 16, recruitPass: 8, veterans: 70, eduPlaces: 1, eduCount: 5, eduPeople: 230 } },
  { name: '畅和产业社区', isIndustrial: true, center: [37.44937, 116.36561], lead: '宋明辉', phone: '0534-2681018', grids: 6, health: 'ok', pop: 1860, hukou: 620, party: 232, committees: 6, gridStaff: 6, publicPost: 8, students: 120, elderly: 90, malePct: 52.4, special: { elderAlone: 0, lowIncome: 0, disabled: 4, veteran: 28 }, honors: ['天衢新区楼宇经济示范产业社区', '德州市新经济产业党建标杆阵地'], biz: { large: 36, small: 284, self: 396, school: 2, coBuild: 18, residentUnit: 26, revenue: 48.6, tax: 3.48, growth: 13.2, buildings: 11, occupancy: 91.6, employees: 12860 }, safety: { keyObj: 62, regEnt: 214, nineSmall: 168, hazards: 21, fixed: 21, coverage: 99.2 }, housing: { commercial: 0, resettle: 0, old: 0, buildings: 11, units: 28, homes: 680, propertyRate: 99, garages: 9, rooms: 22, selfLive: 190, rent: 430, vacant: 60 }, env: { sites: 1, bareSoil: 320, farmland: 0, forest: 14, wetland: 6, rivers: 0.8, roads: 9.4, floodPts: 0, firePts: 1 }, gov: { points: 38, passRate: 98.4, hotline12345: 27, hotlineOnTime: 100.0, selfClosed: 74, aidStation: { wheelchair: 3, crutch: 4, medkit: 8, toolbox: 10, umbrella: 30 } }, armed: { militia: 24, militiaCap: '宋志强', recruitReg: 42, recruitApply: 16, recruitPass: 9, veterans: 64, eduPlaces: 2, eduCount: 10, eduPeople: 540 } }
]

export const COMMUNITIES = reactive(RAW_COMMUNITIES.map((c, idx) => {
  const geo = getCommunityGeo(c.name, c.center[0], c.center[1])
  return {
    ...c,
    id: `comm-${idx + 1}`,
    vehicles: Math.round((c.housing?.homes || 2000) * 0.58),
    center: geo.center,
    polygon: geo.polygon,
    branches: [
      { name: `${c.name}第一网格党支部`, members: Math.round(c.party * 0.36), area: `${c.name}北区住宅与商业片区`, secretary: c.lead },
      { name: `${c.name}第二网格党支部`, members: Math.round(c.party * 0.34), area: `${c.name}中区回迁与公共配套区`, secretary: ['王明', '李芳', '赵军', '孙丽'][idx % 4] },
      { name: `${c.name}两新组织联合党支部`, members: c.party - Math.round(c.party * 0.36) - Math.round(c.party * 0.34), area: `${c.name}沿街商铺与楼宇经济带`, secretary: ['周鹏', '吴梅', '郑伟', '陈敏'][idx % 4] }
    ]
  }
}))

// 按社区真实质心微调事件与点位坐标，落在社区边界内同时自然避开中心社区铭牌
function snapEventCoords(events) {
  const offsets = [
    [-0.0017, 0.0022],
    [0.0018, -0.0024],
    [-0.0016, -0.0022],
    [0.0017, 0.0024],
    [-0.0021, 0.0008]
  ]
  return events.map((ev, idx) => {
    const geo = CHANGHE_COMMUNITY_GEO[ev.community]
    if (!geo) return ev
    const [dLat, dLng] = offsets[idx % offsets.length]
    return {
      ...ev,
      lat: +(geo.center[0] + dLat).toFixed(5),
      lng: +(geo.center[1] + dLng).toFixed(5)
    }
  })
}

export const GRID_DUTIES = [
  {
    id: 'duty-1',
    seq: 1,
    name: '基础信息采集维护',
    short: '基础采集',
    domain: 'base',
    domainLabel: '全域总览 / 社会治理',
    color: '#0284c7',
    summary: '采集更新人、地、物、事、情、组织及实有人口、房屋、单位、重点场所、车辆信息，收集上报社情民意。',
    selfModeLabel: '信息更新留痕（自办闭环）',
    escalateModeLabel: '社情民意诉求（上报协调）',
    subTypes: [
      '实有人口与房屋信息更新',
      '实有单位与重点场所采集',
      '重点车辆与组织信息录入',
      '社情民意与治理诉求上报'
    ]
  },
  {
    id: 'duty-2',
    seq: 2,
    name: '矛盾纠纷排查化解',
    short: '矛盾化解',
    domain: 'governance',
    domainLabel: '社会治理',
    color: '#b81c28',
    summary: '排查婚姻家庭、邻里、房产物业、劳动社保、民族宗教纠纷；小矛盾就地调解，复杂疑难及涉稳信访苗头及时上报。',
    selfModeLabel: '小矛盾就地调解（自办闭环）',
    escalateModeLabel: '疑难/涉稳苗头（上报协调）',
    subTypes: [
      '婚姻家庭与邻里关系纠纷',
      '房产物业与公共空间纠纷',
      '劳动社保与劳资纠纷',
      '民族宗教与涉稳信访苗头'
    ]
  },
  {
    id: 'duty-3',
    seq: 3,
    name: '公共安全隐患排查',
    short: '安全隐患',
    domain: 'safety',
    domainLabel: '安全生产',
    color: '#d97706',
    summary: '重点排查并上报消防安全、交通安全、市场安全、人身安全四类公共安全隐患，推动隐患限时销号。',
    selfModeLabel: '轻微隐患现场劝改（自办闭环）',
    escalateModeLabel: '隐患上报按责销号（上报协调）',
    subTypes: [
      '消防安全隐患',
      '交通安全隐患',
      '市场安全隐患',
      '人身安全隐患'
    ]
  },
  {
    id: 'duty-4',
    seq: 4,
    name: '治安防范协管',
    short: '治安协管',
    domain: 'governance',
    domainLabel: '社会治理',
    color: '#7c3aed',
    summary: '巡查流动人口与出租房屋、城中村及校园周边等重点区域，发现违法犯罪与涉黄赌毒邪教传销线索及时上报。',
    selfModeLabel: '常态治安巡查留痕（自办闭环）',
    escalateModeLabel: '违法犯罪线索直报（警网联勤）',
    subTypes: [
      '流动人口与出租房屋巡查',
      '城乡结合部与校园周边巡查',
      '涉黄涉毒涉赌及涉爆涉枪线索',
      '疑似传销非法加工及涉邪教线索'
    ]
  },
  {
    id: 'duty-5',
    seq: 5,
    name: '重点人员协管',
    short: '重点人员',
    domain: 'governance',
    domainLabel: '社会治理',
    color: '#be123c',
    summary: '对治安重点人员、特殊群体、涉众信访重点人员及“三失一偏”人员开展常态走访，掌握活动轨迹，反常行为及时上报（脱敏管理）。',
    selfModeLabel: '常态走访无异常（自办闭环）',
    escalateModeLabel: '发现反常行为（红色预警上报）',
    subTypes: [
      '治安重点人员（流动/租户/吸毒）走访',
      '特殊群体（刑释/社矫/精神障碍/重点青少年）走访',
      '涉军涉师涉医及信访重点群体走访',
      '“三失一偏”人员轨迹掌握与反常预警'
    ]
  },
  {
    id: 'duty-6',
    seq: 6,
    name: '法律法规政策宣传',
    short: '法治宣传',
    domain: 'governance',
    domainLabel: '社会治理',
    color: '#0f766e',
    summary: '开展平安法治、治安防范知识宣传，发动平安村（社区）/平安家庭创建，宣传核心价值观与文明公约。',
    selfModeLabel: '宣传留痕直接闭环（计入工作量）',
    escalateModeLabel: '申请联合专场宣讲（上报协调）',
    subTypes: [
      '平安法治与治安防范知识宣传',
      '平安社区与平安家庭创建发动',
      '核心价值观与文明公约宣传'
    ]
  }
]

export const SAFETY_HAZARD_SUBTYPES = [
  {
    name: '消防安全隐患',
    short: '消防安全',
    color: '#dc2626',
    desc: '消防设施损毁、消防通道堵塞、私拉电线给电动车充电等火灾隐患',
    owner: '街道应急管理办 + 消防物业联动组'
  },
  {
    name: '交通安全隐患',
    short: '交通安全',
    color: '#d97706',
    desc: '影响行人车辆安全、阻碍居民通行、交通设施损坏、井盖松动等问题',
    owner: '辖区交警中队 + 街道市政养护队'
  },
  {
    name: '市场安全隐患',
    short: '市场安全',
    color: '#0284c7',
    desc: '食品药品生产经营、餐饮卫生燃气、假冒伪劣及传销等违法线索',
    owner: '街道市场监管所 + 综合执法队'
  },
  {
    name: '人身安全隐患',
    short: '人身安全',
    color: '#7c3aed',
    desc: '围栏损坏、墙体裂缝、老楼危楼、高空脱落等危害人身安全的隐患',
    owner: '街道城建办 + 属地社区应急组'
  }
]

export const EVENT_CATEGORIES = GRID_DUTIES.map((d) => d.name)
export const EVENT_STAGES = ['待受理', '处置中', '待复核', '已办结']

export function getDutyMeta(category) {
  return GRID_DUTIES.find((d) => d.name === category) || GRID_DUTIES[0]
}

export function isSafetyCategory(category) {
  return category === '公共安全隐患排查' || category === '安全生产'
}

export function isGovernanceCategory(category) {
  return [
    '矛盾纠纷排查化解',
    '治安防范协管',
    '重点人员协管',
    '法律法规政策宣传',
    '矛盾纠纷'
  ].includes(category)
}

export function getSafetyHazardBreakdown(events = [], watchPlaces = []) {
  const safeEvents = (events || []).filter((e) => isSafetyCategory(e.category))
  return SAFETY_HAZARD_SUBTYPES.map((hz) => {
    const matchedEvents = safeEvents.filter((e) => e.subType === hz.name)
    const openEvents = matchedEvents.filter((e) => e.stage !== '已办结').length
    const closedEvents = matchedEvents.filter((e) => e.stage === '已办结').length
    const matchedPlaces = (watchPlaces || []).filter((p) => p.hazardType === hz.name || p.category === hz.short || p.category === hz.name)
    const openPlaces = matchedPlaces.filter((p) => p.risk === '待整改').length
    return {
      ...hz,
      eventTotal: matchedEvents.length,
      openEvents,
      closedEvents,
      placeTotal: matchedPlaces.length,
      openPlaces,
      totalActive: openEvents + openPlaces
    }
  })
}

export const VEHICLE_RISK_TYPES = [
  '危化品/燃气配送车',
  '冷链/大型货运车',
  '校车/通勤客车',
  '长期占道僵尸车',
  '其他重点关注车辆'
]

export const CARE_TAG_OPTIONS = [
  '独居高龄',
  '低保特困',
  '重度残障',
  '退役优抚',
  '重点青少年'
]

export const BASE_DATA_FIELDS = [
  { key: 'pop', label: '实有人口', unit: '人', subType: '实有人口与房屋信息更新', hint: '流动人口迁入/迁出、常住人口变动' },
  { key: 'homes', label: '实有房屋', unit: '户', subType: '实有人口与房屋信息更新', hint: '自住/出租/空置房屋台账增减' },
  { key: 'ent', label: '实有单位/市场主体', unit: '家', subType: '实有单位与重点场所采集', hint: '沿街商户、楼宇企业新开业或注销' },
  { key: 'nineSmall', label: '重点场所（九小场所）', unit: '处', subType: '实有单位与重点场所采集', hint: '餐饮、商超、培训等重点场所建档更新' },
  { key: 'special', label: '特殊人群建档', unit: '人', subType: '实有人口与房屋信息更新', hint: '独居高龄、低保特困等特殊关怀对象核采' },
  { key: 'vehicles', label: '重点车辆登记', unit: '辆', subType: '重点车辆与组织信息录入', hint: '冷链危运、重点营运及小区登记车辆' }
]

export function getBaseDataFieldValue(communityName, fieldKey) {
  const c = COMMUNITIES.find((x) => x.name === communityName)
  if (!c) return 0
  if (fieldKey === 'pop') return c.pop
  if (fieldKey === 'homes') return c.housing.homes
  if (fieldKey === 'ent') return c.biz.large + c.biz.small + c.biz.self
  if (fieldKey === 'nineSmall') return c.safety.nineSmall
  if (fieldKey === 'special') return (c.special.elderAlone || 0) + (c.special.lowIncome || 0) + (c.special.disabled || 0)
  if (fieldKey === 'vehicles') return c.vehicles || 0
  return 0
}

export function applyBaseDataUpdate(communityName, fieldKey, changeType, amount) {
  const c = COMMUNITIES.find((x) => x.name === communityName)
  const meta = BASE_DATA_FIELDS.find((f) => f.key === fieldKey) || BASE_DATA_FIELDS[0]
  if (!c) {
    return { fieldLabel: meta.label, unit: meta.unit, beforeVal: 0, afterVal: 0, deltaText: '0' }
  }
  const beforeVal = getBaseDataFieldValue(communityName, fieldKey)
  const num = Math.max(0, Math.round(Number(amount) || 0))
  let afterVal = beforeVal
  if (changeType === '新增录入') afterVal = beforeVal + Math.max(1, num)
  else if (changeType === '迁出注销') afterVal = Math.max(0, beforeVal - Math.max(1, num))
  else afterVal = num // 变更修正（直接录入新值）

  const diff = afterVal - beforeVal
  if (fieldKey === 'pop') c.pop = afterVal
  else if (fieldKey === 'homes') c.housing.homes = afterVal
  else if (fieldKey === 'ent') c.biz.self = Math.max(0, c.biz.self + diff)
  else if (fieldKey === 'nineSmall') c.safety.nineSmall = afterVal
  else if (fieldKey === 'special') c.special.elderAlone = Math.max(0, (c.special.elderAlone || 0) + diff)
  else if (fieldKey === 'vehicles') c.vehicles = afterVal

  return {
    fieldLabel: meta.label,
    unit: meta.unit,
    beforeVal,
    afterVal,
    deltaText: diff > 0 ? `+${diff}` : String(diff)
  }
}

export function resolveEventRecordType(ev) {
  if (!ev) return 'issue'
  if (ev.recordType) return ev.recordType
  if (ev.category === '基础信息采集维护' && ev.subType !== '社情民意与治理诉求上报' && ev.source !== '12345热线') {
    return 'data_update'
  }
  if (ev.category === '法律法规政策宣传') return 'promo'
  if (ev.category === '治安防范协管' || ev.category === '重点人员协管') return 'patrol_clue'
  return 'issue'
}

export function getDutyStats(events = []) {
  const list = events || []
  const total = Math.max(1, list.length)
  return GRID_DUTIES.map((d) => {
    const matched = list.filter((e) => e.category === d.name)
    const open = matched.filter((e) => e.stage !== '已办结').length
    const closed = matched.filter((e) => e.stage === '已办结').length
    const selfClosed = matched.filter((e) => e.handleMode === '自办闭环').length
    return {
      ...d,
      count: matched.length,
      open,
      closed,
      selfClosed,
      pct: Math.round((matched.length / total) * 100)
    }
  })
}

// 政务人员基础库 · 岗位分类（接入组织人事库，支持按岗位筛选并精准选择抄送人）
export const PERSONNEL_POST_CATEGORIES = [
  { key: 'street_top', label: '街道党政主要领导', short: '主要领导' },
  { key: 'street_leader', label: '街道分管领导', short: '分管领导' },
  { key: 'dept_head', label: '街道办室负责人', short: '办室负责' },
  { key: 'comm_secretary', label: '社区党组织书记', short: '社区书记' },
  { key: 'comm_grid_lead', label: '社区网格长/副职', short: '社区网格长' },
  { key: 'joint_liaison', label: '驻街联动负责人', short: '驻街联动' }
]

const POST_CATEGORY_LABEL_MAP = Object.fromEntries(
  PERSONNEL_POST_CATEGORIES.map((p) => [p.key, p.label])
)

// 权责规则中的「动态岗位抄送」预设项（事件发生时自动从人员库匹配具体在岗人）
export const RULE_DYNAMIC_CC_ROLES = [
  { label: '所属社区书记', desc: '按事发社区自动解析人员库中对应社区党组织书记', postCategory: 'comm_secretary' },
  { label: '所属社区网格长', desc: '按事发社区自动解析对应社区网格长/综治专干', postCategory: 'comm_grid_lead' },
  { label: '街道党政主要领导', desc: '党工委书记 / 街道主要负责同志', postCategory: 'street_top' },
  { label: '街道综治分管领导', desc: '分管社会治理与 12345 热线督办领导', postCategory: 'street_leader' },
  { label: '街道安全生产分管领导', desc: '分管应急管理与安全生产班子成员', postCategory: 'street_leader' },
  { label: '街道经济城建分管领导', desc: '分管城建、生态环保与经济工作班子成员', postCategory: 'street_leader' },
  { label: '街道民生保障分管领导', desc: '分管物业监管与民生服务班子成员', postCategory: 'street_leader' },
  { label: '街道网格办主任', desc: '网格化服务管理中心负责人', postCategory: 'dept_head' },
  { label: '街道应急管理办主任', desc: '应急与安全生产办室负责人', postCategory: 'dept_head' },
  { label: '街道生态环境办主任', desc: '生态环境与河长制办室负责人', postCategory: 'dept_head' },
  { label: '街道物业监管办主任', desc: '物业监管与住建专班负责人', postCategory: 'dept_head' }
]

const STATIC_PERSONNEL_SEEDS = [
  // 街道党政主要领导
  { id: 'per-st-1', name: '张志国', postCategory: 'street_top', postTitle: '街道党政主要领导', duty: '党工委书记 · 全面统筹', dept: '长河街道党政综合办', community: '全街道', phone: '0534-2680001', status: '在岗' },
  { id: 'per-st-2', name: '孙建华', postCategory: 'street_top', postTitle: '街道办事处主任', duty: '党工委副书记、办事处主任', dept: '长河街道党政综合办', community: '全街道', phone: '0534-2680002', status: '在岗' },
  { id: 'per-st-3', name: '刘振东', postCategory: 'street_top', postTitle: '街道人大工委主任', duty: '人大工委主任 · 民生督查', dept: '长河街道人大工委', community: '全街道', phone: '0534-2680003', status: '在岗' },
  // 街道分管领导
  { id: 'per-ld-1', name: '赵卫军', postCategory: 'street_leader', postTitle: '街道党建分管领导', duty: '党工委副书记（党建·武装）', dept: '长河街道党建办 · 武装部', community: '全街道', phone: '0534-2680101', status: '在岗' },
  { id: 'per-ld-2', name: '李建明', postCategory: 'street_leader', postTitle: '街道综治分管领导', duty: '党工委委员、政法委员（12345督办）', dept: '长河街道社会治理综合指挥中心', community: '全街道', phone: '0534-2680102', status: '在岗' },
  { id: 'per-ld-3', name: '王海峰', postCategory: 'street_leader', postTitle: '街道安全生产分管领导', duty: '办事处副主任（应急·消防·安监）', dept: '长河街道应急管理与安全生产办', community: '全街道', phone: '0534-2680103', status: '值班' },
  { id: 'per-ld-4', name: '刘文清', postCategory: 'street_leader', postTitle: '街道经济城建分管领导', duty: '办事处副主任（经济·城建·环保）', dept: '长河街道经济发展办公室', community: '全街道', phone: '0534-2680104', status: '在岗' },
  { id: 'per-ld-5', name: '周丽萍', postCategory: 'street_leader', postTitle: '街道民生保障分管领导', duty: '办事处副主任（物业·民政·养老）', dept: '长河街道民生保障服务中心', community: '全街道', phone: '0534-2680105', status: '在岗' },
  { id: 'per-ld-6', name: '郭永强', postCategory: 'street_leader', postTitle: '街道纪工委书记', duty: '纪工委书记（效能督查·作风监督）', dept: '长河街道纪工委', community: '全街道', phone: '0534-2680106', status: '外勤' },
  // 街道办室负责人
  { id: 'per-dp-1', name: '陈秀华', postCategory: 'dept_head', postTitle: '街道网格办主任', duty: '网格化服务管理与 12345 调度', dept: '长河街道网格化服务管理中心', community: '全街道', phone: '0534-2680201', status: '在岗' },
  { id: 'per-dp-2', name: '马德明', postCategory: 'dept_head', postTitle: '街道应急管理办主任', duty: '九小场所排查与隐患销号', dept: '长河街道应急管理与安全生产办', community: '全街道', phone: '0534-2680202', status: '值班' },
  { id: 'per-dp-3', name: '许志伟', postCategory: 'dept_head', postTitle: '街道综治中心副主任', duty: '矛盾调处与 12345 专班主办', dept: '长河街道社会治理综合指挥中心', community: '全街道', phone: '0534-2680203', status: '在岗' },
  { id: 'per-dp-4', name: '郑晓峰', postCategory: 'dept_head', postTitle: '街道生态环境办主任', duty: '大气扬尘治理与河湖长制日常', dept: '长河街道生态环境办', community: '全街道', phone: '0534-2680204', status: '在岗' },
  { id: 'per-dp-5', name: '宋健', postCategory: 'dept_head', postTitle: '街道物业监管办主任', duty: '红领物业考核与电梯维保督导', dept: '长河街道物业监管办', community: '全街道', phone: '0534-2680205', status: '在岗' },
  { id: 'per-dp-6', name: '高国强', postCategory: 'dept_head', postTitle: '街道综合执法中队长', duty: '占道经营与违建联合执法', dept: '长河街道综合行政执法中队', community: '全街道', phone: '0534-2680206', status: '外勤' },
  { id: 'per-dp-7', name: '林涛', postCategory: 'dept_head', postTitle: '街道经济发展办主任', duty: '重点楼宇服务与企服诉求协调', dept: '长河街道经济发展办公室', community: '全街道', phone: '0534-2680207', status: '在岗' },
  // 社区网格长 / 居委副职（重点社区样例）
  { id: 'per-gl-1', name: '王明', postCategory: 'comm_grid_lead', postTitle: '德馨社区网格长', duty: '社区副主任 · 综治安全片长', dept: '德馨社区党群服务中心', community: '德馨社区', phone: '0534-2681101', status: '在岗' },
  { id: 'per-gl-2', name: '张丽娜', postCategory: 'comm_grid_lead', postTitle: '八里庄社区网格长', duty: '社区综治专干 · 12345联络员', dept: '八里庄社区党群服务中心', community: '八里庄社区', phone: '0534-2681102', status: '在岗' },
  { id: 'per-gl-3', name: '陈志勇', postCategory: 'comm_grid_lead', postTitle: '绿城社区网格长', duty: '社区副书记 · 红色业委会指导员', dept: '绿城社区党群服务中心', community: '绿城社区', phone: '0534-2681103', status: '外勤' },
  { id: 'per-gl-4', name: '许建军', postCategory: 'comm_grid_lead', postTitle: '蔚嘉社区网格长', duty: '社区副主任 · 网格巡查片长', dept: '蔚嘉社区党群服务中心', community: '蔚嘉社区', phone: '0534-2681104', status: '在岗' },
  { id: 'per-gl-5', name: '陈国强', postCategory: 'comm_grid_lead', postTitle: '堤口社区网格长', duty: '社区副主任 · 防汛应急联络员', dept: '堤口社区党群服务中心', community: '堤口社区', phone: '0534-2681105', status: '值班' },
  { id: 'per-gl-6', name: '郭胜利', postCategory: 'comm_grid_lead', postTitle: '星凯社区网格长', duty: '商圈楼宇综治网格长', dept: '星凯社区党群服务中心', community: '星凯社区', phone: '0534-2681106', status: '在岗' },
  { id: 'per-gl-7', name: '徐海军', postCategory: 'comm_grid_lead', postTitle: '尚德社区网格长', duty: '社区副主任 · 物业纠纷调解长', dept: '尚德社区党群服务中心', community: '尚德社区', phone: '0534-2681107', status: '在岗' },
  { id: 'per-gl-8', name: '钱永刚', postCategory: 'comm_grid_lead', postTitle: '锦绣社区网格长', duty: '社区副主任 · 网格治理专干', dept: '锦绣社区党群服务中心', community: '锦绣社区', phone: '0534-2681108', status: '在岗' },
  { id: 'per-gl-9', name: '孙立新', postCategory: 'comm_grid_lead', postTitle: '泰和社区网格长', duty: '社区减灾安全网格长', dept: '泰和社区党群服务中心', community: '泰和社区', phone: '0534-2681109', status: '在岗' },
  { id: 'per-gl-10', name: '宋志强', postCategory: 'comm_grid_lead', postTitle: '畅和产业社区楼宇网格长', duty: '产业园区楼宇企服与安全片长', dept: '畅和产业社区党群服务中心', community: '畅和产业社区', phone: '0534-2681110', status: '在岗' },
  // 驻街联动单位负责人
  { id: 'per-jt-1', name: '董建军', postCategory: 'joint_liaison', postTitle: '长河派出所所长', duty: '警网融合与治安隐患联动', dept: '德州市公安局长河派出所', community: '全街道', phone: '0534-2689110', status: '值班' },
  { id: 'per-jt-2', name: '魏红梅', postCategory: 'joint_liaison', postTitle: '长河市场监管所所长', duty: '电梯特种设备与食安联合核查', dept: '天衢新区长河市场监管所', community: '全街道', phone: '0534-2689315', status: '在岗' },
  { id: 'per-jt-3', name: '陆明', postCategory: 'joint_liaison', postTitle: '消防救援驻街联络员', duty: '高层消防通道与九小场所督导', dept: '天衢新区消防救援大队', community: '全街道', phone: '0534-2689119', status: '值班' },
  { id: 'per-jt-4', name: '范志平', postCategory: 'joint_liaison', postTitle: '市政环卫驻街片长', duty: '排水井盖与道路设施快速养护', dept: '新区公用事业养护中心', community: '全街道', phone: '0534-2689520', status: '外勤' }
]

export function formatPersonCcLabel(person) {
  if (!person) return ''
  return `${person.name}（${person.postTitle}）`
}

export function buildInitialPersonnelDirectory() {
  const commSecretaries = COMMUNITIES.map((c, idx) => ({
    id: `per-cs-${idx + 1}`,
    name: c.lead,
    postCategory: 'comm_secretary',
    postTitle: `${c.name}书记`,
    duty: c.isIndustrial ? '产业社区党总支书记 · 楼宇统筹' : '社区党总支书记 · 属地第一责任人',
    dept: `${c.name}党总支`,
    community: c.name,
    phone: c.phone || `0534-26810${String(idx + 1).padStart(2, '0')}`,
    status: idx % 5 === 1 ? '外勤' : '在岗'
  }))

  const merged = [...STATIC_PERSONNEL_SEEDS, ...commSecretaries]
  return merged.map((p) => ({
    ...p,
    postCategoryLabel: POST_CATEGORY_LABEL_MAP[p.postCategory] || '其他岗位',
    ccLabel: formatPersonCcLabel(p)
  }))
}

export const INITIAL_PERSONNEL_DIRECTORY = buildInitialPersonnelDirectory()

export const STREET_CC_LEADERS = INITIAL_PERSONNEL_DIRECTORY
  .filter((p) => ['per-st-1', 'per-ld-2', 'per-ld-3', 'per-ld-4', 'per-dp-1'].includes(p.id))
  .map((p) => p.ccLabel)

let storeReady = false

export function getPersonnelDirectory() {
  if (storeReady && Array.isArray(store?.personnelDirectory) && store.personnelDirectory.length) {
    return store.personnelDirectory
  }
  return INITIAL_PERSONNEL_DIRECTORY
}

export function findPersonnelByCcLabel(label) {
  const text = String(label || '').trim()
  if (!text) return null
  const dir = getPersonnelDirectory()
  return (
    dir.find((p) => p.ccLabel === text) ||
    dir.find((p) => `${p.name}（${p.postTitle}）` === text) ||
    dir.find((p) => text.startsWith(`${p.name}（`)) ||
    null
  )
}

export function queryPersonnelForCc({
  postCategory = 'all',
  community = '',
  keyword = '',
  onlyCurrentCommunity = false
} = {}) {
  const dir = getPersonnelDirectory()
  const kw = String(keyword || '').trim().toLowerCase()
  const comm = community && community !== '全街道' ? community : ''

  const filtered = dir.filter((p) => {
    if (onlyCurrentCommunity && comm && p.community !== comm) return false
    if (postCategory && postCategory !== 'all') {
      if (postCategory === 'current_community') {
        if (!comm || p.community !== comm) return false
      } else if (p.postCategory !== postCategory) {
        return false
      }
    }
    if (kw) {
      const hay = `${p.name}|${p.postTitle}|${p.duty}|${p.dept}|${p.community}|${p.postCategoryLabel}|${p.phone}`.toLowerCase()
      if (!hay.includes(kw)) return false
    }
    return true
  })

  const catRank = {
    street_top: 1,
    street_leader: 2,
    dept_head: 3,
    comm_secretary: 4,
    comm_grid_lead: 5,
    joint_liaison: 6
  }

  return [...filtered].sort((a, b) => {
    // 属地社区负责人优先置顶，便于网格员/受理员快速勾选
    const aLocal = comm && a.community === comm ? 0 : 1
    const bLocal = comm && b.community === comm ? 0 : 1
    if (aLocal !== bLocal) return aLocal - bLocal
    const ra = catRank[a.postCategory] || 9
    const rb = catRank[b.postCategory] || 9
    if (ra !== rb) return ra - rb
    return a.id.localeCompare(b.id)
  })
}

export function getCcOptionsForCommunity(communityName) {
  const list = queryPersonnelForCc({ community: communityName })
  return list.map((p) => p.ccLabel)
}

export function getDefaultCcForEvent(communityName, category, source = '网格自报') {
  const dir = getPersonnelDirectory()
  const commSec = dir.find((p) => p.postCategory === 'comm_secretary' && p.community === communityName)
  const byTitle = (t) => dir.find((p) => p.postTitle === t)?.ccLabel || ''
  const result = []
  if (commSec) result.push(commSec.ccLabel)
  if (source === '12345热线') {
    result.push(byTitle('街道综治分管领导'), byTitle('街道网格办主任'))
  } else if (category === '公共安全隐患排查' || category === '安全生产') {
    result.push(byTitle('街道安全生产分管领导'))
  } else if (['矛盾纠纷排查化解', '治安防范协管', '重点人员协管', '矛盾纠纷'].includes(category)) {
    result.push(byTitle('街道综治分管领导'))
  } else if (category === '基础信息采集维护' || category === '法律法规政策宣传') {
    result.push(byTitle('街道网格办主任'))
  } else {
    result.push(byTitle('街道网格办主任'))
  }
  return Array.from(new Set(result.filter(Boolean)))
}

export function resolveRuleCcLabels(defaultCcList, communityName) {
  const dir = getPersonnelDirectory()
  const resolved = []
  ;(defaultCcList || []).forEach((label) => {
    if (!label) return
    if (label === '所属社区书记') {
      const sec = dir.find((p) => p.postCategory === 'comm_secretary' && p.community === communityName)
      if (sec) resolved.push(sec.ccLabel)
      return
    }
    if (label === '所属社区网格长') {
      const gl = dir.find((p) => p.postCategory === 'comm_grid_lead' && p.community === communityName)
      if (gl) resolved.push(gl.ccLabel)
      return
    }
    // 支持按整个岗位分类批量匹配（如「岗位:街道分管领导」）
    if (label.startsWith('岗位:')) {
      const catLabel = label.slice(3)
      dir
        .filter((p) => p.postCategoryLabel === catLabel && (p.community === '全街道' || p.community === communityName))
        .forEach((p) => resolved.push(p.ccLabel))
      return
    }
    // 已是具体人名标签
    const exactPerson = dir.find((p) => p.ccLabel === label)
    if (exactPerson) {
      resolved.push(exactPerson.ccLabel)
      return
    }
    // 按具体职务/岗位名称匹配人员库
    const byPost = dir.find((p) => p.postTitle === label || p.ccLabel.includes(label))
    resolved.push(byPost ? byPost.ccLabel : label)
  })
  return Array.from(new Set(resolved.filter(Boolean)))
}

export const FALLBACK_SUBTYPE_LABEL = '其他未归类（走大类兜底）'

export function matchEventRule(rules, { category = '', subType = '', source = '网格自报' } = {}) {
  const list = Array.isArray(rules) ? rules : []
  if (!list.length) {
    return { rule: null, matchType: 'fallback', matchLabel: '命中大类兜底规则' }
  }
  const effectiveCategory = source === '12345热线' ? '12345热线' : category
  const cleanSub = String(subType || '').trim()
  const wantsFallback = !cleanSub || cleanSub === FALLBACK_SUBTYPE_LABEL

  if (!wantsFallback) {
    const exactInCat = list.find((r) => !r.isFallback && r.category === effectiveCategory && r.subType === cleanSub)
    if (exactInCat) {
      return { rule: exactInCat, matchType: 'exact', matchLabel: '精确命中子类规则' }
    }
    if (source !== '12345热线') {
      const exactAny = list.find((r) => !r.isFallback && r.subType === cleanSub)
      if (exactAny) {
        return { rule: exactAny, matchType: 'exact', matchLabel: '精确命中子类规则' }
      }
    }
  }

  const catFallback =
    list.find((r) => r.isFallback && r.category === effectiveCategory) ||
    list.find((r) => r.category === effectiveCategory) ||
    list.find((r) => r.isFallback) ||
    list[0]

  return {
    rule: catFallback,
    matchType: 'fallback',
    matchLabel: effectiveCategory === '12345热线' ? '命中 12345 大类兜底规则' : '命中大类兜底规则'
  }
}

export function createInitialState() {
  const defaultRules = [
    // 1. 基础信息采集维护
    { id: 'rule-base-1', category: '基础信息采集维护', subType: '实有人口与房屋信息更新', isFallback: false, urgency: '一般', acceptRole: '社区网格站', dispatchOwner: '网格员现场录入更新（自动同步台账）', deadlineHours: 24, reviewRole: '社区网格长', yellowPct: 75, defaultCc: ['所属社区书记'] },
    { id: 'rule-base-2', category: '基础信息采集维护', subType: '社情民意与治理诉求上报', isFallback: false, urgency: '一般', acceptRole: '街道网格办', dispatchOwner: '街道网格办 + 对应业务科室协同办理', deadlineHours: 36, reviewRole: '街道网格办主任', yellowPct: 75, defaultCc: ['所属社区书记', '街道网格办主任'] },
    { id: 'rule-fb-base', category: '基础信息采集维护', subType: '基础信息采集维护·通用兜底分拨', isFallback: true, urgency: '一般', acceptRole: '社区网格站', dispatchOwner: '社区基础台账专干（大类兜底）', deadlineHours: 24, reviewRole: '社区网格长', yellowPct: 75, defaultCc: ['所属社区书记', '街道网格办主任'] },

    // 2. 矛盾纠纷排查化解
    { id: 'rule-disp-1', category: '矛盾纠纷排查化解', subType: '婚姻家庭与邻里关系纠纷', isFallback: false, urgency: '一般', acceptRole: '社区网格长', dispatchOwner: '社区人民调解委员会 + 网格员现场调处', deadlineHours: 48, reviewRole: '社区党总支', yellowPct: 75, defaultCc: ['所属社区书记', '街道综治分管领导'] },
    { id: 'rule-disp-2', category: '矛盾纠纷排查化解', subType: '房产物业与公共空间纠纷', isFallback: false, urgency: '一般', acceptRole: '社区物业专干', dispatchOwner: '街道物业监管办 + 社区调解组', deadlineHours: 36, reviewRole: '街道综治中心', yellowPct: 75, defaultCc: ['所属社区书记', '街道网格办主任'] },
    { id: 'rule-disp-3', category: '矛盾纠纷排查化解', subType: '劳动社保与劳资纠纷', isFallback: false, urgency: '紧急', acceptRole: '街道综治中心', dispatchOwner: '街道人社保障所 + 司法调解专班', deadlineHours: 24, reviewRole: '街道综治分管领导', yellowPct: 70, defaultCc: ['所属社区书记', '街道综治分管领导'] },
    { id: 'rule-disp-4', category: '矛盾纠纷排查化解', subType: '民族宗教与涉稳信访苗头', isFallback: false, urgency: '紧急', acceptRole: '街道综治中心', dispatchOwner: '街道信访维稳专班 + 辖区派出所', deadlineHours: 6, reviewRole: '街道综治分管领导', yellowPct: 60, defaultCc: ['所属社区书记', '街道综治分管领导', '街道主要领导'] },
    { id: 'rule-fb-disp', category: '矛盾纠纷排查化解', subType: '矛盾纠纷排查化解·通用兜底分拨', isFallback: true, urgency: '一般', acceptRole: '社区网格长', dispatchOwner: '街道综治中心 + 社区调解组（大类兜底）', deadlineHours: 36, reviewRole: '街道综治分管领导', yellowPct: 75, defaultCc: ['所属社区书记', '街道综治分管领导'] },

    // 3. 公共安全隐患排查（严格对应四大类隐患）
    { id: 'rule-safe-fire', category: '公共安全隐患排查', subType: '消防安全隐患', isFallback: false, urgency: '紧急', acceptRole: '社区安全专干', dispatchOwner: '街道应急管理办 + 物业消防联动组', deadlineHours: 12, reviewRole: '街道安全生产分管领导', yellowPct: 70, defaultCc: ['所属社区书记', '街道安全生产分管领导'] },
    { id: 'rule-safe-traffic', category: '公共安全隐患排查', subType: '交通安全隐患', isFallback: false, urgency: '紧急', acceptRole: '街道网格办', dispatchOwner: '辖区交警中队 + 街道市政养护队', deadlineHours: 24, reviewRole: '街道安全生产分管领导', yellowPct: 70, defaultCc: ['所属社区书记', '街道安全生产分管领导'] },
    { id: 'rule-safe-market', category: '公共安全隐患排查', subType: '市场安全隐患', isFallback: false, urgency: '紧急', acceptRole: '社区安全专干', dispatchOwner: '街道市场监管所 + 综合执法队', deadlineHours: 24, reviewRole: '街道安全生产分管领导', yellowPct: 70, defaultCc: ['所属社区书记', '街道安全生产分管领导'] },
    { id: 'rule-safe-personal', category: '公共安全隐患排查', subType: '人身安全隐患', isFallback: false, urgency: '紧急', acceptRole: '社区安全专干', dispatchOwner: '街道城建办 + 属地社区应急组', deadlineHours: 12, reviewRole: '街道安全生产分管领导', yellowPct: 70, defaultCc: ['所属社区书记', '街道安全生产分管领导'] },
    { id: 'rule-fb-safe', category: '公共安全隐患排查', subType: '公共安全隐患排查·通用兜底分拨', isFallback: true, urgency: '紧急', acceptRole: '社区安全专干', dispatchOwner: '街道应急管理办（大类兜底）', deadlineHours: 24, reviewRole: '街道安全生产分管领导', yellowPct: 70, defaultCc: ['所属社区书记', '街道安全生产分管领导'] },

    // 4. 治安防范协管
    { id: 'rule-sec-1', category: '治安防范协管', subType: '流动人口与出租房屋巡查', isFallback: false, urgency: '一般', acceptRole: '社区警务室', dispatchOwner: '社区民警 + 社区网格站联勤核查', deadlineHours: 24, reviewRole: '街道综治中心', yellowPct: 75, defaultCc: ['所属社区书记', '街道综治分管领导'] },
    { id: 'rule-sec-2', category: '治安防范协管', subType: '城乡结合部与校园周边巡查', isFallback: false, urgency: '紧急', acceptRole: '街道综治中心', dispatchOwner: '辖区派出所 + 警网联勤巡防队', deadlineHours: 12, reviewRole: '街道综治分管领导', yellowPct: 70, defaultCc: ['所属社区书记', '街道综治分管领导'] },
    { id: 'rule-sec-3', category: '治安防范协管', subType: '涉黄涉毒涉赌及涉爆涉枪线索', isFallback: false, urgency: '紧急', acceptRole: '街道综治中心', dispatchOwner: '辖区派出所（警网直报绿色通道）', deadlineHours: 4, reviewRole: '街道综治分管领导', yellowPct: 50, defaultCc: ['所属社区书记', '街道综治分管领导'] },
    { id: 'rule-sec-4', category: '治安防范协管', subType: '疑似传销非法加工及涉邪教线索', isFallback: false, urgency: '紧急', acceptRole: '街道综治中心', dispatchOwner: '辖区派出所 + 市场监管联合核查组', deadlineHours: 6, reviewRole: '街道综治分管领导', yellowPct: 60, defaultCc: ['所属社区书记', '街道综治分管领导'] },
    { id: 'rule-fb-sec', category: '治安防范协管', subType: '治安防范协管·通用兜底分拨', isFallback: true, urgency: '紧急', acceptRole: '街道综治中心', dispatchOwner: '辖区派出所 + 警网联勤专班（大类兜底）', deadlineHours: 12, reviewRole: '街道综治分管领导', yellowPct: 70, defaultCc: ['所属社区书记', '街道综治分管领导'] },

    // 5. 重点人员协管（全流程脱敏展示）
    { id: 'rule-key-1', category: '重点人员协管', subType: '特殊群体（刑释/社矫/精神障碍/重点青少年）走访', isFallback: false, urgency: '紧急', acceptRole: '街道综治中心', dispatchOwner: '街道司法所 + 派出所 + 社区帮扶组', deadlineHours: 12, reviewRole: '街道综治分管领导', yellowPct: 70, defaultCc: ['所属社区书记', '街道综治分管领导'] },
    { id: 'rule-key-2', category: '重点人员协管', subType: '“三失一偏”人员轨迹掌握与反常预警', isFallback: false, urgency: '紧急', acceptRole: '街道综治中心', dispatchOwner: '街道综治维稳专班 + 辖区派出所', deadlineHours: 4, reviewRole: '街道综治分管领导', yellowPct: 50, defaultCc: ['所属社区书记', '街道综治分管领导', '街道网格办主任'] },
    { id: 'rule-fb-key', category: '重点人员协管', subType: '重点人员协管·通用兜底分拨', isFallback: true, urgency: '紧急', acceptRole: '街道综治中心', dispatchOwner: '街道综治中心 + 社区民警（脱敏协管兜底）', deadlineHours: 12, reviewRole: '街道综治分管领导', yellowPct: 70, defaultCc: ['所属社区书记', '街道综治分管领导'] },

    // 6. 法律法规政策宣传
    { id: 'rule-law-1', category: '法律法规政策宣传', subType: '平安法治与治安防范知识宣传', isFallback: false, urgency: '一般', acceptRole: '社区网格站', dispatchOwner: '网格员现场留痕闭环（自动计入工作量）', deadlineHours: 48, reviewRole: '社区网格长', yellowPct: 80, defaultCc: ['所属社区书记'] },
    { id: 'rule-fb-law', category: '法律法规政策宣传', subType: '法律法规政策宣传·通用兜底分拨', isFallback: true, urgency: '一般', acceptRole: '社区网格站', dispatchOwner: '街道普法办 + 社区网格站（大类兜底）', deadlineHours: 48, reviewRole: '街道网格办主任', yellowPct: 80, defaultCc: ['所属社区书记', '街道网格办主任'] },

    // 12345 外部热线刚性兜底
    { id: 'rule-12345', category: '12345热线', subType: '12345市民热线外部转办工单（24h刚性兜底）', isFallback: true, urgency: '紧急', acceptRole: '街道网格办', dispatchOwner: '街道网格办 + 属地社区联动处置组（24h兜底）', deadlineHours: 24, reviewRole: '街道综治分管领导', yellowPct: 70, defaultCc: ['所属社区书记', '街道综治分管领导', '街道网格办主任'] }
  ]

  const seedEvents = [
    {
      id: 'ev-1',
      title: '金辰云河赋 3 号楼 2 单元消防通道堆物与电动车飞线充电隐患',
      category: '公共安全隐患排查',
      subType: '消防安全隐患',
      community: '德馨社区',
      grid: '第一网格',
      address: '德馨社区 · 金辰云河赋 3 号楼 2 单元 4 楼连廊',
      lat: 37.4638,
      lng: 116.3526,
      reporter: '李敏',
      owner: '待分派',
      stage: '待受理',
      source: '网格自报',
      handleMode: '上报协调',
      escalateTo: '街道应急管理办 + 物业消防联动组',
      ccLeaders: ['周建国（德馨社区书记）', '王海峰（街道安全生产分管领导）'],
      urgency: '紧急',
      deadlineHours: 12,
      elapsedHours: 3.5,
      createdAt: '2026-11-19 09:24',
      description: '巡查发现 4 楼消防连廊堆放废旧纸箱且存在私拉电线给电动车充电现象，业主不在家无法当场清理，申请应急管理办与物业联合整改销号。',
      beforePhoto: buildScenePhoto({ scene: 'before', title: '金辰云河赋3号楼消防通道与飞线隐患', location: '德馨社区 · 金辰云河赋3号楼2单元', time: '2026-11-19 09:24', person: '网格员 李敏' }),
      afterPhoto: '',
      returned: false,
      returnReason: '',
      reminded: false,
      history: [
        { node: '掌上网格上报协调', operator: '李敏（德馨社区第一网格）', detail: '归类「公共安全隐患排查 / 消防安全隐患」，已上传定位水印照并抄送社区书记、安全分管领导', time: '2026-11-19 09:24' }
      ]
    },
    {
      id: 'ev-2',
      title: '堤口东路沿街餐饮后厨食品留样不规范及燃气软管老化',
      category: '公共安全隐患排查',
      subType: '市场安全隐患',
      community: '堤口社区',
      grid: '第二网格',
      address: '堤口社区 · 堤口东路临街商铺 16 号老味面馆',
      lat: 37.4494,
      lng: 116.3428,
      reporter: '王琪',
      owner: '街道市场监管所 + 综合执法队',
      stage: '待复核',
      source: '网格自报',
      handleMode: '上报协调',
      urgency: '紧急',
      deadlineHours: 24,
      elapsedHours: 16.2,
      createdAt: '2026-11-18 15:10',
      description: '排查沿街餐饮服务单位发现后厨食材索证不全、燃气软管老化开裂，已联动市场监管所责令限期整改并更换金属波纹管。',
      beforePhoto: buildScenePhoto({ scene: 'before', title: '餐饮后厨市场与燃气隐患排查', location: '堤口社区 · 堤口东路16号', time: '2026-11-18 15:10', person: '网格员 王琪' }),
      afterPhoto: buildScenePhoto({ scene: 'after', title: '已整改台账并更换波纹管', location: '堤口社区 · 堤口东路16号', time: '2026-11-19 08:45', person: '市场监管所 周雪' }),
      returned: false,
      returnReason: '',
      reminded: false,
      history: [
        { node: '掌上网格直报', operator: '王琪', detail: '上传餐饮经营隐患照并标注「市场安全隐患」', time: '2026-11-18 15:10' },
        { node: '按责受理派单', operator: '张志国（街道管理员）', detail: '自动匹配派发至街道市场监管所 + 综合执法队，时限 24 小时', time: '2026-11-18 15:32' },
        { node: '整改回传待复核', operator: '周雪（街道市场监管所）', detail: '已补齐进货台账并完成软管更换，回传验收照申请销号', time: '2026-11-19 08:45' }
      ]
    },
    {
      id: 'ev-3',
      title: '八里庄农贸市场北口减速带破损及交通标线模糊影响通行',
      category: '公共安全隐患排查',
      subType: '交通安全隐患',
      community: '八里庄社区',
      grid: '第三网格',
      address: '八里庄社区 · 天衢东路农贸市场北口人行横道',
      lat: 37.4614,
      lng: 116.3665,
      reporter: '陈晓',
      owner: '辖区交警中队 + 街道市政养护队',
      stage: '处置中',
      source: '网格自报',
      handleMode: '上报协调',
      urgency: '紧急',
      deadlineHours: 24,
      elapsedHours: 25.5,
      createdAt: '2026-11-18 09:05',
      description: '早晚高峰行人及非机动车密集通行路段减速带翘起破损、路口警示灯故障，存在行人绊倒及刮擦交通隐患。',
      beforePhoto: buildScenePhoto({ scene: 'before', title: '路口减速带破损及交通设施故障', location: '八里庄社区 · 农贸市场北口', time: '2026-11-18 09:05', person: '网格员 陈晓' }),
      afterPhoto: '',
      returned: false,
      returnReason: '',
      reminded: true,
      history: [
        { node: '掌上网格直报', operator: '陈晓', detail: '归类「交通安全隐患」并定位标注', time: '2026-11-18 09:05' },
        { node: '按责受理派单', operator: '张志国', detail: '派发至辖区交警中队 + 街道市政养护队联合抢修', time: '2026-11-18 09:30' },
        { node: '红牌超时督办', operator: '系统自动预警', detail: '已超出 24 小时办结时限，自动亮红牌推送街道分管领导', time: '2026-11-19 09:30' }
      ]
    },
    {
      id: 'ev-4',
      title: '赵辛社区老旧小区东侧院墙裂缝及护栏松动人身安全隐患',
      category: '公共安全隐患排查',
      subType: '人身安全隐患',
      community: '赵辛社区',
      grid: '第一网格',
      address: '赵辛社区 · 东侧老旧院落围墙与公共通道处',
      lat: 37.4375,
      lng: 116.3514,
      reporter: '高翔',
      owner: '街道城建办 + 属地社区应急组',
      stage: '处置中',
      source: '网格自报',
      handleMode: '上报协调',
      urgency: '紧急',
      deadlineHours: 12,
      elapsedHours: 6.4,
      createdAt: '2026-11-19 07:30',
      description: '巡查发现老楼东侧院墙出现明显纵向裂缝，临近居民通道的防护围栏底座锈蚀松动，已先期拉设警戒带并上报城建办加固维修。',
      beforePhoto: buildScenePhoto({ scene: 'before', title: '老旧院墙裂缝与围栏松动隐患', location: '赵辛社区 · 东侧老旧院落', time: '2026-11-19 07:30', person: '网格员 高翔' }),
      afterPhoto: '',
      returned: false,
      returnReason: '',
      reminded: false,
      history: [
        { node: '掌上网格直报', operator: '高翔', detail: '归类「人身安全隐患」，已现场设置警戒线防靠近', time: '2026-11-19 07:30' },
        { node: '按责受理派单', operator: '张志国', detail: '派发街道城建办 12 小时内现场排险加固', time: '2026-11-19 07:55' }
      ]
    },
    {
      id: 'ev-5',
      title: '德馨社区重点人员（“三失一偏”脱敏对象）情绪反常预警上报',
      category: '重点人员协管',
      subType: '“三失一偏”人员轨迹掌握与反常预警',
      recordType: 'patrol_clue',
      extraData: {
        targetLabel: '“三失一偏”群体 · 编号 DX-K07（已脱敏）',
        riskStatus: '发现反常行为·红色预警',
        policeLinked: true
      },
      community: '德馨社区',
      grid: '第一网格',
      address: '德馨社区 · 第一网格片区（脱敏展示）',
      lat: 37.4622,
      lng: 116.3544,
      reporter: '李敏',
      owner: '街道综治维稳专班 + 辖区派出所',
      stage: '处置中',
      source: '网格自报',
      handleMode: '上报协调',
      escalateTo: '街道综治分管领导 + 辖区派出所',
      ccLeaders: ['周建国（德馨社区书记）', '李建明（街道综治分管领导）', '陈秀华（街道网格办主任）'],
      urgency: '紧急',
      deadlineHours: 4,
      elapsedHours: 1.8,
      createdAt: '2026-11-19 09:50',
      description: '【隐私脱敏】例行走访掌握第一网格重点协管对象（编号 DX-K07，属“三失一偏”群体）近期因债务纠纷出现情绪失衡及扬言滋事苗头，已按保密口径直报综治中心与社区民警同步介入疏导。',
      beforePhoto: buildScenePhoto({ scene: 'before', title: '重点人员协管走访留痕（已脱敏）', location: '德馨社区 · 第一网格（脱敏）', time: '2026-11-19 09:50', person: '网格员 李敏' }),
      afterPhoto: '',
      returned: false,
      returnReason: '',
      reminded: false,
      history: [
        { node: '掌上网格红色预警上报', operator: '李敏（德馨社区第一网格）', detail: '发现重点人员反常苗头，触发 4 小时应急联动通道并脱敏入库', time: '2026-11-19 09:50' },
        { node: '警网联合介入', operator: '李建明（街道综治分管领导）', detail: '已调度社区民警、心理辅导员与网格长上门安抚稳控', time: '2026-11-19 10:08' }
      ]
    },
    {
      id: 'ev-6',
      title: '堤口片区城中村出租屋群租异常及疑似非法加工线索协报',
      category: '治安防范协管',
      subType: '疑似传销非法加工及涉邪教线索',
      recordType: 'patrol_clue',
      extraData: {
        targetLabel: '城乡结合部出租院落（脱敏）',
        riskStatus: '违法犯罪线索·警网直报',
        policeLinked: true
      },
      community: '堤口社区',
      grid: '第一网格',
      address: '堤口社区 · 西北侧城乡结合部出租院落（脱敏）',
      lat: 37.4479,
      lng: 116.3404,
      reporter: '王琪',
      owner: '待分派',
      stage: '待受理',
      source: '网格自报',
      handleMode: '上报协调',
      escalateTo: '辖区派出所 + 市场监管联合核查组',
      ccLeaders: ['孙雅琴（堤口社区书记）', '李建明（街道综治分管领导）'],
      urgency: '紧急',
      deadlineHours: 6,
      elapsedHours: 2.1,
      createdAt: '2026-11-19 10:12',
      description: '巡查流动人口和出租房屋时，发现某民宅近期夜间频繁进出无牌货车、租户信息与房东申报用途不符，疑似无证小作坊非法加工，已按治安协管职责第一时间上报派出所与执法队核查。',
      beforePhoto: buildScenePhoto({ scene: 'before', title: '城中村出租院落治安巡查线索', location: '堤口社区 · 城乡结合部', time: '2026-11-19 10:12', person: '网格员 王琪' }),
      afterPhoto: '',
      returned: false,
      returnReason: '',
      reminded: false,
      history: [
        { node: '掌上网格治安线索直报', operator: '王琪', detail: '归类「治安防范协管」，不擅自入室执法，已将定位线索同步警网联勤中心', time: '2026-11-19 10:12' }
      ]
    },
    {
      id: 'ev-7',
      title: '德馨社区崇德公馆楼上漏水引发邻里纠纷（退回补充）',
      category: '矛盾纠纷排查化解',
      subType: '婚姻家庭与邻里关系纠纷',
      community: '德馨社区',
      grid: '第一网格',
      address: '德馨社区 · 崇德公馆 5 号楼 1 单元',
      lat: 37.4596,
      lng: 116.3446,
      reporter: '李敏',
      owner: '待分派',
      stage: '待受理',
      source: '网格自报',
      handleMode: '上报协调',
      urgency: '一般',
      deadlineHours: 48,
      elapsedHours: 5.0,
      createdAt: '2026-11-19 07:40',
      description: '楼下居民反映卫生间吊顶渗水与楼上业主就维修赔偿未达成一致，情绪较激动，申请社区人民调解委员会介入调解。',
      beforePhoto: buildScenePhoto({ scene: 'before', title: '邻里渗水矛盾现场核实', location: '德馨社区 · 崇德公馆5号楼', time: '2026-11-19 07:40', person: '网格员 李敏' }),
      afterPhoto: '',
      returned: true,
      returnReason: '请补充核实双方已沟通次数及物业出具的渗水点位初查单，便于调解员现场定责。',
      reminded: false,
      history: [
        { node: '掌上网格上报', operator: '李敏', detail: '登记邻里渗水纠纷申请社区调解', time: '2026-11-19 07:40' },
        { node: '退回补充材料', operator: '周建国（德馨社区书记）', detail: '退回意见：请补充核实双方已沟通次数及物业渗水点位初查单', time: '2026-11-19 08:15' }
      ]
    },
    {
      id: 'ev-8',
      title: '泰和社区东门商铺与居民停车摩擦现场就地调解闭环',
      category: '矛盾纠纷排查化解',
      subType: '房产物业与公共空间纠纷',
      community: '泰和社区',
      grid: '第二网格',
      address: '泰和社区 · 泰和·名仕馨港东门商业街',
      lat: 37.4358,
      lng: 116.3586,
      reporter: '张伟',
      owner: '网格员现场自办闭环',
      stage: '已办结',
      source: '网格自报',
      handleMode: '自办闭环',
      ccLeaders: ['李文博（泰和社区书记）', '李建明（街道综治分管领导）'],
      urgency: '一般',
      deadlineHours: 36,
      elapsedHours: 1.2,
      createdAt: '2026-11-19 08:30',
      description: '临街商铺卸货临时占用小区出入口与业主产生口角，网格员当场介入劝导并划定错峰卸货时段，小矛盾就地化解闭环。',
      beforePhoto: buildScenePhoto({ scene: 'before', title: '商铺卸货停车摩擦现场', location: '泰和社区 · 名仕馨港东门', time: '2026-11-19 08:30', person: '网格员 张伟' }),
      afterPhoto: buildScenePhoto({ scene: 'after', title: '双方握手言和恢复通行', location: '泰和社区 · 名仕馨港东门', time: '2026-11-19 09:40', person: '网格员 张伟' }),
      returned: false,
      returnReason: '',
      reminded: false,
      history: [
        { node: '小矛盾就地调解闭环', operator: '张伟（泰和社区第二网格）', detail: '现场调解达成错峰装卸共识并拍照留痕闭环，抄送社区书记知晓', time: '2026-11-19 09:40' }
      ]
    },
    {
      id: 'ev-9',
      title: '【12345热线】八里庄农贸市场北门占道卸货及私拉电线充电',
      category: '公共安全隐患排查',
      subType: '消防安全隐患',
      community: '八里庄社区',
      grid: '第一网格',
      address: '八里庄社区 · 八里庄农贸市场北门商户区',
      lat: 37.4561,
      lng: 116.3527,
      reporter: '王琪',
      owner: '街道应急管理办 + 市场监管所',
      stage: '处置中',
      source: '12345热线',
      hotlineNo: '12345-20261202-0184',
      handleMode: '上报协调',
      ccLeaders: ['林晓梅（八里庄社区书记）', '王海峰（街道安全生产分管领导）', '陈秀华（街道网格办主任）'],
      urgency: '紧急',
      deadlineHours: 24,
      elapsedHours: 9.5,
      createdAt: '2026-11-19 08:10',
      description: '12345 热线转办：早市期间冷链货车临时占压消防通道且商户私拉接线板，需 24 小时内整改并回传现场照片。',
      beforePhoto: buildScenePhoto({ scene: 'before', title: '农贸市场占道与私拉电线', location: '八里庄社区 · 八里庄农贸市场', time: '2026-11-19 08:10', person: '网格员 王琪' }),
      afterPhoto: '',
      returned: false,
      returnReason: '',
      reminded: false,
      history: [
        { node: '12345热线派单', operator: '12345政务热线接口', detail: '工单号 12345-20261202-0184，限定 24 小时办结，自动抄送社区书记与街道网格办', time: '2026-11-19 08:10' },
        { node: '现场处置回传进展', operator: '王琪（八里庄第一网格）', detail: '已联合市场管理方劝离违停货车，正在督促商户更换合规防雨插座', time: '2026-11-19 10:40' }
      ]
    },
    {
      id: 'ev-10',
      title: '【12345热线】堤口小区北侧沿街餐馆油烟扰民与食品卫生诉求',
      category: '公共安全隐患排查',
      subType: '市场安全隐患',
      community: '堤口社区',
      grid: '第一网格',
      address: '堤口社区 · 堤口北路临街底商 9 号',
      lat: 37.4481,
      lng: 116.3342,
      reporter: '王琪',
      owner: '待分派',
      stage: '待受理',
      source: '12345热线',
      hotlineNo: '12345-20261202-0211',
      handleMode: '上报协调',
      escalateTo: '街道市场监管所 + 综合执法队',
      ccLeaders: ['孙雅琴（堤口社区书记）', '李建明（街道综治分管领导）', '陈秀华（街道网格办主任）'],
      urgency: '紧急',
      deadlineHours: 24,
      elapsedHours: 20.6,
      createdAt: '2026-11-18 14:20',
      description: '12345 市民热线急件：居民反映底商餐饮排烟接口漏油且后厨卫生不达标，距 24 小时刚性办结时限不足 4 小时，需加急联动处置。',
      beforePhoto: buildScenePhoto({ scene: 'before', title: '沿街餐饮油烟与卫生核查', location: '堤口社区 · 堤口北路9号底商', time: '2026-11-18 14:20', person: '网格员 王琪' }),
      afterPhoto: '',
      returned: false,
      returnReason: '',
      reminded: true,
      history: [
        { node: '12345热线接入', operator: '12345政务热线接口', detail: '工单号 12345-20261202-0211，限定 24 小时办结，自动抄送社区书记与综治分管领导', time: '2026-11-18 14:20' },
        { node: '临近24h黄牌预警', operator: '系统自动督办', detail: '已耗时 20.6 小时，距 24 小时办结时限不足 4 小时，系统亮黄牌督办', time: '2026-11-19 10:55' }
      ]
    },
    {
      id: 'ev-10b',
      title: '畅和产业社区鑫源国际大厦 12 层入驻企业信息采集更新',
      category: '基础信息采集维护',
      subType: '实有单位与重点场所采集',
      recordType: 'data_update',
      extraData: {
        subKind: 'building',
        buildingName: '鑫源国际大厦',
        unitLabel: '12层 · 商务办公层',
        changeType: '企业信息更新',
        changes: [
          { field: '入驻企业', before: '天衢智创科技工作室', after: '德州智联数字科技有限公司' },
          { field: '在岗员工', before: '24 人', after: '38 人' },
          { field: '经营状态', before: '装修筹备', after: '正常在营' }
        ],
        note: '现场走访核验营业执照与安全责任人信息，已同步写回三维地图楼宇一楼一档。'
      },
      community: '畅和产业社区',
      grid: '商务楼宇一网格',
      address: '畅和产业社区 · 鑫源国际大厦 12 层',
      lat: 37.44917,
      lng: 116.35917,
      reporter: '宋敏',
      owner: '网格员现场更新楼栋档案',
      stage: '已办结',
      source: '网格自报',
      handleMode: '自办闭环',
      ccLeaders: ['宋明辉（畅和产业社区书记）', '陈秀华（街道网格办主任）'],
      urgency: '一般',
      deadlineHours: 24,
      elapsedHours: 1.1,
      createdAt: '2026-11-19 10:20',
      description: '读取并更新【鑫源国际大厦 · 12层】入驻企业档案：德州智联数字科技有限公司（员工 38 人，正常在营），已同步写回地图楼栋数据。',
      beforePhoto: '',
      afterPhoto: '',
      returned: false,
      returnReason: '',
      reminded: false,
      history: [
        { node: '基础信息采集闭环', operator: '宋敏（畅和产业社区）', detail: '已同步更新实有单位 4 家、从业人员 28 人，自动计入月度工作台账', time: '2026-11-19 11:25' }
      ]
    },
    {
      id: 'ev-10c',
      title: '德馨社区口袋公园开展“平安法治与防电信诈骗”入户宣传活动',
      category: '法律法规政策宣传',
      subType: '平安法治与治安防范知识宣传',
      recordType: 'promo',
      extraData: {
        theme: '平安法治与治安防范知识宣传',
        format: '广场宣讲',
        audienceCount: 80,
        materialCount: 65
      },
      community: '德馨社区',
      grid: '第一网格',
      address: '德馨社区 · 德馨口袋公园及沿街广场',
      lat: 37.4584,
      lng: 116.3422,
      reporter: '李敏',
      owner: '网格员现场自办闭环',
      stage: '已办结',
      source: '网格自报',
      handleMode: '自办闭环',
      ccLeaders: ['周建国（德馨社区书记）', '陈秀华（街道网格办主任）'],
      urgency: '一般',
      deadlineHours: 48,
      elapsedHours: 0.8,
      createdAt: '2026-11-19 08:45',
      description: '面向辖区老年群体与商户开展反诈防骗、平安家庭创建及文明公约现场宣讲，发放法治宣传折页 65 份，覆盖群众约 80 人次，现场留痕闭环。',
      beforePhoto: buildScenePhoto({ scene: 'before', title: '平安法治与反诈宣传现场留痕', location: '德馨社区 · 德馨口袋公园', time: '2026-11-19 08:45', person: '网格员 李敏' }),
      afterPhoto: '',
      returned: false,
      returnReason: '',
      reminded: false,
      history: [
        { node: '法治宣传留痕闭环', operator: '李敏（德馨社区第一网格）', detail: '上传现场宣讲照片并登记受众 80 人次，自动计入本月法治宣传工作量', time: '2026-11-19 09:30' }
      ]
    }
  ]

  // 补齐前序种子事件的来源、处置方式、12345单号与默认抄送领导
  seedEvents.forEach((ev, idx) => {
    if (!ev.source) ev.source = '网格自报'
    if (!ev.handleMode) ev.handleMode = ev.owner === '网格员现场自办闭环' ? '自办闭环' : '上报协调'
    if (typeof ev.returned !== 'boolean') ev.returned = false
    if (!ev.ccLeaders || !ev.ccLeaders.length) {
      ev.ccLeaders = getDefaultCcForEvent(ev.community, ev.category, ev.source)
    }
    if (ev.source === '12345热线' && !ev.hotlineNo) {
      ev.hotlineNo = `12345-20261116-01${String(10 + idx).slice(-2)}`
    }
  })

  // 本月已闭环归档典型事件（严格对齐 6 项基本职责并覆盖全街道 17+1 社区）
  const archivedClosedSeed = [
    ['ev-11', '德馨社区金辰云河赋南门电动车飞线充电集中整治', '公共安全隐患排查', '消防安全隐患', '德馨社区', '第二网格', 37.4549, 116.3398, '李敏', '街道应急管理办', 5.2, '2026-11-15 10:12', '网格自报'],
    ['ev-12', '德馨社区实有人口与出租屋变动台账月度核采更新', '基础信息采集维护', '实有人口与房屋信息更新', '德馨社区', '第一网格', 37.4561, 116.3481, '李敏', '网格员现场自办闭环', 1.4, '2026-11-14 08:50', '网格自报'],
    ['ev-13', '绿城社区百合花园物业停车费争议联合调解结案', '矛盾纠纷排查化解', '房产物业与公共空间纠纷', '绿城社区', '第一网格', 37.4560, 116.3580, '陈涛', '街道物业监管办 + 社区调解组', 9.1, '2026-11-13 14:20', '12345热线'],
    ['ev-14', '八里庄社区农贸市场商铺消防栓水压联合维保', '公共安全隐患排查', '消防安全隐患', '八里庄社区', '第一网格', 37.4565, 116.3528, '王琪', '街道应急管理办', 6.8, '2026-11-15 09:40', '网格自报'],
    ['ev-15', '蔚嘉社区嘉诚尚东商铺装卸货噪声邻里纠纷调处', '矛盾纠纷排查化解', '婚姻家庭与邻里关系纠纷', '蔚嘉社区', '第一网格', 37.4522, 116.3423, '许明', '社区人民调解委员会', 11.5, '2026-11-12 16:05', '12345热线'],
    ['ev-16', '杨庄社区老年活动室旧护栏加固及电路排险销号', '公共安全隐患排查', '人身安全隐患', '杨庄社区', '第一网格', 37.4519, 116.3523, '赵磊', '街道城建办', 4.6, '2026-11-15 15:10', '网格自报'],
    ['ev-17', '簸箕刘社区城乡结合部流动人口与出租屋治安巡查留痕', '治安防范协管', '流动人口与出租房屋巡查', '簸箕刘社区', '第二网格', 37.4425, 116.3665, '刘强', '社区民警 + 社区网格站', 3.3, '2026-11-11 10:30', '网格自报'],
    ['ev-18', '堤口社区沿街餐饮与食杂店假冒伪劣排查协报闭环', '公共安全隐患排查', '市场安全隐患', '堤口社区', '第二网格', 37.4438, 116.3349, '张强', '街道市场监管所', 10.2, '2026-11-14 11:15', '12345热线'],
    ['ev-19', '香港城社区“平安家庭”法治宣传与文明公约入户宣讲', '法律法规政策宣传', '平安社区与平安家庭创建发动', '香港城社区', '第一网格', 37.4326, 116.3465, '王琳', '网格员现场自办闭环', 1.8, '2026-11-10 09:00', '网格自报'],
    ['ev-20', '星凯国际广场西侧非机动车道井盖松动抢修加固', '公共安全隐患排查', '交通安全隐患', '星凯社区', '第一网格', 37.4423, 116.3411, '刘洋', '街道市政养护队', 3.8, '2026-11-16 13:45', '12345热线'],
    ['ev-21', '畅和产业社区金华茶城商户食品经营及消防联合复检', '公共安全隐患排查', '市场安全隐患', '畅和产业社区', '商务楼宇二网格', 37.4505, 116.3666, '宋敏', '街道市场监管所 + 应急办', 6.5, '2026-11-14 19:10', '网格自报'],
    ['ev-22', '尚德社区高地世纪城路口交通护栏损坏修复闭环', '公共安全隐患排查', '交通安全隐患', '尚德社区', '第一网格', 37.4435, 116.3538, '马芳', '辖区交警中队 + 市政养护队', 7.9, '2026-11-15 08:25', '网格自报'],
    ['ev-23', '尚德社区特殊群体（社区矫正对象·脱敏）例行走访无异常', '重点人员协管', '特殊群体（刑释/社矫/精神障碍/重点青少年）走访', '尚德社区', '第二网格', 37.4414, 116.3530, '马芳', '网格员现场自办闭环', 1.2, '2026-11-11 14:40', '网格自报'],
    ['ev-24', '赵辛社区校园周边早晚高峰治安防范协管巡查留痕', '治安防范协管', '城乡结合部与校园周边巡查', '赵辛社区', '第一网格', 37.4371, 116.3510, '高翔', '网格员现场自办闭环', 1.5, '2026-11-13 09:20', '网格自报'],
    ['ev-25', '泰和·名仕馨港 11 号楼电动车入户充电隐患现场劝改闭环', '公共安全隐患排查', '消防安全隐患', '泰和社区', '第一网格', 37.4360, 116.3384, '张伟', '网格员现场自办闭环', 1.2, '2026-11-16 17:30', '网格自报'],
    ['ev-26', '锦绣社区社情民意收集：背街路灯增设诉求协调办结', '基础信息采集维护', '社情民意与治理诉求上报', '锦绣社区', '第二网格', 37.4368, 116.3301, '郑涛', '街道市政养护队', 5.5, '2026-11-15 18:40', '12345热线'],
    ['ev-27', '明德社区装修工人劳资薪资争议联合调解化解', '矛盾纠纷排查化解', '劳动社保与劳资纠纷', '明德社区', '第一网格', 37.4249, 116.3352, '韩雪', '街道人社保障所 + 调解组', 8.2, '2026-11-16 16:50', '12345热线'],
    ['ev-28', '岳庄社区重点信访群体常态走访与情绪稳控留痕（脱敏）', '重点人员协管', '涉军涉师涉医及信访重点群体走访', '岳庄社区', '第二网格', 37.4245, 116.3537, '曹明', '网格员现场自办闭环', 1.6, '2026-11-14 10:15', '网格自报'],
    ['ev-29', '郭家庵社区老旧危房外墙剥落警示隔离与维修销号', '公共安全隐患排查', '人身安全隐患', '郭家庵社区', '第一网格', 37.4206, 116.3661, '郭亮', '街道城建办 + 属地社区', 6.4, '2026-11-13 15:00', '网格自报'],
    ['ev-30', '畅和产业社区东汇大厦反诈普法与文明公约进楼宇宣传', '法律法规政策宣传', '核心价值观与文明公约宣传', '畅和产业社区', '商务楼宇一网格', 37.4492, 116.3616, '宋敏', '网格员现场自办闭环', 1.5, '2026-11-16 11:30', '网格自报']
  ].map(([id, title, category, subType, community, grid, lat, lng, reporter, owner, elapsedHours, createdAt, source], idx) => {
    const recordType =
      category === '基础信息采集维护' && subType !== '社情民意与治理诉求上报' && source !== '12345热线'
        ? 'data_update'
        : category === '法律法规政策宣传'
          ? 'promo'
          : (category === '治安防范协管' || category === '重点人员协管')
            ? 'patrol_clue'
            : 'issue'
    let extraData = null
    if (recordType === 'data_update') {
      extraData = {
        subKind: 'building',
        buildingName: `${community.replace('社区', '')}核心住宅 3 号楼`,
        unitLabel: '一单元 · 402 室',
        changeType: '人房动态更新',
        changes: [
          { field: '房屋状态', before: '空置', after: '出租' },
          { field: '居住人数', before: '0 人', after: '2 人' }
        ],
        note: '入户核实新迁入流动务工租户 2 人，已同步更新地图楼栋房态与户室档案。'
      }
    } else if (recordType === 'promo') {
      extraData = {
        theme: subType,
        format: idx % 2 === 0 ? '入户发放' : '楼宇宣讲',
        audienceCount: 45 + (idx % 4) * 15,
        materialCount: 40 + (idx % 3) * 15
      }
    } else if (recordType === 'patrol_clue') {
      extraData = {
        targetLabel: category === '重点人员协管' ? `${community}脱敏对象（编号 K-${10 + idx}）` : `${community} · ${subType}`,
        riskStatus: '常态巡查/走访平稳无异常',
        policeLinked: false
      }
    }
    return {
      id,
      title,
      category,
      subType,
      recordType,
      extraData,
      community,
      grid,
      address: category === '重点人员协管' ? `${community} · ${grid}（脱敏片区）` : `${community} · ${grid}责任片区`,
      lat,
      lng,
      reporter,
      source: source || '网格自报',
      hotlineNo: source === '12345热线' ? `12345-20261115-0${String(310 + idx)}` : '',
      handleMode: owner === '网格员现场自办闭环' ? '自办闭环' : '上报协调',
      ccLeaders: getDefaultCcForEvent(community, category, source || '网格自报'),
      owner,
      stage: '已办结',
      urgency: source === '12345热线' || category === '公共安全隐患排查' || category === '重点人员协管' ? '紧急' : '一般',
      deadlineHours: source === '12345热线' ? 24 : category === '公共安全隐患排查' ? 24 : 36,
      elapsedHours,
      createdAt,
      description: source === '12345热线'
        ? `12345 市民热线转办（24h 刚性时限），归类「${category} / ${subType}」，由网格员 ${reporter} 现场核查并联动 ${owner} 按期办结归档。`
        : recordType === 'data_update'
          ? `更新【${extraData.buildingName} · ${extraData.unitLabel}】：${(extraData.changes || []).map((c) => `${c.field} ${c.before}→${c.after}`).join('，')}；${extraData.note}`
          : recordType === 'promo'
            ? `开展「${extraData.theme}」（${extraData.format}），覆盖群众 ${extraData.audienceCount} 人次，发放宣传资料 ${extraData.materialCount} 份。`
            : recordType === 'patrol_clue'
              ? `网格员 ${reporter} 完成「${extraData.targetLabel}」常态巡查走访，当前研判：${extraData.riskStatus}。`
              : owner === '网格员现场自办闭环'
                ? `网格员 ${reporter} 现场完成处置并上传前后对比照直接闭环。`
                : `网格员 ${reporter} 现场发现上报，经 ${owner} 按权责清单限期处置，已完成双图验收归档。`,
      beforePhoto: recordType === 'data_update'
        ? ''
        : buildScenePhoto({ scene: 'before', title, location: `${community} · ${grid}`, time: createdAt, person: `网格员 ${reporter}` }),
      afterPhoto: recordType === 'issue'
        ? buildScenePhoto({ scene: 'after', title: `已闭环验收：${title}`, location: `${community} · ${grid}`, time: createdAt, person: owner })
        : '',
      returned: false,
      returnReason: '',
      reminded: false,
      history: [
        { node: '掌上网格上报', operator: reporter, detail: `归类「${category} / ${subType}」，同步现场定位留痕`, time: createdAt },
        { node: '处置与核验闭环', operator: owner, detail: '按权责清单完成处置并归档', time: createdAt },
        { node: '复核归档', operator: '张志国（街道管理员）', detail: '复核通过，自动计入网格员月度工作量统计', time: createdAt }
      ]
    }
  })

  seedEvents.push(...archivedClosedSeed)

  // 立体楼栋房态剖面数据（18 层真实高层住宅 72 户 + B1 车库 + 18 层商务写字楼 + 沿街商圈）
  const baseSixRooms = {
    '一单元-601': { room: '601', status: '自住', peopleCount: 3, owner: '张志远', phone: '13853412641', idCard: '371402197804152816', tenant: '', careTags: [], hazard: '', lastVerify: '2026-11-15', verifier: '李敏', careLogs: [{ time: '2026-11-15 10:10', operator: '李敏', action: '入户核验无变动', reason: '月度常态走访' }] },
    '一单元-602': { room: '602', status: '出租', peopleCount: 2, owner: '刘建华', phone: '13953429918', idCard: '371402198902113421', tenant: '赵小鹏、孙丽（务工租住）', careTags: [], hazard: '', lastVerify: '2026-11-12', verifier: '李敏', careLogs: [{ time: '2026-11-12 15:20', operator: '李敏', action: '登记新迁入租户 2 人', reason: '租房核验更新' }] },
    '一单元-501': { room: '501', status: '自住', peopleCount: 2, owner: '赵德明', phone: '18653413319', idCard: '371402195209180412', tenant: '', careTags: ['退役优抚'], hazard: '', lastVerify: '2026-11-18', verifier: '李敏', careLogs: [{ time: '2026-11-18 14:20', operator: '周建国', action: '复核确认「退役优抚」标签', reason: '武装部双拥台账比对一致' }] },
    '一单元-502': { room: '502', status: '空置', peopleCount: 0, owner: '孙启明', phone: '15053487721', idCard: '371402198305221933', tenant: '', careTags: [], hazard: '', lastVerify: '2026-11-05', verifier: '李敏', careLogs: [] },
    '一单元-401': { room: '401', status: '自住', peopleCount: 4, owner: '周文涛', phone: '13753464132', idCard: '371402198506123318', tenant: '', careTags: [], hazard: '楼道堆放纸箱', lastVerify: '2026-11-19', verifier: '李敏', careLogs: [{ time: '2026-11-19 09:24', operator: '李敏', action: '标记消防通道占用隐患', reason: '现场巡查发现已上报事件' }] },
    '一单元-402': { room: '402', status: '出租', peopleCount: 3, owner: '吴梅', phone: '13553466028', idCard: '371402199008142110', tenant: '高飞等 3 人（合租待复核）', careTags: [], hazard: '', lastVerify: '2026-11-10', verifier: '李敏', careLogs: [] },
    '一单元-301': { room: '301', status: '自住', peopleCount: 1, owner: '王秀兰', phone: '13953417820', idCard: '371402194311082426', tenant: '', careTags: ['独居高龄', '低保特困'], hazard: '', lastVerify: '2026-11-18', verifier: '李敏', careLogs: [{ time: '2026-11-18 15:20', operator: '周建国', action: '新增「独居高龄」关怀标签', reason: '社区入户确认子女外地工作，纳入每周 2 次包保探访' }, { time: '2026-10-09 09:40', operator: '李敏', action: '常规探访无异常', reason: '已安装独立烟感报警器' }] },
    '一单元-302': { room: '302', status: '自住', peopleCount: 3, owner: '陈国强', phone: '13653415190', idCard: '371402197503211019', tenant: '', careTags: [], hazard: '', lastVerify: '2026-11-14', verifier: '李敏', careLogs: [] },
    '一单元-201': { room: '201', status: '自住', peopleCount: 2, owner: '马桂芳', phone: '15853417741', idCard: '371402195607043025', tenant: '', careTags: ['重度残障'], hazard: '', lastVerify: '2026-11-16', verifier: '李敏', careLogs: [{ time: '2026-11-16 11:05', operator: '周建国', action: '同步残联无障碍帮扶标签', reason: '民政残联共享库核对通过' }] },
    '一单元-202': { room: '202', status: '出租', peopleCount: 2, owner: '郭强', phone: '13853492210', idCard: '371402198812194213', tenant: '林晓、陈静', careTags: [], hazard: '', lastVerify: '2026-11-11', verifier: '李敏', careLogs: [] },
    '一单元-101': { room: '101', status: '自住', peopleCount: 2, owner: '李明德', phone: '13953444418', idCard: '371402194805190817', tenant: '', careTags: ['独居高龄'], hazard: '', lastVerify: '2026-11-17', verifier: '李敏', careLogs: [] },
    '一单元-102': { room: '102', status: '自住', peopleCount: 3, owner: '郑海波', phone: '13753431188', idCard: '371402198201251614', tenant: '', careTags: [], hazard: '', lastVerify: '2026-11-13', verifier: '李敏', careLogs: [] },
    '二单元-601': { room: '601', status: '自住', peopleCount: 2, owner: '胡伟', phone: '13853461102', idCard: '371402198109123115', tenant: '', careTags: [], hazard: '', lastVerify: '2026-11-14', verifier: '李敏', careLogs: [] },
    '二单元-602': { room: '602', status: '空置', peopleCount: 0, owner: '梁红', phone: '13953462203', idCard: '371402197903152224', tenant: '', careTags: [], hazard: '', lastVerify: '2026-11-08', verifier: '李敏', careLogs: [] },
    '二单元-501': { room: '501', status: '出租', peopleCount: 3, owner: '宋军', phone: '13553463304', idCard: '371402198611021518', tenant: '张鹏等 3 人', careTags: [], hazard: '', lastVerify: '2026-11-12', verifier: '李敏', careLogs: [] },
    '二单元-502': { room: '502', status: '自住', peopleCount: 3, owner: '徐丽', phone: '15053464405', idCard: '371402198407282627', tenant: '', careTags: [], hazard: '', lastVerify: '2026-11-15', verifier: '李敏', careLogs: [] },
    '二单元-401': { room: '401', status: '自住', peopleCount: 2, owner: '董建军', phone: '18653465506', idCard: '371402196004101316', tenant: '', careTags: ['退役优抚'], hazard: '', lastVerify: '2026-11-17', verifier: '李敏', careLogs: [] },
    '二单元-402': { room: '402', status: '自住', peopleCount: 4, owner: '袁芳', phone: '13753466607', idCard: '371402198702193729', tenant: '', careTags: [], hazard: '楼道杂物占用', lastVerify: '2026-11-19', verifier: '李敏', careLogs: [] },
    '二单元-301': { room: '301', status: '自住', peopleCount: 2, owner: '曹勇', phone: '13653467708', idCard: '371402197610051112', tenant: '', careTags: [], hazard: '', lastVerify: '2026-11-13', verifier: '李敏', careLogs: [] },
    '二单元-302': { room: '302', status: '出租', peopleCount: 2, owner: '田甜', phone: '15853468809', idCard: '371402199105144120', tenant: '周凯、吴婷', careTags: [], hazard: '', lastVerify: '2026-11-11', verifier: '李敏', careLogs: [] },
    '二单元-201': { room: '201', status: '自住', peopleCount: 1, owner: '周桂芬', phone: '13953469910', idCard: '371402194508230921', tenant: '', careTags: ['独居高龄'], hazard: '', lastVerify: '2026-11-18', verifier: '李敏', careLogs: [] },
    '二单元-202': { room: '202', status: '自住', peopleCount: 3, owner: '谢明', phone: '13853470011', idCard: '371402198012011819', tenant: '', careTags: [], hazard: '', lastVerify: '2026-11-16', verifier: '李敏', careLogs: [] },
    '二单元-101': { room: '101', status: '自住', peopleCount: 2, owner: '冯国梁', phone: '13953471112', idCard: '371402195403290510', tenant: '', careTags: [], hazard: '', lastVerify: '2026-11-14', verifier: '李敏', careLogs: [] },
    '二单元-102': { room: '102', status: '空置', peopleCount: 0, owner: '邓超群', phone: '13753472213', idCard: '371402198306172914', tenant: '', careTags: [], hazard: '', lastVerify: '2026-11-04', verifier: '李敏', careLogs: [] }
  }

  // 自动补齐 7–18 层 48 户真实高层数据（共 18 层 72 户）
  const upperOwners = [
    '林建国', '韩晓东', '魏淑华', '孙志强', '杨春梅', '杜鹏飞', '姜伟民', '吕秀英',
    '范永刚', '任海燕', '方明远', '谭国栋', '邹静文', '熊立军', '陆桂兰', '孟庆华',
    '郝志刚', '崔建华', '康玉梅', '毛胜利', '邱文博', '秦晓峰', '江丽萍', '史振华',
    '顾明德', '侯艳红', '邵国平', '龙志远', '万海涛', '段秀珍', '雷建军', '钱立新',
    '汤小红', '尹志勇', '黎玉芳', '易国强', '常文静', '武建平', '乔丽华', '贺振国',
    '赖明珠', '龚志华', '文晓梅', '庞立伟', '樊淑兰', '兰建明', '殷春燕', '施国梁'
  ]
  const upperTenants = ['李明、张婷（园区白领）', '王凯（单身租住）', '赵强一家 3 口', '孙浩、周敏（双职工）', '陈磊（企业外派）']
  let upperIdx = 0
  for (let fl = 7; fl <= 18; fl++) {
    for (const u of ['一单元', '二单元']) {
      for (const rm of ['01', '02']) {
        const key = `${u}-${fl}${rm}`
        const seed = upperIdx++
        const owner = upperOwners[seed % upperOwners.length]
        const mod = seed % 10
        const status = mod === 3 || mod === 8 ? '出租' : mod === 9 ? '空置' : '自住'
        const peopleCount = status === '空置' ? 0 : (status === '出租' ? 2 : (seed % 3) + 2)
        const careTags = []
        if (fl === 8 && u === '一单元' && rm === '01') careTags.push('独居高龄')
        if (fl === 11 && u === '二单元' && rm === '01') careTags.push('退役优抚')
        if (fl === 14 && u === '一单元' && rm === '02') careTags.push('独居高龄')
        if (fl === 16 && u === '二单元' && rm === '02') careTags.push('退役优抚')
        if (fl === 9 && u === '二单元' && rm === '01') careTags.push('孕产妇关怀')
        let hazard = ''
        if (fl === 12 && u === '一单元' && rm === '02') hazard = '阳台外挂杂物松动'
        if (fl === 15 && u === '二单元' && rm === '01') hazard = '防火门闭门器未复位'
        baseSixRooms[key] = {
          room: `${fl}${rm}`,
          status,
          peopleCount,
          owner,
          phone: `13${(5 + (seed % 4))}534${String(12000 + seed * 173).slice(0, 5)}`,
          idCard: `37140219${String(52 + (seed % 42))}0${(seed % 8) + 1}${String(11 + (seed % 16))}${String(1120 + seed * 37).slice(0, 4)}`,
          tenant: status === '出租' ? upperTenants[seed % upperTenants.length] : '',
          careTags,
          hazard,
          lastVerify: `2026-11-${String(10 + (seed % 9)).padStart(2, '0')}`,
          verifier: u === '一单元' ? '李敏' : '周鹏',
          careLogs: careTags.length
            ? [{ time: '2026-11-16 10:30', operator: '李敏', action: `核验确认「${careTags[0]}」重点关怀建档`, reason: '月度入户走访复核' }]
            : hazard
              ? [{ time: '2026-11-19 08:40', operator: '李敏', action: `登记安全隐患：${hazard}`, reason: '高层消防专项巡查发现' }]
              : [{ time: '2026-11-14 15:10', operator: '李敏', action: '常规入户核验无异常', reason: '基础信息常态更新' }]
        }
      }
    }
  }

  const buildingProfiles = {
    residential: {
      gridName: '八里庄社区 · 第一住宅网格',
      buildingName: '八里庄盛世华园A区3号楼',
      buildingType: '18 层两梯两户高层住宅',
      propertyOrg: '八里庄盛世华园物业服务中心',
      community: '八里庄社区',
      gridLead: '周建国',
      gridStaff: '李敏',
      units: ['一单元', '二单元'],
      floors: [18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1],
      rooms: baseSixRooms,
      basement: {
        name: 'B1 地下人防车库与非机动车集中充电棚',
        parkingTotal: 112,
        chargingPorts: 36,
        firePressure: '0.42 MPa（正常）',
        smokeSensors: '28 路烟感温感在线'
      },
      shops: [
        { id: 'shop-1', door: '底商 101', name: '长河便民连锁超市', owner: '陈建华', phone: '13753414132', license: '正常在营', gasAlarm: '不涉燃气 · 灭火器齐备', hazard: '' },
        { id: 'shop-2', door: '底商 102', name: '德味牛肉面馆', owner: '马志强', phone: '13553426028', license: '正常在营', gasAlarm: '已装独立报警器（待复检）', hazard: '燃气软管需复核' },
        { id: 'shop-3', door: '底商 103', name: '锦绣便民大药房', owner: '刘淑梅', phone: '15053439912', license: '正常在营', gasAlarm: '不涉燃气 · 消防达标', hazard: '' },
        { id: 'shop-4', door: '底商 104', name: '启智少儿书法工作室', owner: '张晓雯', phone: '18653445519', license: '正常在营', gasAlarm: '不涉燃气 · 通道畅通', hazard: '' }
      ]
    },
    commercial: {
      gridName: '星凯社区 · 商务楼宇专属网格',
      buildingName: '星凯国际商务广场 A 座',
      community: '星凯社区',
      gridLead: '吴志强',
      gridStaff: '刘洋',
      floors: [
        { floor: '18层', zone: '高区总部', company: '天衢数字经济产业总部基地', industry: '数字经济', employees: 168, revenue: '6.8 亿元', safety: '达标', contact: '张明远 138****5102' },
        { floor: '16层', zone: '高区总部', company: '齐鲁智造工业互联网研究院', industry: '智能制造', employees: 124, revenue: '4.5 亿元', safety: '达标', contact: '刘志鹏 139****3318' },
        { floor: '14层', zone: '高区总部', company: '德州智联软件研发中心', industry: '信息技术', employees: 146, revenue: '4.2 亿元', safety: '达标', contact: '王海涛 138****9021' },
        { floor: '12层', zone: '中区科研', company: '鲁北新能源工程设计院', industry: '科技研发', employees: 92, revenue: '2.8 亿元', safety: '达标', contact: '李静 139****4120' },
        { floor: '10层', zone: '中区科研', company: '德州现代物流数字调度中心', industry: '智慧物流', employees: 84, revenue: '3.6 亿元', safety: '达标', contact: '马建国 150****2198' },
        { floor: '8层', zone: '中区服务', company: '天衢跨境电商综合服务中心', industry: '现代服务', employees: 78, revenue: '1.9 亿元', safety: '达标', contact: '孙鹏 186****7732' },
        { floor: '6层', zone: '低区商贸', company: '华宇供应链区域结算中心', industry: '仓储物流', employees: 64, revenue: '3.1 亿元', safety: '待复查（配电间堆物）', contact: '周勇 137****6619' },
        { floor: '3层', zone: '低区双创', company: '星凯人才科创孵化器（入驻 18 家小微）', industry: '双创载体', employees: 112, revenue: '0.9 亿元', safety: '达标', contact: '赵敏 150****8821' },
        { floor: '1层', zone: '裙房大堂', company: '星凯楼宇党群驿站 · 政务自助服务厅', industry: '公共服务', employees: 18, revenue: '公益阵地', safety: '达标', contact: '吴志强 0534-2681005' }
      ]
    },
    district: {
      gridName: '泰和社区 · 沿街商圈专项网格',
      streetName: '东风东路便民商业示范段（长河大道—晶华大道）',
      community: '泰和社区',
      gridLead: '李文博',
      gridStaff: '张伟',
      northShops: [
        { door: '路北 11 号', name: '德州老味道餐饮馆', type: '餐饮住宿', status: '在营', safety: '燃气报警器正常', events: 0 },
        { door: '路北 13 号', name: '泰和五金机电建材行', type: '商贸零售', status: '在营', safety: '曾有门前堆物（已整改）', events: 1 },
        { door: '路北 15 号', name: '康乐社区连锁超市', type: '商贸零售', status: '在营', safety: '消防巡检合格', events: 0 },
        { door: '路北 17 号', name: '星光托育服务中心', type: '教育托管', status: '在营', safety: '应急通道畅通', events: 0 }
      ],
      southShops: [
        { door: '路南 12 号', name: '齐鲁鲜果生鲜驿站', type: '便民零售', status: '在营', safety: '消防合格', events: 0 },
        { door: '路南 14 号', name: '顺捷电动车维修销售部', type: '维修服务', status: '在营', safety: '重点监管（禁止室内充电）', events: 1 },
        { door: '路南 16 号', name: '暖心家政便民服务站', type: '生活服务', status: '在营', safety: '达标', events: 0 },
        { door: '路南 18 号', name: '泰和百货便利店', type: '商贸零售', status: '在营', safety: '达标', events: 0 }
      ]
    }
  }

  // 巡查监管与轨迹回放数据（含分时段停留明细与自定义时长防挂机告警，覆盖 1小时40分 长停留案例）
  const patrolRecords = [
    {
      id: 'pt-1',
      staff: '李敏',
      community: '德馨社区',
      grid: '第一网格',
      signInTime: '08:28',
      km: 4.8,
      mustPointsDone: 8,
      mustPointsTotal: 8,
      stayMinutes: 16,
      stayPlace: '金辰云河赋 3 号楼（消防通道排查与走访）',
      stayCoord: [37.4586, 116.3428],
      superviseStatus: '正常',
      superviseNote: '',
      staffReply: '',
      locationPermission: true,
      track: [
        { lat: 37.4572, lng: 116.3401, time: '08:28', endTime: '08:36', stayMinutes: 8, place: '德馨社区党群服务中心', note: '社区党群服务中心签到出发', task: '晨会签到领办清单', isCheckpoint: true },
        { lat: 37.4581, lng: 116.3414, time: '08:48', endTime: '09:00', stayMinutes: 12, place: '德馨北路沿街九小商铺', note: '德馨北路沿街商铺九小排查', task: '燃气报警器核查 6 户', isCheckpoint: true },
        { lat: 37.4586, lng: 116.3428, time: '09:20', endTime: '09:36', stayMinutes: 16, place: '金辰云河赋 3 号楼 2 单元', note: '金辰云河赋 3 号楼现场上报消防通道占用', task: '上报消防通道隐患并拍照', isCheckpoint: true, eventTag: '上报事件' },
        { lat: 37.4590, lng: 116.3442, time: '10:02', endTime: '10:15', stayMinutes: 13, place: '崇德公馆 2 号楼门厅', note: '电动车占道现场劝改并入户探访独居老人', task: '现场自办闭环 1 件 + 入户核验', isCheckpoint: true, eventTag: '走访核验' },
        { lat: 37.4576, lng: 116.3448, time: '10:42', endTime: '10:52', stayMinutes: 10, place: '德馨口袋公园东侧', note: '德馨口袋公园市政设施巡检', task: '健身器材与照明设施巡检', isCheckpoint: true }
      ]
    },
    {
      id: 'pt-2',
      staff: '张强',
      community: '堤口社区',
      grid: '第二网格',
      signInTime: '08:35',
      km: 2.3,
      mustPointsDone: 5,
      mustPointsTotal: 8,
      stayMinutes: 42,
      stayPlace: '三八东路沿街棋牌茶室周边（10:12–10:54 连续静止 42 分钟）',
      stayCoord: [37.4472, 116.3346],
      superviseStatus: '待督办',
      superviseNote: '',
      staffReply: '',
      locationPermission: true,
      track: [
        { lat: 37.4484, lng: 116.3324, time: '08:35', endTime: '08:42', stayMinutes: 7, place: '堤口社区党群服务站', note: '堤口社区服务站签到出发', task: '在岗签到与轨迹开启', isCheckpoint: true },
        { lat: 37.4478, lng: 116.3338, time: '09:10', endTime: '09:24', stayMinutes: 14, place: '堤口东路沿街餐饮区', note: '堤口东路九小商铺巡检', task: '排查 4 家沿街餐饮后厨', isCheckpoint: true },
        { lat: 37.4472, lng: 116.3346, time: '10:12', endTime: '10:54', stayMinutes: 42, place: '三八东路沿街棋牌茶室周边', note: '原地静止滞留 42 分钟（未见事件/走访记录）', task: '无业务上报记录', isCheckpoint: false, isStayAnomaly: true },
        { lat: 37.4466, lng: 116.3328, time: '11:15', endTime: '11:25', stayMinutes: 10, place: '岔河东大道交口低洼点', note: '恢复移动至三八东路沿街点位', task: '易涝雨水箅子巡查', isCheckpoint: true }
      ]
    },
    {
      id: 'pt-3',
      staff: '赵磊',
      community: '杨庄社区',
      grid: '第一网格',
      signInTime: '08:20',
      km: 1.9,
      mustPointsDone: 4,
      mustPointsTotal: 8,
      stayMinutes: 115,
      stayPlace: '杨庄北侧物流仓储门卫室旁（09:05–11:00 连续静止 1小时55分）',
      stayCoord: [37.4502, 116.3544],
      superviseStatus: '待督办',
      superviseNote: '',
      staffReply: '',
      locationPermission: true,
      track: [
        { lat: 37.4494, lng: 116.3522, time: '08:20', endTime: '08:28', stayMinutes: 8, place: '杨庄社区服务中心', note: '杨庄社区晨检签到出发', task: '领取防火巡查任务', isCheckpoint: true },
        { lat: 37.4502, lng: 116.3544, time: '09:05', endTime: '11:00', stayMinutes: 115, place: '杨庄北侧物流仓储门卫室旁', note: '连续静止停留 1 小时 55 分（115 分钟，超 1 小时 40 分阈值）', task: '期间无巡查打卡与事件提交', isCheckpoint: false, isStayAnomaly: true },
        { lat: 37.4506, lng: 116.3556, time: '11:18', endTime: '11:30', stayMinutes: 12, place: '杨庄老年活动室广场', note: '恢复巡查并核验配电箱整改情况', task: '复核漏电保护器整改', isCheckpoint: true }
      ]
    },
    {
      id: 'pt-4',
      staff: '王琪',
      community: '八里庄社区',
      grid: '第一网格',
      signInTime: '08:22',
      km: 4.4,
      mustPointsDone: 7,
      mustPointsTotal: 8,
      stayMinutes: 68,
      stayPlace: '八里庄农贸市场北门（09:10–10:18 现场处置 12345 占道诉求）',
      stayCoord: [37.4566, 116.3536],
      superviseStatus: '正常',
      superviseNote: '',
      staffReply: '',
      locationPermission: true,
      track: [
        { lat: 37.4562, lng: 116.3522, time: '08:22', endTime: '08:30', stayMinutes: 8, place: '八里庄党群服务站', note: '八里庄党群服务站签到', task: '接收 12345 热线 24h 派单', isCheckpoint: true },
        { lat: 37.4566, lng: 116.3536, time: '09:10', endTime: '10:18', stayMinutes: 68, place: '八里庄农贸市场北门商户区', note: '连续停留 68 分钟（联合市场方劝离违停冷链车并督改电线）', task: '12345 工单现场处置与拍照回传', isCheckpoint: true, isStayAnomaly: true, eventTag: '12345处置' },
        { lat: 37.4578, lng: 116.3552, time: '10:35', endTime: '10:50', stayMinutes: 15, place: '天衢东路北侧待建工地', note: '复核工地裸土防尘网覆盖情况', task: '扬尘隐患跟踪核查', isCheckpoint: true }
      ]
    },
    {
      id: 'pt-5',
      staff: '刘洋',
      community: '星凯社区',
      grid: '商务网格',
      signInTime: '08:30',
      km: 5.1,
      mustPointsDone: 8,
      mustPointsTotal: 8,
      stayMinutes: 22,
      stayPlace: '星凯国际广场楼宇党群驿站',
      stayCoord: [37.4452, 116.3446],
      superviseStatus: '正常',
      superviseNote: '',
      staffReply: '',
      locationPermission: true,
      track: [
        { lat: 37.4442, lng: 116.3428, time: '08:30', endTime: '08:38', stayMinutes: 8, place: '星凯社区服务中心', note: '星凯商务区签到', task: '楼宇巡查路线启动', isCheckpoint: true },
        { lat: 37.4452, lng: 116.3446, time: '09:30', endTime: '09:52', stayMinutes: 22, place: '星凯国际 A 座企业服务站', note: '星凯国际 A 座企业走访核验', task: '入企走访 3 家 + 消防台账核对', isCheckpoint: true, eventTag: '走访核验' },
        { lat: 37.4458, lng: 116.3458, time: '10:45', endTime: '11:00', stayMinutes: 15, place: '星凯西侧集中充电棚', note: '西侧集中充电棚照明复查', task: '办结事项回头看', isCheckpoint: true }
      ]
    },
    {
      id: 'pt-6',
      staff: '宋敏',
      community: '畅和产业社区',
      grid: '商务楼宇一网格',
      signInTime: '08:25',
      km: 4.6,
      mustPointsDone: 8,
      mustPointsTotal: 8,
      stayMinutes: 18,
      stayPlace: '鑫源国际大厦 4 层企业办公区',
      stayCoord: [37.4492, 116.3612],
      superviseStatus: '正常',
      superviseNote: '',
      staffReply: '',
      locationPermission: true,
      track: [
        { lat: 37.4488, lng: 116.3596, time: '08:25', endTime: '08:33', stayMinutes: 8, place: '畅和产业社区党群服务中心', note: '产业社区楼宇网格签到', task: '楼宇日巡启动', isCheckpoint: true },
        { lat: 37.4492, lng: 116.3612, time: '09:15', endTime: '09:33', stayMinutes: 18, place: '鑫源国际大厦 4 层连廊', note: '现场督促清运装修物料并自办闭环', task: '现场自办闭环 1 件（已抄送书记）', isCheckpoint: true, eventTag: '自办闭环' },
        { lat: 37.4496, lng: 116.3634, time: '10:20', endTime: '10:34', stayMinutes: 14, place: '东汇大厦入驻企业区', note: '企业用电与疏散口安全复检', task: '规上企业安全走访', isCheckpoint: true },
        { lat: 37.4502, lng: 116.3662, time: '11:02', endTime: '11:14', stayMinutes: 12, place: '金华茶城商户区', note: '沿街商户燃气与灭火器抽检', task: '九小场所常态巡查', isCheckpoint: true }
      ]
    }
  ]

  // 数据直达全功能引擎（覆盖 R24-R33）
  const dataDirect = {
    userGroups: [
      { id: 'ug-1', name: '街道应急管理办', type: '职能科室', role: '管理员（授权全量）', canExport: true, members: ['张志国', '陈明'], ledgers: ['lg-ent'], reports: ['rpt-1'] },
      { id: 'ug-2', name: '街道市场监管所', type: '职能科室', role: '管理员（授权全量）', canExport: true, members: ['韩立峰', '周雪'], ledgers: ['lg-ent'], reports: ['rpt-1'] },
      { id: 'ug-3', name: '街道民政与关怀办', type: '职能科室', role: '管理员（授权全量）', canExport: true, members: ['孙慧', '张志国'], ledgers: ['lg-care'], reports: ['rpt-care'] },
      { id: 'ug-4', name: '德馨社区网格填报组', type: '社区网格', role: '填报人（仅见本人）', canExport: true, members: ['李敏', '周建国'], ledgers: ['lg-ent', 'lg-care'], reports: ['rpt-1', 'rpt-care'] },
      { id: 'ug-5', name: '堤口与八里庄填报组', type: '社区网格', role: '填报人（仅见本人）', canExport: false, members: ['王琪', '陈晓'], ledgers: ['lg-ent', 'lg-care'], reports: ['rpt-1'] }
    ],
    ledgers: [
      {
        id: 'lg-ent',
        name: '企业（九小场所）综合宽表',
        dbName: '市场主体业务库',
        primaryKeys: ['creditCode'],
        primaryKeyLabel: '统一社会信用代码（单一主键自动归并）',
        fields: [
          { key: 'creditCode', label: '统一社会信用代码', type: 'text', block: 'base', blockName: '主体底盘（免填主键）', prefill: 'last', required: true, minLen: 10, maxLen: 18 },
          { key: 'shopName', label: '商铺/企业名称', type: 'text', block: 'base', blockName: '主体底盘（免填主键）', prefill: 'last', required: true, minLen: 2, maxLen: 40 },
          { key: 'community', label: '所属社区', type: 'select', block: 'base', blockName: '主体底盘（免填主键）', prefill: 'last', options: COMMUNITIES.map((c) => c.name), required: true },
          { key: 'ownerName', label: '负责人姓名', type: 'name', block: 'base', blockName: '主体底盘（免填主键）', prefill: 'last', required: true },
          { key: 'idCard', label: '法人身份证号', type: 'idcard', block: 'base', blockName: '主体底盘（免填主键）', prefill: 'last', masked: true, required: true },
          { key: 'phone', label: '联系电话', type: 'phone', block: 'base', blockName: '主体底盘（免填主键）', prefill: 'last', masked: true, required: true },
          { key: 'requiredExt', label: '应配灭火器(具)', type: 'number', block: 'fire', blockName: '应急办·消防段', prefill: 'last', min: 0, max: 500 },
          { key: 'actualExt', label: '实配灭火器(具)', type: 'number', block: 'fire', blockName: '应急办·消防段', prefill: 'none', min: 0, max: 500 },
          { key: 'extGap', label: '灭火器缺口(自动计算)', type: 'formula', block: 'fire', blockName: '应急办·消防段', formula: '{requiredExt} - {actualExt}', locked: true },
          { key: 'gasAlarm', label: '燃气报警器状态', type: 'radio', block: 'fire', blockName: '应急办·消防段', options: ['已加装并通过测试', '未安装', '不涉燃气'], prefill: 'last' },
          { key: 'foodLicense', label: '食品经营许可', type: 'select', block: 'market', blockName: '市监所·食安段', options: ['有效期内', '临期需换证', '不涉食品'], prefill: 'none' },
          { key: 'healthCerts', label: '持健康证人数', type: 'number', block: 'market', blockName: '市监所·食安段', min: 0, max: 200, prefill: 'none' },
          { key: 'coldChain', label: '重点核查项(多选)', type: 'checkbox', block: 'market', blockName: '市监所·食安段', options: ['冷链台账齐全', '进货票据规范', '后厨明厨亮灶'], prefill: 'none' },
          { key: 'sitePhoto', label: '现场排查照片', type: 'image', block: 'market', blockName: '市监所·食安段', prefill: 'none' },
          { key: 'promiseFile', label: '安全承诺书附件', type: 'attachment', block: 'market', blockName: '市监所·食安段', prefill: 'none' },
          { key: 'cycleDate', label: '统计周期日', type: 'cycle_date', block: 'sys', blockName: '系统留痕字段', prefill: 'today', locked: true },
          { key: 'reporter', label: '最近填报人', type: 'reporter', block: 'sys', blockName: '系统留痕字段', locked: true },
          { key: 'reportTime', label: '最近填报时间', type: 'report_time', block: 'sys', blockName: '系统留痕字段', locked: true }
        ]
      },
      {
        id: 'lg-care',
        name: '独居长者月度关怀宽表',
        dbName: '特殊关怀业务库',
        primaryKeys: ['community', 'idCard'],
        primaryKeyLabel: '所属社区 + 身份证号（组合主键自动归并）',
        fields: [
          { key: 'elderName', label: '长者姓名', type: 'name', block: 'base', blockName: '基础底盘', prefill: 'last', required: true },
          { key: 'community', label: '所属社区', type: 'select', block: 'base', blockName: '基础底盘', prefill: 'last', options: COMMUNITIES.map((c) => c.name), required: true },
          { key: 'idCard', label: '身份证号', type: 'idcard', block: 'base', blockName: '基础底盘', prefill: 'last', masked: true, required: true },
          { key: 'phone', label: '紧急联系人电话', type: 'phone', block: 'base', blockName: '基础底盘', prefill: 'last', masked: true, required: true },
          { key: 'visitDate', label: '入户探访时间', type: 'datetime', block: 'livelihood', blockName: '民政办·月度关怀段', prefill: 'today' },
          { key: 'healthStatus', label: '本月健康状况', type: 'radio', block: 'livelihood', blockName: '民政办·月度关怀段', options: ['平稳良好', '需慢病送药', '需重点陪护'], prefill: 'none' }
        ]
      }
    ],
    tasks: [
      {
        id: 'tk-market',
        name: '市监所 · 沿街商铺食品安全专项补充采集（仅采增量 3 列）',
        mode: 'incremental',
        ledgerId: 'lg-ent',
        dept: '街道市场监管所',
        cycle: '月度循环',
        currentPeriod: '2026年11月',
        deadline: '2026-11-28 18:00',
        paused: false,
        assignees: ['德馨社区', '堤口社区', '星凯社区', '泰和社区', '畅和产业社区'],
        fieldKeys: ['creditCode', 'shopName', 'foodLicense', 'healthCerts', 'coldChain', 'sitePhoto'],
        totalTarget: 12,
        doneCount: 8,
        remindedAt: ''
      },
      {
        id: 'tk-fire',
        name: '应急办 · 九小场所消防与燃气安全月度排查',
        ledgerId: 'lg-ent',
        dept: '街道应急管理办',
        cycle: '月度循环',
        currentPeriod: '2026年11月',
        deadline: '2026-11-25 18:00',
        paused: false,
        assignees: ['德馨社区', '堤口社区', '八里庄社区', '锦绣社区', '畅和产业社区'],
        fieldKeys: ['creditCode', 'shopName', 'community', 'ownerName', 'idCard', 'phone', 'requiredExt', 'actualExt', 'extGap', 'gasAlarm'],
        totalTarget: 15,
        doneCount: 14,
        remindedAt: '2026-11-18 17:10'
      },
      {
        id: 'tk-care-nov',
        name: '民政办 · 独居高龄长者 11 月入户关怀采集',
        ledgerId: 'lg-care',
        dept: '街道民政与关怀办',
        cycle: '月度循环',
        currentPeriod: '2026年11月',
        deadline: '2026-11-30 18:00',
        paused: false,
        assignees: ['德馨社区', '泰和社区', '八里庄社区'],
        fieldKeys: ['elderName', 'community', 'idCard', 'phone', 'visitDate', 'healthStatus'],
        totalTarget: 12,
        doneCount: 9,
        remindedAt: ''
      },
      {
        id: 'tk-care-oct',
        name: '民政办 · 独居高龄长者入户走访（10月已截止周期）',
        ledgerId: 'lg-care',
        dept: '街道民政与关怀办',
        cycle: '月度循环',
        currentPeriod: '2026年10月',
        deadline: '2026-10-31 18:00',
        paused: false,
        expiredLocked: true,
        assignees: ['德馨社区', '泰和社区'],
        fieldKeys: ['elderName', 'community', 'idCard', 'phone', 'visitDate', 'healthStatus'],
        totalTarget: 10,
        doneCount: 10,
        remindedAt: ''
      }
    ],
    records: [
      {
        uid: 'UID-ENT-001',
        ledgerId: 'lg-ent',
        createdBy: '李敏',
        community: '德馨社区',
        period: '2026年11月',
        mergedTasksCount: 1,
        deleted: false,
        values: {
          creditCode: '91371400MA3CH0018X',
          shopName: '长河便民连锁超市',
          community: '德馨社区',
          ownerName: '陈建华',
          idCard: '371402198205142815',
          phone: '13753414132',
          requiredExt: 6,
          actualExt: 4,
          extGap: 2,
          gasAlarm: '未安装',
          foodLicense: '',
          healthCerts: '',
          coldChain: [],
          sitePhoto: buildScenePhoto({ scene: 'after', title: '超市灭火器台账留痕', location: '德馨社区 · 底商101', time: '2026-11-12 09:30', person: '李敏' }),
          promiseFile: '长河便民连锁超市_安全生产承诺书.pdf',
          cycleDate: '2026-11-12',
          reporter: '李敏',
          reportTime: '2026-11-12 09:30'
        },
        history: [
          { time: '2026-11-12 09:30', operator: '李敏', action: '首次采集入库', taskName: '应急办 · 九小场所消防与燃气安全月度排查', changes: [{ field: '应配/实配灭火器', oldVal: '空', newVal: '6 / 4（缺口自动算 2）' }, { field: '燃气报警器状态', oldVal: '空', newVal: '未安装' }] }
        ]
      },
      {
        uid: 'UID-ENT-002',
        ledgerId: 'lg-ent',
        createdBy: '王琪',
        community: '堤口社区',
        period: '2026年11月',
        mergedTasksCount: 2,
        deleted: false,
        values: {
          creditCode: '91371400MA3TK0092K',
          shopName: '堤口东路老味面馆',
          community: '堤口社区',
          ownerName: '马志强',
          idCard: '371402197909223414',
          phone: '13553426028',
          requiredExt: 4,
          actualExt: 4,
          extGap: 0,
          gasAlarm: '已加装并通过测试',
          foodLicense: '有效期内',
          healthCerts: 5,
          coldChain: ['进货票据规范', '后厨明厨亮灶'],
          sitePhoto: buildScenePhoto({ scene: 'after', title: '老味面馆后厨明厨亮灶留痕', location: '堤口社区 · 堤口东路16号', time: '2026-11-18 16:05', person: '王琪' }),
          promiseFile: '老味面馆_燃气及食安承诺书.pdf',
          cycleDate: '2026-11-18',
          reporter: '王琪',
          reportTime: '2026-11-18 16:05'
        },
        history: [
          { time: '2026-11-18 16:05', operator: '王琪', action: '任务增量归并', taskName: '市监所 · 食品安全专项补充采集', changes: [{ field: '食品经营许可', oldVal: '空', newVal: '有效期内' }, { field: '持健康证人数', oldVal: '空', newVal: '5' }] },
          { time: '2026-11-10 11:20', operator: '王琪', action: '首次采集入库', taskName: '应急办 · 九小场所消防排查', changes: [{ field: '实配灭火器', oldVal: '空', newVal: '4' }] }
        ]
      },
      {
        uid: 'UID-ENT-003',
        ledgerId: 'lg-ent',
        createdBy: '李敏',
        community: '德馨社区',
        period: '2026年11月',
        mergedTasksCount: 2,
        deleted: false,
        values: {
          creditCode: '91371400MA3DX0145M',
          shopName: '锦绣便民大药房',
          community: '德馨社区',
          ownerName: '刘淑梅',
          idCard: '371402198511031926',
          phone: '15053439912',
          requiredExt: 4,
          actualExt: 4,
          extGap: 0,
          gasAlarm: '不涉燃气',
          foodLicense: '有效期内',
          healthCerts: 3,
          coldChain: ['冷链台账齐全', '进货票据规范'],
          sitePhoto: buildScenePhoto({ scene: 'after', title: '药房冷链台账核查照', location: '德馨社区 · 底商103', time: '2026-11-16 14:40', person: '李敏' }),
          promiseFile: '锦绣便民大药房_药品安全承诺书.pdf',
          cycleDate: '2026-11-16',
          reporter: '李敏',
          reportTime: '2026-11-16 14:40'
        },
        history: [
          { time: '2026-11-16 14:40', operator: '李敏', action: '任务增量归并', taskName: '市监所 · 食品安全专项补充采集', changes: [{ field: '食品经营许可', oldVal: '空', newVal: '有效期内' }] }
        ]
      },
      {
        uid: 'UID-ENT-004',
        ledgerId: 'lg-ent',
        createdBy: '刘洋',
        community: '星凯社区',
        period: '2026年11月',
        mergedTasksCount: 2,
        deleted: false,
        values: {
          creditCode: '91371400MA3XK0281Q',
          shopName: '德州星凯快捷酒店',
          community: '星凯社区',
          ownerName: '周明远',
          idCard: '371402197603182213',
          phone: '15853417741',
          requiredExt: 16,
          actualExt: 15,
          extGap: 1,
          gasAlarm: '已加装并通过测试',
          foodLicense: '有效期内',
          healthCerts: 12,
          coldChain: ['进货票据规范'],
          sitePhoto: buildScenePhoto({ scene: 'after', title: '星凯酒店消防巡检留痕', location: '星凯社区 · 长河大道中段', time: '2026-11-17 16:30', person: '刘洋' }),
          promiseFile: '星凯快捷酒店_消防责任书.pdf',
          cycleDate: '2026-11-17',
          reporter: '刘洋',
          reportTime: '2026-11-17 16:30'
        },
        history: [
          { time: '2026-11-17 16:30', operator: '刘洋', action: '首次采集入库', taskName: '应急办 · 九小场所消防排查', changes: [{ field: '应配/实配灭火器', oldVal: '空', newVal: '16 / 15（缺口 1）' }] }
        ]
      },
      {
        uid: 'UID-ENT-005',
        ledgerId: 'lg-ent',
        createdBy: '张伟',
        community: '泰和社区',
        period: '2026年11月',
        mergedTasksCount: 1,
        deleted: false,
        values: {
          creditCode: '91371400MA3TH0317B',
          shopName: '泰和老街早餐铺（已停业待核清）',
          community: '泰和社区',
          ownerName: '吴老三',
          idCard: '371402197108091512',
          phone: '13653488201',
          requiredExt: 2,
          actualExt: 2,
          extGap: 0,
          gasAlarm: '未安装',
          foodLicense: '临期需换证',
          healthCerts: 2,
          coldChain: [],
          sitePhoto: '',
          promiseFile: '',
          cycleDate: '2026-10-18',
          reporter: '张伟',
          reportTime: '2026-10-18 10:15'
        },
        history: [
          { time: '2026-10-18 10:15', operator: '张伟', action: '首次采集入库', taskName: '应急办 · 九小场所消防排查', changes: [{ field: '基础建档', oldVal: '空', newVal: '已建档' }] }
        ]
      },
      {
        uid: 'UID-CARE-001',
        ledgerId: 'lg-care',
        createdBy: '李敏',
        community: '德馨社区',
        period: '2026年11月',
        mergedTasksCount: 1,
        deleted: false,
        values: {
          elderName: '张桂兰（82岁）',
          community: '德馨社区',
          idCard: '371402194403121822',
          phone: '13853416601',
          visitDate: '2026-11-18 10:20',
          healthStatus: '平稳良好',
          reporter: '李敏',
          reportTime: '2026-11-18 10:20'
        },
        history: [
          { time: '2026-11-18 10:20', operator: '李敏', action: '月度入户走访采集', taskName: '民政办 · 独居高龄长者 11 月入户关怀采集', changes: [{ field: '本月健康状况', oldVal: '空', newVal: '平稳良好' }] }
        ]
      },
      {
        uid: 'UID-CARE-002',
        ledgerId: 'lg-care',
        createdBy: '张伟',
        community: '泰和社区',
        period: '2026年11月',
        mergedTasksCount: 1,
        deleted: false,
        values: {
          elderName: '李德福（85岁）',
          community: '泰和社区',
          idCard: '371402194108242019',
          phone: '13953428812',
          visitDate: '2026-11-17 15:10',
          healthStatus: '需慢病送药',
          reporter: '张伟',
          reportTime: '2026-11-17 15:10'
        },
        history: [
          { time: '2026-11-17 15:10', operator: '张伟', action: '月度入户走访采集', taskName: '民政办 · 独居高龄长者 11 月入户关怀采集', changes: [{ field: '本月健康状况', oldVal: '平稳良好', newVal: '需慢病送药' }] }
        ]
      },
      {
        uid: 'UID-CARE-003',
        ledgerId: 'lg-care',
        createdBy: '王琪',
        community: '八里庄社区',
        period: '2026年11月',
        mergedTasksCount: 1,
        deleted: false,
        values: {
          elderName: '周秀珍（80岁）',
          community: '八里庄社区',
          idCard: '371402194611053124',
          phone: '13553439903',
          visitDate: '2026-11-19 09:40',
          healthStatus: '需重点陪护',
          reporter: '王琪',
          reportTime: '2026-11-19 09:40'
        },
        history: [
          { time: '2026-11-19 09:40', operator: '王琪', action: '月度入户走访采集', taskName: '民政办 · 独居高龄长者 11 月入户关怀采集', changes: [{ field: '本月健康状况', oldVal: '需慢病送药', newVal: '需重点陪护' }] }
        ]
      }
    ],
    verifyBatch: {
      id: 'vb-1',
      title: '11 月九小场所存量台账复合核查回传包（社区已修订上传）',
      ledgerId: 'lg-ent',
      submittedBy: '德馨社区 · 李敏 / 泰和社区 · 张伟',
      submittedAt: '2026-11-19 14:18',
      committed: false,
      items: [
        {
          uid: 'UID-ENT-001',
          shopName: '长河便民连锁超市',
          community: '德馨社区',
          op: '修订',
          selected: true,
          reason: '已补齐 2 具灭火器并加装独立式燃气报警器，同步更新负责人新手机号',
          changes: [
            { key: 'actualExt', label: '实配灭火器(具)', oldVal: 4, newVal: 6 },
            { key: 'extGap', label: '灭火器缺口(公式重算)', oldVal: 2, newVal: 0, isFormula: true },
            { key: 'gasAlarm', label: '燃气报警器状态', oldVal: '未安装', newVal: '已加装并通过测试' },
            { key: 'phone', label: '联系电话', oldVal: '13753414132', newVal: '13953488805', masked: true }
          ]
        },
        {
          uid: 'UID-ENT-004',
          shopName: '德州星凯快捷酒店',
          community: '星凯社区',
          op: '修订',
          selected: true,
          reason: '大厅新补配 1 具干粉灭火器，缺口清零',
          changes: [
            { key: 'actualExt', label: '实配灭火器(具)', oldVal: 15, newVal: 16 },
            { key: 'extGap', label: '灭火器缺口(公式重算)', oldVal: 1, newVal: 0, isFormula: true }
          ]
        },
        {
          uid: 'UID-ENT-005',
          shopName: '泰和老街早餐铺（已停业待核清）',
          community: '泰和社区',
          op: '标记删除',
          selected: true,
          confirmedDelete: false,
          reason: '现场走访确认门面已退租搬迁并办理营业执照注销，申请清理该无效存量记录',
          changes: []
        }
      ]
    },
    reports: [
      {
        id: 'rpt-1',
        name: '长河街道九小场所“一表通”综合排查明细报表',
        ledgerId: 'lg-ent',
        startRow: 3,
        startCol: 1,
        authorizedGroups: ['街道应急管理办', '街道市场监管所', '德馨社区网格填报组'],
        sheets: [
          {
            id: 'sh-1',
            name: '九小场所综合明细表',
            groups: [
              { label: '基础主体信息', span: 4 },
              { label: '消防安全核查（应急办）', span: 4 },
              { label: '市场监管核验（市监所）', span: 2 }
            ],
            fieldKeys: ['shopName', 'community', 'ownerName', 'phone', 'requiredExt', 'actualExt', 'extGap', 'gasAlarm', 'foodLicense', 'healthCerts']
          },
          {
            id: 'sh-2',
            name: '分社区隐患整改汇总表',
            isSummary: true
          },
          {
            id: 'sh-3',
            name: '本月标记清理记录清册',
            isDeletedList: true
          }
        ]
      },
      {
        id: 'rpt-care',
        name: '长河街道独居高龄长者月度关怀汇总报表',
        ledgerId: 'lg-care',
        startRow: 3,
        startCol: 1,
        authorizedGroups: ['街道民政与关怀办', '德馨社区网格填报组'],
        sheets: [
          {
            id: 'sh-c1',
            name: '独居长者关怀明细表',
            groups: [
              { label: '基础建档信息（脱敏）', span: 4 },
              { label: '民政办月度走访情况', span: 2 }
            ],
            fieldKeys: ['elderName', 'community', 'idCard', 'phone', 'visitDate', 'healthStatus']
          },
          {
            id: 'sh-c2',
            name: '分社区关怀统计汇总表',
            isSummary: true
          },
          {
            id: 'sh-c3',
            name: '本月标记清理记录清册',
            isDeletedList: true
          }
        ]
      }
    ]
  }

  // 为尚未有样本记录的社区补充真实九小场所与独居长者台账，确保切换全街道任一社区（18社区全覆盖）均有实数可查可导出
  ;(function ensureAllCommunitiesDirectRecords() {
    const weights = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2]
    const checks = ['1', '0', 'X', '9', '8', '7', '6', '5', '4', '3', '2']
    const makeId = (body17) => {
      let s = 0
      for (let i = 0; i < 17; i++) s += Number(body17[i]) * weights[i]
      return body17 + checks[s % 11]
    }
    const shopSuffixes = ['便民生活超市', '社区生鲜菜站', '大众早点铺', '便民五金建材店', '百货便利店', '放心粮油店', '医药便民店', '家常菜馆', '茶艺商务会客厅']
    const ownerNames = ['孙志强', '赵红梅', '高建军', '韩桂芳', '郑国栋', '许明华', '曹丽娟', '温文涛', '郭海燕', '宋德明', '冯秀英', '魏晓东', '吕建平', '董志刚']
    const elderNames = ['刘淑兰（81岁）', '陈德海（84岁）', '杨桂英（79岁）', '孙福贵（86岁）', '赵秀云（80岁）', '高国忠（83岁）', '韩玉珍（82岁）', '郑老伯（85岁）', '许凤英（78岁）', '曹德明（81岁）', '温秀兰（84岁）', '郭振华（80岁）', '宋玉梅（83岁）', '冯长青（82岁）', '魏桂珍（79岁）']
    const existEntComms = new Set(dataDirect.records.filter((r) => r.ledgerId === 'lg-ent').map((r) => r.community))
    const existCareComms = new Set(dataDirect.records.filter((r) => r.ledgerId === 'lg-care').map((r) => r.community))

    COMMUNITIES.forEach((c, idx) => {
      const shortName = c.name.replace('社区', '')
      const pad2 = String(idx + 1).padStart(2, '0')
      if (!existEntComms.has(c.name)) {
        const reqExt = c.isIndustrial ? 12 : (4 + (idx % 4) * 2)
        const gap = idx % 3 === 0 ? 1 : 0
        const actExt = reqExt - gap
        const gasAlarm = idx % 5 === 1 ? '未安装' : (idx % 3 === 2 ? '不涉燃气' : '已加装并通过测试')
        const foodLic = idx % 4 === 0 ? '' : (idx % 4 === 3 ? '临期需换证' : '有效期内')
        const shopName = c.isIndustrial
          ? '金华茶城茗香汇商贸行'
          : `${shortName}${shopSuffixes[idx % shopSuffixes.length]}`
        const owner = ownerNames[idx % ownerNames.length]
        dataDirect.records.push({
          uid: `UID-ENT-C${pad2}`,
          ledgerId: 'lg-ent',
          createdBy: c.lead || '网格专干',
          community: c.name,
          period: '2026年11月',
          mergedTasksCount: foodLic ? 2 : 1,
          deleted: false,
          values: {
            creditCode: `91371400MA3C${pad2}88${String.fromCharCode(65 + (idx % 20))}`,
            shopName,
            community: c.name,
            ownerName: owner,
            idCard: makeId(`37140219${76 + (idx % 14)}0${1 + (idx % 9)}${10 + (idx % 18)}18${idx % 10}`),
            phone: `13${5 + (idx % 4)}534${String(12000 + idx * 713).slice(0, 5)}`,
            requiredExt: reqExt,
            actualExt: actExt,
            extGap: gap,
            gasAlarm,
            foodLicense: foodLic,
            healthCerts: foodLic ? 3 + (idx % 5) : '',
            coldChain: foodLic ? ['进货票据规范'] : [],
            sitePhoto: '',
            promiseFile: `${shopName}_安全承诺书.pdf`,
            cycleDate: '2026-11-18',
            reporter: c.lead || '网格专干',
            reportTime: '2026-11-18 15:20'
          },
          history: [
            {
              time: '2026-11-18 15:20',
              operator: c.lead || '网格专干',
              action: foodLic ? '跨科室增量归并' : '首次采集入库',
              taskName: foodLic ? '市监所 · 沿街商铺食品安全专项补充采集' : '应急办 · 九小场所消防与燃气安全月度排查',
              changes: [{ field: '消防与食安核查', oldVal: '空', newVal: `灭火器 ${reqExt}/${actExt} · ${gasAlarm}` }]
            }
          ]
        })
      }

      if (!existCareComms.has(c.name) && !c.isIndustrial) {
        const elderName = elderNames[idx % elderNames.length]
        const healthStatus = idx % 4 === 0 ? '需慢病送药' : (idx % 7 === 0 ? '需重点陪护' : '平稳良好')
        dataDirect.records.push({
          uid: `UID-CARE-C${pad2}`,
          ledgerId: 'lg-care',
          createdBy: c.lead || '社区专干',
          community: c.name,
          period: '2026年11月',
          mergedTasksCount: 1,
          deleted: false,
          values: {
            elderName,
            community: c.name,
            idCard: makeId(`371402194${idx % 8}0${1 + (idx % 9)}${11 + (idx % 17)}20${idx % 10}`),
            phone: `15${0 + (idx % 9)}534${String(23000 + idx * 619).slice(0, 5)}`,
            visitDate: `2026-11-${String(14 + (idx % 6)).padStart(2, '0')} 10:${String(10 + idx * 2).padStart(2, '0')}`,
            healthStatus,
            reporter: c.lead || '社区专干',
            reportTime: '2026-11-18 10:30'
          },
          history: [
            {
              time: '2026-11-18 10:30',
              operator: c.lead || '社区专干',
              action: '月度入户走访采集',
              taskName: '民政办 · 独居高龄长者 11 月入户关怀采集',
              changes: [{ field: '本月健康状况', oldVal: '上期平稳', newVal: healthStatus }]
            }
          ]
        })
      }
    })
  })()

  // 数字武装 5 专题差异化数据（支持管理员后台上传与维护）
  const armedForces = {
    party: {
      steps: [
        { name: '年初武装工作部署', date: '2026-02', status: '已完成', owner: '街道党工委' },
        { name: '季度党工委专题会', date: '2026-04', status: '已完成', owner: '街道人武部' },
        { name: '半年度议武会研究', date: '2026-07', status: '已完成', owner: '党工委书记主持' },
        { name: '民兵整组与检查评比', date: '2026-09', status: '已完成', owner: '区人武部联合督导' },
        { name: '年底书记党管武装述职', date: '2026-11', status: '推进中', owner: '党工委办公室' }
      ],
      columns: [
        {
          id: 'col-party-1',
          name: '党工委专题会议',
          docs: [
            { id: 'd-p1', title: '关于召开长河街道 2026 年度党管武装专题工作会议的纪要', docNo: '长党工纪〔2026〕4 号', date: '2026-02-18', unit: '长河街道党工委办公室', type: 'redhead', content: '会议听取了街道人民武装部关于年度民兵整组、春季征兵和基层武装部规范化建设情况汇报。会议强调，要把党管武装工作纳入街道党工委重要议事日程，确保全街道 18 个社区（17 居民 + 畅和产业）武装工作责任清单逐项落地。' },
            { id: 'd-p2', title: '长河街道第二季度党管武装推进与经费保障专题会纪要', docNo: '长党工纪〔2026〕11 号', date: '2026-05-12', unit: '长河街道党工委办公室', type: 'redhead', content: '会议研究通过了基层民兵连装备器材更新计划及社区国防教育讲堂提质改造经费，明确由德馨、泰和、锦绣社区先行打造示范阵地。' }
          ]
        },
        {
          id: 'col-party-2',
          name: '议武会',
          docs: [
            { id: 'd-p3', title: '长河街道 2026 年上半年度党工委议武会会议纪要', docNo: '长党议武〔2026〕2 号', date: '2026-07-16', unit: '长河街道党工委', type: 'redhead', content: '议武会围绕防汛抢险民兵应急排实战拉动、秋季大学毕业生精准征兵动员、退役军人双拥优抚三项核心议题作出专题决议，建立挂图作战台账。' }
          ]
        },
        {
          id: 'col-party-3',
          name: '党工委会',
          docs: [
            { id: 'd-p4', title: '长河街道党工委会传达学习上级国防动员工作会议精神记录', docNo: '长党委会〔2026〕19 号', date: '2026-08-22', unit: '长河街道党工委', type: 'redhead', content: '传达落实德州市及天衢新区国防动员部署，审定街道国防动员领导小组人员调整方案。' }
          ]
        },
        {
          id: 'col-party-4',
          name: '书记工作述职',
          docs: [
            { id: 'd-p5', title: '长河街道党工委书记 2026 年度党管武装工作述职报告（审定稿）', docNo: '长党述〔2026〕1 号', date: '2026-11-10', unit: '长河街道党工委', type: 'redhead', content: '全年累计主持召开党管武装专题会与议武会 4 次，全街道 18 个社区民兵连建制率 100%，高质量完成春秋两季征兵任务，大学毕业生入伍占比连续三年稳步提升。' }
          ]
        },
        {
          id: 'col-party-5',
          name: '检查评比',
          docs: [
            { id: 'd-p6', title: '2026 年度全街道 18 社区武装工作规范化检查评比通报', docNo: '长武装通〔2026〕6 号', date: '2026-10-25', unit: '长河街道人民武装部', type: 'redhead', content: '经资料核查与现场点验，德馨社区、泰和社区、星凯社区、锦绣社区、畅和产业社区获评年度武装工作优秀示范社区。' }
          ]
        }
      ],
      plans: [
        { id: 'pl-1', title: '全街道 18 个社区武装工作责任清单动态更新', owner: '赵卫军', deadline: '2026-03-30', progress: 100, status: '已完成' },
        { id: 'pl-2', title: '八一建军节重点优抚与抗美援朝老兵全覆盖走访', owner: '人武部 + 18 社区', deadline: '2026-08-01', progress: 100, status: '已完成' },
        { id: 'pl-3', title: '秋季高校毕业生精准征兵政考与欢送仪式', owner: '征兵工作专班', deadline: '2026-09-18', progress: 100, status: '已完成' },
        { id: 'pl-4', title: '年度书记党管武装述职考核及资料归档验收', owner: '党政综合办', deadline: '2026-12-10', progress: 82, status: '进行中' }
      ],
      photos: [
        { id: 'ph-p1', title: '八一建军节慰问德馨社区抗美援朝老兵', community: '德馨社区', date: '2026-07-31', desc: '街道党工委书记带队上门送去慰问品与节日祝福。', src: buildScenePhoto({ scene: 'visit', title: '八一走访慰问抗美援朝老兵', location: '德馨社区 · 金辰云河赋', time: '2026-07-31 10:20', person: '街道党工委慰问组' }) },
        { id: 'ph-p2', title: '为泰和社区荣立三等功现役军人家属送喜报', community: '泰和社区', date: '2026-05-19', desc: '敲锣打鼓送喜报，增强军人军属荣誉感。', src: buildScenePhoto({ scene: 'visit', title: '送立功喜报进社区仪式', location: '泰和社区 · 泰和·名仕馨港', time: '2026-05-19 09:40', person: '街道人武部' }) },
        { id: 'ph-p3', title: '郭家庵社区困难退役老兵冬日暖心回访', community: '郭家庵社区', date: '2026-11-08', desc: '核查冬季取暖保障并落实帮扶物资。', src: buildScenePhoto({ scene: 'visit', title: '冬季暖心走访退役老兵', location: '郭家庵社区', time: '2026-11-08 15:10', person: '社区武装干事' }) }
      ]
    },
    militia: {
      squadStructure: [
        { name: '综合应急排', count: 191, pct: 44 },
        { name: '防汛抢险分队', count: 113, pct: 26 },
        { name: '信息通信与无人机分队', count: 70, pct: 16 },
        { name: '卫生救护与后勤保障分队', count: 61, pct: 14 }
      ],
      rosterSample: [
        { name: '王大勇', squad: '应急排一班', role: '班长', skill: '工程抢险/冲锋舟操作', phone: '13853411209', community: '德馨社区' },
        { name: '张晓峰', squad: '信息通信分队', role: '骨干', skill: '应急电台/无人机巡航', phone: '13953422310', community: '德馨社区' },
        { name: '李建军', squad: '防汛抢险分队', role: '队员', skill: '排涝泵站维护', phone: '15053433421', community: '德馨社区' },
        { name: '孙立新', squad: '应急排二班', role: '排长', skill: '消防救援/秩序维护', phone: '18653444532', community: '泰和社区' },
        { name: '郭胜利', squad: '应急排三班', role: '班长', skill: '医疗急救/疏散引导', phone: '13753455643', community: '星凯社区' },
        { name: '宋志强', squad: '信息通信分队', role: '连长', skill: '楼宇应急通联/无人机巡查', phone: '13853466754', community: '畅和产业社区' }
      ],
      tabs: {
        民兵整组: [
          { id: 'm-1', title: '长河街道 2026 年度基干民兵组织整顿编成批复', date: '2026-04-12', unit: '天衢新区人武部', type: 'redhead', docNo: '天武整〔2026〕5 号', content: '批复同意长河街道编建 18 个社区民兵连（17 居民 + 畅和产业）、共计 435 名基干民兵，专业对口率达 92.4%，党员比例达 44.1%。' },
          { id: 'm-2', title: '18 个社区民兵连连长及指导员任职名册', date: '2026-04-20', unit: '长河街道人武部', type: 'course', content: '全街道 18 个社区均由社区党组织副书记兼任民兵连指导员，选优配强退役军人骨干担任连长。' }
        ],
        集合点验: [
          { id: 'm-3', title: '2026 年度长河街道基干民兵整组点验大会实录', date: '2026-05-26', unit: '长河街道人武部', type: 'redhead', docNo: '长武点〔2026〕3 号', content: '应到基干民兵 435 人，实到 435 人，到点率 100%；现场宣读任职命令、集体宣誓并开展应急装备展示。' }
        ],
        政治学习: [
          { id: 'm-4', title: '民兵政治教育“每月一课”学习纪要汇编', date: '2026-10-15', unit: '长河街道人武部', type: 'course', content: '围绕国防法规、应急处突纪律及基层平安共建开展专题授课 10 场，累计参训 1,240 人次。' }
        ],
        军事训练: [
          { id: 'm-5', title: '2026 年防汛抢险与消防救援基干民兵实兵演练考核表', date: '2026-07-08', unit: '长河街道人武部', type: 'course', content: '在岔河东岸组织沙袋筑堤、排涝泵架设、夜间照明搭建等实战课目演练，考核优良率 94%。' }
        ]
      },
      photos: [
        { id: 'ph-m1', title: '岔河沿岸民兵应急排防汛抢险实战演练', community: '堤口社区', date: '2026-07-08', desc: '35 分钟完成防汛沙袋筑堤与应急排涝设备架设。', src: buildScenePhoto({ scene: 'militia', title: '岔河沿岸防汛抢险实战演练', location: '堤口社区 · 岔河东岸', time: '2026-07-08 09:30', person: '民兵应急排' }) },
        { id: 'ph-m2', title: '星凯商圈民兵连参与冬季消防安全联勤巡查', community: '星凯社区', date: '2026-11-04', desc: '协助网格员排查九小场所消防通道与充电设施。', src: buildScenePhoto({ scene: 'militia', title: '民兵参建参治消防联勤巡查', location: '星凯社区 · 商务广场', time: '2026-11-04 14:20', person: '星凯社区民兵连' }) }
      ]
    },
    recruit: {
      funnel: [
        { key: '兵役登记', label: '兵役登记', count: 1247, pct: 100, docs: [{ id: 'r-1', title: '2026 年长河街道年满 18 周岁适龄青年兵役登记名册汇总', date: '2026-06-30', unit: '街道征兵办', type: 'redhead', docNo: '长征〔2026〕1 号', content: '全街道 18 个社区兵役登记率达 100%，建立一人一档动态跟进库。' }] },
        { key: '登记提醒', label: '登记提醒', count: 146, pct: 15, docs: [{ id: 'r-2', title: '面向返乡大学生的兵役登记提醒函及入户通知记录', date: '2026-07-12', unit: '街道征兵办', type: 'course', content: '通过社区网格微信群与入户宣讲累计提醒未登记适龄青年 146 人，已全部补登完成。' }] },
        { key: '应征报名查询', label: '应征报名查询', count: 308, pct: 31, docs: [{ id: 'r-3', title: '2026 年春秋两季全国征兵网长河街道报名核验清册', date: '2026-08-05', unit: '街道征兵办', type: 'course', content: '全年网上应征报名 308 人，其中高校毕业生 196 人，占比 63.6%。' }] },
        { key: '预征管理', label: '预征管理', count: 192, pct: 19, docs: [{ id: 'r-4', title: '长河街道 2026 年度重点预征对象“一对一”结对跟踪台账', date: '2026-08-12', unit: '街道征兵办', type: 'course', content: '为 192 名预征青年配备专武干事结对服务，精准答疑学费补偿与优待金政策。' }] },
        { key: '初检初审', label: '初检初审', count: 164, pct: 16, docs: [{ id: 'r-5', title: '长河街道应征青年初检初审与政治考核初筛报告', date: '2026-08-20', unit: '街道征兵办', type: 'redhead', docNo: '长征〔2026〕6 号', content: '联合街道卫生服务中心及派出所完成 164 名青年视力、血压、学历与政考初审。' }] },
        { key: '体格检查', label: '体格检查', count: 156, pct: 16, docs: [{ id: 'r-6', title: '上站体格检查合格及预定新兵役前教育送兵档案', date: '2026-09-06', unit: '街道征兵办', type: 'redhead', docNo: '长征〔2026〕9 号', content: '顺利输送高素质新兵，大学毕业生比例创近五年新高。' }] }
      ],
      fiveYearTrend: [
        { year: '2022', total: 42, collegePct: 68 },
        { year: '2023', total: 46, collegePct: 74 },
        { year: '2024', total: 51, collegePct: 79 },
        { year: '2025', total: 54, collegePct: 85 },
        { year: '2026', total: 58, collegePct: 91 }
      ],
      workLogs: [
        { date: '2026-09-15', community: '德馨社区', text: '举办 2026 年秋季新兵入伍欢送座谈会，发放拥军纪念册。' },
        { date: '2026-08-22', community: '星凯社区', text: '联合派出所完成 28 名大学毕业生政考入户走访。' },
        { date: '2026-08-10', community: '泰和社区', text: '组织应征青年集中参加街道初检初审与视力复核。' },
        { date: '2026-07-18', community: '杨庄社区', text: '开展返乡高校毕业生征兵政策面对面宣讲咨询会。' }
      ]
    },
    mobilize: {
      leaders: [
        { role: '组长', name: '李振国', title: '长河街道党工委书记', duty: '统筹全街道国防动员与战备应急最高指挥决策' },
        { role: '副组长', name: '赵卫军', title: '街道党工委委员、人武部部长', duty: '负责动员预案组织实施、民兵收拢与兵员调度' },
        { role: '副组长', name: '张志国', title: '街道办事处副主任', duty: '统筹后勤物资储备、交通保障与双拥服务协同' },
        { role: '成员单位', name: '18 个社区党组织书记及应急、民政、卫健科室负责人', title: '一线动员联络与保障单元', duty: '落实社区点位集结、退役军人服务站值守与物资调拨' }
      ],
      plans: [
        { id: 'mob-1', name: '长河街道国防动员综合实施方案', updated: '2026-06-15', response: '30 分钟启动响应', points: '18 个社区联络点', type: 'redhead', docNo: '长国动〔2026〕1 号', content: '明确平战转换机制、人员动员编组、车辆及工程机械征用储备名录，确保指令下达后 30 分钟内指挥部全员到位。' },
        { id: 'mob-2', name: '基干民兵应急快速收拢方案', updated: '2026-07-02', response: '45 分钟完成集结', points: '3 处街道级集结广场', type: 'redhead', docNo: '长国动〔2026〕2 号', content: '划定泰和双拥广场、德馨文体中心、星凯西广场三处主集结点，明确各社区民兵连机动路线与防断网应急通联方式。' },
        { id: 'mob-3', name: '突发防汛抢险与公共安全应急处置预案', updated: '2026-07-20', response: '15 分钟先遣出动', points: '12 处重点防汛防火点', type: 'redhead', docNo: '长国动〔2026〕4 号', content: '针对堤口、郭家庵、小温等易涝与林缘防火点位，预置编织袋 8,000 条、移动排涝泵 14 台及应急照明设备。' }
      ],
      veteranDocs: [
        { id: 'vet-1', title: '退役军人优待证申领与就业创业扶持政策指引', date: '2026-09-12', unit: '街道退役军人服务站', type: 'course', content: '汇总省市级退役军人职业技能培训补贴、创业担保贴息贷款及优待目录清单。' },
        { id: 'vet-2', title: '长河街道困难退役军人常态化帮扶援助实施办法', date: '2026-10-08', unit: '街道退役军人服务站', type: 'redhead', docNo: '长退服〔2026〕3 号', content: '建立社区网格员月度回访与紧急医疗救助绿色通道。' }
      ],
      photos: [
        { id: 'ph-d1', title: '尚德社区“崇军商户”集中授牌双拥共建活动', community: '尚德社区', date: '2026-08-01', desc: '联合 24 家辖区爱心商户为退役军人提供专属优待折扣。', src: buildScenePhoto({ scene: 'double', title: '尚德社区崇军商户授牌仪式', location: '尚德社区党群中心', time: '2026-08-01 10:00', person: '双拥办' }) },
        { id: 'ph-d2', title: '退役军人志愿服务队开展重阳敬老义剪', community: '泰和社区', date: '2026-10-18', desc: '“戎耀长河”老兵志愿队服务高龄居民 120 余人次。', src: buildScenePhoto({ scene: 'double', title: '戎耀长河老兵志愿服务行', location: '泰和社区广场', time: '2026-10-18 09:15', person: '退役军人志愿队' }) }
      ]
    },
    education: {
      places: [
        { id: 'ed-1', name: '泰和社区双拥主题国防广场', community: '泰和社区', coord: [37.4368, 116.3387], address: '泰和·名仕馨港东侧文化广场', capacity: 400, count: 11, people: 620, latest: '全民国防教育日大型主题展板巡展' },
        { id: 'ed-2', name: '锦绣社区国防教育讲堂', community: '锦绣社区', coord: [37.4373, 116.3285], address: '锦绣社区党群服务中心三楼', capacity: 160, count: 10, people: 560, latest: '参战老兵进社区讲述红色家风故事' },
        { id: 'ed-3', name: '星凯社区新时代文明实践国防角', community: '星凯社区', coord: [37.4450, 116.3441], address: '星凯国际广场二楼共享阵地', capacity: 180, count: 12, people: 680, latest: '两新企业青年国防安全与保密宣讲' },
        { id: 'ed-4', name: '畅和产业社区楼宇国防宣教站', community: '畅和产业社区', coord: [37.4492, 116.3592], address: '鑫源国际大厦四层党群服务中心', capacity: 120, count: 10, people: 540, latest: '写字楼青年职工国家安全与防空避险演练' },
        { id: 'ed-5', name: '德馨社区红色记忆展厅', community: '德馨社区', coord: [37.4578, 116.3418], address: '德馨社区党群服务中心二楼', capacity: 140, count: 9, people: 480, latest: '社区党员与民兵骨干国防法规专题课' }
      ],
      monthlyTrend: [
        { month: '6月', count: 7, people: 380 },
        { month: '7月', count: 11, people: 640 },
        { month: '8月', count: 14, people: 890 },
        { month: '9月', count: 16, people: 1120 },
        { month: '10月', count: 10, people: 580 },
        { month: '11月', count: 9, people: 520 }
      ],
      courses: [
        { id: 'cs-1', title: '《全民国防教育法》新修订要点社区宣讲课件', pages: '28 页', updated: '2026-09-01', type: 'course', unit: '长河街道人武部', content: '第一部分：修订背景与核心原则；第二部分：街道与社区基层国防教育职责；第三部分：典型案例与社区实践指引。' },
        { id: 'cs-2', title: '青少年国防安全与人民防空应急避险第一课', pages: '22 页', updated: '2026-09-14', type: 'course', unit: '畅和产业社区宣教站', content: '涵盖防空警报识别、家庭应急包配置、人防工程疏散标志辨识等互动教学内容。' },
        { id: 'cs-3', title: '国家安全与基层涉密数据防护警示微课', pages: '16 页', updated: '2026-10-20', type: 'course', unit: '街道武装与保密专班', content: '结合基层工作实际讲解手机拍照防泄密、内网专网规范用网与涉军信息保护。' }
      ],
      photos: [
        { id: 'ph-e1', category: '教育现场', title: '全民国防教育日大型广场宣传与模拟体验', community: '泰和社区', date: '2026-09-21', desc: '现场发放宣传手册 800 余份，组织社区居民体验防空应急救护。', src: buildScenePhoto({ scene: 'edu', title: '全民国防教育日现场宣教', location: '泰和社区双拥主题广场', time: '2026-09-21 09:30', person: '街道国防教育办' }) },
        { id: 'ph-e2', category: '国防教育讲堂', title: '锦绣社区国防教育讲堂：老兵讲述保家卫国故事', community: '锦绣社区', date: '2026-10-12', desc: '邀请退伍老兵面对面为 140 余名青少年和居民授课。', src: buildScenePhoto({ scene: 'edu', title: '老兵进社区国防教育讲堂', location: '锦绣社区党群三楼讲堂', time: '2026-10-12 14:30', person: '锦绣社区讲堂' }) },
        { id: 'ph-e3', category: '教育现场', title: '畅和产业社区写字楼青年国防科普研学实践营', community: '畅和产业社区', date: '2026-11-02', desc: '辖区楼宇企业 60 名青年职工走进宣教站开展沉浸式学习。', src: buildScenePhoto({ scene: 'edu', title: '写字楼青年国防科普实践营', location: '畅和产业社区党群中心', time: '2026-11-02 10:00', person: '畅和产业社区' }) }
      ]
    }
  }

  // 警网联勤与治安防范动态通报（对齐治安防范协管、重点人员协管、矛盾化解）
  const policeAlerts = [
    { id: 'pa-1', type: '重点人员预警', community: '德馨社区', time: '2026-11-19 10:08', summary: '网格员走访发现重点协管对象（编号 DX-K07，已脱敏）情绪失衡，社区民警与网格长 18 分钟上门联合疏导稳控。', status: '联动稳控中' },
    { id: 'pa-2', type: '治安防范协管', community: '堤口社区', time: '2026-11-19 10:15', summary: '网格员巡查城乡结合部出租屋发现疑似无证加工窝点线索，已通过警网绿色通道转交派出所与市场监管核查。', status: '警网核查中' },
    { id: 'pa-3', type: '反诈法治宣传', community: '德馨社区', time: '2026-11-19 09:30', summary: '辖区居民接到冒充客服退款电话，社区民警联合网格员上门劝阻止损 3.8 万元并同步开展口袋公园反诈宣讲。', status: '已止损闭环' },
    { id: 'pa-4', type: '矛盾纠纷调处', community: '泰和社区', time: '2026-11-19 09:40', summary: '沿街商铺卸货与居民停车发生争执，社区调解组与网格员就地调解达成错峰时段共识。', status: '就地化解' },
    { id: 'pa-5', type: '校园周边联防', community: '赵辛社区', time: '2026-11-18 07:50', summary: '早高峰护学岗协同巡查校园周边交通与治安重点区域，秩序平稳无异常。', status: '常态巡防' }
  ]

  // 信创安全底座（覆盖 R49-R56）
  const xinchuang = {
    offlineSimulated: false,
    watermarkEnabled: true,
    lastSyncTime: '2026-11-19 18:40',
    lastSyncCount: 128,
    migrationTables: [
      { domain: '实有人口与重点关怀库', oldCount: 115940, cleaned: 412, newCount: 115528, status: '百分百吻合' },
      { domain: '住宅房屋与楼栋关联库', oldCount: 42580, cleaned: 96, newCount: 42484, status: '百分百吻合' },
      { domain: '市场主体与九小场所库', oldCount: 5053, cleaned: 38, newCount: 5015, status: '百分百吻合' },
      { domain: '网格事件全周期卷宗库', oldCount: 3842, cleaned: 0, newCount: 3842, status: '百分百吻合' },
      { domain: '数字武装专题与档案库', oldCount: 1428, cleaned: 14, newCount: 1414, status: '百分百吻合' }
    ],
    syncChannels: [
      { name: '实有人口与民政关怀宽表', direction: '新区大数据局 → 长河信创库', todayCount: 84, exemptItems: '免基层重复填报 6 类', status: '校验一致' },
      { name: '市场主体与特种监管库', direction: '新区大数据局 → 长河信创库', todayCount: 29, exemptItems: '免基层重复填报 5 类', status: '校验一致' },
      { name: '网格事件办结归档回传', direction: '长河信创库 → 新区大数据局', todayCount: 15, exemptItems: '自动汇聚免二次报送 3 类', status: '回传成功' }
    ],
    auditLogs: [
      { time: '2026-11-19 18:40', operator: '系统自动任务', role: '政务内网同步引擎', action: '完成与天衢新区大数据局增量对账同步 128 条', scope: '全街道 18 社区', result: '校验通过' },
      { time: '2026-11-19 14:18', operator: '李敏', role: '专职网格员', action: '上传 11 月九小场所存量复合核查修订批次', scope: '德馨社区', result: '国密留痕' },
      { time: '2026-11-19 10:28', operator: '孙雅琴', role: '社区管理员', action: '审核受理堤口社区易涝点淤堵事件', scope: '堤口社区', result: '合规放行' },
      { time: '2026-11-19 09:24', operator: '李敏', role: '专职网格员', action: '掌上网格现场直报金辰云河赋 3 号楼消防通道占用', scope: '德馨社区', result: '端云同步' }
    ]
  }

  // 重点属地安全场所盯防清单（持久入库，供安全生产专题与驾驶舱同源联动）
  const safetyWatchPlaces = buildInitialSafetyWatchPlaces()

  return {
    loggedIn: hasSessionAuth(),
    preset: 'vermilion-seal',
    sidebarCollapsed: false,
    roleId: 'street_admin',
    roleConfigs: cloneRoleList(DEFAULT_ROLES),
    personnelDirectory: buildInitialPersonnelDirectory(),
    selectedCommunity: '全街道',
    cockpitTheme: 'light',
    patrolThreshold: 30,
    eventRules: defaultRules,
    events: snapEventCoords(seedEvents),
    buildingProfiles,
    buildingOverrides: {},
    keyVehicles: [
      { id: 'kv-1', plate: '鲁N·85A21', vehicleType: '危化品/燃气配送车', community: '德馨社区', location: '康博大道东侧沿街商铺区', status: '在管盯防', note: '每日早间配送液化气瓶，已核验资质与防撞护栏', updatedAt: '2026-11-19 08:30', reporter: '李敏' },
      { id: 'kv-2', plate: '鲁N·62D09', vehicleType: '冷链/大型货运车', community: '八里庄社区', location: '八里庄农贸市场北门装卸区', status: '在管盯防', note: '早市冷链卸货车辆，提醒错峰停放勿占消防通道', updatedAt: '2026-11-18 07:45', reporter: '王琪' }
    ],
    patrolRecords,
    dataDirect,
    armedForces,
    policeAlerts,
    safetyWatchPlaces,
    xinchuang,
    toastMessage: ''
  }
}

export const CANONICAL_KEY_BUILDINGS = [
  { name: '鑫源国际大厦', sub: '畅和产业社区党群中心', community: '畅和产业社区', floors: 24, occupancy: 94.2, enterprises: 86, largeEnt: 12, revenue: 9.8, tax: 1.18, employees: 3420, lead: '宋明辉', focus: '数字科创 / 总部办公' },
  { name: '东汇大厦', sub: '市商务中心核心楼宇', community: '畅和产业社区', floors: 20, occupancy: 91.5, enterprises: 72, largeEnt: 9, revenue: 11.4, tax: 0.96, employees: 2860, lead: '宋明辉', focus: '金融服务 / 现代商贸' },
  { name: '利安大厦', sub: '现代服务与金融集聚', community: '畅和产业社区', floors: 19, occupancy: 90.2, enterprises: 56, largeEnt: 7, revenue: 7.6, tax: 0.68, employees: 2080, lead: '宋明辉', focus: '现代服务 / 金融科技' },
  { name: '恒嘉商务中心', sub: '科创总部与律所办公', community: '畅和产业社区', floors: 18, occupancy: 90.8, enterprises: 58, largeEnt: 7, revenue: 8.2, tax: 0.72, employees: 2140, lead: '宋明辉', focus: '财税法律 / 供应链总部' },
  { name: '德建大厦', sub: '工程建工与产城服务', community: '畅和产业社区', floors: 22, occupancy: 92.4, enterprises: 64, largeEnt: 8, revenue: 6.4, tax: 0.84, employees: 2520, lead: '宋明辉', focus: '建筑工程 / 绿色装配' },
  { name: '金华茶城', sub: '特色商贸流通综合体', community: '畅和产业社区', floors: 6, occupancy: 89.0, enterprises: 148, largeEnt: 4, revenue: 5.2, tax: 0.42, employees: 1920, lead: '宋明辉', focus: '特色商贸 / 批零集散' },
  { name: '星凯国际广场 A/B 座', sub: '城市综合体与科技总部', community: '星凯社区', floors: 26, occupancy: 92.5, enterprises: 112, largeEnt: 14, revenue: 14.2, tax: 1.46, employees: 4280, lead: '吴志强', focus: '城市综合体 / 科技企业' },
  { name: '泰和商务中心', sub: '文创服务与社区商业载体', community: '泰和社区', floors: 18, occupancy: 90.4, enterprises: 54, largeEnt: 6, revenue: 6.8, tax: 0.68, employees: 1940, lead: '李文博', focus: '文创服务 / 社区商业' },
  { name: '绿城商业中心写字楼', sub: '健康医疗与现代服务楼宇', community: '绿城社区', floors: 16, occupancy: 89.2, enterprises: 49, largeEnt: 5, revenue: 6.2, tax: 0.62, employees: 1760, lead: '陈建华', focus: '健康医疗 / 现代服务' }
]

function buildInitialSafetyWatchPlaces() {
  return [
    { id: 'wp-1', name: '金辰云河赋高层住宅消防连廊', community: '德馨社区', category: '消防安全', hazardType: '消防安全隐患', risk: '待整改', detail: '3 号楼 2 单元连廊堆物及电动车飞线充电已派单整改中', inspector: '李敏' },
    { id: 'wp-2', name: '八里庄农贸市场北门及商户区', community: '八里庄社区', category: '消防安全', hazardType: '消防安全隐患', risk: '待整改', detail: '冷链车占压消防通道与商户私拉电线整改复查中', inspector: '王琪' },
    { id: 'wp-3', name: '天衢东路农贸市场北口人行道', community: '八里庄社区', category: '交通安全', hazardType: '交通安全隐患', risk: '待整改', detail: '减速带破损翘起、警示灯故障影响行人及非机动车通行', inspector: '陈晓' },
    { id: 'wp-4', name: '堤口东路沿街餐饮与九小商铺带', community: '堤口社区', category: '市场安全', hazardType: '市场安全隐患', risk: '待整改', detail: '沿街餐饮后厨食品索证、油烟与燃气软管联合复核中', inspector: '张强' },
    { id: 'wp-5', name: '赵辛社区东侧老旧院落围墙与护栏', community: '赵辛社区', category: '人身安全', hazardType: '人身安全隐患', risk: '待整改', detail: '老旧院墙纵向裂缝及防护围栏松动，已设警戒带待城建加固', inspector: '高翔' },
    { id: 'wp-6', name: '星凯国际广场西侧非机动车道与车库', community: '星凯社区', category: '交通安全', hazardType: '交通安全隐患', risk: '排查达标', detail: '井盖松动已抢修加固，交通标线与地下车库通道达标', inspector: '刘洋' },
    { id: 'wp-7', name: '畅和产业社区金华茶城食品商贸区', community: '畅和产业社区', category: '市场安全', hazardType: '市场安全隐患', risk: '排查达标', detail: '食药经营证照、防假冒伪劣及消防器材季度联检全部达标', inspector: '宋敏' },
    { id: 'wp-8', name: '郭家庵社区老旧小区外立面与围栏点', community: '郭家庵社区', category: '人身安全', hazardType: '人身安全隐患', risk: '排查达标', detail: '墙体剥落隐患已完成排险修缮并复核销号', inspector: '郭亮' }
  ]
}

const ID_WEIGHTS = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2]
const ID_CHECKS = ['1', '0', 'X', '9', '8', '7', '6', '5', '4', '3', '2']
function fixIdCardChecksum(id) {
  const s = String(id || '').trim().toUpperCase()
  if (!/^\d{17}[\dX]$/.test(s)) return s
  let sum = 0
  for (let i = 0; i < 17; i++) sum += Number(s[i]) * ID_WEIGHTS[i]
  return s.slice(0, 17) + ID_CHECKS[sum % 11]
}

function syncCanonicalMetrics(state) {
  if (!state) return state
  const totalPop = COMMUNITIES.reduce((a, c) => a + c.pop, 0)
  const totalHouse = COMMUNITIES.reduce((a, c) => a + c.housing.homes, 0)
  const totalEnt = COMMUNITIES.reduce((a, c) => a + c.biz.large + c.biz.small + c.biz.self, 0)
  const totalReg = COMMUNITIES.reduce((a, c) => a + c.armed.recruitReg, 0)
  const totalApply = COMMUNITIES.reduce((a, c) => a + c.armed.recruitApply, 0)
  const totalPass = COMMUNITIES.reduce((a, c) => a + c.armed.recruitPass, 0)
  const totalMilitia = COMMUNITIES.reduce((a, c) => a + c.armed.militia, 0)

  if (state.armedForces?.militia?.squadStructure?.length >= 4) {
    const q0 = Math.round(totalMilitia * 0.44)
    const q1 = Math.round(totalMilitia * 0.26)
    const q2 = Math.round(totalMilitia * 0.16)
    const q3 = Math.max(0, totalMilitia - q0 - q1 - q2)
    const counts = [q0, q1, q2, q3]
    counts.forEach((cnt, idx) => {
      state.armedForces.militia.squadStructure[idx].count = cnt
      state.armedForces.militia.squadStructure[idx].pct = Math.round((cnt / Math.max(1, totalMilitia)) * 100)
    })
  }
  if (state.armedForces?.recruit?.funnel?.length >= 6) {
    const f = state.armedForces.recruit.funnel
    f[0].count = totalReg
    f[0].pct = 100
    f[2].count = totalApply
    f[2].pct = Math.round((totalApply / totalReg) * 100)
    f[5].count = totalPass
    f[5].pct = Math.round((totalPass / totalReg) * 100)
  }
  if (state.xinchuang?.migrationTables?.length >= 3) {
    const mt = state.xinchuang.migrationTables
    mt[0].newCount = totalPop
    mt[0].oldCount = totalPop + mt[0].cleaned
    mt[1].newCount = totalHouse
    mt[1].oldCount = totalHouse + mt[1].cleaned
    mt[2].newCount = totalEnt
    mt[2].oldCount = totalEnt + mt[2].cleaned
  }
  if (Array.isArray(state.dataDirect?.records)) {
    state.dataDirect.records.forEach((r) => {
      if (r.idCard) r.idCard = fixIdCardChecksum(r.idCard)
      if (r.values?.idCard) r.values.idCard = fixIdCardChecksum(r.values.idCard)
    })
  }
  if (state.buildingProfiles?.residential?.rooms) {
    Object.values(state.buildingProfiles.residential.rooms).forEach((rm) => {
      if (rm?.idCard) rm.idCard = fixIdCardChecksum(rm.idCard)
    })
  }
  if (!state.buildingOverrides || typeof state.buildingOverrides !== 'object') {
    state.buildingOverrides = {}
  }
  if (!Array.isArray(state.keyVehicles)) {
    state.keyVehicles = []
  }
  if (!Array.isArray(state.safetyWatchPlaces) || !state.safetyWatchPlaces.length) {
    state.safetyWatchPlaces = buildInitialSafetyWatchPlaces()
  }
  if (!Array.isArray(state.roleConfigs) || !state.roleConfigs.length) {
    state.roleConfigs = cloneRoleList(DEFAULT_ROLES)
  }
  if (!Array.isArray(state.personnelDirectory) || !state.personnelDirectory.length) {
    state.personnelDirectory = buildInitialPersonnelDirectory()
  }
  return state
}

// 演示数据按此“最后业务时刻”编排。加载时把全部 YYYY-MM-DD 日期按整天平移，
// 让最新动态始终落在当天（未到该时刻则为前一天），先后顺序与超时关系保持不变
const DEMO_SEED_LAST_ACTIVITY = '2026-11-19 18:40'

function alignDemoDates(state) {
  const anchor = state.demoDateAnchor || DEMO_SEED_LAST_ACTIVITY
  const anchorMs = new Date(anchor.replace(' ', 'T')).getTime()
  const days = Math.floor((Date.now() - anchorMs) / 86400000)
  if (!Number.isFinite(days) || days <= 0) {
    state.demoDateAnchor = anchor
    return state
  }
  const pad = (n) => String(n).padStart(2, '0')
  const shiftDay = (y, m, d) => {
    const dt = new Date(Number(y), Number(m) - 1, Number(d) + days)
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`
  }
  const json = JSON.stringify(state).replace(/\b(20\d{2})-(\d{2})-(\d{2})\b/g, (_, y, m, d) => shiftDay(y, m, d))
  const next = JSON.parse(json)
  next.demoDateAnchor = `${shiftDay(...anchor.slice(0, 10).split('-'))}${anchor.slice(10)}`
  return next
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && Array.isArray(parsed.events) && parsed.dataDirect && parsed.armedForces) {
        if (!localStorage.getItem('changhe-vermilion-defaulted')) {
          parsed.preset = 'vermilion-seal'
          localStorage.setItem('changhe-vermilion-defaulted', '1')
        }
        if (!localStorage.getItem('changhe-cockpit-light-defaulted')) {
          parsed.cockpitTheme = 'light'
          localStorage.setItem('changhe-cockpit-light-defaulted', '1')
        }
        // 每次加载默认恢复真实在线地图（仅在信创底座手动演练时临时断网），并清理旧版缓存日志措辞
        if (parsed.xinchuang) {
          parsed.xinchuang.offlineSimulated = false
          if (Array.isArray(parsed.xinchuang.auditLogs)) {
            parsed.xinchuang.auditLogs = parsed.xinchuang.auditLogs.map((log) => ({
              ...log,
              action: String(log.action || '').replace('启动【模拟外网断开】实测，地图 1 秒无感切换至街道本地信创矢量底图', '切换至政务内网纯离线模式，本地信创矢量底图无缝接管')
            }))
          }
        }
        // 补齐 14 社区完整闭环归档事件底数并自动对齐真实社区路网质心
        if (parsed.events.length < 24) {
          const fresh = createInitialState()
          const existingIds = new Set(parsed.events.map((e) => e.id))
          parsed.events.push(...fresh.events.filter((e) => !existingIds.has(e.id)))
        }
        parsed.events = snapEventCoords(parsed.events)
        // 自动升级 6 层旧缓存楼栋为 18 层真实高层立体房态（保留已有住户编辑）
        if (!parsed.buildingProfiles?.residential?.floors || parsed.buildingProfiles.residential.floors.length < 18) {
          const freshB = createInitialState().buildingProfiles
          parsed.buildingProfiles = {
            ...freshB,
            residential: {
              ...freshB.residential,
              rooms: { ...freshB.residential.rooms, ...(parsed.buildingProfiles?.residential?.rooms || {}) }
            }
          }
        }
        // 自动升级旧缓存内联占位图及刷新内置实景照片映射（避免旧版地址误判缓存残留）
        parsed.events = parsed.events.map((ev) => ({
          ...ev,
          beforePhoto: isBuiltInScenePhoto(ev.beforePhoto)
            ? buildScenePhoto({ scene: 'before', title: ev.title, location: ev.address || ev.community })
            : ev.beforePhoto,
          afterPhoto: ev.afterPhoto && isBuiltInScenePhoto(ev.afterPhoto)
            ? buildScenePhoto({ scene: 'after', title: ev.title, location: ev.address || ev.community })
            : ev.afterPhoto
        }))
        const armedPhotoGroups = [
          ['party', 'visit'],
          ['militia', 'militia'],
          ['mobilize', 'double'],
          ['education', 'edu']
        ]
        armedPhotoGroups.forEach(([topicKey, scene]) => {
          const list = parsed.armedForces?.[topicKey]?.photos
          if (Array.isArray(list)) {
            list.forEach((ph) => {
              if (isLegacySvgPhoto(ph.src)) {
                ph.src = buildScenePhoto({ scene, title: ph.title, location: ph.community })
              }
            })
          }
        })
        if (Array.isArray(parsed.dataDirect?.records)) {
          parsed.dataDirect.records.forEach((rec) => {
            if (rec.values && isLegacySvgPhoto(rec.values.sitePhoto)) {
              rec.values.sitePhoto = buildScenePhoto({
                scene: 'after',
                title: rec.values.shopName || '现场核查照',
                location: rec.community || ''
              })
            }
          })
        }
        parsed.loggedIn = hasSessionAuth()
        return syncCanonicalMetrics(alignDemoDates(parsed))
      }
    }
  } catch {
    // ignore corrupted cache
  }
  return syncCanonicalMetrics(alignDemoDates(createInitialState()))
}

export const store = reactive(loadState())
storeReady = true

let toastTimer = null
let switchFallbackTimer = null
let activeViewTransition = null

export function runThemeViewTransition(commit, event) {
  const root = document.documentElement
  const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (!event || reducedMotion) {
    commit()
    return
  }

  if (typeof document.startViewTransition === 'function') {
    const rect = event.currentTarget?.getBoundingClientRect?.()
    const x = typeof event.clientX === 'number' && event.clientX > 0
      ? event.clientX
      : rect
        ? rect.left + rect.width / 2
        : window.innerWidth / 2
    const y = typeof event.clientY === 'number' && event.clientY > 0
      ? event.clientY
      : rect
        ? rect.top + rect.height / 2
        : 36
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    )

    if (activeViewTransition) {
      try { activeViewTransition.skipTransition() } catch { /* noop */ }
    }

    root.classList.add('theme-vt-active')
    const transition = document.startViewTransition(() => {
      commit()
    })
    activeViewTransition = transition

    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`
            ]
          },
          {
            duration: 460,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)'
          }
        )
      })
      .catch(() => {})

    transition.finished.finally(() => {
      root.classList.remove('theme-vt-active')
      if (activeViewTransition === transition) activeViewTransition = null
    })
    return
  }

  // 不支持 View Transitions 的浏览器：临时启用关键容器色彩柔滑过渡
  root.classList.add('theme-switching')
  commit()
  clearTimeout(switchFallbackTimer)
  switchFallbackTimer = setTimeout(() => {
    root.classList.remove('theme-switching')
  }, 340)
}

export function applyPreset(id, event) {
  const valid = PRESETS.some((p) => p.id === id) ? id : 'vermilion-seal'
  const root = document.documentElement
  const prev = root.dataset.preset

  const commit = () => {
    store.preset = valid
    root.dataset.preset = valid
    root.dataset.contrast = 'aa'
    if (valid === 'command-dark') {
      store.cockpitTheme = 'dark'
    } else if (prev === 'command-dark') {
      store.cockpitTheme = 'light'
    }
  }

  if (!prev || prev === valid || !event) {
    commit()
    return
  }

  runThemeViewTransition(commit, event)
}

export const toastMessage = ref('')

export function showToast(msg) {
  toastMessage.value = msg
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toastMessage.value = ''
  }, 3200)
}

export function getAllRoles() {
  return Array.isArray(store.roleConfigs) && store.roleConfigs.length ? store.roleConfigs : DEFAULT_ROLES
}

export function getCurrentRole() {
  const list = getAllRoles()
  return list.find((r) => r.id === store.roleId) || list[0]
}

export function getEffectiveCommunity() {
  const role = getCurrentRole()
  return role.scope === '全街道' ? store.selectedCommunity : role.scope
}

export function getVisibleCommunities() {
  const sc = getEffectiveCommunity()
  return sc === '全街道' ? COMMUNITIES : COMMUNITIES.filter((c) => c.name === sc)
}

export function addAuditLog(action, result = '合规放行') {
  const role = getCurrentRole()
  store.xinchuang.auditLogs.unshift({
    time: nowStr(),
    operator: role.userName,
    role: role.name,
    action,
    scope: getEffectiveCommunity(),
    result
  })
  store.xinchuang.auditLogs = store.xinchuang.auditLogs.slice(0, 40)
}

export function switchRole(roleId) {
  const list = getAllRoles()
  const target = list.find((r) => r.id === roleId)
  if (!target) return
  store.roleId = roleId
  store.selectedCommunity = target.scope === '全街道' ? '全街道' : target.scope
  const modLabel = COCKPIT_MODULES.find((m) => m.idx === target.defaultCockpitModule)?.label || '全域总览'
  addAuditLog(`切换工作身份视角至「${target.name}（${target.userName}）」，辖区：${target.scope}，默认大屏主题：${modLabel}`, '权限即时生效')
  showToast(`已切换为「${target.name}（${target.userName}）」· 辖区与大屏主题已同步`)
}

export function resetRoleConfigs() {
  store.roleConfigs = cloneRoleList(DEFAULT_ROLES)
  if (!store.roleConfigs.some((r) => r.id === store.roleId)) {
    store.roleId = 'street_admin'
    store.selectedCommunity = '全街道'
  }
  addAuditLog('恢复系统默认 9 类角色权限与大屏主题配置', '权限重置')
  showToast('已恢复默认角色与权限配置')
}

export function addCustomRole(payload) {
  const name = String(payload?.name || '').trim()
  const userName = String(payload?.userName || '').trim() || '自定义人员'
  if (!name) return null
  const scope = payload.scope || '全街道'
  const defaultMod = Number(payload.defaultCockpitModule ?? 0)
  const mods = Array.isArray(payload.allowedCockpitModules) && payload.allowedCockpitModules.length
    ? Array.from(new Set([defaultMod, ...payload.allowedCockpitModules]))
    : [0, defaultMod]
  const created = {
    id: `custom_role_${Date.now()}`,
    name,
    userName,
    dept: String(payload.dept || '').trim() || (scope === '全街道' ? '长河街道专项工作组' : `${scope}网格站`),
    scope,
    landingMode: scope === '全街道' ? 'leader' : 'staff',
    defaultCockpitModule: defaultMod,
    allowedCockpitModules: mods,
    patrolViewScope: payload.patrolViewScope || (scope === '全街道' ? 'all' : 'community'),
    desc: String(payload.desc || '').trim() || '自定义配置角色，权限实时受动态权限台管控',
    allowedRoutes: ['/portal', '/cockpit', '/party', '/armed-forces', '/economy', '/governance', '/safety', '/data-hub', '/think-tank', '/grid', '/data-direct', '/mobile', '/xinchuang'],
    canDispatch: Boolean(payload.canDispatch ?? true),
    canCloseEvent: Boolean(payload.canCloseEvent ?? false),
    canReturnEvent: Boolean(payload.canDispatch ?? true),
    canViewCc: Boolean(payload.canViewCc ?? true),
    canConfigRules: Boolean(payload.canConfigRules ?? false),
    canManagePermissions: false,
    canDeleteLedgerRow: false,
    canManageArmedDocs: false,
    canViewArmedRoster: true,
    canViewSensitiveSpecial: false,
    rowIsolationOnlySelf: false,
    isCustom: true
  }
  store.roleConfigs.push(created)
  // 同步写入模拟人员库，便于在抄送领导时直接按岗位筛选到该人员
  if (Array.isArray(store.personnelDirectory)) {
    const inferredCategory = scope === '全街道'
      ? (name.includes('书记') || name.includes('主要') ? 'street_top' : name.includes('分管') || name.includes('领导') ? 'street_leader' : 'dept_head')
      : (name.includes('书记') ? 'comm_secretary' : 'comm_grid_lead')
    const ccLabel = `${userName}（${name}）`
    if (!store.personnelDirectory.some((p) => p.ccLabel === ccLabel)) {
      store.personnelDirectory.unshift({
        id: `per-custom-${Date.now()}`,
        name: userName,
        postCategory: inferredCategory,
        postCategoryLabel: POST_CATEGORY_LABEL_MAP[inferredCategory] || '街道办室负责人',
        postTitle: name,
        duty: created.desc,
        dept: created.dept,
        community: scope,
        phone: '0534-2680999',
        status: '在岗',
        ccLabel
      })
    }
  }
  addAuditLog(`新增自定义岗位角色「${created.name}（${created.userName}）」，管辖：${created.scope}`, '角色新增')
  showToast(`已新增角色「${created.name}」，可点击一键切换体验`)
  return created
}

export function addPatrolStaff({ staff, community, grid }) {
  const cleanName = String(staff || '').trim()
  if (!cleanName) return null
  const comm = COMMUNITIES.find((c) => c.name === community) || COMMUNITIES[0]
  const cleanGrid = String(grid || '').trim() || '第一网格'
  const [lat0, lng0] = comm.center
  const created = {
    id: `pt-${Date.now()}`,
    staff: cleanName,
    community: comm.name,
    grid: cleanGrid,
    signInTime: nowStr().slice(11),
    km: 1.2,
    mustPointsDone: 3,
    mustPointsTotal: 8,
    stayMinutes: 10,
    stayPlace: `${comm.name}党群服务中心周边`,
    stayCoord: [lat0, lng0],
    superviseStatus: '正常',
    superviseNote: '',
    staffReply: '',
    locationPermission: true,
    track: [
      { lat: +(lat0 - 0.0008).toFixed(5), lng: +(lng0 - 0.0009).toFixed(5), time: '08:30', endTime: '08:40', stayMinutes: 10, place: `${comm.name}党群服务中心`, note: '在岗签到并开启 APP 实时定位', task: '网格晨检签到', isCheckpoint: true },
      { lat: +lat0.toFixed(5), lng: +lng0.toFixed(5), time: '09:15', endTime: '09:25', stayMinutes: 10, place: `${comm.name} · ${cleanGrid}核心片区`, note: '常态入户巡查与沿街九小复核', task: '沿街商铺与消防通道巡检', isCheckpoint: true },
      { lat: +(lat0 + 0.0007).toFixed(5), lng: +(lng0 + 0.0008).toFixed(5), time: nowStr().slice(11), endTime: nowStr().slice(11), stayMinutes: 6, place: `${comm.name}重点点位`, note: '当前实时定位在岗点位', task: '实时在线巡查中', isCheckpoint: true }
    ]
  }
  store.patrolRecords.unshift(created)
  addAuditLog(`新增演示网格员「${cleanName}」，分配至 ${comm.name} · ${cleanGrid}`, '人员新增')
  showToast(`已新增网格员「${cleanName}（${comm.name}）」，已同步至轨迹督办与考核统计`)
  return created
}

export function resetDemoData() {
  const keepLogin = store.loggedIn
  const fresh = alignDemoDates(createInitialState())
  Object.keys(fresh).forEach((k) => {
    store[k] = fresh[k]
  })
  store.loggedIn = keepLogin
  localStorage.removeItem(STORAGE_KEY)
  showToast('业务数据已恢复至初始基准状态')
}

export function recalculateLedgerRecord(ledger, values) {
  const next = { ...values }
  ledger.fields.forEach((f) => {
    if (f.type === 'formula' && f.formula) {
      next[f.key] = evaluateFormula(f.formula, next)
    }
  })
  return next
}

const HOTLINE_DEMO_TEMPLATES = [
  {
    title: '【12345热线】绿城百合花园东门消防通道违停阻塞急救通道',
    category: '公共安全隐患排查',
    subType: '消防安全隐患',
    community: '绿城社区',
    grid: '第一网格',
    address: '绿城社区 · 百合花园东门消防应急通道口',
    description: '市民致电 12345 反映早晚高峰社会车辆频繁停放于消防通道黄色网格线内，影响应急车辆进出，请 24 小时内联合整治并反馈现场照片。'
  },
  {
    title: '【12345热线】星凯国际广场南侧夜间施工噪声引发邻里纠纷',
    category: '矛盾纠纷排查化解',
    subType: '婚姻家庭与邻里关系纠纷',
    community: '星凯社区',
    grid: '第一网格',
    address: '星凯社区 · 星凯国际广场南侧临街围挡',
    description: '市民反映夜间 22:00 后临街铺面外立面改造仍有探照灯直射居民楼且伴有电钻声，需 24 小时内现场调解劝停并答复诉求人。'
  },
  {
    title: '【12345热线】泰和·名仕馨港西侧非机动车道井盖下沉交通安全隐患',
    category: '公共安全隐患排查',
    subType: '交通安全隐患',
    community: '泰和社区',
    grid: '第二网格',
    address: '泰和社区 · 泰和·名仕馨港西门非机动车道',
    description: '市民反映车行经井盖发出刺耳异响且边缘下沉约 3 厘米，存在夜间骑行摔伤交通安全隐患，限定 24 小时内加固修复并拍照回传。'
  },
  {
    title: '【12345热线】德馨社区沿街小吃店食品卫生及燃气钢瓶存放不规范',
    category: '公共安全隐患排查',
    subType: '市场安全隐患',
    community: '德馨社区',
    grid: '第一网格',
    address: '德馨社区 · 康博大道东侧沿街商铺 22 号',
    description: '12345 市民热线交办：居民举报沿街快餐店操作间卫生差且走廊存放备用液化气瓶，需 24 小时内联动市场监管与应急办整改销号。'
  },
  {
    title: '【12345热线】畅和产业社区东汇大厦周边老旧围栏破损人身安全隐患',
    category: '公共安全隐患排查',
    subType: '人身安全隐患',
    community: '畅和产业社区',
    grid: '商务楼宇一网格',
    address: '畅和产业社区 · 东汇大厦北侧人行通道围栏',
    description: '园区员工通过 12345 反映通道外侧铁艺围栏立柱锈蚀倾斜、边缘锋利，存在划伤行人风险，要求 24 小时内排险修复。'
  }
]

let hotlineDemoIdx = 0

export function simulate12345Intake(preferCommunity = '') {
  const scopeComm = preferCommunity && preferCommunity !== '全街道' ? preferCommunity : ''
  const tpl = scopeComm
    ? (HOTLINE_DEMO_TEMPLATES.find((t) => t.community === scopeComm) || {
        ...HOTLINE_DEMO_TEMPLATES[hotlineDemoIdx % HOTLINE_DEMO_TEMPLATES.length],
        community: scopeComm,
        title: `【12345热线】${scopeComm}沿街商户占道堆物及消防通道核查`,
        address: `${scopeComm} · 临街商住重点片区`
      })
    : HOTLINE_DEMO_TEMPLATES[hotlineDemoIdx % HOTLINE_DEMO_TEMPLATES.length]
  hotlineDemoIdx += 1

  const commObj = COMMUNITIES.find((c) => c.name === tpl.community) || COMMUNITIES[0]
  const hotlineRule = store.eventRules.find((r) => r.category === '12345热线') || store.eventRules.find((r) => r.category === tpl.category) || store.eventRules[0]
  const deadlineHours = Number(hotlineRule?.deadlineHours) || 24
  const stamp = nowStr()
  const seq = String(Math.floor(1000 + Math.random() * 8999))
  const hotlineNo = `12345-${stamp.slice(0, 10).replace(/-/g, '')}-${seq}`
  const ccLeaders = hotlineRule?.defaultCc?.length
    ? resolveRuleCcLabels(hotlineRule.defaultCc, commObj.name)
    : getDefaultCcForEvent(commObj.name, tpl.category, '12345热线')

  const newEv = {
    id: `ev-12345-${Date.now()}`,
    title: tpl.title,
    category: tpl.category,
    subType: tpl.subType,
    community: commObj.name,
    grid: tpl.grid,
    address: tpl.address,
    lat: +(commObj.center[0] + (Math.random() - 0.5) * 0.0022).toFixed(5),
    lng: +(commObj.center[1] + (Math.random() - 0.5) * 0.0022).toFixed(5),
    reporter: '12345热线平台',
    owner: '待分派',
    stage: '待受理',
    source: '12345热线',
    hotlineNo,
    handleMode: '上报协调',
    escalateTo: '街道网格办统筹（24h 督办）',
    ccLeaders,
    urgency: '紧急',
    deadlineHours,
    elapsedHours: 0.2,
    createdAt: stamp,
    description: tpl.description,
    beforePhoto: buildScenePhoto({ scene: 'before', title: tpl.title.replace('【12345热线】', ''), location: tpl.address, time: stamp, person: `工单 ${hotlineNo}` }),
    afterPhoto: '',
    returnReason: '',
    reminded: false,
    history: [
      {
        node: '12345热线自动接入',
        operator: '12345政务服务便民热线接口',
        detail: `工单号 ${hotlineNo} 已同步入库，锁定 ${deadlineHours} 小时刚性办结时限；自动抄送：${ccLeaders.join('、')}`,
        time: stamp
      }
    ]
  }
  store.events.unshift(newEv)
  addAuditLog(`接入 12345 热线工单 ${hotlineNo}「${tpl.title}」（${deadlineHours}h 时限），已自动抄送 ${ccLeaders.length} 位领导`, '12345接入')
  showToast(`已接收 12345 热线工单 ${hotlineNo}（${deadlineHours}h 办结时限），已同步驾驶舱与研判台`)
  return newEv
}

let persistTimer = null
let persistIdleId = null
let persistDirty = false

function flushStorePersist() {
  if (!persistDirty) return
  persistDirty = false
  if (persistTimer) {
    clearTimeout(persistTimer)
    persistTimer = null
  }
  if (persistIdleId !== null) {
    if (typeof cancelIdleCallback === 'function') cancelIdleCallback(persistIdleId)
    else clearTimeout(persistIdleId)
    persistIdleId = null
  }
  try {
    const copy = { ...store, loggedIn: false, toastMessage: '' }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(copy))
  } catch {
    // ignore storage quota error
  }
}

watch(
  () => store.loggedIn,
  (val) => {
    try {
      if (typeof sessionStorage !== 'undefined') {
        if (val) sessionStorage.setItem(SESSION_AUTH_KEY, '1')
        else sessionStorage.removeItem(SESSION_AUTH_KEY)
      }
    } catch {
      // ignore storage restriction
    }
  }
)

function scheduleStorePersist() {
  persistDirty = true
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = setTimeout(() => {
    persistTimer = null
    if (typeof requestIdleCallback === 'function') {
      persistIdleId = requestIdleCallback(() => {
        persistIdleId = null
        flushStorePersist()
      }, { timeout: 1200 })
    } else {
      flushStorePersist()
    }
  }, 400)
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushStorePersist)
}

watch(
  () => store,
  () => {
    scheduleStorePersist()
  },
  { deep: true }
)

let pendingCockpitLoginHandoff = false

/** 标记由登录页无缝转场进入驾驶舱（仅内存一次性状态，不写入本地存储） */
export function markCockpitLoginHandoff() {
  pendingCockpitLoginHandoff = true
}

/** 消费登录页至驾驶舱的一次性无缝承接标记 */
export function consumeCockpitLoginHandoff() {
  const active = pendingCockpitLoginHandoff
  pendingCockpitLoginHandoff = false
  return active
}

/**
 * 全域总览 · 实时运行态势 4 级专属色板（与党建红、经济金、治理蓝、安监绿蓝橙红完全区分）
 * 0: 平稳运行（青碧） / 1: 常规在办（靛蓝） / 2: 临期关注（藤紫） / 3: 超时督办（品玫）
 */
export const OVERVIEW_STATUS_META = [
  { key: 'calm', label: '平稳运行', short: '平稳', color: '#0d9488', light: '#c7ece8', dark: '#114b4a' },
  { key: 'active', label: '常规在办', short: '在办', color: '#6366f1', light: '#dadcf8', dark: '#262b63' },
  { key: 'near', label: '临期关注', short: '临期', color: '#9333ea', light: '#e7d5f7', dark: '#491e73' },
  { key: 'overdue', label: '超时督办', short: '督办', color: '#be185d', light: '#f5c6da', dark: '#70153d' }
]

/**
 * 计算单个社区的「实时运行态势」（完全由在办事件、12345临期、待销隐患与巡查滞留实时驱动，无主观打分）
 */
export function getCommunityRealtimeStatus(
  c,
  events = store.events,
  patrols = store.patrolRecords,
  threshold = store.patrolThreshold
) {
  const name = c?.name || ''
  const th = Math.max(5, Number(threshold) || 30)
  const openEvents = (events || []).filter((e) => e.community === name && e.stage !== '已办结')
  const overdueEvents = openEvents.filter((e) => Number(e.elapsedHours) > Number(e.deadlineHours))
  const nearDueEvents = openEvents.filter((e) => {
    const dl = Number(e.deadlineHours) || 24
    const el = Number(e.elapsedHours) || 0
    if (el > dl) return false
    return (dl - el) <= 6 || e.source === '12345热线' || e.urgency === '紧急'
  })
  const patrolAlerts = (patrols || []).filter(
    (p) =>
      p.community === name &&
      Number(p.stayMinutes) > th &&
      p.superviseStatus !== '豁免正常' &&
      p.superviseStatus !== '已核实'
  )
  const openHazards = Math.max(0, (c?.safety?.hazards || 0) - (c?.safety?.fixed || 0))

  let level = 0
  if (overdueEvents.length > 0 || patrolAlerts.length > 0) {
    level = 3
  } else if (nearDueEvents.length > 0 || openHazards >= 2) {
    level = 2
  } else if (openEvents.length > 0 || openHazards > 0) {
    level = 1
  }

  const meta = OVERVIEW_STATUS_META[level]
  let chip = meta.short
  if (overdueEvents.length > 0) chip = `超时 ${overdueEvents.length}`
  else if (patrolAlerts.length > 0) chip = `滞留 ${patrolAlerts.length}`
  else if (nearDueEvents.length > 0) chip = `临期 ${nearDueEvents.length}`
  else if (openEvents.length > 0) chip = `在办 ${openEvents.length}`
  else if (openHazards > 0) chip = `隐患 ${openHazards}`

  const reasons = []
  if (overdueEvents.length > 0) reasons.push(`${overdueEvents.length}件工单超时`)
  if (patrolAlerts.length > 0) reasons.push(`${patrolAlerts.length}人巡查滞留超${th}分`)
  if (nearDueEvents.length > 0) reasons.push(`${nearDueEvents.length}件临期/紧急件`)
  else if (openEvents.length > 0) reasons.push(`${openEvents.length}件常规在办`)
  if (openHazards > 0) reasons.push(`${openHazards}处待销隐患`)

  return {
    level,
    key: meta.key,
    label: meta.label,
    short: meta.short,
    color: meta.color,
    openCount: openEvents.length,
    overdueCount: overdueEvents.length,
    nearDueCount: nearDueEvents.length,
    patrolAlertCount: patrolAlerts.length,
    openHazards,
    chip,
    reason: reasons.length ? reasons.join(' · ') : '无在办超时与滞留告警'
  }
}
