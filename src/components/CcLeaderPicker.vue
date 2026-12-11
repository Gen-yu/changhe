<script setup>
import { ref, computed, watch } from 'vue'
import { Search, Users, Check, X, RotateCcw, Building2, ShieldCheck } from 'lucide-vue-next'
import {
  PERSONNEL_POST_CATEGORIES,
  RULE_DYNAMIC_CC_ROLES,
  getPersonnelDirectory,
  queryPersonnelForCc
} from '../store/appStore'

const props = defineProps({
  /**
   * append: 事件详情「追加抄送」模式（勾选待追加人员后点击确认提交）
   * multi:  掌上网格快报即时多选模式（双向绑定 modelValue）
   * rule:   权责规则「默认抄送」配置模式（支持动态岗位 + 人员库指定人员）
   */
  mode: {
    type: String,
    default: 'append' // append | multi | rule
  },
  modelValue: {
    type: Array,
    default: () => []
  },
  /** append 模式下已经抄送过的人员标签列表 */
  existing: {
    type: Array,
    default: () => []
  },
  /** 当前关联社区（用于「本社区属地」快捷筛选与置顶排序） */
  community: {
    type: String,
    default: ''
  },
  /** 是否使用紧凑移动端布局 */
  compact: {
    type: Boolean,
    default: false
  },
  /** multi 模式下是否显示「恢复推荐」按钮 */
  showResetDefault: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['update:modelValue', 'confirm', 'cancel', 'reset-default'])

const activePost = ref('all')
const keyword = ref('')
const ruleSubTab = ref('dynamic') // dynamic | person
const pendingAppend = ref([])

const directory = computed(() => getPersonnelDirectory())
const hasCommunity = computed(() => Boolean(props.community && props.community !== '全街道'))

// 岗位筛选标签（附实时人数统计）
const postFilterTabs = computed(() => {
  const dir = directory.value
  const tabs = [
    { key: 'all', label: '全部岗位', count: dir.length }
  ]
  if (hasCommunity.value) {
    const localCount = dir.filter((p) => p.community === props.community).length
    tabs.push({
      key: 'current_community',
      label: props.compact ? '本社区' : `${props.community}属地`,
      count: localCount
    })
  }
  PERSONNEL_POST_CATEGORIES.forEach((cat) => {
    const cnt = dir.filter((p) => p.postCategory === cat.key).length
    tabs.push({
      key: cat.key,
      label: props.compact ? cat.short : cat.label,
      count: cnt
    })
  })
  return tabs
})

const filteredPersonnel = computed(() =>
  queryPersonnelForCc({
    postCategory: activePost.value,
    community: props.community,
    keyword: keyword.value
  })
)

const existingSet = computed(() => new Set(props.existing || []))
const selectedSet = computed(() => {
  if (props.mode === 'append') return new Set(pendingAppend.value)
  return new Set(props.modelValue || [])
})

// 切换事件或重新打开时清空暂存待追加项
watch(
  () => [props.community, (props.existing || []).length],
  () => {
    pendingAppend.value = pendingAppend.value.filter((lbl) => !existingSet.value.has(lbl))
  }
)

const dynamicRoleLabelSet = new Set(RULE_DYNAMIC_CC_ROLES.map((r) => r.label))

function isDynamicRuleItem(label) {
  return dynamicRoleLabelSet.has(label) || String(label || '').startsWith('岗位:')
}

function togglePerson(person) {
  const lbl = person.ccLabel
  if (props.mode === 'append') {
    if (existingSet.value.has(lbl)) return
    const idx = pendingAppend.value.indexOf(lbl)
    if (idx >= 0) pendingAppend.value.splice(idx, 1)
    else pendingAppend.value.push(lbl)
    return
  }
  const next = [...(props.modelValue || [])]
  const idx = next.indexOf(lbl)
  if (idx >= 0) next.splice(idx, 1)
  else next.push(lbl)
  emit('update:modelValue', next)
}

function toggleDynamicRole(roleLabel) {
  const next = [...(props.modelValue || [])]
  const idx = next.indexOf(roleLabel)
  if (idx >= 0) next.splice(idx, 1)
  else next.push(roleLabel)
  emit('update:modelValue', next)
}

function removeSelected(label) {
  if (props.mode === 'append') {
    const idx = pendingAppend.value.indexOf(label)
    if (idx >= 0) pendingAppend.value.splice(idx, 1)
    return
  }
  const next = (props.modelValue || []).filter((item) => item !== label)
  emit('update:modelValue', next)
}

function selectAllFiltered() {
  const candidates = filteredPersonnel.value
    .map((p) => p.ccLabel)
    .filter((lbl) => (props.mode === 'append' ? !existingSet.value.has(lbl) : true))
  if (!candidates.length) return

  if (props.mode === 'append') {
    const set = new Set(pendingAppend.value)
    const allChecked = candidates.every((c) => set.has(c))
    if (allChecked) {
      pendingAppend.value = pendingAppend.value.filter((c) => !candidates.includes(c))
    } else {
      candidates.forEach((c) => set.add(c))
      pendingAppend.value = Array.from(set)
    }
    return
  }

  const cur = new Set(props.modelValue || [])
  const allChecked = candidates.every((c) => cur.has(c))
  if (allChecked) {
    emit('update:modelValue', (props.modelValue || []).filter((c) => !candidates.includes(c)))
  } else {
    candidates.forEach((c) => cur.add(c))
    emit('update:modelValue', Array.from(cur))
  }
}

const canSelectFilteredCount = computed(() =>
  filteredPersonnel.value.filter((p) => (props.mode === 'append' ? !existingSet.value.has(p.ccLabel) : true)).length
)

const allFilteredSelected = computed(() => {
  const cands = filteredPersonnel.value.filter((p) => (props.mode === 'append' ? !existingSet.value.has(p.ccLabel) : true))
  if (!cands.length) return false
  return cands.every((p) => selectedSet.value.has(p.ccLabel))
})

function confirmAppend() {
  if (!pendingAppend.value.length) return
  emit('confirm', [...pendingAppend.value])
  pendingAppend.value = []
}

function getStatusClass(status) {
  if (status === '值班') return 'st-duty'
  if (status === '外勤') return 'st-field'
  return 'st-on'
}
</script>

<template>
  <div class="cc-db-picker" :class="{ 'is-compact': compact, 'is-rule': mode === 'rule' }">
    <!-- 顶部栏：人员库标识 + 当前模式切换 -->
    <div class="cdp-top">
      <div class="cdp-title">
        <Users :size="13" />
        <span>
          {{ mode === 'rule' ? '抄送对象配置（支持动态岗位 + 人员库指定）' : '政务人员库 · 按岗位筛选抄送领导' }}
        </span>
        <em class="cdp-badge">模拟库 {{ directory.length }} 人</em>
      </div>
      <div class="cdp-top-actions">
        <button
          v-if="showResetDefault && mode === 'multi'"
          type="button"
          class="cdp-link-btn"
          @click="emit('reset-default')"
        >
          <RotateCcw :size="11" /> 恢复推荐
        </button>
        <div v-if="mode === 'rule'" class="cdp-seg">
          <button type="button" :class="{ active: ruleSubTab === 'dynamic' }" @click="ruleSubTab = 'dynamic'">
            按岗位动态匹配
          </button>
          <button type="button" :class="{ active: ruleSubTab === 'person' }" @click="ruleSubTab = 'person'">
            从人员库指定领导
          </button>
        </div>
      </div>
    </div>

    <!-- 已选回显区（multi 与 rule 模式直接展示已选标签） -->
    <div v-if="mode !== 'append'" class="cdp-selected-bar">
      <span class="cdp-sel-label">已选 {{ (modelValue || []).length }} 项：</span>
      <div v-if="(modelValue || []).length" class="cdp-sel-chips">
        <span
          v-for="item in modelValue"
          :key="item"
          class="cdp-sel-chip"
          :class="{ 'is-dyn': mode === 'rule' && isDynamicRuleItem(item) }"
        >
          <em v-if="mode === 'rule'" class="cdp-kind-tag">{{ isDynamicRuleItem(item) ? '岗位' : '人员' }}</em>
          <span>{{ compact ? item.replace('（', '·').replace('）', '') : item }}</span>
          <button type="button" class="cdp-chip-x" aria-label="移除" @click="removeSelected(item)">
            <X :size="11" />
          </button>
        </span>
      </div>
      <span v-else class="cdp-sel-empty">暂未选择抄送对象</span>
    </div>

    <!-- 规则模式 Tab 1：按岗位动态匹配 -->
    <div v-if="mode === 'rule' && ruleSubTab === 'dynamic'" class="cdp-dynamic-grid">
      <button
        v-for="dr in RULE_DYNAMIC_CC_ROLES"
        :key="dr.label"
        type="button"
        class="cdp-dyn-card"
        :class="{ active: selectedSet.has(dr.label) }"
        @click="toggleDynamicRole(dr.label)"
      >
        <div class="cdp-dyn-head">
          <span class="cdp-check" :class="{ checked: selectedSet.has(dr.label) }">
            <Check v-if="selectedSet.has(dr.label)" :size="11" />
          </span>
          <strong>{{ dr.label }}</strong>
        </div>
        <small>{{ dr.desc }}</small>
      </button>
    </div>

    <!-- 人员库按岗位筛选主体（append / multi / rule-person 模式共用） -->
    <template v-else>
      <!-- 第一步：按岗位筛选 -->
      <div class="cdp-post-strip" role="tablist" aria-label="按岗位筛选领导">
        <button
          v-for="tab in postFilterTabs"
          :key="tab.key"
          type="button"
          class="cdp-post-pill"
          :class="{ active: activePost === tab.key, 'is-local': tab.key === 'current_community' }"
          @click="activePost = tab.key"
        >
          <span>{{ tab.label }}</span>
          <em class="num">{{ tab.count }}</em>
        </button>
      </div>

      <!-- 检索栏 + 快捷全选 -->
      <div class="cdp-search-row">
        <div class="cdp-search-box">
          <Search :size="13" />
          <input
            v-model="keyword"
            type="search"
            :placeholder="compact ? '搜姓名 / 岗位 / 社区' : '输入姓名、具体岗位、部门或社区快速定位...'"
          />
          <button v-if="keyword" type="button" class="cdp-clear-btn" @click="keyword = ''">
            <X :size="12" />
          </button>
        </div>
        <button
          v-if="canSelectFilteredCount > 0 && canSelectFilteredCount <= 12"
          type="button"
          class="cdp-link-btn"
          @click="selectAllFiltered"
        >
          {{ allFilteredSelected ? '取消当前岗位' : `全选当前 (${canSelectFilteredCount})` }}
        </button>
      </div>

      <!-- 第二步：进一步选择给谁抄送 -->
      <div class="cdp-person-list">
        <button
          v-for="p in filteredPersonnel"
          :key="p.id"
          type="button"
          class="cdp-person-item"
          :class="{
            selected: selectedSet.has(p.ccLabel),
            'is-existing': mode === 'append' && existingSet.has(p.ccLabel)
          }"
          :disabled="mode === 'append' && existingSet.has(p.ccLabel)"
          @click="togglePerson(p)"
        >
          <span
            class="cdp-check"
            :class="{
              checked: selectedSet.has(p.ccLabel) || (mode === 'append' && existingSet.has(p.ccLabel)),
              existing: mode === 'append' && existingSet.has(p.ccLabel)
            }"
          >
            <Check v-if="selectedSet.has(p.ccLabel) || (mode === 'append' && existingSet.has(p.ccLabel))" :size="11" />
          </span>

          <div class="cdp-p-main">
            <div class="cdp-p-row1">
              <strong>{{ p.name }}</strong>
              <span class="cdp-post-tag">{{ p.postTitle }}</span>
              <span v-if="hasCommunity && p.community === community" class="cdp-local-tag">属地</span>
              <span v-if="mode === 'append' && existingSet.has(p.ccLabel)" class="cdp-done-tag">已抄送</span>
              <span v-else class="cdp-status-dot" :class="getStatusClass(p.status)">{{ p.status }}</span>
            </div>
            <div class="cdp-p-row2">
              <span class="cdp-dept"><Building2 :size="10" /> {{ p.dept }}</span>
              <span v-if="!compact && p.duty" class="cdp-duty">· {{ p.duty }}</span>
            </div>
          </div>
        </button>

        <div v-if="!filteredPersonnel.length" class="cdp-empty">
          当前岗位与关键词下暂无匹配人员，请切换岗位或清空搜索词
        </div>
      </div>
    </template>

    <!-- append 模式底部确认条 -->
    <div v-if="mode === 'append'" class="cdp-footer">
      <div class="cdp-foot-info">
        <ShieldCheck :size="13" />
        <template v-if="pendingAppend.length">
          已勾选 <strong class="num">{{ pendingAppend.length }}</strong> 位待追加：
          <span class="cdp-foot-names">{{ pendingAppend.map((l) => l.split('（')[0]).join('、') }}</span>
        </template>
        <template v-else>
          请先按上方岗位筛选，再勾选需要抄送知晓的领导
        </template>
      </div>
      <div class="cdp-foot-btns">
        <button type="button" class="btn sm" @click="emit('cancel')">收起</button>
        <button
          type="button"
          class="btn sm primary"
          :disabled="!pendingAppend.length"
          @click="confirmAppend"
        >
          确认抄送 ({{ pendingAppend.length }})
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cc-db-picker {
  margin-top: 8px;
  padding: 10px 11px;
  border-radius: 8px;
  border: 1px solid var(--line-strong);
  background: var(--sunken);
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
}

