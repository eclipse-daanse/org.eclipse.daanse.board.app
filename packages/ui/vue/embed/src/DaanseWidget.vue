<!--
/*********************************************************************
 * Copyright (c) 2026 Contributors to the Eclipse Foundation.
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 *
 * Contributors:
 *   Smart City Jena
 **********************************************************************/
-->
<!--
  One of the board's widgets on a page of its own, given its data and its
  settings as plain values:

    <DaanseWidget kind="pivot" :data="pivotTable" :settings="{ ... }" locale="de" />

  Everything the board provides a widget is provided here, for this widget
  alone: a data source holding `data`, an empty variable repository, an
  event bus and the texts. Two widgets on a page share none of it.

  The widget runs nothing. What needs a new answer - a member expanded, a
  drilldown - is emitted, and the page answers it by setting new data.
-->
<script setup lang="ts">
import { computed, onBeforeUnmount, provide, ref, shallowRef, watch } from 'vue'
import { routeLocationKey } from 'vue-router'
import { TinyEmitter } from 'tiny-emitter'
import { identifiers, type QueryDetails } from 'org.eclipse.daanse.board.app.lib.core'
import { identifier as DATASOURCE_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.datasource'
import { identifier as VARIABLE_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.variable'
import { identifier as PAGE_CONTEXT_SERVICE } from 'org.eclipse.daanse.board.app.lib.api.pagecontext'
import { EVENT_ACTIONS_REGISTRY } from 'org.eclipse.daanse.board.app.lib.api.events'
import { DQueryDetails, provideTeleportTarget } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { useEObject } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import { loadKind, SHAPES, type LoadedKind, type WidgetKind } from './kinds'
import { StaticSource, type RequestEvent } from './source'
import { createTranslator, FALLBACK_LANGUAGE } from './translations'
import { plainFrom, type PlainSettings } from './settings'

const props = withDefaults(
  defineProps<{
    kind: WidgetKind
    /** What the widget draws, in the shape it reads: ChartData, DataTable or PivotTable. */
    data?: unknown
    /** Plain settings: the fields of the widget's settings class, without wrappers. */
    settings?: PlainSettings
    locale?: string
    /** The cube the data is from: what a pivot table writes back to (UPDATE CUBE). */
    cube?: string
    /**
     * Where the data came from: the statement the page ran, its server, and
     * what the server filled in - xmlaQueryDetails of lib.xmla.answer makes
     * them from the answer. Shown under the widget when showQueryDetails is set.
     */
    query?: QueryDetails | QueryDetails[]
    /** Whether the details of the query are shown under the widget, folded at first. */
    showQueryDetails?: boolean
  }>(),
  { data: undefined, settings: () => ({}), locale: FALLBACK_LANGUAGE, cube: '', query: undefined, showQueryDetails: false },
)

const queryDetails = computed<QueryDetails[]>(() =>
  !props.showQueryDetails || !props.query ? [] : Array.isArray(props.query) ? props.query : [props.query],
)
const queryDetailsOpen = ref(false)

const emit = defineEmits<{
  /** A request that needs a new answer, with what the widget said about it. */
  (e: 'expand' | 'collapse' | 'drilldown' | 'drillup', params: unknown): void
  /** Any other request a widget makes of its source. */
  (e: 'request', event: RequestEvent): void
  /** What the widget announces on its event bus - a cell clicked, a row expanded. */
  (e: 'event', name: string, payload: unknown): void
  /** The widget could not be loaded. */
  (e: 'error', error: unknown): void
  /**
   * The widget changed its own settings - a pivot's mode chosen in its
   * header - given back plain, in the shape the page passes. With
   * v-model:settings the page keeps them; without, the next settings the
   * page passes are what the widget shows.
   */
  (e: 'update:settings', settings: PlainSettings): void
}>()

const SOURCE = 'embedded'
const id = `daanse-embed-${Math.random().toString(36).slice(2, 10)}`

const KNOWN = new Set(['expand', 'collapse', 'drilldown', 'drillup'])
const source = new StaticSource(SHAPES[props.kind], props.data, event => {
  if (KNOWN.has(event.request)) emit(event.request as 'expand', event.params)
  else emit('request', event)
})

/* The bus the widget announces on; every announcement also leaves as an event. */
class ForwardingEmitter extends TinyEmitter {
  emit(name: string, ...args: unknown[]): this {
    super.emit(name, ...args)
    emit('event', name, args[0])
    return this
  }
}

source.cube = props.cube
watch(
  () => props.cube,
  cube => (source.cube = cube),
)

const loaded = shallowRef<LoadedKind | null>(null)
const config = shallowRef<unknown>(null)
const root = ref<HTMLElement | null>(null)
const translator = shallowRef(createTranslator([], props.locale))

provide(DATASOURCE_REPOSITORY, {
  getDatasource: (name: string) => (name === SOURCE ? source : undefined),
})
provide(VARIABLE_REPOSITORY, { getVariable: () => null, getVariables: () => [] })
provide(PAGE_CONTEXT_SERVICE, null)
provide(identifiers.TINY_EMITTER as unknown as symbol, new ForwardingEmitter())
provide(EVENT_ACTIONS_REGISTRY, { registerInstance() {}, unregisterInstance() {} })
/* A page has no board route; the widgets read a page id from it and find none. */
provide(routeLocationKey, { params: {}, query: {}, path: '', name: undefined } as never)
/* Menus and popovers open inside the widget, where the page's tokens reach them. */
provideTeleportTarget(root)
/*
 * The texts: an object that stays the same, its translator swapped inside
 * once the kind's language packs are there.
 */
const texts = {
  t: (key: string, options?: Record<string, unknown>) => translator.value.t(key, options as never) as unknown as string,
  get language() {
    return translator.value.language
  },
  on: (event: string, handler: () => void) => translator.value.on(event as never, handler),
  off: (event: string, handler: () => void) => translator.value.off(event as never, handler),
  get store() {
    return translator.value.store
  },
}
provide('i18n', texts)
provide('I18next', texts)

/*
 * The settings last exchanged with the page, as text: what the page passed
 * and what the widget gave back. A page that keeps them with
 * v-model:settings hands back what it was given, and that is no change -
 * building the model anew would throw away the widget's state for nothing.
 */
let exchanged = ''
const keyOf = (plain: unknown) => JSON.stringify(plain ?? {})

function model(plain: PlainSettings | undefined) {
  if (!loaded.value) return
  config.value = loaded.value.settings(plain)
  exchanged = keyOf(plainFrom(config.value))
}

watch(
  () => props.kind,
  async kind => {
    try {
      const next = await loadKind(kind)
      source.shape = SHAPES[kind]
      translator.value = createTranslator(next.languages, props.locale)
      loaded.value = next
      model(props.settings)
    } catch (error) {
      emit('error', error)
    }
  },
  { immediate: true },
)

/* What the widget writes into its settings, through EMF, back to the page. */
const watched = useEObject(() => (config.value ?? undefined) as never)
watch(watched, current => {
  const plain = plainFrom(current)
  const key = keyOf(plain)
  if (key === exchanged) return
  exchanged = key
  emit('update:settings', plain)
})

/* New data or settings: the same widget reads them again, nothing is mounted anew. */
watch(
  () => props.data,
  data => source.set(data),
)
watch(
  () => props.settings,
  plain => {
    if (keyOf(plainFrom(loaded.value?.settings(plain))) === exchanged) return
    model(plain)
  },
  { deep: true },
)
watch(
  () => props.locale,
  locale => void translator.value.changeLanguage(locale),
)

onBeforeUnmount(() => source.destroy())
</script>

<template>
  <div ref="root" class="daanse-widget daanse-embed">
    <div class="daanse-embed__widget">
      <component
        :is="loaded.component"
        v-if="loaded && config"
        :id="id"
        :datasource-id="SOURCE"
        :configv="config"
        @update:configv="(next: unknown) => (config = next)"
      />
    </div>
    <DQueryDetails
      v-if="queryDetails.length"
      v-model:open="queryDetailsOpen"
      class="daanse-embed__query"
      :details="queryDetails"
    />
  </div>
</template>

<style scoped>
.daanse-embed {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
}

.daanse-embed__widget {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
}

.daanse-embed__query {
  flex: 0 0 auto;
  padding-top: 6px;
}
</style>
