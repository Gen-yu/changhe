<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import {
  ShieldAlert, CheckCircle2, AlertTriangle, Flame, Download, Search, ArrowRight, Table2,
  ArrowUpDown, ArrowUp, ArrowDown
} from 'lucide-vue-next'
import AppShell from '../components/AppShell.vue'
import {
  store, COMMUNITIES, isSafetyCategory, getSafetyHazardBreakdown,
  getCurrentRole, getEffectiveCommunity, addAuditLog, showToast
} from '../store/appStore'
import { exportRealCsv } from '../utils/exportFile'

const router = useRouter()
const role = computed(() => getCurrentRole())
const scope = computed(() => getEffectiveCommunity())
const keyword = ref('')
const onlyOpen = ref(false)
const activeHazardType = ref('') // '' | 消防安全隐患 | 交通安全隐患 | 市场安全隐患 | 人身安全隐患
const sortKey = ref('open') // 'open' | 'fixed' | 'coverage'
const sortOrder = ref('desc')

function toggleSort(key) {
  if (sortKey.value === key) {
    sortOrder.value = sortOrder.value === 'asc' ? 'desc' : 'asc'
  } else {
    sortKey.value = key
    sortOrder.value = key === 'coverage' ? 'asc' : 'desc'
  }
}

function getOpenCount(c) {
  return Math.max(0, (c.safety.hazards || 0) - (c.safety.fixed || 0))
}

function getSafetyLevel(c) {
  const open = getOpenCount(c)
  if (open >= 3) return 'bad'
  if (open > 0) return 'warn'
  return 'ok'
}

function getCoverageColor(cov) {
  if (cov < 93) return 'var(--status-bad)'
  if (cov < 96) return 'var(--status-wait)'
  return 'var(--status-ok, #16a34a)'
}

function getCoverageBarPct(cov) {
  const clamped = Math.max(85, Math.min(100, Number(cov) || 85))
  return Math.round(18 + ((clamped - 85) / 15) * 82)
}

const watchPlaces = computed(() => store.safetyWatchPlaces || [])

const visibleComms = computed(() =>
  COMMUNITIES.filter((c) => scope.value === '全街道' || c.name === scope.value)
)

const filteredComms = computed(() => {
  const kw = keyword.value.trim()
  const dir = sortOrder.value === 'asc' ? 1 : -1
  return visibleComms.value
    .filter((c) => !onlyOpen.value || getOpenCount(c) > 0)
    .filter((c) => !kw || `${c.name}${c.lead}`.includes(kw))
    .slice()
    .sort((a, b) => {
      const getVal = (c) => {
        if (sortKey.value === 'open') return getOpenCount(c)
        if (sortKey.value === 'fixed') return c.safety.fixed || 0
        return c.safety.coverage || 0
      }
      const av = getVal(a)
      const bv = getVal(b)
      if (av !== bv) return (av - bv) * dir
      return getOpenCount(b) - getOpenCount(a)
    })
})

const filteredSummary = computed(() => {
  const list = filteredComms.value
  const regEnt = list.reduce((a, c) => a + (c.safety.regEnt || 0), 0)
  const nineSmall = list.reduce((a, c) => a + (c.safety.nineSmall || 0), 0)
  const open = list.reduce((a, c) => a + getOpenCount(c), 0)
  const avgCov = list.length
    ? (list.reduce((a, c) => a + (c.safety.coverage || 0), 0) / list.length).toFixed(1)
    : '0.0'
  const bad = list.filter((c) => getSafetyLevel(c) === 'bad').length
  const warn = list.filter((c) => getSafetyLevel(c) === 'warn').length
  const ok = list.filter((c) => getSafetyLevel(c) === 'ok').length
  return { count: list.length, regEnt, nineSmall, open, avgCov, bad, warn, ok }
})

const scopedWatchPlaces = computed(() =>
  watchPlaces.value.filter((p) => scope.value === '全街道' || p.community === scope.value)
)

const filteredPlaces = computed(() => {
  const kw = keyword.value.trim()
  return scopedWatchPlaces.value.filter((p) => {
    if (activeHazardType.value && p.hazardType !== activeHazardType.value) return false
    if (onlyOpen.value && p.risk !== '待整改') return false
    if (kw && !`${p.name}${p.community}${p.category}${p.hazardType || ''}${p.detail}`.includes(kw)) return false
    return true
  })
})

