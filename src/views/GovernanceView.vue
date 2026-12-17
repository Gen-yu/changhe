<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import {
  Layers, PhoneCall, CheckCircle2, Siren, Download, Search, ArrowRight, Navigation, BarChart3, Users,
  ChevronRight, ArrowUpDown, ArrowUp, ArrowDown
} from 'lucide-vue-next'
import AppShell from '../components/AppShell.vue'
import {
  store, COMMUNITIES, GRID_DUTIES, getCurrentRole, getEffectiveCommunity, addAuditLog, showToast
} from '../store/appStore'
import { exportRealCsv } from '../utils/exportFile'

const router = useRouter()
const role = computed(() => getCurrentRole())
const scope = computed(() => getEffectiveCommunity())
const keyword = ref('')
const healthFilter = ref('全部')
const sortKey = ref('hotlineOnTime')
const sortOrder = ref('asc')

function toggleSort(key) {
  if (sortKey.value === key) {
    sortOrder.value = sortOrder.value === 'asc' ? 'desc' : 'asc'
  } else {
    sortKey.value = key
    sortOrder.value = key === 'hotlineOnTime' ? 'asc' : 'desc'
  }
}

function getHealthRateColor(c) {
  if (c.health === 'bad') return 'var(--status-bad)'
  if (c.health === 'warn') return 'var(--status-wait)'
  return 'var(--status-ok, #16a34a)'
}

function getRateBarPct(rate) {
  // 将 85%–100% 区间映射到 18%–100% 视觉进度，既保留真实大小区分又直观呈现差距
  const clamped = Math.max(85, Math.min(100, Number(rate) || 85))
  return Math.round(18 + ((clamped - 85) / 15) * 82)
}

const visibleComms = computed(() =>
  COMMUNITIES.filter((c) => scope.value === '全街道' || c.name === scope.value)
)

const scopedEvents = computed(() =>
  store.events.filter((e) => scope.value === '全街道' || e.community === scope.value)
)

const scopedPolice = computed(() =>
  store.policeAlerts.filter((p) => scope.value === '全街道' || p.community === scope.value)
)

const totals = computed(() => {
  const list = visibleComms.value
  const evs = scopedEvents.value
  const hotline = list.reduce((a, c) => a + (c.gov.hotline12345 || 0), 0)
  const hotlineOnTime = list.length
    ? +(list.reduce((a, c) => a + (c.gov.hotlineOnTime || 95), 0) / list.length).toFixed(1)
    : 0
  const selfClosed = list.reduce((a, c) => a + (c.gov.selfClosed || 0), 0)
  const openEvents = evs.filter((e) => e.stage !== '已办结').length
  const doneEvents = evs.filter((e) => e.stage === '已办结').length
  const closeRate = evs.length ? +((doneEvents / evs.length) * 100).toFixed(1) : 100
  const liveHotlineOpen = evs.filter((e) => e.source === '12345热线' && e.stage !== '已办结').length
  const gridStaff = list.reduce((a, c) => a + c.gridStaff, 0)
  const grids = list.reduce((a, c) => a + c.grids, 0)
  return {
    hotline,
    hotlineOnTime,
    selfClosed,
    openEvents,
    doneEvents,
    closeRate,
    liveHotlineOpen,
    gridStaff,
    grids
  }
})

const GOV_DUTIES = GRID_DUTIES.filter((d) => d.domain !== 'safety')

const categoryStats = computed(() => {
  const evs = scopedEvents.value.filter((e) => e.category !== '公共安全隐患排查')
  const total = Math.max(1, evs.length)
  return GOV_DUTIES.map((d) => {
    const matched = evs.filter((e) => e.category === d.name)
    const count = matched.length
    const open = matched.filter((e) => e.stage !== '已办结').length
    const selfClosed = matched.filter((e) => e.handleMode === '自办闭环').length
    return {
      name: d.name,
      short: d.short,
      summary: d.summary,
      count,
      open,
      selfClosed,
      pct: Math.round((count / total) * 100),
      color: d.color
    }
  })
})

