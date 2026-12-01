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
 * One side of a comparison, or the difference, written out as a table.
 *
 * Every table of a comparison has the same rows and columns in the same
 * order (compare.ts lines them up), and they scroll as one: what is level
 * on screen is the same cell in each. A difference is green where B grew
 * and red where it shrank, the stronger the larger; one within the
 * threshold is written faint, as no change.
 */
import { computed, ref, watch } from 'vue'
import { change, changed, type Aligned, type DiffType } from './compare'

const props = defineProps<{
  aligned: Aligned
  shown: { rows: number[]; columns: number[] }
  side: 'a' | 'b' | 'diff'
  diffType: DiffType
  threshold: number
  title: string
  locale: string
}>()
const scroll = defineModel<{ top: number; left: number }>('scroll', { default: () => ({ top: 0, left: 0 }) })

const formatter = computed(() => {
  try {
    return new Intl.NumberFormat(props.locale || undefined, { maximumFractionDigits: 2 })
  } catch {
    return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 })
  }
})
const plain = (value: number | null) => (value === null ? '' : formatter.value.format(value))
const signed = (value: number | null, unit = '') =>
  value === null ? '–' : `${value > 0 ? '+' : value < 0 ? '−' : '±'}${formatter.value.format(Math.abs(value))}${unit}`

/* The largest change shown, which the strongest colour stands for. */
const largest = computed(() => {
  let most = 0
  for (const row of props.shown.rows)
    for (const column of props.shown.columns) {
      const value = change(props.aligned.a[row][column], props.aligned.b[row][column], 'absolute')
      if (value !== null) most = Math.max(most, Math.abs(value))
    }
  return most
})

function cell(row: number, column: number): { text: string; style?: Record<string, string>; faint?: boolean } {
  const { a, b } = props.aligned
  if (props.side !== 'diff') return { text: plain((props.side === 'a' ? a : b)[row][column]) }
  const absolute = change(a[row][column], b[row][column], 'absolute')
  const percent = change(a[row][column], b[row][column], 'percent')
  const text =
    props.diffType === 'absolute'
      ? signed(absolute)
      : props.diffType === 'percent'
        ? signed(percent, ' %')
        : `${signed(absolute)} (${signed(percent, ' %')})`
  if (!changed(props.aligned, row, column, props.threshold) || absolute === null) return { text, faint: true }
  const share = largest.value ? Math.abs(absolute) / largest.value : 0
  const tone = absolute > 0 ? 'var(--visual-rise, #2f9e6b)' : 'var(--visual-fall, #d9534f)'
  return { text, style: { background: `color-mix(in srgb, ${tone} ${Math.round(12 + share * 48)}%, transparent)` } }
}

/* Scrolled together with the other tables: each follows a scroll it did not make itself. */
const box = ref<HTMLElement>()
watch(scroll, (now) => {
  const element = box.value
  if (!element) return
  if (Math.abs(element.scrollTop - now.top) > 1) element.scrollTop = now.top
  if (Math.abs(element.scrollLeft - now.left) > 1) element.scrollLeft = now.left
})
function scrolled() {
  const element = box.value
  if (element) scroll.value = { top: element.scrollTop, left: element.scrollLeft }
}
</script>

<template>
  <div class="compare-table" :class="`compare-table--${side}`">
    <p class="compare-table__title" :title="title">{{ title }}</p>
    <div ref="box" class="compare-table__box" @scroll.passive="scrolled">
      <table>
        <thead>
          <tr>
            <th class="compare-table__label">{{ aligned.label }}</th>
            <th v-for="column in shown.columns" :key="column">{{ aligned.columns[column] }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in shown.rows" :key="row">
            <th class="compare-table__label" scope="row">{{ aligned.rows[row] }}</th>
            <td
              v-for="column in shown.columns"
              :key="column"
              :class="{ 'compare-table__faint': cell(row, column).faint }"
              :style="cell(row, column).style"
            >
              {{ cell(row, column).text }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.compare-table {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  height: 100%;
}

.compare-table__title {
  flex: none;
  margin: 0;
  padding: 2px 8px;
  font-size: 0.75rem;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.compare-table__box {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

table {
  border-collapse: collapse;
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  width: 100%;
}

th,
td {
  padding: 3px 8px;
  border-bottom: 1px solid color-mix(in srgb, currentColor 10%, transparent);
  white-space: nowrap;
}

td {
  text-align: right;
}

thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  text-align: right;
  font-weight: 600;
  background: var(--color-pane, var(--color-bg, Canvas));
  color: inherit;
}

.compare-table__label {
  position: sticky;
  left: 0;
  text-align: left;
  font-weight: 500;
  background: var(--color-pane, var(--color-bg, Canvas));
  color: inherit;
}

thead .compare-table__label {
  z-index: 2;
}

.compare-table__faint {
  opacity: 0.45;
}
</style>