const scopedSafetyEvents = computed(() =>
  store.events.filter((e) => isSafetyCategory(e.category) && (scope.value === '全街道' || e.community === scope.value))
)

const safetyOpenEvents = computed(() =>
  scopedSafetyEvents.value.filter((e) => e.stage !== '已办结')
)

const hazardBreakdown = computed(() =>
  getSafetyHazardBreakdown(scopedSafetyEvents.value, scopedWatchPlaces.value)
)

const totals = computed(() => {
  const list = visibleComms.value
  const regEnt = list.reduce((a, c) => a + c.safety.regEnt, 0)
  const nineSmall = list.reduce((a, c) => a + c.safety.nineSmall, 0)
  const hazards = list.reduce((a, c) => a + c.safety.hazards, 0)
  const fixed = list.reduce((a, c) => a + c.safety.fixed, 0)
  const openHazards = Math.max(0, hazards - fixed)
  const fixRate = hazards ? +((fixed / hazards) * 100).toFixed(1) : 100
  const avgCov = list.length ? +(list.reduce((a, c) => a + c.safety.coverage, 0) / list.length).toFixed(1) : 0
  const floodPts = list.reduce((a, c) => a + c.env.floodPts, 0)
  const firePts = list.reduce((a, c) => a + c.env.firePts, 0)
  return { regEnt, nineSmall, hazards, fixed, openHazards, fixRate, avgCov, floodPts, firePts }
})

function markPlaceCleared(place) {
  if (!role.value.canCloseEvent) {
    showToast('仅街道级管理员具备安全隐患最终复核销号权限')
    return
  }
  place.risk = '排查达标'
  addAuditLog(`安全隐患复核销号：「${place.name}（${place.community}）」已验收达标`, '隐患销号')
  showToast(`已将「${place.name}」复核销号为排查达标并持久落库`)
}

function exportSafetyCsv() {
  exportRealCsv(
    `长河街道安全生产隐患台账_${scope.value}`,
    ['社区名称', '责任书记', '监管企业(家)', '九小场所(家)', '累计隐患(处)', '已销号(处)', '待整改(处)', '隐患销号率(%)', '检查覆盖率(%)', '防汛点/防火点'],
    filteredComms.value.map((c) => {
      const open = Math.max(0, c.safety.hazards - c.safety.fixed)
      const rate = c.safety.hazards ? +((c.safety.fixed / c.safety.hazards) * 100).toFixed(1) : 100
      return [c.name, c.lead, c.safety.regEnt, c.safety.nineSmall, c.safety.hazards, c.safety.fixed, open, rate, c.safety.coverage, `${c.env.floodPts}/${c.env.firePts}`]
    })
  )
  addAuditLog(`导出「${scope.value}」安全生产隐患与九小场所台账（${filteredComms.value.length} 个社区）`, '授权导出')
  showToast(`已导出 ${filteredComms.value.length} 个社区的安全生产台账 CSV`)
}
</script>