.cc-db-picker.is-compact {
  margin-top: 0;
  padding: 8px 9px;
  gap: 7px;
  background: var(--surface);
  border-color: var(--line);
}

.cc-db-picker.is-rule {
  margin-top: 4px;
  background: var(--surface);
}

.cdp-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
  min-width: 0;
}

.cdp-title {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  font-size: 12px;
  font-weight: 700;
  color: var(--ink);
  min-width: 0;
}

.cdp-badge {
  font-style: normal;
  font-size: 10.5px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--brand-soft);
  color: var(--primary);
}

.cdp-top-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.cdp-seg {
  display: inline-flex;
  padding: 2px;
  border-radius: 6px;
  background: var(--sunken);
  border: 1px solid var(--line);
  gap: 2px;
}

.cdp-seg button {
  border: none;
  background: transparent;
  color: var(--ink-muted);
  font-size: 11px;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: 4px;
  cursor: pointer;
}

.cdp-seg button.active {
  background: var(--primary);
  color: var(--on-primary, #ffffff);
}

.cdp-link-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  border: none;
  background: transparent;
  color: var(--primary);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  padding: 2px 4px;
  white-space: nowrap;
}

.cdp-link-btn:hover {
  text-decoration: underline;
}

.cdp-selected-bar {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  flex-wrap: wrap;
  padding: 6px 8px;
  border-radius: 6px;
  background: var(--sunken);
  border: 1px dashed var(--line-strong);
  font-size: 11.5px;
}

