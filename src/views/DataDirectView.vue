<script setup>
import { ref, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ClipboardList, Table2, FileOutput, SlidersHorizontal,
  Lock, ShieldAlert, Plus, Upload, Download, CheckCircle2, Trash2, Bell, Pause, Play,
  GitCompare, History, AlertTriangle, ArrowRight, RotateCcw,
  Maximize2, X
} from 'lucide-vue-next'
import AppShell from '../components/AppShell.vue'
import AppSelect from '../components/AppSelect.vue'
import NativeDrawer from '../components/NativeDrawer.vue'
import {
  store, COMMUNITIES, getCurrentRole, getEffectiveCommunity, getVisibleCommunities,
  addAuditLog, showToast, nowStr, recalculateLedgerRecord
} from '../store/appStore'
import {
  validateIdCard, validatePhone, maskValue, isSensitiveCollisionQuery, evaluateFormula
} from '../utils/validators'
import { exportRealCsv, exportMultiSheetExcel } from '../utils/exportFile'
import { buildScenePhoto } from '../utils/sampleImages'

const route = useRoute()
const router = useRouter()
const role = computed(() => getCurrentRole())
const scope = computed(() => getEffectiveCommunity())
const dd = store.dataDirect

// ==================== 四页闭环导航（兼容旧 query 参数平滑映射） ====================
const TAB_ALIAS_MAP = {
  tasks: 'tasks',
  overview: 'tasks',
  fill: 'tasks',
  ledger: 'ledger',
  verify: 'ledger',
  query: 'ledger',
  report: 'report',
  config: 'config',
  model: 'config'
}

function resolveDataDirectTab(t) {
  return TAB_ALIAS_MAP[String(t || 'tasks')] || 'tasks'
}

const activeTab = ref(resolveDataDirectTab(route.query.tab))
const verifyDrawerOpen = ref(String(route.query.tab || '') === 'verify')

watch(() => route.query.tab, (t) => {
  const raw = String(t || '')
  const next = resolveDataDirectTab(raw)
  if (activeTab.value !== next) activeTab.value = next
  if (raw === 'verify') verifyDrawerOpen.value = true
})

watch(activeTab, (tab) => {
  if (route.path !== '/data-direct') return
  const next = resolveDataDirectTab(tab)
  if (String(route.query.tab || '') !== next) {
    router.replace({ path: '/data-direct', query: { ...route.query, tab: next } })
  }
})

// ==================== 全局口径与核心指标 ====================
function filterVisibleRecords(ledgerId = '') {
  return dd.records.filter((r) => {
    if (r.deleted) return false
    if (ledgerId && r.ledgerId !== ledgerId) return false
    if (role.value.rowIsolationOnlySelf && r.createdBy !== role.value.userName) return false
    if (!role.value.rowIsolationOnlySelf && scope.value !== '全街道' && r.community !== scope.value) return false
    return true
  })
}

const allVisibleRecords = computed(() => filterVisibleRecords())
const activeTasksCount = computed(() => dd.tasks.filter((t) => !t.expiredLocked && !t.paused).length)

const scopedVerifyItems = computed(() =>
  dd.verifyBatch.items.filter((it) => scope.value === '全街道' || it.community === scope.value)
)
const pendingVerifyCount = computed(() => {
  if (dd.verifyBatch.committed) return 0
  return scopedVerifyItems.value.filter((it) => !it.returned).length
})

const mergedRatioPct = computed(() => {
  const list = allVisibleRecords.value
  if (!list.length) return 78
  const merged = list.filter((r) => (r.mergedTasksCount || 1) >= 2).length
  return Math.min(92, Math.max(65, Math.round(62 + (merged / list.length) * 30)))
})

function getLedgerById(id) {
  return dd.ledgers.find((l) => l.id === id) || dd.ledgers[0]
}

// ==================== Tab 1: 采集任务与填报 ====================
const selectedTaskId = ref(
  (route.query.taskId && dd.tasks.some((t) => t.id === String(route.query.taskId)))
    ? String(route.query.taskId)
    : (dd.tasks[0]?.id || '')
)
watch(() => route.query.taskId, (tid) => {
  if (tid && dd.tasks.some((t) => t.id === String(tid))) {
    selectedTaskId.value = String(tid)
  }
})
const activeTask = computed(() => dd.tasks.find((t) => t.id === selectedTaskId.value) || dd.tasks[0])
const activeTaskLedger = computed(() => getLedgerById(activeTask.value?.ledgerId))
const isTaskWritable = computed(() => Boolean(activeTask.value && !activeTask.value.expiredLocked && !activeTask.value.paused))

const taskLedgerRecords = computed(() => filterVisibleRecords(activeTaskLedger.value?.id))
const fillMode = ref(activeTask.value?.mode === 'incremental' ? 'incremental' : 'single') // incremental | single | batch | import

watch(
  () => activeTask.value?.id,
  () => {
    if (activeTask.value?.mode === 'incremental') {
      fillMode.value = 'incremental'
    } else if (fillMode.value === 'incremental') {
      fillMode.value = 'single'
    }
    syncCustomFieldDrafts()
  }
)

function togglePauseTask(tk) {
  tk.paused = !tk.paused
  addAuditLog(`${tk.paused ? '暂停' : '恢复'}采集任务「${tk.name}」`, '任务状态变更')
  showToast(tk.paused ? '任务已暂停，右侧填报提交已实时锁定' : '任务已恢复采集，可继续填报')
}

function appendAssignee(tk) {
  const next = COMMUNITIES.find((c) => !tk.assignees.includes(c.name))
  if (!next) {
    showToast(`已覆盖全街道 ${COMMUNITIES.length} 个社区`)
    return
  }
  tk.assignees.push(next.name)
  tk.totalTarget += 3
  addAuditLog(`向采集任务「${tk.name}」追加填报社区：${next.name}`, '范围扩展')
  showToast(`已追加「${next.name}」，原有社区已采数据完整保留`)
}

function appendFieldToTask(tk) {
  const ledger = getLedgerById(tk.ledgerId)
  const candidate = ledger?.id === 'lg-ent' ? 'promiseFile' : 'extraNote'
  if (!tk.fieldKeys.includes(candidate)) {
    tk.fieldKeys.push(candidate)
    if (ledger && !ledger.fields.some((f) => f.key === candidate)) {
      ledger.fields.push({
        key: candidate,
        label: candidate === 'promiseFile' ? '安全承诺书附件' : '补充走访说明',
        type: candidate === 'promiseFile' ? 'attachment' : 'text',
        block: 'extra',
        blockName: '任务追加字段',
        prefill: 'none'
      })
    }
    addAuditLog(`向采集任务「${tk.name}」追加采集字段「${candidate === 'promiseFile' ? '安全承诺书附件' : '补充走访说明'}」`, '字段追加')
    showToast(`已追加字段并在右侧填报表单实时生效，历史数据不受影响`)
  } else {
    showToast('当前任务已包含该补充字段')
  }
}

function sendTaskRemind(tk) {
  tk.remindedAt = nowStr()
  addAuditLog(`向「${tk.name}」未完成社区发送待办催办提醒`, '催办提醒')
  showToast('已向未完成填报社区发送待办提醒')
}

// 1A. 增量补填（市监所等接力补采任务）
const incTargetUid = ref('')
const incForm = ref({
  foodLicense: '有效期内',
  healthCerts: 6,
  coldChain: ['冷链台账齐全', '进货票据规范'],
  promiseFile: '食品安全自查承诺书.pdf'
})

watch(
  taskLedgerRecords,
  (list) => {
    if (!list.length) {
      incTargetUid.value = ''
    } else if (!list.some((r) => r.uid === incTargetUid.value)) {
      const pending = list.find((r) => !r.values.foodLicense)
      incTargetUid.value = (pending || list[0]).uid
    }
  },
  { immediate: true }
)

const incTargetRecord = computed(() =>
  taskLedgerRecords.value.find((r) => r.uid === incTargetUid.value) || null
)

function toggleColdChainItem(item) {
  const idx = incForm.value.coldChain.indexOf(item)
  if (idx >= 0) incForm.value.coldChain.splice(idx, 1)
  else incForm.value.coldChain.push(item)
}

function submitIncrementalMerge() {
  if (!isTaskWritable.value) {
    showToast('当前任务已暂停或已过截止时间，禁止提交')
    return
  }
  const rec = incTargetRecord.value
  if (!rec) {
    showToast('当前权限范围内暂无可补填的主体记录')
    return
  }
  const changes = []
  if (rec.values.foodLicense !== incForm.value.foodLicense) {
    changes.push({ field: '食品经营许可', oldVal: rec.values.foodLicense || '空', newVal: incForm.value.foodLicense })
  }
  const nextCerts = Math.max(0, Number(incForm.value.healthCerts) || 0)
  if (String(rec.values.healthCerts) !== String(nextCerts)) {
    changes.push({ field: '持健康证人数', oldVal: rec.values.healthCerts === '' ? '空' : String(rec.values.healthCerts), newVal: String(nextCerts) })
  }
  rec.values.foodLicense = incForm.value.foodLicense
  rec.values.healthCerts = nextCerts
  rec.values.coldChain = [...incForm.value.coldChain]
  if (activeTask.value.fieldKeys.includes('promiseFile') && incForm.value.promiseFile.trim()) {
    rec.values.promiseFile = incForm.value.promiseFile.trim()
    changes.push({ field: '安全承诺书附件', oldVal: '空', newVal: rec.values.promiseFile })
  }
  rec.values.reporter = role.value.userName
  rec.values.reportTime = nowStr()
  rec.mergedTasksCount = Math.max(2, (rec.mergedTasksCount || 1) + 1)
  rec.history.unshift({
    time: nowStr(),
    operator: role.value.userName,
    action: '跨科室增量归并',
    taskName: activeTask.value.name,
    changes: changes.length ? changes : [{ field: '增量复核', oldVal: '原值', newVal: '核对无变更' }]
  })
  if (activeTask.value.doneCount < activeTask.value.totalTarget) activeTask.value.doneCount += 1
  pulsedUid.value = rec.uid
  setTimeout(() => { pulsedUid.value = '' }, 3200)
  addAuditLog(`按主键「${rec.values.creditCode}」增量归并「${rec.values.shopName}」市监字段`, '同行归并')
  showToast(`已按主键归并至「${rec.values.shopName}」同一行，应急消防历史列完好保留`)
}

// 1B. 单条表单填报（自适应企业表 / 长者关怀表 / 向导自定义宽表）
const defaultComm = computed(() => (scope.value !== '全街道' ? scope.value : '德馨社区'))
const selectableCommunities = computed(() =>
  scope.value !== '全街道' ? [scope.value] : COMMUNITIES.map((c) => c.name)
)

const entSingleForm = ref({
  creditCode: '91371400MA3CH0999A',
  shopName: '利民便民烘焙坊',
  community: defaultComm.value,
  ownerName: '周晓明',
  idCard: '371402198804152815',
  phone: '13853418820',
  requiredExt: 4,
  actualExt: 3,
  gasAlarm: '已加装并通过测试',
  foodLicense: '有效期内',
  healthCerts: 4,
  promiseFile: ''
})

const careSingleForm = ref({
  elderName: '赵福生（83岁）',
  community: defaultComm.value,
  idCard: '371402194305192014',
  phone: '13853429915',
  visitDate: nowStr(),
  healthStatus: '平稳良好'
})

const customSingleForm = ref({})
const singleErrors = ref({ idCard: '', phone: '' })

const activeLedgerExtraFields = computed(() => {
  const ledger = activeTaskLedger.value
  if (!ledger) return []
  const builtInEnt = new Set(['creditCode', 'shopName', 'community', 'ownerName', 'idCard', 'phone', 'requiredExt', 'actualExt', 'extGap', 'gasAlarm', 'foodLicense', 'healthCerts', 'coldChain', 'sitePhoto', 'promiseFile', 'cycleDate', 'reporter', 'reportTime'])
  const builtInCare = new Set(['elderName', 'community', 'idCard', 'phone', 'visitDate', 'healthStatus'])
  return ledger.fields.filter((f) => {
    if (f.locked || f.type === 'formula') return false
    if (ledger.id === 'lg-ent') return !builtInEnt.has(f.key)
    if (ledger.id === 'lg-care') return !builtInCare.has(f.key)
    return true
  })
})

function syncCustomFieldDrafts() {
  const next = {}
  activeLedgerExtraFields.value.forEach((f) => {
    next[f.key] = customSingleForm.value[f.key] ?? (f.type === 'select' && f.options?.length ? f.options[0] : '')
  })
  customSingleForm.value = next
}
syncCustomFieldDrafts()

