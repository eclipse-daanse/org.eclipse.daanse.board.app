<!--
Copyright (c) 2026 Contributors to the Eclipse Foundation.

This program and the accompanying materials are made
available under the terms of the Eclipse Public License 2.0
which is available at https://www.eclipse.org/legal/epl-2.0/

SPDX-License-Identifier: EPL-2.0

Contributors:
    Smart City Jena
-->

<script setup lang="ts">
/*
 * Two parts of a table against each other, laid out as the settings say:
 * A and B side by side, side by side with their difference, or the
 * difference alone - each drawn as the chart's kind, or written out as a
 * table.
 *
 * Which two parts are compared, and the layout, are picked on the widget
 * itself, as on the pivot table's comparison; what is picked is written to
 * the settings, so the board keeps it.
 */
import { computed, ref } from 'vue'
import { useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import { DIcon } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { SMALL, type Look } from './drawing'
import { compare, drawingsOf, LAYOUTS, type CompareLayout, type CompareSettings, type DiffType, type Display } from './compare'
import { gridOf } from './film'
import type { Table } from './table'
import VisualChart from './VisualChart.vue'
import CompareTable from './CompareTable.vue'

const props = defineProps<{
  table: Table | null
  base: Omit<Look, 'aspect' | 'small'>
  settings: CompareSettings & { layout: CompareLayout; diffType: DiffType; display: Display }
  width: number
  height: number
  /** Whether the source is still on its way, when no problem is named yet. */
  waiting: boolean
}>()

const emit = defineEmits<{
  pick: [side: 'a' | 'b', label: string]
  layout: [layout: CompareLayout]
  click: [params: { name?: string; value?: unknown }, side: string]
  rightClick: [params: { name?: string; value?: unknown }, side: string]
}>()

const { t } = useTranslation('visual')

/* The bar the sides and the layout are picked on. */
const BAR = 34

const comparison = computed(() => compare(props.table, props.settings))
const layout = computed(() => props.settings.layout)
const panels = computed<('a' | 'b' | 'diff')[]>(() =>
  layout.value === 'sideBySide' ? ['a', 'b'] : layout.value === 'diffOnly' ? ['diff'] : ['a', 'b', 'diff'],
)
/*
 * Charts are laid out as their shape asks - three wide ones may stand two over one. Tables stand in
 * one row whatever the tile, so that a row of A, of B and of the difference is level across all three.
 */
const grid = computed(() =>
  props.settings.display === 'table'
    ? { columns: panels.value.length, rows: 1, width: props.width / panels.value.length, height: Math.max(0, props.height - BAR) }
    : gridOf(panels.value.length, props.width, Math.max(0, props.height - BAR)),
)
const look = computed<Look>(() => {
  const cell = grid.value
  return {
    ...props.base,
    aspect: cell.width && cell.height ? Math.round((cell.width / cell.height) * 4) / 4 : 0,
    small: !!cell.width && (cell.width < SMALL.width || cell.height < SMALL.height),
  }
})
const drawings = computed(() =>
  comparison.value && props.settings.display === 'chart'
    ? drawingsOf(comparison.value, look.value, layout.value, props.settings.diffType)
    : {},
)

/* i18n-keys: visual:Compare.* */
const titleOf = (panel: 'a' | 'b' | 'diff') => {
  const c = comparison.value
  if (!c) return ''
  if (panel === 'a') return `${t('Compare.a')}: ${c.a}`
  if (panel === 'b') return `${t('Compare.b')}: ${c.b}`
  return props.settings.diffType === 'percent' ? t('Compare.diffPercent') : t('Compare.diff')
}
const problemText = (panel: 'a' | 'b' | 'diff') => {
  const drawing = drawings.value[panel]
  return drawing && 'problem' in drawing && !props.waiting ? t(`Problem.${drawing.problem}`) : ''
}
/* Without two parts there is nothing to compare: said once, in place of the panels. */
const missing = computed(() => {
  if (comparison.value || props.waiting) return ''
  return props.table && props.table.rows.length ? t('Problem.needsSides') : t('Problem.noData')
})

const columns = computed(() => `repeat(${grid.value.columns}, minmax(0, 1fr))`)
const scroll = ref({ top: 0, left: 0 })

function swap() {
  const c = comparison.value
  if (!c) return
  emit('pick', 'a', c.b)
  emit('pick', 'b', c.a)
}
</script>

<template>
  <div class="compare">
    <div class="compare__bar">
      <template v-if="comparison">
        <label class="compare__side">
          <span class="compare__tag compare__tag--a">{{ t('Compare.a') }}</span>
          <select :value="comparison.a" :aria-label="t('Compare.sideA')" @change="emit('pick', 'a', ($event.target as HTMLSelectElement).value)">
            <option v-for="side in comparison.sides" :key="side" :value="side">{{ side }}</option>
          </select>
        </label>
        <button type="button" class="compare__swap" :title="t('Compare.swap')" :aria-label="t('Compare.swap')" @click="swap"><DIcon name="swap_horiz" size="sm" /></button>
        <label class="compare__side">
          <span class="compare__tag compare__tag--b">{{ t('Compare.b') }}</span>
          <select :value="comparison.b" :aria-label="t('Compare.sideB')" @change="emit('pick', 'b', ($event.target as HTMLSelectElement).value)">
            <option v-for="side in comparison.sides" :key="side" :value="side">{{ side }}</option>
          </select>
        </label>
      </template>
      <div class="compare__layouts" role="radiogroup" :aria-label="t('Form.layout')">
        <button
          v-for="each in LAYOUTS"
          :key="each"
          type="button"
          role="radio"
          class="compare__layout"
          :class="{ 'compare__layout--on': each === layout }"
          :aria-checked="each === layout"
          @click="emit('layout', each)"
        >
          {{ t(`Options.layout.${each}`) }}
        </button>
      </div>
    </div>
    <p v-if="missing" class="compare__problem">{{ missing }}</p>
    <div v-else-if="comparison" class="compare__panels" :style="{ gridTemplateColumns: columns }">
      <div v-for="panel in panels" :key="panel" class="compare__panel" :class="`compare__panel--${panel}`">
        <CompareTable
          v-if="settings.display === 'table'"
          v-model:scroll="scroll"
          :aligned="comparison.aligned"
          :shown="comparison.shown"
          :side="panel"
          :diff-type="settings.diffType"
          :threshold="settings.threshold"
          :title="titleOf(panel)"
          :locale="base.locale"
        />
        <template v-else-if="drawings[panel]">
          <p class="compare__title" :title="titleOf(panel)">{{ titleOf(panel) }}</p>
          <div class="compare__chart">
            <VisualChart
              :drawing="drawings[panel]!"
              :look="look"
              :problem-text="problemText(panel)"
              @click="(params) => emit('click', params, panel)"
              @right-click="(params) => emit('rightClick', params, panel)"
            />
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.compare {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}

.compare__bar {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-height: 34px;
  padding: 3px 8px;
  font-size: 0.75rem;
  border-bottom: 1px solid color-mix(in srgb, currentColor 10%, transparent);
}

.compare__side {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.compare__side select {
  max-width: 14em;
  min-width: 0;
  padding: 2px 4px;
  font: inherit;
  color: inherit;
  background: transparent;
  border: 1px solid color-mix(in srgb, currentColor 25%, transparent);
  border-radius: 4px;
}

.compare__tag {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 4px;
  font-weight: 700;
  color: #fff;
}

.compare__tag--a {
  background: var(--compare-a, var(--color-fn, #5b7bd5));
}

.compare__tag--b {
  background: var(--compare-b, var(--color-warn, #d58a3b));
}

.compare__swap,
.compare__layout {
  padding: 2px 8px;
  white-space: nowrap;
  font: inherit;
  color: inherit;
  background: transparent;
  border: 1px solid color-mix(in srgb, currentColor 25%, transparent);
  border-radius: 4px;
  cursor: pointer;
}

.compare__layouts {
  display: inline-flex;
  max-width: 100%;
  margin-left: auto;
  /* A tile narrower than the three buttons scrolls them rather than cutting them off. */
  overflow-x: auto;
  scrollbar-width: none;
}

.compare__layout {
  border-radius: 0;
}

.compare__layout:first-child {
  border-radius: 4px 0 0 4px;
}

.compare__layout:last-child {
  border-radius: 0 4px 4px 0;
}

.compare__layout + .compare__layout {
  border-left: 0;
}

.compare__layout--on {
  color: #fff;
  background: var(--color-accent, #4f7cff);
  border-color: var(--color-accent, #4f7cff);
}

.compare__panels {
  display: grid;
  flex: 1;
  min-height: 0;
  grid-auto-rows: minmax(0, 1fr);
}

.compare__panel {
  display: flex;
  flex-direction: column;
  position: relative;
  min-width: 0;
  min-height: 0;
}

.compare__panel + .compare__panel {
  box-shadow: inset 1px 0 0 color-mix(in srgb, currentColor 10%, transparent);
}

.compare__title {
  flex: none;
  margin: 0;
  padding: 2px 8px;
  font-size: 0.75rem;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.compare__chart {
  position: relative;
  flex: 1;
  min-height: 0;
}

.compare__problem {
  margin: auto;
  padding: 12px;
  text-align: center;
  font-size: 0.8125rem;
  opacity: 0.75;
}
</style>
