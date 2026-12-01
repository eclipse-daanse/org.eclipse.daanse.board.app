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
 * ********************************************************************/

// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { EVENT_ACTIONS_REGISTRY } from 'org.eclipse.daanse.board.app.lib.api.events'
import { identifiers } from 'org.eclipse.daanse.board.app.lib.core'
import { VariableWrapper } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import VisualWidget from '../VisualWidget.vue'
import { VisualSettingsImpl } from '../gen/VisualSettingsImpl'
import { VisualwidgetsPackage } from '../gen/VisualwidgetsPackage'
import { VisualKind } from '../gen/VisualKind'
import { VisualRepeat } from '../gen/VisualRepeat'
import { VisualCompareWidgetProvider, VisualPartsWidgetProvider } from '../index'
import { VisualCompareSettingsImpl } from '../gen/VisualCompareSettingsImpl'
import { VisualCompareLayout } from '../gen/VisualCompareLayout'
import { VisualDisplay } from '../gen/VisualDisplay'
import { VisualDiffType } from '../gen/VisualDiffType'
import { VisualCompareBy } from '../gen/VisualCompareBy'

void VisualwidgetsPackage.eINSTANCE

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { pageid: 'p1' } }),
  useRouter: () => ({ push: vi.fn() }),
}))

/*
 * What the source answered, set per test, and where the widget holds it,
 * for a later answer. The answer comes as it does from a source: the
 * request is on its way first, and the data arrives a moment later - unless
 * a test holds it back.
 */
let answered: unknown = null
let held: { value: unknown } | undefined
let holdBack = false
let loading: { value: boolean } | undefined

vi.mock('org.eclipse.daanse.board.app.ui.vue.composables', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>
  const { ref } = await import('vue')
  return {
    ...actual,
    useDatasourceRepository: (_id: unknown, _shape: unknown, target: { value: unknown }) => {
      held = target
      loading = ref(true)
      const answer = answered
      if (!holdBack) {
        queueMicrotask(() => {
          target.value = answer
          loading!.value = false
        })
      }
      return { update: vi.fn(), loading, error: ref(null) }
    },
  }
})

/* jsdom has neither a canvas nor WebGL: the chart is a recorder. */
const chart = {
  setOption: vi.fn(),
  dispatchAction: vi.fn(),
  resize: vi.fn(),
  dispose: vi.fn(),
  handlers: {} as Record<string, (params: object) => void>,
  on(event: string, handler: (params: object) => void) {
    chart.handlers[event] = handler
  },
}
vi.mock('../echarts', () => ({ createChart: () => chart }))

/* Nor does it have three.js's WebGL: the cube is a recorder too. */
const cube = { show: vi.fn(), resize: vi.fn(), on: vi.fn(), dispose: vi.fn() }
vi.mock('../cube-view', () => ({ createCubeView: () => cube }))
const layered = { show: vi.fn(), resize: vi.fn(), home: vi.fn(), on: vi.fn(), dispose: vi.fn() }
vi.mock('../layers-view', () => ({ createLayersView: () => layered }))

globalThis.ResizeObserver ??= class {
  observe() {}
  disconnect() {}
} as unknown as typeof ResizeObserver

const SALES = {
  headers: ['Caption', '1997', '1998'],
  rows: [
    ['Drink', 24597, 30010],
    ['Food', 191940, 210000],
  ],
}

/* Two families over three quarters, with the quarters named as time - as an XMLA source names them. */
const quarter = (caption: string) => ({ Caption: caption, UName: `[Time].[1997].[${caption}]`, LName: '[Time].[Quarter]' })
const family = (caption: string) => ({ Caption: caption, UName: `[Product].[${caption}]`, LName: '[Product].[Product Family]' })
const QUARTERS = {
  headers: ['Caption', 'Unit Sales'],
  rows: [
    ['Drink - Q1', 100],
    ['Drink - Q2', 110],
    ['Food - Q1', 200],
    ['Food - Q2', 210],
  ],
  rowProperties: {
    'Drink - Q1': [family('Drink'), quarter('Q1')],
    'Drink - Q2': [family('Drink'), quarter('Q2')],
    'Food - Q1': [family('Food'), quarter('Q1')],
    'Food - Q2': [family('Food'), quarter('Q2')],
  },
  timeLevels: ['[Time].[Quarter]'],
}

/** The values of the tiles last drawn, in order. */
const leaves = () =>
  (chart.setOption.mock.calls.at(-1)?.[0].series[0].data as { value: number }[]).map((tile) => tile.value).sort((a, b) => a - b)

const emitted = vi.fn()

