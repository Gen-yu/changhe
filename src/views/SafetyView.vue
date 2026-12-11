<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { ShieldAlert, CheckCircle2, AlertTriangle, Flame, Download, Search, ArrowRight, Table2 } from 'lucide-vue-next'
import AppShell from '../components/AppShell.vue'
import {
  store, COMMUNITIES, getCurrentRole, getEffectiveCommunity, addAuditLog, showToast
} from '../store/appStore'
import { exportRealCsv } from '../utils/exportFile'

const router = useRouter()
const role = computed(() => getCurrentRole())
const scope = computed(() => getEffectiveCommunity())
const keyword = ref('')
const onlyOpen = ref(false)

const watchPlaces = computed(() => store.safetyWatchPlaces || [])

const visibleComms = computed(() =>
  COMMUNITIES.filter((c) => scope.value === '全街道' || c.name === scope.value)
)

const filteredComms = computed(() => {
  const kw = keyword.value.trim()
  return visibleComms.value
    .filter((c) => !onlyOpen.value || (c.safety.hazards - c.safety.fixed) > 0)
    .filter((c) => !kw || `${c.name}${c.lead}`.includes(kw))
    .slice()
    .sort((a, b) => (b.safety.hazards - b.safety.fixed) - (a.safety.hazards - a.safety.fixed))
})

const filteredPlaces = computed(() => {
  const kw = keyword.value.trim()
  return watchPlaces.value.filter((p) => {
    if (scope.value !== '全街道' && p.community !== scope.value) return false
    if (onlyOpen.value && p.risk !== '待整改') return false
    if (kw && !`${p.name}${p.community}${p.category}${p.detail}`.includes(kw)) return false
    return true
  })
})

const safetyOpenEvents = computed(() =>
  store.events.filter((e) => e.category === '安全生产' && e.stage !== '已办结' && (scope.value === '全街道' || e.community === scope.value))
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
  <AppShell title="安全生产 · 隐患排查与场所盯防" :subtitle="`${scope}重点监管企业、九小场所核查、17+1 社区隐患销号督办与防汛防火防控`">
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
        <span>待整改销号隐患</span>
        <strong class="num" style="font-size: 22px; color: var(--status-bad)">{{ totals.openHazards }} 处</strong>
        <span class="tag" :class="safetyOpenEvents.length > 0 ? 'st-bad' : 'st-ok'">在办安全事件 {{ safetyOpenEvents.length }} 件</span>
      </div>
      <div class="sit-card">
        <span>防汛防火重点防控点</span>
        <strong class="num" style="font-size: 22px">{{ totals.floodPts }} 汛 / {{ totals.firePts }} 火</strong>
        <span class="tag st-warn">全天候网格盯防</span>
      </div>
    </div>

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
        <button v-if="role.allowedRoutes.includes('/grid')" type="button" class="btn sm primary" @click="router.push({ path: '/grid', query: { tab: 'triage', cat: '安全生产' } })">
          <ShieldAlert :size="14" /> 安全事件专项督办 ({{ safetyOpenEvents.length }}) <ArrowRight :size="13" />
        </button>
      </div>
    </section>

    <div class="safety-2col">
      <!-- 左侧：17+1 社区隐患督办台账 -->
      <section class="panel">
        <div class="panel-head">
          <h2><Flame :size="15" /> 17+1 社区隐患排查与销号督办台账</h2>
          <span class="num">共 {{ filteredComms.length }} 社区</span>
        </div>
        <div class="table-wrapper" style="max-height: 480px; overflow: auto">
          <table class="data-table">
            <thead>
              <tr>
                <th scope="col">社区名称</th>
                <th scope="col" class="num">监管企业</th>
                <th scope="col" class="num">九小场所</th>
                <th scope="col" class="num">已销号</th>
                <th scope="col" class="num">待整改</th>
                <th scope="col" class="num">检查覆盖率</th>
                <th scope="col">状态</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="c in filteredComms" :key="c.id">
                <th scope="row">
                  {{ c.name }}
                  <span v-if="c.isIndustrial" class="tag st-run" style="margin-left: 4px">产业</span>
                </th>
                <td class="num">{{ c.safety.regEnt }}</td>
                <td class="num">{{ c.safety.nineSmall }}</td>
                <td class="num">{{ c.safety.fixed }}</td>
                <td class="num">
                  <strong :style="{ color: (c.safety.hazards - c.safety.fixed) > 0 ? 'var(--status-bad)' : 'var(--ok, #16a34a)' }">
                    {{ Math.max(0, c.safety.hazards - c.safety.fixed) }} 处
                  </strong>
                </td>
                <td class="num">{{ c.safety.coverage }}%</td>
                <td>
                  <span class="tag" :class="(c.safety.hazards - c.safety.fixed) >= 3 ? 'st-bad' : (c.safety.hazards - c.safety.fixed) > 0 ? 'st-warn' : 'st-ok'">
                    {{ (c.safety.hazards - c.safety.fixed) >= 3 ? '重点督办' : (c.safety.hazards - c.safety.fixed) > 0 ? '限期整改' : '已清零达标' }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- 右侧：重点属地场所盯防清单 -->
      <section class="panel">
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
  align-items: start;
}

.safety-2col :deep(.data-table th),
.safety-2col :deep(.data-table td) {
  padding: 9px 10px;
  white-space: nowrap;
}

@media (max-width: 1200px) {
  .safety-2col {
    grid-template-columns: 1fr;
  }
}

.watch-list {
  display: grid;
  gap: 9px;
  max-height: 480px;
  overflow-y: auto;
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
</style>
