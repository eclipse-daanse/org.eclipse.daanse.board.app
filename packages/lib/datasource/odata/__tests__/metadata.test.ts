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
 * #1442: the $metadata of a service, in both CSDL forms, read into entity
 * sets with their type, key, properties and links. The fixtures have the
 * form of Northwind (XML) and TripPin (JSON), shortened.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseMetadata } from '../src/metadata'

const fixture = (name: string) => readFileSync(join(__dirname, 'fixtures', name), 'utf-8')

describe('$metadata as CSDL XML', () => {
  const model = parseMetadata(fixture('northwind.metadata.xml'))

  it('lists the entity sets by name, with the type each holds', () => {
    expect(model.version).toBe('4.0')
    expect(model.entitySets.map((set) => [set.name, set.entityType.name])).toEqual([
      ['Categories', 'NorthwindModel.Category'],
      ['Discontinued', 'NorthwindModel.DiscontinuedProduct'],
      ['Products', 'NorthwindModel.Product'],
    ])
  })

  it('reads key, properties and links of a type, aliases resolved', () => {
    const product = model.entitySets.find((set) => set.name === 'Products')!.entityType
    expect(product.key).toEqual(['ProductID'])
    expect(product.properties.map((p) => [p.name, p.type, p.nullable, p.structured])).toEqual([
      ['ProductID', 'Edm.Int32', false, false],
      ['ProductName', 'Edm.String', false, false],
      ['UnitPrice', 'Edm.Decimal', true, false],
      ['Discontinued', 'Edm.Boolean', false, false],
      ['Dimensions', 'NorthwindModel.Size', true, true],
    ])
    expect(product.navigationProperties).toEqual([{ name: 'Category', target: 'NorthwindModel.Category', collection: false }])
    const category = model.entityTypes.get('NorthwindModel.Category')!
    expect(category.navigationProperties).toEqual([{ name: 'Products', target: 'NorthwindModel.Product', collection: true }])
  })

  it('folds a base type in: its key, properties and links come first', () => {
    const discontinued = model.entitySets.find((set) => set.name === 'Discontinued')!.entityType
    expect(discontinued.key).toEqual(['ProductID'])
    expect(discontinued.properties.map((p) => p.name)).toEqual(['ProductID', 'ProductName', 'UnitPrice', 'Discontinued', 'Dimensions', 'DiscontinuedDate'])
    expect(discontinued.navigationProperties.map((n) => n.name)).toEqual(['Category'])
  })

  it('refuses what is no CSDL, and a document type declaration', () => {
    expect(() => parseMetadata('<html><body>Not found</body></html>')).toThrow(/neither CSDL/)
    expect(() => parseMetadata('<edmx:Edmx xmlns:edmx="x"><broken>')).toThrow(/not well-formed/)
    expect(() => parseMetadata('<!DOCTYPE x [<!ENTITY a "b">]><edmx:Edmx xmlns:edmx="x"/>')).toThrow(/document type/)
  })
})

describe('$metadata as CSDL JSON', () => {
  const model = parseMetadata(fixture('trippin.metadata.json'))

  it('lists the entity sets of the container, not its singletons', () => {
    expect(model.version).toBe('4.01')
    expect(model.entitySets.map((set) => set.name)).toEqual(['People'])
  })

  it('reads strings without $Type, collections, nullability and links', () => {
    const person = model.entitySets[0].entityType
    expect(person.key).toEqual(['UserName'])
    expect(person.properties.map((p) => [p.name, p.type, p.nullable, p.structured])).toEqual([
      ['UserName', 'Edm.String', false, false],
      ['Age', 'Edm.Int64', true, false],
      ['Emails', 'Collection(Edm.String)', false, true],
    ])
    expect(person.navigationProperties).toEqual([
      { name: 'Friends', target: 'Trippin.Person', collection: true },
      { name: 'BestFriend', target: 'Trippin.Person', collection: false },
    ])
  })
})
