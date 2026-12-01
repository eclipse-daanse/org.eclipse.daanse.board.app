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
import {
  identifier as WORKSPACE,
  WorkspaceImpl,
  BoardImpl,
  ConnectionImpl,
  DatasourceImpl,
  PageImpl,
} from 'org.eclipse.daanse.board.app.lib.model.workspace'
import { identifier as PageIdentifier } from 'org.eclipse.daanse.board.app.lib.api.page'
import { identifier as ConnectionRepositoryId } from 'org.eclipse.daanse.board.app.lib.api.connection'
import { identifier as DatasourceRepositoryId } from 'org.eclipse.daanse.board.app.lib.api.datasource'
import OpenBoard from '../OpenBoard.vue'
import { useStorageDialog } from '../../composables/useStorageDialog'
import { useFromUrl } from '@/composables/useFromUrl'
import { useNewConnection } from '../../composables/useNewConnection'
import en from '../../i18n/en.json'

/*
 * The services useWorkspaceFile asks for and goes on without - each is
 * used through ?. there. The shell provides them from the service
 * registry; left out here, each mount logged one Vue warning per service,
 * with the workspace printed in full (#1404). Provided as absent, which is
 * what the board is opened with in this test.
 */
const withoutServices = Object.fromEntries(
  [
    'ConnectionRepository',
    'DatasourceRepository',
    'VariableRepository',
    'VariableWrapperFactory',
    'EventManager',
    'RepositoryRegistry',
  ].map((service) => [Symbol.for(service), undefined]),
)

const replace = vi.fn()
const push = vi.fn()
let params: Record<string, string> = {}

/* resolve() answers for the areas this shell always has. /events is
  contributed by a module and absent here, which is the case the screen
  has to handle; /configuration is the variables screen, which is not
  and must therefore be reachable. */
const KNOWN = ['/board/b1/pages', '/board/b1/data', '/configuration']

vi.mock('vue-router', () => ({
  useRoute: () => ({ params }),
  useRouter: () => ({
    push,
    replace,
    resolve: (path: string) => ({ matched: KNOWN.includes(path) ? [{}] : [] }),
  }),
}))

const translator = {
  language: 'en',
  t: (key: string, options?: Record<string, unknown>) => {
    const text = key
      .replace(/^shell:/, '')
      .split('.')
      .reduce<any>((held, step) => held?.[step], en)
    if (typeof text !== 'string') return key
    return Object.entries(options ?? {}).reduce(
      (filled, [name, value]) => filled.split(`{{${name}}}`).join(String(value)),
      text,
    )
  },
}

const STORED = {
  eClass: 'http://org.eclipse.daanse.board.app.lib.model.workspace#//Workspace',
  connections: [
    {
      eClass: 'http://org.eclipse.daanse.board.app.lib.model.workspace#//Connection',
      uid: 'c1',
      name: 'govdata',
      type: 'rest',
    },
  ],
}

/* Who follows the connection types registered - a bundle may activate late. */
let registrationListeners: (() => void)[] = []

function setUp({
  open = 'b1',
  asked = 'b1',
  connections = 1,
  pages = 0,
  datasources = 0,
  repositories = false,
  fromUrl = false,
} = {}) {
  params = asked ? { boardid: asked } : {}
  const workspace = new WorkspaceImpl()
  if (open) {
    const board = new BoardImpl()
    board.id = open
    board.name = 'Sparky'
    workspace.board = board
    for (let at = 0; at < connections; at++) {
      const connection = new ConnectionImpl()
      connection.uid = `c${at}`
      workspace.connections.add(connection)
    }
    for (let at = 0; at < datasources; at++) {
      const source = new DatasourceImpl()
      source.uid = `d${at}`
      workspace.datasources.add(source)
    }
    for (let at = 0; at < pages; at++) {
      const page = new PageImpl()
      page.id = `p${at}`
      page.name = `Page ${at}`
      board.pages.push(page)
    }
  }

  /* What the registry does with a page it is given: the board holds it. */
  const registered: Array<Record<string, unknown>> = []
  const pageRepo = {
    registerPage: (page: Record<string, unknown>) => {
      registered.push(page)
      const made = new PageImpl()
      made.id = page.id as string
      made.name = page.name as string
      workspace.board!.pages.push(made)
      return made
    },
  }

  const registeredConnections: string[] = fromUrl ? ['rest'] : []

  /* What the repositories do with a new connection or source: the
    workspace holds it. The live objects are not under test here. */
  const services = repositories
    ? {
        [ConnectionRepositoryId]: {
          createConnection: (type: string) => {
            const made = new ConnectionImpl()
            made.uid = `made-c${workspace.connections.size()}`
            made.type = type
            workspace.connections.add(made)
            return made
          },
          saveConnection: () => {},
          /* A connection type that offers "Create from URL" (#1502). */
          /* A fresh list on each read, like the real repository's getter. */
          get registeredConnections() {
            return [...registeredConnections]
          },
          getConnectionIdentifiers: (type: string) =>
            type === 'rest' ? { FromUrl: Symbol.for('OpenBoardSpecFromUrl') } : {},
          resolveIdentifier: () => ({ render: () => null }),
          onChange: (listener: () => void) => {
            registrationListeners.push(listener)
            return () => {}
          },
        },
        [DatasourceRepositoryId]: {
          createDatasource: (type: string) => {
            const made = new DatasourceImpl()
            made.uid = `made-d${workspace.datasources.size()}`
            made.type = type
            workspace.datasources.add(made)
            return made
          },
          saveDatasource: () => {},
        },
      }
    : {}

  const wrapper = mount(OpenBoard, {
    global: {
      provide: {
        ...withoutServices,
        ...services,
        [WORKSPACE]: workspace,
        [PageIdentifier]: pageRepo,
        i18n: translator,
      },
      stubs: { BoardFloorplan: true },
    },
  })
  return { wrapper, workspace, registered, registeredConnections }
}

