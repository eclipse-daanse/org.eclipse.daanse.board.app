<!--
Copyright (c) 2026 Contributors to the Eclipse Foundation.

This program and the accompanying materials are made
available under the terms of the Eclipse Public License 2.0
which is available at https://www.eclipse.org/legal/epl-2.0/

SPDX-License-Identifier: EPL-2.0

Contributors:
    Smart City Jena
-->

<!--
  An answer drawn as a cube: one hierarchy across the front, one down it,
  one into the depth. Every cell on the front face holds every measure the
  query asked for, one under the other; the top and the side show the first
  measure of the cells behind.

  Which hierarchy lies along which edge is the viewer's to choose, and a
  hierarchy not on an edge is held at one of its members. Clicking a row or
  a column caption picks it out across the faces it runs over; clicking a
  layer's caption brings that layer to the front.
-->
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { DButton, DIcon, DSelect } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import type { Cellset } from 'org.eclipse.daanse.board.app.lib.datasource.xmla'
import {
  DEFAULT_LIMITS,
  EDGES,
  NOTHING,
  cubeFaces,
  cubeShape,
  fitLayout,
  geometryFor,
  placeOn,
  rotate,
  sideFace,
  toggle,
  topFace,
  type CubeLayout,
  type CubeSelection,
  type Edge,
  type FaceLimits,
} from './cube'

export interface CubeColors {
  /** The face of a cell. */
  cell: string
  /** Lines between cells. */
  line: string
  text: string
  /** A picked-out row, column and the layer at the front. */
  row: string
  column: string
  layer: string
}

export interface CubeCellEvent {
  /** The member of every hierarchy the cell stands at, the held ones included. */
  members: Record<string, string>
  /** Each measure's value, by the measure's unique name ('' where there is none). */
  values: Record<string, { value: number | string; formatted: string } | null>
}

const props = withDefaults(
  defineProps<{
    cellset: Cellset | null
    /** Hide the bar for choosing the edges; a dashboard may fix them. */
    toolbar?: boolean
    limits?: FaceLimits
    colors?: Partial<CubeColors>
    /** Font size on the front face, in pixels. */
    fontSize?: number
  }>(),
  { toolbar: true, limits: () => DEFAULT_LIMITS, colors: () => ({}), fontSize: 12 },
)

const emit = defineEmits<{
  (event: 'cell', payload: CubeCellEvent): void
}>()

/** Which hierarchy lies along which edge; kept by whoever shows the cube. */
const layout = defineModel<Partial<CubeLayout> | null>('layout', { default: null })
/** The measures not shown, by unique name. */
const hiddenMeasures = defineModel<string[]>('hiddenMeasures', { default: () => [] })

const { t } = useTranslation('xmla')

const shape = computed(() => (props.cellset ? cubeShape(props.cellset) : null))
const fitted = computed<CubeLayout | null>(() => (shape.value ? fitLayout(shape.value, layout.value ?? {}) : null))

function setLayout(next: CubeLayout) {
  layout.value = next
  selection.value = NOTHING
  front.value = 0
}

const measures = computed(() => shape.value?.measures ?? [])
const shownMeasures = computed(() => {
  const shown = measures.value.filter(m => !hiddenMeasures.value.includes(m.uniqueName))
  // A cell with nothing to show is no cell; and an answer without measures still has values.
  return shown.length ? shown : measures.value.length ? [measures.value[0]] : [{ uniqueName: '', caption: '', depth: 0 }]
})
function toggleMeasure(uniqueName: string) {
  const hidden = hiddenMeasures.value
  hiddenMeasures.value = hidden.includes(uniqueName) ? hidden.filter(h => h !== uniqueName) : [...hidden, uniqueName]
}

const faces = computed(() => (shape.value && fitted.value ? cubeFaces(shape.value, fitted.value, props.limits) : null))

/* ---- where the viewer looks --------------------------------------- */

const selection = ref<CubeSelection>(NOTHING)
/** The layer at the front; those before it are peeled away. */
const front = ref(0)
watch(shape, () => {
  selection.value = NOTHING
  front.value = 0
})

const shownLayers = computed(() => faces.value?.layers.slice(front.value) ?? [])