async function show(settings = new VisualSettingsImpl()) {
  const wrapper = mount(VisualWidget, {
    props: { datasourceId: 'ds1', id: 'w1', configv: settings },
    global: {
      provide: {
        [identifiers.TINY_EMITTER as symbol]: { emit: emitted, on: vi.fn(), off: vi.fn() },
        [EVENT_ACTIONS_REGISTRY as unknown as symbol]: { registerInstance: vi.fn(), unregisterInstance: vi.fn() },
      },
    },
  })
  await flushPromises()
  return wrapper
}

/** What the chart was last told to draw. */
const lastDrawn = () => chart.setOption.mock.calls.at(-1)?.[0]

describe('VisualWidget', () => {
  beforeEach(() => {
    answered = SALES
    holdBack = false
    chart.setOption.mockClear()
    emitted.mockClear()
  })

  it('draws what the source answered, as bars in 3D unless told otherwise', async () => {
    await show()
    expect(lastDrawn().series[0].type).toBe('bar3D')
    expect(lastDrawn().xAxis3D.data).toEqual(['Drink', 'Food'])
  })

  /*
   * The kind is set on the very instance the widget holds - which is what
   * the settings form does - so nothing but EMF can say it changed.
   */
  it('draws the kind chosen in the settings, started afresh', async () => {
    const settings = new VisualSettingsImpl()
    await show(settings)

    settings.kind = VisualKind.SUNBURST
    await flushPromises()

    expect(lastDrawn().series[0].type).toBe('sunburst')
    expect(chart.setOption.mock.calls.at(-1)?.[1]).toMatchObject({ notMerge: true })
  })

  it('moves to a new answer of the same shape rather than drawing it afresh', async () => {
    await show(new VisualSettingsImpl())

    held!.value = { headers: SALES.headers, rows: [['Drink', 1, 2], ['Food', 3, 9]] }
    await flushPromises()
    expect(chart.setOption.mock.calls.at(-1)?.[1]).toMatchObject({ notMerge: false })
  })

  it('writes no title where a stored board gives back a wrapper holding an empty object', async () => {
    const settings = new VisualSettingsImpl()
    const title = new VariableWrapper('')
    ;(title as unknown as { value: unknown }).value = {}
    settings.title = title
    await show(settings)

    expect(lastDrawn().title).toEqual({ show: false, text: '' })
  })

  it('follows a wrapped setting whose value changes', async () => {
    const settings = new VisualSettingsImpl()
    settings.title = new VariableWrapper('Sales')
    await show(settings)
    expect(lastDrawn().title.text).toBe('Sales')

    settings.title.value = 'Sales by year'
    await flushPromises()

    expect(lastDrawn().title.text).toBe('Sales by year')
  })

  it('follows a plain setting set on the same instance', async () => {
    const settings = new VisualSettingsImpl()
    await show(settings)

    expect(lastDrawn().grid3D.viewControl.autoRotate).toBe(false)

    settings.autoRotate = true
    await flushPromises()

    expect(lastDrawn().grid3D.viewControl.autoRotate).toBe(true)
  })

  it('says in words why it draws nothing, rather than showing an empty canvas', async () => {
    answered = { headers: ['Name'], rows: [['a']] }
    const wrapper = await show()
    expect(wrapper.find('.visual__problem').text()).toContain('Problem.needsNumbers')
    expect(chart.setOption).not.toHaveBeenCalled()
  })

  it('names no problem while the source is still loading, and the problem once the answer is empty', async () => {
    holdBack = true
    const wrapper = await show()
    expect(wrapper.find('.visual__problem').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Problem.')

    held!.value = null
    loading!.value = false
    await flushPromises()
    expect(wrapper.find('.visual__problem').text()).toContain('Problem.noData')
  })

  it('names the problem when a request comes back with nothing, though the data never changed', async () => {
    holdBack = true
    const wrapper = await show()
    loading!.value = false
    await flushPromises()
    expect(wrapper.find('.visual__problem').text()).toContain('Problem.noData')
  })

  it('keeps quiet again while a newer request is on its way', async () => {
    answered = null
    const wrapper = await show()
    expect(wrapper.find('.visual__problem').exists()).toBe(true)

    loading!.value = true
    await flushPromises()
    expect(wrapper.find('.visual__problem').exists()).toBe(false)
  })


  it('names what it raises after the palette entry it was made from', async () => {
    const wrapper = mount(VisualWidget, {
      props: { datasourceId: 'ds1', id: 'w1', configv: new VisualSettingsImpl(), widgetType: 'VisualFlowsWidget' },
      global: {
        provide: {
          [identifiers.TINY_EMITTER as symbol]: { emit: emitted, on: vi.fn(), off: vi.fn() },
          [EVENT_ACTIONS_REGISTRY as unknown as symbol]: { registerInstance: vi.fn(), unregisterInstance: vi.fn() },
        },
      },
    })
    await flushPromises()
    chart.handlers.click({ name: 'Food', value: 1 })
    expect(emitted).toHaveBeenCalledWith('widget:VisualFlowsWidget:click', expect.objectContaining({ widgetId: 'w1' }))
    wrapper.unmount()
  })

  it('hands the board\'s settings through a family\'s widget, and starts one without settings as its family\'s kind', async () => {
    const provider = new VisualPartsWidgetProvider({ registerWidget: vi.fn(), unregisterWidget: vi.fn() } as never, { registerWidgetType: vi.fn(), unregisterWidgetType: vi.fn() } as never)
    const global = {
      provide: {
        [identifiers.TINY_EMITTER as symbol]: { emit: emitted, on: vi.fn(), off: vi.fn() },
        [EVENT_ACTIONS_REGISTRY as unknown as symbol]: { registerInstance: vi.fn(), unregisterInstance: vi.fn() },
      },
    }
    const settings = new VisualSettingsImpl()
    settings.kind = VisualKind.TREEMAP
    const family = provider.component as Parameters<typeof mount>[0]
    const wrapper = mount(family, { props: { datasourceId: 'ds1', id: 'w1', configv: settings }, global })
    await flushPromises()
    expect(lastDrawn().series[0].type).toBe('treemap')

    settings.kind = VisualKind.SUNBURST
    await flushPromises()
    expect(lastDrawn().series[0].type).toBe('sunburst')
    wrapper.unmount()

    let handedBack: unknown
    const empty = mount(family, {
      props: { datasourceId: 'ds1', id: 'w2', configv: undefined, 'onUpdate:configv': (value: unknown) => (handedBack = value) },
      global,
    })
    await flushPromises()
    expect((handedBack as { kind?: unknown }).kind).toBe(VisualKind.TREEMAP)
    empty.unmount()
  })

  it('tells the board what was clicked', async () => {
    await show()
    chart.handlers.click({ name: 'Food', value: [1, 0, 191940] })
    expect(emitted).toHaveBeenCalledWith(
      'widget:VisualWidget:click',
      expect.objectContaining({ widgetId: 'w1', payload: expect.objectContaining({ name: 'Food', value: [1, 0, 191940] }) }),
    )
  })

  it('builds the cube from the table when the cube is chosen, and lets it go for another kind', async () => {
    answered = { headers: ['Caption', '1997', '1998'], rows: [['Drink - USA', 1, 2], ['Food - USA', 3, 4]] }
    const settings = new VisualSettingsImpl()
    await show(settings)
    cube.show.mockClear()
    cube.dispose.mockClear()

    settings.kind = VisualKind.CUBE
    // three.js is fetched as its own chunk the first time a cube is asked for.
    await vi.waitFor(() => expect(cube.show).toHaveBeenCalledTimes(1))
    expect(cube.show.mock.calls[0][0].axes).toEqual([['Drink', 'Food'], ['USA'], ['1997', '1998']])

    settings.kind = VisualKind.BARS3D
    await flushPromises()
    expect(cube.dispose).toHaveBeenCalled()
    expect(lastDrawn().series[0].type).toBe('bar3D')
  })

  it('stands still until the reader turns it, and a double click brings it back', async () => {
    const wrapper = await show()
    expect(lastDrawn().grid3D.viewControl.autoRotate).toBe(false)

    await wrapper.find('.visual__canvas').trigger('dblclick')
    expect(lastDrawn()).toEqual({ grid3D: { viewControl: { alpha: 24, beta: 38, distance: 380 } } })
  })

  it('plays a table with time in it one period at a time, under a timeline', async () => {
    answered = QUARTERS
    const settings = new VisualSettingsImpl()
    settings.kind = VisualKind.TREEMAP
    const wrapper = await show(settings)

    const timeline = wrapper.find('.timeline')
    expect(timeline.exists()).toBe(true)
    expect(timeline.find('[role="slider"]').attributes('aria-valuetext')).toBe('Q1')
    expect(leaves()).toEqual([100, 200])

    await timeline.findAll('button')[2].trigger('click')
    await flushPromises()
    expect(timeline.find('[role="slider"]').attributes('aria-valuetext')).toBe('Q2')
    expect(leaves()).toEqual([110, 210])
    // The same chart moves to the next period rather than being drawn afresh.
    expect(chart.setOption.mock.calls.at(-1)?.[1]).toMatchObject({ notMerge: false })
  })

  it('draws everything at once when the timeline is turned off', async () => {
    answered = QUARTERS
    const settings = new VisualSettingsImpl()
    settings.kind = VisualKind.TREEMAP
    settings.timeline = false
    const wrapper = await show(settings)
    expect(wrapper.find('.timeline').exists()).toBe(false)
  })

  it('follows the timeline and the repetition set while it is on the board', async () => {
    answered = QUARTERS
    const settings = new VisualSettingsImpl()
    settings.kind = VisualKind.TREEMAP
    const wrapper = await show(settings)
    expect(wrapper.find('.timeline').exists()).toBe(true)

    settings.timeline = false
    await flushPromises()
    expect(wrapper.find('.timeline').exists()).toBe(false)

    // Without time the families are the outermost member: one tile each.
    settings.repeatBy = VisualRepeat.ROWS
    await flushPromises()
    expect(wrapper.findAll('.visual__cell')).toHaveLength(2)
  })

  it('plays by itself when autoplay is set, one period per frame duration', async () => {
    vi.useFakeTimers()
    try {
      answered = QUARTERS
      const settings = new VisualSettingsImpl()
      settings.kind = VisualKind.TREEMAP
      settings.frameDuration = 400
      const wrapper = await show(settings)
      const slider = () => wrapper.find('.timeline [role="slider"]').attributes('aria-valuetext')
      expect(slider()).toBe('Q1')

      settings.autoplay = true
      await flushPromises()
      await vi.advanceTimersByTimeAsync(450)
      expect(slider()).toBe('Q2')
    } finally {
      vi.useRealTimers()
    }
  })

  it('tells the board which period was on screen when something was clicked', async () => {
    answered = QUARTERS
    const settings = new VisualSettingsImpl()
    settings.kind = VisualKind.TREEMAP
    await show(settings)
    chart.handlers.click({ name: 'Food', value: 200 })
    expect(emitted).toHaveBeenCalledWith(
      'widget:VisualWidget:click',
      expect.objectContaining({ payload: expect.objectContaining({ name: 'Food', period: 'Q1' }) }),
    )
  })

  it('repeats the chart once per member of the rows, each named, with the title once above them', async () => {
    answered = {
      headers: ['Country', 'Family', 'Sales'],
      rows: [
        ['Canada', 'Drink', 1],
        ['Canada', 'Food', 2],
        ['USA', 'Drink', 3],
        ['USA', 'Food', 4],
      ],
    }
    const settings = new VisualSettingsImpl()
    settings.kind = VisualKind.TREEMAP
    settings.repeatBy = VisualRepeat.ROWS
    settings.title = new VariableWrapper('Sales')
    const wrapper = await show(settings)

    expect(wrapper.findAll('.visual__cell')).toHaveLength(2)
    expect(wrapper.find('.visual__heading').text()).toBe('Sales')
    const titles = chart.setOption.mock.calls.map(([option]) => option.title?.text)
    expect(titles).toEqual(expect.arrayContaining(['Canada', 'USA']))
  })

  it('hands flows in layers to their 3D view', async () => {
    answered = { headers: ['Caption', 'Unit Sales'], rows: [['1997 - Food - Dairy', 3], ['1998 - Food - Dairy', 4]] }
    const settings = new VisualSettingsImpl()
    settings.kind = VisualKind.SANKEY3D
    await show(settings)
    await vi.waitFor(() => expect(layered.show).toHaveBeenCalled())
    expect(layered.show.mock.calls.at(-1)![0].layers.map((layer: { name: string }) => layer.name)).toEqual(['1997', '1998'])
  })

  it('lets go of its chart when it leaves the board', async () => {
    const wrapper = await show()
    wrapper.unmount()
    expect(chart.dispose).toHaveBeenCalled()
  })
})

describe('the visual widget that compares', () => {
  beforeEach(() => {
    answered = QUARTERS
    holdBack = false
    chart.setOption.mockClear()
    emitted.mockClear()
  })

  let handedBack: unknown
  async function compareWith(settings: VisualCompareSettingsImpl | null = new VisualCompareSettingsImpl()) {
    handedBack = undefined
    const Widget = new VisualCompareWidgetProvider(
      { registerWidget: vi.fn(), unregisterWidget: vi.fn() } as never,
      { registerWidgetType: vi.fn(), unregisterWidgetType: vi.fn() } as never,
    ).component as Parameters<typeof mount>[0]
    const wrapper = mount(Widget, {
      props: { datasourceId: 'ds1', id: 'w1', configv: settings, 'onUpdate:configv': (next: unknown) => {
        handedBack = next
        // Handed back while mounting, before there is a wrapper to give it to.
        queueMicrotask(() => void wrapper.setProps({ configv: next } as never))
      } } as Record<string, unknown>,
      global: {
        provide: {
          [identifiers.TINY_EMITTER as symbol]: { emit: emitted, on: vi.fn(), off: vi.fn() },
          [EVENT_ACTIONS_REGISTRY as unknown as symbol]: { registerInstance: vi.fn(), unregisterInstance: vi.fn() },
        },
      },
    })
    await flushPromises()
    return wrapper
  }
  const titles = (wrapper: Awaited<ReturnType<typeof compareWith>>) => wrapper.findAll('.compare__title, .compare-table__title').map((title) => title.text())

  it('puts the first period against the last, with their difference, and no timeline', async () => {
    const wrapper = await compareWith()
    expect(titles(wrapper)).toEqual(['Compare.a: Q1', 'Compare.b: Q2', 'Compare.diff'])
    expect(wrapper.find('.timeline').exists()).toBe(false)
    expect(chart.setOption).toHaveBeenCalledTimes(3)
  })

  it('keeps the sides picked on the widget in its settings, and swaps them', async () => {
    const settings = new VisualCompareSettingsImpl()
    const wrapper = await compareWith(settings)
    await wrapper.findAll('.compare__side select')[0].setValue('Q2')
    expect(settings.sideA).toBe('Q2')
    await flushPromises()
    // A against itself is no comparison: B goes to the other quarter.
    expect(titles(wrapper).slice(0, 2)).toEqual(['Compare.a: Q2', 'Compare.b: Q1'])
    await wrapper.find('.compare__swap').trigger('click')
    expect([settings.sideA, settings.sideB]).toEqual(['Q1', 'Q2'])
  })

  it('lays the sides out as picked on the widget: side by side, or the difference alone', async () => {
    const settings = new VisualCompareSettingsImpl()
    const wrapper = await compareWith(settings)
    const layouts = wrapper.findAll('.compare__layout')
    await layouts[0].trigger('click')
    expect(settings.layout).toBe(VisualCompareLayout.SIDE_BY_SIDE)
    await flushPromises()
    expect(titles(wrapper)).toEqual(['Compare.a: Q1', 'Compare.b: Q2'])
    await layouts[2].trigger('click')
    await flushPromises()
    expect(titles(wrapper)).toEqual(['Compare.diff'])
  })

  it('writes the sides and the difference out as tables when the settings say so', async () => {
    const settings = new VisualCompareSettingsImpl()
    settings.display = VisualDisplay.TABLE
    const wrapper = await compareWith(settings)
    const tables = wrapper.findAll('.compare-table')
    expect(tables).toHaveLength(3)
    // In one row, so that a row of each is level with the same row of the others.
    expect((wrapper.find('.compare__panels').element as HTMLElement).style.gridTemplateColumns).toBe('repeat(3, minmax(0, 1fr))')
    expect(chart.setOption).not.toHaveBeenCalled()
    const diff = tables[2].findAll('tbody tr').map((row) => row.findAll('th, td').map((cell) => cell.text()))
    expect(diff).toEqual([
      ['Drink', '+10'],
      ['Food', '+10'],
    ])
  })

  it('follows what the form changes while it is on the board', async () => {
    const settings = new VisualCompareSettingsImpl()
    const wrapper = await compareWith(settings)
    settings.diffType = VisualDiffType.PERCENT
    await flushPromises()
    expect(titles(wrapper).at(-1)).toBe('Compare.diffPercent')
    settings.display = VisualDisplay.TABLE
    await flushPromises()
    expect(wrapper.findAll('.compare-table')).toHaveLength(3)
    settings.compareBy = VisualCompareBy.ROWS
    await flushPromises()
    // The families are the members of the rows: the first against the last.
    expect(titles(wrapper).slice(0, 2)).toEqual(['Compare.a: Drink', 'Compare.b: Food'])
  })

  it('starts as a comparison without settings, and says why it compares nothing', async () => {
    answered = { headers: ['Caption', 'Unit Sales'], rows: [['Drink', 1]] }
    // A default argument would stand in for undefined: none at all is null here.
    const wrapper = await compareWith(null)
    expect(handedBack).toBeInstanceOf(VisualCompareSettingsImpl)
    expect(wrapper.find('.compare__problem').text()).toBe('Problem.needsSides')
  })
})