<template>
  <AppShell title="安全生产 · 四大类公共安全隐患排查与场所盯防" :subtitle="`${scope}消防安全、交通安全、市场安全、人身安全四类隐患销号督办与重点场所盯防`">
    <!-- 顶部安全生产核心指标 -->
    <div class="grid-4" style="margin-bottom: 0">
      <div class="sit-card">
        <span>监管企业 / 九小场所</span>
        <strong class="num" style="font-size: 22px">{{ totals.regEnt.toLocaleString() }} / {{ totals.nineSmall.toLocaleString() }}</strong>
        <span class="tag st-ok">安全检查覆盖率 {{ totals.avgCov }}%</span>
      </div>
      <div class="sit-card">
        <span>隐患整改销号率</span>
        <strong class="num" style="font-size: 22px; color: var(--ok, #16a34a)">{{ totals.fixRate }}%</strong>
        <span class="tag st-ok">已销号 {{ totals.fixed }} / {{ totals.hazards }} 处</span>
      </div>
      <div class="sit-card">
        <span>台账待整改隐患（底数）</span>
        <strong class="num" style="font-size: 22px; color: var(--status-bad)">{{ totals.openHazards }} 处</strong>
        <span class="tag" :class="safetyOpenEvents.length > 0 ? 'st-bad' : 'st-ok'">网格在办安全工单 {{ safetyOpenEvents.length }} 件</span>
      </div>
      <div class="sit-card">
        <span>防汛防火重点防控点</span>
        <strong class="num" style="font-size: 22px">{{ totals.floodPts }} 汛 / {{ totals.firePts }} 火</strong>
        <span class="tag st-warn">全天候网格盯防</span>
      </div>
    </div>

    <!-- 网格员「公共安全隐患排查」四大类实时统计与筛选卡片 -->
    <section class="panel hazard4-bar">
      <div class="hz4-head">
        <strong><ShieldAlert :size="14" /> 公共安全隐患四大类排查态势（对应网格员职责 · 点击筛选场所）</strong>
        <button v-if="activeHazardType" type="button" class="btn sm" @click="activeHazardType = ''">查看全部四类</button>
      </div>
      <div class="hz4-grid">
        <button
          v-for="hz in hazardBreakdown"
          :key="hz.name"
          type="button"
          class="hz4-card"
          :class="{ active: activeHazardType === hz.name }"
          @click="activeHazardType = activeHazardType === hz.name ? '' : hz.name"
        >
          <div class="hz4-top">
            <span class="hz4-dot" :style="{ background: hz.color }"></span>
            <strong>{{ hz.short }}隐患</strong>
            <span class="tag" :class="hz.openEvents + hz.openPlaces > 0 ? 'st-bad' : 'st-ok'">
              待处 {{ hz.openEvents + hz.openPlaces }}
            </span>
          </div>
          <p>{{ hz.desc }}</p>
          <div class="hz4-foot num">
            <span>网格上报 {{ hz.eventTotal }} 件（在办 {{ hz.openEvents }}）</span>
            <span>盯防点 {{ hz.placeTotal }} 处</span>
          </div>
        </button>
      </div>
    </section>

    <!-- 专项联动入口条 -->
    <section class="panel safety-action-bar">
      <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap">
        <div class="search-mini">
          <Search :size="13" />
          <input v-model="keyword" type="search" placeholder="搜索社区、场所或隐患类别" />
        </div>
        <button type="button" class="btn sm" :class="{ primary: onlyOpen }" @click="onlyOpen = !onlyOpen">
          <AlertTriangle :size="13" /> {{ onlyOpen ? '显示全部（含已清零）' : '仅看待整改隐患' }}
        </button>
      </div>
      <div style="display: flex; gap: 8px; flex-wrap: wrap">
        <button type="button" class="btn sm" @click="exportSafetyCsv">
          <Download :size="14" /> 导出安全台账 (CSV)
        </button>
        <button v-if="role.allowedRoutes.includes('/data-direct')" type="button" class="btn sm" @click="router.push({ path: '/data-direct', query: { tab: 'verify' } })">
          <Table2 :size="14" /> 九小场所专项核查 ›
        </button>
        <button v-if="role.allowedRoutes.includes('/grid')" type="button" class="btn sm primary" @click="router.push({ path: '/grid', query: { tab: 'triage', cat: '公共安全隐患排查' } })">
          <ShieldAlert :size="14" /> 安全隐患专项督办 ({{ safetyOpenEvents.length }}) <ArrowRight :size="13" />
        </button>
      </div>
    </section>

    <div class="safety-2col">
      <!-- 左侧：17+1 社区隐患督办台账 -->
      <section class="panel safety-ledger-panel">
        <div class="panel-head safety-ledger-head">
          <h2><Flame :size="15" /> 17+1 社区隐患排查与销号督办台账</h2>
          <div class="safety-head-meta num">
            <span v-if="filteredSummary.bad" class="shm-item is-bad"><i></i>督办 {{ filteredSummary.bad }}</span>
            <span v-if="filteredSummary.warn" class="shm-item is-warn"><i></i>整改 {{ filteredSummary.warn }}</span>
            <span v-if="filteredSummary.ok" class="shm-item is-ok"><i></i>清零 {{ filteredSummary.ok }}</span>
            <span class="shm-sep" aria-hidden="true"></span>
            <span class="shm-total">{{ filteredSummary.count }} / {{ visibleComms.length }} 社区</span>
          </div>
        </div>
        <div class="table-wrapper safety-table-wrap" tabindex="0" role="region" aria-label="17+1 社区隐患排查与销号督办台账">
          <table class="data-table safety-ledger-table">
            <colgroup>
              <col class="col-comm" />
              <col class="col-ent" />
              <col class="col-fixed" />
              <col class="col-open" />
              <col class="col-cov" />
              <col class="col-status" />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">社区 / 书记</th>
                <th scope="col" class="num">企业 / 九小</th>
                <th scope="col" class="num">
                  <button type="button" class="th-sort-btn" :class="{ active: sortKey === 'fixed' }" @click="toggleSort('fixed')">
                    <span>已销号</span>
                    <ArrowUp v-if="sortKey === 'fixed' && sortOrder === 'asc'" :size="12" />
                    <ArrowDown v-else-if="sortKey === 'fixed' && sortOrder === 'desc'" :size="12" />
                    <ArrowUpDown v-else :size="11" class="sort-idle" />
                  </button>
                </th>
                <th scope="col" class="num">
                  <button type="button" class="th-sort-btn" :class="{ active: sortKey === 'open' }" @click="toggleSort('open')">
                    <span>待整改</span>
                    <ArrowUp v-if="sortKey === 'open' && sortOrder === 'asc'" :size="12" />
                    <ArrowDown v-else-if="sortKey === 'open' && sortOrder === 'desc'" :size="12" />
                    <ArrowUpDown v-else :size="11" class="sort-idle" />
                  </button>
                </th>
                <th scope="col" class="num">
                  <button type="button" class="th-sort-btn" :class="{ active: sortKey === 'coverage' }" @click="toggleSort('coverage')">
                    <span>检查覆盖率</span>
                    <ArrowUp v-if="sortKey === 'coverage' && sortOrder === 'asc'" :size="12" />
                    <ArrowDown v-else-if="sortKey === 'coverage' && sortOrder === 'desc'" :size="12" />
                    <ArrowUpDown v-else :size="11" class="sort-idle" />
                  </button>
                </th>
                <th scope="col" class="col-status-head">督办状态</th>
              </tr>
            </thead>
            <tbody v-if="filteredComms.length">
              <tr
                v-for="c in filteredComms"
                :key="c.id"
                class="safety-ledger-row"
                :class="`is-${getSafetyLevel(c)}`"
              >
                <th scope="row" class="comm-cell">
                  <div class="comm-name-line">
                    <span class="comm-name">{{ c.name }}</span>
                    <span v-if="c.isIndustrial" class="comm-ind-chip">产业</span>
                  </div>
                  <div class="comm-lead">书记 · {{ c.lead }}</div>
                </th>
                <td class="num ent-cell">
                  <span class="ent-pair"><b>{{ c.safety.regEnt }}</b><em>/</em><span>{{ c.safety.nineSmall }}</span></span>
                </td>
                <td class="num metric-cell">
                  <span class="metric-val">{{ c.safety.fixed }}</span><small class="metric-unit">处</small>
                </td>
                <td class="num metric-cell">
                  <strong
                    class="open-val"
                    :style="{
                      color: getSafetyLevel(c) === 'bad'
                        ? 'var(--status-bad)'
                        : getSafetyLevel(c) === 'warn'
                          ? 'var(--status-wait)'
                          : 'var(--status-ok, #16a34a)'
                    }"
                  >{{ getOpenCount(c) }}</strong><small class="metric-unit">处</small>
                </td>
                <td class="num cov-cell">
                  <div class="cov-box">
                    <strong class="cov-val" :style="{ color: getCoverageColor(c.safety.coverage) }">
                      {{ Number(c.safety.coverage).toFixed(1) }}%
                    </strong>
                    <div class="cov-bar-track" aria-hidden="true">
                      <span
                        class="cov-bar-fill"
                        :style="{ width: getCoverageBarPct(c.safety.coverage) + '%', background: getCoverageColor(c.safety.coverage) }"
                      ></span>
                    </div>
                  </div>
                </td>
                <td class="status-cell">
                  <span
                    class="tag"
                    :class="getSafetyLevel(c) === 'bad' ? 'st-bad' : getSafetyLevel(c) === 'warn' ? 'st-warn' : 'st-ok'"
                  >
                    {{ getSafetyLevel(c) === 'bad' ? '重点督办' : getSafetyLevel(c) === 'warn' ? '限期整改' : '已清零达标' }}
                  </span>
                </td>
              </tr>
            </tbody>
            <tbody v-else>
              <tr class="empty-row">
                <td colspan="6">
                  <div class="empty-box safety-empty-box">
                    <span>未匹配到符合条件的社区隐患台账，请调整筛选条件</span>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="safety-ledger-foot">
          <div class="slf-stats num">
            <span>监管企业 <b>{{ filteredSummary.regEnt.toLocaleString() }}</b> 家</span>
            <span class="slf-dot">·</span>
            <span>九小场所 <b>{{ filteredSummary.nineSmall.toLocaleString() }}</b> 家</span>
            <span class="slf-dot">·</span>
            <span>待整改 <b>{{ filteredSummary.open }}</b> 处</span>
          </div>
          <span class="slf-avg num">平均覆盖率 <b>{{ filteredSummary.avgCov }}%</b></span>
        </div>
      </section>

      <!-- 右侧：重点属地场所盯防清单 -->
      <section class="panel safety-watch-panel">
        <div class="panel-head">
          <h2><ShieldAlert :size="15" /> 重点属地场所安全盯防清单</h2>
          <span class="num">{{ filteredPlaces.length }} 处</span>
        </div>
        <div class="panel-body watch-list">
          <div v-for="p in filteredPlaces" :key="p.id" class="watch-item" :class="{ 'is-open': p.risk === '待整改' }">
            <div class="wi-top">
              <strong>{{ p.name }}</strong>
              <span class="tag" :class="p.risk === '待整改' ? 'st-bad' : 'st-ok'">{{ p.risk }}</span>
            </div>
            <p>{{ p.detail }}</p>
            <div class="wi-foot">
              <small>{{ p.community }} · {{ p.category }} · 盯防网格员：{{ p.inspector }}</small>
              <button
                v-if="p.risk === '待整改'"
                type="button"
                class="btn sm ok-soft"
                :disabled="!role.canCloseEvent"
                :title="role.canCloseEvent ? '街道复核验收并销号' : '仅街道级管理员具备最终销号权限'"
                @click="markPlaceCleared(p)"
              >
                <CheckCircle2 :size="12" /> 复核销号
              </button>
            </div>
          </div>
          <div v-if="!filteredPlaces.length" style="padding: 24px; text-align: center; color: var(--ink-soft)">
            当前筛选条件下暂无待整改重点场所
          </div>
        </div>
      </section>
    </div>
  </AppShell>
