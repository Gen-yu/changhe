<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { Flag, Award, Users, Shield, Download, Search, ArrowRight, Building2 } from 'lucide-vue-next'
import AppShell from '../components/AppShell.vue'
import {
  store, COMMUNITIES, getEffectiveCommunity, addAuditLog, showToast
} from '../store/appStore'
import { exportRealCsv } from '../utils/exportFile'

const router = useRouter()
const scope = computed(() => getEffectiveCommunity())
const keyword = ref('')
const selectedCommName = ref('')

const visibleComms = computed(() =>
  COMMUNITIES.filter((c) => scope.value === '全街道' || c.name === scope.value)
)

const filteredComms = computed(() => {
  const kw = keyword.value.trim()
  if (!kw) return visibleComms.value
  return visibleComms.value.filter((c) =>
    `${c.name}${c.lead}${c.honors.join('')}${c.branches.map((b) => b.name).join('')}`.includes(kw)
  )
})

const totals = computed(() => {
  const list = visibleComms.value
  const party = list.reduce((a, c) => a + c.party, 0)
  const branches = list.reduce((a, c) => a + c.branches.length, 0)
  const committees = list.reduce((a, c) => a + c.committees, 0)
  const coBuild = list.reduce((a, c) => a + c.biz.coBuild, 0)
  const militia = list.reduce((a, c) => a + c.armed.militia, 0)
  const veterans = list.reduce((a, c) => a + c.armed.veterans, 0)
  const honors = list.flatMap((c) => c.honors.map((h) => ({ community: c.name, lead: c.lead, honor: h, isIndustrial: Boolean(c.isIndustrial) })))
  return { party, branches, committees, coBuild, militia, veterans, honors }
})

const activeComm = computed(() => {
  if (selectedCommName.value) {
    const hit = visibleComms.value.find((c) => c.name === selectedCommName.value)
    if (hit) return hit
  }
  return filteredComms.value[0] || visibleComms.value[0] || COMMUNITIES[0]
})

function exportPartyCsv() {
  exportRealCsv(
    `长河街道党的建设组织台账_${scope.value}`,
    ['社区名称', '党组织书记', '联系电话', '党支部数', '在册党员(名)', '社区两委(名)', '共驻共建单位(家)', '基干民兵(人)', '党建荣誉'],
    filteredComms.value.map((c) => [
      c.name, c.lead, c.phone, c.branches.length, c.party, c.committees, c.biz.coBuild, c.armed.militia, c.honors.join('；')
    ])
  )
  addAuditLog(`导出「${scope.value}」党的建设与组织阵地台账（${filteredComms.value.length} 个社区）`, '授权导出')
  showToast(`已导出 ${filteredComms.value.length} 个社区的党建组织台账 CSV`)
}
</script>

