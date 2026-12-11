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
import { parseCellset, type Cellset } from 'org.eclipse.daanse.board.app.lib.datasource.xmla'
import { AFRICA, AIR, ASIA, LAST, PACKAGES, Q1, Q2, RAIL, cellsetOf, member, textbook } from './testing'
import { cubeFaces, cubeShape, fitLayout, hierarchyCaption, placeOn, rotate, toggle, NOTHING } from './cube'
import sales from '../../../../../../lib/datasource/xmla/src/utils/__fixtures__/sales-4-axes.json'

describe('cubeShape', () => {
  const shape = cubeShape(textbook)

  it('takes the hierarchies apart, whatever axis they came on', () => {
    expect(shape.dimensions.map(d => d.hierarchy)).toEqual(['[Time]', '[Source]', '[Route]'])
    expect(shape.dimensions[0].members.map(m => m.caption)).toEqual(['Q1', 'Q2'])
  })

  it('keeps every measure apart from the edges', () => {
    expect(shape.measures.map(m => m.caption)).toEqual(['Packages', 'Last'])
  })

  it('finds a cell by its members, and each measure of it', () => {
    const at = { '[Time]': '[Time].[Q2]', '[Source]': '[Source].[Asia]', '[Route]': '[Route].[air]' }
    expect(shape.cell(at, '[Measures].[Packages]')?.value).toBe(1210)
    expect(shape.cell(at, '[Measures].[Last]')?.formatted).toBe('#1211')
  })

  it('steps a member in by how far below the top of its edge it sits', () => {
    expect(shape.dimensions[1].members.map(m => m.depth)).toEqual([0, 1, 1])
  })

  it('counts the cells it holds', () => {
    expect(shape.size).toBe(4 * 3 * 2)
  })
})

describe('the layout', () => {
  const shape = cubeShape(textbook)

  it('fills the edges in the order the hierarchies came', () => {
    expect(fitLayout(shape)).toEqual({ x: '[Time]', y: '[Source]', z: '[Route]', fixed: {} })
  })

  it('keeps a stored layout where its hierarchies are still there', () => {
    const kept = fitLayout(shape, { x: '[Route]', y: '[Gone]' })
    expect(kept.x).toBe('[Route]')
    // Down is open, and the rows of the query take it; the depth gets what is left.
    expect([kept.y, kept.z]).toEqual(['[Source]', '[Time]'])
  })

  it('swaps a hierarchy onto an edge with the one that lay there', () => {
    const moved = placeOn(shape, fitLayout(shape), '[Route]', 'x')
    expect(moved).toMatchObject({ x: '[Route]', y: '[Source]', z: '[Time]' })
  })

  it('turns a quarter: across goes down, down into the depth, the depth across', () => {
    expect(rotate(fitLayout(shape))).toMatchObject({ x: '[Route]', y: '[Time]', z: '[Source]' })
  })

  it('turns a flat cube between its two edges', () => {
    expect(rotate({ x: 'a', y: 'b', z: null, fixed: {} })).toEqual({ x: 'b', y: 'a', z: null, fixed: {} })
  })
})

describe('cubeFaces', () => {
  const shape = cubeShape(textbook)

  it('reads a cell by column, row and layer, for each measure', () => {
    const faces = cubeFaces(shape, fitLayout(shape))
    // Q2, Asia, air
    expect(faces.value(1, 2, 1, '[Measures].[Packages]')?.value).toBe(1210)
    expect(faces.value(1, 2, 1, '[Measures].[Last]')?.value).toBe(1211)
  })

  it('follows the edges when they are turned', () => {
    const faces = cubeFaces(shape, rotate(fitLayout(shape)))
    expect(faces.columns.map(c => c.caption)).toEqual(['rail', 'air'])
    // air across, Q2 down, Asia into the depth
    expect(faces.value(1, 1, 2, '[Measures].[Packages]')?.value).toBe(1210)
  })

  it('cuts an edge short and says by how much', () => {
    const faces = cubeFaces(shape, fitLayout(shape), { columns: 1, rows: 40, layers: 12 })
    expect(faces.columns).toHaveLength(1)
    expect(faces.clipped).toEqual({ columns: 1, rows: 0, layers: 0 })
  })

  it('holds a hierarchy off the cube at a member, and reads the cells there', () => {
    const fourth = cellsetOf(
      [[[PACKAGES, Q1], [PACKAGES, Q2]], [[AFRICA], [ASIA]], [[RAIL], [AIR]], [[member('[Year].[1997]')], [member('[Year].[1998]')]]],
      ([c, r, p, y]) => 10000 * y + 1000 * p + 100 * r + 10 * c,
    )
    const four = cubeShape(fourth)
    const layout = fitLayout(four)
    expect(layout.fixed).toEqual({ '[Year]': '[Year].[1997]' })
    const later = { ...layout, fixed: { '[Year]': '[Year].[1998]' } }
    expect(cubeFaces(four, later).value(1, 1, 1, '[Measures].[Packages]')?.value).toBe(11110)
  })

  it('draws an answer with fewer than three hierarchies as a flat cube', () => {
    const flat = cellsetOf([[[PACKAGES], [LAST]], [[AFRICA], [ASIA]]], ([c, r]) => 10 * r + c)
    const shape2 = cubeShape(flat)
    const layout = fitLayout(shape2)
    // The rows of the query stay rows; across, there is nothing left but the measures in each cell.
    expect(layout).toEqual({ x: null, y: '[Source]', z: null, fixed: {} })
    const faces = cubeFaces(shape2, layout)
    expect(faces.columns).toHaveLength(1)
    expect(faces.value(0, 1, 0, '[Measures].[Last]')?.value).toBe(11)
  })
})

describe('a real answer', () => {
  /* FoodMart's Sales cube with four axes: two measures, products, time, stores. */
  const cellset = parseCellset(sales) as Cellset
  const shape = cubeShape(cellset)

  it('has three edges, and both measures in every cell', () => {
    expect(shape.measures.map(m => m.caption)).toEqual(['Unit Sales', 'Store Sales'])
    expect(shape.dimensions).toHaveLength(3)
    expect(shape.size).toBeGreaterThan(0)
    const faces = cubeFaces(shape, fitLayout(shape))
    const values = shape.measures.map(m => faces.value(0, 0, 0, m.uniqueName))
    expect(values.every(v => v === null || typeof v.value === 'number')).toBe(true)
  })
})

describe('hierarchyCaption', () => {
  it('reads a hierarchy as people do', () => {
    expect(hierarchyCaption('[Store]')).toBe('Store')
    expect(hierarchyCaption('[Store].[Store]')).toBe('Store')
    expect(hierarchyCaption('[Time].[Weekly]')).toBe('Weekly')
  })
})

describe('toggle', () => {
  it('picks out, and picking again puts down', () => {
    const once = toggle(NOTHING, 'row', 2)
    expect(once.row).toBe(2)
    expect(toggle(once, 'row', 2).row).toBeNull()
  })
})
