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

import { afterEach, describe, expect, it, vi } from 'vitest'
import 'reflect-metadata'
import type { QueryDefaults } from 'org.eclipse.daanse.board.app.lib.core'
import { toLegacyEnvelope } from 'org.eclipse.daanse.board.app.lib.xmla.answer'
import { XmlaStore } from './index'
import { MetadataStore } from './MetadataStorage'
import hierarchies from '../../../../xmla/answer/src/__tests__/fixtures/foodmart-hierarchies.json'
import defaultsAnswer from '../../../../xmla/answer/src/__tests__/fixtures/foodmart-defaults.xml?raw'
import noWhereAnswer from '../../../../xmla/answer/src/__tests__/fixtures/foodmart-no-where.xml?raw'

/*
 * The store says which statement its data came from - for the frame that
 * shows it under a widget - and asks the cube for the rest only when that
 * is opened.
 */

const STATEMENT = 'SELECT {[Measures].[Unit Sales]} ON COLUMNS, [Product].[Product Family].Members ON ROWS FROM [Sales]'

function store() {
  const connection = {
    url: 'https://demo.emondrian.com/xmla',
    catalogName: 'FoodMart',
    fetch: vi.fn(async ({ data }: { data: { mdx: string } }) =>
      toLegacyEnvelope(data.mdx.includes('.DefaultMember') ? defaultsAnswer : noWhereAnswer),
    ),
    // Metadata the time levels would ask for is not there: they are read without.
    getApi: async () => ({}),
  }
  const xmla = new XmlaStore()
  ;(xmla as unknown as { connectionRepository: unknown }).connectionRepository = { getConnection: () => connection }
  xmla.init({ uid: 'ds', name: 'ds', type: 'XMLA', connection: 'c', cube: 'Sales', useMdx: true, mdx: STATEMENT } as never)
  return { xmla, connection }
}

afterEach(() => vi.restoreAllMocks())

describe('XmlaStore query details', () => {
  it('has none before it ran anything', () => {
    expect(store().xmla.queryDetails()).toEqual([])
  })

  it('tells what it ran, where, and what the answer placed - and says so', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { xmla } = store()
    const listener = vi.fn()
    xmla.onQueryDetails(listener)

    await xmla.getData('DataTable')

    expect(listener).toHaveBeenCalledTimes(1)
    const [details] = xmla.queryDetails()
    expect(details).toMatchObject({
      language: 'MDX',
      statement: STATEMENT,
      server: 'https://demo.emondrian.com/xmla',
      catalog: 'FoodMart',
      cube: 'Sales',
    })
    expect(details!.explicit.map(h => [h.hierarchy, h.place])).toEqual([
      ['[Measures]', 'columns'],
      ['[Product]', 'rows'],
    ])
  })

  it('asks the cube for the defaults only when they are wanted', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const loadCube = vi
      .spyOn(MetadataStore.prototype, 'loadCubeContext')
      .mockResolvedValue({ hierarchies: hierarchies as never, dimensions: [{ DIMENSION_UNIQUE_NAME: '[Time]', DIMENSION_CAPTION: 'Zeit' }] as never })
    const { xmla, connection } = store()
    await xmla.getData('DataTable')
    const sent = connection.fetch.mock.calls.length
    expect(loadCube).not.toHaveBeenCalled()

    const defaults = await (xmla.queryDetails()[0]!.defaults as () => Promise<QueryDefaults>)()

    expect(connection.fetch.mock.calls.length).toBe(sent + 1)
    expect(connection.fetch.mock.calls.at(-1)![0].data.mdx).toMatch(/^SELECT \{\(.*\[Time\]\.DefaultMember.*\)\} ON COLUMNS FROM \[Sales\]$/)
    expect(defaults.implicit[0]).toMatchObject({ hierarchy: '[Time]', caption: 'Zeit · Time', member: '1997', isAll: false })
    expect(defaults.dimensions!.find(d => d.dimension === '[Time]')).toMatchObject({ caption: 'Zeit', kind: 'implicit' })
  })

  it('stops telling a listener that stopped listening', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { xmla } = store()
    const listener = vi.fn()
    const stop = xmla.onQueryDetails(listener)
    stop()
    await xmla.getData('DataTable')
    expect(listener).not.toHaveBeenCalled()
  })

  it('forgets the statement before one that failed', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { xmla, connection } = store()
    await xmla.getData('DataTable')
    const listener = vi.fn()
    xmla.onQueryDetails(listener)
    connection.fetch.mockRejectedValueOnce(new Error('offline'))
    await expect(xmla.getData('DataTable')).rejects.toThrow('offline')
    expect(xmla.queryDetails()).toEqual([])
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('keeps what others on this source show when one of them gives up on its request', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { xmla, connection } = store()
    await xmla.getData('DataTable')
    const request = new AbortController()
    connection.fetch.mockImplementationOnce(async () => {
      request.abort()
      throw new DOMException('given up', 'AbortError')
    })
    await expect(xmla.getData('DataTable', { signal: request.signal })).rejects.toThrow('given up')
    expect(xmla.queryDetails()[0]?.statement).toBe(STATEMENT)
  })

  it('tells the statement of each answer it handed out', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { xmla } = store()
    const first = await xmla.getData('DataTable')
    ;(xmla as unknown as { mdx: string }).mdx = `${STATEMENT} WHERE [Gender].[F]`
    const second = await xmla.getData('DataTable')
    expect(xmla.queryDetailsOf(first)?.[0]?.statement).toBe(STATEMENT)
    expect(xmla.queryDetailsOf(second)?.[0]?.statement).toContain('WHERE')
  })

  it('asks for the cube the statement ran on, even after the store moved to another', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const loadCube = vi
      .spyOn(MetadataStore.prototype, 'loadCubeContext')
      .mockResolvedValue({ hierarchies: hierarchies as never, dimensions: [] })
    const { xmla, connection } = store()
    await xmla.getData('DataTable')
    const details = xmla.queryDetails()[0]!
    ;(xmla as unknown as { cube: string }).cube = 'Warehouse'

    await (details.defaults as () => Promise<QueryDefaults>)()

    expect(loadCube).toHaveBeenCalledWith('FoodMart', 'Sales')
    // Not through the store's own metadata, which now reads the other cube.
    expect(loadCube.mock.contexts.every(context => context !== xmla.metadata)).toBe(true)
    expect(connection.fetch.mock.calls.at(-1)![0].data.mdx).toMatch(/FROM \[Sales\]$/)
  })
})
