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

import { describe, expect, it, vi } from 'vitest'
import { DefaultServiceRegistry } from '@eclipse-daanse/tsm'
import { CONNECTION_REPOSITORY, type ConnectionRepository } from 'org.eclipse.daanse.board.app.lib.api.connection'
import { DATASOURCE_REPOSITORY, type DatasourceRepository } from 'org.eclipse.daanse.board.app.lib.api.datasource'
import { WORKSPACE, WorkspaceImpl } from 'org.eclipse.daanse.board.app.lib.model.workspace'
import { activate as activateConnections } from 'org.eclipse.daanse.board.app.lib.repository.connection'
import { activate as activateDatasources } from 'org.eclipse.daanse.board.app.lib.repository.datasource'
import { activate as activateVariables } from 'org.eclipse.daanse.board.app.lib.variables'
import { activate as activateRestConnection, REST_CONNECTION_FACTORY } from 'org.eclipse.daanse.board.app.lib.connection.rest'
import { activate as activateOgcSta, OGC_STA_STORE_FACTORY } from 'org.eclipse.daanse.board.app.lib.datasource.ogcsta'
import { activate as activateOData, ODATA_STORE_FACTORY } from 'org.eclipse.daanse.board.app.lib.datasource.odata'
import { activate as activateCsv, CSV_STORE_FACTORY } from 'org.eclipse.daanse.board.app.lib.datasource.csv'
import { makeConnection, makeDatasource } from './makeModelled'

/*
 * What "Create from URL" proposes for a recognised service (#1512), made
 * with the real repositories and the real stores: the store has to accept
 * the settings it is given, or the source is modelled but never live. The
 * settings are those the recognisers of the types propose.
 */
vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))

function setUp() {
  const services = new DefaultServiceRegistry()
  services.register(WORKSPACE, new WorkspaceImpl())
  /* A store asks for it to resolve variables in its settings; these have none. */
  services.register('VariableRepository', { getVariable: () => undefined })
  /* And a logger, which says nothing here. */
  const quiet = { debug() {}, info() {}, warn() {}, error() {}, log() {} }
  services.register('LoggerFactory', { getLogger: () => quiet, createLogger: () => quiet })
  activateConnections({ services } as never)
  activateDatasources({ services } as never)
  activateVariables({ services } as never)
  activateRestConnection({ services } as never)
  activateOgcSta({ services } as never)
  activateOData({ services } as never)
  activateCsv({ services } as never)
  const connections = services.getRequired<ConnectionRepository>(CONNECTION_REPOSITORY)
  const datasources = services.getRequired<DatasourceRepository>(DATASOURCE_REPOSITORY)
  connections.registerConnectionType('rest', { Connection: Symbol.for(REST_CONNECTION_FACTORY) } as never)
  for (const [type, factory] of [
    ['ogcsta', OGC_STA_STORE_FACTORY],
    ['odata', ODATA_STORE_FACTORY],
    ['csv', CSV_STORE_FACTORY],
  ] as const) {
    datasources.registerDatasourceType(type, { Store: Symbol.for(factory), connections: ['rest'] } as never)
  }
  return { connections, datasources }
}

const PROPOSALS = [
  { type: 'ogcsta', url: 'https://iot.hamburg.de', config: {} },
  {
    type: 'odata',
    url: 'https://services.odata.org/V4/Northwind/Northwind.svc',
    config: { entitySet: 'Customers', select: 'CustomerID,CompanyName', top: 5 },
  },
  {
    type: 'csv',
    url: 'https://raw.githubusercontent.com/',
    config: { separators: [','], resourceUrl: 'datasets/covid-19/main/data/countries-aggregated.csv' },
  },
]

describe('a source made from a recognised address', () => {
  for (const proposal of PROPOSALS) {
    it(`is live as ${proposal.type}: its store takes the settings proposed`, () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const { connections, datasources } = setUp()

      const connection = makeConnection(connections, { type: 'rest', name: 'Service', config: { url: proposal.url } })
      const source = makeDatasource(datasources, {
        type: proposal.type,
        name: proposal.type,
        config: proposal.config,
        connection,
      })

      /* "not live yet" is what makeDatasource says when the store refused. */
      expect(warn.mock.calls.map((call) => String(call[0]))).not.toContainEqual(expect.stringContaining(source.uid as string))
      expect(datasources.getDatasource(source.uid as string)).toBeTruthy()
      warn.mockRestore()
    })
  }
})