const govDutyHighlights = computed(() => {
  const evs = scopedEvents.value
  return {
    disputes: evs.filter((e) => e.category === '矛盾纠纷排查化解').length,
    security: evs.filter((e) => e.category === '治安防范协管').length,
    keyPersons: evs.filter((e) => e.category === '重点人员协管').length,
    lawPromo: evs.filter((e) => e.category === '法律法规政策宣传').length
  }
})

const filteredComms = computed(() => {
  const kw = keyword.value.trim()
  const dir = sortOrder.value === 'asc' ? 1 : -1
  return visibleComms.value
    .filter((c) => {
      if (healthFilter.value === '标杆' && c.health !== 'ok') return false
      if (healthFilter.value === '关注督办' && c.health === 'ok') return false
      if (kw && !`${c.name}${c.lead}`.includes(kw)) return false
      return true
    })
    .slice()
    .sort((a, b) => {
      const av = a.gov[sortKey.value] ?? 0
      const bv = b.gov[sortKey.value] ?? 0
      if (av !== bv) return (av - bv) * dir
      return a.gov.hotlineOnTime - b.gov.hotlineOnTime
    })
})

const filteredSummary = computed(() => {
  const list = filteredComms.value
  const hotline = list.reduce((acc, c) => acc + (c.gov.hotline12345 || 0), 0)
  const selfClosed = list.reduce((acc, c) => acc + (c.gov.selfClosed || 0), 0)
  const avgOnTime = list.length
    ? (list.reduce((acc, c) => acc + (c.gov.hotlineOnTime || 0), 0) / list.length).toFixed(1)
    : '0.0'
  const bad = list.filter((c) => c.health === 'bad').length
  const warn = list.filter((c) => c.health === 'warn').length
  const ok = list.filter((c) => c.health === 'ok').length
  return { count: list.length, hotline, selfClosed, avgOnTime, bad, warn, ok }
})

function inspectCommunityEvents(c) {
  if (!role.value.allowedRoutes.includes('/grid')) {
    showToast('当前角色未获网格事件办理中心访问权限')
    return
  }
  if (role.value.scope === '全街道') {
    store.selectedCommunity = c.name
  }
  router.push({ path: '/grid', query: { tab: 'triage' } })
}

function exportGovernanceCsv() {
  exportRealCsv(
    `长河街道社会治理总览台账_${scope.value}`,
    ['社区名称', '社区书记', '责任网格(个)', '专职网格员(名)', '12345热线(件)', '24h按期办结率(%)', '网格自办闭环(件)', '治理达标率(%)', '体检状态'],
    filteredComms.value.map((c) => [
      c.name, c.lead, c.grids, c.gridStaff, c.gov.hotline12345, c.gov.hotlineOnTime, c.gov.selfClosed, c.gov.passRate,
      c.health === 'bad' ? '重点督办' : c.health === 'warn' ? '重点关注' : '标杆平稳'
    ])
  )
  addAuditLog(`导出「${scope.value}」社会治理总览台账（${filteredComms.value.length} 个社区）`, '授权导出')
  showToast(`已导出 ${filteredComms.value.length} 个社区的社会治理总览台账 CSV`)
}
</script>

