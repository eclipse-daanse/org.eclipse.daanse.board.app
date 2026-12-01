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

import { describe, expect, it } from 'vitest'
import type { RecognitionInput } from 'org.eclipse.daanse.board.app.lib.api.datasource'
import { recogniseOData } from '../recognise'

/* Answers recorded from https://services.odata.org/V4/Northwind/Northwind.svc, shortened. */
const ROOT = 'https://services.odata.org/V4/Northwind/Northwind.svc'
const CUSTOMERS = {
  '@odata.context': `${ROOT}/$metadata#Customers(CustomerID,CompanyName)`,
  value: [{ CustomerID: 'ALFKI', CompanyName: 'Alfreds Futterkiste' }],
}
const SERVICE_DOCUMENT = {
  '@odata.context': `${ROOT}/$metadata`,
  value: [
    { name: 'Categories', kind: 'EntitySet', url: 'Categories' },
    { name: 'Customers', kind: 'EntitySet', url: 'Customers' },
  ],
}
const METADATA =
  '<?xml version="1.0" encoding="utf-8"?><edmx:Edmx Version="4.0" xmlns:edmx="http://docs.oasis-open.org/odata/ns/edmx">' +
  '<edmx:DataServices><Schema Namespace="NorthwindModel" xmlns="http://docs.oasis-open.org/odata/ns/edm">' +
  '<EntityType Name="Category"><Key><PropertyRef Name="CategoryID" /></Key>' +
  '<Property Name="CategoryID" Type="Edm.Int32" Nullable="false" /></EntityType>' +
  '<EntityContainer Name="Entities"><EntitySet Name="Categories" EntityType="NorthwindModel.Category" /></EntityContainer>' +
  '</Schema></edmx:DataServices></edmx:Edmx>'

function input(address: string, body: string, json?: unknown): RecognitionInput {
  return {
    address,
    url: new URL(address),
    status: 200,
    contentType: json ? 'application/json;odata.metadata=minimal' : 'application/xml',
    header: () => null,
    body,
    json,
  }
}
const asJson = (address: string, json: unknown) => input(address, JSON.stringify(json), json)

describe('recognising an OData service', () => {
  it('reads service root and entity set from @odata.context, and the query options from the address', () => {
    const found = recogniseOData(
      asJson(`${ROOT}/Customers?$top=2&$select=CustomerID,CompanyName&$filter=Country eq 'Germany'`, CUSTOMERS),
    )

    expect(found?.connection).toEqual({ type: 'rest', config: { url: ROOT } })
    expect(found?.datasource).toEqual({
      name: 'Customers',
      config: { entitySet: 'Customers', select: 'CustomerID,CompanyName', filter: "Country eq 'Germany'", top: 2 },
    })
    expect(found?.reason).toEqual({ key: 'datasourceOdata:Recognised.context', values: { entitySet: 'Customers' } })
  })

  it('proposes the first entity set of a service document', () => {
    const found = recogniseOData(asJson(`${ROOT}/`, SERVICE_DOCUMENT))

    expect(found?.connection?.config.url).toBe(ROOT)
    expect(found?.datasource.config.entitySet).toBe('Categories')
  })

  it('recognises a $metadata document, with its first entity set', () => {
    const found = recogniseOData(input(`${ROOT}/$metadata`, METADATA))

    expect(found?.reason.key).toBe('datasourceOdata:Recognised.metadata')
    expect(found?.connection?.config.url).toBe(ROOT)
    expect(found?.datasource.config.entitySet).toBe('Categories')
  })

  it('does not claim a $metadata document it cannot read an entity set from', () => {
    expect(recogniseOData(input(`${ROOT}/$metadata`, '<edmx:Edmx Version="4.0"><broken'))).toBeUndefined()
  })

  it('leaves a plain JSON API alone', () => {
    expect(recogniseOData(asJson('https://api.open-meteo.com/v1/forecast?latitude=50', { hourly: {} }))).toBeUndefined()
    expect(recogniseOData(asJson('https://iot.hamburg.de/v1.1/Things', { value: [{ '@iot.id': 3 }] }))).toBeUndefined()
  })
})
