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
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import {
  identifier as WORKSPACE,
  WorkspaceImpl,
  BoardImpl,
  PageImpl,
} from 'org.eclipse.daanse.board.app.lib.model.workspace'
import { identifier as REPOSITORY_REGISTRY, type Repository } from 'org.eclipse.daanse.board.app.lib.api.persistence'
import Header from '../Header.vue'
import { useWorkspaceOrigin } from '../../../composables/useWorkspaceFile'
import { reloadPlaceLabels, usePlaceLabel } from '../../../composables/placeLabel'

/*
 * The save button says where it writes - by the place's label, never its
 * id (#1452) - and follows a rename of that place without a reload.
 */

vi.mock('vue-router', () => ({
  useRoute: () => ({ name: 'pageEdit', params: { pageid: 'p1' }, path: '/board/b1/p1/edit' }),
  useRouter: () => ({ push: vi.fn() }),
}))

/* Shows what was asked for (with its namespace), with what it was asked with. */
const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key} ${JSON.stringify(options)}` : key
const translator = { language: 'en', t }

class BrowserPlace {
  static readonly type: string = 'localRepositories'
  name = 'BrowserFileRepo'
  uri = new URL('file://localhost')
}

const place = new BrowserPlace() as unknown as Repository
let wrapper: VueWrapper | undefined

function mountHeader() {
  const workspace = new WorkspaceImpl()
  const board = new BoardImpl()
  board.id = 'b1'
  const page = new PageImpl()
  page.id = 'p1'
  board.pages.add(page)
  workspace.board = board

  wrapper = mount(Header, {
    global: {
      provide: {
        [WORKSPACE]: workspace,
        i18n: translator,
        [REPOSITORY_REGISTRY as symbol]: {
          findRepositoryByUri: async (uri: URL) => (String(uri) === String(place.uri) ? place : undefined),
        },
      },
      stubs: { DIcon: true },
    },
  })
  return wrapper
}

const saveTitle = () => wrapper!.find('button[aria-label="common:Action.save"]').attributes('title')

beforeEach(() => {
  localStorage.clear()
  reloadPlaceLabels()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  useWorkspaceOrigin().value = undefined
  localStorage.clear()
  reloadPlaceLabels()
})

describe('the save button', () => {
  it('names the place it writes to by its label, and follows a rename', async () => {
    useWorkspaceOrigin().value = {
      placeUri: String(place.uri),
      entryUri: `${String(place.uri)}Mein Board.json`,
      name: 'Mein Board',
    }
    mountHeader()
    await flushPromises()

    expect(saveTitle()).toBe(
      'shell:Board.keepInPlace {"name":"Mein Board","place":"shell:Storage.label.local {\\"name\\":\\"BrowserFileRepo\\"}"}',
    )
    expect(saveTitle()).not.toContain('"place":"BrowserFileRepo"')

    usePlaceLabel(t).rename(place, 'Mein Laptop')
    await nextTick()

    expect(saveTitle()).toBe('shell:Board.keepInPlace {"name":"Mein Board","place":"Mein Laptop"}')
  })

  it('says nothing is stored yet when there is no origin', async () => {
    mountHeader()
    await flushPromises()

    expect(saveTitle()).toBe('shell:Board.keepSomewhere')
  })
})
