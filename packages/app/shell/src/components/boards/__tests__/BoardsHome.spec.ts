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
import {
  identifier as WORKSPACE,
  WorkspaceImpl,
  BoardImpl,
  ConnectionImpl,
  DatasourceImpl,
} from 'org.eclipse.daanse.board.app.lib.model.workspace'
import {
  identifier as RepoManagerId,
  type Repository,
} from 'org.eclipse.daanse.board.app.lib.api.persistence'
import BoardsHome from '../BoardsHome.vue'
import NewBoardDialog from '../NewBoardDialog.vue'
import { useWorkspaceOrigin } from '../../../composables/useWorkspaceFile'
import { startTracking, stopTracking, useUnsavedChanges } from '../../../composables/unsavedChanges'
import { useStorageDialog } from '../../../composables/useStorageDialog'
import en from '../../../i18n/en.json'

const push = vi.fn()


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

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {} }),
  useRouter: () => ({ push }),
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

/*
 * A workspace as a stored state leaves it: a board, whatever connections
 * and sources came with it, and - for an exploration state - no pages.
 */
function setUp({
  connections = 0,
  datasources = 0,
  pages = [] as string[],
  board = true,
  places = true,
} = {}) {
  const workspace = new WorkspaceImpl()
  if (board) {
    const held = new BoardImpl()
    held.id = 'b1'
    held.name = 'Sparky'
    workspace.board = held
  }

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

  /* One place that can be written to, unless the case is a build with none. */
  const written: Array<Record<string, unknown>> = []
  const updated: Array<Record<string, unknown>> = []
  const place = {
    uri: 'file:///states',
    name: 'Browser',
    create: async (entry: Record<string, unknown>) => {
      written.push(entry)
    },
    /* The state the open board came from, for saving it in place. */
    getEntityByUri: async (uri: URL) => ({ name: 'Sparky', uri, data: '{}' }),
    update: async (entry: Record<string, unknown>) => {
      updated.push(entry)
    },
  } as unknown as Repository

  const registered: Array<Record<string, unknown>> = []
  const pageRepo = {
    getAllPageIds: () => pages,
    registerPage: (page: Record<string, unknown>) => {
      registered.push(page)
      /* What the registry does: a page needs a board, so one appears. */
      if (!workspace.board) {
        const made = new BoardImpl()
        made.id = 'made'
        workspace.board = made
      }
    },
    getPage: (id: string) => ({
      id,
      name: id,
      layout: { toArray: () => [] },
      widgets: { toArray: () => [] },
    }),
    getDefaultPage: () => undefined,
  }

  const wrapper = mount(BoardsHome, {
    props: { pageRepo, layoutRepo: {} },
    global: {
      provide: {
        ...withoutServices,
        [WORKSPACE]: workspace,
        [RepoManagerId]: {
          getAvailableReposetories: async () => (places ? [place] : []),
        },
        i18n: translator,
      },
      stubs: { BoardFloorplan: true },
    },
    attachTo: document.body,
  })
  return { wrapper, workspace, written, updated, registered }
}

/** The dialog teleports to the body, so it is read from there. */
const inDialog = (selector: string) => document.body.querySelector(selector)