<template>
  <AppShell title="社会治理 · 网格治理与平安综治总览" :subtitle="`${scope}矛盾纠纷化解、治安防范协管、重点人员走访（脱敏）、法治宣传与 12345 热线 24h 态势`">
    <!-- 顶部社会治理 4 张核心概览卡 -->
    <div class="grid-4" style="margin-bottom: 0">
      <div class="sit-card">
        <span>12345 热线 24h 按期率</span>
        <strong class="num" style="font-size: 22px; color: var(--primary)">{{ totals.hotlineOnTime }}%</strong>
        <span class="tag st-run">本月 {{ totals.hotline }} 件 · 在办 {{ totals.liveHotlineOpen }} 件</span>
      </div>
      <div class="sit-card">
        <span>网格员现场自办闭环</span>
        <strong class="num" style="font-size: 22px; color: var(--ok, #16a34a)">{{ totals.selfClosed }} 件</strong>
        <span class="tag st-ok">小事不出网格 · 抄送留痕</span>
      </div>
      <div class="sit-card">
        <span>台账事件闭环率</span>
        <strong class="num" style="font-size: 22px">{{ totals.closeRate }}%</strong>
        <span class="tag" :class="totals.openEvents > 0 ? 'st-warn' : 'st-ok'">已结 {{ totals.doneEvents }} · 在办 {{ totals.openEvents }} 件</span>
      </div>
      <div class="sit-card">
        <span>治安协管 / 重点人员（脱敏）</span>
        <strong class="num" style="font-size: 22px">{{ govDutyHighlights.security }} / {{ govDutyHighlights.keyPersons }} 件</strong>
        <span class="tag st-neutral">警网联勤 {{ scopedPolice.length }} 条 · 普法 {{ govDutyHighlights.lawPromo }} 场</span>
      </div>
    </div>

    <!-- 快捷联调公共网格中心工具条 -->
    <section class="panel gov-bridge-bar">
      <div class="gbb-left">
        <div class="search-mini">
          <Search :size="13" />
          <input v-model="keyword" type="search" placeholder="搜索社区或书记姓名" />
        </div>
        <div style="display: flex; gap: 5px">
          <button
            v-for="hf in ['全部', '关注督办', '标杆']"
            :key="hf"
            type="button"
            class="btn sm"
            :class="{ primary: healthFilter === hf }"
            @click="healthFilter = hf"
          >
            {{ hf }}
          </button>
        </div>
      </div>
      <div class="gbb-actions">
        <button type="button" class="btn sm" @click="exportGovernanceCsv">
          <Download :size="14" /> 导出治理总览台账
        </button>
        <button v-if="role.allowedRoutes.includes('/grid')" type="button" class="btn sm" @click="router.push({ path: '/grid', query: { tab: 'patrol' } })">
          <Navigation :size="14" /> 轨迹督办 ›
        </button>
        <button v-if="role.allowedRoutes.includes('/grid')" type="button" class="btn sm" @click="router.push({ path: '/grid', query: { tab: 'analysis' } })">
          <BarChart3 :size="14" /> 工作量打印 ›
        </button>
        <button v-if="role.allowedRoutes.includes('/grid')" type="button" class="btn sm primary" @click="router.push({ path: '/grid', query: { tab: 'triage' } })">
          <PhoneCall :size="14" /> 前往网格中心办件 <ArrowRight :size="13" />
        </button>
      </div>
    </section>

    <!-- 主体双栏：左 17+1 社区治理体检与 12345 考核表，右四类事件构成 + 警网联勤 -->
    <div class="gov-2col">
      <section class="panel gov-ledger-panel">
        <div class="panel-head gov-ledger-head">
          <h2><Layers :size="15" /> 17+1 社区 12345 热线效能与治理体检</h2>
          <div class="gov-head-meta num">
            <span v-if="filteredSummary.bad" class="ghm-item is-bad"><i></i>督办 {{ filteredSummary.bad }}</span>
            <span v-if="filteredSummary.warn" class="ghm-item is-warn"><i></i>关注 {{ filteredSummary.warn }}</span>
            <span v-if="filteredSummary.ok" class="ghm-item is-ok"><i></i>标杆 {{ filteredSummary.ok }}</span>
            <span class="ghm-sep" aria-hidden="true"></span>
            <span class="ghm-total">{{ filteredSummary.count }} / {{ visibleComms.length }} 社区</span>
          </div>
        </div>
        <div class="table-wrapper gov-table-wrap" tabindex="0" role="region" aria-label="17+1 社区 12345 热线效能与治理体检对账表">
          <table class="data-table gov-ledger-table">
            <colgroup>
              <col class="col-comm" />
              <col class="col-grid" />
              <col class="col-hotline" />
              <col class="col-rate" />
              <col class="col-closed" />
              <col class="col-health" />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">社区 / 书记</th>
                <th scope="col" class="num">网格配置</th>
                <th scope="col" class="num">
                  <button type="button" class="th-sort-btn" :class="{ active: sortKey === 'hotline12345' }" @click="toggleSort('hotline12345')">
                    <span>12345热线</span>
                    <ArrowUp v-if="sortKey === 'hotline12345' && sortOrder === 'asc'" :size="12" />
                    <ArrowDown v-else-if="sortKey === 'hotline12345' && sortOrder === 'desc'" :size="12" />
                    <ArrowUpDown v-else :size="11" class="sort-idle" />
                  </button>
                </th>
                <th scope="col" class="num">
                  <button type="button" class="th-sort-btn" :class="{ active: sortKey === 'hotlineOnTime' }" @click="toggleSort('hotlineOnTime')">
                    <span>24h按期率</span>
                    <ArrowUp v-if="sortKey === 'hotlineOnTime' && sortOrder === 'asc'" :size="12" />
                    <ArrowDown v-else-if="sortKey === 'hotlineOnTime' && sortOrder === 'desc'" :size="12" />
                    <ArrowUpDown v-else :size="11" class="sort-idle" />
                  </button>
                </th>
                <th scope="col" class="num">
                  <button type="button" class="th-sort-btn" :class="{ active: sortKey === 'selfClosed' }" @click="toggleSort('selfClosed')">
                    <span>自办闭环</span>
                    <ArrowUp v-if="sortKey === 'selfClosed' && sortOrder === 'asc'" :size="12" />
                    <ArrowDown v-else-if="sortKey === 'selfClosed' && sortOrder === 'desc'" :size="12" />
                    <ArrowUpDown v-else :size="11" class="sort-idle" />
                  </button>
                </th>
                <th scope="col" class="col-health-head">治理体检</th>
              </tr>
            </thead>
            <tbody v-if="filteredComms.length">
              <tr
                v-for="c in filteredComms"
                :key="c.id"
                class="gov-ledger-row"
                :class="`is-${c.health}`"
                title="点击查看该社区网格办理事件"
                @click="inspectCommunityEvents(c)"
              >
                <th scope="row" class="comm-cell">
                  <div class="comm-name-line">
                    <span class="comm-name">{{ c.name }}</span>
                    <span v-if="c.isIndustrial" class="comm-ind-chip">产业</span>
                  </div>
                  <div class="comm-lead">书记 · {{ c.lead }}</div>
                </th>
                <td class="num grid-cell">
                  <span class="grid-pair"><b>{{ c.grids }}</b><small>格</small><em>/</em><b>{{ c.gridStaff }}</b><small>人</small></span>
                </td>
                <td class="num metric-cell">
                  <span class="metric-val">{{ c.gov.hotline12345 }}</span><small class="metric-unit">件</small>
                </td>
                <td class="num rate-cell">
                  <div class="rate-box">
                    <strong class="rate-val" :style="{ color: getHealthRateColor(c) }">
                      {{ Number(c.gov.hotlineOnTime).toFixed(1) }}%
                    </strong>
                    <div class="rate-bar-track" aria-hidden="true">
                      <span
                        class="rate-bar-fill"
                        :style="{ width: getRateBarPct(c.gov.hotlineOnTime) + '%', background: getHealthRateColor(c) }"
                      ></span>
                    </div>
                  </div>
                </td>
                <td class="num metric-cell">
                  <span class="metric-val">{{ c.gov.selfClosed }}</span><small class="metric-unit">件</small>
                </td>
                <td class="health-cell">
                  <div class="health-cell-inner">
                    <span class="tag" :class="c.health === 'bad' ? 'st-bad' : c.health === 'warn' ? 'st-warn' : 'st-ok'">
                      {{ c.health === 'bad' ? '重点督办' : c.health === 'warn' ? '重点关注' : '标杆平稳' }}
                    </span>
                    <ChevronRight :size="14" class="row-chev" />
                  </div>
                </td>
              </tr>
            </tbody>
            <tbody v-else>
              <tr class="empty-row">
                <td colspan="6">
                  <div class="empty-box gov-empty-box">
                    <span>未匹配到符合条件的社区，请调整搜索关键词或体检筛选</span>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="gov-ledger-foot">
          <div class="glf-stats num">
            <span>热线合计 <b>{{ filteredSummary.hotline }}</b> 件</span>
            <span class="glf-dot">·</span>
            <span>平均按期率 <b>{{ filteredSummary.avgOnTime }}%</b></span>
            <span class="glf-dot">·</span>
            <span>自办闭环 <b>{{ filteredSummary.selfClosed.toLocaleString() }}</b> 件</span>
          </div>
          <span class="glf-hint">点击任意社区行直达网格办件 <ChevronRight :size="12" /></span>
        </div>
      </section>

      <div class="gov-right-col">
        <!-- 社会治理事件分类分布（矛盾化解/治安协管/重点人员/法治宣传/基础采集） -->
        <section class="panel">
          <div class="panel-head">
            <h2><CheckCircle2 :size="15" /> 社会治理事件分类分布</h2>
            <span class="num">共 {{ categoryStats.reduce((a, c) => a + c.count, 0) }} 件</span>
          </div>
          <div class="panel-body gov-cat-bars">
            <button
              v-for="cat in categoryStats"
              :key="cat.name"
              type="button"
              class="gov-cat-row"
              @click="role.allowedRoutes.includes('/grid') ? router.push({ path: '/grid', query: { tab: 'triage', cat: cat.name } }) : showToast('当前角色未获网格事件办理中心访问权限')"
            >
              <div class="gcr-head">
                <span><i :style="{ background: cat.color }"></i>{{ cat.name }}</span>
                <small class="num">共 {{ cat.count }} 件 · 在办 <b>{{ cat.open }}</b> · 自办 {{ cat.selfClosed }}</small>
              </div>
              <div class="gcr-track">
                <i :style="{ width: Math.max(cat.pct, 6) + '%', background: cat.color }"></i>
              </div>
            </button>
          </div>
        </section>

        <!-- 警网联勤动态通报 -->
        <section class="panel" style="flex: 1">
          <div class="panel-head">
            <h2><Siren :size="15" /> 警网联勤联动通报</h2>
            <span class="num">{{ scopedPolice.length }} 条</span>
          </div>
          <div class="panel-body police-list-wrap">
            <div v-for="pa in scopedPolice" :key="pa.id" class="police-card">
              <div class="pc-top">
                <span class="tag st-bad">{{ pa.type }}</span>
                <strong>{{ pa.community }}</strong>
                <span class="num" style="margin-left: auto; font-size: 11px; color: var(--ink-soft)">{{ pa.time }}</span>
              </div>
              <p>{{ pa.summary }}</p>
              <div class="pc-foot">
                <small><Users :size="11" /> 协同联动：辖区派出所 + 社区网格站</small>
                <span class="tag st-ok">{{ pa.status }}</span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  </AppShell>