function pickCell(column: number, row: number) {
  const same = selection.value.column === column && selection.value.row === row
  selection.value = same ? { ...selection.value, column: null, row: null } : { ...selection.value, column, row }
  if (same || !faces.value || !fitted.value) return
  const f = faces.value
  const l = fitted.value
  const members: Record<string, string> = { ...l.fixed }
  if (l.x) members[l.x] = f.columns[column].uniqueName
  if (l.y) members[l.y] = f.rows[row].uniqueName
  if (l.z) members[l.z] = f.layers[front.value].uniqueName
  const values: CubeCellEvent['values'] = {}
  for (const m of shownMeasures.value) {
    const cell = f.value(column, row, front.value, m.uniqueName)
    values[m.uniqueName] = cell ? { value: cell.value, formatted: cell.formatted } : null
  }
  emit('cell', { members, values })
}
const pickRow = (row: number) => (selection.value = toggle(selection.value, 'row', row))
const pickColumn = (column: number) => (selection.value = toggle(selection.value, 'column', column))
function bringForward(layer: number) {
  front.value = front.value === layer ? 0 : layer
}
function step(by: number) {
  const count = faces.value?.layers.length ?? 1
  front.value = (front.value + by + count) % count
}

/* ---- the edges ---------------------------------------------------- */

// i18n-keys: xmla:Cube.edge.*
const edgeOptions = computed(() => [
  ...(shape.value?.dimensions ?? []).map(d => ({ uid: d.hierarchy, name: d.caption })),
])
function placeEdge(edge: Edge, hierarchy: unknown) {
  if (!shape.value || !fitted.value || typeof hierarchy !== 'string') return
  setLayout(placeOn(shape.value, fitted.value, hierarchy, edge))
}
const held = computed(() =>
  (shape.value?.dimensions ?? [])
    .filter(d => fitted.value && d.hierarchy in fitted.value.fixed)
    .map(d => ({ hierarchy: d.hierarchy, caption: d.caption, options: d.members.map(m => ({ uid: m.uniqueName, name: m.caption })) })),
)
function hold(hierarchy: string, member: unknown) {
  if (!fitted.value || typeof member !== 'string') return
  setLayout({ ...fitted.value, fixed: { ...fitted.value.fixed, [hierarchy]: member } })
}
const captionOf = (hierarchy: string | null) => shape.value?.dimensions.find(d => d.hierarchy === hierarchy)?.caption ?? ''

/* ---- the drawing -------------------------------------------------- */

const PAD = 10
const rowDepth = computed(() => Math.max(0, ...(faces.value?.rows ?? []).map(r => r.depth)))
const g = computed(() => geometryFor(shownMeasures.value.length, rowDepth.value))

const box = computed(() => {
  const f = faces.value
  if (!f) return null
  const geo = g.value
  const depth = shownLayers.value.length * geo.layerDepth
  const dx = depth * geo.slantX
  const dy = depth * geo.slantY
  const width = f.columns.length * geo.cellWidth
  const height = f.rows.length * geo.cellHeight
  const fx = PAD + geo.rowHeader
  // Above the front face: the top face, and over it the edges' titles.
  const fy = PAD + 18 + dy
  return {
    fx,
    fy,
    width,
    height,
    depth,
    dx,
    dy,
    totalWidth: fx + width + dx + PAD,
    totalHeight: fy + height + geo.columnHeader + 18 + PAD,
  }
})

const palette = computed<CubeColors>(() => ({
  cell: 'var(--color-bg, #fff)',
  line: 'var(--color-divider, #c8c8c8)',
  text: 'var(--color-fg, #222)',
  row: 'rgba(214, 69, 65, 0.28)',
  column: 'rgba(76, 160, 80, 0.28)',
  layer: 'rgba(240, 150, 40, 0.9)',
  ...props.colors,
}))

/** As much of a caption as fits, by an estimate of the font's width. */
function fit(text: string, room: number, size: number): string {
  const most = Math.max(2, Math.floor(room / (size * 0.58)))
  return text.length > most ? `${text.slice(0, most - 1)}…` : text
}

const text = (column: number, row: number, layer: number, measure: string) =>
  faces.value?.value(column, row, layer, measure)?.formatted ?? ''

const lastColumn = computed(() => Math.max(0, (faces.value?.columns.length ?? 1) - 1))
const clippedNote = computed(() => {
  const c = faces.value?.clipped
  if (!c || !(c.columns || c.rows || c.layers)) return ''
  return t('Cube.clipped', { columns: c.columns, rows: c.rows, layers: c.layers })
})
</script>