function submitSingleRecord() {
  if (!isTaskWritable.value) {
    showToast('当前任务已暂停或已截止锁定，无法提交')
    return
  }
  const ledger = activeTaskLedger.value
  const stamp = nowStr()

  if (ledger.id === 'lg-ent') {
    const idRes = validateIdCard(entSingleForm.value.idCard)
    const phRes = validatePhone(entSingleForm.value.phone)
    singleErrors.value = { idCard: idRes.message, phone: phRes.message }
    if (!idRes.valid || !phRes.valid) {
      showToast('表单存在格式校验错误，请修正标红项后再提交')
      return
    }
    const payload = {
      ...entSingleForm.value,
      ...customSingleForm.value,
      cycleDate: stamp.slice(0, 10),
      reporter: role.value.userName,
      reportTime: stamp
    }
    const calcValues = recalculateLedgerRecord(ledger, payload)
    const existing = dd.records.find((r) => !r.deleted && r.ledgerId === 'lg-ent' && r.values.creditCode === entSingleForm.value.creditCode)
    if (existing) {
      Object.assign(existing.values, calcValues)
      existing.mergedTasksCount = (existing.mergedTasksCount || 1) + 1
      existing.history.unshift({
        time: stamp,
        operator: role.value.userName,
        action: '主键命中自动归并更新',
        taskName: activeTask.value.name,
        changes: [{ field: '主体验证更新', oldVal: '存量行', newVal: `${calcValues.shopName}（缺口 ${calcValues.extGap}）` }]
      })
      pulsedUid.value = existing.uid
      showToast('命中同一业务主键，已自动归并更新存量记录行')
    } else {
      const uid = 'UID-ENT-' + Date.now()
      dd.records.unshift({
        uid,
        ledgerId: 'lg-ent',
        createdBy: role.value.userName,
        community: entSingleForm.value.community,
        period: activeTask.value.currentPeriod,
        mergedTasksCount: 1,
        deleted: false,
        values: calcValues,
        history: [{ time: stamp, operator: role.value.userName, action: '单条表单采集入库', taskName: activeTask.value.name, changes: [{ field: '新建主体', oldVal: '空', newVal: entSingleForm.value.shopName }] }]
      })
      pulsedUid.value = uid
      showToast('单条填报校验通过并写入综合宽表')
    }
    if (activeTask.value.doneCount < activeTask.value.totalTarget) activeTask.value.doneCount += 1
    addAuditLog(`在任务「${activeTask.value.name}」提交「${entSingleForm.value.shopName}」`, '单条入库')
    return
  }

  if (ledger.id === 'lg-care') {
    const idRes = validateIdCard(careSingleForm.value.idCard)
    const phRes = validatePhone(careSingleForm.value.phone)
    singleErrors.value = { idCard: idRes.message, phone: phRes.message }
    if (!idRes.valid || !phRes.valid) {
      showToast('身份证号或紧急联系人手机号校验不通过，请修正')
      return
    }
    const vals = {
      ...careSingleForm.value,
      ...customSingleForm.value,
      reporter: role.value.userName,
      reportTime: stamp
    }
    const existing = dd.records.find(
      (r) => !r.deleted && r.ledgerId === 'lg-care' && r.community === vals.community && r.values.idCard === vals.idCard
    )
    if (existing) {
      Object.assign(existing.values, vals)
      existing.mergedTasksCount = (existing.mergedTasksCount || 1) + 1
      existing.history.unshift({
        time: stamp,
        operator: role.value.userName,
        action: '组合主键归并更新关怀档案',
        taskName: activeTask.value.name,
        changes: [{ field: '本月健康状况', oldVal: '上期', newVal: vals.healthStatus }]
      })
      pulsedUid.value = existing.uid
      showToast('命中同一长者组合主键，已更新本月关怀记录')
    } else {
      const uid = 'UID-CARE-' + Date.now()
      dd.records.unshift({
        uid,
        ledgerId: 'lg-care',
        createdBy: role.value.userName,
        community: vals.community,
        period: activeTask.value.currentPeriod,
        mergedTasksCount: 1,
        deleted: false,
        values: vals,
        history: [{ time: stamp, operator: role.value.userName, action: '月度入户走访采集', taskName: activeTask.value.name, changes: [{ field: '建档走访', oldVal: '空', newVal: `${vals.elderName} · ${vals.healthStatus}` }] }]
      })
      pulsedUid.value = uid
      showToast('独居长者关怀记录已写入宽表')
    }
    if (activeTask.value.doneCount < activeTask.value.totalTarget) activeTask.value.doneCount += 1
    addAuditLog(`在任务「${activeTask.value.name}」录入独居长者关怀记录`, '单条入库')
    return
  }

  // 向导新建的自定义宽表
  const vals = {
    ...customSingleForm.value,
    community: customSingleForm.value.community || defaultComm.value,
    reporter: role.value.userName,
    reportTime: stamp
  }
  const uid = 'UID-CUS-' + Date.now()
  dd.records.unshift({
    uid,
    ledgerId: ledger.id,
    createdBy: role.value.userName,
    community: vals.community,
    period: activeTask.value.currentPeriod,
    mergedTasksCount: 1,
    deleted: false,
    values: vals,
    history: [{ time: stamp, operator: role.value.userName, action: '自定义宽表单条采集', taskName: activeTask.value.name, changes: [{ field: '新建记录', oldVal: '空', newVal: Object.values(vals)[0] || '已入库' }] }]
  })
  pulsedUid.value = uid
  if (activeTask.value.doneCount < activeTask.value.totalTarget) activeTask.value.doneCount += 1
  addAuditLog(`向自定义宽表「${ledger.name}」写入 1 条记录`, '单条入库')
  showToast(`已成功写入「${ledger.name}」`)
}

// 1C. 在线表格批量录入（严格按当前辖区范围加载存量行 + 新增草稿行，绝不跨社区越权展示）
const batchModalOpen = ref(false)

function openBatchModal() {
  if (!isTaskWritable.value) {
    showToast('当前任务已暂停或已截止锁定，暂不可批量编辑')
    return
  }
  batchModalOpen.value = true
}

function buildBatchRowsForScope() {
  const scopedEnts = filterVisibleRecords('lg-ent').slice(0, scope.value === '全街道' ? 4 : 8)
  if (scopedEnts.length) {
    return scopedEnts.map((r) => ({
      creditCode: r.values.creditCode,
      shopName: r.values.shopName,
      community: r.community,
      phone: r.values.phone,
      requiredExt: Number(r.values.requiredExt ?? 4),
      actualExt: Number(r.values.actualExt ?? 4),
      gasAlarm: r.values.gasAlarm || '已加装并通过测试',
      foodLicense: r.values.foodLicense || '有效期内'
    }))
  }
  const cName = defaultComm.value
  return [
    {
      creditCode: `91371400MA3${Date.now().toString(36).slice(-4).toUpperCase()}01A`,
      shopName: `${cName.replace('社区', '')}便民服务店`,
      community: cName,
      phone: '13853411122',
      requiredExt: 4,
      actualExt: 3,
      gasAlarm: '已加装并通过测试',
      foodLicense: '有效期内'
    }
  ]
}

const batchGridRows = ref(buildBatchRowsForScope())

watch(
  () => [scope.value, role.value.id],
  () => {
    entSingleForm.value.community = defaultComm.value
    careSingleForm.value.community = defaultComm.value
    batchGridRows.value = buildBatchRowsForScope()
  }
)

function addBatchDraftRow() {
  const seq = batchGridRows.value.length + 1
  batchGridRows.value.push({
    creditCode: `91371400MA3NEW${String(seq).padStart(3, '0')}A`,
    shopName: '',
    community: defaultComm.value,
    phone: '',
    requiredExt: 4,
    actualExt: 4,
    gasAlarm: '已加装并通过测试',
    foodLicense: '有效期内'
  })
}

function removeBatchDraftRow(idx) {
  if (batchGridRows.value.length <= 1) {
    showToast('至少保留 1 行填报记录')
    return
  }
  batchGridRows.value.splice(idx, 1)
}

function commitBatchGrid() {
  if (!isTaskWritable.value) {
    showToast('当前任务已暂停或已锁定，无法批量提交')
    return
  }
  const validRows = batchGridRows.value.filter((row) => row.shopName?.trim() && validatePhone(row.phone).valid)
  if (validRows.length < batchGridRows.value.length) {
    showToast('批量表中存在空商铺名或无效手机号，请修正后再提交')
    return
  }
  if (scope.value !== '全街道' && validRows.some((row) => row.community !== scope.value)) {
    showToast(`当前辖区限定为「${scope.value}」，不可跨社区提交记录`)
    return
  }
  const entLedger = getLedgerById('lg-ent')
  const stamp = nowStr()
  validRows.forEach((row) => {
    const existing = dd.records.find((r) => !r.deleted && r.ledgerId === 'lg-ent' && r.values.creditCode === row.creditCode)
    const basePrev = existing ? existing.values : {}
    const vals = recalculateLedgerRecord(entLedger, {
      ownerName: basePrev.ownerName || '社区核录负责人',
      idCard: basePrev.idCard || '371402198501012815',
      gasAlarm: basePrev.gasAlarm || '不涉燃气',
      foodLicense: basePrev.foodLicense ?? '',
      healthCerts: basePrev.healthCerts ?? '',
      ...row,
      cycleDate: stamp.slice(0, 10),
      reporter: role.value.userName,
      reportTime: stamp
    })
    if (existing) {
      Object.assign(existing.values, vals)
      existing.community = row.community
      existing.mergedTasksCount = (existing.mergedTasksCount || 1) + 1
      existing.history.unshift({
        time: stamp,
        operator: role.value.userName,
        action: '在线表格批量核修更新',
        taskName: activeTask.value.name,
        changes: [{ field: '消防配备核修', oldVal: `${basePrev.requiredExt ?? '-'}/${basePrev.actualExt ?? '-'}`, newVal: `${vals.requiredExt}/${vals.actualExt}（缺口 ${vals.extGap}）` }]
      })
    } else {
      dd.records.unshift({
        uid: 'UID-BATCH-' + Math.random().toString(36).slice(2, 7),
        ledgerId: 'lg-ent',
        createdBy: role.value.userName,
        community: row.community,
        period: activeTask.value.currentPeriod,
        mergedTasksCount: 1,
        deleted: false,
        values: vals,
        history: [{ time: stamp, operator: role.value.userName, action: '在线表格批量录入', taskName: activeTask.value.name, changes: [{ field: '批量入库', oldVal: '空', newVal: row.shopName }] }]
      })
    }
  })
  activeTask.value.doneCount = Math.min(activeTask.value.totalTarget, activeTask.value.doneCount + validRows.length)
  batchModalOpen.value = false
  addAuditLog(`在线表格批量核录 ${validRows.length} 条商铺记录（辖区：${scope.value}）`, '批量入库')
  showToast(`已按当前辖区「${scope.value}」批量校验并写入 ${validRows.length} 条记录`)
}

// 1D. 模板下载 & 批量导入行级错行诊断
const importDiag = ref({
  loaded: false,
  fileName: '',
  passed: 9,
  errors: [
    { rowNo: 4, shopName: '老味面馆', colName: '法人身份证号', value: '371402198506123319', reason: '第 18 位校验码不符（应为 1）', fixedValue: '371402198506123311', fixed: false },
    { rowNo: 7, shopName: '锦绣文具店', colName: '联系电话', value: '138534920', reason: '手机号位数不足 11 位', fixedValue: '13853492018', fixed: false },
    { rowNo: 11, shopName: '星光托管班', colName: '实配灭火器(具)', value: '-2', reason: '数值须在 0 至 500 之间', fixedValue: '4', fixed: false }
  ]
})

function downloadStandardTemplate() {
  const ledger = activeTaskLedger.value
  const cols = ledger.fields.filter((f) => !f.locked && f.type !== 'formula').map((f) => f.label)
  const sampleRow = ledger.id === 'lg-ent'
    ? ['91371400MA3DEMO01X', '示例便民超市', defaultComm.value, '张三', '371402198506123311', '13853492018', '4', '4', '已加装并通过测试', '有效期内', '3', '进货票据规范', '', '']
    : ledger.id === 'lg-care'
      ? ['张某某（82岁）', defaultComm.value, '371402194403121822', '13853416601', nowStr(), '平稳良好']
      : cols.map(() => '示例填报值')
  exportRealCsv(`${ledger.name}_标准导入模板`, cols, [sampleRow.slice(0, cols.length)])
  showToast(`已下载《${ledger.name}_标准导入模板.csv》`)
}

function loadSampleImportBatch() {
  if (!isTaskWritable.value) {
    showToast('当前任务已暂停或已截止锁定')
    return
  }
  importDiag.value.loaded = true
  importDiag.value.fileName = '11月九小场所批量排查汇总表.xlsx'
  showToast('已完成 12 行预检：9 行校验通过，精准拦截 3 行格式异常')
}

function exportOnlyErrorRows() {
  const pending = importDiag.value.errors.filter((e) => !e.fixed)
  if (!pending.length) {
    showToast('当前无待返修的异常行')
    return
  }
  exportRealCsv(
    '数据直达导入错行返修表',
    ['原表行号', '商铺名称', '出错列名', '原错误值', '错误原因与修正指引'],
    pending.map((e) => [e.rowNo, e.shopName, e.colName, e.value, e.reason])
  )
  showToast(`已导出 ${pending.length} 条错误行（附逐行修正指引）`)
}

function fixAllImportErrors() {
  if (!isTaskWritable.value) {
    showToast('当前任务已暂停或已锁定')
    return
  }
  const pending = importDiag.value.errors.filter((e) => !e.fixed)
  if (!pending.length) {
    showToast('当前异常行已全部修正入库')
    return
  }
  const entLedger = getLedgerById('lg-ent')
  const stamp = nowStr()
  importDiag.value.errors.forEach((e, idx) => {
    if (e.fixed) return
    let finalVal = e.fixedValue
    if (idx === 0 && validateIdCard(e.value).valid) finalVal = String(e.value).trim().toUpperCase()
    else if (idx === 1 && validatePhone(e.value).valid) finalVal = String(e.value).trim()
    else if (idx === 2) {
      const n = Number(e.value)
      if (Number.isFinite(n) && n >= 0 && n <= 500) finalVal = String(n)
    }
    e.value = finalVal
    e.fixed = true
    const code = `91371400MA3IMP00${idx + 1}X`
    if (!dd.records.some((r) => !r.deleted && r.values.creditCode === code)) {
      const vals = recalculateLedgerRecord(entLedger, {
        creditCode: code,
        shopName: e.shopName,
        community: defaultComm.value,
        ownerName: '模板导入负责人',
        idCard: idx === 0 ? finalVal : '371402198506123311',
        phone: idx === 1 ? finalVal : '13853492018',
        requiredExt: 4,
        actualExt: idx === 2 ? Number(finalVal) : 4,
        gasAlarm: '已加装并通过测试',
        foodLicense: '有效期内',
        healthCerts: 2,
        cycleDate: stamp.slice(0, 10),
        reporter: role.value.userName,
        reportTime: stamp
      })
      dd.records.unshift({
        uid: 'UID-IMP-' + Date.now() + '-' + idx,
        ledgerId: 'lg-ent',
        createdBy: role.value.userName,
        community: vals.community,
        period: activeTask.value.currentPeriod,
        mergedTasksCount: 1,
        deleted: false,
        values: vals,
        history: [{ time: stamp, operator: role.value.userName, action: '模板导入修正入库', taskName: activeTask.value.name, changes: [{ field: e.colName, oldVal: '异常值', newVal: finalVal }] }]
      })
    }
  })
  importDiag.value.passed = 12
  activeTask.value.doneCount = Math.min(activeTask.value.totalTarget, activeTask.value.doneCount + pending.length)
  addAuditLog(`模板导入在线修正 ${pending.length} 条异常记录并写入综合宽表`, '修正入库')
  showToast(`${pending.length} 处异常行已在线修正并全部写入综合宽表`)
}

// ==================== Tab 2: 综合宽表与核查 ====================
const activeLedgerId = ref(dd.ledgers[0]?.id || 'lg-ent')
const activeLedger = computed(() => getLedgerById(activeLedgerId.value))
const pulsedUid = ref('')
const queryKeyword = ref('')
const queryRiskOnly = ref(false)
const queryMinGap = ref('')
const queryHistoryRec = ref(null)

const collisionBlocked = computed(() => isSensitiveCollisionQuery(queryKeyword.value))

