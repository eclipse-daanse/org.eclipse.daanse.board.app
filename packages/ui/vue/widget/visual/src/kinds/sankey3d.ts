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
 * Flows in layers: one sankey per member of a further dimension, the
 * layers one behind the other in space.
 *
 * A sankey shows how a whole divides from one stage to the next - product
 * family into department, department into category. With a further
 * dimension beside them the flows differ per member of it: per year, per
 * country, per measure. Drawn flat, that is a sankey per member side by
 * side; drawn here, the layers stand one behind the other, every node at
 * the same place in each, so that a flow that thickens from one layer to
 * the next is seen to.
 *
 * What makes a layer:
 * - the member of time in a row, where the source says which one that is;
 * - otherwise the first level of a row whose label has three or more;
 * - otherwise, for rows of two levels and several columns of numbers, the
 *   columns - a layer per year or per measure across the top.
 *
 * Only the layout is made here, in plain numbers, without a canvas; the
 * view (layers-view.ts) builds the scene from it.
 */

import { columnNamed, toNumber } from '../table'
import { type Context, type Drawing } from '../context'

export interface LayerNode {
  name: string
  stage: number
  /** Where its slot begins, from the top, in shares of the height. */
  top: number
  /** Its height in this layer, in shares of the height. */
  height: number
  value: number
  colour: string
}

export interface LayerFlow {
  source: number
  target: number
  value: number
  /** Where it leaves its source and reaches its target, from the top, in shares of the height. */
  from: number
  to: number
  /** Its thickness, in shares of the height. */
  width: number
}

export interface FlowLayer {
  name: string
  nodes: LayerNode[]
  flows: LayerFlow[]
  total: number
}

/** What the view builds its scene from. */
export interface Layers {
  layers: FlowLayer[]
  /** How many stages, from left to right. */
  stages: number
  text: string
  title: string
  autoRotate: boolean
  showLabels: boolean
  format: (value: number) => string
}

/** The gaps between the nodes of a stage take this share of the height, together. */
const GAPS = 0.18

interface Path {
  layer: string
  steps: string[]
  value: number
}

/** Each row as the layer it belongs to and the steps it flows through, by the reading the table allows. */
function pathsOf(context: Context): Path[] | null {
  const { table, columns, look } = context
  const rows = table.rows.map((row) => ({ row, path: context.path(row) }))
  const valueColumn = columnNamed(table, look.valueColumn) ?? columns.numbers[0]
  if (valueColumn === undefined) return null
  const at = table.rowTime
  if (at !== undefined && rows.every(({ path }) => path.length >= 3 && path.length > at)) {
    return rows.map(({ row, path }) => ({ layer: path[at], steps: path.filter((_, place) => place !== at), value: toNumber(row[valueColumn]) ?? 0 }))
  }
  if (rows.every(({ path }) => path.length >= 3)) {
    return rows.map(({ row, path }) => ({ layer: path[0], steps: path.slice(1), value: toNumber(row[valueColumn]) ?? 0 }))
  }
  if (rows.every(({ path }) => path.length >= 2) && columns.numbers.length >= 2) {
    return columns.numbers.flatMap((column) =>
      rows.map(({ row, path }) => ({ layer: table.headers[column] ?? '', steps: path, value: toNumber(row[column]) ?? 0 })),
    )
  }
  return null
}

