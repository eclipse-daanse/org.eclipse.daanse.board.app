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
 * #1442: the query of an OData data source as a path, the paging of the
 * service followed, the answer read as rows and as a table.
 */
import { describe, it, expect } from 'vitest'
import { errorMessageOf, flatRowOf, nextPathOf, pageOf, queryPath, serviceRootOf, tableOf } from '../src/query'

describe('the query path', () => {
  it('is the entity set alone where no option is set', () => {
    expect(queryPath({ entitySet: 'Products' })).toBe('/Products')
    expect(queryPath({ entitySet: 'Products', select: ' ', top: 0, skip: 0 })).toBe('/Products')
  })

  it('carries every option that is set, in a readable encoding', () => {
    expect(
      queryPath({
        entitySet: 'Products',
        select: 'ProductName, UnitPrice',
        filter: "UnitPrice gt 20 and startswith(ProductName,'Ch')",
        orderBy: 'UnitPrice desc, ProductName',
        expand: 'Category',
        top: 25,
        skip: 50,
      }),
    ).toBe(
      "/Products?$select=ProductName,UnitPrice&$filter=UnitPrice%20gt%2020%20and%20startswith(ProductName,'Ch')" +
        '&$orderby=UnitPrice%20desc,ProductName&$expand=Category&$top=25&$skip=50',
    )
  })

  it('encodes what would break the URL', () => {
    expect(queryPath({ entitySet: 'Customers', filter: "Name eq 'A&B #1 + C'" })).toBe(
      "/Customers?$filter=Name%20eq%20'A%26B%20%231%20%2B%20C'",
    )
  })

  it('keeps an expand with options of its own whole', () => {
    expect(queryPath({ entitySet: 'Categories', expand: 'Products($select=ProductName;$top=2)' })).toBe(
      '/Categories?$expand=Products($select=ProductName%3B$top=2)',
    )
  })
})

describe('the service root', () => {
  it('is the address without $metadata, query or trailing slash', () => {
    expect(serviceRootOf('https://services.odata.org/V4/Northwind/Northwind.svc/$metadata')).toBe('https://services.odata.org/V4/Northwind/Northwind.svc')
    expect(serviceRootOf('https://example.org/odata/?x=1')).toBe('https://example.org/odata')
    expect(serviceRootOf('https://example.org/odata///#top')).toBe('https://example.org/odata')
    expect(serviceRootOf('https://example.org/odata/$METADATA?$format=json')).toBe('https://example.org/odata')
  })

  it('is found at once in an address of thousands of slashes, question marks or hashes', () => {
    const started = performance.now()
    serviceRootOf(`https://example.org${'/'.repeat(100_000)}a`)
    serviceRootOf(`https://example.org/${'#a'.repeat(100_000)}`)
    serviceRootOf(`https://example.org/${'?a'.repeat(100_000)}`)
    expect(performance.now() - started).toBeLessThan(500)
  })
})

describe('the next page', () => {
  it('is the path from the entity set on, of an absolute or a relative link', () => {
    expect(nextPathOf('https://services.odata.org/V4/Northwind/Northwind.svc/Products?$skiptoken=20', 'Products')).toBe('/Products?$skiptoken=20')
    expect(nextPathOf('Products?$skiptoken=20', 'Products')).toBe('/Products?$skiptoken=20')
  })

  it('is none without a link, or where the link does not name the set', () => {
    expect(nextPathOf(null, 'Products')).toBeNull()
    expect(nextPathOf('https://elsewhere.org/Other?$skiptoken=2', 'Products')).toBeNull()
    expect(nextPathOf('https://x.org/ProductsArchive?$skiptoken=2', 'Products')).toBeNull()
  })
})

describe('an answer', () => {
  it('is the rows of value, with the next link in either form', () => {
    expect(pageOf({ value: [{ a: 1 }], '@odata.nextLink': 'Products?$skiptoken=1' })).toEqual({ rows: [{ a: 1 }], nextLink: 'Products?$skiptoken=1' })
    expect(pageOf({ value: [], '@nextLink': 'n' }).nextLink).toBe('n')
    expect(pageOf({ ProductID: 1 })).toEqual({ rows: [{ ProductID: 1 }], nextLink: null })
  })

  it('gives the message of an OData error, JSON or XML', () => {
    expect(errorMessageOf('{"error":{"code":"","message":"Could not find a property named \'Foo\'."}}')).toBe("Could not find a property named 'Foo'.")
    expect(errorMessageOf('{"error":{"message":{"lang":"en","value":"Bad filter"}}}')).toBe('Bad filter')
    expect(errorMessageOf('<m:error xmlns:m="x"><m:code/><m:message xml:lang="en">Nope</m:message></m:error>')).toBe('Nope')
    expect(errorMessageOf('Internal Server Error')).toBeNull()
    expect(errorMessageOf('<error><message>Plain</message></error>')).toBe('Plain')
  })

  it('reads an answer of thousands of unclosed message tags at once', () => {
    const started = performance.now()
    expect(errorMessageOf('<message'.repeat(50_000))).toBeNull()
    expect(errorMessageOf('<m:message '.repeat(50_000))).toBeNull()
    expect(performance.now() - started).toBeLessThan(500)
  })
})

describe('a row as table columns', () => {
  it('spreads an expanded to-one link into Nav/Property and leaves out lists and annotations', () => {
    expect(
      flatRowOf({
        '@odata.etag': 'W/"1"',
        ProductID: 1,
        'UnitPrice@odata.type': '#Decimal',
        UnitPrice: 18,
        Category: { CategoryID: 1, CategoryName: 'Beverages', Products: [], '@odata.id': 'x' },
        Order_Details: [{ OrderID: 1 }],
      }),
    ).toEqual({ ProductID: 1, UnitPrice: 18, 'Category/CategoryID': 1, 'Category/CategoryName': 'Beverages' })
  })

  it('makes headers of every column any row has, in the order they come', () => {
    expect(tableOf([{ a: 1, b: 2 }, { a: 3, c: 4 }])).toEqual({
      headers: ['a', 'b', 'c'],
      items: [{ a: 1, b: 2 }, { a: 3, c: 4 }],
      rows: [
        [1, 2, null],
        [3, null, 4],
      ],
    })
  })
})
