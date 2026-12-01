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

import { beforeEach, describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { identifier as CONNECTION_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.connection'
import { identifier as DATASOURCE_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.datasource'
import {
  identifier as WORKSPACE,
  WorkspaceImpl,
} from 'org.eclipse.daanse.board.app.lib.model.workspace'
import DataTree from '../DataTree.vue'
import { useNewConnection } from '../../../composables/useNewConnection'
import { useFromUrl } from '../../../composables/useFromUrl'

const NewConnectionDialog = {
  name: 'NewConnectionDialog',
  props: ['modelValue'],
  template: '<div class="new-connection" />',
}

const FromUrlDialog = {
  name: 'FromUrlDialog',
  props: ['modelValue'],
  template: '<div class="from-url-dialog" />',
}

/* A connection type that offers "Create from URL" (#1502), or none that does. */
function setUp({ fromUrl = false } = {}) {
  const workspace = new WorkspaceImpl()
  return mount(DataTree, {
    global: {
      provide: {
        [WORKSPACE]: workspace,
        [CONNECTION_REPOSITORY]: {
          registeredConnections: fromUrl ? ['rest'] : [],
          getConnectionIdentifiers: (type: string) =>
            fromUrl && type === 'rest' ? { FromUrl: Symbol.for('DataTreeSpecFromUrl') } : undefined,
          resolveIdentifier: () => ({ render: () => null }),
        },
        [DATASOURCE_REPOSITORY]: { getDatasourceIdentifiers: () => undefined },
        /* Asked for by the usage count, which goes on without it. */
        [Symbol.for('PageRepository')]: undefined,
        i18n: { language: 'en', t: (key: string) => key },
      },
      stubs: {
        NewConnectionDialog,
        FromUrlDialog,
        NewDatasourceDialog: true,
        TreeMenu: true,
        DModal: true,
      },
    },
  })
}

beforeEach(() => {
  useNewConnection().open.value = false
  useFromUrl().open.value = false
})

/*
 * A new board's overview asks for the connection dialog and then goes to
 * the data screen (#1455). The tree is what holds the dialog, so the
 * request has to reach it when it mounts, not only when it is already
 * there.
 */
describe('the connection dialog of the data tree', () => {
  it('opens on arrival when it was asked for beforehand', async () => {
    useNewConnection().show()
    const wrapper = setUp()
    await flushPromises()

    expect(wrapper.findComponent(NewConnectionDialog).props('modelValue')).toBe(true)
  })

  it('stays closed when nobody asked for it', async () => {
    const wrapper = setUp()
    await flushPromises()

    expect(wrapper.findComponent(NewConnectionDialog).props('modelValue')).toBe(false)
  })

  it('closing it clears the request, so the next visit does not reopen it', async () => {
    useNewConnection().show()
    const wrapper = setUp()
    await flushPromises()

    await wrapper.findComponent(NewConnectionDialog).vm.$emit('update:modelValue', false)
    expect(useNewConnection().open.value).toBe(false)
  })
})

/*
 * "Create from URL" (#1502) sits beside "New connection" where a
 * connection type brings the form for it, and opens on arrival when a new
 * board's overview asked for it - the same hand-off as the connection
 * dialog.
 */
describe('creating from a URL in the data tree', () => {
  it('is offered where a connection type brings the form, and opens the dialog', async () => {
    const wrapper = setUp({ fromUrl: true })
    await flushPromises()

    expect(wrapper.findComponent(FromUrlDialog).props('modelValue')).toBe(false)
    await wrapper.find('[data-from-url]').trigger('click')
    expect(wrapper.findComponent(FromUrlDialog).props('modelValue')).toBe(true)
  })

  it('is not offered where no connection type can', async () => {
    const wrapper = setUp()
    await flushPromises()

    expect(wrapper.find('[data-from-url]').exists()).toBe(false)
    expect(wrapper.findComponent(FromUrlDialog).exists()).toBe(false)
  })

  it('opens on arrival when the overview asked for it beforehand', async () => {
    useFromUrl().show()
    const wrapper = setUp({ fromUrl: true })
    await flushPromises()

    expect(wrapper.findComponent(FromUrlDialog).props('modelValue')).toBe(true)
  })
})