const ledgerRecords = computed(() => {
  if (collisionBlocked.value) return []
  return filterVisibleRecords(activeLedger.value?.id).filter((r) => {
    if (activeLedger.value?.id === 'lg-ent') {
      if (queryRiskOnly.value && !(Number(r.values.extGap) > 0 || r.values.gasAlarm === '未安装')) return false
      if (queryMinGap.value !== '' && Number(r.values.extGap) < Number(queryMinGap.value)) return false
    } else if (activeLedger.value?.id === 'lg-care') {
      if (queryRiskOnly.value && r.values.healthStatus === '平稳良好') return false
    }
    if (queryKeyword.value.trim()) {
      const q = queryKeyword.value.trim()
      const text = activeLedger.value?.id === 'lg-ent'
        ? `${r.values.shopName}${r.community}${r.values.ownerName}${r.values.creditCode}`
        : activeLedger.value?.id === 'lg-care'
          ? `${r.values.elderName}${r.community}${r.values.healthStatus}`
          : `${r.community}${Object.values(r.values || {}).join('')}`
      if (!text.includes(q)) return false
    }
    return true
  })
})

function hasEntRisk(rec) {
  return Number(rec.values.extGap) > 0 || rec.values.gasAlarm === '未安装'
}

// 打通数据直达 → 网格治理中心（高风险商铺一键转派公共安全隐患工单）
function transferRecordToSafetyEvent(rec) {
  if (rec.transferredEventId) {
    router.push({ path: '/grid', query: { tab: 'triage', eventId: rec.transferredEventId } })
    return
  }
  const commObj = COMMUNITIES.find((c) => c.name === rec.community) || COMMUNITIES[0]
  const stamp = nowStr()
  const issues = []
  if (Number(rec.values.extGap) > 0) issues.push(`灭火器缺口 ${rec.values.extGap} 具`)
  if (rec.values.gasAlarm === '未安装') issues.push('未安装独立式燃气报警器')
  const evId = 'ev-dd-' + Date.now()
  const title = `${rec.community}「${rec.values.shopName}」${issues.join('、')}安全隐患整改`
  store.events.unshift({
    id: evId,
    title,
    category: '公共安全隐患排查',
    subType: '消防安全隐患',
    recordType: 'issue',
    extraData: null,
    community: rec.community,
    grid: '商圈网格',
    address: `${rec.community} · ${rec.values.shopName}`,
    lat: +(commObj.center[0] + (Math.random() - 0.5) * 0.0018).toFixed(5),
    lng: +(commObj.center[1] + (Math.random() - 0.5) * 0.0018).toFixed(5),
    reporter: `${role.value.userName}（数据直达转派）`,
    owner: '街道应急办 + 社区消防专干',
    stage: '待受理',
    source: '数据直达筛查',
    hotlineNo: '',
    handleMode: '上报协调',
    escalateTo: '街道应急办 + 社区消防专干',
    ccLeaders: [`${commObj.lead}（${rec.community}书记）`, '王海峰（街道安全生产分管领导）'],
    urgency: '紧急',
    deadlineHours: 24,
    elapsedHours: 0.1,
    createdAt: stamp,
    description: `由「数据直达 · 企业综合宽表」核查自动转派：${rec.values.shopName}（统一社会信用代码 ${rec.values.creditCode}）存在${issues.join('及')}问题，请按消防安全隐患限期销号。`,
    beforePhoto: buildScenePhoto({ scene: 'before', title, location: `${rec.community} · ${rec.values.shopName}`, time: stamp, person: role.value.userName }),
    afterPhoto: '',
    returned: false,
    returnReason: '',
    reminded: false,
    history: [
      {
        node: '数据直达筛查转派隐患工单',
        operator: role.value.userName,
        detail: `宽表比对发现${issues.join('、')}，已自动转入网格治理中心按责分拨销号`,
        time: stamp
      }
    ]
  })
  rec.transferredEventId = evId
  rec.history.unshift({
    time: stamp,
    operator: role.value.userName,
    action: '高风险项转派网格隐患工单',
    taskName: '数据直达 → 网格治理中心联动',
    changes: [{ field: '整改工单号', oldVal: '未转派', newVal: evId }]
  })
  addAuditLog(`将宽表高风险商铺「${rec.values.shopName}」转派为网格安全隐患工单（${evId}）`, '隐患转派')
  showToast(`已生成安全隐患工单并推送至网格治理中心与驾驶舱！再次点击按钮可直达办理`)
}

function jumpToLedgerRow(ledgerId, uid) {
  activeLedgerId.value = ledgerId || 'lg-ent'
  activeTab.value = 'ledger'
  if (uid) {
    pulsedUid.value = uid
    setTimeout(() => { pulsedUid.value = '' }, 3200)
  }
}

function exportActiveLedgerCsv() {
  const ledger = activeLedger.value
  if (ledger.id === 'lg-ent') {
    exportRealCsv(
      `数据直达_企业宽表_${role.value.name}`,
      ['主体名称', '统一社会信用代码', '所属社区', '负责人', '脱敏手机号', '应配/实配灭火器', '缺口(公式)', '燃气报警器', '食品许可', '健康证人数'],
      ledgerRecords.value.map((r) => [
        r.values.shopName,
        r.values.creditCode,
        r.community,
        r.values.ownerName,
        maskValue('phone', r.values.phone),
        `${r.values.requiredExt}/${r.values.actualExt}`,
        r.values.extGap,
        r.values.gasAlarm,
        r.values.foodLicense || '待补充',
        r.values.healthCerts === '' ? '-' : r.values.healthCerts
      ])
    )
  } else if (ledger.id === 'lg-care') {
    exportRealCsv(
      `数据直达_独居长者关怀表_${role.value.name}`,
      ['长者姓名', '所属社区', '脱敏身份证', '脱敏紧急电话', '入户探访时间', '本月健康状况'],
      ledgerRecords.value.map((r) => [
        r.values.elderName,
        r.community,
        maskValue('idcard', r.values.idCard),
        maskValue('phone', r.values.phone),
        r.values.visitDate,
        r.values.healthStatus
      ])
    )
  } else {
    const cols = ledger.fields.map((f) => f.label)
    exportRealCsv(
      `数据直达_${ledger.name}`,
      cols,
      ledgerRecords.value.map((r) => ledger.fields.map((f) => f.masked ? maskValue(f.type, r.values[f.key]) : (r.values[f.key] ?? '')))
    )
  }
  addAuditLog(`受控导出「${ledger.name}」明细 ${ledgerRecords.value.length} 条（脱敏规则生效）`, '受控导出')
  showToast(`已受控导出 ${ledgerRecords.value.length} 条脱敏明细`)
}

// 存量复合核查（红绿比对回写 + 退回重核）
function returnVerifyItem(item) {
  item.returned = true
  item.selected = false
  addAuditLog(`退回存量核查项「${item.shopName}」至${item.community}重新核实`, '核查退回')
  showToast(`已将「${item.shopName}」退回 ${item.community} 网格员重新核实`)
}

function commitVerifyBatch() {
  const batch = dd.verifyBatch
  if (batch.committed) return
  const entLedger = getLedgerById('lg-ent')
  let updatedCnt = 0
  let deletedCnt = 0
  scopedVerifyItems.value.forEach((item) => {
    if (!item.selected || item.returned) return
    const target = dd.records.find((r) => r.uid === item.uid)
    if (!target) return
    if (item.op === '标记删除') {
      if (role.value.canDeleteLedgerRow && item.confirmedDelete) {
        target.deleted = true
        target.deletedReason = item.reason
        target.history.unshift({
          time: nowStr(),
          operator: role.value.userName,
          action: '存量核查·授权清理无效记录',
          taskName: batch.title,
          changes: [{ field: '记录状态', oldVal: '在库有效', newVal: `已清理（${item.reason}）` }]
        })
        deletedCnt++
      }
    } else {
      item.changes.forEach((ch) => {
        if (!ch.isFormula) target.values[ch.key] = ch.newVal
      })
      Object.assign(target.values, recalculateLedgerRecord(entLedger, target.values))
      target.history.unshift({
        time: nowStr(),
        operator: role.value.userName,
        action: '存量核查·红绿比对回写',
        taskName: batch.title,
        changes: item.changes.map((c) => ({ field: c.label, oldVal: String(c.oldVal), newVal: String(c.newVal) }))
      })
      updatedCnt++
    }
  })
  batch.committed = true
  verifyDrawerOpen.value = false
  addAuditLog(`完成存量核查批次「${batch.title}」回写（修订 ${updatedCnt} 条、清理 ${deletedCnt} 条）`, '核查回写')
  showToast(`已回写 ${updatedCnt} 条修订、清理 ${deletedCnt} 条停业记录，字段级履历已同步落库`)
}

// ==================== Tab 3: 汇总报表与导出（3 个工作表全量真实预览） ====================
const activeReportId = ref(dd.reports[0]?.id || 'rpt-1')
const activeReport = computed(() => dd.reports.find((r) => r.id === activeReportId.value) || dd.reports[0])
const previewSheetIdx = ref(0)

watch(activeReportId, () => {
  previewSheetIdx.value = 0
})

const reportLedger = computed(() => getLedgerById(activeReport.value?.ledgerId))
const reportVisibleRecords = computed(() => filterVisibleRecords(reportLedger.value?.id))

const reportSummaryRows = computed(() => {
  const recs = reportVisibleRecords.value
  const comms = getVisibleCommunities()
  if (reportLedger.value?.id === 'lg-care') {
    return comms.map((c) => {
      const list = recs.filter((r) => r.community === c.name)
      const needCare = list.filter((r) => r.values.healthStatus !== '平稳良好').length
      return {
        community: c.name,
        total: list.length,
        metricA: list.filter((r) => r.values.healthStatus === '平稳良好').length,
        metricB: needCare
      }
    }).filter((row) => row.total > 0 || scope.value === '全街道')
  }
  return comms.map((c) => {
    const list = recs.filter((r) => r.community === c.name)
    return {
      community: c.name,
      total: list.length,
      metricA: list.reduce((a, b) => a + Number(b.values.extGap || 0), 0),
      metricB: list.filter((b) => b.values.gasAlarm === '已加装并通过测试').length
    }
  }).filter((row) => row.total > 0 || scope.value === '全街道')
})

const reportDeletedRows = computed(() =>
  dd.records
    .filter((r) => r.deleted && r.ledgerId === reportLedger.value?.id)
    .map((r) => ({
      name: r.values.shopName || r.values.elderName || Object.values(r.values)[0] || r.uid,
      community: r.community,
      reason: r.deletedReason || '存量核查授权清理',
      time: r.history[0]?.time || ''
    }))
)

function exportRealMultiSheetReport() {
  const rpt = activeReport.value
  const ledger = reportLedger.value
  const visibleRows = reportVisibleRecords.value

  if (ledger.id === 'lg-care') {
    exportMultiSheetExcel(rpt.name, [
      {
        name: rpt.sheets[0]?.name || '独居长者关怀明细表',
        title: rpt.name,
        subtitle: `导出视角：${role.value.name} · 导出时间：${nowStr()} · 脱敏策略已生效`,
        startRow: rpt.startRow,
        startCol: rpt.startCol,
        groups: rpt.sheets[0]?.groups,
        headers: ['长者姓名', '所属社区', '脱敏身份证', '脱敏紧急电话', '入户探访时间', '本月健康状况'],
        rows: visibleRows.map((r) => [
          r.values.elderName,
          r.community,
          maskValue('idcard', r.values.idCard),
          maskValue('phone', r.values.phone),
          r.values.visitDate,
          r.values.healthStatus
        ])
      },
      {
        name: '分社区关怀统计汇总表',
        title: '分社区独居长者走访统计',
        startRow: 2,
        startCol: 1,
        headers: ['社区名称', '本月走访人数', '状态平稳人数', '需重点送药/陪护'],
        rows: reportSummaryRows.value.map((row) => [row.community, row.total, row.metricA, row.metricB])
      },
      {
        name: '本月标记清理记录清册',
        title: '授权清理无效记录清册',
        startRow: 2,
        startCol: 1,
        headers: ['原记录主体', '所属社区', '清理说明', '清理时间'],
        rows: reportDeletedRows.value.length
          ? reportDeletedRows.value.map((d) => [d.name, d.community, d.reason, d.time])
          : [['暂无已清理记录', '-', '-', '-']]
      }
    ])
  } else {
    const sheet1Rows = visibleRows.map((r) => [
      r.values.shopName || Object.values(r.values)[0] || '-',
      r.community,
      r.values.ownerName || '-',
      maskValue('phone', r.values.phone),
      r.values.requiredExt ?? '-',
      r.values.actualExt ?? '-',
      r.values.extGap ?? '-',
      r.values.gasAlarm || '-',
      r.values.foodLicense || '待补充',
      r.values.healthCerts === '' || r.values.healthCerts == null ? '-' : r.values.healthCerts
    ])
    exportMultiSheetExcel(rpt.name, [
      {
        name: rpt.sheets[0]?.name || '综合明细表',
        title: rpt.name,
        subtitle: `导出视角：${role.value.name} · 导出时间：${nowStr()} · 国密脱敏已生效`,
        startRow: rpt.startRow,
        startCol: rpt.startCol,
        groups: rpt.sheets[0]?.groups,
        headers: ['商铺名称', '所属社区', '负责人', '脱敏手机', '应配灭火器', '实配灭火器', '缺口(公式)', '燃气报警器', '食品许可', '健康证人数'],
        rows: sheet1Rows
      },
      {
        name: '分社区隐患整改汇总表',
        title: '分社区九小场所隐患汇总统计',
        startRow: 2,
        startCol: 1,
        headers: ['社区名称', '纳管样本数', '灭火器缺口合计', '已装报警器户数'],
        rows: reportSummaryRows.value.map((row) => [row.community, row.total, row.metricA, row.metricB])
      },
      {
        name: '本月标记清理记录清册',
        title: '授权清理无效存量记录清册',
        startRow: 2,
        startCol: 1,
        headers: ['原主体名称', '所属社区', '清理说明', '清理时间'],
        rows: reportDeletedRows.value.length
          ? reportDeletedRows.value.map((d) => [d.name, d.community, d.reason, d.time])
          : [['暂无已清理记录', '-', '-', '-']]
      }
    ])
  }
  addAuditLog(`导出多工作表合并表头报表「${rpt.name}」（3 个工作表）`, '标准导出')
  showToast(`已生成并导出《${rpt.name}.xls》（含 3 个真实工作表）`)
}

