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
import { beforeEach, describe, expect, it } from 'vitest'
import { CONNECTION_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.connection'
import { XMLA_TRAFFIC } from 'org.eclipse.daanse.board.app.lib.connection.xmla'
import { createWorkbench } from './workbench'
import { storeConnections } from './connections'

/*
 * Two servers, each with a catalog the other does not have. A request that
 * names the other one's catalog is refused, as Analysis Services and
 * eMondrian refuse it.
 */
const SERVERS: Record<string, { catalog: string; cube: string }> = {
  'https://ssas.test/msmdpump.dll': { catalog: 'AdventureWorks', cube: 'Adventure Works' },
  'https://mondrian.test/xmla': { catalog: 'FoodMart', cube: 'Sales' },
}

function services() {
  const live = new Map<string, any>()
  const sent: { url: string; requestType: string; catalog?: string }[] = []
  const repository = {
    registerConnection(uid: string, _type: string, config: { url: string }) {
      const own = SERVERS[config.url]!
      live.set(uid, {
        async getApi() {
          return {
            async discover(requestType: string, _restrictions: unknown, properties: Record<string, string> = {}) {
              sent.push({ url: config.url, requestType, catalog: properties.Catalog })
              if (properties.Catalog && properties.Catalog !== own.catalog) {
                throw new Error(`the server answered a SOAP fault: no database '${properties.Catalog}'`)
              }
              if (requestType === 'DBSCHEMA_CATALOGS') return [{ CATALOG_NAME: own.catalog }]
              if (requestType === 'MDSCHEMA_CUBES') return [{ CUBE_NAME: own.cube }]
              return []
            },
          }
        },
      })
    },
    removeConnection(uid: string) {
      live.delete(uid)
    },
    getConnection(uid: string) {
      if (!live.has(uid)) throw new Error('not registered')
      return live.get(uid)
    },
  }
  const registry = {
    getRequired(id: unknown) {
      if (id === CONNECTION_REPOSITORY) return repository
      if (id === XMLA_TRAFFIC) return { subscribe: () => () => {} }
      throw new Error(`no service ${String(id)}`)
    },
    get: () => undefined,
  }
  const log = { info() {}, warn() {}, error() {}, debug() {} }
  return { registry, log, sent }
}

beforeEach(() => {
  localStorage.clear()
  storeConnections([
    { uid: 'ssas', name: 'SSAS', url: 'https://ssas.test/msmdpump.dll', catalog: 'AdventureWorks', cube: 'Adventure Works', security: 'None' },
    { uid: 'mondrian', name: 'eMondrian', url: 'https://mondrian.test/xmla', catalog: 'FoodMart', cube: 'Sales', security: 'None' },
  ])
})

describe('switching the server', () => {
  it('asks the new server without the catalog of the one left behind, and lands on its own', async () => {
    const { registry, log, sent } = services()
    const wb = createWorkbench(registry as any, log as any)

    await wb.open('ssas')
    expect(wb.catalog.value).toBe('AdventureWorks')

    await wb.open('mondrian')

    expect(wb.connectionError.value).toBeNull()
    expect(wb.catalog.value).toBe('FoodMart')
    expect(wb.cube.value).toBe('Sales')
    expect(sent.filter(r => r.url === 'https://mondrian.test/xmla').every(r => r.catalog !== 'AdventureWorks')).toBe(true)

    await wb.open('ssas')
    expect(wb.connectionError.value).toBeNull()
    expect(wb.catalog.value).toBe('AdventureWorks')
  })
})