</template>

<style scoped>
.safety-action-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 14px;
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
  width: 168px;
}

.safety-2col {
  display: grid;
  grid-template-columns: minmax(0, 1.48fr) minmax(0, 1fr);
  gap: 14px;
  align-items: stretch;
}

.safety-ledger-panel,
.safety-watch-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-width: 0;
}

.safety-ledger-head {
  gap: 10px;
}

.safety-head-meta {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-size: 12px;
  color: var(--ink-muted);
  flex-wrap: wrap;
}

.shm-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-weight: 600;
}

.shm-item i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  display: inline-block;
}

.shm-item.is-bad { color: var(--status-bad); }
.shm-item.is-bad i { background: var(--dot-bad, var(--status-bad)); }
.shm-item.is-warn { color: var(--status-wait); }
.shm-item.is-warn i { background: var(--dot-wait, var(--status-wait)); }
.shm-item.is-ok { color: var(--status-ok); }
.shm-item.is-ok i { background: var(--dot-ok, var(--status-ok)); }

.shm-sep {
  width: 1px;
  height: 11px;
  background: var(--line-strong);
}

.shm-total {
  color: var(--ink-soft);
  font-weight: 600;
}

.safety-table-wrap {
  flex: 1 1 auto;
  max-block-size: 486px;
  overflow-y: auto;
  overflow-x: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--line-strong) transparent;
}