<template>
  <div class="cube">
    <p v-if="!shape" class="cube__empty">{{ t('Cube.nothing') }}</p>
    <template v-else>
      <div v-if="toolbar && fitted" class="cube__bar">
        <label v-for="edge in EDGES" :key="edge" class="cube__edge">
          <span class="cube__edge-label">{{ t(`Cube.edge.${edge}`) }}</span>
          <DSelect
            size="sm"
            :options="edgeOptions"
            :model-value="fitted[edge]"
            :placeholder="t('Cube.none')"
            :disabled="!edgeOptions.length"
            @update:model-value="(value: unknown) => placeEdge(edge, value)"
          />
        </label>
        <DButton size="sm" intent="quiet" :title="t('Cube.rotateHint')" :disabled="edgeOptions.length < 2" @click="setLayout(rotate(fitted))">
          <DIcon name="3d_rotation" size="sm" /> {{ t('Cube.rotate') }}
        </DButton>
        <label v-for="h in held" :key="h.hierarchy" class="cube__edge">
          <span class="cube__edge-label">{{ h.caption }}</span>
          <DSelect size="sm" :options="h.options" :model-value="fitted.fixed[h.hierarchy]" @update:model-value="(value: unknown) => hold(h.hierarchy, value)" />
        </label>
        <span v-if="fitted.z && faces && faces.layers.length > 1" class="cube__layers">
          <DButton size="sm" intent="quiet" :title="t('Cube.previousLayer')" @click="step(-1)">‹</DButton>
          <span class="cube__layer-name" :title="t('Cube.frontHint')">{{ faces.layers[front]?.caption }}</span>
          <DButton size="sm" intent="quiet" :title="t('Cube.nextLayer')" @click="step(1)">›</DButton>
        </span>
        <DButton
          v-if="selection.row !== null || selection.column !== null"
          size="sm"
          intent="quiet"
          @click="selection = NOTHING"
        >{{ t('Cube.clear') }}</DButton>
      </div>

      <div class="cube__stage">
        <svg
          v-if="faces && box"
          class="cube__svg"
          :viewBox="`0 0 ${box.totalWidth} ${box.totalHeight}`"
          :style="{ maxWidth: `${box.totalWidth * 1.6}px` }"
          role="img"
          :aria-label="t('Cube.label', { x: captionOf(fitted!.x), y: captionOf(fitted!.y), z: captionOf(fitted!.z) })"
          :font-size="fontSize"
          :fill="palette.text"
        >
          <!-- The edges' titles. -->
          <text class="cube__title" :x="PAD" :y="PAD + 12">{{ captionOf(fitted!.y) }}</text>
          <text
            class="cube__title"
            :x="box.fx + box.width / 2"
            :y="box.fy + box.height + g.columnHeader + 14"
            text-anchor="middle"
          >{{ captionOf(fitted!.x) }}</text>
          <text v-if="fitted!.z" class="cube__title" :x="box.fx + box.dx / 2" :y="PAD + 12" text-anchor="middle">
            {{ captionOf(fitted!.z) }}
          </text>

          <!-- The top face: the first row of every layer, leaning back; its y runs negative into the depth. -->
          <g :transform="topFace(g, box.fx, box.fy)">
            <template v-for="(layer, li) in shownLayers" :key="`t${layer.index}`">
              <rect
                v-for="(column, c) in faces.columns"
                :key="column.index"
                :x="c * g.cellWidth"
                :y="-(li + 1) * g.layerDepth"
                :width="g.cellWidth"
                :height="g.layerDepth"
                :fill="palette.cell"
                :stroke="palette.line"
              />
              <rect
                v-for="(column, c) in faces.columns"
                :key="`s${column.index}`"
                :x="c * g.cellWidth"
                :y="-(li + 1) * g.layerDepth"
                :width="g.cellWidth"
                :height="g.layerDepth"
                class="cube__shade cube__shade--top"
                fill="currentColor"
              />
              <rect
                v-for="(column, c) in faces.columns"
                v-show="selection.column === c"
                :key="`h${column.index}`"
                :x="c * g.cellWidth"
                :y="-(li + 1) * g.layerDepth"
                :width="g.cellWidth"
                :height="g.layerDepth"
                class="cube__shade"
                :fill="palette.column"
              />
              <text
                v-for="(column, c) in faces.columns"
                :key="`v${column.index}`"
                :x="(c + 0.5) * g.cellWidth"
                :y="-(li + 0.5) * g.layerDepth + 4"
                text-anchor="middle"
                class="cube__face-value"
              >{{ fit(text(c, 0, layer.index, shownMeasures[0].uniqueName), g.cellWidth - 6, fontSize - 1) }}</text>
              <!-- The layer's caption along the left edge: a click brings it to the front. -->
              <text
                v-if="fitted!.z"
                class="cube__caption cube__caption--layer"
                :class="{ 'cube__caption--on': li === 0 && front > 0 }"
                :x="-6"
                :y="-(li + 0.5) * g.layerDepth + 4"
                text-anchor="end"
                @click="bringForward(layer.index)"
              >
                <title>{{ layer.caption }}</title>
                {{ fit(layer.caption, 110, fontSize) }}
              </text>
            </template>
            <rect
              v-if="fitted!.z && shownLayers.length"
              :x="0"
              :y="-g.layerDepth"
              :width="box.width"
              :height="g.layerDepth"
              fill="none"
              :stroke="palette.layer"
              stroke-width="1.5"
            />
          </g>

          <!-- The side face: the last column of every layer, running back. -->
          <g :transform="sideFace(g, box.fx + box.width, box.fy)">
            <template v-for="(layer, li) in shownLayers" :key="`r${layer.index}`">
              <template v-for="(row, r) in faces.rows" :key="row.index">
                <rect
                  :x="li * g.layerDepth"
                  :y="r * g.cellHeight"
                  :width="g.layerDepth"
                  :height="g.cellHeight"
                  :fill="palette.cell"
                  :stroke="palette.line"
                />
                <rect
                  :x="li * g.layerDepth"
                  :y="r * g.cellHeight"
                  :width="g.layerDepth"
                  :height="g.cellHeight"
                  class="cube__shade cube__shade--side"
                  fill="currentColor"
                />
                <rect
                  v-if="selection.row === r"
                  :x="li * g.layerDepth"
                  :y="r * g.cellHeight"
                  :width="g.layerDepth"
                  :height="g.cellHeight"
                  class="cube__shade"
                  :fill="palette.row"
                />
                <text
                  :x="(li + 0.5) * g.layerDepth"
                  :y="(r + 0.5) * g.cellHeight + 4"
                  text-anchor="middle"
                  class="cube__face-value"
                >{{ fit(text(lastColumn, r, layer.index, shownMeasures[0].uniqueName), g.layerDepth - 2, fontSize - 2) }}</text>
              </template>
            </template>
            <rect
              v-if="fitted!.z && shownLayers.length"
              :x="0"
              :y="0"
              :width="g.layerDepth"
              :height="box.height"
              fill="none"
              :stroke="palette.layer"
              stroke-width="1.5"
            />
          </g>

          <!-- The front face: the layer in front, every measure in every cell. -->
          <g :transform="`translate(${box.fx} ${box.fy})`">
            <template v-for="(row, r) in faces.rows" :key="row.index">
              <g
                v-for="(column, c) in faces.columns"
                :key="column.index"
                class="cube__cell"
                :transform="`translate(${c * g.cellWidth} ${r * g.cellHeight})`"
                @click="pickCell(c, r)"
              >
                <rect :width="g.cellWidth" :height="g.cellHeight" :fill="palette.cell" :stroke="palette.line" />
                <rect v-if="selection.row === r" :width="g.cellWidth" :height="g.cellHeight" :fill="palette.row" />
                <rect v-if="selection.column === c" :width="g.cellWidth" :height="g.cellHeight" :fill="palette.column" />
                <template v-for="(measure, k) in shownMeasures" :key="measure.uniqueName">
                  <line
                    v-if="k > 0"
                    :x1="4"
                    :x2="g.cellWidth - 4"
                    :y1="7 + k * 16"
                    :y2="7 + k * 16"
                    :stroke="palette.line"
                    stroke-dasharray="3 2"
                  />
                  <text :x="g.cellWidth / 2" :y="20 + k * 16" text-anchor="middle">
                    {{ fit(text(c, r, front, measure.uniqueName), g.cellWidth - 8, fontSize) }}
                  </text>
                </template>
                <rect
                  v-if="selection.row === r && selection.column === c"
                  :width="g.cellWidth"
                  :height="g.cellHeight"
                  fill="none"
                  :stroke="palette.text"
                  stroke-width="2"
                />
              </g>
            </template>
            <rect
              v-if="fitted!.z"
              :width="box.width"
              :height="box.height"
              fill="none"
              :stroke="palette.layer"
              stroke-width="1.5"
            />
          </g>

          <!-- Row captions, stepped in by level. -->
          <text
            v-for="(row, r) in faces.rows"
            :key="`row${row.index}`"
            class="cube__caption"
            :class="{ 'cube__caption--on': selection.row === r }"
            :x="PAD + row.depth * 12"
            :y="box.fy + (r + 0.5) * g.cellHeight + 4"
            @click="pickRow(r)"
          >
            <title>{{ row.caption }}</title>
            {{ fit(row.caption, g.rowHeader - row.depth * 12 - 10, fontSize) }}
          </text>

          <!-- Column captions, under the front face. -->
          <text
            v-for="(column, c) in faces.columns"
            :key="`col${column.index}`"
            class="cube__caption"
            :class="{ 'cube__caption--on': selection.column === c }"
            :x="box.fx + (c + 0.5) * g.cellWidth"
            :y="box.fy + box.height + 16"
            text-anchor="middle"
            @click="pickColumn(c)"
          >
            <title>{{ column.caption }}</title>
            {{ fit(column.caption, g.cellWidth - 4, fontSize) }}
          </text>
        </svg>
      </div>

      <div class="cube__foot">
        <div v-if="measures.length" class="cube__legend" role="group" :aria-label="t('Cube.measures')">
          <span class="cube__legend-title">{{ t('Cube.measures') }}</span>
          <button
            v-for="(measure, k) in measures"
            :key="measure.uniqueName"
            type="button"
            class="cube__measure"
            :class="{ 'cube__measure--off': hiddenMeasures.includes(measure.uniqueName) }"
            :aria-pressed="!hiddenMeasures.includes(measure.uniqueName)"
            :title="t('Cube.measureHint')"
            @click="toggleMeasure(measure.uniqueName)"
          >
            <span class="cube__measure-line" :class="{ 'cube__measure-line--dashed': k > 0 }" />
            {{ measure.caption }}
          </button>
        </div>
        <span v-if="clippedNote" class="cube__note">{{ clippedNote }}</span>
      </div>
    </template>
  </div>