// ==================== Tab 4: 台账结构与权限（真实增删字段 + 可交互用户组授权） ====================
const configLedgerId = ref(dd.ledgers[0]?.id || 'lg-ent')
const configLedger = computed(() => getLedgerById(configLedgerId.value))
const newFieldForm = ref({
  label: '',
  blockName: '科室扩展区块',
  type: 'text',
  masked: false
})

const FIELD_TYPE_LABELS = {
  text: '文本',
  number: '数字',
  select: '下拉选择',
  radio: '单选',
  checkbox: '多选',
  idcard: '身份证号',
  phone: '手机号',
  name: '姓名',
  datetime: '日期时间',
  cycle_date: '周期日',
  formula: '自动公式',
  image: '图片',
  attachment: '附件',
  reporter: '填报人',
  report_time: '填报时间'
}

function shortBlockName(name) {
  return String(name || '基础区块').replace(/（[^）]*）/g, '').trim()
}

function addFieldToConfigLedger() {
  const label = newFieldForm.value.label.trim()
  if (!label) {
    showToast('请先输入新增字段名称')
    return
  }
  const key = 'ext_' + Date.now().toString(36)
  configLedger.value.fields.push({
    key,
    label,
    type: newFieldForm.value.type,
    block: 'custom',
    blockName: newFieldForm.value.blockName.trim() || '科室扩展区块',
    masked: newFieldForm.value.masked || ['idcard', 'phone'].includes(newFieldForm.value.type),
    prefill: 'none',
    removable: true
  })
  newFieldForm.value.label = ''
  newFieldForm.value.masked = false
  syncCustomFieldDrafts()
  addAuditLog(`向宽表「${configLedger.value.name}」新增字段「${label}」`, '表结构变更')
  showToast(`已向「${configLedger.value.name}」添加字段「${label}」，填报表单与宽表已同步生效`)
}

function removeCustomField(fieldKey) {
  const idx = configLedger.value.fields.findIndex((f) => f.key === fieldKey && f.removable)
  if (idx < 0) return
  const [removed] = configLedger.value.fields.splice(idx, 1)
  addAuditLog(`从宽表「${configLedger.value.name}」移除自定义字段「${removed.label}」`, '表结构变更')
  showToast(`已移除字段「${removed.label}」`)
}

function createLedgerFromTemplate() {
  const id = 'lg-tpl-' + Date.now().toString(36)
  const name = `沿街餐饮燃气与油烟专项宽表（${dd.ledgers.length + 1}）`
  dd.ledgers.push({
    id,
    name,
    dbName: '安全生产业务库',
    primaryKeys: ['creditCode'],
    primaryKeyLabel: '统一社会信用代码（模板自动识别主键）',
    fields: [
      { key: 'creditCode', label: '统一社会信用代码', type: 'text', block: 'base', blockName: '主体底盘', prefill: 'last', required: true },
      { key: 'shopName', label: '餐饮商户名称', type: 'text', block: 'base', blockName: '主体底盘', prefill: 'last', required: true },
      { key: 'community', label: '所属社区', type: 'select', block: 'base', blockName: '主体底盘', options: COMMUNITIES.map((c) => c.name) },
      { key: 'gasValve', label: '燃气自闭阀状态', type: 'select', block: 'fire', blockName: '应急办·燃气段', options: ['已装达标', '待整改'] },
      { key: 'hoodCleanDate', label: '油烟管道清洗日期', type: 'text', block: 'market', blockName: '环保/执法段' }
    ]
  })
  configLedgerId.value = id
  addAuditLog(`从标准表格模板解析创建新宽表「${name}」`, '模板建表')
  showToast(`已解析模板并创建新宽表「${name}」，可在宽表列表与任务中直接选用`)
}

function toggleGroupRole(ug) {
  ug.role = ug.role.includes('管理员') ? '填报人（仅见本人）' : '管理员（授权全量）'
  addAuditLog(`调整用户组「${ug.name}」权限级别为：${ug.role}`, '权限变更')
  showToast(`「${ug.name}」已切换为 ${ug.role}`)
}

function toggleGroupExport(ug) {
  ug.canExport = !ug.canExport
  addAuditLog(`${ug.canExport ? '开启' : '关闭'}用户组「${ug.name}」报表导出权限`, '权限变更')
  showToast(`已${ug.canExport ? '允许' : '禁止'}「${ug.name}」导出报表`)
}

function toggleGroupLedger(ug, ledgerId) {
  if (!Array.isArray(ug.ledgers)) ug.ledgers = []
  const idx = ug.ledgers.indexOf(ledgerId)
  if (idx >= 0) ug.ledgers.splice(idx, 1)
  else ug.ledgers.push(ledgerId)
  addAuditLog(`更新用户组「${ug.name}」宽表访问范围`, '权限变更')
}

// ==================== 「台账 + 任务 + 报表」一键成套向导（真同步创建三件套） ====================
const wizardOpen = ref(false)
const wizardStep = ref(1)
const wizardForm = ref({
  ledgerName: '冬季供暖与特殊群体排查宽表',
  taskName: '2026年11月冬季供暖与特殊群体专项采集',
  reportName: '冬季供暖与特殊群体月度汇总报表',
  baseTemplate: 'ent' // ent | care
})

function finishWizard() {
  const stampId = Date.now().toString(36)
  const newLedgerId = 'lg-wiz-' + stampId
  const newTaskId = 'tk-wiz-' + stampId
  const newReportId = 'rpt-wiz-' + stampId

  const fields = wizardForm.value.baseTemplate === 'care'
    ? [
        { key: 'targetName', label: '走访对象姓名', type: 'name', block: 'base', blockName: '基础底盘', required: true },
        { key: 'community', label: '所属社区', type: 'select', block: 'base', blockName: '基础底盘', options: COMMUNITIES.map((c) => c.name) },
        { key: 'heatingStatus', label: '室内供暖达标情况', type: 'select', block: 'livelihood', blockName: '冬季保障段', options: ['正常达标', '室温偏低需检修', '使用电暖安全提醒'] },
        { key: 'contactPhone', label: '联系电话', type: 'phone', block: 'base', blockName: '基础底盘', masked: true }
      ]
    : [
        { key: 'unitName', label: '场所/企业名称', type: 'text', block: 'base', blockName: '主体底盘', required: true },
        { key: 'community', label: '所属社区', type: 'select', block: 'base', blockName: '主体底盘', options: COMMUNITIES.map((c) => c.name) },
        { key: 'checkStatus', label: '专项核查结论', type: 'select', block: 'fire', blockName: '专项排查段', options: ['排查合格', '存在隐患待改'] },
        { key: 'remark', label: '现场核查备注', type: 'text', block: 'fire', blockName: '专项排查段' }
      ]

  dd.ledgers.push({
    id: newLedgerId,
    name: wizardForm.value.ledgerName.trim() || '专项采集宽表',
    dbName: '一表通专项业务库',
    primaryKeys: [fields[0].key, 'community'],
    primaryKeyLabel: `${fields[0].label} + 所属社区（组合主键自动归并）`,
    fields
  })

  dd.tasks.unshift({
    id: newTaskId,
    name: wizardForm.value.taskName.trim() || '专项采集任务',
    ledgerId: newLedgerId,
    dept: role.value.dept,
    cycle: '月度循环',
    currentPeriod: '2026年11月',
    deadline: '2026-11-30 18:00',
    paused: false,
    assignees: ['德馨社区', '泰和社区', '星凯社区'],
    fieldKeys: fields.map((f) => f.key),
    totalTarget: 10,
    doneCount: 0,
    remindedAt: ''
  })

  dd.reports.push({
    id: newReportId,
    name: wizardForm.value.reportName.trim() || '专项月度汇总报表',
    ledgerId: newLedgerId,
    startRow: 3,
    startCol: 1,
    authorizedGroups: [role.value.dept],
    sheets: [
      {
        id: 'sh-' + stampId + '-1',
        name: '专项采集明细表',
        groups: [{ label: wizardForm.value.ledgerName, span: fields.length }],
        fieldKeys: fields.map((f) => f.key)
      },
      { id: 'sh-' + stampId + '-2', name: '分社区汇总统计表', isSummary: true },
      { id: 'sh-' + stampId + '-3', name: '本月标记清理记录清册', isDeletedList: true }
    ]
  })

  selectedTaskId.value = newTaskId
  activeLedgerId.value = newLedgerId
  activeReportId.value = newReportId
  configLedgerId.value = newLedgerId
  wizardOpen.value = false
  wizardStep.value = 1
  activeTab.value = 'tasks'
  addAuditLog(`一键成套同步创建宽表「${wizardForm.value.ledgerName}」、采集任务与多工作表报表`, '成套发布')
  showToast('已同步生成宽表、采集任务与汇总报表，已自动切入该任务填报工作台')
}
</script>