</template>

<style scoped>
.gov-bridge-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 14px;
}

.gbb-left,
.gbb-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.search-mini {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0 9px;
  height: 30px;
  border-radius: 6px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  color: var(--ink-soft);
}

.search-mini input {
  border: none;
  outline: none;
  background: transparent;
  font-size: 12px;
  color: var(--ink);
  width: 150px;
}

.gov-2col {
  display: grid;
  grid-template-columns: minmax(0, 1.58fr) minmax(0, 1fr);
  gap: 14px;
  align-items: stretch;
}

.gov-right-col {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.gov-ledger-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-width: 0;
}

.gov-ledger-head {
  gap: 10px;
}

.gov-head-meta {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-size: 12px;
  color: var(--ink-muted);
  flex-wrap: wrap;
}

.ghm-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-weight: 600;
}

.ghm-item i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  display: inline-block;
}

.ghm-item.is-bad { color: var(--status-bad); }
.ghm-item.is-bad i { background: var(--dot-bad, var(--status-bad)); }
.ghm-item.is-warn { color: var(--status-wait); }
.ghm-item.is-warn i { background: var(--dot-wait, var(--status-wait)); }
.ghm-item.is-ok { color: var(--status-ok); }
.ghm-item.is-ok i { background: var(--dot-ok, var(--status-ok)); }

