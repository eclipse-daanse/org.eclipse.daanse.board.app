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

/*
 * A board made into a place is kept there (#1468).
 *
 * Making a board writes it to the place chosen for it; what is done to it
 * afterwards is in the stored entry only once it is saved, and until then
 * the app says so - also after a reload, which brings back the work from
 * what this browser remembered, not from the place.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import {
  identifier as WORKSPACE,
  WorkspaceImpl,
  BoardImpl,
  ConnectionImpl,
} from 'org.eclipse.daanse.board.app.lib.model.workspace'
import {
  identifier as REPOSITORY_REGISTRY,
  entryNameOf,
  type Entity,
} from 'org.eclipse.daanse.board.app.lib.api.persistence'
import { useWorkspaceFile, useWorkspaceOrigin } from './useWorkspaceFile'
import { startTracking, stopTracking, useUnsavedState } from './unsavedChanges'
import { useStoreBoard } from './useStoreBoard'
import { useStorageDialog } from './useStorageDialog'
import { useKeepLastOpened } from './useKeepLastOpened'
import { useLastOpenedState } from './useLastOpenedState'
import { useRestoreLastOpened } from './useRestoreLastOpened'

/** This browser's storage, in memory: entries by name. */
class BrowserPlace {
  static readonly type: string = 'localRepositories'
  name = 'BrowserFileRepo'
  uri = new URL('file://localhost')
  held = new Map<string, unknown>()
  writes = 0
  async findAll() {
    return [...this.held].map(([name, data]) => this.entry(name, data))
  }
  async getEntityByUri(uri: URL) {
    const name = entryNameOf(uri)
    return this.held.has(name) ? this.entry(name, this.held.get(name)) : null
  }
  async create(e: Entity) {
    this.held.set(entryNameOf(e.uri), e.data)
    this.writes += 1
  }
  async update(e: Entity) {
    if (!this.held.has(entryNameOf(e.uri))) throw new Error('Entity not exists! use create!')
    this.held.set(entryNameOf(e.uri), e.data)
    this.writes += 1
  }
  private entry(name: string, data: unknown): Entity {
    const uri = new URL(String(this.uri))
    uri.pathname = `/${encodeURIComponent(name)}.json`
    return { name, uri, data } as unknown as Entity
  }
}

const withoutServices = Object.fromEntries(
  ['ConnectionRepository', 'DatasourceRepository', 'VariableRepository', 'VariableWrapperFactory', 'EventManager'].map(
    (service) => [Symbol.for(service), undefined],
  ),
)

/** The shell as far as keeping a board goes: one workspace, its tracker, its helpers. */
function shell(place: BrowserPlace, workspace = new WorkspaceImpl()) {
  startTracking(workspace as never)
  let api!: ReturnType<typeof setUp>
  function setUp() {
    useKeepLastOpened()
    return {
      file: useWorkspaceFile(),
      store: useStoreBoard().store,
      restore: useRestoreLastOpened().restoreLastOpened,
    }
  }
  const host = mount(
    defineComponent({
      setup() {
        api = setUp()
        return () => null
      },
    }),
    {
      global: {
        provide: {
          ...withoutServices,
          [WORKSPACE as symbol]: workspace,
          [REPOSITORY_REGISTRY as symbol]: { getAvailableReposetories: async () => [place] },
        },
      },
    },
  )
  return { ...api, workspace, host }
}

function connectionsIn(data: unknown): number {
  const parsed = typeof data === 'string' ? JSON.parse(data) : data
  return JSON.stringify(parsed).split('"name":"Wetterdienst"').length - 1
}

/** What a person does to a board after making it. */
function addConnection(workspace: WorkspaceImpl) {
  const connection = new ConnectionImpl()
  connection.name = 'Wetterdienst'
  workspace.connections.add(connection)
}

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  useWorkspaceOrigin().value = undefined
  useStorageDialog().hide()
})

afterEach(() => {
  vi.useRealTimers()
  stopTracking()
  localStorage.clear()
})