beforeEach(() => {
  registrationListeners = []
  replace.mockClear()
  push.mockClear()
  useStorageDialog().hide()
  useNewConnection().open.value = false
  useFromUrl().open.value = false
  localStorage.clear()
})

afterEach(() => localStorage.clear())

describe('the open board', () => {
  it('shows the board the address names', async () => {
    const { wrapper } = setUp()
    await flushPromises()

    expect(wrapper.text()).toContain('Sparky')
    expect(replace).not.toHaveBeenCalled()
  })

  it('is a screen in its own right for a board with no pages', async () => {
    const { wrapper } = setUp()
    await flushPromises()

    /* The figures, which is what such a board has instead of pages. */
    const figures = wrapper.findAll('.figure').map((each) => each.text())
    expect(figures.some((each) => each.includes(en.Board.figure.connections))).toBe(true)
    expect(wrapper.text()).toContain(en.Board.noPages.text)
  })

  it('names what it holds rather than only counting it', async () => {
    const { wrapper } = setUp({ connections: 2 })
    await flushPromises()

    const named = wrapper.findAll('.holds__name').map((each) => each.text())
    expect(named).toHaveLength(2)
  })

  it('finds the board again after a reload, from what this browser kept', async () => {
    localStorage.setItem(
      'daanse.board.lastOpened',
      JSON.stringify({ boardId: 'b9', name: 'Sparky', data: STORED }),
    )

    const { workspace } = setUp({ open: '', asked: 'b9' })
    await flushPromises()

    expect(replace).not.toHaveBeenCalled()
    expect(workspace.connections.toArray()).toHaveLength(1)
  })

  it('follows a named connection to it, rather than only naming it', async () => {
    const { wrapper } = setUp({ connections: 2 })
    await flushPromises()

    await wrapper.findAll('.holds__item')[0].trigger('click')

    expect(push).toHaveBeenCalledWith({
      path: '/board/b1/data',
      query: { select: 'c0', kind: 'Connection' },
    })
  })

  it('leads a figure to the area it counts', async () => {
    const { wrapper } = setUp({ connections: 1 })
    await flushPromises()

    const pages = wrapper.findAll('.figure--link').find((each) => each.text().includes('Pages'))
    await pages!.trigger('click')

    expect(push).toHaveBeenCalledWith('/board/b1/pages')
  })

  it('leaves a figure whose area this shell does not have as a figure', async () => {
    const { wrapper } = setUp({ connections: 1 })
    await flushPromises()

    /* Events come with a module; without it there is nowhere to go. */
    const asLink = wrapper.findAll('.figure--link').map((each) => each.text())
    expect(asLink.some((each) => each.includes(en.Board.figure.events))).toBe(false)
    expect(wrapper.text()).toContain(en.Board.figure.events)
  })

  /*
   * The variables tile pointed at /variables, which is registered
   * nowhere - so the guard above hid a misspelt path and the tile was
   * never a button. The screen is /configuration.
   */
  it('reaches the variables screen at the address it actually has', async () => {
    const { wrapper } = setUp({ connections: 1 })
    await flushPromises()

    const variables = wrapper
      .findAll('.figure--link')
      .find((each) => each.text().includes(en.Board.figure.variables))
    expect(variables).toBeDefined()

    await variables!.trigger('click')
    expect(push).toHaveBeenCalledWith('/configuration')
  })

  /* ------------------------------------------------------- the name */

  it('names the board, and lets the name be changed where it is shown', async () => {
    const { wrapper, workspace } = setUp()
    await flushPromises()

    await wrapper.find('.head__name--button').trigger('click')
    const field = wrapper.find('input.head__name--editing')
    expect((field.element as HTMLInputElement).value).toBe('Sparky')

    await field.setValue('Caradog')
    await field.trigger('keydown.enter')

    expect(workspace.board!.name).toBe('Caradog')
    expect(wrapper.find('.head__name--button').text()).toBe('Caradog')
  })

  it('keeps the name it had when the change is abandoned', async () => {
    const { wrapper, workspace } = setUp()
    await flushPromises()

    await wrapper.find('.head__name--button').trigger('click')
    await wrapper.find('input.head__name--editing').setValue('Nonsense')
    await wrapper.find('input.head__name--editing').trigger('keydown.esc')

    expect(workspace.board!.name).toBe('Sparky')
  })

  /* An empty name is not a name - the board would lose the one it had. */
  it('refuses an empty name', async () => {
    const { wrapper, workspace } = setUp()
    await flushPromises()

    await wrapper.find('.head__name--button').trigger('click')
    await wrapper.find('input.head__name--editing').setValue('   ')
    await wrapper.find('input.head__name--editing').trigger('keydown.enter')

    expect(workspace.board!.name).toBe('Sparky')
  })

  /* ---------------------------------------------------- keeping it */

  /*
   * Keeping the board and the way into its pages moved to the topbar,
   * where they are on every one of the board's screens. This one holds
   * the board's name and what it holds, and nothing one presses twice.
   */
  it('leaves acting on the board to the topbar', async () => {
    const { wrapper } = setUp()
    await flushPromises()

    expect(wrapper.find('.head__actions').exists()).toBe(false)
    expect(wrapper.find('.head__name--button').text()).toBe('Sparky')
  })

  it('sends a link to a board this browser never opened to the launcher', async () => {
    setUp({ open: '', asked: 'b9' })
    await flushPromises()

    expect(replace).toHaveBeenCalledWith('/')
  })

  it('sends an address naming another board to the launcher', async () => {
    setUp({ open: 'b1', asked: 'b2' })
    await flushPromises()

    expect(replace).toHaveBeenCalledWith('/')
  })

  /* ---------------------------------------------------- first steps */

  /*
   * A new board opens here (#1455), and holds nothing: no page, no
   * connection. The screen says what to do first, as actions.
   */
  it('offers the first steps on a board that holds nothing yet', async () => {
    const { wrapper } = setUp({ connections: 0 })
    await flushPromises()

    expect(wrapper.find('.start').exists()).toBe(true)
    expect(wrapper.text()).toContain(en.Board.start.heading)
    expect(wrapper.text()).toContain(en.Board.start.text)
    const labels = wrapper.findAll('.start button').map((each) => each.text())
    expect(labels).toEqual([en.Tree.newConnection, en.Board.start.page])
    /* Nothing to read from yet: the connection comes first. */
    expect(wrapper.find('.start .btn--primary').text()).toBe(en.Tree.newConnection)
  })

  it('goes to the data screen with the connection dialog asked for', async () => {
    const { wrapper } = setUp({ connections: 0 })
    await flushPromises()

    const create = wrapper.findAll('.start button').find((b) => b.text() === en.Tree.newConnection)
    await create!.trigger('click')

    expect(useNewConnection().open.value).toBe(true)
    expect(push).toHaveBeenCalledWith('/board/b1/data')
  })

  it('offers creating from a URL where a connection type brings the form, and goes to the data screen for it', async () => {
    const { wrapper } = setUp({ connections: 0, repositories: true, fromUrl: true })
    await flushPromises()

    const labels = wrapper.findAll('.start button').map((each) => each.text())
    expect(labels).toContain(en.Tree.fromUrl)
    /* The connection stays the first step; this is the shortcut beside it. */
    expect(wrapper.find('.start .btn--primary').text()).toBe(en.Tree.newConnection)

    await wrapper.find('.start [data-from-url]').trigger('click')
    expect(useFromUrl().open.value).toBe(true)
    expect(push).toHaveBeenCalledWith('/board/b1/data')
  })

  it('does not offer creating from a URL where no connection type can', async () => {
    const { wrapper } = setUp({ connections: 0, repositories: true })
    await flushPromises()

    expect(wrapper.find('.start [data-from-url]').exists()).toBe(false)
  })

  it('offers creating from a URL once a connection type that can registers after the page mounted', async () => {
    const { wrapper, registeredConnections } = setUp({ connections: 0, repositories: true })
    await flushPromises()
    expect(wrapper.find('.start [data-from-url]').exists()).toBe(false)

    registeredConnections.push('rest')
    for (const listener of registrationListeners) listener()
    await flushPromises()

    expect(wrapper.find('.start [data-from-url]').exists()).toBe(true)
  })

  it('makes a page and opens it to be built', async () => {
    const { wrapper, workspace, registered } = setUp({ connections: 0 })
    await flushPromises()

    const create = wrapper.findAll('.start button').find((b) => b.text() === en.Board.start.page)
    await create!.trigger('click')

    expect(registered).toHaveLength(1)
    const id = registered[0].id as string
    expect(workspace.board!.pages.size()).toBe(1)
    expect(push).toHaveBeenCalledWith(`/board/b1/pages/${id}/edit`)
    await flushPromises()
    expect(wrapper.find('.start').exists()).toBe(false)
  })

  /* A source is something to read from too, connection or not. */
  it('puts the page first on a board that has a data source and no page', async () => {
    const { wrapper } = setUp({ connections: 0, datasources: 1 })
    await flushPromises()

    expect(wrapper.find('.start').exists()).toBe(true)
    expect(wrapper.text()).not.toContain(en.Board.start.heading)
    expect(wrapper.find('.start .btn--primary').text()).toBe(en.Board.start.page)
  })

  /* Explored from, not laid out yet: the page is the next step. */
  it('puts the page first on a board that has connections and no page', async () => {
    const { wrapper } = setUp({ connections: 2 })
    await flushPromises()

    expect(wrapper.find('.start').exists()).toBe(true)
    expect(wrapper.text()).not.toContain(en.Board.start.heading)
    expect(wrapper.text()).toContain(en.Board.noPages.text)
    expect(wrapper.find('.start .btn--primary').text()).toBe(en.Board.start.page)
  })

  it('leaves the overview of a board with pages as it was', async () => {
    const { wrapper } = setUp({ connections: 0, pages: 1 })
    await flushPromises()

    expect(wrapper.find('.start').exists()).toBe(false)
    expect(wrapper.text()).not.toContain(en.Tree.newConnection)
  })

  /* Read off the model as it changes, without a reload. */
  it('follows what the board comes to hold', async () => {
    const { wrapper, workspace } = setUp({ connections: 0 })
    await flushPromises()
    expect(wrapper.find('.start .btn--primary').text()).toBe(en.Tree.newConnection)

    const connection = new ConnectionImpl()
    connection.uid = 'c9'
    workspace.connections.add(connection)
    await flushPromises()
    expect(wrapper.find('.start .btn--primary').text()).toBe(en.Board.start.page)

    const page = new PageImpl()
    page.id = 'p9'
    workspace.board!.pages.push(page)
    await flushPromises()
    expect(wrapper.find('.start').exists()).toBe(false)
  })

  /* ------------------------------------------------- the example (#1451) */

  it('offers the example beside the first connection', async () => {
    const { wrapper } = setUp({ connections: 0, repositories: true })
    await flushPromises()

    const labels = wrapper.findAll('.start button').map((each) => each.text())
    expect(labels).toEqual([en.Tree.newConnection, en.Board.start.page, en.Board.start.example])
  })

  it('makes the example under its own names and shows its data', async () => {
    const { wrapper, workspace } = setUp({ connections: 0, repositories: true })
    await flushPromises()

    const example = wrapper
      .findAll('.start button')
      .find((each) => each.text() === en.Board.start.example)
    await example!.trigger('click')

    const [connection] = workspace.connections.toArray()
    const [source] = workspace.datasources.toArray()
    expect(connection.name).toBe(en.Board.example.connection)
    expect(source.name).toBe(en.Board.example.source)
    expect(source.connection).toBe(connection)
    expect(push).toHaveBeenCalledWith({
      path: '/board/b1/data',
      query: { select: source.uid, kind: 'DataSource' },
    })

    /* Something to read from is there now: the example is not offered twice. */
    await flushPromises()
    const labels = wrapper.findAll('.start button').map((each) => each.text())
    expect(labels).not.toContain(en.Board.start.example)
    expect(wrapper.find('.start').exists()).toBe(true)
  })

  /* Something to read from is there; the example is not offered twice. */
  it('does not offer the example once there is a connection', async () => {
    const { wrapper } = setUp({ connections: 1, repositories: true })
    await flushPromises()

    const labels = wrapper.findAll('.start button').map((each) => each.text())
    expect(labels).not.toContain(en.Board.start.example)
  })
})
