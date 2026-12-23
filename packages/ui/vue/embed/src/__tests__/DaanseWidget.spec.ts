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
/*
 * The widgets as a page outside the board uses them: data and plain
 * settings in, requests and announcements out, and nothing provided by the
 * test - what a widget needs, DaanseWidget gives it.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { pivotSlice, slicesOf } from 'org.eclipse.daanse.board.app.lib.datasource.xmla'
import { metadata, salesCellset } from '../../../widget/table/pivot/src/navigation/testing'
import DaanseWidget from '../DaanseWidget.vue'
import { mountWidget } from '../mountWidget'
import { loadKind } from '../kinds'
import { PivotGenerator } from '../../../test/widget/pivot-dockyard/src/generator'
import { scenarios } from '../../../test/widget/pivot-dockyard/src/scenarios'

/* Chart.js draws on a canvas jsdom does not have; the props it is handed are what counts. */
vi.mock('vue-chartjs', () => {
  const drawn = (name: string) =>
    defineComponent({
      name,
      props: { data: { type: Object, default: null }, options: { type: Object, default: null } },
      setup: props => () => h('canvas', { 'data-chart': name, 'data-labels': JSON.stringify(props.data?.labels ?? []) }),
    })
  return { Bar: drawn('Bar'), Line: drawn('Line'), Radar: drawn('Radar'), Pie: drawn('Pie'), Doughnut: drawn('Doughnut'), PolarArea: drawn('PolarArea') }
})

beforeAll(async () => {
  // A kind's package is loaded once per page; here once for the file, not in every test's timing.
  await Promise.all([loadKind('chart'), loadKind('pivot')])
  // jsdom measures nothing; the pivot table asks for sizes as it lays out.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never
})

const cellset = salesCellset()
const params = { rows: [{}], columns: [{}], measures: [], properties: [], showRowsProperties: false, showColumnsProperties: false }
/* A PivotTable as a page hands it over: one slice of an answer, read for the pivot table. */
const pivotData = (slice = slicesOf(cellset)[0]!) => ({ ...pivotSlice(cellset, slice, params), tableState: {} })

const chartData = (labels: string[]) => ({ labels, datasets: [{ label: 'Unit Sales', data: labels.map((_, i) => i + 1) }] })

const fetched = vi.spyOn(globalThis, 'fetch')
afterEach(() => fetched.mockClear())

describe('an embedded pivot table', () => {
  it('draws the data it is given, with nothing provided around it', async () => {
    const data = pivotData()
    const wrapper = mount(DaanseWidget, { props: { kind: 'pivot', data }, attachTo: document.body })
    await flushPromises()
    expect(wrapper.find('.pivotTable_container').exists()).toBe(true)
    // jsdom lays nothing out, so the table draws no cells: what it was handed is the data given.
    const table = wrapper.findComponent({ name: 'PivotTable' })
    expect(JSON.stringify(table.props('modelValue'))).toContain('Unit Sales')
    expect(table.props('modelValue').columns).toEqual(data.columns)
    expect(wrapper.classes()).toContain('daanse-widget')
    wrapper.unmount()
  })

  it('reads new data without being mounted again', async () => {
    const wrapper = mount(DaanseWidget, { props: { kind: 'pivot', data: pivotData() } })
    await flushPromises()
    const table = wrapper.findComponent({ name: 'PivotTableWidget' }).vm.$.uid
    const [, other] = slicesOf(cellset)
    await wrapper.setProps({ data: pivotData(other) })
    await flushPromises()
    expect(wrapper.findComponent({ name: 'PivotTableWidget' }).vm.$.uid).toBe(table)
    expect(fetched).not.toHaveBeenCalled()
  })

  it('asks the page for an expanded member instead of asking a server', async () => {
    const wrapper = mount(DaanseWidget, { props: { kind: 'pivot', data: pivotData() } })
    await flushPromises()
    const member = { area: 'rows', value: { UName: '[Product].[Drink]' } }
    wrapper.findComponent({ name: 'PivotTable' }).vm.$emit('onExpand', member)
    wrapper.findComponent({ name: 'PivotTable' }).vm.$emit('onDrilldown', member)
    await flushPromises()
    expect(wrapper.emitted('expand')?.[0]).toEqual([member])
    expect(wrapper.emitted('drilldown')?.[0]).toEqual([member])
    expect(fetched).not.toHaveBeenCalled()
    // What it announces on its bus reaches the page as well.
    expect(wrapper.emitted('event')?.map(([name]) => name)).toContain('widget:PivotTableWidget:row_expanded')
  })
})