describe('the board overview', () => {
  it('shows the open board, and that is what decides - not whether it has pages', async () => {
    const { wrapper } = setUp({ connections: 3, datasources: 1 })
    await flushPromises()

    const text = wrapper.text()
    expect(text).toContain('Sparky')
    /* The screen for "nothing open", which this is not. */
    expect(text).not.toContain(en.Boards.empty.title)
  })

  it('counts what the board holds, not only what lies on its pages', async () => {
    const { wrapper } = setUp({ connections: 3, datasources: 1 })
    await flushPromises()

    const text = wrapper.text()
    expect(text).toContain('3 connections')
    expect(text).toContain('1 sources')
  })

  it('offers only the way to open one when no board is open', async () => {
    const { wrapper } = setUp({ board: false })
    await flushPromises()

    expect(wrapper.text()).toContain(en.Boards.empty.title)
    const labels = wrapper.findAll('button').map((b) => b.text())
    expect(labels).toContain(en.Boards.empty.openStored)
  })

  it("opens the board at its own address, pages or not", async () => {
    const { wrapper } = setUp({ connections: 2 })
    await flushPromises()

    const open = wrapper.findAll('button').find((b) => b.text() === en.Boards.open.action)
    expect(open).toBeDefined()
    await open!.trigger('click')

    /* It used to need a page id it did not have, and fall through silently. */
    expect(push).toHaveBeenCalledWith('/board/b1')
  })

  it('opens a board that has pages at the same address', async () => {
    const { wrapper } = setUp({ pages: ['p1'] })
    await flushPromises()

    const open = wrapper.findAll('button').find((b) => b.text() === en.Boards.open.action)
    await open!.trigger('click')

    expect(push).toHaveBeenCalledWith('/board/b1')
  })

  it('treats a board with connections and no pages as open all the same', async () => {
    const { wrapper } = setUp({ connections: 2 })
    await flushPromises()

    expect(wrapper.text()).not.toContain(en.Boards.empty.title)
    expect(wrapper.text()).toContain('Sparky')
  })
})


/*
 * Making a board.
 *
 * Both decisions - what it is called, where it is kept - used to be made
 * later or never: the name never, the place at the first save, which is
 * where a dialog had no business being (#1174).
 */
describe('making a board', () => {
  it('asks before it makes anything', async () => {
    const { wrapper, registered } = setUp({ board: false })
    await flushPromises()

    const create = wrapper
      .findAll('button')
      .find((each) => each.text() === en.Boards.empty.create)
    await create!.trigger('click')
    await flushPromises()

    expect(registered).toHaveLength(0)
    expect(inDialog('[role="dialog"]')).toBeTruthy()
  })

  it('names the board and writes it where it was told', async () => {
    const { wrapper, workspace, written } = setUp({ board: false })
    await flushPromises()

    useWorkspaceOrigin().value = undefined
    /* Through the dialog, which is how a person reaches it. */
    wrapper.findComponent(NewBoardDialog).vm.$emit('create', 'Caradog', {
      uri: 'file:///states',
      name: 'Browser',
      create: async (entry: Record<string, unknown>) => {
        written.push(entry)
      },
    } as unknown as Repository)
    await flushPromises()

    expect(workspace.board!.name).toBe('Caradog')
    expect(written).toHaveLength(1)
    expect(String(written[0].uri)).toBe('file:///Caradog.json')

    /* And now there is somewhere for every later save to go. */
    expect(useWorkspaceOrigin().value?.name).toBe('Caradog')
  })

  /* A board that cannot be kept anywhere is still a board. */
  it('makes the board even where nothing can be written to', async () => {
    const { wrapper, workspace, written } = setUp({ board: false, places: false })
    await flushPromises()

    useWorkspaceOrigin().value = undefined
    wrapper.findComponent(NewBoardDialog).vm.$emit('create', 'Caradog', undefined)
    await flushPromises()

    expect(workspace.board!.name).toBe('Caradog')
    expect(written).toHaveLength(0)
    expect(useWorkspaceOrigin().value).toBeUndefined()
  })

  /*
   * A new board opened on an empty page in edit mode, with a palette of
   * widgets and nothing for them to read (#1455). It is made without a
   * page now, and opens on its overview, which says what to do first.
   */
  it('makes the board without a page and opens it on its overview', async () => {
    const { wrapper, workspace, registered } = setUp({ board: false })
    await flushPromises()
    push.mockClear()

    wrapper.findComponent(NewBoardDialog).vm.$emit('create', 'Caradog', undefined)
    await flushPromises()

    const board = workspace.board!
    expect(board.id).toBeTruthy()
    expect(board.pages.size()).toBe(0)
    expect(registered).toHaveLength(0)
    expect(push).toHaveBeenCalledWith(`/board/${board.id}`)
  })
})

