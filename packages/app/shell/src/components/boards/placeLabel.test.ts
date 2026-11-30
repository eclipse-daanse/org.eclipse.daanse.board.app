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
 * A storage place is shown by what it is called, never by its id (#1452).
 *
 * The new-board dialog offered "BrowserFileRepo" and "Github-Repository",
 * the storage view listed the same. Mounted here with the German texts,
 * because the defaults are what a person reads: "Dieser Browser", with a
 * line saying where that is.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import i18next from 'i18next'
import { DSelect } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { identifier as REPOSITORY_REGISTRY } from 'org.eclipse.daanse.board.app.lib.api.persistence'
import type { Entity, Repository } from 'org.eclipse.daanse.board.app.lib.api.persistence'
import { identifier as WORKSPACE, WorkspaceImpl } from 'org.eclipse.daanse.board.app.lib.model.workspace'
import de from '../../i18n/de.json'
import WorkspaceStorage from './WorkspaceStorage.vue'
import NewBoardDialog from './NewBoardDialog.vue'
import { reloadPlaceLabels } from '../../composables/placeLabel'

const KEY = 'daanse.board.placeLabels'
/* The uri as the URL class writes it - jsdom spells file://localhost as file:///. */
const BROWSER = String(new URL('file://localhost'))

/* Unmounted after each test, failed or not: a view left behind re-renders into a cleared body. */
const mounted: { unmount: () => void }[] = []

/** This browser's storage, as the deployment's config.json names it. */
class BrowserPlace {
  static readonly type: string = 'localRepositories'
  name = 'BrowserFileRepo'
  uri = new URL('file://localhost')
  label?: string
  async findAll(): Promise<Entity[]> {
    return []
  }
  async getEntityByUri() {
    return null
  }
  async create() {}
}

class GitPlace extends BrowserPlace {
  static override readonly type: string = 'gitRepositories'
  override name = 'Github-Repository'
  override uri = new URL('https://github.com/de-jena/daanse-dash')
}

async function translator() {
  const i18n = i18next.createInstance()
  await i18n.init({ fallbackLng: 'de', lng: 'de', resources: { de: { shell: de } } })
  return i18n
}

/* The services useWorkspaceFile asks for and goes on without. */
const withoutServices = Object.fromEntries(
  ['ConnectionRepository', 'DatasourceRepository', 'VariableRepository', 'VariableWrapperFactory', 'EventManager'].map(
    (service) => [Symbol.for(service), undefined],
  ),
)

async function provide(places: BrowserPlace[]) {
  return {
    ...withoutServices,
    i18n: await translator(),
    [WORKSPACE as symbol]: new WorkspaceImpl(),
    [REPOSITORY_REGISTRY as symbol]: {
      getAvailableReposetories: async () => places as unknown as Repository[],
      isViewForRepoType: () => false,
      getViewForRepoType: () => undefined,
    },
  }
}

async function storageView(places: BrowserPlace[]) {
  const wrapper = mount(WorkspaceStorage, {
    attachTo: document.body,
    global: { provide: await provide(places), stubs: { BoardFloorplan: true } },
  })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

async function newBoardDialog(places: BrowserPlace[]) {
  const wrapper = mount(NewBoardDialog, {
    attachTo: document.body,
    props: { open: false },
    global: { provide: await provide(places) },
  })
  mounted.push(wrapper)
  await wrapper.setProps({ open: true })
  await flushPromises()
  return wrapper
}

/** What the dialog offers, as the person reads it. */
const offered = (wrapper: Awaited<ReturnType<typeof newBoardDialog>>) =>
  (wrapper.findComponent(DSelect).props('options') as { label: string }[]).map((o) => o.label)

beforeEach(() => {
  localStorage.clear()
  reloadPlaceLabels()
})

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
  localStorage.clear()
  reloadPlaceLabels()
})