.cdp-sel-label {
  color: var(--ink-muted);
  font-weight: 600;
  line-height: 22px;
  flex: 0 0 auto;
}

.cdp-sel-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  flex: 1;
}

.cdp-sel-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--brand-soft);
  color: var(--primary);
  font-size: 11px;
  font-weight: 600;
}

.cdp-sel-chip.is-dyn {
  background: var(--status-ok-soft, rgba(22, 163, 74, 0.12));
  color: var(--status-ok, #15803d);
}

.cdp-kind-tag {
  font-style: normal;
  font-size: 9.5px;
  padding: 0 4px;
  border-radius: 3px;
  background: rgba(0, 0, 0, 0.08);
}

.cdp-chip-x {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  background: transparent;
  color: currentColor;
  padding: 0;
  cursor: pointer;
  opacity: 0.72;
}

.cdp-chip-x:hover {
  opacity: 1;
}

.cdp-sel-empty {
  color: var(--ink-soft);
  line-height: 22px;
}

.cdp-post-strip {
  display: flex;
  gap: 5px;
  flex-wrap: wrap;
}

.cc-db-picker.is-compact .cdp-post-strip {
  flex-wrap: wrap;
  min-width: 0;
  max-width: 100%;
  gap: 4px;
}

.cc-db-picker.is-compact .cdp-person-item {
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
}

.cdp-post-pill {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 999px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  color: var(--ink-muted);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.14s ease;
}

.cdp-post-pill em {
  font-style: normal;
  font-size: 10px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--sunken);
  color: var(--ink-soft);
}

