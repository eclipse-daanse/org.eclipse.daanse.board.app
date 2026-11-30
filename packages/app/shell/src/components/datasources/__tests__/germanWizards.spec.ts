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
 * The create wizards in German, with the language packs that ship (#1448).
 *
 * The tutorials found every type described in the English of its model,
 * named by its id (`rest`, `KpiComposer`), and its fields labelled "Resource
 * Url" and "Selected JSONValue" under a German heading. Here the REST types
 * are registered the way their bundles register them - with the namespace
 * of their pack - and the dialogs are read as a German reader sees them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import i18next from 'i18next'
import { identifier as CONNECTION_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.connection'
import { identifier as DATASOURCE_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.datasource'
import {
  ConnectionImpl,
  identifier as WORKSPACE,
  WorkspaceImpl,
} from 'org.eclipse.daanse.board.app.lib.model.workspace'
import { registerModelDocs, resetModelDocs } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import NewConnectionDialog from '../../connections/NewConnectionDialog.vue'
import NewDatasourceDialog from '../NewDatasourceDialog.vue'

const ROOT = resolve(__dirname, '../../../../../../..')
const file = (path: string) => readFileSync(resolve(ROOT, path), 'utf8')
const pack = (dir: string) => JSON.parse(file(`packages/${dir}/src/i18n/de.json`))

const REST_CONNECTION = file('packages/lib/connection/rest/model/model.ecore')
const REST_STORE = file('packages/lib/datasource/rest/model/RestDataSourceModel.ecore')

async function german() {
  const i18n = i18next.createInstance()
  await i18n.init({
    lng: 'de',
    fallbackLng: 'de',
    resources: {
      de: {
        shell: pack('app/shell'),
        common: pack('ui/vue/composables'),
        connectionRest: pack('ui/vue/connection/rest'),
        datasourceRest: pack('ui/vue/datasource/rest'),
      },
    },
  })
  return i18n
}

const text = () => document.body.textContent ?? ''
const button = (label: string) =>
  Array.from(document.body.querySelectorAll('button')).find((each) => each.textContent?.includes(label))
const labels = () =>
  Array.from(document.body.querySelectorAll('label')).map((each) => each.textContent!.replaceAll('*', '').trim())

describe('the create wizards in German', () => {
  beforeEach(() => {
    resetModelDocs()
    registerModelDocs(file('packages/lib/connection/base/model/model.ecore'))
    registerModelDocs(file('packages/lib/datasource/base/model/baseDataSourceModel.ecore'))
  })
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('names and describes a connection type, and labels its fields, from its pack', async () => {
    const repository = {
      registeredConnections: ['rest'],
      getConnectionIdentifiers: (type: string) =>
        type === 'rest' ? { namespace: 'connectionRest', Model: REST_CONNECTION, icon: 'api' } : undefined,
      createConnection: vi.fn(),
      saveConnection: vi.fn(),
    }
    const wrapper = mount(NewConnectionDialog, {
      props: { modelValue: false },
      attachTo: document.body,
      global: {
        provide: {
          i18n: await german(),
          [CONNECTION_REPOSITORY]: repository,
          [WORKSPACE]: new WorkspaceImpl(),
        },
      },
    })
    await wrapper.setProps({ modelValue: true })
    await flushPromises()

    const de = pack('ui/vue/connection/rest')
    /* The tile: the name first, the id beside it, the pack's sentence under it. */
    expect(text()).toContain(de.Type.summary)
    expect(text()).not.toContain('A connection to an HTTP endpoint')
    expect(document.body.querySelector('.tile__name')?.textContent).toBe(de.Type.name)

    button(de.Type.name)!.click()
    await flushPromises()

    expect(labels()).toContain(de.Fields.url)
    expect(text()).toContain(de.Hints.url)
    expect(text()).not.toContain('The base URL endpoint')
    wrapper.unmount()
  })

  it('labels every field of a REST data source in German, the shared ones from the common pack', async () => {
    const repository = {
      registeredDatasources: ['rest'],
      getDatasourceIdentifiers: (type: string) =>
        type === 'rest'
          ? { namespace: 'datasourceRest', Model: REST_STORE, connections: ['rest'], icon: 'api' }
          : undefined,
      createDatasource: vi.fn(),
      saveDatasource: vi.fn(),
    }
    const workspace = new WorkspaceImpl()
    const connection = new ConnectionImpl()
    connection.uid = 'c1'
    connection.name = 'Demo'
    connection.type = 'rest'
    workspace.connections.push(connection)

    const wrapper = mount(NewDatasourceDialog, {
      props: { modelValue: false },
      attachTo: document.body,
      global: {
        provide: { i18n: await german(), [DATASOURCE_REPOSITORY]: repository, [WORKSPACE]: workspace },
      },
    })
    await wrapper.setProps({ modelValue: true })
    await flushPromises()

    const de = pack('ui/vue/datasource/rest')
    const common = pack('ui/vue/composables')
    expect(text()).toContain(de.Type.summary)
    expect(text()).not.toContain('Represents the configuration')

    button(de.Type.name)!.click()
    await flushPromises()

    const shown = labels()
    expect(shown).toEqual(
      expect.arrayContaining([
        de.Fields.resourceUrl,
        de.Fields.selectedJSONValue,
        common.Fields.pollingEnabled,
        common.Fields.pollingInterval,
      ]),
    )
    /* None of the model's names made readable is left. */
    for (const english of ['Resource Url', 'Selected JSONValue', 'Polling Interval', 'Polling Enabled']) {
      expect(shown).not.toContain(english)
    }
    expect(text()).toContain(de.Hints.resourceUrl)
    expect(text()).toContain(common.Hints.pollingEnabled)
    expect(text()).not.toContain('The specific path or resource URL')
    expect(text()).not.toContain('the base class reads it in init')
    wrapper.unmount()
  })
})
