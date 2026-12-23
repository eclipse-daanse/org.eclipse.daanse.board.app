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
import { ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { parseCellset, type Cellset } from 'org.eclipse.daanse.board.app.lib.datasource.xmla'
import sales from '../../../../lib/xmla/answer/src/__fixtures__/sales-4-axes.json'
import workbenchEnglish from '../i18n/en.json'
import xmlaEnglish from '../../../../ui/vue/common/xmla/src/i18n/en.json'
import ResultsView from './ResultsView.vue'
import { WORKBENCH, type RunResult } from '../state/workbench'

/* The texts the view shows, without i18next: a key in, the English text out. */
function translator(packs: Record<string, Record<string, unknown>>) {
  return {
    language: 'en',
    t(key: string, options: Record<string, unknown> = {}) {
      const [namespace, path] = key.includes(':') ? key.split(':', 2) : ['workbench', key]
      const plural = options.count === undefined ? path : `${path}_${options.count === 1 ? 'one' : 'other'}`
      const find = (p: string) => p.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], packs[namespace])
      const text = find(plural) ?? find(path)
      if (typeof text !== 'string') return key
      return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options[name] ?? ''))
    },
  }
}

const i18n = translator({ workbench: workbenchEnglish, xmla: xmlaEnglish })

/* FoodMart Sales over four axes: measures · products · time · stores. */
function result(): RunResult {
  return {
    status: 'done',
    kind: 'cellset',
    statement: 'SELECT ... FROM [Sales]',
    catalog: 'FoodMart',
    cube: 'Sales',
    startedAt: 0,
    durationMs: 42,
    connection: SERVER,
    cellset: parseCellset(sales) as Cellset,
  }
}

/* A server of the person's own, with a password - which no file may carry. */
const SERVER = {
  uid: 'xmla.own',
  name: 'Own',
  url: 'https://olap.example.org/xmla',
  catalog: 'FoodMart',
  cube: 'Sales',
  security: 'Basic' as const,
  user: 'analyst',
  password: 'hunter2',
}

function fakeWorkbench() {
  return {
    notify: () => {},
    connection: () => null,
    run: async () => {},
    execute: async () => {},
    activeTab: { value: null },
    abort: () => {},
    resultView: ref('pivot'),
    showQueryDetails: ref(false),
    active: ref(SERVER),
    lcid: ref(1031),
    metadata: ref({ cube: 'Sales', hierarchies: [], dimensions: [] }),
  }
}

function mountView(workbench = fakeWorkbench(), answer: RunResult = result()) {
  return mount(ResultsView, {
    props: { result: answer },
    global: { provide: { i18n, [WORKBENCH as symbol]: workbench }, stubs: { ChartView: true } },
  })
}

