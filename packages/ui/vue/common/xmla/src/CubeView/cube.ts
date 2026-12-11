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
 * A cellset read as a cube: its hierarchies are the edges, its measures
 * what a cell holds.
 *
 * The axes of the answer do not decide the edges. A query can cross three
 * hierarchies on two axes, or spread them over three; either way there are
 * three hierarchies, and each can lie along any edge. So the answer is taken
 * apart into hierarchies first, and every cell is found again by the members
 * it stands at, never by its place on an axis.
 *
 * Measures are not an edge. All of them a query asks for are shown in
 * every cell, one under the other, wherever they sit in the query.
 */

import { combinationsOf, getCell, type Cellset, type CellValue, type CellsetMember } from 'org.eclipse.daanse.board.app.lib.datasource.xmla'

export const MEASURES = '[Measures]'

export interface CubeMember {
  uniqueName: string
  caption: string
  /** How far below the shallowest member of its edge it sits: 0 at the top. */
  depth: number
}

export interface CubeDimension {
  /** The hierarchy's unique name, as the members carry it. */
  hierarchy: string
  /** The hierarchy as people read it. */
  caption: string
  /** The axis of the answer it came on. */
  axis: number
  /** In the order the answer brought them. */
  members: CubeMember[]
}

export interface CubeShape {
  /** Every hierarchy except the measures, in the order they first appear. */
  dimensions: CubeDimension[]
  /** The measures the cells hold; empty where the query names none. */
  measures: CubeMember[]
  /** The cell at these members - one per dimension - and this measure. */
  cell(at: Record<string, string>, measure?: string): CellValue | null
  /** The number of cells the answer holds a value for. */
  size: number
}

/** "[Store].[Store Type]" reads as "Store Type"; "[Time]" as "Time". */
export function hierarchyCaption(uniqueName: string): string {
  const parts = uniqueName.replace(/^\[|\]$/g, '').split('].[')
  const unique = parts.filter((part, i) => i === 0 || part !== parts[i - 1])
  return unique.length > 1 && unique[0] === unique[unique.length - 1] ? unique[0] : unique[unique.length - 1]
}

const keyOf = (members: string[], measure: string) => `${members.join('\u001f')}\u001e${measure}`

/** The cellset as edges and cells. */
export function cubeShape(cellset: Cellset): CubeShape {
  const found = new Map<string, { axis: number; members: Map<string, CellsetMember> }>()
  const measures = new Map<string, CellsetMember>()

  for (const axis of cellset.axes) {
    for (const position of axis.positions) {
      for (const member of position.members) {
        if (member.hierarchy === MEASURES) {
          if (!measures.has(member.uniqueName)) measures.set(member.uniqueName, member)
          continue
        }
        let entry = found.get(member.hierarchy)
        if (!entry) found.set(member.hierarchy, (entry = { axis: axis.ordinal, members: new Map() }))
        if (!entry.members.has(member.uniqueName)) entry.members.set(member.uniqueName, member)
      }
    }
  }

  const dimensions: CubeDimension[] = [...found].map(([hierarchy, { axis, members }]) => {
    const all = [...members.values()]
    const top = Math.min(...all.map(m => m.levelNumber ?? 0))
    return {
      hierarchy,
      caption: hierarchyCaption(hierarchy),
      axis,
      members: all.map(m => ({ uniqueName: m.uniqueName, caption: m.caption, depth: (m.levelNumber ?? 0) - top })),
    }
  })
  const order = dimensions.map(d => d.hierarchy)

  // Every cell, filed under the members it stands at.
  const cells = new Map<string, CellValue>()
  if (cellset.axes.length) {
    for (const coords of combinationsOf(cellset, 0)) {
      const value = getCell(cellset, coords)
      if (!value) continue
      const at: Record<string, string> = {}
      let measure = ''
      coords.forEach((index, axis) => {
        for (const member of cellset.axes[axis].positions[index]?.members ?? []) {
          if (member.hierarchy === MEASURES) measure = member.uniqueName
          else at[member.hierarchy] = member.uniqueName
        }
      })
      cells.set(keyOf(order.map(h => at[h] ?? ''), measure), value)
    }
  }

  return {
    dimensions,
    measures: [...measures.values()].map(m => ({ uniqueName: m.uniqueName, caption: m.caption, depth: 0 })),
    cell(at, measure = '') {
      return cells.get(keyOf(order.map(h => at[h] ?? ''), measure)) ?? null
    },
    size: cells.size,
  }
}

