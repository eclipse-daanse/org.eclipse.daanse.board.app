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
 * A board called "Wetter Jena" is shown, stored and downloaded as
 * "Wetter Jena" - not as "Wetter%20Jena" (#1450).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { identifier as REPOSITORY_REGISTRY } from 'org.eclipse.daanse.board.app.lib.api.persistence'
import type { Entity, Repository } from 'org.eclipse.daanse.board.app.lib.api.persistence'
import {
  identifier as WORKSPACE,
  WorkspaceImpl,
  BoardImpl,
} from 'org.eclipse.daanse.board.app.lib.model.workspace'
import WorkspaceStorage from './WorkspaceStorage.vue'
import { entryUriFor, useWorkspaceFile, useWorkspaceOrigin } from '../../composables/useWorkspaceFile'
import { useLastOpenedState } from '../../composables/useLastOpenedState'
import { useRestoreLastOpened } from '../../composables/useRestoreLastOpened'

const withoutServices = Object.fromEntries(
  ['ConnectionRepository', 'DatasourceRepository', 'VariableRepository', 'VariableWrapperFactory', 'EventManager'].map(
    (service) => [Symbol.for(service), undefined],
  ),
)

/** A place listing entries the way a repository without names would: by uri alone. */
class Place {
  static readonly type: string = 'plain'
  name = 'somewhere'
  uri = new URL('file://localhost')
  constructor(private entries: Entity[]) {}
  async findAll() {
    return this.entries
  }
  async getEntityByUri(uri: URL) {
    return this.entries.find((e) => String(e.uri) === String(uri)) ?? null
  }
}

const unnamed = (path: string): Entity =>
  ({ uri: new URL(`file://localhost${path}`), data: { datasources: [], conections: [] } }) as unknown as Entity

function storageView(entries: Entity[]) {
  return mount(WorkspaceStorage, {
    attachTo: document.body,
    global: {
      provide: {
        ...withoutServices,
        [WORKSPACE as symbol]: new WorkspaceImpl(),
        [REPOSITORY_REGISTRY as symbol]: {
          getAvailableReposetories: async () => [new Place(entries)] as unknown as Repository[],
          isViewForRepoType: () => false,
          getViewForRepoType: () => undefined,
        },
      },
      stubs: { BoardFloorplan: true },
    },
  })
}

beforeEach(() => {
  localStorage.clear()
  useWorkspaceOrigin().value = undefined
})

afterEach(() => {
  document.body.innerHTML = ''
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('the name of a stored board', () => {
  it('goes into the uri encoded and comes out as typed', () => {
    const uri = entryUriFor({ uri: 'file://localhost' }, 'Bodenfeuchte Süd')
    expect(uri.pathname).toBe('/Bodenfeuchte%20S%C3%BCd.json')
  })

  it('is listed decoded when the place gives only a uri', async () => {
    const view = storageView([unnamed('/Wetter%20Jena.json'), unnamed('/Bodenfeuchte%20S%C3%BCd.json')])
    await flushPromises()

    const names = view.findAll('.row--entry .row__name').map((n) => n.text())
    expect(names).toEqual(['Bodenfeuchte Süd', 'Wetter Jena'])
    view.unmount()
  })

  it('is downloaded under its own name, without its folder or characters a file system refuses', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    const saved: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      saved.push(this.download)
    })
    const entry = {
      name: 'dash/Wetter: Jena?',
      uri: new URL('file://localhost/dash/Wetter%3A%20Jena%3F.json'),
      data: { datasources: [], conections: [] },
    } as unknown as Entity
    const view = storageView([entry])
    await flushPromises()

    await view.find('.row--folder').trigger('click')
    await view.find('.row--entry').trigger('click')
    await flushPromises()
    const button = view.findAll('button').find((b) => b.text() === 'Storage.download')!
    await button.trigger('click')

    expect(saved).toEqual(['Wetter_ Jena_.json'])
    view.unmount()
  })

  it('is downloaded with one .json, also from a place whose names carry it', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    const saved: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      saved.push(this.download)
    })
    const entry = {
      name: 'Wetter Jena.json',
      uri: new URL('file://localhost/Wetter%20Jena.json'),
      data: { datasources: [], conections: [] },
    } as unknown as Entity
    const view = storageView([entry])
    await flushPromises()

    await view.find('.row--entry').trigger('click')
    await flushPromises()
    await view.findAll('button').find((b) => b.text() === 'Storage.download')!.trigger('click')

    expect(saved).toEqual(['Wetter Jena.json'])
    view.unmount()
  })
})

describe('a board remembered before names were decoded', () => {
  it('comes back with its name decoded, and its origin still pointing where it was', () => {
    const workspace = new WorkspaceImpl()
    const Host = defineComponent({
      setup() {
        const board = new BoardImpl()
        board.id = 'b1'
        board.name = 'Wetter Jena'
        workspace.board = board
        const data = useWorkspaceFile().save()
        useLastOpenedState().remember({
          boardId: 'b1',
          name: 'Wetter%20Jena',
          data,
          origin: {
            placeUri: 'file://localhost/',
            entryUri: 'file://localhost/Wetter%20Jena.json',
            name: 'Wetter%20Jena',
          },
        })
        return { restored: useRestoreLastOpened().restoreLastOpened('b1') }
      },
      template: '<div />',
    })
    const host = mount(Host, { global: { provide: { ...withoutServices, [WORKSPACE as symbol]: workspace } } })

    expect((host.vm as unknown as { restored: boolean }).restored).toBe(true)
    expect(useWorkspaceOrigin().value).toEqual({
      placeUri: 'file://localhost/',
      entryUri: 'file://localhost/Wetter%20Jena.json',
      name: 'Wetter Jena',
    })
    host.unmount()
  })
})
