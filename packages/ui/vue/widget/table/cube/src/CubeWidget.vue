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
  The cube on a board: the answer of an XMLA datasource, whatever its axes,
  drawn by the same view the workbench shows it in.

  How the viewer leaves the cube - the edges, the measures hidden - goes
  into the widget's settings, so the board opens as it was left.
-->
<script lang="ts" setup>
import { computed, inject, shallowRef, toRefs, watch } from 'vue'
import type { TinyEmitter } from 'tiny-emitter'
import { identifiers } from 'org.eclipse.daanse.board.app.lib.core'
import type { Cellset } from 'org.eclipse.daanse.board.app.lib.datasource.xmla'
import { CubeView, type CubeCellEvent, type CubeColors, type CubeLayout } from 'org.eclipse.daanse.board.app.ui.vue.common.xmla'
import { useDatasourceRepository, useEObject, useTranslation, useVariableRepository } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import type { CubeSettings } from './gen/CubeSettings'
// The class to instantiate: in emf mode the plain name is the interface
import { CubeSettingsImpl } from './gen/CubeSettingsImpl'

const props = defineProps<{ datasourceId: string; id?: string }>()
const { datasourceId, id: widgetId } = toRefs(props)
const config = defineModel<CubeSettings>('configv', { required: true })

const { t } = useTranslation('tableCube')
const eventBus = inject<TinyEmitter>(identifiers.TINY_EMITTER)!
const defaults = new CubeSettingsImpl()

/* The settings form sets features on this object; EMF says when. */
const settings = useEObject(() => config.value as any)
const plain = <K extends keyof CubeSettings>(key: K): CubeSettings[K] => {
  const value = (settings.value as any)?.[key]
  return value === undefined || value === null ? defaults[key] : value
}

/* ---- the layout, kept in the settings ----------------------------- */

const layout = computed<Partial<CubeLayout> | null>({
  get() {
    const text = plain('layout')
    if (!text) return null
    try {
      return JSON.parse(text)
    } catch {
      // A layout that does not read is no layout: the cube follows the query.
      return null
    }
  },
  set(value) {
    if (config.value) config.value.layout = value ? JSON.stringify(value) : ''
  },
})

const hiddenMeasures = computed<string[]>({
  get: () => (plain('hiddenMeasures') || '').split(',').filter(Boolean),
  set(value) {
    if (config.value) config.value.hiddenMeasures = value.join(',')
  },
})

const limits = computed(() => ({
  columns: Math.max(1, Number(plain('maxColumns')) || 24),
  rows: Math.max(1, Number(plain('maxRows')) || 40),
  layers: Math.max(1, Number(plain('maxLayers')) || 12),
}))

/* ---- colours and size, which may come from variables -------------- */

const unwrap = (value: unknown) =>
  value !== null && typeof value === 'object' && 'value' in value ? (value as { value: unknown }).value : value
const wrapped = (key: keyof CubeSettings) =>
  computed(() => {
    for (const source of [settings.value as any, defaults as any]) {
      const value = unwrap(source?.[key])
      if (value === undefined || value === null || value === '' || typeof value === 'object') continue
      return value
    }
    return undefined
  })
const { wrapParameters } = useVariableRepository()
const COLOUR_KEYS = ['cellColor', 'lineColor', 'textColor', 'rowColor', 'columnColor', 'layerColor'] as const
const resolved = wrapParameters({
  fontSize: wrapped('fontSize'),
  ...Object.fromEntries(COLOUR_KEYS.map(key => [key, wrapped(key)])),
})
/* Variables resolve as text, so an unset one arrives as "undefined". */
const given = (key: string): string | undefined => {
  const value = resolved[key]?.value
  const text = value === undefined || value === null ? '' : String(value).trim()
  return text === '' || text === 'undefined' || text === 'null' || text === '[object Object]' ? undefined : text
}

const colors = computed<Partial<CubeColors>>(() => {
  const entries: [keyof CubeColors, string | undefined][] = [
    ['cell', given('cellColor')],
    ['line', given('lineColor')],
    ['text', given('textColor')],
    ['row', given('rowColor')],
    ['column', given('columnColor')],
    ['layer', given('layerColor')],
  ]
  return Object.fromEntries(entries.filter(([, value]) => value !== undefined))
})
const fontSize = computed(() => {
  const size = Number(given('fontSize'))
  return Number.isFinite(size) && size > 0 ? size : 12
})

/* ---- the data ----------------------------------------------------- */

// Replaced as a whole on every load: no deep reactivity over every cell.
const data = shallowRef<{ cellset: Cellset | null } | null>(null)
const { update, loading, error } = useDatasourceRepository(datasourceId, 'Cellset', data)
watch(datasourceId, (next, previous) => update(next, previous))
const cellset = computed(() => data.value?.cellset ?? null)

/* ---- what the board hears ----------------------------------------- */

function emitWidgetEvent(name: string, details: Record<string, unknown> = {}) {
  if (!widgetId?.value) return
  const type = `widget:CubeWidget:${name}`
  eventBus.emit(type, { type, widgetId: widgetId.value, payload: { widgetId: widgetId.value, timestamp: Date.now(), ...details } })
}
const onCell = (event: CubeCellEvent) => emitWidgetEvent('cell_clicked', { members: event.members, values: event.values })
</script>

<template>
  <div class="cube-widget" @click="emitWidgetEvent('click')" @contextmenu.prevent="emitWidgetEvent('right_click')">
    <CubeView
      v-if="cellset"
      v-model:layout="layout"
      v-model:hidden-measures="hiddenMeasures"
      :cellset="cellset"
      :toolbar="plain('showToolbar') !== false"
      :limits="limits"
      :colors="colors"
      :font-size="fontSize"
      @cell="onCell"
    />
    <div v-else-if="loading" class="cube-widget__state" role="status">
      <span class="cube-widget__spinner" aria-hidden="true" />
      {{ t('Widget.loading') }}
    </div>
    <p v-else-if="error" class="cube-widget__state cube-widget__state--failed" role="alert">{{ t('Widget.failed', { error }) }}</p>
    <p v-else class="cube-widget__state">{{ t('Widget.empty') }}</p>
  </div>
</template>

<style scoped>
.cube-widget {
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.cube-widget__state {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 100%;
  min-height: 80px;
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-dim);
}

.cube-widget__state--failed {
  color: var(--color-err);
}

.cube-widget__spinner {
  width: 16px;
  height: 16px;
  border: 2px solid var(--color-divider);
  border-top-color: var(--color-accent);
  border-radius: 50%;
  animation: cube-spin 700ms linear infinite;
}

@keyframes cube-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
