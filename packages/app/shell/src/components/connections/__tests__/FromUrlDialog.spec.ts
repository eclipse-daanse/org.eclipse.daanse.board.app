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

import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { identifier as CONNECTION_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.connection'
import { identifier as DATASOURCE_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.datasource'
import {
  ConnectionImpl,
  DatasourceImpl,
  identifier as WORKSPACE,
  WorkspaceImpl,
} from 'org.eclipse.daanse.board.app.lib.model.workspace'
import FromUrlDialog, { findFromUrl } from '../FromUrlDialog.vue'

/*
 * The shell's half of "Create from URL" (#1502): it hands the type's form
 * what there is, and makes what the form proposes - through the same steps
 * as the two create dialogs. The form here is a stand-in that proposes
 * whatever the test gives it.
 */
let proposal: unknown
let received: any = {}
const Form = defineComponent({
  props: ['connections', 'sourceTypes', 'recognise'],
  emits: ['create', 'cancel'],
  setup(props, { emit }) {
    received = props
    return () => h('button', { class: 'propose', onClick: () => emit('create', proposal) })
  },
})
const FROM_URL = Symbol.for('FromUrlDialogSpecForm')

function setUp() {
  const workspace = new WorkspaceImpl()
  const existing = new ConnectionImpl()
  existing.uid = 'meteo'
  existing.name = 'Open-Meteo'
  existing.type = 'rest'
  existing.config = { url: 'https://api.open-meteo.com/v1/' }
  workspace.connections.add(existing)

  const connections = {
    registeredConnections: ['xmla', 'rest'],
    getConnectionIdentifiers: (type: string) => (type === 'rest' ? { FromUrl: FROM_URL } : {}),
    resolveIdentifier: (symbol: symbol) => (symbol === FROM_URL ? Form : null),
    createConnection: vi.fn((type: string, config: Record<string, unknown>) => {
      const made = new ConnectionImpl()
      made.uid = 'made-connection'
      made.type = type
      made.config = config
      workspace.connections.add(made)
      return made
    }),
    saveConnection: vi.fn(),
  }
  /*
   * Two types that recognise an address, as a SensorThings and an OData
   * type would - one surer than the other - and one whose recogniser fails.
   */
  const recognisers: Record<string, (answer: any) => unknown> = {
    sta: (answer) =>
      answer.url.pathname.startsWith('/v1.1/')
        ? { score: 0.6, reason: { key: 'sta:why' }, connection: { type: 'rest', config: { url: answer.url.origin } }, datasource: { config: {} } }
        : undefined,
    odata: (answer) =>
      answer.json?.['@odata.context']
        ? { score: 0.9, reason: { key: 'odata:why' }, connection: { type: 'rest', config: { url: answer.url.origin } }, datasource: { config: { entitySet: 'Things' } } }
        : undefined,
    broken: () => {
      throw new Error('broken recogniser')
    },
  }
  const datasources = {
    registeredDatasources: ['rest', 'csv', 'wfs', 'xmla', 'sta', 'odata', 'broken'],
    getDatasourceIdentifiers: (type: string) =>
      type in recognisers
        ? { Recognise: Symbol.for(`FromUrlDialogSpec.${type}`), connections: ['rest'] }
        : {
            connections: type === 'xmla' ? ['xmla'] : ['rest'],
            /* What reads a path below the connection; WFS reads otherwise (#1515). */
            readsPath: type === 'rest' || type === 'csv',
          },
    resolveIdentifier: (symbol: symbol) => recognisers[symbol.description!.split('.')[1]],
    createDatasource: vi.fn((type: string, config: Record<string, unknown>) => {
      const made = new DatasourceImpl()
      made.uid = 'made-source'
      made.type = type
      made.config = config
      workspace.datasources.add(made)
      return made
    }),
    saveDatasource: vi.fn(),
  }

  const wrapper = mount(FromUrlDialog, {
    props: { modelValue: true },
    global: {
      provide: {
        [CONNECTION_REPOSITORY]: connections,
        [DATASOURCE_REPOSITORY]: datasources,
        [WORKSPACE]: workspace,
      },
      stubs: { DModal: { template: '<div><slot /></div>' } },
    },
  })
  return { wrapper, connections, datasources, workspace, existing }
}

describe('FromUrlDialog', () => {
  it('finds the form of the type that offers one', () => {
    const { connections } = setUp()
    expect(findFromUrl(connections as any)?.type).toBe('rest')
  })

  it('hands the form the connections there are and the source types reading a path through that kind', async () => {
    setUp()
    await flushPromises()

    expect(received.connections.map((each: any) => each.uid)).toEqual(['meteo'])
    expect(received.sourceTypes.map((each: any) => each.type)).toEqual(['rest', 'csv'])
  })

  it('makes a new connection and a source on it, and says which source', async () => {
    const { wrapper, connections, datasources } = setUp()
    proposal = {
      connection: { type: 'rest', name: 'Bright Sky', config: { url: 'https://api.brightsky.dev/' } },
      datasource: { type: 'rest', name: 'weather', config: { resourceUrl: 'weather?lat=50.93' } },
    }
    await flushPromises()
    await wrapper.find('.propose').trigger('click')

    expect(connections.createConnection).toHaveBeenCalledWith('rest', { url: 'https://api.brightsky.dev/' })
    expect(connections.saveConnection).toHaveBeenCalled()
    const source = datasources.createDatasource.mock.results[0].value as DatasourceImpl
    expect(datasources.createDatasource).toHaveBeenCalledWith('rest', {
      resourceUrl: 'weather?lat=50.93',
      connection: 'made-connection',
    })
    expect(source.name).toBe('weather')
    expect(source.connection?.uid).toBe('made-connection')
    expect(wrapper.emitted('created')).toEqual([['made-source']])
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
  })

  it('reuses the connection the form names, making none', async () => {
    const { wrapper, connections, datasources, existing } = setUp()
    proposal = {
      connection: { reuse: 'meteo' },
      datasource: { type: 'rest', name: 'forecast', config: { resourceUrl: 'forecast?latitude=50.93' } },
    }
    await flushPromises()
    await wrapper.find('.propose').trigger('click')

    expect(connections.createConnection).not.toHaveBeenCalled()
    const source = datasources.createDatasource.mock.results[0].value as DatasourceImpl
    expect(source.connection).toBe(existing)
  })

  it('makes nothing and says why where the connection to reuse is gone', async () => {
    const { wrapper, connections, datasources, workspace } = setUp()
    proposal = {
      connection: { reuse: 'meteo' },
      datasource: { type: 'rest', name: 'forecast', config: { resourceUrl: 'forecast' } },
    }
    await flushPromises()
    workspace.connections.removeAt(0)
    await wrapper.find('.propose').trigger('click')

    expect(connections.createConnection).not.toHaveBeenCalled()
    expect(datasources.createDatasource).not.toHaveBeenCalled()
    expect(wrapper.find('[data-lost]').exists()).toBe(true)
    expect(wrapper.emitted('created')).toBeUndefined()
  })

  it('asks every type that recognises, and hands the form the matches, surest first', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    setUp()
    await flushPromises()

    const address = 'https://example.org/v1.1/Things'
    const matches = received.recognise({
      address,
      url: new URL(address),
      status: 200,
      contentType: 'application/json',
      header: () => null,
      body: '{}',
      json: { '@odata.context': 'https://example.org/$metadata#Things' },
    })

    expect(matches.map((each: any) => each.type)).toEqual(['odata', 'sta'])
    expect(matches[0]).toMatchObject({ score: 0.9, reason: { key: 'odata:why' }, datasource: { config: { entitySet: 'Things' } } })
    /* The one that failed is left out, and said so. */
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"broken"'), expect.any(Error))
    warn.mockRestore()
  })

  it('makes the source a match proposed, with its own connection', async () => {
    const { wrapper, connections, datasources } = setUp()
    proposal = {
      connection: { type: 'rest', name: 'Hamburg', config: { url: 'https://iot.hamburg.de' } },
      datasource: { type: 'ogcsta', name: 'iot.hamburg.de', config: {} },
    }
    await flushPromises()
    await wrapper.find('.propose').trigger('click')

    expect(connections.createConnection).toHaveBeenCalledWith('rest', { url: 'https://iot.hamburg.de' })
    expect(datasources.createDatasource).toHaveBeenCalledWith('ogcsta', { connection: 'made-connection' })
  })
})
