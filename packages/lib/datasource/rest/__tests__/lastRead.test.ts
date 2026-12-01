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
import * as restStoreModule from '../src/index'
import { factorySymbol as restStoreFactorySymbol, RestStore } from '../src/index'

const { connectionRepository, datasourceRepository } = wireRepositories(restConnection, restStoreModule)

/*
 * A plain function rather than vi.fn: vitest counts an error thrown by a
 * mock as the test's own, even where the caller catches it - and a fetch
 * that throws is what one of these tests is about.
 */
let answer: () => Promise<Response> = async () => new Response('null')
vi.stubGlobal('fetch', () => answer())

connectionRepository.registerConnectionType('rest', {
  Connection: restConnectionFactorySymbol,
  Settings: null as any,
})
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

let counter = 0
function sourceReading(resourceUrl: string): RestStore {
  const uid = `source-${++counter}`
  datasourceRepository.registerDatasource(uid, 'rest', {
    resourceUrl,
    connection: 'meteo',
    uid,
    type: 'rest',
    name: uid,
  })
  return datasourceRepository.getDatasource(uid) as RestStore
}

/*
 * Why a read failed, and where it went (#1456). It used to answer undefined
 * and leave the reason in the console; an endpoint that refused with a JSON
 * body was even handed on as if it were the data.
 */
describe('what a REST source says about its last read', () => {

  test('names the whole address it asked, and that it was answered', async () => {
    answer = async () => new Response('{"hourly":{}}', { status: 200, statusText: 'OK' })
    const source = sourceReading('v1/forecast?latitude=50.93')

    expect(await source.getOriginalData()).toEqual({ hourly: {} })
    expect(source.describeLastRead()).toEqual({
      url: 'https://api.open-meteo.com/v1/forecast?latitude=50.93',
      ok: true,
      status: 200,
      statusText: 'OK',
    })
  })

  test('does not hand on a refusal as data, and keeps its status and first lines', async () => {
    const refusal = '{"error":true,\n"reason":"Cannot initialize WeatherVariable from invalid String value tempXX"}'
    answer = async () => new Response(refusal, { status: 400, statusText: 'Bad Request' })
    const source = sourceReading('v1/forecast?hourly=tempXX')

    expect(await source.getOriginalData()).toBeUndefined()
    expect(source.describeLastRead()).toMatchObject({
      url: 'https://api.open-meteo.com/v1/forecast?hourly=tempXX',
      ok: false,
      status: 400,
      statusText: 'Bad Request',
      excerpt: refusal,
    })
  })

  test('says an answer was not JSON', async () => {
    answer = async () => new Response('<html>\n<body>Not here</body>\n</html>', { status: 200 })
    const source = sourceReading('index.html')

    expect(await source.getOriginalData()).toBeUndefined()
    expect(source.describeLastRead()).toMatchObject({ ok: false, notJson: true, excerpt: expect.stringContaining('<html>') })
  })

  test('keeps only the first lines of a long answer', async () => {
    const long = Array.from({ length: 50 }, (_, line) => `line ${line}`).join('\n')
    answer = async () => new Response(long, { status: 500 })
    const source = sourceReading('broken')

    await source.getOriginalData()
    expect(source.describeLastRead()?.excerpt?.split('\n')).toHaveLength(8)
  })

  test('says why nothing came back at all', async () => {
    answer = async () => {
      throw new TypeError('Failed to fetch')
    }
    const source = sourceReading('v1/forecast')

    expect(await source.getOriginalData()).toBeUndefined()
    expect(source.describeLastRead()).toEqual({
      url: 'https://api.open-meteo.com/v1/forecast',
      ok: false,
      error: 'Failed to fetch',
    })
  })
})
