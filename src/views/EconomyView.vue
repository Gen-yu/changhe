<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { Briefcase, Building2, TrendingUp, Users, Download, Search, ArrowRight, Table2 } from 'lucide-vue-next'
import AppShell from '../components/AppShell.vue'
import NativeDrawer from '../components/NativeDrawer.vue'
import {
  store, COMMUNITIES, CANONICAL_KEY_BUILDINGS, getCurrentRole, getEffectiveCommunity, addAuditLog, showToast
} from '../store/appStore'
import { getCommunityBuildingsList, buildBuildingDetail } from '../utils/cockpitBuildingIndex'
import { exportRealCsv } from '../utils/exportFile'

const router = useRouter()
const role = computed(() => getCurrentRole())
const scope = computed(() => getEffectiveCommunity())
const keyword = ref('')
const onlyIndustrial = ref(false)
const activeBuilding = ref(null)

const activeBuildingFloors = computed(() => {
  const b = activeBuilding.value
  if (!b) return []
  void store.buildingOverrides
  void store.buildingProfiles
  if (b.name.includes('星凯') && store.buildingProfiles?.commercial?.floors?.length) {
    return store.buildingProfiles.commercial.floors
  }
  const commBldgs = getCommunityBuildingsList(b.community, 30)
  const hit = commBldgs.find((item) => item.name.includes(b.name.replace(/[A-Z]座$/, '')) || b.name.includes(item.name))
    || commBldgs.find((item) => item.category === 'commercial')
  if (hit) {
    const detail = buildBuildingDetail(hit, store)
    if (detail?.profile?.floors?.length) return detail.profile.floors
    if (detail?.generatedFloors?.length) return detail.generatedFloors
  }
  const count = Math.min(8, Math.max(4, Math.round(b.floors / 3)))
  const baseEmp = Math.max(15, Math.round(b.employees / Math.max(4, b.enterprises)))
  return Array.from({ length: count }, (_, idx) => ({
    floor: `${Math.max(2, b.floors - idx * 2)}层`,
    company: `${b.name.replace(/大厦|中心|广场.*/, '')}${['智联科技', '华通数科', '鲁北制造', '宏达商贸', '盛泰咨询', '天衢创投', '新锐研发', '德兴实业'][idx % 8]}有限公司`,
    industry: b.focus.split('·')[0].trim(),
    employees: baseEmp + idx * 6,
    safety: idx === 1 ? '待复查（配电间巡检提醒）' : '达标'
  }))
})

function openBuildingProfile(b) {
  activeBuilding.value = b
  addAuditLog(`在经济发展页穿透查阅重点楼宇「${b.name}」楼层入驻企业档案`, '楼宇穿透')
}

const KEY_BUILDINGS = CANONICAL_KEY_BUILDINGS

const visibleComms = computed(() =>
  COMMUNITIES.filter((c) => scope.value === '全街道' || c.name === scope.value)
)

const industrialComm = computed(() => COMMUNITIES.find((c) => c.isIndustrial))

const filteredComms = computed(() => {
  const kw = keyword.value.trim()
  return visibleComms.value
    .filter((c) => (!onlyIndustrial.value || c.isIndustrial))
    .filter((c) => !kw || `${c.name}${c.lead}`.includes(kw))
    .slice()
    .sort((a, b) => b.biz.revenue - a.biz.revenue)
})

const visibleBuildings = computed(() =>
  KEY_BUILDINGS.filter((b) => {
    if (scope.value !== '全街道' && b.community !== scope.value) return false
    if (onlyIndustrial.value && b.community !== '畅和产业社区') return false
    const kw = keyword.value.trim()
    if (kw && !`${b.name}${b.community}${b.focus}`.includes(kw)) return false
    return true
  })
)