describe('a board made into a place', () => {
  it('is saved there by Save, with the work done since, without being asked where', async () => {
    const place = new BrowserPlace()
    const { file, store, workspace, host } = shell(place)
    const board = new BoardImpl()
    board.id = 'b1'
    workspace.board = board

    await file.storeAs(place as never, 'Wetter Jena')
    expect(useUnsavedState().value).toBe(false)

    addConnection(workspace)
    expect(useUnsavedState().value).toBe(true)
    expect(connectionsIn(place.held.get('Wetter Jena'))).toBe(0)

    await store()

    expect(useStorageDialog().open.value).toBe(false)
    expect([...place.held.keys()]).toEqual(['Wetter Jena'])
    expect(connectionsIn(place.held.get('Wetter Jena'))).toBe(1)
    expect(useUnsavedState().value).toBe(false)
    host.unmount()
  })

  it('comes back after a reload as unsaved when it was, and Save still writes to its entry', async () => {
    const place = new BrowserPlace()
    const before = shell(place)
    const board = new BoardImpl()
    board.id = 'b1'
    board.name = 'Wetter Jena'
    before.workspace.board = board
    await before.file.storeAs(place as never, 'Wetter Jena')
    addConnection(before.workspace)
    await nextTick()
    vi.runAllTimers()
    expect(useLastOpenedState().recall()?.unsaved).toBe(true)
    before.host.unmount()
    stopTracking()

    /* The reload: a fresh workspace, nothing in memory but what was remembered. */
    useWorkspaceOrigin().value = undefined
    const after = shell(place)
    expect(after.restore('b1')).toBe(true)
    expect(useUnsavedState().value).toBe(true)
    expect(useWorkspaceOrigin().value?.name).toBe('Wetter Jena')

    await after.store()
    expect(useStorageDialog().open.value).toBe(false)
    expect(connectionsIn(place.held.get('Wetter Jena'))).toBe(1)
    expect(useUnsavedState().value).toBe(false)

    /* And what is remembered says so at once - a reload right after Save is not "unsaved". */
    await nextTick()
    expect(useLastOpenedState().recall()?.unsaved).toBe(false)
    after.host.unmount()
  })
})

describe('a remembered board, by what it says about being saved', () => {
  it('that says it was saved comes back saved', () => {
    const place = new BrowserPlace()
    const source = shell(place, withBoard())
    const data = source.file.save()
    source.host.unmount()
    stopTracking()
    useLastOpenedState().remember({
      boardId: 'b1',
      data,
      origin: { placeUri: 'file://localhost/', entryUri: 'file://localhost/b.json', name: 'b' },
      unsaved: false,
    })

    const after = shell(place)
    expect(after.restore('b1')).toBe(true)
    expect(useUnsavedState().value).toBe(false)
    after.host.unmount()
  })

  function withBoard() {
    const workspace = new WorkspaceImpl()
    const board = new BoardImpl()
    board.id = 'b1'
    workspace.board = board
    return workspace
  }

  it('remembered before the flag existed, with an origin, comes back unsaved - it cannot say it was saved', () => {
    const place = new BrowserPlace()
    const source = shell(place, withBoard())
    const data = source.file.save()
    source.host.unmount()
    stopTracking()
    useLastOpenedState().remember({
      boardId: 'b1',
      data,
      origin: { placeUri: 'file://localhost/', entryUri: 'file://localhost/b.json', name: 'b' },
    })

    const after = shell(place)
    expect(after.restore('b1')).toBe(true)
    expect(useUnsavedState().value).toBe(true)
    after.host.unmount()
  })

  it('remembered without an origin comes back unsaved - it is stored nowhere', () => {
    const place = new BrowserPlace()
    const source = shell(place, withBoard())
    const data = source.file.save()
    source.host.unmount()
    stopTracking()
    useLastOpenedState().remember({ boardId: 'b1', data })

    const after = shell(place)
    expect(after.restore('b1')).toBe(true)
    expect(useUnsavedState().value).toBe(true)
    after.host.unmount()
  })
})
