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
  The result as a chart - drawn by the board's Chart.js chart behind its
  chart composer, or by the visual widget with its kinds (candlesticks,
  flows, treemaps ...), whichever the bar above it says. Both play an
  answer with time in its rows through a timeline, and the visual widget
  repeats a chart per member of the rows when its settings ask.

  Fed the slice on screen: one series per column, the rows
  along the axis. The composer reads the answer the workbench already holds
  (state/answer.ts), so opening the view or turning an axis asks the server
  nothing. The widget's own settings form - type, colours, series - sits
  beside it, rendered from its model as on a dashboard. The settings object
  is the workbench's (state/workbench.ts), not this view's: the view is
  unmounted whenever another output tab is up, and a chart that came back
  as bars in default colours had lost what was set on it.
-->
<script setup lang="ts">
import { computed, inject, nextTick, onUnmounted, ref, watch } from 'vue'
import { DButton } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { useEObject, useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import { SettingsForm } from 'org.eclipse.daanse.board.app.ui.vue.uimodel'
import { DATASOURCE_REPOSITORY, type DatasourceRepository } from 'org.eclipse.daanse.board.app.lib.api.datasource'
import { WIDGET_REPOSITORY, type WidgetRepository } from 'org.eclipse.daanse.board.app.lib.api.widget'
import { timeLevels, type SliceMatrix } from 'org.eclipse.daanse.board.app.lib.datasource.xmla'
import { ANSWER_TYPE, LABEL_COLUMN, answerTable } from '../state/answer'
import { WORKBENCH, type ChartWidgetKind } from '../state/workbench'

const props = defineProps<{ matrix: SliceMatrix }>()

const datasources = inject<DatasourceRepository>(Symbol.for(DATASOURCE_REPOSITORY))!
const widgets = inject<WidgetRepository | undefined>(Symbol.for(WIDGET_REPOSITORY), undefined)
const wb = inject(WORKBENCH)!
const { t } = useTranslation('workbench')

const SOURCE = 'workbench.chart.source'
const COMPOSER = 'workbench.chart'
const COMPOSER_TYPE = 'chart'

/* The widgets the view can draw with, in the order they are offered; those the board lacks are left out. i18n-keys: workbench:Chart.widget.* */
const KINDS: ChartWidgetKind[] = ['ChartWidget', 'VisualWidget', 'VisualCompareWidget']
const widgetOf = (kind: ChartWidgetKind) => {
  try {
    return widgets?.getWidget(kind) ?? null
  } catch {
    return null
  }
}
const offered = computed(() => KINDS.filter((kind) => widgetOf(kind)))
const kind = computed<ChartWidgetKind>(() => (offered.value.includes(wb.chartWidget.value) ? wb.chartWidget.value : offered.value[0] ?? 'ChartWidget'))
const chart = computed(() => widgetOf(kind.value))
const form = computed(() => chart.value?.settingsForm ?? null)
const held = { ChartWidget: wb.chartSettings, VisualWidget: wb.visualSettings, VisualCompareWidget: wb.compareSettings }
/* Each widget keeps its own settings: switching to the other and back finds a chart as it was set up. */
const settings = computed({
  get: () => held[kind.value].value,
  set: (next: any) => {
    held[kind.value].value = next
  },
})
/*
 * Read through a watched object, as the board's widget wrapper does: the
 * form may hand back a new instance, and a changed feature keeps the old
 * one, which a plain prop would not pass on.
 */
const watched = useEObject(() => settings.value ?? undefined)
const config = computed({
  get: () => watched.value,
  set: (next: any) => (settings.value = next),
})
const ready = ref(0)
const failed = ref<string | null>(null)
const showSettings = ref(false)
/* The mounted chart widget: it draws itself as PNG (ChartWidgetInterface.exportAsImage). */
const drawn = ref<{ exportAsImage?: (type?: string) => void } | null>(null)
const savePng = () => drawn.value?.exportAsImage?.('image/png')

/* The levels of the cube that are time, so that a chart can play them as periods. */
const time = computed(() => timeLevels({ levels: wb.metadata.value.levels, dimensions: wb.metadata.value.dimensions }))

function forget(id: string) {
  try {
    datasources.removeDatasource(id)
  } catch {
    // Not there.
  }
}

let builds = 0
/*
 * The Chart.js chart reads series through the board's chart composer; the
 * visual widget reads the table itself, as it does from any source.
 */
async function build() {
  failed.value = null
  if (!chart.value) return
  // The widget goes first: one still mounted would ask for the source removed below.
  ready.value = 0
  await nextTick()
  forget(COMPOSER)
  forget(SOURCE)
  const types = datasources.getDataSourceTypes()
  const composed = kind.value === 'ChartWidget'
  if (!types.includes(ANSWER_TYPE) || (composed && !types.includes(COMPOSER_TYPE))) {
    failed.value = t('Chart.noComposer')
    return
  }
  try {
    const table = answerTable(props.matrix, t('Chart.value'), time.value)
    datasources.registerDatasource(SOURCE, ANSWER_TYPE, { table })
    if (composed) {
      datasources.registerDatasource(COMPOSER, COMPOSER_TYPE, {
        uid: COMPOSER,
        name: COMPOSER,
        type: COMPOSER_TYPE,
        connectedDatasources: [SOURCE],
        composeBy: LABEL_COLUMN,
        labelColumn: LABEL_COLUMN,
        usedSets: table.headers.slice(1),
      })
    }
    if (!settings.value) settings.value = form.value?.create() ?? {}
    ready.value = ++builds
  } catch (error) {
    failed.value = error instanceof Error ? error.message : String(error)
  }
}

const source = computed(() => (kind.value === 'ChartWidget' ? COMPOSER : SOURCE))

watch([() => props.matrix, kind, time], build, { immediate: true })
// After the widget has unmounted, so it unsubscribes from a source that is still there.
onUnmounted(() => {
  forget(COMPOSER)
  forget(SOURCE)
})
</script>

<template>
  <div class="chart-view">
    <p v-if="!chart" class="chart-view__note">{{ t('Chart.noWidget') }}</p>
    <p v-else-if="failed" class="chart-view__note chart-view__note--error">{{ t('Chart.failed', { error: failed }) }}</p>
    <template v-else-if="ready && config">
      <div class="chart-view__bar">
        <span class="chart-view__hint">{{ t('Chart.hint') }}</span>
        <div v-if="offered.length > 1" class="chart-view__kinds" role="radiogroup" :aria-label="t('Chart.drawnWith')">
          <button
            v-for="each in offered"
            :key="each"
            type="button"
            role="radio"
            class="chart-view__kind"
            :class="{ 'chart-view__kind--on': each === kind }"
            :aria-checked="each === kind"
            @click="wb.chartWidget.value = each"
          >
            {{ t(`Chart.widget.${each}`) }}
          </button>
        </div>
        <DButton v-if="form || chart.settingsComponent" size="sm" intent="quiet" @click="showSettings = !showSettings">{{ showSettings ? t('Chart.hideSettings') : t('Chart.settings') }}</DButton>
        <DButton size="sm" intent="quiet" :title="t('Chart.pngHint')" @click="savePng">PNG</DButton>
      </div>
      <div class="chart-view__main">
        <div class="chart-view__chart">
          <component :is="chart.component" ref="drawn" :key="ready" :datasource-id="source" id="workbench-chart" v-model:configv="config" />
        </div>
        <!--
          As on a board: the form the model describes - type, palette, series
          colours, axes - and below it the hand-written part for what the
          Ecore does not type, the reference lines.
        -->
        <aside v-if="showSettings && (form || chart.settingsComponent)" class="chart-view__settings">
          <SettingsForm
            v-if="form"
            v-model="settings"
            :create="form.create"
            :ui-model-xmi="form.xmi"
            :domain-package="form.ePackage()"
            :ui-model-uri="form.uri"
            :entry-forms="form.entryForms"
            :ecore="form.ecore"
          />
          <component :is="chart.settingsComponent" v-if="chart.settingsComponent" v-model="settings" />
        </aside>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* A chart squeezed into a short output pane draws nothing readable; below this the pane scrolls. */
.chart-view {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 360px;
}

.chart-view__note {
  margin: 12px;
  color: var(--color-dim);
}

.chart-view__note--error {
  color: var(--color-err);
}

.chart-view__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 2px 8px;
  border-bottom: 1px solid var(--color-divider);
}

.chart-view__kinds {
  display: flex;
  gap: 2px;
  margin-left: auto;
  margin-right: 8px;
}

.chart-view__kind {
  padding: 2px 8px;
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-xs, 4px);
  background: transparent;
  color: var(--color-dim);
  font-size: var(--text-xs);
  cursor: pointer;
}

.chart-view__kind--on {
  border-color: var(--color-accent);
  color: var(--color-fg);
}

.chart-view__hint {
  color: var(--color-dim);
  font-size: var(--text-xs);
}

.chart-view__main {
  display: flex;
  flex: 1;
  min-height: 0;
}

.chart-view__chart {
  position: relative;
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  padding: 8px;
}

/* The widget fills the pane rather than growing with its width. */
.chart-view__chart > :deep(*) {
  width: 100%;
  height: 100%;
}

.chart-view__settings {
  width: 320px;
  flex: none;
  overflow: auto;
  border-left: 1px solid var(--color-divider);
  padding: 8px;
}
</style>