.cdp-post-pill.is-local {
  border-style: dashed;
  border-color: var(--primary);
  color: var(--primary);
}

.cdp-post-pill:hover {
  border-color: var(--primary);
  color: var(--ink);
}

.cdp-post-pill.active {
  border-color: var(--primary);
  background: var(--primary);
  color: var(--on-primary, #ffffff);
}

.cdp-post-pill.active em {
  background: rgba(255, 255, 255, 0.22);
  color: var(--on-primary, #ffffff);
}

.cdp-search-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.cdp-search-box {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 9px;
  border-radius: 6px;
  border: 1px solid var(--control-line, var(--line-strong));
  background: var(--surface);
  color: var(--ink-soft);
}

.cdp-search-box:focus-within {
  border-color: var(--primary);
}

.cdp-search-box input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--ink);
  font-size: 12px;
}

.cdp-clear-btn {
  display: inline-flex;
  border: none;
  background: transparent;
  color: var(--ink-soft);
  cursor: pointer;
  padding: 2px;
}

.cdp-person-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  max-height: 220px;
  overflow-y: auto;
  padding-right: 2px;
}

.cc-db-picker.is-compact .cdp-person-list {
  grid-template-columns: 1fr;
  max-height: 185px;
  gap: 5px;
}

@media (max-width: 900px) {
  .cdp-person-list {
    grid-template-columns: 1fr;
  }
}