<template>
  <AppShell title="党的建设 · 组织阵地与数字武装" :subtitle="`${scope}党组织架构、党员底数、共驻共建、党建荣誉与党管武装统筹`">
    <!-- 顶部党建核心底数卡 -->
    <div class="grid-4" style="margin-bottom: 0">
      <div class="sit-card">
        <span>基层党支部</span>
        <strong class="num" style="font-size: 22px; color: var(--primary)">{{ totals.branches }} 个</strong>
        <span class="tag st-ok">覆盖 {{ visibleComms.length }} 个社区</span>
      </div>
      <div class="sit-card">
        <span>在册党员总数</span>
        <strong class="num" style="font-size: 22px">{{ totals.party.toLocaleString() }} 名</strong>
        <span class="tag st-run">社区两委 {{ totals.committees }} 名</span>
      </div>
      <div class="sit-card">
        <span>共驻共建单位</span>
        <strong class="num" style="font-size: 22px">{{ totals.coBuild }} 家</strong>
        <span class="tag st-ok">市级以上荣誉 {{ totals.honors.length }} 项</span>
      </div>
      <div class="sit-card">
        <span>党管武装 · 数字武装</span>
        <strong class="num" style="font-size: 22px">{{ totals.militia }} 名民兵</strong>
        <span class="tag st-warn">退役军人 {{ totals.veterans.toLocaleString() }} 名</span>
      </div>
    </div>

    <!-- 党管武装联动入口横幅 -->
    <section class="panel party-armed-banner">
      <div class="pab-info">
        <span class="pab-ico"><Shield :size="18" /></span>
        <div>
          <strong>数字武装已按职责归口「党的建设」模块</strong>
          <small>涵盖党管武装、民兵连编成（{{ totals.militia }} 人）、兵役登记与征兵、国防动员（双拥慰问）与国防教育五专题工作台</small>
        </div>
      </div>
      <div style="display: flex; gap: 8px; flex-wrap: wrap">
        <button type="button" class="btn sm" @click="exportPartyCsv">
          <Download :size="14" /> 导出党建组织台账
        </button>
        <button type="button" class="btn sm primary" @click="router.push('/armed-forces')">
          进入数字武装五专题工作台 <ArrowRight :size="14" />
        </button>
      </div>
    </section>

    <!-- 主体双栏：左 17+1 社区党组织台账，右选中社区支部明细与荣誉 -->
    <div class="party-2col">
      <section class="panel">
        <div class="panel-head">
          <h2><Flag :size="15" /> 17+1 社区党组织与共驻共建台账（点击行查下属支部）</h2>
          <div style="display: flex; gap: 8px; align-items: center">
            <div class="search-mini">
              <Search :size="13" />
              <input v-model="keyword" type="search" placeholder="搜索社区、书记或荣誉" />
            </div>
            <span class="num">{{ filteredComms.length }} 社区</span>
          </div>
        </div>
        <div class="table-wrapper" style="max-height: 480px; overflow: auto">
          <table class="data-table">
            <thead>
              <tr>
                <th scope="col">社区名称</th>
                <th scope="col">党组织书记</th>
                <th scope="col" class="num">支部数</th>
                <th scope="col" class="num">在册党员</th>
                <th scope="col" class="num">社区两委</th>
                <th scope="col" class="num">共驻共建</th>
                <th scope="col" class="num">民兵人数</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="c in filteredComms"
                :key="c.id"
                class="click-row"
                :class="{ active: activeComm?.id === c.id }"
                @click="selectedCommName = c.name"
              >
                <th scope="row">
                  {{ c.name }}
                  <span v-if="c.isIndustrial" class="tag st-run" style="margin-left: 4px">第18产业</span>
                </th>
                <td>{{ c.lead }}</td>
                <td class="num">{{ c.branches.length }} 个</td>
                <td class="num"><strong style="color: var(--primary)">{{ c.party }} 名</strong></td>
                <td class="num">{{ c.committees }} 名</td>
                <td class="num">{{ c.biz.coBuild }} 家</td>
                <td class="num">{{ c.armed.militia }} 人</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <div style="display: flex; flex-direction: column; gap: 14px">
        <section v-if="activeComm" class="panel">
          <div class="panel-head">
            <h2><Users :size="15" /> {{ activeComm.name }} · 下属党支部明细</h2>
            <span class="tag st-ok">书记：{{ activeComm.lead }}</span>
          </div>
          <div class="panel-body">
            <div class="branch-list">
              <div v-for="(b, idx) in activeComm.branches" :key="idx" class="branch-card">
                <div class="bc-top">
                  <strong>{{ b.name }}</strong>
                  <span class="tag st-run num">{{ b.members }} 名党员</span>
                </div>
                <small>支部书记：{{ b.secretary }} · 覆盖片区：{{ b.area }}</small>
              </div>
            </div>
            <div class="party-meta-row">
              <span><Building2 :size="13" /> 共驻共建单位 <b>{{ activeComm.biz.coBuild }}</b> 家</span>
              <span>驻区单位 <b>{{ activeComm.biz.residentUnit }}</b> 家</span>
              <span>联系电话 <b class="num">{{ activeComm.phone }}</b></span>
            </div>
          </div>
        </section>

        <section class="panel" style="flex: 1">
          <div class="panel-head">
            <h2><Award :size="15" /> 辖区党建示范与荣誉榜</h2>
            <span class="num">{{ totals.honors.length }} 项</span>
          </div>
          <div class="panel-body honor-list-wrap">
            <div v-for="(item, idx) in totals.honors" :key="idx" class="honor-row">
              <span class="tag" :class="item.isIndustrial ? 'st-run' : 'st-ok'">{{ item.community.replace('社区', '') }}</span>
              <strong>{{ item.honor }}</strong>
              <small>{{ item.lead }}</small>
            </div>
          </div>
        </section>
      </div>
    </div>
  </AppShell>
</template>

<style scoped>
.party-armed-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 16px;
}

.pab-info {
  display: flex;
  align-items: center;
  gap: 12px;
}

.pab-ico {
  width: 36px;
  height: 36px;
  border-radius: 8px;
  background: var(--primary-soft);
  color: var(--primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.pab-info strong {
  display: block;
  font-size: 13.5px;
}

.pab-info small {
  display: block;
  font-size: 12px;
  color: var(--ink-muted);
  margin-top: 2px;
}

.party-2col {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: 14px;
  align-items: start;
}

@media (max-width: 1120px) {
  .party-2col {
    grid-template-columns: 1fr;
  }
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
  width: 148px;
}

.click-row {
  cursor: pointer;
}

.click-row.active {
  background: var(--primary-soft, var(--brand-soft));
}

.branch-list {
  display: grid;
  gap: 8px;
}

.branch-card {
  padding: 9px 11px;
  border-radius: 7px;
  border: 1px solid var(--line);
  background: var(--sunken);
}

.bc-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 3px;
}

.branch-card small {
  font-size: 12px;
  color: var(--ink-muted);
}

.party-meta-row {
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px dashed var(--line);
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 12px;
  color: var(--ink-muted);
}

.party-meta-row span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.honor-list-wrap {
  display: grid;
  gap: 7px;
  max-height: 235px;
  overflow-y: auto;
}

.honor-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 6px;
  background: var(--sunken);
  font-size: 12.5px;
}

.honor-row strong {
  flex: 1;
  min-width: 0;
  font-weight: 600;
}

.honor-row small {
  color: var(--ink-soft);
  font-size: 11.5px;
}
</style>
