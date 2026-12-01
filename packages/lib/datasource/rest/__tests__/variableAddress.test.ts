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
import { describe, test, expect, vi } from 'vitest'
import { wireRepositories } from '../../../../../test/support/wiring'
import * as restConnection from 'org.eclipse.daanse.board.app.lib.connection.rest'
import { factorySymbol as restConnectionFactorySymbol } from 'org.eclipse.daanse.board.app.lib.connection.rest'
import { VARIABLE_REPOSITORY, type VariableRepository } from 'org.eclipse.daanse.board.app.lib.api.variable'
import { CONSTANT_VARIABLE, ConstantVariableSymbol } from 'org.eclipse.daanse.board.app.lib.variables'
import { WORKSPACE, WorkspaceImpl } from 'org.eclipse.daanse.board.app.lib.model.workspace'
import * as restStoreModule from '../src/index'
import { factorySymbol as restStoreFactorySymbol, RestStore, resolveResourceUrl } from '../src/index'

/*
 * A parameter made into a variable asks the same address as before (#1501).
 * The settings encode a value typed into a row; a variable's value used to
 * go in as it was, so `timezone=$timezone` holding `Europe/Berlin` asked
 * a different address than `timezone=Europe%2FBerlin`.
 */
describe('resolveResourceUrl', () => {
  const values: Record<string, unknown> = {
    timezone: 'Europe/Berlin',
    station: 'Jena Nord',
    latitude: 50.93,
    path: 'v1/forecast',
    pair: 'a=1&b=2',
    encoded: 'Europe%2FBerlin',
  }
  const valueOf = (name: string) => values[name]

  test('encodes a variable standing in a parameter value, as a typed value is', () => {
    expect(resolveResourceUrl('v1/forecast?latitude=$latitude&timezone=$timezone', valueOf)).toBe(
      'v1/forecast?latitude=50.93&timezone=Europe%2FBerlin',
    )
    expect(resolveResourceUrl('s?q=$station', valueOf)).toBe('s?q=Jena%20Nord')
  })

  test('does not encode a value twice', () => {
    expect(resolveResourceUrl('f?timezone=$encoded', valueOf)).toBe('f?timezone=Europe%2FBerlin')
  })

  test('leaves a variable in the path, or one standing for whole pairs, as it is', () => {
    expect(resolveResourceUrl('$path?x=1', valueOf)).toBe('v1/forecast?x=1')
    expect(resolveResourceUrl('data?$pair', valueOf)).toBe('data?a=1&b=2')
  })

  test('puts a path variable in as a typed path, its slashes separating segments (#1508)', () => {
    expect(resolveResourceUrl('$path?latitude=$latitude', valueOf)).toBe('v1/forecast?latitude=50.93')
    expect(resolveResourceUrl('$path', valueOf)).toBe('v1/forecast')
    expect(resolveResourceUrl('api/$path/data', valueOf)).toBe('api/v1/forecast/data')
  })

  test('encodes only what would end a path early: ? and #', () => {
    const odd = (name: string) => ({ query: 'a?b', fragment: 'a#b', spaced: 'Jena Nord' })[name]
    expect(resolveResourceUrl('$query?x=1', odd)).toBe('a%3Fb?x=1')
    expect(resolveResourceUrl('$fragment', odd)).toBe('a%23b')
    /* As a typed path with a space is stored: as typed. */
    expect(resolveResourceUrl('$spaced', odd)).toBe('Jena Nord')
  })

  test('leaves a token without a variable as it is', () => {
    expect(resolveResourceUrl('f?a=$nothing', valueOf)).toBe('f?a=$nothing')
  })

  test('replaces every token of a name, and only whole names', () => {
    const shared = { lat: 'short', latitude: 'long' }
    expect(
      resolveResourceUrl('f?a=$lat&b=$latitude&c=$lat', (name) => shared[name as keyof typeof shared]),
    ).toBe('f?a=short&b=long&c=short')
  })
})

const { services, connectionRepository, datasourceRepository } = wireRepositories(
  restConnection,
  restStoreModule,
)
services.register(WORKSPACE, new WorkspaceImpl())
const variables = services.getRequired(VARIABLE_REPOSITORY) as VariableRepository
variables.registerVariableType(CONSTANT_VARIABLE, { Variable: ConstantVariableSymbol, Settings: undefined })

const asked: string[] = []
vi.stubGlobal('fetch', async (url: string) => {
  asked.push(url)
  return new Response('{"hourly":{}}', { status: 200 })
})

connectionRepository.registerConnectionType('rest', { Connection: restConnectionFactorySymbol, Settings: null as any })
datasourceRepository.registerDatasourceType('rest', {
  Store: restStoreFactorySymbol,
  Preview: null as any,
  Settings: null as any,
})
connectionRepository.registerConnection('meteo', 'rest', {
  url: 'https://api.open-meteo.com/',
  uid: 'meteo',
  type: 'rest',
  name: 'Open-Meteo',
})

function sourceReading(uid: string, resourceUrl: string): RestStore {
  datasourceRepository.registerDatasource(uid, 'rest', { resourceUrl, connection: 'meteo', uid, type: 'rest', name: uid })
  return datasourceRepository.getDatasource(uid) as RestStore
}

describe('a REST source whose parameters are variables', () => {
  test('asks the same address with its path in a variable (#1508)', async () => {
    variables.registerVariable('forecastPath', CONSTANT_VARIABLE, { value: 'v1/forecast', scope: 'global' })

    const typed = sourceReading('typedPath', 'v1/forecast?latitude=50.93')
    const bound = sourceReading('boundPath', '$forecastPath?latitude=50.93')
    await typed.getOriginalData()
    await bound.getOriginalData()

    expect(asked.at(-1)).toBe(asked.at(-2))
    expect(bound.describeLastRead()?.url).toBe('https://api.open-meteo.com/v1/forecast?latitude=50.93')
    asked.length = 0
  })


  test('asks the same address as with the values typed in', async () => {
    variables.registerVariable('timezone', CONSTANT_VARIABLE, { value: 'Europe/Berlin', scope: 'global' })
    variables.registerVariable('latitude', CONSTANT_VARIABLE, { value: '50.93', scope: 'global' })

    const typed = sourceReading('typed', 'v1/forecast?latitude=50.93&timezone=Europe%2FBerlin')
    const bound = sourceReading('bound', 'v1/forecast?latitude=$latitude&timezone=$timezone')

    await typed.getOriginalData()
    await bound.getOriginalData()

    expect(asked).toHaveLength(2)
    expect(asked[1]).toBe(asked[0])
    expect(bound.describeLastRead()?.url).toBe(
      'https://api.open-meteo.com/v1/forecast?latitude=50.93&timezone=Europe%2FBerlin',
    )
  })
})
