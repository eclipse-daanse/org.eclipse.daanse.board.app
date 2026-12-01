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
import { ConnectionImpl, DatasourceImpl, WORKSPACE, WorkspaceImpl } from 'org.eclipse.daanse.board.app.lib.model.workspace'
import { activate as activateConnections } from 'org.eclipse.daanse.board.app.lib.repository.connection'
import { activate as activateDatasources } from 'org.eclipse.daanse.board.app.lib.repository.datasource'
import {
  activate as activateRestConnection,
  REST_CONNECTION_FACTORY,
} from 'org.eclipse.daanse.board.app.lib.connection.rest'
import { makeConnection, makeDatasource } from './makeModelled'

/*
 * The steps every create path shares (#1502), against the real
 * repositories and the real REST types, not stand-ins: what is made has
 * to be the generated model object, held by the workspace, and live.
 */
vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
vi.spyOn(console, 'warn').mockImplementation(() => {})

function setUp() {
  const services = new DefaultServiceRegistry()
  const workspace = new WorkspaceImpl()
  services.register(WORKSPACE, workspace)
  activateConnections({ services } as never)
  activateDatasources({ services } as never)
  activateRestConnection({ services } as never)
  const connections = services.getRequired<ConnectionRepository>(CONNECTION_REPOSITORY)
  const datasources = services.getRequired<DatasourceRepository>(DATASOURCE_REPOSITORY)
  connections.registerConnectionType('rest', { Connection: Symbol.for(REST_CONNECTION_FACTORY) } as never)
  datasources.registerDatasourceType('rest', { connections: ['rest'] } as never)
  return { workspace, connections, datasources }
}

describe('making a connection and a source', () => {
  it('makes the modelled objects, held by the workspace, the source on the very connection', () => {
    const { workspace, connections, datasources } = setUp()

    const connection = makeConnection(connections, {
      type: 'rest',
      name: '  Open-Meteo ',
      config: { url: 'https://api.open-meteo.com/v1/' },
      tags: ['weather'],
    })
    const source = makeDatasource(datasources, {
      type: 'rest',
      name: 'forecast',
      config: { resourceUrl: 'forecast?latitude=50.93' },
      connection,
    })

    expect(connection).toBeInstanceOf(ConnectionImpl)
    expect(source).toBeInstanceOf(DatasourceImpl)
    expect(workspace.connections.toArray()).toContain(connection)
    expect(workspace.datasources.toArray()).toContain(source)
    expect(connection.name).toBe('Open-Meteo')
    expect([...connection.tags]).toEqual(['weather'])
    expect(source.connection).toBe(connection)
    expect((source.config as Record<string, unknown>).connection).toBe(connection.uid)
    /* The connection is live and reads; the source's store needs lib.variables, not under test here. */
    expect((connections.getConnection(connection.uid as string) as { fetch?: unknown }).fetch).toBeTypeOf('function')
  })
})