<template>
  <AppShell title="数据直达 · 一表通" subtitle="跨科室增量采集归并 · 存量核查回写 · 多表汇总导出">
    <template #top-extra>
      <button type="button" class="btn sm primary" @click="wizardOpen = true">
        <Plus :size="14" />
        <span>台账·任务·报表一键成套</span>
      </button>
    </template>

    <!-- 紧凑业务指标条（可点击直达对应闭环环节） -->
    <section class="dd-kpi-strip">
      <button type="button" class="dd-kpi-item" @click="activeTab = 'tasks'">
        <span>在办采集任务</span>
        <strong class="num">{{ activeTasksCount }} <small>/ {{ dd.tasks.length }} 项</small></strong>
      </button>
      <button type="button" class="dd-kpi-item" @click="activeTab = 'ledger'">
        <span>纳管台账主体</span>
        <strong class="num">{{ allVisibleRecords.length }} <small>条（{{ dd.ledgers.length }} 套台账）</small></strong>
      </button>
      <button type="button" class="dd-kpi-item" :class="{ 'is-warn': pendingVerifyCount > 0 }" @click="activeTab = 'ledger'; verifyDrawerOpen = true">
        <span>待核查修订</span>
        <strong class="num">{{ pendingVerifyCount }} <small>条待确认</small></strong>
      </button>
      <div class="dd-kpi-item is-ok">
        <span>同主体归并减负</span>
        <strong class="num">-{{ mergedRatioPct }}% <small>免重复填报</small></strong>
      </div>
    </section>

    <!-- 4 大闭环工作台页签 -->
    <nav class="ui-tabs">
      <button type="button" :class="{ active: activeTab === 'tasks' }" @click="activeTab = 'tasks'">
        <ClipboardList :size="15" /> 采集任务填报
      </button>
      <button type="button" :class="{ active: activeTab === 'ledger' }" @click="activeTab = 'ledger'">
        <Table2 :size="15" /> 综合台账核查
        <span v-if="pendingVerifyCount > 0" class="tab-badge num">{{ pendingVerifyCount }}</span>
      </button>
      <button type="button" :class="{ active: activeTab === 'report' }" @click="activeTab = 'report'">
        <FileOutput :size="15" /> 汇总报表导出
      </button>
      <button type="button" :class="{ active: activeTab === 'config' }" @click="activeTab = 'config'">
        <SlidersHorizontal :size="15" /> 台账与权限配置
      </button>
    </nav>

    <!-- ==================== 1. 采集任务填报（任务控制 + 增量/三态真闭环填报） ==================== -->
    <div v-if="activeTab === 'tasks'" class="dd-tasks-layout">
      <!-- 左侧：采集任务列表与生命周期控制 -->
      <section class="panel">
        <div class="panel-head">
          <h2>采集任务列表</h2>
          <small>点选任务右侧填报</small>
        </div>
        <div class="panel-body dd-task-list">
          <div
            v-for="tk in dd.tasks"
            :key="tk.id"
            class="task-card"
            :class="{ active: activeTask?.id === tk.id, locked: tk.expiredLocked }"
            @click="selectedTaskId = tk.id"
          >
            <div class="tc-top">
              <strong>{{ tk.name }}</strong>
              <span class="tag" :class="tk.expiredLocked ? 'st-neutral' : tk.paused ? 'st-warn' : 'st-ok'">
                {{ tk.expiredLocked ? '已截止锁定' : tk.paused ? '已暂停' : '采集中' }}
              </span>
            </div>
            <div class="tc-meta">
              <span>{{ tk.dept }}</span>
              <span>{{ getLedgerById(tk.ledgerId)?.name }}</span>
            </div>
            <small class="tc-sub">{{ tk.cycle }}（{{ tk.currentPeriod }}）· 截止 {{ tk.deadline }} · {{ tk.assignees.length }} 社区 · 已完成 {{ tk.doneCount }}/{{ tk.totalTarget }}</small>
            <div class="progress-track" style="margin: 6px 0">
              <div class="progress-fill ok" :style="{ width: Math.min(100, Math.round((tk.doneCount / Math.max(1, tk.totalTarget)) * 100)) + '%' }"></div>
            </div>
            <div v-if="!tk.expiredLocked" class="tc-actions">
              <button type="button" class="btn sm" @click.stop="togglePauseTask(tk)">
                <component :is="tk.paused ? Play : Pause" :size="12" /> {{ tk.paused ? '恢复' : '暂停' }}
              </button>
              <button type="button" class="btn sm" @click.stop="appendAssignee(tk)">+ 追加社区</button>
              <button type="button" class="btn sm" @click.stop="appendFieldToTask(tk)">+ 补字段</button>
              <button type="button" class="btn sm ok-soft" @click.stop="sendTaskRemind(tk)"><Bell :size="12" /> 催办</button>
            </div>
            <div v-else class="tc-lock-note">
              <Lock :size="12" /> 已过编辑截止时间，自动只读锁定
            </div>
          </div>
        </div>
      </section>

      <!-- 右侧：当前任务的动态填报台 -->
      <section class="panel">
        <div class="panel-head">
          <div>
            <h2>{{ activeTask?.name }}</h2>
            <small style="color: var(--ink-soft)">绑定宽表：{{ activeTaskLedger?.name }} · {{ activeTaskLedger?.primaryKeyLabel }}</small>
          </div>
          <div class="dd-mode-pills">
            <button
              v-if="activeTask?.mode === 'incremental'"
              type="button"
              class="btn sm"
              :class="{ primary: fillMode === 'incremental' }"
              @click="fillMode = 'incremental'"
            >
              增量补填
            </button>
            <button type="button" class="btn sm" :class="{ primary: fillMode === 'single' }" @click="fillMode = 'single'">单条填报</button>
            <button
              v-if="activeTaskLedger?.id === 'lg-ent'"
              type="button"
              class="btn sm"
              :class="{ primary: fillMode === 'batch' }"
              @click="fillMode = 'batch'; openBatchModal()"
            >
              在线表格
            </button>
            <button type="button" class="btn sm" :class="{ primary: fillMode === 'import' }" @click="fillMode = 'import'">模板导入</button>
          </div>
        </div>

        <div class="panel-body">
          <!-- 真实闭环拦截条：任务暂停或过期锁定后禁止提交 -->
          <div v-if="!isTaskWritable" class="dd-lock-banner">
            <Lock :size="15" />
            <span>
              <strong>{{ activeTask?.expiredLocked ? '当前采集任务已过截止时间（只读锁定）' : '当前采集任务已暂停接收提交' }}：</strong>
              {{ activeTask?.expiredLocked ? '不可再新增或修改该周期数据，请在左侧切换其他采集中任务。' : '如需继续录入，请在左侧点击「恢复」按钮解锁。' }}
            </span>
          </div>

          <!-- 模式 A：跨科室增量补填（只采增量列，同行主键归并） -->
          <template v-if="fillMode === 'incremental' && activeTask?.mode === 'incremental'">
            <div class="tip-box" style="margin-bottom: 12px">
              <strong>只采增量 · 同行归并：</strong>选择存量主体后，历史科室已采字段自动锁定保护，仅需补填本次任务分配的增量列，提交后按「统一社会信用代码」合并至同一行。
            </div>

            <div class="grid-2" style="margin-bottom: 12px">
              <div class="form-field">
                <label>选择待补填存量主体（主键匹配）</label>
                <AppSelect
                  v-model="incTargetUid"
                  :disabled="!isTaskWritable"
                  :options="taskLedgerRecords.map((r) => ({ value: r.uid, label: `${r.values.shopName}（${r.values.foodLicense ? '已补填' : '待补填'}）` }))"
                />
              </div>
              <div class="form-field">
                <label>历史应急办消防列（自动锁保护）</label>
                <input
                  :value="incTargetRecord ? `灭火器 ${incTargetRecord.values.requiredExt}/${incTargetRecord.values.actualExt}（缺口 ${incTargetRecord.values.extGap}）· 报警器：${incTargetRecord.values.gasAlarm}` : '暂无记录'"
                  disabled
                  class="field-input"
                />
              </div>
              <div class="form-field">
                <label>食品经营许可（本次增量列）</label>
                <AppSelect v-model="incForm.foodLicense" :disabled="!isTaskWritable" :options="['有效期内', '临期需换证', '不涉食品']" />
              </div>
              <div class="form-field">
                <label>持健康证人数（本次增量列）</label>
                <input v-model.number="incForm.healthCerts" :disabled="!isTaskWritable" type="number" min="0" max="200" class="field-input" />
              </div>
              <div class="form-field" style="grid-column: 1 / -1">
                <label>重点核查项（多选）</label>
                <div class="dd-chip-row">
                  <button
                    v-for="ck in ['冷链台账齐全', '进货票据规范', '后厨明厨亮灶']"
                    :key="ck"
                    type="button"
                    class="dd-check-chip"
                    :class="{ active: incForm.coldChain.includes(ck) }"
                    :disabled="!isTaskWritable"
                    @click="toggleColdChainItem(ck)"
                  >
                    {{ ck }}
                  </button>
                </div>
              </div>
              <div v-if="activeTask.fieldKeys.includes('promiseFile')" class="form-field" style="grid-column: 1 / -1">
                <label>安全承诺书附件（任务动态追加字段）</label>
                <input v-model="incForm.promiseFile" :disabled="!isTaskWritable" class="field-input" placeholder="如：食品安全自查承诺书.pdf" />
              </div>
            </div>

            <div class="dd-form-foot">
              <button type="button" class="btn" @click="jumpToLedgerRow(activeTaskLedger?.id, incTargetUid)">
                查看宽表归并效果 <ArrowRight :size="13" />
              </button>
              <button type="button" class="btn primary" :disabled="!isTaskWritable" @click="submitIncrementalMerge">
                <CheckCircle2 :size="14" /> 提交增量列并归并至同一行
              </button>
            </div>
          </template>

          <!-- 模式 B：单条表单填报（自适应企业 / 长者 / 自定义宽表） -->
          <form v-else-if="fillMode === 'single'" class="grid-3" @submit.prevent="submitSingleRecord">
            <template v-if="activeTaskLedger?.id === 'lg-ent'">
              <div class="form-field"><label>统一社会信用代码（主键）</label><input v-model="entSingleForm.creditCode" :disabled="!isTaskWritable" class="field-input" required /></div>
              <div class="form-field"><label>商铺 / 企业名称</label><input v-model="entSingleForm.shopName" :disabled="!isTaskWritable" class="field-input" required /></div>
              <div class="form-field"><label>所属社区</label><AppSelect v-model="entSingleForm.community" :disabled="!isTaskWritable || scope !== '全街道'" :options="selectableCommunities" /></div>
              <div class="form-field"><label>负责人姓名</label><input v-model="entSingleForm.ownerName" :disabled="!isTaskWritable" class="field-input" required /></div>
              <div class="form-field">
                <label>法人身份证号（国标 18 位校验）</label>
                <input v-model="entSingleForm.idCard" :disabled="!isTaskWritable" class="field-input" :class="{ 'user-invalid-fallback': !!singleErrors.idCard }" />
                <div class="field-error" :class="{ visible: !!singleErrors.idCard }">{{ singleErrors.idCard }}</div>
              </div>
              <div class="form-field">
                <label>联系电话（11 位校验 · 自动脱敏）</label>
                <input v-model="entSingleForm.phone" :disabled="!isTaskWritable" class="field-input" :class="{ 'user-invalid-fallback': !!singleErrors.phone }" />
                <div class="field-error" :class="{ visible: !!singleErrors.phone }">{{ singleErrors.phone }}</div>
              </div>
              <div class="form-field"><label>应配灭火器（具）</label><input v-model.number="entSingleForm.requiredExt" :disabled="!isTaskWritable" type="number" min="0" class="field-input" /></div>
              <div class="form-field"><label>实配灭火器（具）</label><input v-model.number="entSingleForm.actualExt" :disabled="!isTaskWritable" type="number" min="0" class="field-input" /></div>
              <div class="form-field">
                <label><Lock :size="11" /> 灭火器缺口（公式自动计算）</label>
                <input :value="`${evaluateFormula('{requiredExt}-{actualExt}', entSingleForm)} 具`" readonly class="field-input" />
              </div>
              <div class="form-field">
                <label>燃气报警器状态</label>
                <AppSelect v-model="entSingleForm.gasAlarm" :disabled="!isTaskWritable" :options="['已加装并通过测试', '未安装', '不涉燃气']" />
              </div>
              <div class="form-field">
                <label>食品经营许可</label>
                <AppSelect v-model="entSingleForm.foodLicense" :disabled="!isTaskWritable" :options="['有效期内', '临期需换证', '不涉食品']" />
              </div>
              <div v-if="activeTask?.fieldKeys?.includes('promiseFile')" class="form-field">
                <label>安全承诺书附件（追加字段）</label>
                <input v-model="entSingleForm.promiseFile" :disabled="!isTaskWritable" class="field-input" placeholder="承诺书文件名.pdf" />
              </div>
            </template>

            <template v-else-if="activeTaskLedger?.id === 'lg-care'">
              <div class="form-field"><label>长者姓名及年龄</label><input v-model="careSingleForm.elderName" :disabled="!isTaskWritable" class="field-input" required /></div>
              <div class="form-field"><label>所属社区</label><AppSelect v-model="careSingleForm.community" :disabled="!isTaskWritable || scope !== '全街道'" :options="selectableCommunities" /></div>
              <div class="form-field">
                <label>身份证号（脱敏建档）</label>
                <input v-model="careSingleForm.idCard" :disabled="!isTaskWritable" class="field-input" :class="{ 'user-invalid-fallback': !!singleErrors.idCard }" />
                <div class="field-error" :class="{ visible: !!singleErrors.idCard }">{{ singleErrors.idCard }}</div>
              </div>
              <div class="form-field">
                <label>紧急联系人电话</label>
                <input v-model="careSingleForm.phone" :disabled="!isTaskWritable" class="field-input" :class="{ 'user-invalid-fallback': !!singleErrors.phone }" />
                <div class="field-error" :class="{ visible: !!singleErrors.phone }">{{ singleErrors.phone }}</div>
              </div>
              <div class="form-field"><label>入户探访时间</label><input v-model="careSingleForm.visitDate" :disabled="!isTaskWritable" class="field-input" /></div>
              <div class="form-field">
                <label>本月健康状况</label>
                <AppSelect v-model="careSingleForm.healthStatus" :disabled="!isTaskWritable" :options="['平稳良好', '需慢病送药', '需重点陪护']" />
              </div>
            </template>

            <!-- 动态渲染在「台账结构」新增的字段或向导自定义宽表字段 -->
            <div v-for="ef in activeLedgerExtraFields" :key="ef.key" class="form-field">
              <label>{{ ef.label }}<span v-if="ef.masked" style="color: var(--bad)">（脱敏）</span></label>
              <AppSelect
                v-if="ef.type === 'select' && ef.options?.length"
                v-model="customSingleForm[ef.key]"
                :disabled="!isTaskWritable"
                :options="ef.options"
              />
              <input
                v-else
                v-model="customSingleForm[ef.key]"
                :type="ef.type === 'number' ? 'number' : 'text'"
                :disabled="!isTaskWritable"
                class="field-input"
                :placeholder="`填写${ef.label}`"
              />
            </div>

            <div class="dd-form-foot" style="grid-column: 1 / -1">
              <button type="button" class="btn" @click="jumpToLedgerRow(activeTaskLedger?.id)">
                前往综合宽表查看 <ArrowRight :size="13" />
              </button>
              <button type="submit" class="btn primary" :disabled="!isTaskWritable">
                <CheckCircle2 :size="14" /> 校验并提交入宽表（命中主键自动归并）
              </button>
            </div>
          </form>

          <!-- 模式 C：在线表格批量录入（大屏弹窗填写，避免列多遮挡） -->
          <div v-else-if="fillMode === 'batch'" class="dd-batch-launch">
            <div class="dbl-info">
              <strong>在线表格批量核录（全宽弹窗模式）</strong>
              <p>
                当前辖区范围：<b>{{ scope }}</b>，已就绪 <b>{{ batchGridRows.length }}</b> 行待编辑记录（含信用代码、商铺名称、灭火器缺口公式、燃气报警器与食品许可完整列）。采用宽屏弹窗填报，字段完整呈现不挤压。
              </p>
            </div>
            <div class="dbl-actions">
              <button type="button" class="btn primary" :disabled="!isTaskWritable" @click="openBatchModal">
                <Maximize2 :size="14" /> 打开全宽在线表格弹窗填写
              </button>
              <button type="button" class="btn" @click="batchGridRows = buildBatchRowsForScope(); showToast(`已重新载入「${scope}」最新在库记录`)">
                <RotateCcw :size="13" /> 重新载入本辖区在库记录
              </button>
            </div>
          </div>

          <!-- 模式 D：模板下载 + 批量导入行级错行诊断 -->
          <div v-else>
            <div style="display: flex; gap: 8px; margin-bottom: 12px; flex-wrap: wrap">
              <button type="button" class="btn" @click="downloadStandardTemplate">
                <Download :size="14" /> 下载标准导入模板 (.csv)
              </button>
              <button type="button" class="btn primary" :disabled="!isTaskWritable" @click="loadSampleImportBatch">
                <Upload :size="14" /> 导入排查表并自动预检
              </button>
              <button v-if="importDiag.loaded" type="button" class="btn bad-soft" @click="exportOnlyErrorRows">
                <Download :size="14" /> 仅导出错误行返修
              </button>
              <button v-if="importDiag.loaded" type="button" class="btn ok" :disabled="!isTaskWritable" @click="fixAllImportErrors">
                <CheckCircle2 :size="14" /> 在线修正并全部入库
              </button>
            </div>

            <div v-if="importDiag.loaded">
              <div class="diag-bar">
                <span>文件：<b>{{ importDiag.fileName }}</b></span>
                <span>总计 <b>12</b> 行</span>
                <span style="color: var(--ok)">通过 <b>{{ importDiag.passed }}</b> 行</span>
                <span style="color: var(--bad)">拦截异常 <b>{{ importDiag.errors.filter((e) => !e.fixed).length }}</b> 行</span>
              </div>
              <div class="table-wrapper dd-table-wrap" tabindex="0" role="region" aria-label="行级校验诊断台">
                <table class="data-table dd-compact-table">
                  <thead>
                    <tr>
                      <th scope="col">行号</th>
                      <th scope="col">主体名称</th>
                      <th scope="col">出错列</th>
                      <th scope="col">单元格值（可直接修改）</th>
                      <th scope="col">精准校验指引</th>
                      <th scope="col">状态</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="err in importDiag.errors" :key="err.rowNo">
                      <th scope="row" class="num">第 {{ err.rowNo }} 行</th>
                      <td>{{ err.shopName }}</td>
                      <td>{{ err.colName }}</td>
                      <td><input v-model="err.value" :disabled="err.fixed || !isTaskWritable" class="field-input" :class="{ 'user-invalid-fallback': !err.fixed }" /></td>
                      <td :style="{ color: err.fixed ? 'var(--ok)' : 'var(--bad)' }">{{ err.fixed ? '已修正通过' : err.reason }}</td>
                      <td><span class="tag" :class="err.fixed ? 'st-ok' : 'st-bad'">{{ err.fixed ? '已通过' : '待修正' }}</span></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
            <div v-else class="dd-empty-hint">
              先点击「下载标准导入模板」获取与当前宽表严格对齐的表头，填完后点击「导入排查表并自动预检」，系统将精准定位错误行与错误单元格，不因个别错行打回整张表。
            </div>
          </div>
        </div>
      </section>
    </div>

    <!-- ==================== 2. 综合宽表与核查（统一宽表 + 防撞库检索 + 履历 + 红绿核查 + 转隐患工单） ==================== -->
    <template v-else-if="activeTab === 'ledger'">
      <section class="panel">
        <div class="panel-head dd-ledger-head">
          <div class="dd-ledger-tabs">
            <button
              v-for="lg in dd.ledgers"
              :key="lg.id"
              type="button"
              class="dd-ledger-pill"
              :class="{ active: activeLedgerId === lg.id }"
              @click="activeLedgerId = lg.id; queryRiskOnly = false; queryMinGap = ''"
            >
              <span>{{ lg.name }}</span>
              <b class="num">{{ filterVisibleRecords(lg.id).length }}</b>
            </button>
          </div>

          <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center">
            <span class="dd-scope-tag">
              {{ role.name }} · {{ role.rowIsolationOnlySelf ? '仅见本人经办' : scope }}
            </span>
            <button
              v-if="activeLedger?.id === 'lg-ent'"
              type="button"
              class="btn sm"
              :class="pendingVerifyCount > 0 ? 'primary' : ''"
              @click="verifyDrawerOpen = true"
            >
              <GitCompare :size="13" />
              <span>{{ pendingVerifyCount > 0 ? `存量核查修订 (${pendingVerifyCount})` : '查看已核查批次' }}</span>
            </button>
            <button type="button" class="btn sm" @click="exportActiveLedgerCsv">
              <Download :size="13" /> 受控导出 (.csv)
            </button>
          </div>
        </div>

        <div class="panel-body">
          <!-- 单行筛选与分色图例 -->
          <div class="dd-filter-bar">
            <div class="dd-filter-left">
              <input
                v-model="queryKeyword"
                type="search"
                class="field-input"
                style="width: 280px"
                placeholder="搜主体名称 / 社区（禁止明文搜手机号/身份证）"
              />
              <input
                v-if="activeLedger?.id === 'lg-ent'"
                v-model="queryMinGap"
                type="number"
                min="0"
                class="field-input"
                style="width: 145px"
                placeholder="灭火器缺口 ≥"
              />
              <button
                v-if="activeLedger?.id === 'lg-ent' || activeLedger?.id === 'lg-care'"
                type="button"
                class="btn sm"
                :class="{ 'bad-soft': queryRiskOnly }"
                @click="queryRiskOnly = !queryRiskOnly"
              >
                <AlertTriangle :size="13" />
                {{ activeLedger?.id === 'lg-ent' ? '仅看存在安全隐患' : '仅看重点关注长者' }}
              </button>
            </div>
            <div v-if="activeLedger?.id === 'lg-ent'" class="dd-legend-row">
              <span class="blk-tag blk-base">主键底盘</span>
              <span class="blk-tag blk-fire">应急办消防</span>
              <span class="blk-tag blk-market">市监所食安</span>
            </div>
          </div>

          <!-- 脱敏防撞库拦截提示 -->
          <div v-if="collisionBlocked" class="collision-banner">
            <ShieldAlert :size="16" />
            <span><strong>安全拦截：</strong>身份证号、手机号已加密脱敏，不开放明文检索以防撞库反查，请改按主体名称或所属社区检索。</span>
          </div>

          <!-- 企业（九小场所）分色台账 -->
          <div v-else-if="activeLedger?.id === 'lg-ent'" class="table-wrapper dd-table-wrap" tabindex="0" role="region" aria-label="企业综合台账">
            <table class="data-table dd-compact-table">
              <thead>
                <tr>
                  <th scope="col" class="th-base">商铺名称（主键归并）</th>
                  <th scope="col" class="th-base">社区 / 经办人</th>
                  <th scope="col" class="th-base">脱敏手机</th>
                  <th scope="col" class="th-fire">应配/实配</th>
                  <th scope="col" class="th-fire">缺口(公式)</th>
                  <th scope="col" class="th-fire">燃气报警器</th>
                  <th scope="col" class="th-market">食品许可</th>
                  <th scope="col" class="th-market">健康证</th>
                  <th scope="col">联动操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in ledgerRecords" :key="r.uid" :class="{ 'row-pulse': pulsedUid === r.uid }">
                  <th scope="row">
                    <div>{{ r.values.shopName }}</div>
                    <small style="color: var(--ink-soft); font-weight: 400" class="num">{{ r.values.creditCode }}</small>
                  </th>
                  <td>
                    <div>{{ r.community }}</div>
                    <small style="color: var(--ink-soft)">{{ r.createdBy }} · 归并 {{ r.mergedTasksCount || 1 }} 科</small>
                  </td>
                  <td class="num">{{ maskValue('phone', r.values.phone) }}</td>
                  <td class="num">{{ r.values.requiredExt }} / {{ r.values.actualExt }}</td>
                  <td class="num">
                    <span class="formula-pill" :class="{ 'is-risk': Number(r.values.extGap) > 0 }">
                      <Lock :size="11" /> {{ r.values.extGap }}
                    </span>
                  </td>
                  <td>
                    <span class="tag" :class="r.values.gasAlarm === '未安装' ? 'st-bad' : 'st-ok'">{{ r.values.gasAlarm }}</span>
                  </td>
                  <td>
                    <span v-if="r.values.foodLicense" class="tag st-ok">{{ r.values.foodLicense }}</span>
                    <span v-else class="tag st-warn">待市监补填</span>
                  </td>
                  <td class="num">{{ r.values.healthCerts === '' ? '—' : `${r.values.healthCerts} 人` }}</td>
                  <td>
                    <div style="display: flex; gap: 5px; flex-wrap: nowrap">
                      <button type="button" class="btn sm ghost" @click="queryHistoryRec = r">
                        <History :size="12" /> 履历 ({{ r.history.length }})
                      </button>
                      <button
                        v-if="hasEntRisk(r)"
                        type="button"
                        class="btn sm"
                        :class="r.transferredEventId ? 'ok-soft' : 'bad-soft'"
                        @click="transferRecordToSafetyEvent(r)"
                      >
                        {{ r.transferredEventId ? '已转工单 ›' : '转隐患工单' }}
                      </button>
                    </div>
                  </td>
                </tr>
                <tr v-if="!ledgerRecords.length">
                  <td colspan="9" style="text-align: center; padding: 26px; color: var(--ink-soft)">当前筛选条件下暂无台账记录</td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- 独居长者月度关怀台账 -->
          <div v-else-if="activeLedger?.id === 'lg-care'" class="table-wrapper dd-table-wrap" tabindex="0" role="region" aria-label="独居长者关怀台账">
            <table class="data-table dd-compact-table">
              <thead>
                <tr>
                  <th scope="col" class="th-base">长者姓名</th>
                  <th scope="col" class="th-base">所属社区 / 经办人</th>
                  <th scope="col" class="th-base">脱敏身份证</th>
                  <th scope="col" class="th-base">脱敏紧急电话</th>
                  <th scope="col" class="th-fire">最近入户探访</th>
                  <th scope="col" class="th-fire">本月健康状况</th>
                  <th scope="col">变更履历</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in ledgerRecords" :key="r.uid" :class="{ 'row-pulse': pulsedUid === r.uid }">
                  <th scope="row">{{ r.values.elderName }}</th>
                  <td>{{ r.community }} · {{ r.createdBy }}</td>
                  <td class="num">{{ maskValue('idcard', r.values.idCard) }}</td>
                  <td class="num">{{ maskValue('phone', r.values.phone) }}</td>
                  <td class="num">{{ r.values.visitDate }}</td>
                  <td>
                    <span class="tag" :class="r.values.healthStatus === '平稳良好' ? 'st-ok' : 'st-warn'">{{ r.values.healthStatus }}</span>
                  </td>
                  <td>
                    <button type="button" class="btn sm ghost" @click="queryHistoryRec = r">
                      <History :size="12" /> 履历 ({{ r.history.length }})
                    </button>
                  </td>
                </tr>
                <tr v-if="!ledgerRecords.length">
                  <td colspan="7" style="text-align: center; padding: 26px; color: var(--ink-soft)">当前筛选条件下暂无关怀台账记录</td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- 向导/模板创建的自定义台账 -->
          <div v-else class="table-wrapper dd-table-wrap" tabindex="0" role="region" aria-label="自定义综合台账">
            <table class="data-table dd-compact-table">
              <thead>
                <tr>
                  <th v-for="f in activeLedger.fields" :key="f.key" scope="col">{{ f.label }}</th>
                  <th scope="col">变更履历</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in ledgerRecords" :key="r.uid" :class="{ 'row-pulse': pulsedUid === r.uid }">
                  <td v-for="f in activeLedger.fields" :key="f.key">
                    {{ f.masked ? maskValue(f.type, r.values[f.key]) : (r.values[f.key] ?? '—') }}
                  </td>
                  <td>
                    <button type="button" class="btn sm ghost" @click="queryHistoryRec = r">
                      <History :size="12" /> 履历 ({{ r.history.length }})
                    </button>
                  </td>
                </tr>
                <tr v-if="!ledgerRecords.length">
                  <td :colspan="activeLedger.fields.length + 1" style="text-align: center; padding: 26px; color: var(--ink-soft)">
                    该新建宽表暂无采集记录，可前往「采集任务与填报」录入首条数据
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- 字段级变更履历抽屉 -->
      <NativeDrawer
        :open="!!queryHistoryRec"
        :title="queryHistoryRec ? `${queryHistoryRec.values.shopName || queryHistoryRec.values.elderName || '主体'} · 字段级变更履历` : ''"
        subtitle="完整记录首次采集、跨科增量归并、存量核查回写与隐患转派轨迹"
        @close="queryHistoryRec = null"
      >
        <div v-if="queryHistoryRec" style="display: grid; gap: 10px">
          <div v-for="(h, i) in queryHistoryRec.history" :key="i" class="panel panel-body">
            <div style="display: flex; justify-content: space-between; margin-bottom: 4px">
              <strong>{{ h.action }}</strong>
              <span class="num" style="font-size: 12px; color: var(--ink-soft)">{{ h.time }}</span>
            </div>
            <div style="font-size: 12px; color: var(--ink-muted); margin-bottom: 6px">经办人：{{ h.operator }} · 来源：{{ h.taskName }}</div>
            <div v-for="(c, ci) in h.changes" :key="ci" class="diff-row">
              <span class="df-name">{{ c.field }}</span>
              <span class="df-old">{{ c.oldVal }}</span>
              <span>→</span>
              <span class="df-new">{{ c.newVal }}</span>
            </div>
          </div>
        </div>
      </NativeDrawer>

      <!-- 存量红绿核查修订抽屉（支持确认回写 + 退回社区重核） -->
      <NativeDrawer
        :open="verifyDrawerOpen"
        :title="dd.verifyBatch.title"
        :subtitle="`上传来源：${dd.verifyBatch.submittedBy} · ${dd.verifyBatch.submittedAt}`"
        @close="verifyDrawerOpen = false"
      >
        <div style="display: grid; gap: 12px">
          <div
            v-for="item in scopedVerifyItems"
            :key="item.uid"
            class="diff-card"
            :class="{ del: item.op === '标记删除', returned: item.returned }"
          >
            <div class="dc-head">
              <label style="display: inline-flex; align-items: center; gap: 7px; font-weight: 700">
                <input v-model="item.selected" type="checkbox" :disabled="dd.verifyBatch.committed || item.returned" />
                <span>{{ item.shopName }}</span>
              </label>
              <span class="tag st-neutral">{{ item.community }}</span>
              <span class="tag" :class="item.returned ? 'st-warn' : item.op === '标记删除' ? 'st-bad' : 'st-run'">
                {{ item.returned ? '已退回重核' : item.op }}
              </span>
              <button
                v-if="!dd.verifyBatch.committed && !item.returned"
                type="button"
                class="btn sm ghost"
                style="margin-left: auto"
                @click="returnVerifyItem(item)"
              >
                <RotateCcw :size="12" /> 退回重核
              </button>
            </div>
            <p class="dc-reason">核查说明：{{ item.reason }}</p>

            <div v-if="item.changes.length" class="diff-grid">
              <div v-for="ch in item.changes" :key="ch.key" class="diff-row">
                <span class="df-name">{{ ch.label }}</span>
                <span class="df-old">{{ ch.masked ? maskValue('phone', ch.oldVal) : ch.oldVal }}</span>
                <span>→</span>
                <span class="df-new">{{ ch.masked ? maskValue('phone', ch.newVal) : ch.newVal }}</span>
              </div>
            </div>

            <div v-if="item.op === '标记删除' && !item.returned" class="del-confirm">
              <template v-if="role.canDeleteLedgerRow">
                <label style="display: inline-flex; align-items: center; gap: 6px; color: var(--bad); font-weight: 600; font-size: 12.5px">
                  <input v-model="item.confirmedDelete" type="checkbox" :disabled="dd.verifyBatch.committed" />
                  <Trash2 :size="13" /> 二次确认：授权清理该已停业注销记录（清理后计入报表清册且履历永久留存）
                </label>
              </template>
              <div v-else style="color: var(--warn); font-size: 12px">
                <Lock :size="12" /> 当前角色无存量记录删除授权，仅街道管理员可确认清理（可点右上角「退回重核」）。
              </div>
            </div>
          </div>
        </div>
        <template #footer>
          <button type="button" class="btn" @click="verifyDrawerOpen = false">关闭</button>
          <button type="button" class="btn primary" :disabled="dd.verifyBatch.committed" @click="commitVerifyBatch">
            <CheckCircle2 :size="14" />
            <span>{{ dd.verifyBatch.committed ? '本批次已回写完成' : '确认红绿修订并回写主宽表' }}</span>
          </button>
        </template>
      </NativeDrawer>
    </template>

    <!-- ==================== 3. 汇总报表与导出（3 个工作表全量真实动态预览 + 多表导出） ==================== -->
    <section v-else-if="activeTab === 'report'" class="panel">
      <div class="panel-head dd-ledger-head">
        <div class="dd-ledger-tabs">
          <button
            v-for="rpt in dd.reports"
            :key="rpt.id"
            type="button"
            class="dd-ledger-pill"
            :class="{ active: activeReportId === rpt.id }"
            @click="activeReportId = rpt.id"
          >
            {{ rpt.name }}
          </button>
        </div>

        <div class="dd-report-controls">
          <label class="dd-mini-num">
            <span>起始行</span>
            <input v-model.number="activeReport.startRow" type="number" min="1" max="10" class="field-input" />
          </label>
          <label class="dd-mini-num">
            <span>起始列</span>
            <input v-model.number="activeReport.startCol" type="number" min="1" max="5" class="field-input" />
          </label>
          <button type="button" class="btn sm primary" @click="exportRealMultiSheetReport">
            <Download :size="14" /> 导出多工作表报表 (.xls)
          </button>
        </div>
      </div>

      <div class="panel-body">
        <div class="dd-sheet-bar">
          <div style="display: flex; gap: 6px; flex-wrap: wrap">
            <button
              v-for="(sh, idx) in activeReport.sheets"
              :key="sh.id"
              type="button"
              class="btn sm"
              :class="{ primary: previewSheetIdx === idx }"
              @click="previewSheetIdx = idx"
            >
              Sheet {{ idx + 1 }} · {{ sh.name }}
            </button>
          </div>
          <span style="font-size: 12px; color: var(--ink-soft); display: inline-flex; align-items: center; gap: 8px">
            <span>
              当前辖区：<b style="color: var(--ink)">{{ scope }}</b> · 起始第 {{ activeReport.startRow }} 行第 {{ activeReport.startCol }} 列 · 可见 {{ reportVisibleRecords.length }} 条记录
            </span>
            <button
              v-if="scope !== '全街道' && role.scope === '全街道'"
              type="button"
              class="btn sm"
              @click="store.selectedCommunity = '全街道'"
            >
              切换回全街道
            </button>
          </span>
        </div>

        <div class="excel-preview">
          <div class="ep-title">{{ activeReport.name }} — {{ activeReport.sheets[previewSheetIdx]?.name }}</div>

          <!-- Sheet 1：多级合并表头明细 -->
          <template v-if="previewSheetIdx === 0">
            <table v-if="reportLedger?.id === 'lg-ent'" class="ep-table">
              <thead>
                <tr>
                  <th colspan="4" class="ep-g1">基础主体信息</th>
                  <th colspan="3" class="ep-g2">消防安全核查（应急办）</th>
                  <th colspan="2" class="ep-g3">市场监管核验（市监所）</th>
                </tr>
                <tr>
                  <th>商铺名称</th><th>社区</th><th>负责人</th><th>脱敏手机</th>
                  <th>应配/实配</th><th>缺口(公式)</th><th>报警器</th>
                  <th>食品许可</th><th>健康证</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in reportVisibleRecords" :key="r.uid">
                  <td>{{ r.values.shopName }}</td>
                  <td>{{ r.community }}</td>
                  <td>{{ r.values.ownerName }}</td>
                  <td class="num">{{ maskValue('phone', r.values.phone) }}</td>
                  <td class="num">{{ r.values.requiredExt }}/{{ r.values.actualExt }}</td>
                  <td class="num">{{ r.values.extGap }}</td>
                  <td>{{ r.values.gasAlarm }}</td>
                  <td>{{ r.values.foodLicense || '待补充' }}</td>
                  <td class="num">{{ r.values.healthCerts === '' ? '—' : r.values.healthCerts }}</td>
                </tr>
                <tr v-if="!reportVisibleRecords.length">
                  <td colspan="9" style="text-align: center; padding: 20px; color: var(--ink-soft)">
                    当前辖区「{{ scope }}」暂无该报表记录
                  </td>
                </tr>
              </tbody>
            </table>

            <table v-else-if="reportLedger?.id === 'lg-care'" class="ep-table">
              <thead>
                <tr>
                  <th colspan="4" class="ep-g1">基础建档信息（脱敏）</th>
                  <th colspan="2" class="ep-g2">民政办月度走访情况</th>
                </tr>
                <tr>
                  <th>长者姓名</th><th>社区</th><th>脱敏身份证</th><th>脱敏紧急电话</th>
                  <th>入户探访时间</th><th>本月健康状况</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in reportVisibleRecords" :key="r.uid">
                  <td>{{ r.values.elderName }}</td>
                  <td>{{ r.community }}</td>
                  <td class="num">{{ maskValue('idcard', r.values.idCard) }}</td>
                  <td class="num">{{ maskValue('phone', r.values.phone) }}</td>
                  <td class="num">{{ r.values.visitDate }}</td>
                  <td>{{ r.values.healthStatus }}</td>
                </tr>
                <tr v-if="!reportVisibleRecords.length">
                  <td colspan="6" style="text-align: center; padding: 20px; color: var(--ink-soft)">
                    当前辖区「{{ scope }}」暂无该报表记录
                  </td>
                </tr>
              </tbody>
            </table>

            <table v-else class="ep-table">
              <thead>
                <tr>
                  <th v-for="f in reportLedger.fields" :key="f.key">{{ f.label }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in reportVisibleRecords" :key="r.uid">
                  <td v-for="f in reportLedger.fields" :key="f.key">
                    {{ f.masked ? maskValue(f.type, r.values[f.key]) : (r.values[f.key] ?? '—') }}
                  </td>
                </tr>
                <tr v-if="!reportVisibleRecords.length">
                  <td :colspan="reportLedger.fields.length" style="text-align: center; padding: 20px; color: var(--ink-soft)">该报表绑定宽表暂无已采记录</td>
                </tr>
              </tbody>
            </table>
          </template>

          <!-- Sheet 2：真实分社区汇总表（不再是占位文字） -->
          <table v-else-if="previewSheetIdx === 1" class="ep-table">
            <thead>
              <tr>
                <th class="ep-g1">所属社区</th>
                <th class="ep-g2">{{ reportLedger?.id === 'lg-care' ? '本月走访人数' : '纳管样本数' }}</th>
                <th class="ep-g2">{{ reportLedger?.id === 'lg-care' ? '状态平稳人数' : '灭火器缺口合计（具）' }}</th>
                <th class="ep-g3">{{ reportLedger?.id === 'lg-care' ? '需送药/陪护关注' : '已装燃气报警器（户）' }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in reportSummaryRows" :key="row.community">
                <td>{{ row.community }}</td>
                <td class="num">{{ row.total }}</td>
                <td class="num">{{ row.metricA }}</td>
                <td class="num">{{ row.metricB }}</td>
              </tr>
            </tbody>
          </table>

          <!-- Sheet 3：真实已清理记录清册（与存量核查删除实时同步） -->
          <table v-else class="ep-table">
            <thead>
              <tr>
                <th class="ep-g1">原主体名称</th>
                <th class="ep-g1">所属社区</th>
                <th class="ep-g2">清理原因与授权状态</th>
                <th class="ep-g3">清理时间</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(d, idx) in reportDeletedRows" :key="idx">
                <td>{{ d.name }}</td>
                <td>{{ d.community }}</td>
                <td>{{ d.reason }}</td>
                <td class="num">{{ d.time }}</td>
              </tr>
              <tr v-if="!reportDeletedRows.length">
                <td colspan="4" style="text-align: center; padding: 22px; color: var(--ink-soft)">
                  本月暂未执行授权清理记录（在「综合宽表与核查」中确认删除停业商户后将实时同步至本清册）
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- ==================== 4. 台账与权限配置（真实字段管理 + 可交互用户组授权） ==================== -->
    <div v-else class="dd-config-layout">
      <!-- 左侧：台账字段配置与真实新增字段 -->
      <section class="panel">
        <div class="panel-head">
          <h2>台账字段配置</h2>
          <button type="button" class="btn sm primary" @click="createLedgerFromTemplate">
            <Upload :size="13" /> 模板解析建台账
          </button>
        </div>
        <div class="panel-body">
          <div class="dd-ledger-tabs" style="margin-bottom: 10px">
            <button
              v-for="lg in dd.ledgers"
              :key="lg.id"
              type="button"
              class="dd-ledger-pill"
              :class="{ active: configLedgerId === lg.id }"
              @click="configLedgerId = lg.id"
            >
              <span>{{ lg.name }}</span>
              <b class="num">{{ lg.fields.length }} 项</b>
            </button>
          </div>

          <div class="pk-banner">
            <strong>主键归并规则：</strong>{{ configLedger?.primaryKeyLabel }} · 所属库：{{ configLedger?.dbName }}
          </div>

          <!-- 真实新增字段条 -->
          <div class="dd-add-field-bar">
            <input v-model="newFieldForm.label" class="field-input" placeholder="输入新增字段名（如：消火栓巡检结论）" />
            <input v-model="newFieldForm.blockName" class="field-input" style="max-width: 132px" placeholder="所属区块" />
            <AppSelect
              v-model="newFieldForm.type"
              size="sm"
              style="width: 112px"
              :options="[
                { value: 'text', label: '文本' },
                { value: 'number', label: '数字' },
                { value: 'attachment', label: '附件' },
                { value: 'phone', label: '手机号(脱敏)' }
              ]"
            />
            <button type="button" class="btn sm primary" @click="addFieldToConfigLedger">
              <Plus :size="13" /> 新增字段
            </button>
          </div>

          <div class="table-wrapper dd-table-wrap dd-schema-wrap" tabindex="0" role="region" aria-label="台账字段定义表">
            <table class="data-table dd-compact-table dd-schema-table">
              <thead>
                <tr>
                  <th scope="col" class="col-fname">字段名称</th>
                  <th scope="col" class="col-fblock">所属区块</th>
                  <th scope="col" class="col-ftype">类型</th>
                  <th scope="col" class="col-frule">校验与安全规则</th>
                  <th scope="col" class="col-fact">操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="f in configLedger?.fields" :key="f.key">
                  <th scope="row" class="col-fname">{{ f.label }}</th>
                  <td class="col-fblock" :title="f.blockName">{{ shortBlockName(f.blockName) }}</td>
                  <td class="col-ftype"><span class="tag st-neutral">{{ FIELD_TYPE_LABELS[f.type] || f.type }}</span></td>
                  <td class="col-frule">
                    <span v-if="f.formula" class="tag st-run"><Lock :size="11" /> {{ f.formula }}（防篡改）</span>
                    <span v-else-if="f.masked" class="tag st-bad">加密脱敏 · 防撞库</span>
                    <span v-else-if="f.prefill === 'last'" class="tag st-ok">自动带出上期值</span>
                    <span v-else-if="f.locked" class="tag st-neutral">系统只读留痕</span>
                    <span v-else style="color: var(--ink-soft)">手工核填</span>
                  </td>
                  <td class="col-fact">
                    <button v-if="f.removable" type="button" class="btn sm ghost" style="color: var(--bad)" @click="removeCustomField(f.key)">删除</button>
                    <span v-else style="font-size: 11.5px; color: var(--ink-soft)">内置</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- 右侧：可交互用户组权限配置 -->
      <section class="panel">
        <div class="panel-head">
          <h2>用户组权限配置</h2>
          <small>点击切换实时生效</small>
        </div>
        <div class="panel-body ug-list">
          <div v-for="ug in dd.userGroups" :key="ug.id" class="ug-card">
            <div class="ug-head">
              <div class="ug-title">
                <strong>{{ ug.name }}</strong>
                <small>{{ ug.type }} · {{ ug.members.join('、') }}</small>
              </div>
              <div class="ug-head-acts">
                <button
                  type="button"
                  class="tag ug-toggle-tag"
                  :class="ug.role.includes('管理员') ? 'st-ok' : 'st-run'"
                  title="点击切换管理员/填报人行级隔离策略"
                  @click="toggleGroupRole(ug)"
                >
                  {{ ug.role.includes('管理员') ? '管理员·全量' : '填报人·仅本人' }}
                </button>
                <button
                  type="button"
                  class="tag ug-toggle-tag"
                  :class="ug.canExport ? 'st-ok' : 'st-neutral'"
                  title="点击切换报表导出权限"
                  @click="toggleGroupExport(ug)"
                >
                  {{ ug.canExport ? '可导出' : '禁导出' }}
                </button>
              </div>
            </div>

            <div class="ug-row">
              <span>授权台账：</span>
              <div class="dd-chip-row">
                <button
                  v-for="lg in dd.ledgers"
                  :key="lg.id"
                  type="button"
                  class="dd-check-chip"
                  :class="{ active: (ug.ledgers || []).includes(lg.id) }"
                  @click="toggleGroupLedger(ug, lg.id)"
                >
                  {{ lg.name }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>

    <!-- 在线表格全宽弹窗编辑器（避免字段过多横向裁切） -->
    <Teleport to="body">
      <div v-if="batchModalOpen" class="dd-batch-mask" @click.self="batchModalOpen = false">
        <div class="dd-batch-modal" role="dialog" aria-modal="true" aria-label="在线表格批量填报">
          <div class="dbm-head">
            <div>
              <h3>在线表格批量核录 · {{ activeTask?.name }}</h3>
              <small>当前辖区范围：<b>{{ scope }}</b> · 绑定台账：{{ activeTaskLedger?.name }} · 按统一社会信用代码自动归并</small>
            </div>
            <button type="button" class="dbm-close" aria-label="关闭弹窗" @click="batchModalOpen = false">
              <X :size="16" />
            </button>
          </div>

          <div class="dbm-body">
            <div class="table-wrapper dd-table-wrap dbm-table-wrap" tabindex="0" role="region" aria-label="全宽在线表格">
              <table class="data-table dd-compact-table dbm-table">
                <thead>
                  <tr>
                    <th scope="col" style="width: 175px">统一社会信用代码</th>
                    <th scope="col" style="min-width: 145px">商铺名称</th>
                    <th scope="col" style="width: 120px">所属社区</th>
                    <th scope="col" style="width: 128px">联系电话</th>
                    <th scope="col" style="width: 72px">应配</th>
                    <th scope="col" style="width: 72px">实配</th>
                    <th scope="col" style="width: 82px">缺口(公式)</th>
                    <th scope="col" style="width: 148px">燃气报警器</th>
                    <th scope="col" style="width: 118px">食品许可</th>
                    <th scope="col" style="width: 52px; text-align: center">操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(r, idx) in batchGridRows" :key="idx">
                    <td><input v-model="r.creditCode" :disabled="!isTaskWritable" class="field-input" /></td>
                    <td><input v-model="r.shopName" :disabled="!isTaskWritable" class="field-input" placeholder="输入商铺名称" /></td>
                    <td>
                      <AppSelect
                        v-model="r.community"
                        :disabled="!isTaskWritable || scope !== '全街道'"
                        size="sm"
                        :options="selectableCommunities"
                      />
                    </td>
                    <td><input v-model="r.phone" :disabled="!isTaskWritable" class="field-input" placeholder="11位手机号" /></td>
                    <td><input v-model.number="r.requiredExt" :disabled="!isTaskWritable" type="number" min="0" class="field-input" /></td>
                    <td><input v-model.number="r.actualExt" :disabled="!isTaskWritable" type="number" min="0" class="field-input" /></td>
                    <td class="num"><span class="formula-pill"><Lock :size="11" /> {{ Math.max(0, r.requiredExt - r.actualExt) }}</span></td>
                    <td>
                      <AppSelect
                        v-model="r.gasAlarm"
                        :disabled="!isTaskWritable"
                        size="sm"
                        :options="['已加装并通过测试', '未安装', '不涉燃气']"
                      />
                    </td>
                    <td>
                      <AppSelect
                        v-model="r.foodLicense"
                        :disabled="!isTaskWritable"
                        size="sm"
                        :options="['有效期内', '临期需换证', '不涉食品']"
                      />
                    </td>
                    <td style="text-align: center">
                      <button type="button" class="btn sm ghost" style="color: var(--bad); padding: 0 6px" :disabled="!isTaskWritable" @click="removeBatchDraftRow(idx)">删</button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div class="dbm-foot">
            <div style="display: flex; gap: 8px; flex-wrap: wrap">
              <button type="button" class="btn sm" :disabled="!isTaskWritable" @click="addBatchDraftRow">
                <Plus :size="13" /> 新增一行（{{ defaultComm.replace('社区', '') }}）
              </button>
              <button type="button" class="btn sm ghost" @click="batchGridRows = buildBatchRowsForScope(); showToast(`已重置为「${scope}」当前在库记录`)">
                <RotateCcw :size="12" /> 重置为在库记录
              </button>
            </div>
            <div style="display: flex; gap: 8px">
              <button type="button" class="btn" @click="batchModalOpen = false">取消</button>
              <button type="button" class="btn primary" :disabled="!isTaskWritable" @click="commitBatchGrid">
                <CheckCircle2 :size="14" /> 一键校验并批量入库（{{ batchGridRows.length }} 行）
              </button>
            </div>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- 「台账 + 任务 + 报表」一键成套向导（真同步生成三件套） -->
    <NativeDrawer
      :open="wizardOpen"
      title="台账 + 任务 + 报表 一键成套向导"
      subtitle="三步同步创建宽表结构、下发采集任务并绑定多工作表汇总报表"
      @close="wizardOpen = false"
    >
      <div class="wiz-steps">
        <span :class="{ active: wizardStep === 1 }">1. 新建宽表台账</span>
        <span>→</span>
        <span :class="{ active: wizardStep === 2 }">2. 下发采集任务</span>
        <span>→</span>
        <span :class="{ active: wizardStep === 3 }">3. 绑定汇总报表</span>
      </div>
      <div class="panel panel-body" style="display: grid; gap: 12px">
        <template v-if="wizardStep === 1">
          <div class="form-field">
            <label>新建宽表台账名称</label>
            <input v-model="wizardForm.ledgerName" class="field-input" />
          </div>
          <div class="form-field">
            <label>预置字段底盘模板</label>
            <AppSelect
              v-model="wizardForm.baseTemplate"
              :options="[
                { value: 'ent', label: '场所/企业专项排查模板（含主体底盘与排查结论）' },
                { value: 'care', label: '民生/特殊群体入户走访模板（含脱敏联系与保障状态）' }
              ]"
            />
          </div>
        </template>
        <div v-else-if="wizardStep === 2" class="form-field">
          <label>同步发布的采集任务名称（自动绑定该新建宽表）</label>
          <input v-model="wizardForm.taskName" class="field-input" />
        </div>
        <div v-else class="form-field">
          <label>同步生成的多工作表汇总报表名称</label>
          <input v-model="wizardForm.reportName" class="field-input" />
        </div>
      </div>
      <template #footer>
        <button v-if="wizardStep > 1" type="button" class="btn" @click="wizardStep--">上一步</button>
        <button v-if="wizardStep < 3" type="button" class="btn primary" @click="wizardStep++">下一步</button>
        <button v-else type="button" class="btn ok" @click="finishWizard">一键成套生成并进入填报</button>
      </template>
    </NativeDrawer>
  </AppShell>
</template>

<style scoped>
.dd-kpi-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.dd-kpi-item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  padding: 10px 14px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--surface);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.16s ease, background 0.16s ease;
}

