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
 * ********************************************************************/

import { describe, expect, it } from 'vitest'
import { draw, type Look } from '../drawing'
import { asTable } from '../table'
import type { Layers } from '../kinds/sankey3d'
import { LOOK, problem } from './fixtures'

function layers(data: unknown, look: Partial<Look> = {}): Layers {
  const drawn = draw(asTable(data), { ...LOOK, ...look, kind: 'sankey3d' })
  if (!('layers' in drawn)) throw new Error(`drew no layers: ${'problem' in drawn ? drawn.problem : 'something else'}`)
  return drawn.layers
}

/* Year, family and department down: a layer per year, flows from family into department. */
const SALES = {
  headers: ['Caption', 'Unit Sales'],
  rows: [
    ['1997 - Food - Dairy', 30],
    ['1997 - Food - Snacks', 10],
    ['1997 - Drink - Beverages', 20],
    ['1998 - Food - Dairy', 10],
    ['1998 - Drink - Beverages', 40],
  ],
}

describe('flows in layers', () => {
  it('makes a layer of the first level and flows of the rest', () => {
    const drawn = layers(SALES)
    expect(drawn.layers.map((layer) => layer.name)).toEqual(['1997', '1998'])
    expect(drawn.stages).toBe(2)
    expect(drawn.layers[0].total).toBe(60)
    expect(drawn.layers[1].total).toBe(50)
  })

  it('has every node in every layer, at the same place, so the layers can be compared', () => {
    const drawn = layers(SALES)
    const [first, second] = drawn.layers
    expect(first.nodes.map((node) => node.name)).toEqual(second.nodes.map((node) => node.name))
    expect(first.nodes.map((node) => node.top)).toEqual(second.nodes.map((node) => node.top))
    // Snacks sold nothing in 1998: there, but with no height.
    const snacks = second.nodes.find((node) => node.name === 'Snacks')!
    expect(snacks.height).toBe(0)
  })

  it('orders each stage by what it holds over all layers, the largest first', () => {
    const drawn = layers(SALES)
    expect(drawn.layers[0].nodes.filter((node) => node.stage === 0).map((node) => node.name)).toEqual(['Drink', 'Food'])
  })

  it('stacks the flows of a node one under the other, from its top', () => {
    const food = layers(SALES).layers[0]
    const index = food.nodes.findIndex((node) => node.name === 'Food')
    const out = food.flows.filter((flow) => flow.source === index).sort((a, b) => a.from - b.from)
    expect(out[0].from).toBeCloseTo(food.nodes[index].top)
    expect(out[1].from).toBeCloseTo(out[0].from + out[0].width)
    expect(out[0].width + out[1].width).toBeCloseTo(food.nodes[index].height)
  })

  it('keeps every stage inside the height', () => {
    for (const layer of layers(SALES).layers) {
      for (const node of layer.nodes) {
        expect(node.top).toBeGreaterThanOrEqual(0)
        expect(node.top + node.height).toBeLessThanOrEqual(1 + 1e-9)
      }
    }
  })

  it('makes a layer of each column for rows of two levels', () => {
    const drawn = layers({
      headers: ['Caption', '1997', '1998'],
      rows: [
        ['Food - Dairy', 3, 4],
        ['Drink - Beverages', 5, 6],
      ],
    })
    expect(drawn.layers.map((layer) => layer.name)).toEqual(['1997', '1998'])
  })

  it('makes a layer of the member of time, wherever it stands in the row', () => {
    const member = (caption: string, level: string) => ({ Caption: caption, UName: `[${caption}]`, LName: level })
    const rows = [
      ['Food - 1997 - Dairy', 3],
      ['Food - 1998 - Dairy', 4],
    ]
    const rowProperties = Object.fromEntries(
      rows.map(([caption]) => {
        const [family, year, department] = String(caption).split(' - ')
        return [caption, [member(family, '[Product].[Family]'), member(year, '[Time].[Year]'), member(department, '[Product].[Department]')]]
      }),
    )
    const drawn = layers({ headers: ['Caption', 'Unit Sales'], rows, rowProperties, timeLevels: ['[Time].[Year]'] })
    expect(drawn.layers.map((layer) => layer.name)).toEqual(['1997', '1998'])
    expect(drawn.layers[0].nodes.map((node) => node.name)).toEqual(['Food', 'Dairy'])
  })

  it('needs labels with a layer and two stages', () => {
    expect(problem('sankey3d', { headers: ['Caption', 'Sales'], rows: [['Food', 1]] })).toBe('needsLayers')
  })

  it('says so when every cell is empty', () => {
    expect(problem('sankey3d', { headers: ['Caption', 'Sales'], rows: [['1997 - Food - Dairy', null]] })).toBe('noValues')
  })
})
