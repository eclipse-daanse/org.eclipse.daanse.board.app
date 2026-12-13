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
 * #1442: the OData store reads its entity set through the REST connection,
 * follows the pages the service cuts up to $top, keeps the service's reason
 * when it fails, and reads again when a variable of its filter changes.
 */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { TinyEmitter } from 'tiny-emitter'
import { DefaultServiceRegistry } from '@eclipse-daanse/tsm'
import { TINY_EMITTER } from 'org.eclipse.daanse.board.app.lib.core'
import { VARIABLE_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.variable'
import { CONNECTION_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.connection'
import { VariableEvents } from 'org.eclipse.daanse.board.app.lib.variables'
import { ODataStore } from '../src/classes/ODataStore'
import { activate, deactivate, ODATA_STORE_FACTORY, OdatastoreFactory } from '../src/index'

const log = { debug() {}, info() {}, warn() {}, error() {} }
const bus = new TinyEmitter()
const variables = new Map<string, { value: unknown; subscribe(): void; unsubscribe(): void }>()

beforeAll(async () => {
  // The variables of a filter are computed by lib.variables, booted as the runtime boots it.
  const services = new DefaultServiceRegistry()
  services.register(TINY_EMITTER, bus)
  services.register(VARIABLE_REPOSITORY, { getVariable: (name: string) => variables.get(name) } as never)
  const lib = await import('org.eclipse.daanse.board.app.lib.variables')
  lib.activate({ services, log } as never)
})

beforeEach(() => vi.spyOn(console, 'log').mockImplementation(() => {}))
afterEach(() => {
  variables.clear()
  vi.restoreAllMocks()
})

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

function storeOn(fetch: ReturnType<typeof vi.fn>, config: Record<string, unknown>) {
  const store = new ODataStore()
  ;(store as any).connectionRepository = { getConnection: () => ({ fetch }) }
  store.init({ type: 'odata', name: 'n', uid: 'u', connection: 'northwind', entitySet: 'Products', ...config })
  return store
}

describe('the OData store', () => {
  it('reads the set with its options, asking for JSON only', async () => {
    const fetch = vi.fn(async () => json({ value: [{ ProductID: 1, ProductName: 'Chai' }] }))
    const store = storeOn(fetch, { select: 'ProductID,ProductName', top: 10 })
    expect(await store.getData('object')).toEqual([{ ProductID: 1, ProductName: 'Chai' }])
    expect(fetch).toHaveBeenCalledWith({ url: '/Products?$select=ProductID,ProductName&$top=10' }, { headers: { Accept: 'application/json' } })
  })

  it('follows the pages the service cuts, up to $top', async () => {
    const page = (from: number, next?: string) => ({
      value: [from, from + 1].map((id) => ({ ProductID: id })),
      ...(next ? { '@odata.nextLink': next } : {}),
    })
    const fetch = vi.fn(async ({ url }: { url: string }) =>
      url.includes('skiptoken=2')
        ? json(page(3, 'https://services.odata.org/V4/Northwind/Northwind.svc/Products?$top=3&$skiptoken=4'))
        : json(page(1, 'https://services.odata.org/V4/Northwind/Northwind.svc/Products?$top=3&$skiptoken=2')),
    )
    const store = storeOn(fetch, { top: 3 })
    expect((await store.getData('object')) as unknown[]).toEqual([{ ProductID: 1 }, { ProductID: 2 }, { ProductID: 3 }])
    expect(fetch.mock.calls.map(([request]) => request.url)).toEqual(['/Products?$top=3', '/Products?$top=3&$skiptoken=2'])
  })

  it('answers a data table, with to-one expansions as columns', async () => {
    const fetch = vi.fn(async () => json({ value: [{ ProductID: 1, Category: { CategoryName: 'Beverages' } }] }))
    const store = storeOn(fetch, { expand: 'Category' })
    expect(await store.getData('DataTable')).toEqual({
      headers: ['ProductID', 'Category/CategoryName'],
      items: [{ ProductID: 1, 'Category/CategoryName': 'Beverages' }],
      rows: [[1, 'Beverages']],
    })
  })

  it('keeps the reason of the service when it fails, and answers no rows', async () => {
    const fetch = vi.fn(async () => json({ error: { code: '', message: "Could not find a property named 'Foo'." } }, 400))
    const store = storeOn(fetch, { filter: 'Foo eq 1' })
    expect(await store.getData('DataTable')).toEqual({ headers: [], items: [], rows: [] })
    expect(store.lastFailure).toEqual({ status: 400, message: "Could not find a property named 'Foo'." })
  })

  it('shares one read among those who ask while it runs', async () => {
    const fetch = vi.fn(async () => json({ value: [] }))
    const store = storeOn(fetch, {})
    await Promise.all([store.getData('object'), store.getData('DataTable')])
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('replaces the variables of the filter, and tells its subscribers when one changes', async () => {
    variables.set('minPrice', { value: 20, subscribe() {}, unsubscribe() {} })
    const fetch = vi.fn(async () => json({ value: [] }))
    const store = storeOn(fetch, { filter: 'UnitPrice gt $minPrice' })
    expect(store.path).toBe('/Products?$filter=UnitPrice%20gt%2020&$top=100')
    await store.getData('object')
    const told = vi.fn()
    store.subscribe(told)
    variables.get('minPrice')!.value = 30
    bus.emit(VariableEvents.VariableUpdated)
    expect(told).toHaveBeenCalled()
    // The next read asks with the new value.
    await store.getData('object')
    expect(fetch.mock.calls.map(([request]: any[]) => request.url)).toEqual([
      '/Products?$filter=UnitPrice%20gt%2020&$top=100',
      '/Products?$filter=UnitPrice%20gt%2030&$top=100',
    ])
  })
})

describe('the factory', () => {
  it('is registered under its service id and builds a store from a modelled configuration', () => {
    const services = new DefaultServiceRegistry()
    const fetch = vi.fn()
    services.register(CONNECTION_REPOSITORY, { getConnection: () => ({ fetch }) } as never)
    activate({ services, log } as never)
    const factory = services.getRequired<(config: unknown) => ODataStore>(ODATA_STORE_FACTORY)
    const config = OdatastoreFactory.eINSTANCE.createIODataStoreConfiguration()
    config.connection = 'northwind'
    config.entitySet = 'Products'
    // The model's defaults: a hundred rows, none passed over.
    expect([config.top, config.skip]).toEqual([100, 0])
    const store = factory(config)
    expect(store.path).toBe('/Products?$top=100')
    expect(() => factory({ connection: 'northwind' })).toThrow(/entity set/)
    deactivate({ services, log } as never)
    expect(services.has(ODATA_STORE_FACTORY)).toBe(false)
  })
})