/* ---- which hierarchy lies along which edge ------------------------- */

/**
 * What a viewer chooses: the hierarchy across the front, down the front and
 * into the depth, and for every other hierarchy the member it is held at.
 * Null where the answer has no hierarchy left for an edge.
 */
export interface CubeLayout {
  x: string | null
  y: string | null
  z: string | null
  /** The member each remaining hierarchy is held at. */
  fixed: Record<string, string>
}

export type Edge = 'x' | 'y' | 'z'
export const EDGES: Edge[] = ['x', 'y', 'z']

/**
 * A layout that fits this shape. What a stored layout says is kept where
 * the hierarchy is still there. An edge left open takes the hierarchy that
 * came on its axis of the answer - columns across, rows down, pages into
 * the depth - so the cube starts out as the query was written; what is
 * still open then is filled in the order the hierarchies came.
 */
export function fitLayout(shape: CubeShape, wanted: Partial<CubeLayout> = {}): CubeLayout {
  const names = shape.dimensions.map(d => d.hierarchy)
  const used = new Set<string>()
  const layout: CubeLayout = { x: null, y: null, z: null, fixed: {} }
  for (const edge of EDGES) {
    const name = wanted[edge]
    if (name && names.includes(name) && !used.has(name)) {
      layout[edge] = name
      used.add(name)
    }
  }
  EDGES.forEach((edge, axis) => {
    if (layout[edge]) return
    const own = shape.dimensions.find(d => d.axis === axis && !used.has(d.hierarchy))
    if (own) {
      layout[edge] = own.hierarchy
      used.add(own.hierarchy)
    }
  })
  for (const edge of EDGES) {
    if (layout[edge]) continue
    const next = names.find(name => !used.has(name))
    if (next) {
      layout[edge] = next
      used.add(next)
    }
  }
  for (const dimension of shape.dimensions) {
    if (used.has(dimension.hierarchy)) continue
    const kept = wanted.fixed?.[dimension.hierarchy]
    const known = dimension.members.some(m => m.uniqueName === kept)
    layout.fixed[dimension.hierarchy] = known ? kept! : (dimension.members[0]?.uniqueName ?? '')
  }
  return layout
}

/** The layout with a hierarchy moved to an edge; what lay there takes its place. */
export function placeOn(shape: CubeShape, layout: CubeLayout, hierarchy: string, edge: Edge): CubeLayout {
  const from = EDGES.find(e => layout[e] === hierarchy)
  const next: Partial<CubeLayout> = { x: layout.x, y: layout.y, z: layout.z, fixed: { ...layout.fixed } }
  const displaced = layout[edge]
  next[edge] = hierarchy
  if (from) next[from] = displaced
  else if (displaced) {
    // Off the cube now: held at its first member.
    next.fixed![displaced] = shape.dimensions.find(d => d.hierarchy === displaced)?.members[0]?.uniqueName ?? ''
  }
  delete next.fixed![hierarchy]
  return fitLayout(shape, next)
}

/** Turned a quarter: across becomes down, down the depth, the depth across. */
export function rotate(layout: CubeLayout): CubeLayout {
  const fixed = { ...layout.fixed }
  // A flat cube has only two edges to turn between.
  if (!layout.z) return { x: layout.y, y: layout.x, z: null, fixed }
  return { x: layout.z, y: layout.x, z: layout.y, fixed }
}

/* ---- the faces ---------------------------------------------------- */

/** A member of an edge, or the one stand-in an edge without a hierarchy has. */
export interface EdgeMember extends CubeMember {
  index: number
}