describe('a place nobody named', () => {
  it('is offered for a new board by its translated default, with where it is', async () => {
    const dialog = await newBoardDialog([new BrowserPlace(), new GitPlace()])

    expect(offered(dialog)).toEqual(['Dieser Browser', 'Git-Repository'])
    expect(document.body.textContent).toContain('nur auf diesem Gerät, in diesem Browser')
    expect(document.body.textContent).not.toContain('BrowserFileRepo')
    expect(document.body.textContent).not.toContain('Github-Repository')
  })

  it('is listed in the storage view by the same default', async () => {
    const view = await storageView([new BrowserPlace(), new GitPlace()])

    expect(view.findAll('.place__name').map((n) => n.text())).toEqual(['Dieser Browser', 'Git-Repository'])
    expect(view.find('.place__kind').text()).toBe('nur auf diesem Gerät, in diesem Browser')
    /* A git place says which repository - the label alone does not. */
    expect(view.findAll('.place__kind')[1]!.text()).toBe('github.com/de-jena/daanse-dash')
    expect(view.find('.head__name').text()).toBe('Dieser Browser')
    expect(view.text()).not.toContain('BrowserFileRepo')
  })
})

describe('a folder on this machine', () => {
  it('is called by the folder\'s own name, and said to be on this computer', async () => {
    class FolderPlace extends BrowserPlace {
      static override readonly type: string = 'fileSystemRepositories'
      override name = 'boards'
      override uri = new URL('folder://boards/')
    }
    const view = await storageView([new FolderPlace()])

    expect(view.find('.place__name').text()).toBe('Ordner „boards“')
    expect(view.find('.place__kind').text()).toBe('auf diesem Rechner')
  })
})

describe('a place the deployment named', () => {
  it('shows the label from the configuration instead of the default', async () => {
    const place = new BrowserPlace()
    place.label = 'Team-Ablage'
    const view = await storageView([place])

    expect(view.find('.place__name').text()).toBe('Team-Ablage')
  })
})

describe('a place the person named', () => {
  it('is renamed in the storage view and the new name reaches every view showing it, without a reload', async () => {
    const places = [new BrowserPlace(), new GitPlace()]
    const view = await storageView(places)
    const dialog = await newBoardDialog(places)
    expect(offered(dialog)[0]).toBe('Dieser Browser')

    await view.find('.head__renameButton').trigger('click')
    await view.find('.head__rename input').setValue('Mein Laptop')
    await view.find('.head__rename').trigger('submit')
    await nextTick()

    expect(view.find('.head__name').text()).toBe('Mein Laptop')
    expect(view.find('.place__name').text()).toBe('Mein Laptop')
    /* The dialog was open all along; it was not mounted again. */
    expect(offered(dialog)).toEqual(['Mein Laptop', 'Git-Repository'])
    /* Kept by the place's uri, never its id. */
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ [BROWSER]: 'Mein Laptop' })

  })

  it('wins over the label the deployment gave, and an empty name gives the default back', async () => {
    const place = new BrowserPlace()
    place.label = 'Team-Ablage'
    localStorage.setItem(KEY, JSON.stringify({ [BROWSER]: 'Meins' }))
    reloadPlaceLabels()
    const view = await storageView([place])
    expect(view.find('.place__name').text()).toBe('Meins')

    await view.find('.head__renameButton').trigger('click')
    await view.find('.head__rename input').setValue('   ')
    await view.find('.head__rename').trigger('submit')
    await nextTick()

    expect(view.find('.place__name').text()).toBe('Team-Ablage')
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('is cancelled with Escape and nothing is named', async () => {
    const view = await storageView([new BrowserPlace()])

    await view.find('.head__renameButton').trigger('click')
    await view.find('.head__rename input').setValue('Verworfen')
    await view.find('.head__rename input').trigger('keydown', { key: 'Escape' })
    await nextTick()

    expect(view.find('.head__rename').exists()).toBe(false)
    expect(view.find('.head__name').text()).toBe('Dieser Browser')
    expect(localStorage.getItem(KEY)).toBeNull()
  })
})

describe('what this browser kept before there were labels', () => {
  it('shows the default when nothing, or something unreadable, is stored', async () => {
    localStorage.setItem(KEY, 'not json')
    reloadPlaceLabels()
    const view = await storageView([new BrowserPlace()])

    expect(view.find('.place__name').text()).toBe('Dieser Browser')
  })
})
