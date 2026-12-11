<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import {
  Layers, PhoneCall, CheckCircle2, Siren, Download, Search, ArrowRight, Navigation, BarChart3, Users
} from 'lucide-vue-next'
import AppShell from '../components/AppShell.vue'
import {
  store, COMMUNITIES, EVENT_CATEGORIES, getCurrentRole, getEffectiveCommunity, addAuditLog, showToast
} from '../store/appStore'
import { exportRealCsv } from '../utils/exportFile'

const router = useRouter()
const role = computed(() => getCurrentRole())
const scope = computed(() => getEffectiveCommunity())
const keyword = ref('')
const healthFilter = ref('全部')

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

const categoryStats = computed(() => {
  const evs = scopedEvents.value
  const total = Math.max(1, evs.length)
  const colors = {
    '矛盾纠纷': '#b81c28',
    '安全生产': '#d97706',
    '生态环保': '#0f766e',
    '物业服务': '#1d4ed8'
  }
  return EVENT_CATEGORIES.map((name) => {
    const count = evs.filter((e) => e.category === name).length
    const open = evs.filter((e) => e.category === name && e.stage !== '已办结').length
    return {
      name,
      count,
      open,
      pct: Math.round((count / total) * 100),
      color: colors[name] || 'var(--brand)'
    }
  })
})

const filteredComms = computed(() => {
  const kw = keyword.value.trim()
  return visibleComms.value
    .filter((c) => {
      if (healthFilter.value === '标杆' && c.health !== 'ok') return false
      if (healthFilter.value === '关注督办' && c.health === 'ok') return false
      if (kw && !`${c.name}${c.lead}`.includes(kw)) return false
      return true
    })
    .slice()
    .sort((a, b) => a.gov.hotlineOnTime - b.gov.hotlineOnTime)
})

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
  <AppShell title="社会治理 · 治理总览与 12345 态势" :subtitle="`${scope} 12345 热线 24h 办结效能、网格自办闭环率、17+1 社区治理体检与警网联勤总览`">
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
        <span>网格治理基础力量</span>
        <strong class="num" style="font-size: 22px">{{ totals.grids }} 格 / {{ totals.gridStaff }} 人</strong>
        <span class="tag st-neutral">警网联勤通报 {{ scopedPolice.length }} 条</span>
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
      <section class="panel">
        <div class="panel-head">
          <h2><Layers :size="15" /> 17+1 社区 12345 热线效能与治理体检对账表</h2>
          <span class="num">{{ filteredComms.length }} 社区</span>
        </div>
        <div class="table-wrapper" style="max-height: 490px; overflow: auto">
          <table class="data-table">
            <thead>
              <tr>
                <th scope="col">社区名称</th>
                <th scope="col">社区书记</th>
                <th scope="col" class="num">网格/人员</th>
                <th scope="col" class="num">12345热线</th>
                <th scope="col" class="num">24h按期率</th>
                <th scope="col" class="num">自办闭环</th>
                <th scope="col">治理体检</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="c in filteredComms" :key="c.id">
                <th scope="row">
                  {{ c.name }}
                  <span v-if="c.isIndustrial" class="tag st-run" style="margin-left: 4px">产业</span>
                </th>
                <td>{{ c.lead }}</td>
                <td class="num">{{ c.grids }}格 / {{ c.gridStaff }}人</td>
                <td class="num">{{ c.gov.hotline12345 }} 件</td>
                <td class="num">
                  <strong :style="{ color: c.gov.hotlineOnTime < 93 ? 'var(--status-bad)' : 'var(--ok, #16a34a)' }">
                    {{ c.gov.hotlineOnTime }}%
                  </strong>
                </td>
                <td class="num">{{ c.gov.selfClosed }} 件</td>
                <td>
                  <span class="tag" :class="c.health === 'bad' ? 'st-bad' : c.health === 'warn' ? 'st-warn' : 'st-ok'">
                    {{ c.health === 'bad' ? '重点督办' : c.health === 'warn' ? '重点关注' : '标杆平稳' }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <div style="display: flex; flex-direction: column; gap: 14px">
        <!-- 事件四类构成分布 -->
        <section class="panel">
          <div class="panel-head">
            <h2><CheckCircle2 :size="15" /> 在管事件四类条线分布</h2>
            <span class="num">共 {{ scopedEvents.length }} 件</span>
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
                <small class="num">共 {{ cat.count }} 件 · 在办 <b>{{ cat.open }}</b> 件</small>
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
  align-items: start;
}

.gov-2col :deep(.data-table th),
.gov-2col :deep(.data-table td) {
  padding: 9px 10px;
  white-space: nowrap;
}

@media (max-width: 1200px) {
  .gov-2col {
    grid-template-columns: 1fr;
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
