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
 * #1442: the settings of an OData data source offer the entity sets of
 * $metadata, read through the connection, and the properties and links of
 * the chosen one; what is picked is written as the text of the option.
 */
import { describe, it, expect, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { CONNECTION_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.connection'
import { DSelect } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import Settings from '../Settings.vue'

const METADATA = `<?xml version="1.0" encoding="utf-8"?>
<edmx:Edmx Version="4.0" xmlns:edmx="http://docs.oasis-open.org/odata/ns/edmx"><edmx:DataServices>
<Schema Namespace="NW" xmlns="http://docs.oasis-open.org/odata/ns/edm">
  <EntityType Name="Category"><Key><PropertyRef Name="CategoryID"/></Key><Property Name="CategoryID" Type="Edm.Int32" Nullable="false"/></EntityType>
  <EntityType Name="Product"><Key><PropertyRef Name="ProductID"/></Key>
    <Property Name="ProductID" Type="Edm.Int32" Nullable="false"/><Property Name="UnitPrice" Type="Edm.Decimal"/>
    <NavigationProperty Name="Category" Type="NW.Category"/></EntityType>
  <EntityContainer Name="C"><EntitySet Name="Products" EntityType="NW.Product"/><EntitySet Name="Categories" EntityType="NW.Category"/></EntityContainer>
</Schema></edmx:DataServices></edmx:Edmx>`

const connections = [
  { uid: 'northwind', name: 'Northwind', type: 'rest', config: { url: 'https://services.odata.org/V4/Northwind/Northwind.svc' } },
  { uid: 'mqtt', name: 'Broker', type: 'mqtt', config: {} },
]

function mountWith(fetch: ReturnType<typeof vi.fn>, config: Record<string, unknown>) {
  /* Each test its own connection instance: the metadata is kept per instance. */
  const connection = { fetch }
  const repository = { getConnection: () => connection, getConnectionModel: () => connections[0] }
  const state = reactive<any>(config)
  const wrapper = mount(Settings, {
    props: { config: state, connections },
    global: { provide: { [CONNECTION_REPOSITORY]: repository } },
  })
  return { wrapper, config: state }
}

const select = (wrapper: ReturnType<typeof mount>, label: string) =>
  wrapper.findAllComponents(DSelect).find((each) => each.props('label') === label)!

describe('the OData settings', () => {
  it('offer the REST connections only, and the entity sets $metadata lists', async () => {
    const fetch = vi.fn(async () => new Response(METADATA))
    const { wrapper } = mountWith(fetch, { connection: 'northwind', entitySet: '' })
    await flushPromises()
    expect(fetch).toHaveBeenCalledWith({ url: '/$metadata' }, { headers: { Accept: 'application/json, application/xml;q=0.9' } })
    expect(select(wrapper, 'Fields.connection').props('options')).toEqual([{ value: 'northwind', label: 'Northwind' }])
    expect(select(wrapper, 'Fields.entitySet').props('options')).toEqual([
      { value: 'Categories', label: 'Categories' },
      { value: 'Products', label: 'Products' },
    ])
    expect(wrapper.find('.odata-settings__error').exists()).toBe(false)
  })

  it('offer the properties and links of the chosen set, and write the picked ones as the option text', async () => {
    const fetch = vi.fn(async () => new Response(METADATA))
    const { wrapper, config } = mountWith(fetch, { connection: 'northwind', entitySet: 'Products', select: 'Gone' })
    await flushPromises()
    // A name the type does not have is kept selectable, not dropped.
    expect(select(wrapper, 'Fields.select').props('options').map((o: any) => o.value)).toEqual(['ProductID', 'UnitPrice', 'Gone'])
    expect(select(wrapper, 'Fields.expand').props('options').map((o: any) => o.value)).toEqual(['Category'])
    select(wrapper, 'Fields.select').vm.$emit('update:modelValue', ['ProductID', 'UnitPrice'])
    select(wrapper, 'Fields.expand').vm.$emit('update:modelValue', ['Category'])
    await flushPromises()
    expect(config.select).toBe('ProductID,UnitPrice')
    expect(config.expand).toBe('Category')
  })

  it('write top and skip as whole numbers, the default where the field is empty', async () => {
    const { wrapper, config } = mountWith(vi.fn(async () => new Response(METADATA)), { connection: 'northwind', entitySet: 'Products' })
    await flushPromises()
    const numbers = wrapper.findAll('input[type="number"]')
    await numbers[0].setValue('25.7')
    await numbers[1].setValue('')
    expect(config.top).toBe(25)
    expect(config.skip).toBe(0)
  })

  it('say why there are no entity sets, in the service words where it gave any', async () => {
    const fetch = vi.fn(async () => new Response('{"error":{"code":"","message":"Forbidden for you"}}', { status: 403 }))
    const { wrapper } = mountWith(fetch, { connection: 'northwind' })
    await flushPromises()
    expect(wrapper.find('.odata-settings__error').text()).toBe('Settings.failure.answered')
    expect(wrapper.findAllComponents({ name: 'DInput' }).some((input) => input.props('label') === 'Fields.entitySet')).toBe(true)
  })
})