.safety-table-wrap::-webkit-scrollbar,
.watch-list::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

.safety-table-wrap::-webkit-scrollbar-track,
.watch-list::-webkit-scrollbar-track {
  background: transparent;
}

.safety-table-wrap::-webkit-scrollbar-thumb,
.watch-list::-webkit-scrollbar-thumb {
  background: var(--line-strong);
  border-radius: 999px;
}

.safety-ledger-table {
  width: 100%;
  table-layout: fixed;
  min-width: 620px;
}

.safety-ledger-table col.col-comm { width: 24.5%; }
.safety-ledger-table col.col-ent { width: 15%; }
.safety-ledger-table col.col-fixed { width: 11%; }
.safety-ledger-table col.col-open { width: 12%; }
.safety-ledger-table col.col-cov { width: 18%; }
.safety-ledger-table col.col-status { width: 19.5%; }

.safety-ledger-table :deep(thead th),
.safety-ledger-table thead th {
  padding: 10px 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-soft);
  background: var(--sunken);
  border-top: 0 !important;
  border-bottom: 1px solid var(--line-strong);
  white-space: nowrap;
}

.safety-ledger-table thead th:first-child,
.safety-ledger-table tbody th:first-child {
  padding-left: 20px;
}

.safety-ledger-table thead th:last-child,
.safety-ledger-table tbody td:last-child {
  padding-right: 18px;
}