export interface CubeFaces {
  columns: EdgeMember[]
  rows: EdgeMember[]
  layers: EdgeMember[]
  /** Whether an edge was cut short to stay readable. */
  clipped: { columns: number; rows: number; layers: number }
  /** The value of the cell at this column, row and layer, for a measure. */
  value(column: number, row: number, layer: number, measure?: string): CellValue | null
}

export interface FaceLimits {
  columns: number
  rows: number
  layers: number
}

export const DEFAULT_LIMITS: FaceLimits = { columns: 24, rows: 40, layers: 12 }

const STAND_IN: EdgeMember[] = [{ uniqueName: '', caption: '', depth: 0, index: 0 }]

/** The members along each edge, and a way to the cells between them. */
export function cubeFaces(shape: CubeShape, layout: CubeLayout, limits: FaceLimits = DEFAULT_LIMITS): CubeFaces {
  const membersOf = (hierarchy: string | null): EdgeMember[] => {
    const dimension = shape.dimensions.find(d => d.hierarchy === hierarchy)
    return dimension ? dimension.members.map((m, index) => ({ ...m, index })) : STAND_IN
  }
  const all = { columns: membersOf(layout.x), rows: membersOf(layout.y), layers: membersOf(layout.z) }
  const columns = all.columns.slice(0, limits.columns)
  const rows = all.rows.slice(0, limits.rows)
  const layers = all.layers.slice(0, limits.layers)

  return {
    columns,
    rows,
    layers,
    clipped: {
      columns: all.columns.length - columns.length,
      rows: all.rows.length - rows.length,
      layers: all.layers.length - layers.length,
    },
    value(column, row, layer, measure) {
      const at: Record<string, string> = { ...layout.fixed }
      if (layout.x) at[layout.x] = columns[column]?.uniqueName ?? ''
      if (layout.y) at[layout.y] = rows[row]?.uniqueName ?? ''
      if (layout.z) at[layout.z] = layers[layer]?.uniqueName ?? ''
      return shape.cell(at, measure)
    },
  }
}

/* ---- the drawing -------------------------------------------------- */

/**
 * The cube is drawn in oblique projection, as in a textbook: the front face
 * flat, the depth running up and to the right. These are the measures of
 * one cell on each face, and how far back a layer reaches.
 */
export interface CubeGeometry {
  /** Width and height of a cell on the front face. */
  cellWidth: number
  cellHeight: number
  /** How far back one layer reaches, before it is projected. */
  layerDepth: number
  /** The projection of one unit of depth: right, and up. */
  slantX: number
  slantY: number
  /** Room for the row captions on the left and the column captions on top. */
  rowHeader: number
  columnHeader: number
}

export function geometryFor(measures: number, rowDepth: number): CubeGeometry {
  const lines = Math.max(1, measures)
  return {
    cellWidth: 84,
    cellHeight: 14 + 16 * lines,
    layerDepth: 44,
    slantX: Math.cos(Math.PI / 6),
    slantY: Math.sin(Math.PI / 6),
    rowHeader: 120 + 12 * rowDepth,
    columnHeader: 26,
  }
}

/**
 * The SVG transform that lays a face's own flat coordinates onto the
 * drawing, so text written there leans with the face. On the top face x
 * runs along the columns and y is negative going back into the depth: y
 * still points down the page, and the text stays the right way up. On the
 * side face x runs back into the depth and y down the rows.
 */
export function topFace(g: CubeGeometry, originX: number, originY: number): string {
  return `matrix(1 0 ${-g.slantX} ${g.slantY} ${originX} ${originY})`
}

export function sideFace(g: CubeGeometry, originX: number, originY: number): string {
  return `matrix(${g.slantX} ${-g.slantY} 0 1 ${originX} ${originY})`
}

/** What the viewer has picked out: a row, a column, a layer, or one cell. */
export interface CubeSelection {
  column: number | null
  row: number | null
  layer: number | null
}

export const NOTHING: CubeSelection = { column: null, row: null, layer: null }

/** Picking what is picked already puts it down again. */
export function toggle(selection: CubeSelection, part: keyof CubeSelection, index: number): CubeSelection {
  return { ...selection, [part]: selection[part] === index ? null : index }
}