describe('the texts and the cube of an embedded pivot table', () => {
  it('speaks the language it is given, from its own language packs', async () => {
    // Cells that can be written back: the table then offers its edit mode, by name.
    const editable = () => new PivotGenerator(scenarios.edit!.spec).build()
    const english = mount(DaanseWidget, { props: { kind: 'pivot', data: editable() } })
    const german = mount(DaanseWidget, { props: { kind: 'pivot', data: editable(), locale: 'de' } })
    await flushPromises()
    expect(english.find('.edit-mode-btn').text()).toContain('Edit values')
    expect(german.find('.edit-mode-btn').text()).toContain('Werte bearbeiten')
    await english.setProps({ locale: 'de' })
    await flushPromises()
    expect(english.find('.edit-mode-btn').text()).toContain('Werte bearbeiten')
  })

  it('writes back to the cube the page names', async () => {
    const wrapper = mount(DaanseWidget, { props: { kind: 'pivot', data: pivotData(), cube: 'Sales' } })
    await flushPromises()
    expect(wrapper.findComponent({ name: 'PivotTable' }).props('cubeName')).toBe('Sales')
  })
})

/* An answer with pages and chapters, as the XMLA store hands it over: the table offers its modes. */
const navigated = () => ({
  ...pivotSlice(cellset, slicesOf(cellset)[0]!, params),
  cellset,
  sliceParams: params,
  axisMetadata: metadata,
  tableState: { rowsExpandedMembers: [], columnsExpandedMembers: [] },
})

describe('the settings of an embedded pivot table', () => {
  it('follow the page while the table is open', async () => {
    const wrapper = mount(DaanseWidget, { props: { kind: 'pivot', data: navigated(), settings: { mode: 'standard' } } })
    await flushPromises()
    const table = wrapper.findComponent({ name: 'PivotTableWidget' }).vm.$.uid
    expect(wrapper.find('.map__table').exists()).toBe(false)
    await wrapper.setProps({ settings: { mode: 'map' } })
    await flushPromises()
    expect(wrapper.find('.map__table .pivotTable_container').exists()).toBe(true)
    expect(wrapper.findComponent({ name: 'PivotTableWidget' }).vm.$.uid).toBe(table)
  })

  it('go back to the page when the table changes them itself, and coming back change nothing', async () => {
    const wrapper = mount(DaanseWidget, { props: { kind: 'pivot', data: navigated(), settings: { mode: 'standard' } } })
    await flushPromises()
    await wrapper.findAll('.navigator__mode').find(b => b.text() === 'Map')!.trigger('click')
    await flushPromises()
    const sent = wrapper.emitted('update:settings')!.at(-1)![0] as Record<string, unknown>
    expect(sent.mode).toBe('map')
    // v-model:settings: the page hands them back, and the table stays as it is.
    const model = wrapper.findComponent({ name: 'PivotTableWidget' }).props('configv')
    await wrapper.setProps({ settings: sent })
    await flushPromises()
    expect(wrapper.findComponent({ name: 'PivotTableWidget' }).props('configv')).toBe(model)
    expect(wrapper.find('.map__table').exists()).toBe(true)
  })
})

describe('an embedded chart', () => {
  it('draws ChartData with its settings given as plain JSON', async () => {
    const wrapper = mount(DaanseWidget, {
      props: { kind: 'chart', data: chartData(['1997', '1998']), settings: { chartType: 'line', unknownField: 1 } },
    })
    await flushPromises()
    const canvas = wrapper.find('canvas')
    expect(canvas.attributes('data-chart')).toBe('Line')
    expect(JSON.parse(canvas.attributes('data-labels')!)).toEqual(['1997', '1998'])
  })

  it('follows changed settings and data in place', async () => {
    const wrapper = mount(DaanseWidget, { props: { kind: 'chart', data: chartData(['a']), settings: { chartType: 'bar' } } })
    await flushPromises()
    const chart = wrapper.findComponent({ name: 'ChartWidget' }).vm.$.uid
    await wrapper.setProps({ settings: { chartType: 'line' }, data: chartData(['b', 'c']) })
    await flushPromises()
    expect(wrapper.findComponent({ name: 'ChartWidget' }).vm.$.uid).toBe(chart)
    expect(wrapper.find('canvas').attributes('data-chart')).toBe('Line')
    expect(JSON.parse(wrapper.find('canvas').attributes('data-labels')!)).toEqual(['b', 'c'])
  })
})