const totals = computed(() => {
  const list = visibleComms.value
  const revenue = +list.reduce((a, c) => a + c.biz.revenue, 0).toFixed(1)
  const tax = +list.reduce((a, c) => a + c.biz.tax, 0).toFixed(2)
  const large = list.reduce((a, c) => a + c.biz.large, 0)
  const small = list.reduce((a, c) => a + c.biz.small, 0)
  const self = list.reduce((a, c) => a + c.biz.self, 0)
  const buildings = list.reduce((a, c) => a + c.biz.buildings, 0)
  const employees = list.reduce((a, c) => a + c.biz.employees, 0)
  const avgOcc = list.length ? +(list.reduce((a, c) => a + c.biz.occupancy, 0) / list.length).toFixed(1) : 0
  return { revenue, tax, large, small, self, totalEnt: large + small + self, buildings, employees, avgOcc }
})

function exportEconomyCsv() {
  exportRealCsv(
    `长河街道经济发展与楼宇台账_${scope.value}`,
    ['社区名称', '社区类型', '年度营收(亿元)', '年度税收(亿元)', '同比增长(%)', '规上企业(家)', '中小微企业(家)', '个体工商户(家)', '商务楼宇(栋)', '入驻率(%)', '吸纳就业(人)'],
    filteredComms.value.map((c) => [
      c.name, c.isIndustrial ? '产业社区(第18社区)' : '居民社区', c.biz.revenue, c.biz.tax, c.biz.growth,
      c.biz.large, c.biz.small, c.biz.self, c.biz.buildings, c.biz.occupancy, c.biz.employees
    ])
  )
  addAuditLog(`导出「${scope.value}」经济发展与楼宇指标台账（${filteredComms.value.length} 个社区）`, '授权导出')
  showToast(`已导出 ${filteredComms.value.length} 个社区的经济运行台账 CSV`)
}
</script>

