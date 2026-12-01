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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { identifier as CONNECTION_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.connection'
import {
  ConnectionImpl,
  DatasourceImpl,
  identifier as WORKSPACE,
  WorkspaceImpl,
} from 'org.eclipse.daanse.board.app.lib.model.workspace'
import Preview from '../Preview.vue'
import { forgetPaths, lastPathOf, rememberPath } from '../lastPaths'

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
function setUp(
  fetch: (config: { url: string }) => Promise<unknown>,
  live = true,
  /* The data sources of the workspace, given the connection under test. */
  datasources: (model: ConnectionImpl) => DatasourceImpl[] = () => [],
) {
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
  const workspace = new WorkspaceImpl()
  workspace.connections.add(model)
  for (const each of datasources(model)) workspace.datasources.add(each)
  const wrapper = mount(Preview, {
    props: { itemId: 'meteo' },
    global: {
      provide: {
        [CONNECTION_REPOSITORY]: repository,
        [WORKSPACE]: workspace,
      },
    },
  })
  return { wrapper, connection, model, workspace }
}

/** A data source as the workspace holds it. */
function source(connection: ConnectionImpl | undefined, config: Record<string, unknown>) {
  const made = new DatasourceImpl()
  made.uid = `ds-${Math.random().toString(36).slice(2)}`
  made.type = 'rest'
  if (connection) made.connection = connection
  made.config = config
  return made
}

const state = (wrapper: ReturnType<typeof mount>) => wrapper.find('[data-reach]').attributes('data-reach')

/** What "Abrufen" does. */
async function ask(wrapper: ReturnType<typeof mount>) {
  await wrapper.find('form').trigger('submit')
  await flushPromises()
}

beforeEach(() => {
  /* A session's memory; every test starts a session of its own. */
  forgetPaths()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('REST connection preview', () => {
  it('opens on what to do, without reading the bare base address', async () => {
    const { wrapper, connection } = setUp(async () => answer(404, '{"error":true}'))
    await flushPromises()

    /* A base answering 404 was the first thing a working connection showed. */
    expect(connection.fetch).not.toHaveBeenCalled()
    expect(wrapper.find('[data-reach]').exists()).toBe(false)
    const start = wrapper.find('[data-empty]')
    expect(start.text()).toContain('Preview.start')
    /* No path on this connection that may not exist: the example is on an
      address that is plainly not this one (#1161). */
    expect(start.find('[data-example]').exists()).toBe(true)
    expect(start.text()).not.toContain(BASE)
    expect(start.text()).not.toContain('users?limit=10')
  })

  it('offers the paths this connection\'s data sources read, and reads one on a click', async () => {
    const other = new ConnectionImpl()
    other.uid = 'elsewhere'
    const { wrapper, connection } = setUp(async () => answer(200, '{"ok":1}'), true, (model) => [
      source(model, { resourceUrl: PATH }),
      source(model, { resourceUrl: PATH }),
      source(other, { resourceUrl: 'not-here' }),
      /* Read through the id in its configuration, before a reference was set. */
      source(undefined, { connection: 'meteo', resourceUrl: 'archive' }),
    ])
    await flushPromises()

    const known = wrapper.findAll('[data-known] button').map((b) => b.text())
    expect(known).toEqual([PATH, 'archive'])
    expect(wrapper.find('[data-example]').exists()).toBe(false)

    await wrapper.findAll('[data-known] button')[1].trigger('click')
    await flushPromises()
    expect(connection.fetch).toHaveBeenCalledWith({ url: 'archive' })
    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('archive')
  })

  it('offers no example in the field, where it would look like a value', async () => {
    const { wrapper } = setUp(async () => answer(200, '{}'))
    await flushPromises()

    expect(wrapper.find('input').attributes('placeholder') ?? '').toBe('')
    expect(wrapper.html()).not.toContain('latitude')
  })

  it('reads the base address when asked with an empty path, and says that is normal', async () => {
    const { wrapper, connection } = setUp(async () => answer(404, '{"error":true,"reason":"Not Found"}'))
    await flushPromises()
    await ask(wrapper)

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

  it('shows the path last read again when it is opened again, and reads it', async () => {
    const reader = async ({ url }: { url: string }) => answer(200, `{"asked":"${url}"}`)
    const first = setUp(reader)
    await flushPromises()
    await first.wrapper.find('input').setValue(PATH)
    await ask(first.wrapper)
    first.wrapper.unmount()

    const again = setUp(reader)
    await flushPromises()

    expect((again.wrapper.find('input').element as HTMLInputElement).value).toBe(PATH)
    expect(again.connection.fetch).toHaveBeenCalledWith({ url: PATH })
    expect(again.wrapper.find('[data-empty]').exists()).toBe(false)
  })

  it('does not remember an empty path, so reopening does not read the bare base', async () => {
    const reader = async () => answer(404, '{}')
    const first = setUp(reader)
    await flushPromises()
    await ask(first.wrapper)
    first.wrapper.unmount()

    const again = setUp(reader)
    await flushPromises()

    expect(again.connection.fetch).not.toHaveBeenCalled()
    expect(again.wrapper.find('[data-empty]').exists()).toBe(true)
  })

  it('follows a change of connection without carrying over what it showed', async () => {
    rememberPath('other', 'items')
    const { wrapper, connection } = setUp(async ({ url }) => answer(200, `{"asked":"${url}"}`))
    await flushPromises()
    await wrapper.find('input').setValue(PATH)
    await ask(wrapper)
    expect(wrapper.find('.tree').exists()).toBe(true)

    await wrapper.setProps({ itemId: 'other' })
    await flushPromises()
    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('items')
    expect(connection.fetch).toHaveBeenLastCalledWith({ url: 'items' })

    await wrapper.setProps({ itemId: 'fresh' })
    await flushPromises()
    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('')
    expect(wrapper.find('[data-empty]').exists()).toBe(true)
    expect(wrapper.find('.tree').exists()).toBe(false)
  })

  it('remembers the path by connection, not one for all of them', () => {
    rememberPath('another', 'items')
    const { wrapper } = setUp(async () => answer(200, '{}'))

    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('')
  })

  it('shows an answer that is not JSON as the text it is', async () => {
    const { wrapper } = setUp(async () => answer(200, 'a;b\n1;2'))
    await flushPromises()
    await ask(wrapper)

    expect(wrapper.find('.tree').exists()).toBe(false)
    expect(wrapper.find('pre').text()).toBe('a;b\n1;2')
  })

  it('says unreachable, and shows no answer, where nothing came back', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const { wrapper } = setUp(() => Promise.reject(new TypeError('Failed to fetch')))
    await flushPromises()
    await ask(wrapper)

    expect(state(wrapper)).toBe('unreachable')
    expect(wrapper.find('.tree').exists()).toBe(false)
  })

  it('tells a CORS refusal apart from a server that is not there', async () => {
    /* The no-cors probe comes back: the server is there, only the headers are missing. */
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ type: 'opaque', status: 0 }))
    const { wrapper } = setUp(() => Promise.reject(new TypeError('Failed to fetch')))
    await flushPromises()
    await ask(wrapper)

    expect(state(wrapper)).toBe('cors')
    expect(wrapper.text()).toContain('Reach.corsWhy')
  })

  it('says so where the connection is not live yet, instead of asking', async () => {
    const { wrapper, connection } = setUp(async () => answer(200, '{}'), false)
    await flushPromises()
    await ask(wrapper)

    expect(connection.fetch).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Preview.notLive')
  })

  it('makes a data source on this connection of the path it shows', async () => {
    const { wrapper } = setUp(async () => answer(200, '{}'))
    await flushPromises()
    await wrapper.find('input').setValue(PATH)
    await ask(wrapper)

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
    await wrapper.find('form').trigger('submit')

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
    await ask(wrapper)
    expect(wrapper.text()).not.toContain('Preview.truncated')

    const longer = setUp(async () => answer(200, exact + 'y')).wrapper
    await flushPromises()
    await ask(longer)
    expect(longer.text()).toContain('Preview.truncated')
  })

  it('names the source after a path that holds a stray % as typed', async () => {
    const { wrapper } = setUp(async () => answer(200, '{}'))
    await flushPromises()
    await wrapper.find('input').setValue('rates/rate%')
    await ask(wrapper)

    const make = wrapper.findAll('button').find((b) => b.text().includes('Preview.createDatasource'))!
    await make.trigger('click')

    expect(wrapper.emitted('createDatasource')).toEqual([
      [{ type: 'rest', name: 'rate%', config: { resourceUrl: 'rates/rate%' } }],
    ])
  })

  describe('"Datenquelle daraus anlegen"', () => {
    const makeButton = (wrapper: ReturnType<typeof mount>) =>
      wrapper.findAll('button').find((b) => b.text().includes('Preview.createDatasource'))!

    it('is not offered before anything was read', async () => {
      const { wrapper } = setUp(async () => answer(200, '{}'))
      await flushPromises()
      await wrapper.find('input').setValue(PATH)

      expect(makeButton(wrapper).attributes('disabled')).toBeDefined()
      await makeButton(wrapper).trigger('click')
      expect(wrapper.emitted('createDatasource')).toBeUndefined()
    })

    it('is offered once the path in the field answered with data', async () => {
      const { wrapper } = setUp(async () => answer(200, '{}'))
      await flushPromises()
      await wrapper.find('input').setValue(PATH)
      await ask(wrapper)

      expect(makeButton(wrapper).attributes('disabled')).toBeUndefined()
    })

    it('is not offered for a path that answered 404', async () => {
      const { wrapper } = setUp(async () => answer(404, '{"error":true}'))
      await flushPromises()
      await wrapper.find('input').setValue('users?limit=10')
      await ask(wrapper)

      expect(makeButton(wrapper).attributes('disabled')).toBeDefined()
    })

    it('is withdrawn once the path is changed after the read', async () => {
      const { wrapper } = setUp(async () => answer(200, '{}'))
      await flushPromises()
      await wrapper.find('input').setValue(PATH)
      await ask(wrapper)
      await wrapper.find('input').setValue(PATH + '&daily=temperature_2m_max')

      expect(makeButton(wrapper).attributes('disabled')).toBeDefined()
    })
  })

  describe('the path last read', () => {
    it('is kept in this browser, so it is there after a reload', async () => {
      const { wrapper } = setUp(async () => answer(200, '{}'))
      await flushPromises()
      await wrapper.find('input').setValue(PATH)
      await ask(wrapper)

      expect(JSON.parse(localStorage.getItem('daanse.board.restPreviewPaths')!)).toEqual({ meteo: PATH })
    })

    it('is read back from what an earlier page left', async () => {
      /* What a reload leaves: storage, and no module state. */
      localStorage.setItem('daanse.board.restPreviewPaths', JSON.stringify({ meteo: PATH }))
      const { wrapper, connection } = setUp(async () => answer(200, '{}'))
      await flushPromises()

      expect((wrapper.find('input').element as HTMLInputElement).value).toBe(PATH)
      expect(connection.fetch).toHaveBeenCalledWith({ url: PATH })
    })

    it('starts empty where storage holds nothing usable or refuses', () => {
      localStorage.setItem('daanse.board.restPreviewPaths', 'not json')
      expect(lastPathOf('meteo')).toBeUndefined()

      const refusing = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('blocked')
      })
      expect(lastPathOf('meteo')).toBeUndefined()
      refusing.mockRestore()
    })
  })

  it('offers a path as soon as a data source on this connection reads it', async () => {
    const { wrapper, model, workspace } = setUp(async () => answer(200, '{}'))
    await flushPromises()
    expect(wrapper.find('[data-known]').exists()).toBe(false)

    workspace.datasources.add(source(model, { resourceUrl: 'archive' }))
    await flushPromises()

    expect(wrapper.findAll('[data-known] button').map((b) => b.text())).toEqual(['archive'])
  })

  describe('what is offered and kept, after a read', () => {
    const makeButton = (wrapper: ReturnType<typeof mount>) =>
      wrapper.findAll('button').find((b) => b.text().includes('Preview.createDatasource'))!

    it('does not keep a path that answered 404, so a reload does not read it again', async () => {
      const { wrapper } = setUp(async () => answer(404, '{"error":true}'))
      await flushPromises()
      await wrapper.find('input').setValue('users?limit=10')
      await ask(wrapper)

      expect(lastPathOf('meteo')).toBeUndefined()
    })

    it('keeps the path that worked last when a later one fails', async () => {
      const { wrapper } = setUp(async ({ url }) => (url === PATH ? answer(200, '{}') : answer(404, '')))
      await flushPromises()
      await wrapper.find('input').setValue(PATH)
      await ask(wrapper)
      await wrapper.find('input').setValue('nothing-here')
      await ask(wrapper)

      expect(lastPathOf('meteo')).toBe(PATH)
    })

    it('offers no data source for a 2xx answer with an empty body', async () => {
      const { wrapper } = setUp(async () => answer(204, ''))
      await flushPromises()
      await wrapper.find('input').setValue(PATH)
      await ask(wrapper)

      expect(makeButton(wrapper).attributes('disabled')).toBeDefined()
      expect(lastPathOf('meteo')).toBeUndefined()
    })

    it('offers no data source for the bare base address, even where it answers with data', async () => {
      const { wrapper } = setUp(async () => answer(200, '{"api":"v1"}'))
      await flushPromises()
      await ask(wrapper)

      expect(wrapper.find('.tree').exists()).toBe(true)
      expect(makeButton(wrapper).attributes('disabled')).toBeDefined()
      await makeButton(wrapper).trigger('click')
      expect(wrapper.emitted('createDatasource')).toBeUndefined()
    })
  })

  /* A server that answers 3714 datastreams in one document (#1517). */
  it('shows an excerpt of a large answer, with how much is left out', async () => {
    const { wrapper } = setUp(async () => answer(200, JSON.stringify({ value: Array.from({ length: 5000 }, (_, i) => ({ '@iot.id': i, name: `Datastream ${i}` })) })))
    await flushPromises()
    await wrapper.find('input').setValue('Datastreams')
    await ask(wrapper)

    const drawn = JSON.parse(wrapper.find('.tree').text())
    expect(drawn.value).toHaveLength(11)
    expect(drawn.value[10]).toBe('… and 4990 more')
  })
})
