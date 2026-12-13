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
 * #1442: the preview of an OData data source shows the entity sets of
 * $metadata with the chosen one marked, the query URL as it is sent, and
 * the rows of the store as a table - or the reason of the service.
 */
import { describe, it, expect, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { CONNECTION_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.connection'

let store: any
/* What a rebuild after a changed setting hands the preview. */
let rebuilt: any
vi.mock('org.eclipse.daanse.board.app.ui.vue.composables', async (original) => ({
  ...((await original()) as object),
  useTemporaryStore: (_type: string, _settings: unknown, target: { value: unknown }) => {
    // The repository builds the store after the preview is set up.
    void Promise.resolve().then(() => (target.value = store))
    return { update: () => (target.value = rebuilt) }
  },
}))

const METADATA = `<edmx:Edmx Version="4.0" xmlns:edmx="http://docs.oasis-open.org/odata/ns/edmx"><edmx:DataServices>
<Schema Namespace="NW" xmlns="http://docs.oasis-open.org/odata/ns/edm">
  <EntityType Name="Category"><Key><PropertyRef Name="CategoryID"/></Key><Property Name="CategoryID" Type="Edm.Int32"/></EntityType>
  <EntityType Name="Product"><Key><PropertyRef Name="ProductID"/></Key>
    <Property Name="ProductID" Type="Edm.Int32"/><Property Name="UnitPrice" Type="Edm.Decimal"/>
    <NavigationProperty Name="Category" Type="NW.Category"/></EntityType>
  <EntityContainer Name="C"><EntitySet Name="Products" EntityType="NW.Product"/><EntitySet Name="Categories" EntityType="NW.Category"/></EntityContainer>
</Schema></edmx:DataServices></edmx:Edmx>`

async function preview(config: Record<string, unknown>) {
  const { default: Preview } = await import('../Preview.vue')
  const connection = { fetch: vi.fn(async () => new Response(METADATA)) }
  const repository = {
    getConnection: () => connection,
    getConnectionModel: () => ({ config: { url: 'https://services.odata.org/V4/Northwind/Northwind.svc/' } }),
  }
  const dataSource = reactive({ type: 'odata', config: { connection: 'northwind', ...config } })
  const wrapper = mount(Preview, {
    props: { dataSource },
    global: { provide: { [CONNECTION_REPOSITORY]: repository } },
  })
  await flushPromises()
  return Object.assign(wrapper, { dataSource })
}

const rowsOf = (table: any) => table.findAll('tbody tr').map((tr: any) => tr.findAll('td').map((td: any) => td.text()))

describe('the OData preview', () => {
  it('shows the entity sets, the query URL and the rows the store reads', async () => {
    store = {
      path: '/Products?$top=2',
      getData: vi.fn(async () => ({ headers: ['ProductID', 'UnitPrice'], items: [{ ProductID: 1, UnitPrice: 18 }, { ProductID: 2, UnitPrice: 19 }] })),
    }
    const wrapper = await preview({ entitySet: 'Products' })
    expect(store.getData).toHaveBeenCalledWith('DataTable')
    const [sets, result] = wrapper.findAll('table')
    expect(rowsOf(sets)).toEqual([
      ['Categories', 'CategoryID', '1', '0'],
      ['Products', 'ProductID', '2', '1'],
    ])
    // The chosen set is marked.
    expect(sets.findAll('tbody tr').map((tr: any) => tr.attributes('aria-selected'))).toEqual(['false', 'true'])
    expect(wrapper.find('.odata-preview__url').text()).toBe('https://services.odata.org/V4/Northwind/Northwind.svc/Products?$top=2')
    expect(wrapper.text()).toContain('Preview.count')
    expect(rowsOf(result)).toEqual([
      ['1', '18'],
      ['2', '19'],
    ])
  })

  it('asks for another set as an unsaved change when one is clicked, without the options of the old one', async () => {
    store = { path: '/Products', getData: vi.fn(async () => ({ headers: [], items: [] })) }
    const wrapper = await preview({ entitySet: 'Products', select: 'UnitPrice', filter: 'UnitPrice gt 1', top: 5 })
    await wrapper.findAll('table')[0].findAll('tbody tr')[0].trigger('click')
    expect(wrapper.emitted('updateConfig')).toEqual([
      [{ connection: 'northwind', entitySet: 'Categories', select: '', expand: '', orderBy: '', filter: '', top: 5 }],
    ])
  })

  it('reads again from the rebuilt store when a setting changes while it is open', async () => {
    store = { path: '/Products?$top=100', getData: vi.fn(async () => ({ headers: ['ProductID'], items: [{ ProductID: 1 }] })) }
    rebuilt = { path: '/Products?$top=1', getData: vi.fn(async () => ({ headers: ['ProductID'], items: [{ ProductID: 7 }] })) }
    const wrapper = await preview({ entitySet: 'Products' })
    ;(wrapper.dataSource.config as Record<string, unknown>).top = 1
    await flushPromises()
    expect(rebuilt.getData).toHaveBeenCalledWith('DataTable')
    expect(wrapper.find('.odata-preview__url').text()).toBe('https://services.odata.org/V4/Northwind/Northwind.svc/Products?$top=1')
    expect(rowsOf(wrapper.findAll('table')[1])).toEqual([['7']])
  })

  it('says what the service answered when the read failed', async () => {
    store = {
      path: '/Products?$filter=Foo%20eq%201',
      lastFailure: { status: 400, message: "Could not find a property named 'Foo'." },
      getData: vi.fn(async () => ({ headers: [], items: [] })),
    }
    const wrapper = await preview({ entitySet: 'Products', filter: 'Foo eq 1' })
    expect(wrapper.find('.odata-preview__error').text()).toBe('Preview.failed')
    expect(wrapper.text()).not.toContain('Preview.count')
  })

  it('asks for a set where there is no store yet', async () => {
    store = null
    const wrapper = await preview({})
    expect(wrapper.text()).toContain('Preview.noQuery')
    expect(wrapper.findAll('table')).toHaveLength(1)
  })
})