.safety-ledger-table thead th.col-status-head,
.safety-ledger-table tbody td.status-cell {
  text-align: right;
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

.safety-ledger-table tbody th,
.safety-ledger-table tbody td {
  padding: 10px 8px;
  white-space: nowrap;
  border-bottom: 1px solid var(--line);
  transition: background-color 0.16s ease;
}

.safety-ledger-row.is-bad th,
.safety-ledger-row.is-bad td {
  background: color-mix(in srgb, var(--status-bad-soft) 36%, var(--surface));
}

.safety-ledger-row.is-bad th:first-child {
  box-shadow: inset 3px 0 0 var(--status-bad);
}

.safety-ledger-row.is-warn th:first-child {
  box-shadow: inset 3px 0 0 var(--dot-wait, var(--status-wait));
}

.safety-ledger-row:hover th,
.safety-ledger-row:hover td {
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

.ent-pair {
  display: inline-flex;
  align-items: baseline;
  font-size: 13px;
  color: var(--ink-muted);
}

.ent-pair b {
  font-weight: 650;
  color: var(--ink);
}

.ent-pair em {
  font-style: normal;
  color: var(--ink-faint);
  margin: 0 4px;
}

.metric-val,
.open-val {
  font-size: 13.5px;
  font-weight: 650;
  color: var(--ink);
}

.metric-unit {
  margin-left: 2px;
  font-size: 11px;
  color: var(--ink-soft);
  font-weight: 400;
}

.cov-box {
  display: inline-flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
  width: 76px;
}

.cov-val {
  font-size: 13.5px;
  font-weight: 700;
  line-height: 1.1;
}

.cov-bar-track {
  width: 100%;
  height: 4px;
  border-radius: 999px;
  background: var(--line);
  overflow: hidden;
}

.cov-bar-fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  transition: width 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}

.empty-row td {
  border-bottom: 0;
}

.safety-empty-box {
  padding: 40px 20px;
  font-size: 13px;
}

.safety-ledger-foot {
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

.slf-stats {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.slf-stats b,
.slf-avg b {
  color: var(--ink);
  font-weight: 650;
}

.slf-dot {
  color: var(--ink-faint);
}

@media (max-width: 1200px) {
  .safety-2col {
    grid-template-columns: 1fr;
  }
  .safety-table-wrap {
    max-block-size: 440px;
  }
}

.watch-list {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  gap: 9px;
  max-height: 526px;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--line-strong) transparent;
}

@media (prefers-reduced-motion: reduce) {
  .cov-bar-fill,
  .th-sort-btn,
  .safety-ledger-table tbody th,
  .safety-ledger-table tbody td {
    transition: none;
  }
}

.watch-item {
  padding: 10px 12px;
  border-radius: 7px;
  border: 1px solid var(--line);
  background: var(--sunken);
}

.watch-item.is-open {
  border-left: 3px solid var(--status-bad);
  background: rgba(220, 38, 38, 0.03);
}

.wi-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 4px;
}

.watch-item p {
  margin: 0 0 6px;
  font-size: 12.5px;
  color: var(--ink-muted);
}

.wi-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.wi-foot small {
  font-size: 11.5px;
  color: var(--ink-soft);
}

.hazard4-bar {
  padding: 12px 14px;
}

.hz4-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
  font-size: 13px;
}

.hz4-head strong {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.hz4-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 1120px) {
  .hz4-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.hz4-card {
  text-align: left;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--sunken);
  cursor: pointer;
  transition: all 0.15s ease;
}

.hz4-card:hover,
.hz4-card.active {
  border-color: var(--primary);
  background: color-mix(in srgb, var(--primary) 6%, var(--surface));
}

.hz4-top {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 5px;
  font-size: 13px;
}

.hz4-top .tag {
  margin-left: auto;
}

.hz4-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.hz4-card p {
  margin: 0 0 6px;
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--ink-muted);
}

.hz4-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11px;
  color: var(--ink-soft);
}
</style>