export function layersOf(context: Context): Layers | null {
  const paths = pathsOf(context)
  if (!paths) return null
  const names: string[] = []
  const flowsBy = new Map<string, Map<string, number>>()
  let stages = 0
  for (const { layer, steps, value } of paths) {
    if (value <= 0) continue
    if (!flowsBy.has(layer)) {
      names.push(layer)
      flowsBy.set(layer, new Map())
    }
    stages = Math.max(stages, steps.length)
    const flows = flowsBy.get(layer)!
    for (let stage = 0; stage + 1 < steps.length; stage++) {
      const key = `${stage}\u0000${steps[stage]}\u0000${steps[stage + 1]}`
      flows.set(key, (flows.get(key) ?? 0) + value)
    }
  }
  if (!names.length || stages < 2) return null

  // A node is as large as the larger of what comes in and what goes out, in each layer.
  type Size = Map<string, number>
  const sizes = new Map<string, Size>()
  const nodeKey = (stage: number, name: string) => `${stage}\u0000${name}`
  for (const layer of names) {
    const ins: Size = new Map()
    const outs: Size = new Map()
    for (const [key, value] of flowsBy.get(layer)!) {
      const [stage, source, target] = key.split('\u0000')
      const from = nodeKey(Number(stage), source)
      const to = nodeKey(Number(stage) + 1, target)
      outs.set(from, (outs.get(from) ?? 0) + value)
      ins.set(to, (ins.get(to) ?? 0) + value)
    }
    const size: Size = new Map()
    for (const key of new Set([...ins.keys(), ...outs.keys()])) size.set(key, Math.max(ins.get(key) ?? 0, outs.get(key) ?? 0))
    sizes.set(layer, size)
  }

  // Every node in every layer, in one order: by stage, the largest over all layers first. Its slot is as tall as it is at its largest.
  const largest = new Map<string, number>()
  const overall = new Map<string, number>()
  for (const size of sizes.values()) {
    for (const [key, value] of size) {
      largest.set(key, Math.max(largest.get(key) ?? 0, value))
      overall.set(key, (overall.get(key) ?? 0) + value)
    }
  }
  const keys = [...largest.keys()].sort((a, b) => Number(a.split('\u0000')[0]) - Number(b.split('\u0000')[0]) || overall.get(b)! - overall.get(a)!)
  const byStage = Array.from({ length: stages }, (_, stage) => keys.filter((key) => Number(key.split('\u0000')[0]) === stage))
  const tallest = Math.max(...byStage.map((list) => list.reduce((sum, key) => sum + largest.get(key)!, 0)))
  const crowd = Math.max(...byStage.map((list) => list.length))
  const gap = crowd > 1 ? GAPS / (crowd - 1) : 0
  const share = tallest > 0 ? (crowd > 1 ? 1 - GAPS : 1) / tallest : 0
  const slots = new Map<string, number>()
  for (const list of byStage) {
    // A stage with fewer nodes stands in the middle of the height.
    const height = list.reduce((sum, key) => sum + largest.get(key)! * share, 0) + gap * Math.max(0, list.length - 1)
    let top = (1 - height) / 2
    for (const key of list) {
      slots.set(key, top)
      top += largest.get(key)! * share + gap
    }
  }
  const set = context.palette.set
  const colourOf = new Map(keys.map((key, index) => [key, set[index % set.length]]))
  const index = new Map(keys.map((key, at) => [key, at]))

  const layers = names.map((name): FlowLayer => {
    const size = sizes.get(name)!
    const nodes = keys.map((key) => {
      const [stage, node] = key.split('\u0000')
      return { name: node, stage: Number(stage), top: slots.get(key)!, height: (size.get(key) ?? 0) * share, value: size.get(key) ?? 0, colour: colourOf.get(key)! }
    })
    // Leaving a node in the order of their targets, reaching one in the order of their sources: no flow crosses another at its ends.
    const entries = [...flowsBy.get(name)!].map(([key, value]) => {
      const [stage, source, target] = key.split('\u0000')
      return { source: index.get(nodeKey(Number(stage), source))!, target: index.get(nodeKey(Number(stage) + 1, target))!, value }
    })
    const outAt = new Map<number, number>()
    const inAt = new Map<number, number>()
    const flows: LayerFlow[] = entries.map((entry) => ({ ...entry, from: 0, to: 0, width: entry.value * share }))
    for (const flow of [...flows].sort((a, b) => a.source - b.source || a.target - b.target)) {
      const offset = outAt.get(flow.source) ?? 0
      flow.from = nodes[flow.source].top + offset
      outAt.set(flow.source, offset + flow.width)
    }
    for (const flow of [...flows].sort((a, b) => a.target - b.target || a.source - b.source)) {
      const offset = inAt.get(flow.target) ?? 0
      flow.to = nodes[flow.target].top + offset
      inAt.set(flow.target, offset + flow.width)
    }
    const total = nodes.filter((node) => node.stage === 0).reduce((sum, node) => sum + node.value, 0)
    return { name, nodes, flows, total }
  })

  return {
    layers,
    stages,
    text: context.text,
    title: context.look.title,
    autoRotate: context.look.autoRotate,
    showLabels: context.look.showLabels,
    format: context.format,
  }
}

export function sankey3d(context: Context): Drawing {
  const { table, columns } = context
  if (!columns.numbers.length) return { problem: 'needsNumbers' }
  const layers = layersOf(context)
  if (!layers) {
    const empty = table.rows.every((row) => columns.numbers.every((column) => toNumber(row[column]) === null))
    return { problem: empty ? 'noValues' : 'needsLayers' }
  }
  return { layers }
}
