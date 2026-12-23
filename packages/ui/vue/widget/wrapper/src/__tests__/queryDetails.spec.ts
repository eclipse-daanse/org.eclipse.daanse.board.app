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
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import type { QueryDetails } from 'org.eclipse.daanse.board.app.lib.core'
import { identifier as WIDGET_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.repository.widget'
import { identifier as DATASOURCE_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.datasource'
import { WorkspaceFactory, type Widget } from 'org.eclipse.daanse.board.app.lib.model.workspace'
import { forwardedQueries } from 'org.eclipse.daanse.board.app.lib.core'
import { VariableWrapper, useDatasourceRepository } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import { WrapperSettingsImpl } from '../gen/WrapperSettingsImpl'
import { WrapperSettingsPackage } from '../gen/WrapperSettingsPackage'
import WidgetWrapper from '../WidgetWrapper.vue'

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { pageid: 'page-1' } }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))

void WrapperSettingsPackage.eINSTANCE

/*
 * The frame shows where a widget's numbers come from when its settings ask
 * for it - for every kind alike, from what the widget's source says it ran.
 */

const Probe = defineComponent({ render: () => h('div', 'numbers') })

const STATEMENT = 'SELECT {[Measures].[Unit Sales]} ON COLUMNS FROM [Sales]'
const details = (statement = STATEMENT): QueryDetails => ({
  language: 'MDX',
  statement,
  server: 'https://cube.example/xmla',
  catalog: 'FoodMart',
  explicit: [{ hierarchy: '[Measures]', caption: 'Measures', place: 'columns' }],
})

