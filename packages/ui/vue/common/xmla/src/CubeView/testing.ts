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
 * Cellsets for tests, built from members rather than from an Execute
 * answer: the textbook cube of routes, sources and quarters with two
 * measures in every cell.
 */

import type { Cellset, CellsetMember } from 'org.eclipse.daanse.board.app.lib.datasource.xmla'

export const member = (uniqueName: string, levelNumber = 1, parentUniqueName: string | null = null): CellsetMember => ({
  uniqueName,
  caption: uniqueName.slice(uniqueName.lastIndexOf('[') + 1, -1),
  hierarchy: uniqueName.slice(0, uniqueName.indexOf(']') + 1),
  levelName: '',
  levelNumber,
  parentUniqueName,
})

/** A cellset from tuples per axis and a value per cell, axis 0 running fastest. */
export function cellsetOf(axes: CellsetMember[][][], value: (coords: number[]) => number | null): Cellset {
  const sizes = axes.map(a => a.length)
  const cells: Record<string, unknown> = {}
  const total = sizes.reduce((a, b) => a * b, 1)
  for (let ordinal = 0; ordinal < total; ordinal++) {
    let rest = ordinal
    const coords = sizes.map(size => {
      const at = rest % size
      rest = Math.floor(rest / size)
      return at
    })
    const v = value(coords)
    if (v !== null) cells[ordinal] = { Value: String(v), FmtValue: `#${v}` }
  }
  return {
    axes: axes.map((tuples, ordinal) => ({
      ordinal,
      positions: tuples.map((members, index) => ({
        index,
        members,
        key: members.map(m => m.uniqueName).join('|'),
        label: members.map(m => m.caption).join(' · '),
      })),
      rawTuples: [],
    })),
    cells,
    slicerAxis: null,
    axesInfo: [],
    slicerAxisInfo: null,
    cellInfo: null,
  }
}

/*
 * The textbook cube: two measures crossed with the quarters across, the
 * sources down, the routes into the depth.
 *   cell value = 1000*route + 100*source + 10*quarter + measure
 */
export const PACKAGES = member('[Measures].[Packages]')
export const LAST = member('[Measures].[Last]')
export const Q1 = member('[Time].[Q1]')
export const Q2 = member('[Time].[Q2]')
export const AFRICA = member('[Source].[Africa]', 2, '[Source].[Eastern]')
export const ASIA = member('[Source].[Asia]', 2, '[Source].[Eastern]')
export const EASTERN = member('[Source].[Eastern]', 1)
export const RAIL = member('[Route].[rail]')
export const AIR = member('[Route].[air]')

const columns = [
  [PACKAGES, Q1],
  [LAST, Q1],
  [PACKAGES, Q2],
  [LAST, Q2],
]
export const textbook = cellsetOf([columns, [[EASTERN], [AFRICA], [ASIA]], [[RAIL], [AIR]]], ([c, r, p]) => 1000 * p + 100 * r + 10 * (c >> 1) + (c & 1))