.dd-kpi-item:hover {
  border-color: var(--primary);
  background: var(--sunken);
}

.dd-kpi-item span {
  font-size: 11.5px;
  color: var(--ink-soft);
}

.dd-kpi-item strong {
  font-size: 18px;
  color: var(--ink);
}

.dd-kpi-item small {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--ink-soft);
}

.dd-kpi-item.is-warn strong {
  color: var(--bad);
}

.dd-kpi-item.is-ok {
  cursor: default;
  background: var(--ok-soft);
  border-color: color-mix(in srgb, var(--ok) 28%, var(--line));
}

.dd-kpi-item.is-ok strong {
  color: var(--ok);
}

.tab-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--bad);
  color: #ffffff;
  font-size: 11px;
  font-weight: 700;
  margin-left: 2px;
}

.dd-tasks-layout {
  display: grid;
  grid-template-columns: 360px minmax(0, 1fr);
  gap: 14px;
  align-items: start;
}

.dd-config-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.48fr) minmax(0, 0.92fr);
  gap: 14px;
  align-items: start;
}

.dd-table-wrap {
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.dd-table-wrap::-webkit-scrollbar {
  display: none;
  width: 0;
  height: 0;
}

.dd-schema-wrap {
  max-block-size: min(560px, 68vh);
}

.dd-compact-table thead th {
  padding: 9px 11px !important;
  white-space: nowrap;
}

.dd-compact-table tbody th,
.dd-compact-table tbody td {
  padding: 9px 11px !important;
  vertical-align: middle;
}

.dd-schema-table .col-fname {
  min-width: 138px;
  white-space: nowrap;
}

.dd-schema-table .col-fblock {
  min-width: 108px;
  white-space: nowrap;
  color: var(--ink-muted);
}

.dd-schema-table .col-ftype {
  width: 88px;
  white-space: nowrap;
}

.dd-schema-table .col-frule {
  min-width: 150px;
  white-space: nowrap;
}

.dd-schema-table .col-fact {
  width: 60px;
  text-align: center !important;
  white-space: nowrap;
}

@media (max-width: 1120px) {
  .dd-kpi-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dd-tasks-layout,
  .dd-config-layout { grid-template-columns: 1fr; }
}

.dd-task-list {
  display: grid;
  gap: 10px;
}

.task-card {
  padding: 11px 12px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--sunken);
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;
}