.ghm-sep {
  width: 1px;
  height: 11px;
  background: var(--line-strong);
}

.ghm-total {
  color: var(--ink-soft);
  font-weight: 600;
}

.gov-table-wrap {
  flex: 1 1 auto;
  max-block-size: 598px;
  overflow-y: auto;
  overflow-x: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--line-strong) transparent;
}

.gov-table-wrap::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

.gov-table-wrap::-webkit-scrollbar-track {
  background: transparent;
}

.gov-table-wrap::-webkit-scrollbar-thumb {
  background: var(--line-strong);
  border-radius: 999px;
}

.gov-ledger-table {
  width: 100%;
  table-layout: fixed;
  min-width: 630px;
}

.gov-ledger-table col.col-comm { width: 24%; }
.gov-ledger-table col.col-grid { width: 13%; }
.gov-ledger-table col.col-hotline { width: 13%; }
.gov-ledger-table col.col-rate { width: 17.5%; }
.gov-ledger-table col.col-closed { width: 12.5%; }
.gov-ledger-table col.col-health { width: 20%; }

.gov-ledger-table :deep(thead th),
.gov-ledger-table thead th {
  padding: 10px 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-soft);
  background: var(--sunken);
  border-top: 0 !important;
  border-bottom: 1px solid var(--line-strong);
  white-space: nowrap;
}

