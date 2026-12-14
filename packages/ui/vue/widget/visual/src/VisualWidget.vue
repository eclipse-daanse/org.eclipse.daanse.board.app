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
/**
 * A table drawn as something to look at.
 *
 * Everything that decides what is drawn is in drawing.ts and film.ts and
 * runs without a canvas; this component reads the settings and the data,
 * and lays out what comes back: one chart, or one per member of the rows
 * or the columns side by side, with a timeline under them when the table
 * is played through time. One timeline drives every cell, so the cells
 * always show the same period.
 *
 * The widget that compares (index.ts) lays out two parts of the table
 * against each other instead (VisualCompare.vue), from the same answer and
 * the same settings, with a few of its own.
 */
// The generated package first: it reaches the factory, the factory every
// class, and the compare settings extend VisualSettingsImpl. Entered from the
// base class instead, the chain reaches the compare settings while their base
// is not yet initialised - the order the control widgets need too.
import './gen/VisualwidgetsPackage'
import { computed, inject, onBeforeUnmount, onMounted, ref, toRefs, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useDatasourceRepository, useEObject, useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import { DTimeline } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { identifiers } from 'org.eclipse.daanse.board.app.lib.core'
import type { TinyEmitter } from 'tiny-emitter'
import { EVENT_ACTIONS_REGISTRY, type EventActionsRegistry } from 'org.eclipse.daanse.board.app.lib.api.events'
import type { VisualSettings } from './gen/VisualSettings'
import { VisualSettingsImpl } from './gen/VisualSettingsImpl'
import { VisualCompareSettingsImpl } from './gen/VisualCompareSettingsImpl'
import type { VisualCompareSettings } from './gen/VisualCompareSettings'
import { VisualCompareLayout } from './gen/VisualCompareLayout'
import { VisualWidgetInterface } from './api/VisualWidgetInterface'
import { asTable } from './table'
import { kindOf, SMALL, SPATIAL, WORDS, type Drawing, type Look, type Word } from './drawing'
import { cutOf, filmOf, gridOf } from './film'
import VisualChart from './VisualChart.vue'
import VisualCompare from './VisualCompare.vue'
import { COMPARE_BY, DIFF_TYPES, DISPLAYS, LAYOUTS, literalOf, type CompareLayout } from './compare'

/*
 * Which of the palette's visual widgets this is - the one of every kind, or
 * a family's (index.ts). What it raises on the board, and the actions a
 * board finds on it, are named after it.
 */
const props = withDefaults(
  defineProps<{
    datasourceId: string
    id?: string
    widgetType?: string
    /** What it is drawn as when it comes without settings: its family's first kind. */
    startKind?: VisualSettings['kind']
    /** Two parts of the table against each other, rather than the table played and repeated. */
    compare?: boolean
  }>(),
  { widgetType: 'VisualWidget', startKind: undefined, compare: false },
)
const { datasourceId, id: widgetId } = toRefs(props)
const WIDGET_TYPE = props.widgetType

const config = defineModel<VisualSettings>('configv', { required: true })

const eventBus = inject<TinyEmitter>(identifiers.TINY_EMITTER)!
const actionsRegistry = inject<EventActionsRegistry>(EVENT_ACTIONS_REGISTRY)!
const route = useRoute()
const pageId = (route.params.pageid as string) || ''
const { t, language } = useTranslation('visual')

const data = ref<unknown>(null)
const { update, loading, error } = useDatasourceRepository(datasourceId, 'DataTable', data)
watch(datasourceId, (now, before) => update(now, before))

/*
 * Whether the source has answered since the widget came up. Until then the
 * data is null because nothing has come yet, not because nothing came back,
 * and saying "no data" would be wrong for the second or so a query takes.
 * Watched synchronously: a request that fails at once is on its way and
 * back again before any later flush would see it was.
 */
const answered = ref(!datasourceId.value)
const settle = () => {
  answered.value = true
}
watch(
  loading,
  (now) => {
    if (!now) settle()
  },
  { flush: 'sync' },
)
watch([data, error], settle, { flush: 'sync' })
/* Waiting for a first answer or a newer one: the tile stays quiet rather than naming a problem the answer may not have. */
const waiting = computed(() => loading.value || !answered.value)

/* ------------------------------------------------------------ settings */

/*
 * Read through this, never off config: a kind chosen in the settings is
 * set on the same instance, and only the adapter useEObject attaches says
 * that it changed. A wrapper's value reaches the computed by itself.
 */
const settings = useEObject(() => config.value as VisualSettings | undefined)
const defaults = props.compare ? new VisualCompareSettingsImpl() : new VisualSettingsImpl()
type Key = keyof VisualSettings | keyof VisualCompareSettings

function setting(key: Key): unknown {
  for (const source of [settings.value, defaults] as unknown as Record<string, unknown>[]) {
    let value = source?.[key]
    // A wrapper holds its value; one read back from a stored board may hold another wrapper, or an empty object.
    for (let depth = 0; depth < 3 && value !== null && typeof value === 'object' && 'value' in value; depth++) {
      value = (value as { value: unknown }).value
    }
    // Settings are text, numbers and flags: an object left over is no value, and would be written as "[object Object]".
    if (value !== undefined && value !== null && typeof value !== 'object') return value
  }
  return undefined
}
const text = (key: Key) => String(setting(key) ?? '')
const flag = (key: Key) => setting(key) !== false && setting(key) !== 'false'
const count = (key: Key, fallback: number) => {
  const parsed = Number(setting(key))
  return Number.isFinite(parsed) ? parsed : fallback
}
/** The enum's name (ROWS) or its literal (rows), as a stored board may hold either. */
const repeatBy = (): Look['repeatBy'] => {
  const stored = text('repeatBy').toLowerCase()
  return stored === 'rows' || stored === 'columns' ? stored : 'none'
}

/* The board's own text colour, read off the tile, so a dark board gets light labels. */
const host = ref<HTMLElement>()
const textColor = ref('')
function readTextColor() {
  if (host.value) textColor.value = getComputedStyle(host.value).color
}

/*
 * The tile's size, in steps coarse enough that dragging a tile's edge
 * redraws only now and then: a redraw puts a 3D camera back home.
 */
const width = ref(0)
const height = ref(0)
function readShape() {
  const { clientWidth = 0, clientHeight = 0 } = host.value ?? {}
  if (!clientWidth || !clientHeight) return
  width.value = Math.round(clientWidth / 8) * 8
  height.value = Math.round(clientHeight / 8) * 8
}

/* The words a tooltip says, in the board's language. i18n-keys: visual:Words.* */
const words = computed(() => Object.fromEntries(WORDS.map((word) => [word, t(`Words.${word}`)])) as Record<Word, string>)

/** The settings as every drawing reads them, before the size of the box it is drawn in is known. */
const base = computed<Omit<Look, 'aspect' | 'small'>>(() => ({
  kind: kindOf(setting('kind')),
  title: text('title'),
  palette: text('palette').toLowerCase(),
  valueColumn: text('valueColumn'),
  xColumn: text('xColumn'),
  yColumn: text('yColumn'),
  zColumn: text('zColumn'),
  sizeColumn: text('sizeColumn'),
  separator: settings.value?.pathSeparator ?? ' - ',
  autoRotate: flag('autoRotate'),
  showScale: flag('showScale'),
  showLabels: flag('showLabels'),
  topN: count('topN', 10),
  frameDuration: count('frameDuration', 1500),
  timeline: flag('timeline'),
  autoplay: setting('autoplay') === true || setting('autoplay') === 'true',
  repeatBy: repeatBy(),
  openColumn: text('openColumn'),
  closeColumn: text('closeColumn'),
  lowColumn: text('lowColumn'),
  highColumn: text('highColumn'),
  textColor: textColor.value,
  locale: language.value ?? '',
  words: words.value,
}))

const table = computed(() => asTable(data.value))

/* ------------------------------------------------------------- compare */

/** What the widget that compares reads beyond what every visual widget does. */
const comparing = computed(() => ({
  by: literalOf(setting('compareBy'), COMPARE_BY, 'time'),
  a: text('sideA'),
  b: text('sideB'),
  layout: literalOf(setting('layout'), LAYOUTS, 'sideBySideDiff'),
  diffType: literalOf(setting('diffType'), DIFF_TYPES, 'absolute'),
  display: literalOf(setting('display'), DISPLAYS, 'chart'),
  threshold: Math.max(0, count('threshold', 0)),
  hideUnchanged: setting('hideUnchanged') === true || setting('hideUnchanged') === 'true',
}))

/* Picked on the widget, kept in the settings: set on the same instance, which tells whoever watches it. */
function pick(side: 'a' | 'b', label: string) {
  const held = config.value as VisualCompareSettings | undefined
  if (!held) return
  if (side === 'a') held.sideA = label
  else held.sideB = label
}
/* The layout as the model names it: a literal the model gains and this table lacks does not compile. */
const LAYOUT_OF: Record<CompareLayout, VisualCompareLayout> = {
  sideBySide: VisualCompareLayout.SIDE_BY_SIDE,
  sideBySideDiff: VisualCompareLayout.SIDE_BY_SIDE_DIFF,
  diffOnly: VisualCompareLayout.DIFF_ONLY,
}
function arrange(layout: CompareLayout) {
  const held = config.value as VisualCompareSettings | undefined
  if (held) held.layout = LAYOUT_OF[layout]
}

/* The room the timeline and a repeated chart's own title take from the tile. */
const TIMELINE = 32
const HEADING = 22

/*
 * The table cut first, into its periods and cells, which the size of each
 * cell follows from; then drawn for that size - a cell's shape decides how
 * small its labels are.
 */
// The widget that compares cuts the table its own way: nothing here is worked out for it.
const cut = computed(() => (props.compare ? null : cutOf(table.value, { ...base.value, aspect: 0, small: false })))
const grid = computed(() => {
  const played = (cut.value?.frames.length ?? 0) > 1
  const repeated = (cut.value?.cells.length ?? 0) > 0
  const room = height.value - (played ? TIMELINE : 0) - (repeated && base.value.title ? HEADING : 0)
  return gridOf(Math.max(1, cut.value?.cells.length ?? 0), width.value, Math.max(0, room))
})
const look = computed<Look>(() => {
  const cell = grid.value
  return {
    ...base.value,
    aspect: cell.width && cell.height ? Math.round((cell.width / cell.height) * 4) / 4 : 0,
    small: !!cell.width && (cell.width < SMALL.width || cell.height < SMALL.height),
  }
})
const film = computed(() => filmOf(table.value, look.value, cut.value))

/* ------------------------------------------------------------ timeline */

const frame = ref(0)
const playing = ref(false)
const periods = computed(() => film.value.frames)
// A new answer with the same periods stays on the one shown; one with fewer starts over.
watch(
  () => periods.value.length,
  (length) => {
    if (frame.value >= length) frame.value = 0
  },
)
watch(
  () => base.value.autoplay && periods.value.length > 1,
  (start) => {
    playing.value = start
  },
  { immediate: true },
)

const shown = computed<Drawing[]>(() => film.value.drawings[Math.min(frame.value, film.value.drawings.length - 1)] ?? [])
const single = computed<Drawing | undefined>(() => (film.value.cells.length ? undefined : shown.value[0]))
/* Said in words, one text per problem drawing.ts can name. i18n-keys: visual:Problem.* */
const problemText = (drawing: Drawing | undefined) =>
  drawing && 'problem' in drawing && !waiting.value ? t(`Problem.${drawing.problem}`) : ''

/* --------------------------------------------------------------- events */

function emit(event: 'click' | 'right_click', params: { name?: string; value?: unknown }, cell?: string) {
  if (!widgetId?.value) return
  const type = `widget:${WIDGET_TYPE}:${event}`
  const period = periods.value[frame.value]
  eventBus.emit(type, {
    type,
    widgetId: widgetId.value,
    payload: {
      widgetId: widgetId.value,
      name: params.name,
      value: params.value,
      // Where it was clicked, for a board that acts on the member of a cell or on the period on screen.
      ...(cell ? { cell } : {}),
      ...(period !== undefined ? { period } : {}),
      timestamp: Date.now(),
    },
  })
}

class VisualWidgetApi extends VisualWidgetInterface {
  setKind(kind: string): void {
    if (config.value) config.value.kind = kindOf(kind).toUpperCase() as VisualSettings['kind']
  }
  refresh(): void {
    update(datasourceId.value, datasourceId.value)
  }
}
const api = new VisualWidgetApi()
defineExpose<VisualWidgetInterface>(api)

let sizing: ResizeObserver | undefined

onMounted(() => {
  if (widgetId?.value) actionsRegistry.registerInstance(widgetId.value, api, WIDGET_TYPE, pageId)
  if (!config.value) {
    const fresh = props.compare ? new VisualCompareSettingsImpl() : new VisualSettingsImpl()
    if (props.startKind !== undefined) fresh.kind = props.startKind
    config.value = fresh
  }
  readTextColor()
  readShape()
  if (host.value) {
    sizing = new ResizeObserver(() => {
      readTextColor()
      readShape()
    })
    sizing.observe(host.value)
  }
})

onBeforeUnmount(() => {
  if (widgetId?.value) actionsRegistry.unregisterInstance(widgetId.value)
  sizing?.disconnect()
})

const spatial = computed(() => SPATIAL.has(base.value.kind))
const columns = computed(() => `repeat(${grid.value.columns}, minmax(0, 1fr))`)
</script>

<template>
  <div ref="host" class="visual" :data-kind="look.kind">
    <VisualCompare
      v-if="compare"
      :table="table"
      :base="base"
      :settings="comparing"
      :width="width"
      :height="height"
      :waiting="waiting"
      @pick="pick"
      @layout="arrange"
      @click="(params, side) => emit('click', params, side)"
      @right-click="(params, side) => emit('right_click', params, side)"
    />
    <div v-else class="visual__body">
      <VisualChart
        v-if="single"
        :drawing="single"
        :look="look"
        :problem-text="problemText(single)"
        @click="(params) => emit('click', params)"
        @right-click="(params) => emit('right_click', params)"
      />
      <template v-else>
        <p v-if="look.title" class="visual__heading">{{ look.title }}</p>
        <div class="visual__cells" :style="{ gridTemplateColumns: columns }">
          <div v-for="(cell, index) in film.cells" :key="cell" class="visual__cell">
            <VisualChart
              :drawing="shown[index]"
              :look="{ ...look, title: cell }"
              :problem-text="problemText(shown[index])"
              @click="(params) => emit('click', params, cell)"
              @right-click="(params) => emit('right_click', params, cell)"
            />
          </div>
        </div>
        <p v-if="film.hidden" class="visual__more">{{ t('Repeat.more', { count: film.hidden }) }}</p>
      </template>
    </div>
    <DTimeline
      v-if="!compare && periods.length > 1"
      v-model="frame"
      v-model:playing="playing"
      class="visual__timeline"
      :labels="periods"
      :interval="look.frameDuration"
      :compact="!!width && width < SMALL.width"
    />
    <p v-if="!compare && spatial && single && !('problem' in single)" class="visual__hint" :class="{ 'visual__hint--raised': periods.length > 1 }">{{ t('Hint.turn') }}</p>
  </div>
</template>

<style scoped>
.visual {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 120px;
  overflow: hidden;
}

.visual__body {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}

.visual__heading {
  flex: none;
  margin: 0;
  padding: 2px 8px 0;
  height: 22px;
  text-align: center;
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.visual__cells {
  display: grid;
  flex: 1;
  min-height: 0;
  grid-auto-rows: minmax(0, 1fr);
}

.visual__cell {
  position: relative;
  min-width: 0;
  min-height: 0;
}

/* Between cells a hairline, so that the charts read as several rather than one with gaps. */
.visual__cell + .visual__cell {
  box-shadow: inset 1px 0 0 color-mix(in srgb, currentColor 10%, transparent);
}

.visual__more {
  position: absolute;
  right: 8px;
  bottom: 2px;
  margin: 0;
  font-size: 0.6875rem;
  opacity: 0.6;
}

.visual__timeline {
  flex: none;
}

.visual__hint {
  position: absolute;
  left: 8px;
  bottom: 6px;
  margin: 0;
  font-size: 0.6875rem;
  opacity: 0.45;
  pointer-events: none;
}

/* Above the timeline, when there is one: it would otherwise lie across the buttons. */
.visual__hint--raised {
  bottom: 38px;
}
</style>
