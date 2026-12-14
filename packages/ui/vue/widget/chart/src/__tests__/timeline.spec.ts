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

// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any -- a canvas context and Chart.js options stood in for, as look.spec.ts does */

/*
 * #1425: a chart played through time - one period at a time under a
 * timeline, built by a real Chart.js with a canvas that draws nothing, as
 * look.spec.ts does.
 */

import { describe, it, expect, vi, beforeAll } from 'vitest'
import { markRaw, nextTick } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { Chart } from 'chart.js'
import { EVENT_ACTIONS_REGISTRY } from 'org.eclipse.daanse.board.app.lib.api.events'
import { identifiers } from 'org.eclipse.daanse.board.app.lib.core'
import { VariableWrapper } from 'org.eclipse.daanse.board.app.lib.variables'
import ChartWidget from '../ChartWidget.vue'
import { ChartSettingsImpl } from '../gen/ChartSettingsImpl'
import { ChartsettingsPackage } from '../gen/ChartsettingsPackage'

vi.mock('vue-router', () => ({ useRoute: () => ({ params: { pageid: 'page' } }) }))

vi.mock('org.eclipse.daanse.board.app.ui.vue.composables', async (importOriginal) => {
  const actual = (await importOriginal()) as any
  return {
    ...actual,
    useDatasourceRepository: (_id: unknown, _type: string, data: any) => {
      data.value = {
        labels: ['Drink - Q1', 'Food - Q1', 'Drink - Q2', 'Food - Q2'],
        datasets: [{ label: 'Unit Sales', data: [1, 2, 3, 40] }],
        frames: [
          { label: 'Q1', labels: ['Drink', 'Food'], datasets: [{ label: 'Unit Sales', data: [1, 2] }] },
          { label: 'Q2', labels: ['Drink', 'Food'], datasets: [{ label: 'Unit Sales', data: [3, 40] }] },
        ],
      }
      return { data, update: vi.fn() }
    },
    /* As the real one does: every value comes back as text. */
    useVariableRepository: () => ({
      wrapParameters: (params: Record<string, { value: unknown }>) =>
        Object.fromEntries(Object.entries(params).map(([key, held]) => [key, { get value() { return String(held.value) } }])),
    }),
  }
})

beforeAll(() => {
  const context: any = new Proxy(
    { measureText: () => ({ width: 10 }), getLineDash: () => [], createLinearGradient: () => ({ addColorStop() {} }) },
    {
      get: (target: any, key) => (key in target ? target[key] : typeof key === 'string' && key !== 'then' ? () => undefined : undefined),
      set: (target: any, key, value) => { target[key] = value; return true },
    },
  )
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    context.canvas = this
    return context
  } as any
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as any
  }
})

void ChartsettingsPackage.eINSTANCE

const provide = {
  [EVENT_ACTIONS_REGISTRY as symbol]: { registerInstance() {}, unregisterInstance() {} },
  [identifiers.TINY_EMITTER as unknown as symbol]: { on() {}, off() {}, emit() {} },
}

async function chartOf(settings: ChartSettingsImpl) {
  const view = mount(ChartWidget, {
    props: { datasourceId: 'ds', configv: markRaw(settings) } as any,
    global: { provide },
    attachTo: document.body,
  })
  await flushPromises()
  await nextTick()
  const chart = Chart.getChart(view.find('canvas').element as HTMLCanvasElement)!
  return { view, chart }
}


describe('a chart with time in its rows', () => {
  it('shows one period at a time, with a timeline below, on one axis for all of them', async () => {
    const { view, chart } = await chartOf(new ChartSettingsImpl())

    expect(chart.data.labels).toEqual(['Drink', 'Food'])
    expect(chart.data.datasets[0].data).toEqual([1, 2])
    expect((chart.options.scales as any).y.suggestedMax).toBe(40)
    expect(view.find('.timeline').exists()).toBe(true)
    expect(view.find('.timeline__label').text()).toBe('Q1')

    await view.findAll('.timeline button')[2].trigger('click')
    await flushPromises()
    await nextTick()
    const now = Chart.getChart(view.find('canvas').element as HTMLCanvasElement)!
    expect(now.data.datasets[0].data).toEqual([3, 40])
    expect(view.find('.timeline__label').text()).toBe('Q2')
    view.unmount()
  })

  it('follows the timeline turned off while it is on the board', async () => {
    const settings = new ChartSettingsImpl() as any
    const { view } = await chartOf(settings)
    expect(view.find('.timeline').exists()).toBe(true)

    settings.timeline.value = false
    await flushPromises()
    await nextTick()
    expect(view.find('.timeline').exists()).toBe(false)
    const chart = Chart.getChart(view.find('canvas').element as HTMLCanvasElement)!
    expect(chart.data.labels).toEqual(['Drink - Q1', 'Food - Q1', 'Drink - Q2', 'Food - Q2'])
    view.unmount()
  })

  it('plays by itself when autoplay is set, one period per frame duration', async () => {
    vi.useFakeTimers()
    try {
      const settings = new ChartSettingsImpl() as any
      settings.autoplay = new VariableWrapper<boolean>(true)
      settings.frameDuration = new VariableWrapper<number>(300)
      const view = mount(ChartWidget, { props: { datasourceId: 'ds', configv: markRaw(settings) } as any, global: { provide }, attachTo: document.body })
      await flushPromises()
      expect(view.find('.timeline__label').text()).toBe('Q1')
      await vi.advanceTimersByTimeAsync(350)
      expect(view.find('.timeline__label').text()).toBe('Q2')
      view.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it('shows the whole answer when the timeline is turned off', async () => {
    const settings = new ChartSettingsImpl() as any
    settings.timeline = new VariableWrapper<boolean>(false)
    const { view, chart } = await chartOf(settings)

    expect(chart.data.labels).toEqual(['Drink - Q1', 'Food - Q1', 'Drink - Q2', 'Food - Q2'])
    expect(view.find('.timeline').exists()).toBe(false)
    view.unmount()
  })
})