.cdp-person-item {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  padding: 7px 8px;
  border-radius: 6px;
  border: 1px solid var(--line);
  background: var(--surface);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.cdp-person-item:hover:not(:disabled) {
  border-color: var(--primary);
  background: var(--brand-soft);
}

.cdp-person-item.selected {
  border-color: var(--primary);
  background: var(--brand-soft);
}

.cdp-person-item.is-existing {
  opacity: 0.65;
  cursor: not-allowed;
  background: var(--sunken);
}

.cdp-check {
  flex: 0 0 16px;
  width: 16px;
  height: 16px;
  margin-top: 1px;
  border-radius: 4px;
  border: 1.5px solid var(--control-line, var(--line-strong));
  background: var(--surface);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--on-primary, #ffffff);
}

.cdp-check.checked {
  border-color: var(--primary);
  background: var(--primary);
}

.cdp-check.existing {
  border-color: var(--ink-soft);
  background: var(--ink-soft);
}

.cdp-p-main {
  flex: 1;
  min-width: 0;
}

.cdp-p-row1 {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

.cdp-p-row1 strong {
  font-size: 12.5px;
  color: var(--ink);
}

.cdp-post-tag {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--primary);
  background: var(--brand-soft);
  padding: 0 5px;
  border-radius: 4px;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cdp-local-tag {
  font-size: 10px;
  font-weight: 700;
  padding: 0 5px;
  border-radius: 4px;
  background: var(--status-ok-soft, rgba(22, 163, 74, 0.12));
  color: var(--status-ok, #15803d);
}

.cdp-done-tag {
  margin-left: auto;
  font-size: 10px;
  font-weight: 600;
  color: var(--ink-soft);
}

.cdp-status-dot {
  margin-left: auto;
  font-size: 10px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  color: var(--ink-soft);
}

.cdp-status-dot::before {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--status-ok, #16a34a);
}

.cdp-status-dot.st-duty::before {
  background: var(--primary);
}

.cdp-status-dot.st-field::before {
  background: var(--status-wait, #d97706);
}

.cdp-p-row2 {
  margin-top: 2px;
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: var(--ink-soft);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.cdp-dept {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
}

.cdp-duty {
  overflow: hidden;
  text-overflow: ellipsis;
}

.cdp-empty {
  grid-column: 1 / -1;
  padding: 18px 10px;
  text-align: center;
  font-size: 12px;
  color: var(--ink-soft);
}

.cdp-dynamic-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

@media (max-width: 1100px) {
  .cdp-dynamic-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.cdp-dyn-card {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 7px 8px;
  border-radius: 6px;
  border: 1px solid var(--line);
  background: var(--sunken);
  text-align: left;
  cursor: pointer;
  transition: all 0.14s ease;
}

.cdp-dyn-card:hover {
  border-color: var(--primary);
}

.cdp-dyn-card.active {
  border-color: var(--primary);
  background: var(--brand-soft);
}

.cdp-dyn-head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.cdp-dyn-head strong {
  font-size: 12px;
  color: var(--ink);
}

.cdp-dyn-card small {
  font-size: 10.5px;
  color: var(--ink-soft);
  line-height: 1.35;
}

.cdp-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding-top: 8px;
  border-top: 1px dashed var(--line-strong);
}

.cdp-foot-info {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  color: var(--ink-muted);
  min-width: 0;
  flex: 1;
}

.cdp-foot-names {
  color: var(--primary);
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cdp-foot-btns {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
}
</style>