describe('an embedded Vega chart', () => {
  it('reads a DataTable', async () => {
    await loadKind('vega')
    const table = { headers: ['Year', 'Sales'], rows: [['1997', 10], ['1998', 20]], items: [{ Year: '1997', Sales: 10 }, { Year: '1998', Sales: 20 }] }
    const wrapper = mount(DaanseWidget, { props: { kind: 'vega', data: table } })
    await flushPromises()
    expect(wrapper.emitted('error')).toBeUndefined()
    const vega = wrapper.findComponent({ name: 'VegaWidget' })
    expect(vega.exists()).toBe(true)
    expect(vega.props('datasourceId')).toBeTruthy()
  })
})

describe('two widgets on a page', () => {
  it('each keep their own data', async () => {
    const page = mount(
      defineComponent({
        setup: () => () => [
          h(DaanseWidget, { kind: 'chart', data: chartData(['first']), class: 'one' }),
          h(DaanseWidget, { kind: 'chart', data: chartData(['second']), class: 'two' }),
        ],
      }),
    )
    await flushPromises()
    expect(JSON.parse(page.find('.one canvas').attributes('data-labels')!)).toEqual(['first'])
    expect(JSON.parse(page.find('.two canvas').attributes('data-labels')!)).toEqual(['second'])
  })
})

describe('mountWidget', () => {
  it('mounts into an element, takes new data and leaves', async () => {
    const element = document.createElement('div')
    document.body.appendChild(element)
    const handle = mountWidget(element, { kind: 'chart', data: chartData(['x']) })
    await flushPromises()
    expect(element.querySelector('canvas')?.getAttribute('data-labels')).toBe('["x"]')
    handle.update({ data: chartData(['y', 'z']) })
    await flushPromises()
    await nextTick()
    expect(element.querySelector('canvas')?.getAttribute('data-labels')).toBe('["y","z"]')
    handle.update({ settings: { chartType: 'line' } })
    await flushPromises()
    expect(element.querySelector('canvas')?.getAttribute('data-chart')).toBe('Line')
    handle.unmount()
    expect(element.querySelector('canvas')).toBeNull()
    element.remove()
  })
})

describe('the query details of an embedded widget', () => {
  const query = {
    language: 'MDX',
    statement: 'SELECT {[Measures].[Unit Sales]} ON COLUMNS FROM [Sales]',
    server: 'https://cube.example/xmla',
    catalog: 'FoodMart',
    explicit: [{ hierarchy: '[Measures]', caption: 'Measures', place: 'columns' as const }],
    defaults: {
      explicit: [],
      implicit: [{ hierarchy: '[Time]', caption: 'Time', place: 'default' as const, member: '1997', isAll: false }],
    },
  }

  it('are shown under the widget only when asked for, in its language', async () => {
    const wrapper = mount(DaanseWidget, { props: { kind: 'chart', data: chartData(['a']), query, locale: 'de' } })
    await flushPromises()
    expect(wrapper.find('.daanse-embed__query').exists()).toBe(false)

    await wrapper.setProps({ showQueryDetails: true })
    const footer = wrapper.find('.daanse-embed__query')
    expect(footer.text()).toContain('Abfragedetails anzeigen')
    await footer.find('button').trigger('click')
    await flushPromises()
    expect(footer.find('pre').text()).toBe(query.statement)
    expect(footer.text()).toContain('Implizit verwendet:')
    expect(footer.text()).toContain('Time: 1997')
    // The chart is still there, above them.
    expect(wrapper.find('canvas').exists()).toBe(true)
  })

  it('come and go with mountWidget too', async () => {
    const element = document.createElement('div')
    document.body.appendChild(element)
    const handle = mountWidget(element, { kind: 'chart', data: chartData(['x']), query, showQueryDetails: true })
    await flushPromises()
    expect(element.querySelector('.daanse-embed__query')).not.toBeNull()
    handle.update({ showQueryDetails: false })
    await flushPromises()
    expect(element.querySelector('.daanse-embed__query')).toBeNull()
    handle.unmount()
    element.remove()
  })
})
