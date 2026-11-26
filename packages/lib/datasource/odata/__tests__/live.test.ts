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

/*
 * #1442 against the public services of odata.org, through a real REST
 * connection. Only with RUN_LIVE_TESTS set: it needs the network.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { TinyEmitter } from 'tiny-emitter'
import { DefaultServiceRegistry } from '@eclipse-daanse/tsm'
import { TINY_EMITTER } from 'org.eclipse.daanse.board.app.lib.core'
import { VARIABLE_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.variable'
import { RestConnection } from 'org.eclipse.daanse.board.app.lib.connection.rest'
import { ODataStore } from '../src/classes/ODataStore'
import { parseMetadata } from '../src/metadata'
import { METADATA_PATH } from '../src/query'

/* Northwind's database is down at times; its $metadata is not. The demo service and TripPin answer rows. */
const NORTHWIND = 'https://services.odata.org/V4/Northwind/Northwind.svc'
const DEMO = 'https://services.odata.org/V4/OData/OData.svc'
/* Cuts its pages at 8 rows. */
const TRIPPIN = 'https://services.odata.org/V4/TripPinServiceRW'

function connectionTo(url: string) {
  const connection = new RestConnection()
  connection.init({ url, uid: url, name: url, type: 'rest' } as never)
  return connection
}

function storeOn(url: string, config: Record<string, unknown>) {
  const connection = connectionTo(url)
  const store = new ODataStore()
  ;(store as any).connectionRepository = { getConnection: () => connection }
  store.init({ type: 'odata', name: 'n', uid: 'u', connection: url, ...config })
  return store
}

describe.skipIf(!process.env.RUN_LIVE_TESTS)('OData against the public services of odata.org', () => {
  beforeAll(async () => {
    const services = new DefaultServiceRegistry()
    services.register(TINY_EMITTER, new TinyEmitter())
    services.register(VARIABLE_REPOSITORY, { getVariable: () => undefined } as never)
    const lib = await import('org.eclipse.daanse.board.app.lib.variables')
    lib.activate({ services, log: { debug() {}, info() {}, warn() {}, error() {} } } as never)
  })

  it('reads the entity sets of the Northwind $metadata', async () => {
    const answer = await connectionTo(NORTHWIND).fetch({ url: METADATA_PATH }, { headers: { Accept: 'application/json, application/xml;q=0.9' } })
    const model = parseMetadata(await answer.text())
    const products = model.entitySets.find((set) => set.name === 'Products')!
    expect(products.entityType.key).toEqual(['ProductID'])
    expect(products.entityType.navigationProperties.map((n) => n.name)).toContain('Category')
  }, 30000)

  it('reads a set with its options and a to-one expansion as columns', async () => {
    const store = storeOn(DEMO, {
      entitySet: 'Products', select: 'ID,Name,Price', filter: 'Price gt 3', orderBy: 'Price desc', expand: 'Supplier($select=Name)', top: 5,
    })
    const table = (await store.getData('DataTable')) as { headers: string[]; rows: unknown[][] }
    expect(store.lastFailure).toBeUndefined()
    expect(table.headers).toEqual(['ID', 'Name', 'Price', 'Supplier/Name'])
    expect(table.rows.length).toBeGreaterThan(1)
    const prices = table.rows.map((row) => Number(row[2]))
    expect(prices.every((price) => price > 3)).toBe(true)
    expect(prices).toEqual([...prices].sort((a, b) => b - a))
  }, 30000)

  it('follows the pages the service cuts up to $top', async () => {
    const store = storeOn(TRIPPIN, { entitySet: 'People', select: 'UserName', top: 12 })
    const rows = (await store.getData('object')) as { UserName: string }[]
    expect(store.lastFailure).toBeUndefined()
    expect(rows).toHaveLength(12)
    expect(new Set(rows.map((row) => row.UserName)).size).toBe(12)
  }, 30000)

  it('keeps the reason of the service for a filter it refuses', async () => {
    const store = storeOn(DEMO, { entitySet: 'Products', filter: 'NoSuchProperty eq 1' })
    expect(await store.getData('object')).toEqual([])
    expect(store.lastFailure?.status).toBe(400)
    expect(store.lastFailure?.message).toMatch(/NoSuchProperty/)
  }, 30000)
})