/*
 * A new board while one is open (#1435). Nothing offered one: the start
 * page showed "Board anlegen" only where no board was open.
 */
describe('a new board while one is open', () => {
  afterEach(() => {
    stopTracking()
    useStorageDialog().hide()
    useWorkspaceOrigin().value = undefined
  })

  /* Read off the component: dialogs of earlier cases stay in the body. */
  const naming = (wrapper: ReturnType<typeof setUp>['wrapper']) =>
    wrapper.findComponent(NewBoardDialog).props('open') as boolean
  const newBoard = (wrapper: ReturnType<typeof setUp>['wrapper']) =>
    wrapper.findAll('button').find((each) => each.text() === en.Boards.new.action)
  const inConfirm = (wrapper: ReturnType<typeof setUp>['wrapper'], label: string) =>
    wrapper.findAll('.confirm button').find((each) => each.text() === label)

  /* Open, tracked, and changed since it was last stored. */
  function withUnsavedWork(workspace: WorkspaceImpl) {
    startTracking(workspace)
    workspace.board!.name = 'Sparky, changed'
    expect(useUnsavedChanges()!.dirty).toBe(true)
  }

  it('is offered beside the open board', async () => {
    const { wrapper } = setUp({ connections: 1 })
    await flushPromises()

    expect(wrapper.text()).toContain('Sparky')
    expect(newBoard(wrapper)).toBeDefined()
  })

  it('asks for the name straight away when everything is stored', async () => {
    const { wrapper, workspace } = setUp({ connections: 1 })
    startTracking(workspace)
    await flushPromises()

    await newBoard(wrapper)!.trigger('click')
    await flushPromises()

    expect(wrapper.find('.confirm').exists()).toBe(false)
    expect(naming(wrapper)).toBe(true)
  })

  it('asks first when the open board has unsaved work - store, discard, or not at all', async () => {
    const { wrapper, workspace } = setUp({ connections: 1 })
    withUnsavedWork(workspace)
    await flushPromises()

    await newBoard(wrapper)!.trigger('click')

    const labels = wrapper.findAll('.confirm button').map((each) => each.text())
    expect(labels).toEqual(['common:Action.save', en.Boards.new.discard, 'common:Action.cancel'])
    /* Asked, and nothing named or replaced yet. */
    expect(naming(wrapper)).toBe(false)
    expect(workspace.board!.id).toBe('b1')
  })

  it('keeps everything as it was when cancelled', async () => {
    const { wrapper, workspace } = setUp({ connections: 1 })
    withUnsavedWork(workspace)
    await flushPromises()

    await newBoard(wrapper)!.trigger('click')
    await inConfirm(wrapper, 'common:Action.cancel')!.trigger('click')

    expect(wrapper.find('.confirm').exists()).toBe(false)
    expect(naming(wrapper)).toBe(false)
    expect(workspace.board!.id).toBe('b1')
    expect(workspace.connections.size()).toBe(1)
  })

  /*
   * A workspace holds one board, and what lies beside it - connections,
   * sources, variables - is that board's. The new board starts from an
   * empty state, not with the old one's connections under a new name.
   */
  it('replaces the open board with an empty one once the work is discarded', async () => {
    const { wrapper, workspace } = setUp({ connections: 2, datasources: 1 })
    withUnsavedWork(workspace)
    useWorkspaceOrigin().value = {
      placeUri: 'file:///states',
      entryUri: 'file:///Sparky.json',
      name: 'Sparky',
    }
    await flushPromises()
    push.mockClear()

    await newBoard(wrapper)!.trigger('click')
    await inConfirm(wrapper, en.Boards.new.discard)!.trigger('click')
    await flushPromises()
    expect(naming(wrapper)).toBe(true)

    wrapper.findComponent(NewBoardDialog).vm.$emit('create', 'Caradog', undefined)
    await flushPromises()

    const board = workspace.board!
    expect(board.id).not.toBe('b1')
    expect(board.name).toBe('Caradog')
    expect(board.pages.size()).toBe(0)
    expect(workspace.connections.size()).toBe(0)
    expect(workspace.datasources.size()).toBe(0)
    /* The old board's place is not the new one's. */
    expect(useWorkspaceOrigin().value).toBeUndefined()
    expect(push).toHaveBeenCalledWith(`/board/${board.id}`)
  })

  /* The start page is about the board that is open now. */
  it('shows the new board on the start page once it has replaced the old one', async () => {
    const { wrapper, workspace } = setUp({ connections: 1 })
    startTracking(workspace)
    await flushPromises()

    await newBoard(wrapper)!.trigger('click')
    wrapper.findComponent(NewBoardDialog).vm.$emit('create', 'Caradog', undefined)
    await flushPromises()

    expect(wrapper.find('.single__name').text()).toBe('Caradog')
    expect(wrapper.text()).not.toContain('Sparky')
    expect(wrapper.text()).toContain('0 connections')
  })

  /*
   * Whether the new board is unsaved is whether it is stored: written to
   * a place at once, it is clean; made nowhere, it is work not kept yet.
   */
  it('is clean once written to the place it was made in', async () => {
    const { wrapper, workspace, written } = setUp({ connections: 1 })
    startTracking(workspace)
    await flushPromises()

    await newBoard(wrapper)!.trigger('click')
    wrapper.findComponent(NewBoardDialog).vm.$emit('create', 'Caradog', {
      uri: 'file:///states',
      name: 'Browser',
      create: async (entry: Record<string, unknown>) => {
        written.push(entry)
      },
    } as unknown as Repository)
    await flushPromises()

    expect(written).toHaveLength(1)
    expect(useWorkspaceOrigin().value?.name).toBe('Caradog')
    expect(useUnsavedChanges()!.dirty).toBe(false)
  })

  it('counts as unsaved when it was made without a place', async () => {
    const { wrapper, workspace } = setUp({ connections: 1, places: false })
    startTracking(workspace)
    await flushPromises()

    await newBoard(wrapper)!.trigger('click')
    wrapper.findComponent(NewBoardDialog).vm.$emit('create', 'Caradog', undefined)
    await flushPromises()

    expect(useWorkspaceOrigin().value).toBeUndefined()
    expect(useUnsavedChanges()!.dirty).toBe(true)
  })

  it('stores the open board where it came from, then asks for the new one', async () => {
    const { wrapper, workspace, updated } = setUp({ connections: 1 })
    withUnsavedWork(workspace)
    useWorkspaceOrigin().value = {
      placeUri: 'file:///states',
      entryUri: 'file:///Sparky.json',
      name: 'Sparky',
    }
    await flushPromises()

    await newBoard(wrapper)!.trigger('click')
    await inConfirm(wrapper, 'common:Action.save')!.trigger('click')
    await flushPromises()

    expect(updated).toHaveLength(1)
    expect(String(updated[0].data)).toContain('Sparky, changed')
    expect(useUnsavedChanges()!.dirty).toBe(false)
    expect(naming(wrapper)).toBe(true)
  })

  /* Nowhere to write it yet: where to is asked, and the new board waits. */
  it('asks where to store a board that has no place yet, and makes nothing meanwhile', async () => {
    const { wrapper, workspace } = setUp({ connections: 1 })
    withUnsavedWork(workspace)
    await flushPromises()

    await newBoard(wrapper)!.trigger('click')
    await inConfirm(wrapper, 'common:Action.save')!.trigger('click')
    await flushPromises()

    expect(useStorageDialog().open.value).toBe(true)
    expect(naming(wrapper)).toBe(false)
    expect(workspace.board!.id).toBe('b1')
  })
})