</template>

<style scoped>
.cube {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  font-size: var(--text-sm, 13px);
  color: var(--color-fg);
}

.cube__empty {
  margin: 0;
  padding: 12px;
  color: var(--color-dim);
}

.cube__bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
  padding: 4px 8px;
  border-bottom: 1px solid var(--color-divider);
  flex: none;
}

.cube__edge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.cube__edge-label {
  color: var(--color-dim);
  white-space: nowrap;
}

.cube__layers {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.cube__layer-name {
  max-width: 14em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

.cube__stage {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 8px;
}

.cube__svg {
  display: block;
  width: 100%;
  height: auto;
  margin: 0 auto;
  user-select: none;
}

.cube__shade {
  pointer-events: none;
}

/* The faces turned away from the light: shaded with the text colour, so dark themes shade too. */
.cube__shade--top {
  fill-opacity: 0.05;
}

.cube__shade--side {
  fill-opacity: 0.1;
}

.cube__face-value {
  pointer-events: none;
  opacity: 0.85;
}

.cube__title {
  font-weight: 700;
}

.cube__caption {
  cursor: pointer;
}

.cube__caption:hover,
.cube__caption--on {
  font-weight: 700;
  text-decoration: underline;
}

.cube__cell {
  cursor: pointer;
}

.cube__foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  padding: 4px 8px;
  flex: none;
}

.cube__legend {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
}

.cube__legend-title {
  color: var(--color-dim);
}

.cube__measure {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 6px;
  border: 1px solid var(--color-divider);
  border-radius: 4px;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.cube__measure--off {
  opacity: 0.45;
  text-decoration: line-through;
}

.cube__measure-line {
  width: 16px;
  border-top: 1px solid currentColor;
}

.cube__measure-line--dashed {
  border-top-style: dashed;
}

.cube__note {
  color: var(--color-dim);
}
</style>
