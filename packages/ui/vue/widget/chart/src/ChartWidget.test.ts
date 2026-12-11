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
import { defineComponent, h, markRaw } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { TinyEmitter } from 'tiny-emitter'
import { identifiers } from 'org.eclipse.daanse.board.app.lib.core'
import { ComposablesPackage, VariableWrapper } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import { EventsPackage } from '../../../../../lib/api/events/src/gen/EventsPackage'
import { ChartsettingsPackage } from './gen/ChartsettingsPackage'
import { ChartsettingsFactory } from './gen/ChartsettingsFactory'
import { paletteColour } from './palette'

/*
 * jsdom has no canvas, so Chart.js cannot draw; each chart component is
 * replaced by one that shows the data it was handed. That data is what
 * the settings decide - the drawing is Chart.js's business.
 */
vi.mock('vue-chartjs', () => {
  const shows = (name: string) =>
    defineComponent({
      name,
      props: { data: Object, options: Object },
      setup: props => () => h('pre', { class: 'chart-data', 'data-type': name }, JSON.stringify(props.data)),
    })
  return {
    Bar: shows('bar'),
    Line: shows('line'),
    Radar: shows('radar'),
    Pie: shows('pie'),
    Doughnut: shows('doughnut'),
    PolarArea: shows('polarArea'),
  }
})
vi.mock('vue-router', () => ({ useRoute: () => ({ params: {} }) }))

const { default: ChartWidget } = await import('./ChartWidget.vue')

void EventsPackage.eINSTANCE
void ComposablesPackage.eINSTANCE
void ChartsettingsPackage.eINSTANCE

const DATASOURCES = Symbol.for('DatasourceRepository')
const VARIABLES = Symbol.for('VariableRepository')
const ACTIONS = Symbol.for('EventActionsRegistry')

/* What the chart composer answers: three series, each in a colour it proposes. */
const ANSWER = {
  labels: ['Q1', 'Q2'],
  datasets: [
    { label: 'Unit Sales', data: [1, 2], backgroundColor: '#aaaaaa', borderColor: '#aaaaaa' },
    { label: 'Store Cost', data: [3, 4], backgroundColor: '#bbbbbb', borderColor: '#bbbbbb' },
    { label: 'Store Sales', data: [5, 6], backgroundColor: '#cccccc', borderColor: '#cccccc' },
  ],
}

function mountChart(settings: any) {
  const datasource = { getData: async () => ANSWER, subscribe() {}, unsubscribe() {} }
  const wrapper = mount(ChartWidget, {
    props: { datasourceId: 'ds', id: 'chart-1', configv: settings, 'onUpdate:configv': () => {} },
    global: {
      provide: {
        [DATASOURCES as symbol]: { getDatasource: () => datasource },
        [VARIABLES as symbol]: { getVariable: () => null, getVariables: () => [] },
        [ACTIONS as symbol]: { registerInstance() {}, unregisterInstance() {} },
        [identifiers.TINY_EMITTER as symbol]: new TinyEmitter(),
      },
    },
  })
  const drawn = () => JSON.parse(wrapper.find('.chart-data').text())
  return { wrapper, drawn }
}

/* As the settings form holds it: the widget's own ChartSettings, changed in place. */
function settingsWith(values: Record<string, unknown>) {
  const settings: any = markRaw(ChartsettingsFactory.eINSTANCE.createChartSettings())
  for (const [feature, value] of Object.entries(values)) settings[feature] = new VariableWrapper(value as any)
  return settings
}

describe('the chart palette', () => {
  it('colours the series in order, ahead of the colours the data source proposed', async () => {
    const { drawn } = mountChart(settingsWith({ palette: '#111111, #222222' }))
    await flushPromises()

    const sets = drawn().datasets
    expect(sets.map((s: any) => s.backgroundColor)).toEqual(['#111111', '#222222', '#111111'])
    expect(sets.map((s: any) => s.borderColor)).toEqual(['#111111', '#222222', '#111111'])
  })

  it('leaves the proposed colours when no palette is set', async () => {
    const { drawn } = mountChart(settingsWith({}))
    await flushPromises()

    expect(drawn().datasets.map((s: any) => s.backgroundColor)).toEqual(['#aaaaaa', '#bbbbbb', '#cccccc'])
  })

  it('follows a palette changed in the settings while the chart is shown', async () => {
    const settings = settingsWith({ palette: '#111111' })
    const { drawn } = mountChart(settings)
    await flushPromises()
    expect(drawn().datasets[1].backgroundColor).toBe('#111111')

    // As the settings form writes it: into the wrapper the feature holds.
    settings.palette.value = '#333333, #444444'
    await flushPromises()

    expect(drawn().datasets.map((s: any) => s.backgroundColor)).toEqual(['#333333', '#444444', '#333333'])
  })

  it('gives a pie one colour per slice', async () => {
    const { drawn } = mountChart(settingsWith({ chartType: 'pie', palette: 'red green blue' }))
    await flushPromises()

    expect(drawn().datasets[0].backgroundColor).toEqual(['red', 'green'])
  })
})

describe('paletteColour', () => {
  it('reads rgba() as one colour and repeats the list', () => {
    expect(paletteColour('rgba(0, 0, 0, 0.5), #fff', 'bar', 0, 3)).toBe('rgba(0, 0, 0, 0.5)')
    expect(paletteColour('rgba(0, 0, 0, 0.5), #fff', 'line', 3, 3)).toBe('#fff')
    expect(paletteColour('', 'bar', 0, 3)).toBeUndefined()
    expect(paletteColour(undefined, 'bar', 0, 3)).toBeUndefined()
    expect(paletteColour('#1;#2', 'doughnut', 5, 3)).toEqual(['#1', '#2', '#1'])
  })
})