/** A source that ran a statement and says so. */
function describingSource(initial: QueryDetails[] = [details()]) {
  let current = initial
  const listeners = new Set<() => void>()
  return {
    getData: vi.fn(async () => null),
    subscribe: () => () => {},
    unsubscribe() {},
    callEvent() {},
    queryLanguages: () => ['MDX'],
    queryDetails: () => current,
    onQueryDetails: (listener: () => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    ran(next: QueryDetails[]) {
      current = next
      listeners.forEach(listener => listener())
    },
    listening: () => listeners.size,
  }
}

function widgetWith(show: unknown): Widget {
  const widget = WorkspaceFactory.eINSTANCE.createWidget()
  widget.uid = 'w1'
  widget.type = 'Probe'
  widget.config = { datasourceId: 'ds' } as never
  const frame = new WrapperSettingsImpl()
  if (show !== undefined) frame.showQueryDetails = new VariableWrapper(show as string)
  widget.wrapperConfig = frame as never
  return widget
}

function mounted(widget: Widget, source: unknown, registration: Record<string, unknown> = {}, repository?: Record<string, unknown>) {
  return mount(WidgetWrapper, {
    props: { widget: widget as never, editEnabled: false } as never,
    global: {
      provide: {
        [WIDGET_REPOSITORY as unknown as symbol]: {
          getWidget: (type: string) => (type === 'Probe' ? { component: Probe, ...registration } : undefined),
          getAllWidgets: () => ({ Probe: { component: Probe, ...registration } }),
          onChange: () => () => {},
        },
        [DATASOURCE_REPOSITORY as unknown as symbol]: repository ?? { getDatasource: () => source },
      },
      stubs: { teleport: true },
    },
  })
}

describe('query details under a widget', () => {
  it('are not shown unless the frame asks for them', async () => {
    const wrapper = mounted(widgetWith(undefined), describingSource())
    await flushPromises()
    expect(wrapper.find('.query-details').exists()).toBe(false)
  })

  it('are shown, folded, when it does - and open on the statement', async () => {
    const wrapper = mounted(widgetWith('true'), describingSource())
    await flushPromises()
    const footer = wrapper.find('.query-details')
    expect(footer.exists()).toBe(true)
    expect(footer.find('pre').exists()).toBe(false)
    await footer.find('button').trigger('click')
    expect(wrapper.find('.query-details pre').text()).toBe(STATEMENT)
    expect(wrapper.text()).toContain('https://cube.example/xmla')
  })

  it('follow the statement the source ran last', async () => {
    const source = describingSource()
    const wrapper = mounted(widgetWith(true), source)
    await flushPromises()
    await wrapper.find('.query-details button').trigger('click')
    source.ran([details('SELECT 2')])
    await flushPromises()
    expect(wrapper.find('.query-details pre').text()).toBe('SELECT 2')
  })

  it('are those of the answer this widget holds, not of what another widget asked the source', async () => {
    const mine = { rows: [] }
    const source = { ...describingSource(), getData: vi.fn(async () => mine), queryDetailsOf: (answer: object) => (answer === mine ? [details('SELECT mine')] : undefined) }
    const Reader = defineComponent({
      setup() {
        const { update } = useDatasourceRepository(ref('ds'), 'DataTable', ref(null))
        update('ds')
        return () => h('div')
      },
    })
    const wrapper = mounted(widgetWith(true), source, { component: Reader })
    await flushPromises()
    await wrapper.find('.query-details button').trigger('click')
    source.ran([details('SELECT another')])
    await flushPromises()
    expect(wrapper.find('.query-details pre').text()).toBe('SELECT mine')
  })

  it('wait for the first statement', async () => {
    const source = describingSource([])
    const wrapper = mounted(widgetWith('true'), source)
    await flushPromises()
    expect(wrapper.find('.query-details').exists()).toBe(false)
    source.ran([details()])
    await flushPromises()
    expect(wrapper.find('.query-details').exists()).toBe(true)
  })

  it('are left out for a source that runs no statement', async () => {
    const plain = { getData: async () => null, subscribe: () => () => {}, unsubscribe() {}, callEvent() {} }
    const wrapper = mounted(widgetWith('true'), plain)
    await flushPromises()
    expect(wrapper.find('.query-details').exists()).toBe(false)
  })

  it('are left out for a source that runs another language', async () => {
    const source = { ...describingSource([{ language: 'SQL', statement: 'SELECT 1', explicit: [] }]), queryLanguages: () => ['SQL'] }
    const wrapper = mounted(widgetWith('true'), source)
    await flushPromises()
    expect(wrapper.find('.query-details').exists()).toBe(false)
  })

  it('go when the setting is turned off, and stop listening', async () => {
    const source = describingSource()
    const widget = widgetWith('true')
    const wrapper = mounted(widget, source)
    await flushPromises()
    expect(wrapper.find('.query-details').exists()).toBe(true)
    ;(widget.wrapperConfig as unknown as WrapperSettingsImpl).showQueryDetails!.value = 'false'
    await flushPromises()
    expect(wrapper.find('.query-details').exists()).toBe(false)
    expect(source.listening()).toBe(0)
  })

  it('come when the setting is turned on', async () => {
    const widget = widgetWith('false')
    const wrapper = mounted(widget, describingSource())
    await flushPromises()
    expect(wrapper.find('.query-details').exists()).toBe(false)
    ;(widget.wrapperConfig as unknown as WrapperSettingsImpl).showQueryDetails!.value = 'true'
    await flushPromises()
    expect(wrapper.find('.query-details').exists()).toBe(true)
  })

  it('come for a frame whose setting is replaced', async () => {
    const widget = widgetWith(undefined)
    const wrapper = mounted(widget, describingSource())
    await flushPromises()
    ;(widget.wrapperConfig as unknown as WrapperSettingsImpl).showQueryDetails = new VariableWrapper('true')
    await flushPromises()
    expect(wrapper.find('.query-details').exists()).toBe(true)
  })

  it('come for a frame as a stored board holds it', async () => {
    const widget = WorkspaceFactory.eINSTANCE.createWidget()
    widget.uid = 'w1'
    widget.type = 'Probe'
    widget.config = { datasourceId: 'ds' } as never
    widget.wrapperConfig = { showQueryDetails: { value: 'true' } } as never
    const wrapper = mounted(widget, describingSource())
    await flushPromises()
    expect(wrapper.find('.query-details').exists()).toBe(true)
  })

  it('are not shown for a frameless widget', async () => {
    const wrapper = mounted(widgetWith('true'), describingSource(), { frameless: true })
    await flushPromises()
    expect(wrapper.find('.query-details').exists()).toBe(false)
  })

  it('follow a composer onto a source it reads from only later', async () => {
    const first = describingSource([details('SELECT 1')])
    const later = describingSource([details('SELECT 2')])
    let sources: unknown[] = [first]
    let notifyComposer = () => {}
    const forwarded = forwardedQueries(() => sources)
    const composer = {
      getData: async () => null,
      subscribe: (fn: () => void) => {
        notifyComposer = fn
        return () => {}
      },
      unsubscribe() {},
      callEvent() {},
      ...forwarded,
    }
    const wrapper = mounted(widgetWith('true'), composer)
    await flushPromises()
    await wrapper.find('.query-details button').trigger('click')
    expect(wrapper.findAll('.query-details pre').map(pre => pre.text())).toEqual(['SELECT 1'])

    // Its settings now name another source; it answers anew, and the frame listens there.
    sources = [first, later]
    notifyComposer()
    await flushPromises()
    expect(wrapper.findAll('.query-details pre').map(pre => pre.text())).toEqual(['SELECT 1', 'SELECT 2'])
    later.ran([details('SELECT 3')])
    await flushPromises()
    expect(wrapper.findAll('.query-details pre').map(pre => pre.text())).toEqual(['SELECT 1', 'SELECT 3'])
  })

  it('appear once a source that was not there at mount is registered', async () => {
    let source: unknown
    const listeners = new Set<() => void>()
    const repository = {
      getDatasource: () => {
        if (!source) throw new Error('type not registered yet')
        return source
      },
      onChange: (listener: () => void) => (listeners.add(listener), () => listeners.delete(listener)),
    }
    const wrapper = mounted(widgetWith('true'), undefined, {}, repository)
    await flushPromises()
    expect(wrapper.find('.query-details').exists()).toBe(false)

    source = describingSource()
    listeners.forEach(listener => listener())
    await flushPromises()
    expect(wrapper.find('.query-details').exists()).toBe(true)

    wrapper.unmount()
    expect(listeners.size).toBe(0)
  })
})
