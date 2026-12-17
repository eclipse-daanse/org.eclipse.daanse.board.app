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
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref, shallowRef, toRef } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { DATASOURCE_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.datasource'
import { WIDGET_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.widget'
import { useDatasourceRepository } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import { activate as activateChartComposer } from 'org.eclipse.daanse.board.app.lib.composer.chart'
import { getSlice, parseCellset, type Cellset, type CellsetPosition, type SliceMatrix } from 'org.eclipse.daanse.board.app.lib.datasource.xmla'
import sales from '../../../../lib/datasource/xmla/src/utils/__fixtures__/sales-4-axes.json'
import workbenchEnglish from '../i18n/en.json'
import { registerAnswerSource } from '../state/answer'
import { WORKBENCH } from '../state/workbench'
import ChartView from './ChartView.vue'
import { ChartSettingsImpl, ChartsettingsPackage, chartSettingsFormXmi, seriesSettingsFormXmi } from 'org.eclipse.daanse.board.app.ui.vue.widget.chart'

const i18n = {
  language: 'en',
  t(key: string) {
    const path = key.includes(':') ? key.split(':', 2)[1] : key
    const text = path.split('.').reduce<any>((node, part) => node?.[part], workbenchEnglish)
    return typeof text === 'string' ? text : key
  },
}

/* The registry and the datasource repository, as far as the chart view and the composer use them. */
function board() {
  const services = new Map<string, any>()
  const registry = {
    register: (id: string, service: unknown) => services.set(id, service),
    unregister: (id: string) => services.delete(id),
    getRequired: (id: string) => services.get(id),
  }
  const types: Record<string, any> = {}
  const live = new Map<string, any>()
  const datasources = {
    registerDatasourceType: (name: string, identifiers: any) => (types[name] = identifiers),
    unregisterDatasourceType: (name: string) => delete types[name],
    getDataSourceTypes: () => Object.keys(types),
    registerDatasource(id: string, type: string, config: any) {
      live.set(id, services.get(types[type].Store.description)(config))
    },
    getDatasource(id: string) {
      if (!live.has(id)) throw new Error(`Store with id ${id} not found`)
      return live.get(id)
    },
    removeDatasource(id: string) {
      live.get(id)?.destroy()
      live.delete(id)
    },
  }
  services.set(DATASOURCE_REPOSITORY, datasources)
  // What lib.composer.chart and ui.vue.composer.chart register in a board.
  activateChartComposer({ services: registry } as any)
  datasources.registerDatasourceType('chart', { Store: Symbol.for('ChartComposer') })
  // A source that runs the statement again - the chart view must not need one.
  const executes = vi.fn(() => ({ getData: async () => ({ headers: [], rows: [], items: [] }), subscribe: () => () => {}, destroy() {} }))
  services.set('XmlaStore', executes)
  datasources.registerDatasourceType('xmla', { Store: Symbol.for('XmlaStore') })
  registerAnswerSource(registry, datasources as any)
  return { datasources, executes }
}

/* The widget as far as this test cares: what it is fed, through the composable every widget uses. */
const ChartWidgetStub = defineComponent({
  name: 'ChartWidgetStub',
  props: { datasourceId: { type: String, required: true }, configv: { type: Object, required: false } },
  setup(props) {
    const data = ref<any>(null)
    useDatasourceRepository(toRef(props, 'datasourceId'), 'ChartData', data)
    return () => h('pre', { class: 'fed' }, data.value ? JSON.stringify({ labels: data.value.labels, series: data.value.datasets.map((d: any) => d.label) }) : '')
  },
})

/* The visual widget as far as this test cares: the table it is fed, straight from the answer. */
const VisualWidgetStub = defineComponent({
  name: 'VisualWidgetStub',
  props: { datasourceId: { type: String, required: true }, configv: { type: Object, required: false } },
  setup(props) {
    const data = ref<any>(null)
    useDatasourceRepository(toRef(props, 'datasourceId'), 'DataTable', data)
    return () => h('pre', { class: 'table' }, data.value ? JSON.stringify(data.value) : '')
  },
})

/* The workbench as far as the chart view uses it: where its settings are kept, and the cube's levels. */
function workbench(metadata: { levels: unknown[]; dimensions: unknown[] } = { levels: [], dimensions: [] }) {
  return {
    chartSettings: shallowRef<any>(null),
    visualSettings: shallowRef<any>(null),
    compareSettings: shallowRef<any>(null),
    chartWidget: ref<'ChartWidget' | 'VisualWidget' | 'VisualCompareWidget'>('ChartWidget'),
    metadata: shallowRef(metadata),
  }
}

const settingsForm = { xmi: '<form/>', uri: '/chart.ui.xmi', ePackage: () => ({}), create: () => ({ chartType: { value: 'bar' } }), entryForms: [], ecore: '' }
const visualForm = { ...settingsForm, uri: '/visual.ui.xmi', create: () => ({ kind: 'TREEMAP' }) }
/* A board with the chart widget only, or with the visual widget beside it. */
const onlyChart = { getWidget: (type: string) => (type === 'ChartWidget' ? { component: ChartWidgetStub, settingsForm } : null) }
const both = {
  getWidget: (type: string) =>
    type === 'ChartWidget' ? { component: ChartWidgetStub, settingsForm } : type === 'VisualWidget' ? { component: VisualWidgetStub, settingsForm: visualForm } : null,
}
const compareForm = { ...visualForm, create: () => ({ kind: 'TREEMAP', layout: 'SIDE_BY_SIDE_DIFF' }) }
const all = {
  getWidget: (type: string) => (type === 'VisualCompareWidget' ? { component: VisualWidgetStub, settingsForm: compareForm } : both.getWidget(type)),
}

function mountChart(wb = workbench(), { datasources, executes } = board(), widgets: { getWidget(type: string): unknown } = onlyChart, given?: SliceMatrix) {
  const matrix = given ?? getSlice(parseCellset(sales) as Cellset, { axis2: 0, axis3: 0 })
  const view = mount(ChartView, {
    props: { matrix },
    global: {
      provide: { i18n, [WORKBENCH as symbol]: wb, [Symbol.for(DATASOURCE_REPOSITORY)]: datasources, [Symbol.for(WIDGET_REPOSITORY)]: widgets },
      stubs: { SettingsForm: true },
    },
  })
  return { view, executes, matrix, settingsForm, wb, datasources }
}

describe('the chart view', () => {
  it('draws the answer it was given, through the chart composer, without running it again', async () => {
    const { view, executes, matrix } = mountChart()
    await flushPromises()
    const fed = JSON.parse(view.find('.fed').text())
    expect(fed.labels).toEqual(matrix.rows.map(r => r.label))
    expect(fed.series).toEqual(matrix.columns.map(c => c.label))
    expect(executes).not.toHaveBeenCalled()
    expect(view.text()).toContain('one series per column of the answer, its rows along the axis')
  })

  it('follows a turned axis without asking anything', async () => {
    const { view, executes, matrix } = mountChart()
    await flushPromises()
    await view.setProps({ matrix: { columns: matrix.rows, rows: matrix.columns, cells: matrix.columns.map((_, c) => matrix.rows.map((__, r) => matrix.cells[r][c])) } })
    await flushPromises()
    const fed = JSON.parse(view.find('.fed').text())
    expect(fed.labels).toEqual(matrix.columns.map(c => c.label))
    expect(executes).not.toHaveBeenCalled()
  })

  it('opens the chart widget’s own settings form, on the object the chart draws with', async () => {
    const { view, settingsForm } = mountChart()
    await flushPromises()
    await view.find('button').trigger('click')
    const form = view.findComponent({ name: 'SettingsForm' })
    expect(form.exists()).toBe(true)
    expect(form.props('uiModelXmi')).toBe(settingsForm.xmi)
    const widget = view.findComponent(ChartWidgetStub)
    expect(form.props('modelValue')).toBe(widget.props('configv'))
    // The form may hand back a new instance; the chart then draws with that one.
    const next = { chartType: { value: 'line' } }
    form.vm.$emit('update:modelValue', next)
    await flushPromises()
    expect(view.findComponent(ChartWidgetStub).props('configv')).toBe(next)
  })

  it('offers the visual widget beside the chart, and draws with the one chosen, from the table itself', async () => {
    const wb = workbench()
    const { view } = mountChart(wb, board(), both)
    await flushPromises()
    const kinds = view.findAll('[role="radio"]')
    expect(kinds.map(each => each.text())).toEqual(['Chart', 'Visual'])
    await kinds[1].trigger('click')
    await flushPromises()
    expect(wb.chartWidget.value).toBe('VisualWidget')
    const table = JSON.parse(view.find('.table').text())
    expect(table.headers.length).toBeGreaterThan(1)
    // Each kept its own settings.
    expect(wb.visualSettings.value).toEqual({ kind: 'TREEMAP' })
    expect(wb.chartSettings.value).toEqual({ chartType: { value: 'bar' } })
  })

  it('offers the comparison beside them, which keeps settings of its own and reads the table itself', async () => {
    const wb = workbench()
    const { view } = mountChart(wb, board(), all)
    await flushPromises()
    const kinds = view.findAll('[role="radio"]')
    expect(kinds.map(each => each.text())).toEqual(['Chart', 'Visual', 'Compare'])
    await kinds[2].trigger('click')
    await flushPromises()
    expect(wb.chartWidget.value).toBe('VisualCompareWidget')
    expect(JSON.parse(view.find('.table').text()).headers.length).toBeGreaterThan(1)
    expect(wb.compareSettings.value).toEqual({ kind: 'TREEMAP', layout: 'SIDE_BY_SIDE_DIFF' })
    expect(wb.visualSettings.value).toBeNull()
  })

  it('hands the members and the levels of time on, so that a chart can play the quarters', async () => {
    const member = (caption: string, hierarchy: string, level: string) => ({
      uniqueName: `${hierarchy}.[${caption}]`,
      caption,
      hierarchy,
      levelName: level,
      levelNumber: 1,
      parentUniqueName: null,
    })
    const position = (index: number, members: ReturnType<typeof member>[]): CellsetPosition =>
      ({ index, members, key: members.map(m => m.uniqueName).join(), label: members.map(m => m.caption).join(' - ') }) as CellsetPosition
    const matrix: SliceMatrix = {
      columns: [position(0, [member('Unit Sales', '[Measures]', '[Measures].[MeasuresLevel]')])],
      rows: [
        position(0, [member('Drink', '[Product]', '[Product].[Family]'), member('Q1', '[Time]', '[Time].[Quarter]')]),
        position(1, [member('Drink', '[Product]', '[Product].[Family]'), member('Q2', '[Time]', '[Time].[Quarter]')]),
      ],
      cells: [[{ value: 1 } as any], [{ value: 2 } as any]],
    }
    const wb = workbench({ levels: [{ LEVEL_UNIQUE_NAME: '[Time].[Quarter]', LEVEL_TYPE: 0x0044 }], dimensions: [] })
    wb.chartWidget.value = 'VisualWidget'
    const { view } = mountChart(wb, board(), both, matrix)
    await flushPromises()
    const table = JSON.parse(view.find('.table').text())
    expect(table.timeLevels).toEqual(['[Time].[Quarter]'])
    expect(table.rowProperties['Drink - Q2'].map((m: { LName: string }) => m.LName)).toEqual(['[Product].[Family]', '[Time].[Quarter]'])
  })

  it('keeps what was set on the chart when the view comes back', async () => {
    const first = mountChart()
    await flushPromises()
    await first.view.find('button').trigger('click')
    const next = { chartType: { value: 'line' }, colors: ['#123456'] }
    first.view.findComponent({ name: 'SettingsForm' }).vm.$emit('update:modelValue', next)
    await flushPromises()
    // The bottom pane shows the requests, then the result again: the view is built anew.
    first.view.unmount()
    const again = mountChart(first.wb)
    await flushPromises()
    expect(again.view.findComponent(ChartWidgetStub).props('configv')).toBe(next)
    expect(first.wb.chartSettings.value).toBe(next)
  })
})

/*
 * With the chart model's real form, not a stub: what it offers, and that a
 * setting changed in it reaches the chart while both are on screen.
 */
describe('the chart settings beside the chart', () => {
  const ChartStub = defineComponent({
    name: 'ChartStub',
    props: { datasourceId: { type: String, required: true }, configv: { type: Object, default: null } },
    // Draws the chart type it is given, read as the chart widget reads it.
    setup: props => () => h('canvas', { 'data-type': (props.configv as any)?.chartType?.value ?? 'bar' }),
  })
  const chartWidget = {
    component: ChartStub,
    settingsComponent: defineComponent({ name: 'ReferenceLines', render: () => h('p', { class: 'reference-lines' }, 'reference lines') }),
    settingsForm: {
      xmi: chartSettingsFormXmi,
      uri: '/chart-settings.ui.xmi',
      ePackage: () => ChartsettingsPackage.eINSTANCE,
      create: () => new ChartSettingsImpl(),
      entryForms: [{ xmi: seriesSettingsFormXmi, uri: '/chart-series.ui.xmi' }],
      ecore: '',
    },
  }

  async function openSettings() {
    const { datasources } = board()
    const view = mount(ChartView, {
      props: { matrix: getSlice(parseCellset(sales) as Cellset, { axis2: 0, axis3: 0 }) },
      global: {
        provide: { i18n, [WORKBENCH as symbol]: workbench(), [Symbol.for(DATASOURCE_REPOSITORY)]: datasources, [Symbol.for(WIDGET_REPOSITORY)]: { getWidget: (type: string) => (type === 'ChartWidget' ? chartWidget : null) } },
      },
    })
    await flushPromises()
    await view.find('button').trigger('click')
    await flushPromises()
    return view
  }

  it('offers the palette and the series colours the chart model describes, beside the reference lines', async () => {
    const view = await openSettings()

    const settings = view.find('.chart-view__settings')
    expect(settings.text()).toContain('controls:Palette.tableau10')
    expect(settings.text()).toContain('controls:Color.own')
    expect(settings.text()).toContain('backgroundColor')
    expect(settings.find('.reference-lines').exists()).toBe(true)
  })

  it('redraws the chart as a setting changes in the form', async () => {
    const view = await openSettings()
    expect(view.find('canvas').attributes('data-type')).toBe('bar')

    const type = view.find('.chart-view__settings select')
    const line = [...(type.element as HTMLSelectElement).options].find(o => o.text === 'line')!
    await type.setValue(line.value)
    await flushPromises()

    expect(view.find('canvas').attributes('data-type')).toBe('line')
  })
})