describe('the results view', () => {
  it('shows a four-axis answer in the pivot table, a slice at a time', async () => {
    const view = mountView()
    await flushPromises()
    expect(view.text()).toContain('COLUMNS 2 × ROWS 4 × PAGES 10 × AXIS(3) 13')
    expect(view.findAll('.axis-chip').map(c => c.text())).toEqual(['COLUMNS · 2', 'ROWS · 4', 'PAGES · 10', 'AXIS(3) · 13'])
    expect(view.find('.slice-picker').exists()).toBe(true)
    // The pivot table draws its cells into a measured viewport, which jsdom has none of.
    expect(view.findComponent({ name: 'PivotTable' }).exists()).toBe(true)
  })

  async function show(view: ReturnType<typeof mountView>, name: string) {
    await view.findAll('[role=tab], button').find(b => b.text() === name)!.trigger('click')
    await flushPromises()
  }

  it('turns an axis into the columns without asking again', async () => {
    const view = mountView()
    await flushPromises()
    const pages = view.findAll('.axis-chip').find(c => c.text().startsWith('PAGES'))!
    await pages.trigger('dragstart')
    await view.findAll('.axis-zone')[0].trigger('drop')
    await flushPromises()
    expect(view.findAll('.axis-zone')[0].text()).toContain('PAGES · 10')
    await show(view, 'Grid')
    const header = view.find('.grid thead').text()
    expect(header).toContain('1997')
    expect(header).not.toContain('Unit Sales')
  })

  it('keeps the slice chosen on an axis when the axes are reordered', async () => {
    const view = mountView()
    await flushPromises()
    view.findComponent({ name: 'SlicePicker' }).vm.$emit('update:page', 7)
    await flushPromises()
    // AXIS(3) moves to the rows; the pages axis stays where it is and keeps its slice.
    await view.findAll('.axis-chip').find(c => c.text().startsWith('AXIS(3)'))!.trigger('dragstart')
    await view.findAll('.axis-zone')[1].trigger('drop')
    await flushPromises()
    expect(view.findAll('.axis-zone')[1].text()).toContain('AXIS(3)')
    expect(view.findComponent({ name: 'SlicePicker' }).props('page')).toBe(7)
  })

  it('lists every cell, a line each, in the list view', async () => {
    const view = mountView()
    await flushPromises()
    await show(view, 'List')
    expect(view.text()).toContain('1040 rows')
  })

  it('draws the answer as a cube, both measures in every cell, without the axis zones', async () => {
    const view = mountView()
    await flushPromises()
    await show(view, 'Cube')
    expect(view.find('.results__axes').exists()).toBe(false)
    const cube = view.findComponent({ name: 'CubeView' })
    expect(cube.exists()).toBe(true)
    expect(view.findAll('.cube__measure').map(m => m.text())).toEqual(['Unit Sales', 'Store Sales'])
    // Products down, time into the depth, the stores across: the fourth axis has nowhere else to go.
    expect(view.findAll('.cube__title').map(t => t.text())).toHaveLength(3)
    expect(view.findAll('.cube__cell')[0]!.findAll('text').length).toBe(2)
  })

  it('writes a number the server left unformatted in the language of the board', async () => {
    const answer = result()
    const cellset = answer.cellset as Cellset
    answer.cellset = { ...cellset, cells: Object.fromEntries(Object.entries(cellset.cells).map(([at, cell]) => [at, { ...cell, FmtValue: undefined }])) }
    const view = mount(ResultsView, {
      props: { result: answer },
      global: { provide: { i18n: { ...i18n, language: 'de' }, [WORKBENCH as symbol]: fakeWorkbench() }, stubs: { ChartView: true } },
    })
    await flushPromises()
    await show(view, 'List')
    expect(view.text()).toContain('266.773')
    expect(view.text()).not.toContain('266,773')
  })

  it('comes back on the view it was left on', async () => {
    const workbench = fakeWorkbench()
    const first = mountView(workbench)
    await flushPromises()
    await show(first, 'Grid')
    // Another output tab, and back: the bottom pane mounts the view anew.
    first.unmount()
    const again = mountView(workbench)
    await flushPromises()
    expect(again.find('.grid').exists()).toBe(true)
  })

  it('hands the chart the slice on screen, not the statement to run again', async () => {
    const view = mountView()
    await flushPromises()
    await show(view, 'Chart')
    const chart = view.findComponent({ name: 'ChartView' })
    expect(chart.exists()).toBe(true)
    expect(Object.keys(chart.props())).toEqual(['matrix'])
    expect(chart.props('matrix').columns).toHaveLength(2)
    expect(chart.props('matrix').rows).toHaveLength(4)
  })

  it('says so when an axis of the answer is empty, in the pivot, the grid and the chart', async () => {
    const empty: RunResult = {
      ...result(),
      cellset: { axes: [{ ordinal: 0, positions: [], rawTuples: [] }], cells: {}, slicerAxis: null, axesInfo: [], slicerAxisInfo: null, cellInfo: null },
    }
    const view = mountView(fakeWorkbench(), empty)
    await flushPromises()
    for (const name of ['Pivot', 'Grid', 'Chart']) {
      await show(view, name)
      expect(view.find('.results__body').exists()).toBe(false)
      expect(view.text()).toContain('an axis of the answer holds no members')
    }
  })

  /* What the browser was handed to save: the Blob behind the link clicked. */
  async function saved(view: ReturnType<typeof mountView>, name: string) {
    const blobs: Blob[] = []
    const names: string[] = []
    const create = vi.spyOn(URL, 'createObjectURL').mockImplementation(blob => (blobs.push(blob as Blob), 'blob:test'))
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download)
    })
    try {
      await view.findAll('button').find(b => b.text() === name)!.trigger('click')
      return { names, text: await blobs[0]!.text() }
    } finally {
      create.mockRestore()
      click.mockRestore()
    }
  }

  it('hands Excel a connection to the cube, with the user name and without the password', async () => {
    const view = mountView()
    await flushPromises()
    const file = await saved(view, 'Excel')
    expect(file.names).toEqual(['FoodMart - Sales.odc'])
    expect(file.text).toContain('<odc:CommandType>Cube</odc:CommandType>')
    expect(file.text).toContain('Data Source=https://olap.example.org/xmla;Initial Catalog=FoodMart;User ID=analyst;LocaleIdentifier=1031')
    expect(file.text).toContain('<o:Description>SELECT ... FROM [Sales]</o:Description>')
    expect(file.text).not.toContain('hunter2')
  })

  it('hands Excel the query itself as the command', async () => {
    const view = mountView()
    await flushPromises()
    const file = await saved(view, 'Excel (query)')
    expect(file.names).toEqual(['FoodMart - Sales - query.odc'])
    expect(file.text).toContain('<odc:CommandType>Default</odc:CommandType>')
    expect(file.text).toContain('<odc:CommandText>SELECT ... FROM [Sales]</odc:CommandText>')
    expect(file.text).not.toContain('hunter2')
  })

  it('saves the cells as JSON, one record per cell', async () => {
    const view = mountView()
    await flushPromises()
    const file = await saved(view, 'JSON')
    const rows = JSON.parse(file.text)
    expect(file.names).toEqual(['mdx-results.json'])
    expect(rows.length).toBe(2 * 4 * 10 * 13)
    expect(Object.keys(rows[0])).toEqual(['COLUMNS', 'ROWS', 'PAGES', 'AXIS(3)', 'Value', 'Formatted'])
  })

  it('shows where the answer came from under it, when asked to', async () => {
    const workbench = fakeWorkbench()
    const view = mountView(workbench)
    await flushPromises()
    expect(view.find('.results__details').exists()).toBe(false)

    workbench.showQueryDetails.value = true
    await flushPromises()
    const details = view.find('.results__details')
    expect(details.exists()).toBe(true)
    await details.find('button').trigger('click')
    expect(details.find('pre').text()).toBe('SELECT ... FROM [Sales]')
    expect(details.text()).toContain('https://olap.example.org/xmla')
    expect(details.text()).toContain('FoodMart')
  })

  /* The server a result came from, as the run keeps it. */
  const answering = (asked: string[] = []) => ({
    url: 'https://olap.example.org/xmla',
    discover: async (type: string, restrictions: Record<string, string> = {}) => {
      asked.push(`${type} ${restrictions.CUBE_NAME ?? ''}`.trim())
      if (type === 'MDSCHEMA_MEASUREGROUP_DIMENSIONS') return [{ MEASUREGROUP_NAME: 'Sales', DIMENSION_UNIQUE_NAME: '[Product]' }, { MEASUREGROUP_NAME: 'Staff', DIMENSION_UNIQUE_NAME: '[Gender]' }]
      if (type === 'MDSCHEMA_DIMENSIONS') return [{ DIMENSION_UNIQUE_NAME: '[Gender]' }, { DIMENSION_UNIQUE_NAME: '[Product]' }]
      if (type === 'MDSCHEMA_HIERARCHIES') {
        const name = restrictions.DIMENSION_UNIQUE_NAME ?? '[Gender]'
        return [{ HIERARCHY_UNIQUE_NAME: name, DIMENSION_UNIQUE_NAME: name }]
      }
      if (type === 'MDSCHEMA_MEASURES') return [{ MEASURE_UNIQUE_NAME: '[Measures].[Unit Sales]', MEASURE_CAPTION: 'Unit Sales', MEASUREGROUP_NAME: 'Sales' }]
      return []
    },
    getMDX: async () => ({}),
  })

  it('tells of the server and the cube that answered, whatever is chosen since', async () => {
    const workbench = fakeWorkbench()
    workbench.showQueryDetails.value = true
    const asked: string[] = []
    const view = mountView(workbench, { ...result(), statement: 'SELECT ... FROM [Sales]', connection: SERVER, api: answering(asked) as never })
    workbench.active.value = { ...SERVER, url: 'https://another.example/xmla', cube: 'Warehouse' }
    await flushPromises()
    await view.find('.results__details button').trigger('click')
    await flushPromises()
    expect(view.find('.results__details').text()).toContain('https://olap.example.org/xmla')
    expect(view.find('.results__details').text()).not.toContain('another.example')
    expect(asked.length).toBeGreaterThan(0)
    expect(asked.some(request => request.includes('Warehouse'))).toBe(false)
  })

  it('names a measure the WHERE clause did not reach, from the measure groups of the cube', async () => {
    const workbench = fakeWorkbench()
    workbench.showQueryDetails.value = true
    const view = mountView(workbench, { ...result(), statement: 'SELECT ... FROM [Sales] WHERE ([Gender].[F])', api: answering() as never })
    await flushPromises()
    await view.find('.results__details button').trigger('click')
    await flushPromises()
    expect(view.find('.results__details').text()).toContain('controls:QueryDetails.notApplied')
  })
})