.task-card.active {
  border-color: var(--primary);
  background: var(--primary-soft);
  box-shadow: var(--e1);
}

.task-card.locked {
  opacity: 0.78;
}

.tc-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 4px;
  font-size: 13px;
}

.tc-meta {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 4px;
  font-size: 11px;
  color: var(--ink-muted);
}

.tc-meta span {
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--surface);
  border: 1px solid var(--line);
}

.tc-sub {
  display: block;
  font-size: 11.5px;
  color: var(--ink-soft);
}

.tc-actions {
  display: flex;
  gap: 5px;
  flex-wrap: wrap;
  margin-top: 8px;
}

.tc-lock-note {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  color: var(--ink-soft);
  margin-top: 4px;
}

.dd-mode-pills {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.dd-lock-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 6px;
  background: var(--status-wait-soft);
  border: 1px solid var(--line-strong);
  color: var(--ink);
  font-size: 12.5px;
  margin-bottom: 12px;
}

.dd-form-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding-top: 4px;
}

.dd-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.dd-check-chip {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-muted);
  cursor: pointer;
}

.dd-check-chip.active {
  border-color: var(--primary);
  background: var(--primary-soft);
  color: var(--primary);
}

.dd-empty-hint {
  padding: 20px;
  border-radius: 8px;
  border: 1px dashed var(--line-strong);
  background: var(--sunken);
  color: var(--ink-muted);
  font-size: 13px;
  line-height: 1.6;
}