.gov-ledger-table thead th:first-child,
.gov-ledger-table tbody th:first-child {
  padding-left: 20px;
}

.gov-ledger-table thead th:last-child,
.gov-ledger-table tbody td:last-child {
  padding-right: 16px;
}

.gov-ledger-table thead th.col-health-head {
  text-align: right;
  padding-right: 36px;
}

.th-sort-btn {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 3px;
  padding: 2px 4px;
  margin-right: -4px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  transition: color 0.15s ease, background-color 0.15s ease;
}

.th-sort-btn:hover,
.th-sort-btn.active {
  color: var(--ink);
  background: var(--state-hover);
}

.th-sort-btn .sort-idle {
  opacity: 0.45;
}

.gov-ledger-table tbody th,
.gov-ledger-table tbody td {
  padding: 10px 8px;
  white-space: nowrap;
  border-bottom: 1px solid var(--line);
  transition: background-color 0.16s ease;
}

.gov-ledger-row {
  cursor: pointer;
}

.gov-ledger-row.is-bad th,
.gov-ledger-row.is-bad td {
  background: color-mix(in srgb, var(--status-bad-soft) 36%, var(--surface));
}

.gov-ledger-row.is-bad th:first-child {
  box-shadow: inset 3px 0 0 var(--status-bad);
}

.gov-ledger-row.is-warn th:first-child {
  box-shadow: inset 3px 0 0 var(--dot-wait, var(--status-wait));
}

.gov-ledger-row:hover th,
.gov-ledger-row:hover td {
  background: var(--state-hover) !important;
}

.comm-cell {
  line-height: 1.3;
}

.comm-name-line {
  display: flex;
  align-items: center;
  gap: 6px;
}

.comm-name {
  font-size: 13.5px;
  font-weight: 650;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
}

