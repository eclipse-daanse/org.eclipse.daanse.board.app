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

/**
 * A chart played through time, repeated side by side, or both: one drawing
 * per period and per cell.
 *
 * Every kind gets this without a line of its own. The table is cut into its
 * periods and its cells (parts.ts), each part is drawn as the kind draws any
 * table, and the drawings are then made to agree with each other: a colour
 * means the same value in every period and every cell, and a kind that lays
 * out its parts - the flows of a sankey, the tiles of a treemap - keeps them where they were, so
 * that between two periods only what changed moves.
 *
 * The kinds whose own axis is time have no timeline: the race has its own,
 * the calendar its days, the stream its steps, the candlestick its periods
 * along the axis. The kinds drawn by three.js are neither played nor
 * repeated - each would be a WebGL view of its own.
 */

import { draw, type Kind } from './drawing'
import type { Drawing, Look, Option } from './context'
import { cellsOf, framesOf, type Part } from './parts'
import type { Table } from './table'
import { steadySankey } from './kinds/sankey'
import { steadyTreemap } from './kinds/treemap'
import { steadyAxes, steadyPies } from './kinds/plain'

/** Kinds that draw time themselves, or are drawn by three.js. */
export const TIMELESS: ReadonlySet<Kind> = new Set<Kind>(['race', 'calendar', 'stream', 'cube', 'candlestick', 'sankey3d'])

/** Kinds that are not repeated: the race plays its own timeline, three.js views are heavy. */
export const SINGLE: ReadonlySet<Kind> = new Set<Kind>(['race', 'cube', 'sankey3d'])

/** Kinds that each take a WebGL context: fewer of them side by side, since a page has few. */
const WEBGL: ReadonlySet<Kind> = new Set<Kind>(['bars3d', 'surface', 'scatter3d'])

/** How many cells a chart repeated shows at most; the rest are named as not shown. */
export const MOST_CELLS = 16
const MOST_WEBGL_CELLS = 6

export interface Film {
  /** The periods, in the order they come; empty when the chart is not played. */
  frames: string[]
  /** The cells side by side, in the order they come; empty when the chart is not repeated. */
  cells: string[]
  /** How many more cells there were than are shown. */
  hidden: number
  /** One drawing per period and cell: drawings[period][cell], one of each when there are none. */
  drawings: Drawing[][]
}

/** How a kind's drawings are made to agree, beyond the shared scale every kind gets. */
const STEADY: Partial<Record<Kind, (options: Option[]) => void>> = {
  sankey: steadySankey,
  treemap: steadyTreemap,
  bar: steadyAxes,
  line: steadyAxes,
  area: steadyAxes,
  pie: steadyPies,
}

/** The labels of parts in the order they first come, across all the lists of them. */
function labelsOf(lists: Part[][]): string[] {
  const seen = new Set<string>()
  for (const list of lists) for (const part of list) seen.add(part.label)
  return [...seen]
}

/** A table cut into what a film draws: its periods, and the cells of each. */
export interface Cut {
  frames: Part[]
  /** Per period, its cells; empty lists when the chart is not repeated. */
  split: Part[][]
  /** The cells shown, in the order they first come. */
  cells: string[]
  /** How many more cells there were than are shown. */
  hidden: number
}

/**
 * How a table is cut, without drawing anything: what the widget lays out
 * its cells and its timeline by before it knows the size of each.
 *
 * The settings say whether it is played and repeated; the table says
 * whether it can be - a table without time has no periods, one whose rows
 * have one level has nothing to repeat by.
 */
export function cutOf(table: Table | null, look: Look): Cut | null {
  if (!table || !table.rows.length) return null
  const periods = look.timeline && !TIMELESS.has(look.kind) ? framesOf(table) : []
  const frames: Part[] = periods.length > 1 ? periods : [{ label: '', table }]
  const repeat = look.repeatBy !== 'none' && !SINGLE.has(look.kind)
  const split = frames.map((frame) => (repeat ? cellsOf(frame.table, look.repeatBy as 'rows' | 'columns') : []))
  const every = labelsOf(split)
  const most = WEBGL.has(look.kind) ? MOST_WEBGL_CELLS : MOST_CELLS
  const cells = every.length > 1 ? every.slice(0, most) : []
  return { frames, split, cells, hidden: cells.length ? every.length - cells.length : 0 }
}

/** The drawings of a table, as it is cut: one per period and cell. */
export function filmOf(table: Table | null, look: Look, cut = cutOf(table, look)): Film {
  if (!cut) return { frames: [], cells: [], hidden: 0, drawings: [[{ problem: 'noData' }]] }
  const { frames, split, cells, hidden } = cut
  // A cell repeated gets its member as its title; the widget writes the chart's own title once, above them all.
  const drawings = frames.map((frame, at) => {
    if (!cells.length) return [draw(frame.table, look)]
    const parts = new Map(split[at].map((part) => [part.label, part.table]))
    return cells.map((cell): Drawing => {
      const part = parts.get(cell)
      // A member with no row in this period: what the cube holds for it then is nothing.
      return part ? draw(part, { ...look, title: cell }) : { problem: 'noValues' }
    })
  })
  steady(look.kind, drawings.flat())
  return { frames: frames.length > 1 ? frames.map((frame) => frame.label) : [], cells, hidden, drawings }
}

/**
 * Drawings that agree: one scale from the lowest value of any of them to
 * the highest, so that a colour stands for the same value whatever is on
 * screen. Applied to drawings of the same kind - the periods of a film, the
 * cells of a chart repeated - and to nothing else.
 */
export function steady(kind: Kind, drawings: Drawing[]): void {
  const options = drawings.flatMap((drawing) => ('option' in drawing ? [drawing.option] : []))
  if (options.length < 2) return
  const maps = options.flatMap((option) => (Array.isArray(option.visualMap) ? option.visualMap : option.visualMap ? [option.visualMap] : []))
  const bounded = maps.filter((map) => typeof map.min === 'number' && typeof map.max === 'number')
  if (bounded.length > 1) {
    const min = Math.min(...bounded.map((map) => map.min as number))
    const max = Math.max(...bounded.map((map) => map.max as number))
    for (const map of bounded) {
      map.min = min
      map.max = max
    }
  }
  STEADY[kind]?.(options)
}

/**
 * How cells are laid out in a tile: as many columns as keep each cell
 * closest to the shape of a chart - a little wider than high - and the
 * size of each.
 */
export function gridOf(count: number, width: number, height: number): { columns: number; rows: number; width: number; height: number } {
  if (count <= 1 || width <= 0 || height <= 0) return { columns: 1, rows: 1, width, height }
  const WANTED = 1.4
  let best = { columns: 1, rows: count, width, height: height / count }
  let closest = Infinity
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns)
    const cell = { columns, rows, width: width / columns, height: height / rows }
    const off = Math.abs(Math.log(cell.width / cell.height / WANTED))
    if (off < closest - 1e-9) {
      closest = off
      best = cell
    }
  }
  return best
}
