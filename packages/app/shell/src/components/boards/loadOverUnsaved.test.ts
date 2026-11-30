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
 * Loading a stored state replaces the open board. With unsaved work in it,
 * the storage view asks first instead of dropping that work (#1468).
 */

import { afterEach, describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { identifier as REPOSITORY_REGISTRY } from 'org.eclipse.daanse.board.app.lib.api.persistence'
import type { Entity, Repository } from 'org.eclipse.daanse.board.app.lib.api.persistence'
import { identifier as WORKSPACE, WorkspaceImpl } from 'org.eclipse.daanse.board.app.lib.model.workspace'
import WorkspaceStorage from './WorkspaceStorage.vue'
import { startTracking, stopTracking, useUnsavedChanges } from '../../composables/unsavedChanges'
import { useWorkspaceOrigin } from '../../composables/useWorkspaceFile'

const withoutServices = Object.fromEntries(
  ['ConnectionRepository', 'DatasourceRepository', 'VariableRepository', 'VariableWrapperFactory', 'EventManager'].map(
    (service) => [Symbol.for(service), undefined],
  ),
)

class Place {
  static readonly type: string = 'plain'
  name = 'somewhere'
  uri = new URL('file://localhost')
  read = 0
  entry = {
    name: 'Anderes Board',
    uri: new URL('file://localhost/Anderes%20Board.json'),
    data: { datasources: [], conections: [] },
  } as unknown as Entity
  async findAll() {
    return [this.entry]
  }
  async getEntityByUri() {
    this.read += 1
    return this.entry
  }
}

async function storageView(place: Place) {
  const workspace = new WorkspaceImpl()
  startTracking(workspace as never)
  const view = mount(WorkspaceStorage, {
    attachTo: document.body,
    global: {
      provide: {
        ...withoutServices,
        [WORKSPACE as symbol]: workspace,
        [REPOSITORY_REGISTRY as symbol]: {
          getAvailableReposetories: async () => [place] as unknown as Repository[],
          isViewForRepoType: () => false,
          getViewForRepoType: () => undefined,
        },
      },
      stubs: { BoardFloorplan: true },
    },
  })
  await flushPromises()
  await view.find('.row--entry').trigger('click')
  await flushPromises()
  return view
}

const button = (view: Awaited<ReturnType<typeof storageView>>, text: string) =>
  view.findAll('button').find((b) => b.text().includes(text))!

afterEach(() => {
  stopTracking()
  useWorkspaceOrigin().value = undefined
  localStorage.clear()
  document.body.innerHTML = ''
})

describe('loading over unsaved work', () => {
  it('asks first, and loads only when told to', async () => {
    const place = new Place()
    const view = await storageView(place)
    useUnsavedChanges()!.markUnsaved()
    const readBefore = place.read

    await button(view, 'Storage.load').trigger('click')
    await flushPromises()
    expect(view.find('.confirm').exists()).toBe(true)
    expect(view.emitted('restored')).toBeUndefined()
    expect(place.read).toBe(readBefore)

    await button(view, 'Storage.unsavedLoad.load').trigger('click')
    await flushPromises()
    expect(view.emitted('restored')).toHaveLength(1)
    expect(view.find('.confirm').exists()).toBe(false)
    view.unmount()
  })

  it('is cancelled and nothing is loaded', async () => {
    const view = await storageView(new Place())
    useUnsavedChanges()!.markUnsaved()

    await button(view, 'Storage.load').trigger('click')
    await button(view, 'common:Action.cancel').trigger('click')
    expect(view.find('.confirm').exists()).toBe(false)
    expect(view.emitted('restored')).toBeUndefined()
    view.unmount()
  })

  it('asks also for the entry the board came from - loading it drops the work done since', async () => {
    const place = new Place()
    const view = await storageView(place)
    useWorkspaceOrigin().value = { placeUri: 'file://localhost/', entryUri: String(place.entry.uri), name: 'Anderes Board' }
    useUnsavedChanges()!.markUnsaved()

    await button(view, 'Storage.load').trigger('click')
    expect(view.find('.confirm').exists()).toBe(true)
    expect(view.emitted('restored')).toBeUndefined()
    view.unmount()
  })

  it('loads at once when nothing is unsaved', async () => {
    const view = await storageView(new Place())

    await button(view, 'Storage.load').trigger('click')
    await flushPromises()
    expect(view.find('.confirm').exists()).toBe(false)
    expect(view.emitted('restored')).toHaveLength(1)
    view.unmount()
  })
})
