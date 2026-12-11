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
import { describe, expect, it } from 'vitest'
import { isProxy, reactive } from 'vue'
import { VariableWrapper } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import { ChartSettingsImpl } from 'org.eclipse.daanse.board.app.ui.vue.widget.chart'
import { modelFrom, plainFrom } from '../settings'

describe('plain settings made into the model', () => {
  const model = () =>
    modelFrom(
      {
        chartType: 'line',
        stacked: true,
        notAField: 'dropped',
        seriesSettings: [{ seriesIndex: 1, borderColor: '#ff0000', alsoNot: 1 }],
      },
      () => new ChartSettingsImpl(),
    ) as any

  it('puts every value into the wrapper its field expects', () => {
    const settings = model()
    expect(settings.chartType).toBeInstanceOf(VariableWrapper)
    expect(settings.chartType.value).toBe('line')
    expect(settings.stacked.value).toBe(true)
  })

  it('leaves out what the model does not declare', () => {
    expect('notAField' in model()).toBe(false)
  })

  it('makes the contained series into the model too, with their wrappers', () => {
    const [series] = [...model().seriesSettings]
    expect(series.eClass().getName()).toBe('SeriesSettings')
    expect(series.borderColor.value).toBe('#ff0000')
    expect(series.seriesIndex.value).toBe(1)
    expect('alsoNot' in series).toBe(false)
  })
})

describe('plain settings a page keeps in reactive state', () => {
  it('reach the model as themselves, not as proxies', () => {
    const kept = reactive({ chartType: 'bar', seriesSettings: [{ seriesIndex: 0, borderColor: '#00f' }] })
    const settings = modelFrom(kept, () => new ChartSettingsImpl()) as any
    expect(isProxy(settings.chartType)).toBe(false)
    expect(isProxy(settings.chartType.value)).toBe(false)
    const [series] = [...settings.seriesSettings]
    expect(isProxy(series)).toBe(false)
    expect(series.borderColor.value).toBe('#00f')
  })
})

describe('the model given back plain', () => {
  it('reads as the settings the page wrote, wrappers by their values', () => {
    const given = { chartType: 'line', seriesSettings: [{ seriesIndex: 1, borderColor: '#ff0000' }] }
    const plain = plainFrom(modelFrom(given, () => new ChartSettingsImpl()))
    expect(plain).toMatchObject(given)
    expect(JSON.parse(JSON.stringify(plain))).toMatchObject(given)
  })
})
