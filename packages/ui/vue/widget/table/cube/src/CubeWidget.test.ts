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
import { describe, expect, it } from 'vitest'
import { markRaw, nextTick } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { TinyEmitter } from 'tiny-emitter'
import { identifiers } from 'org.eclipse.daanse.board.app.lib.core'
import { ComposablesPackage } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import { textbook } from 'org.eclipse.daanse.board.app.ui.vue.common.xmla/src/CubeView/testing'
import xmlaEnglish from 'org.eclipse.daanse.board.app.ui.vue.common.xmla/src/i18n/en.json'
import CubeWidget from './CubeWidget.vue'
import { CubewidgetPackage } from './gen/CubewidgetPackage'
import { CubewidgetFactory } from './gen/CubewidgetFactory'
import type { CubeSettings } from './gen/CubeSettings'
import english from './i18n/en.json'

// As the bundles do on load: the packages the widget's model builds on, then its own.
void ComposablesPackage.eINSTANCE
void CubewidgetPackage.eINSTANCE

const packs: Record<string, unknown> = { tableCube: english, xmla: xmlaEnglish }
const i18n = {
  language: 'en',
  t(key: string, options?: Record<string, unknown>) {
    const [namespace, path] = key.includes(':') ? key.split(':', 2) : ['tableCube', key]
    const text = path!.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], packs[namespace!])
    if (typeof text !== 'string') return key
    return text.replace(/\{\{(\w+)\}\}/g, (_, name) => String(options?.[name] ?? ''))
  },
}

/* The repositories' injection keys, as lib.api.datasource and lib.api.variable make them. */
const DATASOURCES = Symbol.for('DatasourceRepository')
const VARIABLES = Symbol.for('VariableRepository')

function mountWidget(settings: CubeSettings, getData: (type: string) => Promise<unknown> = async () => ({ cellset: textbook })) {
  const bus = new TinyEmitter()
  const asked: string[] = []
  const datasource = {
    getData: (type: string) => {
      asked.push(type)
      return getData(type)
    },
    subscribe() {},
    unsubscribe() {},
  }
  const wrapper = mount(CubeWidget, {
    props: { datasourceId: 'ds', id: 'cube-1', configv: settings, 'onUpdate:configv': () => {} },
    global: {
      provide: {
        i18n,
        [DATASOURCES as symbol]: { getDatasource: () => datasource },
        [VARIABLES as symbol]: { getVariable: () => null, getVariables: () => [] },
        [identifiers.TINY_EMITTER as symbol]: bus,
      },
    },
  })
  return { wrapper, bus, asked }
}

/* As the settings form holds them: the widget's own model object, changed in place. */
const fresh = () => markRaw(CubewidgetFactory.eINSTANCE.createCubeSettings())

describe('CubeWidget', () => {
  it('asks its datasource for the whole cellset and draws it as a cube', async () => {
    const { wrapper, asked } = mountWidget(fresh())
    await flushPromises()
    expect(asked).toEqual(['Cellset'])
    expect(wrapper.findAll('.cube__measure').map(m => m.text())).toEqual(['Packages', 'Last'])
    expect(wrapper.findAll('.cube__cell')[0]!.findAll('text').map(t => t.text())).toEqual(['#0', '#1'])
  })

  it('keeps the layout the viewer turns the cube to in its settings', async () => {
    const settings = fresh()
    const { wrapper } = mountWidget(settings)
    await flushPromises()
    await wrapper.findAll('button').find(b => b.text().includes('Turn'))!.trigger('click')
    expect(JSON.parse(settings.layout ?? '')).toMatchObject({ x: '[Route]', y: '[Time]', z: '[Source]' })
    expect(wrapper.findAll('.cube__title').map(t => t.text())).toEqual(['Time', 'Route', 'Source'])
  })

  it('opens as it was left', async () => {
    const settings = fresh()
    settings.layout = JSON.stringify({ x: '[Source]', y: '[Route]', z: '[Time]', fixed: {} })
    settings.hiddenMeasures = '[Measures].[Last]'
    const { wrapper } = mountWidget(settings)
    await flushPromises()
    expect(wrapper.findAll('.cube__title').map(t => t.text())).toEqual(['Route', 'Source', 'Time'])
    expect(wrapper.findAll('.cube__cell')[0]!.findAll('text').map(t => t.text())).toEqual(['#0'])
  })

  it('writes the measures hidden from the legend to its settings', async () => {
    const settings = fresh()
    const { wrapper } = mountWidget(settings)
    await flushPromises()
    await wrapper.findAll('.cube__measure')[0]!.trigger('click')
    expect(settings.hiddenMeasures).toBe('[Measures].[Packages]')
  })

  it('follows a setting changed on its model object', async () => {
    const settings = fresh()
    const { wrapper } = mountWidget(settings)
    await flushPromises()
    expect(wrapper.find('.cube__bar').exists()).toBe(true)
    settings.showToolbar = false
    settings.maxColumns = 1
    await nextTick()
    expect(wrapper.find('.cube__bar').exists()).toBe(false)
    expect(wrapper.findAll('.cube__cell')).toHaveLength(3)
  })

  it('tells the board which cell was clicked, with its members and values', async () => {
    const { wrapper, bus } = mountWidget(fresh())
    await flushPromises()
    const heard: any[] = []
    bus.on('widget:CubeWidget:cell_clicked', (event: unknown) => heard.push(event))
    await wrapper.findAll('.cube__cell')[3]!.trigger('click') // Q2 · Africa
    expect(heard).toHaveLength(1)
    expect(heard[0].widgetId).toBe('cube-1')
    expect(heard[0].payload.members).toEqual({ '[Time]': '[Time].[Q2]', '[Source]': '[Source].[Africa]', '[Route]': '[Route].[rail]' })
    expect(heard[0].payload.values['[Measures].[Last]']).toEqual({ value: 111, formatted: '#111' })
  })

  it("says why when the server refuses the query", async () => {
    const { wrapper } = mountWidget(fresh(), async () => {
      throw new Error('no such cube')
    })
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toContain('no such cube')
  })
})