.dd-ledger-head {
  flex-wrap: wrap;
  gap: 10px;
}

.dd-ledger-tabs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.dd-ledger-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ink-muted);
  cursor: pointer;
}

.dd-ledger-pill.active {
  border-color: var(--primary);
  background: var(--primary);
  color: #ffffff;
}

.dd-ledger-pill b {
  font-size: 11.5px;
  opacity: 0.85;
}

.dd-scope-tag {
  font-size: 12px;
  color: var(--ink-soft);
  padding: 4px 8px;
  border-radius: 6px;
  background: var(--sunken);
  border: 1px solid var(--line);
}

.dd-filter-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.dd-filter-left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.dd-legend-row {
  display: flex;
  gap: 6px;
  font-size: 11.5px;
}

.tip-box {
  padding: 10px 12px;
  border-radius: var(--r-sm);
  background: var(--status-wait-soft);
  border: 1px solid var(--line-strong);
  font-size: 12.5px;
  color: var(--ink);
  line-height: 1.6;
}

.blk-tag {
  padding: 2px 8px;
  border-radius: var(--r-tag);
  font-weight: 600;
}
.blk-base { background: var(--status-neutral-soft); color: var(--status-neutral); }
.blk-fire { background: var(--status-run-soft); color: var(--status-run); }
.blk-market { background: var(--status-wait-soft); color: var(--status-wait); }

.th-base { background: var(--sunken) !important; }
.th-fire { background: var(--status-run-soft) !important; color: var(--status-run) !important; }
.th-market { background: var(--status-wait-soft) !important; color: var(--status-wait) !important; }

.row-pulse td, .row-pulse th {
  background: var(--status-ok-soft) !important;
  transition: background-color 0.4s ease;
}

.formula-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 7px;
  border-radius: var(--r-tag);
  background: var(--sunken);
  color: var(--ink);
  border: 1px solid var(--line-strong);
  font-weight: 650;
  font-size: 12px;
}

.formula-pill.is-risk {
  background: var(--status-bad-soft);
  border-color: var(--status-bad);
  color: var(--status-bad);
}

.pk-banner {
  padding: 8px 12px;
  border-radius: 6px;
  background: var(--brand-soft);
  color: var(--brand);
  font-size: 12.5px;
  margin-bottom: 10px;
}

.diag-bar {
  display: flex;
  gap: 18px;
  flex-wrap: wrap;
  padding: 9px 14px;
  background: var(--sunken);
  border-radius: 6px;
  margin-bottom: 10px;
  font-size: 12.5px;
}

.diff-card {
  padding: 12px 14px;
  border-radius: 6px;
  border: 1px solid var(--line);
  background: var(--sunken);
}

.diff-card.del {
  border-color: var(--status-bad);
  background: var(--status-bad-soft);
}

.diff-card.returned {
  opacity: 0.65;
}

.dc-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}

.dc-reason {
  margin: 0 0 8px;
  font-size: 12.5px;
  color: var(--ink-muted);
}

.diff-grid {
  display: grid;
  gap: 6px;
}

.diff-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  flex-wrap: wrap;
}

.df-name {
  min-width: 130px;
  font-weight: 600;
  color: var(--ink-muted);
}

.df-old {
  padding: 2px 7px;
  border-radius: var(--r-xs);
  background: var(--status-bad-soft);
  color: var(--status-bad);
  text-decoration: line-through;
}

.df-new {
  padding: 2px 7px;
  border-radius: var(--r-xs);
  background: var(--status-ok-soft);
  color: var(--status-ok);
  font-weight: 650;
}

.del-confirm {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px dashed var(--line-strong);
}

.collision-banner {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 14px 16px;
  border-radius: var(--r-sm);
  background: var(--status-bad-soft);
  border: 1px solid var(--status-bad);
  color: var(--status-bad);
  font-size: 13px;
}

.dd-report-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.dd-mini-num {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--ink-muted);
}

.dd-mini-num input {
  width: 56px;
  height: 30px;
  padding: 0 6px;
}

.dd-sheet-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.excel-preview {
  border: 1px solid var(--line-strong);
  border-radius: var(--r-sm);
  overflow: auto;
  background: var(--surface);
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.excel-preview::-webkit-scrollbar {
  display: none;
}

.ep-title {
  text-align: center;
  font-weight: 700;
  font-size: 14.5px;
  padding: 10px;
  border-bottom: 1px solid var(--line);
}

.ep-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.ep-table th, .ep-table td {
  border: 1px solid var(--line);
  padding: 7px 9px;
  white-space: nowrap;
}

.ep-g1 { background: var(--inverse-surface); color: var(--inverse-ink); }
.ep-g2 { background: var(--primary); color: var(--on-primary); }
.ep-g3 { background: #b4690e; color: #ffffff; }

.dd-add-field-bar {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
  margin-bottom: 10px;
}

.dd-add-field-bar > input {
  height: 32px;
}

.dd-add-field-bar > input:first-child {
  flex: 1;
  min-width: 180px;
}

.ug-list {
  display: grid;
  gap: 8px;
}

.ug-card {
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--sunken);
  display: grid;
  gap: 7px;
}

.ug-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.ug-title {
  min-width: 0;
}

.ug-head strong {
  display: block;
  font-size: 13px;
}

.ug-head small {
  font-size: 11.5px;
  color: var(--ink-soft);
}

.ug-head-acts {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
}

.ug-toggle-tag {
  cursor: pointer;
  border: none;
  flex-shrink: 0;
}

.ug-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 11.5px;
  color: var(--ink-muted);
}

.wiz-steps {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  margin-bottom: 14px;
  font-size: 13px;
  color: var(--ink-soft);
}

.wiz-steps span.active {
  color: var(--brand-2);
  font-weight: 700;
}

.dd-batch-launch {
  padding: 20px 18px;
  border-radius: 8px;
  border: 1px dashed var(--line-strong);
  background: var(--sunken);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.dbl-info strong {
  display: block;
  font-size: 14px;
  color: var(--ink);
  margin-bottom: 6px;
}

.dbl-info p {
  margin: 0;
  font-size: 12.5px;
  color: var(--ink-muted);
  line-height: 1.65;
}

.dbl-info b {
  color: var(--ink);
}

.dbl-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.dd-batch-mask {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: rgba(15, 23, 42, 0.52);
  backdrop-filter: blur(2px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.dd-batch-modal {
  width: min(1240px, 95vw);
  max-height: 86vh;
  background: var(--surface);
  border: 1px solid var(--line-strong);
  border-radius: 12px;
  box-shadow: 0 24px 60px rgba(15, 23, 42, 0.28);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.dbm-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 18px;
  border-bottom: 1px solid var(--line);
  background: var(--sunken);
}

.dbm-head h3 {
  margin: 0 0 3px;
  font-size: 15px;
  color: var(--ink);
}

.dbm-head small {
  font-size: 12px;
  color: var(--ink-muted);
}

.dbm-head b {
  color: var(--primary);
}

.dbm-close {
  width: 30px;
  height: 30px;
  border-radius: 6px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
}

.dbm-close:hover {
  border-color: var(--primary);
  color: var(--primary);
}

.dbm-body {
  flex: 1;
  min-height: 0;
  padding: 14px 18px;
  overflow: auto;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.dbm-body::-webkit-scrollbar {
  display: none;
}

.dbm-table-wrap {
  max-block-size: 56vh;
}

.dbm-table input.field-input {
  height: 32px;
  padding: 0 8px;
  font-size: 12.5px;
  width: 100%;
}

.dbm-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 18px;
  border-top: 1px solid var(--line);
  background: var(--sunken);
}
</style>
