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
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { identifier as CONNECTION_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.connection'
import { ConnectionImpl } from 'org.eclipse.daanse.board.app.lib.model.workspace'
import Preview from '../Preview.vue'

/* The tree draws itself with virtual scrolling, which jsdom has no room
  for; what matters here is which answer it was handed. */
vi.mock('vue-json-pretty', () => ({
  default: {
    name: 'VueJsonPretty',
    props: ['data', 'height', 'deep', 'virtual'],
    template: '<pre class="tree">{{ JSON.stringify(data) }}</pre>',
  },
}))

const BASE = 'https://api.open-meteo.com/v1/'
const PATH = 'forecast?latitude=50.93&longitude=11.59&current=temperature_2m'

function answer(status: number, body: string) {
  return { status, ok: status >= 200 && status < 300, text: async () => body }
}

/*
 * The connection the app holds, as the preview reads through it - not
 * fetch directly: what a data source on this connection would get is what
 * is shown.
 */
function setUp(fetch: (config: { url: string }) => Promise<unknown>, live = true) {
  /* The modelled connection the workspace holds, not a stand-in: what is
    under test includes that a saved address reaches the preview (#1093). */
  const model = new ConnectionImpl()
  model.uid = 'meteo'
  model.type = 'rest'
  model.config = { url: BASE }
  const connection = { fetch: vi.fn(fetch) }
  const repository = {
    getConnectionModel: () => model,
    getConnection: () => {
      if (!live) throw new Error('not live')
      return connection
    },
  }
  const wrapper = mount(Preview, {
    props: { itemId: 'meteo' },
    global: { provide: { [CONNECTION_REPOSITORY]: repository } },
  })
  return { wrapper, connection, model }
}

const state = (wrapper: ReturnType<typeof mount>) => wrapper.find('[data-reach]').attributes('data-reach')

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('REST connection preview', () => {
  it('opens by asking what the address itself answers', async () => {
    const { wrapper, connection } = setUp(async () => answer(404, '{"error":true,"reason":"Not Found"}'))
    await flushPromises()

    expect(connection.fetch).toHaveBeenCalledWith({ url: '' })
    /* A 404 on the base is an answer, and the answer is shown. */
    expect(state(wrapper)).toBe('answers')
    expect(wrapper.text()).toContain('Reach.answersWhy')
    expect(wrapper.find('.tree').text()).toContain('Not Found')
  })

  it('reads a path below the address and shows the answer as a tree', async () => {
    const { wrapper, connection } = setUp(async ({ url }) =>
      url ? answer(200, '{"current":{"temperature_2m":4.2}}') : answer(404, ''),
    )
    await flushPromises()

    await wrapper.find('input').setValue(PATH)
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(connection.fetch).toHaveBeenLastCalledWith({ url: PATH })
    expect(state(wrapper)).toBe('ok')
    expect(wrapper.text()).toContain('Reach.pathOk')
    expect(wrapper.find('.tree').text()).toContain('temperature_2m')
  })

  it('shows an answer that is not JSON as the text it is', async () => {
    const { wrapper } = setUp(async () => answer(200, 'a;b\n1;2'))
    await flushPromises()

    expect(wrapper.find('.tree').exists()).toBe(false)
    expect(wrapper.find('pre').text()).toBe('a;b\n1;2')
  })

  it('says unreachable, and shows no answer, where nothing came back', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const { wrapper } = setUp(() => Promise.reject(new TypeError('Failed to fetch')))
    await flushPromises()

    expect(state(wrapper)).toBe('unreachable')
    expect(wrapper.find('.tree').exists()).toBe(false)
  })

  it('tells a CORS refusal apart from a server that is not there', async () => {
    /* The no-cors probe comes back: the server is there, only the headers are missing. */
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ type: 'opaque', status: 0 }))
    const { wrapper } = setUp(() => Promise.reject(new TypeError('Failed to fetch')))
    await flushPromises()

    expect(state(wrapper)).toBe('cors')
    expect(wrapper.text()).toContain('Reach.corsWhy')
  })

  it('says so where the connection is not live yet, instead of asking', async () => {
    const { wrapper, connection } = setUp(async () => answer(200, '{}'), false)
    await flushPromises()

    expect(connection.fetch).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Preview.notLive')
  })

  it('makes a data source on this connection of the path it shows', async () => {
    const { wrapper } = setUp(async () => answer(200, '{}'))
    await flushPromises()
    await wrapper.find('input').setValue(PATH)

    const make = wrapper.findAll('button').find((b) => b.text().includes('Preview.createDatasource'))!
    await make.trigger('click')

    expect(wrapper.emitted('createDatasource')).toEqual([
      [{ type: 'rest', name: 'forecast', config: { resourceUrl: PATH } }],
    ])
  })

  it('shows the address saved in the settings, not the one it opened with', async () => {
    const { wrapper, model } = setUp(async () => answer(200, '{}'))
    await flushPromises()
    expect(wrapper.text()).toContain(BASE)

    /* What Save in the settings does: the configuration is replaced. */
    model.config = { url: 'https://api.brightsky.dev/' }
    await flushPromises()

    expect(wrapper.text()).toContain('https://api.brightsky.dev/')
  })

  it('stops waiting after its deadline, without ending a request others may share', async () => {
    vi.useFakeTimers()
    const { wrapper, connection } = setUp(() => new Promise(() => undefined))
    await flushPromises()

    /* No signal handed over: the connection shares a GET in flight between callers. */
    expect(connection.fetch.mock.calls[0]).toHaveLength(1)

    await vi.advanceTimersByTimeAsync(30000)
    await flushPromises()
    expect(state(wrapper)).toBe('timeout')
  })

  it('calls a text cut only where it was cut', async () => {
    const exact = 'x'.repeat(50000)
    const { wrapper } = setUp(async () => answer(200, exact))
    await flushPromises()
    expect(wrapper.text()).not.toContain('Preview.truncated')

    const longer = setUp(async () => answer(200, exact + 'y')).wrapper
    await flushPromises()
    expect(longer.text()).toContain('Preview.truncated')
  })

  it('names the source after a path that holds a stray % as typed', async () => {
    const { wrapper } = setUp(async () => answer(200, '{}'))
    await flushPromises()
    await wrapper.find('input').setValue('rates/rate%')

    const make = wrapper.findAll('button').find((b) => b.text().includes('Preview.createDatasource'))!
    await make.trigger('click')

    expect(wrapper.emitted('createDatasource')).toEqual([
      [{ type: 'rest', name: 'rate%', config: { resourceUrl: 'rates/rate%' } }],
    ])
  })
})