.comm-ind-chip {
  display: inline-flex;
  align-items: center;
  padding: 0 5px;
  height: 17px;
  border-radius: 3px;
  background: var(--status-run-soft);
  color: var(--status-run);
  font-size: 10.5px;
  font-weight: 650;
  flex-shrink: 0;
}

.comm-lead {
  margin-top: 2px;
  font-size: 11.5px;
  font-weight: 400;
  color: var(--ink-soft);
}

.grid-pair {
  display: inline-flex;
  align-items: baseline;
  gap: 1px;
  font-size: 12.5px;
  color: var(--ink-muted);
}

.grid-pair b {
  font-weight: 600;
  color: var(--ink);
}

.grid-pair small {
  font-size: 11px;
  color: var(--ink-soft);
}

.grid-pair em {
  font-style: normal;
  color: var(--ink-faint);
  margin: 0 3px;
}

.metric-val {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ink);
}

.metric-unit {
  margin-left: 2px;
  font-size: 11px;
  color: var(--ink-soft);
  font-weight: 400;
}

.rate-box {
  display: inline-flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
  width: 78px;
}

.rate-val {
  font-size: 13.5px;
  font-weight: 700;
  line-height: 1.1;
}

.rate-bar-track {
  width: 100%;
  height: 4px;
  border-radius: 999px;
  background: var(--line);
  overflow: hidden;
}

.rate-bar-fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  transition: width 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}

.health-cell-inner {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  width: 100%;
}

.row-chev {
  color: var(--ink-faint);
  opacity: 0.45;
  flex-shrink: 0;
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.18s ease, color 0.18s ease;
}

.gov-ledger-row:hover .row-chev {
  color: var(--primary);
  opacity: 1;
  transform: translateX(3px);
}

.gov-ledger-row:hover .comm-name {
  color: var(--primary);
}

.empty-row td {
  border-bottom: 0;
}

.gov-empty-box {
  padding: 40px 20px;
  font-size: 13px;
}

.gov-ledger-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 10px 20px;
  border-top: 1px solid var(--line);
  background: var(--sunken);
  font-size: 12px;
  color: var(--ink-soft);
}

.glf-stats {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.glf-stats b {
  color: var(--ink);
  font-weight: 650;
}

.glf-dot {
  color: var(--ink-faint);
}

.glf-hint {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  color: var(--ink-soft);
  font-size: 11.5px;
}

@media (max-width: 1200px) {
  .gov-2col {
    grid-template-columns: 1fr;
  }
  .gov-table-wrap {
    max-block-size: 460px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .row-chev,
  .rate-bar-fill,
  .th-sort-btn,
  .gov-ledger-table tbody th,
  .gov-ledger-table tbody td {
    transition: none;
  }
}

.gov-cat-bars {
  display: grid;
  gap: 10px;
}

.gov-cat-row {
  border: 1px solid var(--line);
  border-radius: 7px;
  background: var(--sunken);
  padding: 8px 10px;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease;
}

.gov-cat-row:hover {
  border-color: var(--primary);
}

.gcr-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12.5px;
  margin-bottom: 6px;
}

.gcr-head span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 700;
  color: var(--ink);
}

.gcr-head i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.gcr-head small {
  color: var(--ink-muted);
}

.gcr-track {
  height: 6px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.08);
  overflow: hidden;
}

.gcr-track i {
  display: block;
  height: 100%;
  border-radius: 999px;
}

.police-list-wrap {
  display: grid;
  gap: 9px;
  max-height: 270px;
  overflow-y: auto;
}

.police-card {
  padding: 9px 11px;
  border-radius: 7px;
  border: 1px solid var(--line);
  background: var(--sunken);
}

.pc-top {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 5px;
  font-size: 12.5px;
}

.police-card p {
  margin: 0 0 6px;
  font-size: 12px;
  color: var(--ink-muted);
  line-height: 1.5;
}

.pc-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.pc-foot small {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: var(--ink-soft);
}
</style>