<template>
  <AppShell title="经济发展 · 楼宇经济与畅和产业社区" :subtitle="`${scope}市场主体底数、重点写字楼宇一楼一档与第 18 社区（畅和产业社区）专题`">
    <!-- 顶部经济核心指标 -->
    <div class="grid-4" style="margin-bottom: 0">
      <div class="sit-card">
        <span>辖区年度营收</span>
        <strong class="num" style="font-size: 22px; color: var(--primary)">{{ totals.revenue }} 亿元</strong>
        <span class="tag st-ok">年度税收 {{ totals.tax }} 亿元</span>
      </div>
      <div class="sit-card">
        <span>市场主体总量</span>
        <strong class="num" style="font-size: 22px">{{ totals.totalEnt.toLocaleString() }} 家</strong>
        <span class="tag st-run">规上企业 {{ totals.large }} 家</span>
      </div>
      <div class="sit-card">
        <span>重点商务楼宇</span>
        <strong class="num" style="font-size: 22px">{{ totals.buildings }} 栋</strong>
        <span class="tag st-ok">平均入驻率 {{ totals.avgOcc }}%</span>
      </div>
      <div class="sit-card">
        <span>吸纳就业人口</span>
        <strong class="num" style="font-size: 22px">{{ (totals.employees / 10000).toFixed(2) }} 万人</strong>
        <span class="tag st-neutral">中小微 {{ totals.small }} · 个体 {{ totals.self }}</span>
      </div>
    </div>

    <!-- 第 18 社区 · 畅和产业社区专属高亮卡 -->
    <section v-if="industrialComm" class="panel ind-hero-card">
      <div class="ihc-left">
        <span class="tag st-run">第 18 社区 · 专属楼宇经济产业社区</span>
        <h3>畅和产业社区（鑫源国际 / 东汇 / 恒嘉 / 德建 / 金华茶城写字楼群）</h3>
        <p>
          社区书记：<b>{{ industrialComm.lead }}</b> · 重点商务楼宇 <b class="num">{{ industrialComm.biz.buildings }} 栋</b>（入驻率 <b class="num">{{ industrialComm.biz.occupancy }}%</b>）·
          年度营收 <b class="num">{{ industrialComm.biz.revenue }} 亿</b> · 税收 <b class="num">{{ industrialComm.biz.tax }} 亿</b>（同比 <b class="num">+{{ industrialComm.biz.growth }}%</b>）·
          规上企业 <b class="num">{{ industrialComm.biz.large }} 家</b> · 吸纳就业 <b class="num">{{ industrialComm.biz.employees.toLocaleString() }} 人</b>
        </p>
      </div>
      <div class="ihc-actions">
        <button type="button" class="btn sm" :class="{ primary: onlyIndustrial }" @click="onlyIndustrial = !onlyIndustrial">
          {{ onlyIndustrial ? '查看全街道 18 社区' : '仅看畅和产业社区' }}
        </button>
        <button v-if="role.allowedRoutes.includes('/grid')" type="button" class="btn sm" @click="router.push({ path: '/grid', query: { tab: 'triage', cat: '基础信息采集维护' } })">
          <Building2 :size="14" /> 楼宇单位网格采集 ›
        </button>
        <button v-if="role.allowedRoutes.includes('/data-direct')" type="button" class="btn sm primary" @click="router.push({ path: '/data-direct', query: { tab: 'ledger' } })">
          <Table2 :size="14" /> 企业一表通台账 <ArrowRight :size="13" />
        </button>
      </div>
    </section>

    <!-- 重点商务楼宇一楼一档画像 -->
    <section class="panel">
      <div class="panel-head">
        <h2><Building2 :size="15" /> 重点商务写字楼宇「一楼一档」运营画像（点击行查楼层企业）</h2>
        <div style="display: flex; gap: 8px; align-items: center">
          <div class="search-mini">
            <Search :size="13" />
            <input v-model="keyword" type="search" placeholder="搜索楼宇、社区或主导业态" />
          </div>
          <button type="button" class="btn sm" @click="exportEconomyCsv">
            <Download :size="14" /> 导出经济台账
          </button>
        </div>
      </div>
      <div class="table-wrapper">
        <table class="data-table">
          <thead>
            <tr>
              <th scope="col">重点楼宇名称</th>
              <th scope="col">所属社区</th>
              <th scope="col">主导产业业态</th>
              <th scope="col" class="num">楼层</th>
              <th scope="col" class="num">入驻率</th>
              <th scope="col" class="num">入驻企业 / 规上</th>
              <th scope="col" class="num">楼宇年税收</th>
              <th scope="col" class="num">办公人数</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="b in visibleBuildings" :key="b.name" class="econ-click-row" @click="openBuildingProfile(b)">
              <th scope="row">{{ b.name }} <small class="econ-row-hint">楼层企业 ›</small></th>
              <td>
                <span class="tag" :class="b.community === '畅和产业社区' ? 'st-run' : 'st-neutral'">{{ b.community }}</span>
              </td>
              <td>{{ b.focus }}</td>
              <td class="num">{{ b.floors }} 层</td>
              <td class="num"><strong style="color: var(--ok, #16a34a)">{{ b.occupancy }}%</strong></td>
              <td class="num">{{ b.enterprises }} 家 / <b>{{ b.largeEnt }}</b> 规上</td>
              <td class="num"><strong style="color: var(--primary)">{{ b.tax }} 亿</strong></td>
              <td class="num">{{ b.employees.toLocaleString() }} 人</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 17+1 社区经济运行对比排名表 -->
    <section class="panel">
      <div class="panel-head">
        <h2><TrendingUp :size="15" /> 17+1 社区经济运行与市场主体对账明细（按年度营收排序）</h2>
        <span class="num">共 {{ filteredComms.length }} 社区</span>
      </div>
      <div class="table-wrapper" style="max-height: 420px; overflow: auto">
        <table class="data-table">
          <thead>
            <tr>
              <th scope="col">排名</th>
              <th scope="col">社区名称</th>
              <th scope="col" class="num">年度营收</th>
              <th scope="col" class="num">年度税收</th>
              <th scope="col" class="num">同比增速</th>
              <th scope="col" class="num">规上企业</th>
              <th scope="col" class="num">中小微 / 个体</th>
              <th scope="col" class="num">楼宇 / 入驻率</th>
              <th scope="col" class="num">吸纳就业</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(c, idx) in filteredComms" :key="c.id">
              <td class="num">{{ idx + 1 }}</td>
              <th scope="row">
                {{ c.name }}
                <span v-if="c.isIndustrial" class="tag st-run" style="margin-left: 4px">产业社区</span>
              </th>
              <td class="num"><strong style="color: var(--primary)">{{ c.biz.revenue }} 亿</strong></td>
              <td class="num">{{ c.biz.tax }} 亿</td>
              <td class="num"><span class="tag st-ok">+{{ c.biz.growth }}%</span></td>
              <td class="num"><b>{{ c.biz.large }} 家</b></td>
              <td class="num">{{ c.biz.small }} / {{ c.biz.self }}</td>
              <td class="num">{{ c.biz.buildings }} 栋 · {{ c.biz.occupancy }}%</td>
              <td class="num">{{ c.biz.employees.toLocaleString() }} 人</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 重点楼宇「一楼一档」楼层企业穿透抽屉 -->
    <NativeDrawer
      :open="!!activeBuilding"
      :title="activeBuilding ? `${activeBuilding.name} · 楼层企业档案` : ''"
      :subtitle="activeBuilding ? `${activeBuilding.community} · ${activeBuilding.focus} · 与掌上网格楼栋采集实时同步` : ''"
      @close="activeBuilding = null"
    >
      <template v-if="activeBuilding">
        <div class="grid-4" style="margin-bottom: 12px">
          <div class="sit-card"><span>楼层数</span><strong class="num">{{ activeBuilding.floors }} 层</strong></div>
          <div class="sit-card"><span>入驻率</span><strong class="num" style="color: var(--ok)">{{ activeBuilding.occupancy }}%</strong></div>
          <div class="sit-card"><span>年税收</span><strong class="num" style="color: var(--primary)">{{ activeBuilding.tax }} 亿</strong></div>
          <div class="sit-card"><span>办公人数</span><strong class="num">{{ activeBuilding.employees.toLocaleString() }} 人</strong></div>
        </div>
        <div class="table-wrapper">
          <table class="data-table">
            <thead>
              <tr>
                <th scope="col">楼层</th>
                <th scope="col">入驻企业名称</th>
                <th scope="col">行业</th>
                <th scope="col" class="num">员工</th>
                <th scope="col">安检状态</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="fl in activeBuildingFloors" :key="fl.floor">
                <th scope="row" class="num">{{ fl.floor }}</th>
                <td>{{ fl.company }}</td>
                <td>{{ fl.industry || activeBuilding.focus }}</td>
                <td class="num">{{ fl.employees }} 人</td>
                <td><span class="tag" :class="fl.safety === '达标' ? 'st-ok' : 'st-warn'">{{ fl.safety || '达标' }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
      <template #footer>
        <button type="button" class="btn" @click="activeBuilding = null">关闭</button>
        <button v-if="role.allowedRoutes.includes('/data-direct')" type="button" class="btn" @click="activeBuilding = null; router.push({ path: '/data-direct', query: { tab: 'ledger' } })">
          查看企业一表通台账
        </button>
        <button v-if="role.allowedRoutes.includes('/cockpit')" type="button" class="btn primary" @click="activeBuilding = null; router.push('/cockpit')">
          驾驶舱三维查楼 ›
        </button>
      </template>
    </NativeDrawer>
  </AppShell>
</template>

<style scoped>
.ind-hero-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding: 14px 18px;
  border-left: 4px solid var(--primary);
}

.ihc-left h3 {
  margin: 6px 0 4px;
  font-size: 15.5px;
}

.ihc-left p {
  margin: 0;
  font-size: 12.5px;
  color: var(--ink-muted);
}

.ihc-actions {
  display: flex;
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
  width: 156px;
}

.econ-click-row {
  cursor: pointer;
}

.econ-row-hint {
  margin-left: 6px;
  font-size: 11px;
  font-weight: 500;
  color: var(--primary);
  opacity: 0.85;
}
</style>
