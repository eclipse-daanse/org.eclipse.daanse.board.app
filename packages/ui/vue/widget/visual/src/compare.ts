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
 * Two parts of a table against each other - two periods, or two members of
 * the rows or the columns - as the pivot table compares two slices: side by
 * side, side by side with their difference, or the difference alone.
 *
 * The parts are cut as a film cuts them (parts.ts) and then lined up, row
 * for row and column for column, so that A and B have the same rows in the
 * same order: a member only one of them has is there in both, empty in the
 * other. Drawn, each side is any table drawn as its kind; the difference is
 * a table of its own, drawn as the kind where the kind can show a value
 * below zero, and otherwise as bars to either side of zero.
 *
 * Nothing here touches a canvas.
 */

import { columnsOf, rowLabel, toNumber, type Table } from './table'
import { cellsOf, framesOf, type Part } from './parts'
import { draw, type Kind } from './drawing'
import { Context, type Drawing, type Look, type Option } from './context'
import { withAlpha } from './palettes'
import { steady } from './film'

export type CompareBy = 'time' | 'rows' | 'columns'
export type CompareLayout = 'sideBySide' | 'sideBySideDiff' | 'diffOnly'
export type DiffType = 'absolute' | 'percent' | 'both'
export type Display = 'chart' | 'table'

/** A setting as a board stores it: the enum's name (SIDE_BY_SIDE) or its literal (sideBySide). */
export function literalOf<T extends string>(stored: unknown, literals: readonly T[], fallback: T): T {
  const plain = (text: string) => text.toLowerCase().replace(/_/g, '')
  const wanted = plain(String(stored ?? ''))
  return literals.find((literal) => plain(literal) === wanted) ?? fallback
}

export const COMPARE_BY = ['time', 'rows', 'columns'] as const
export const LAYOUTS = ['sideBySide', 'sideBySideDiff', 'diffOnly'] as const
export const DIFF_TYPES = ['absolute', 'percent', 'both'] as const
export const DISPLAYS = ['chart', 'table'] as const

/**
 * The parts a table can be compared by. Time asked for where the table has
 * none falls back to the rows, and the rows to the columns: a comparison
 * that has something to compare beats one that names a problem.
 */
export function sidesOf(table: Table, by: CompareBy): { by: CompareBy; parts: Part[] } {
  const order: CompareBy[] = by === 'time' ? ['time', 'rows', 'columns'] : by === 'rows' ? ['rows', 'columns'] : ['columns', 'rows']
  for (const each of order) {
    const parts = each === 'time' ? framesOf(table) : cellsOf(table, each)
    if (parts.length > 1) return { by: each, parts }
  }
  return { by, parts: [] }
}

/** The two parts named, the first and the last where a name is empty or names none - and never one against itself. */
export function pairOf(parts: Part[], a: string, b: string): { a: Part; b: Part } | null {
  if (parts.length < 2) return null
  const named = (label: string) => parts.find((part) => part.label === label)
  const left = named(a) ?? parts[0]
  let right = named(b) ?? parts[parts.length - 1]
  if (right === left) right = parts.find((part) => part !== left)!
  return { a: left, b: right }
}

/** Two tables lined up: the same rows and the same columns of numbers, in the order they first come in either. */
export interface Aligned {
  /** The header of the column of labels. */
  label: string
  /** The rows, by their label. */
  rows: string[]
  /** The columns of numbers, by their header. */
  columns: string[]
  /** Each side's values, [row][column]; null where that side has none. */
  a: (number | null)[][]
  b: (number | null)[][]
  /** What the source said each row and column is made of, from either side. */
  rowLevels?: Map<string, string[]>
  columnLevels?: Map<string, string[]>
}

const JOIN = ' - '

export function align(a: Table, b: Table): Aligned {
  const read = (table: Table) => {
    const { labels, numbers } = columnsOf(table)
    const values = new Map<string, Map<string, number | null>>()
    for (const row of table.rows) {
      const label = rowLabel(row, labels, JOIN)
      const cells = values.get(label) ?? values.set(label, new Map()).get(label)!
      for (const column of numbers) cells.set(table.headers[column], toNumber(row[column]))
    }
    return { label: labels.length ? table.headers[labels[0]] : '', columns: numbers.map((column) => table.headers[column]), values }
  }
  const left = read(a)
  const right = read(b)
  const rows = [...new Set([...left.values.keys(), ...right.values.keys()])]
  const columns = [...new Set([...left.columns, ...right.columns])]
  const valuesOf = (side: typeof left) => rows.map((row) => columns.map((column) => side.values.get(row)?.get(column) ?? null))
  const merged = (one?: Map<string, string[]>, other?: Map<string, string[]>) => (one || other ? new Map([...(other ?? []), ...(one ?? [])]) : undefined)
  return {
    label: left.label || right.label,
    rows,
    columns,
    a: valuesOf(left),
    b: valuesOf(right),
    rowLevels: merged(a.rowLevels, b.rowLevels),
    columnLevels: merged(a.columnLevels, b.columnLevels),
  }
}

/** B against A: B minus A, or that as a share of A in percent - none where either side has no value, or A is nought for a share. */
export function change(a: number | null, b: number | null, type: 'absolute' | 'percent'): number | null {
  if (a === null || b === null) return null
  if (type === 'absolute') return b - a
  return a === 0 ? null : ((b - a) / Math.abs(a)) * 100
}

/** Whether a cell changed by more than the threshold: a value on one side only is a change of its own. */
export function changed(aligned: Aligned, row: number, column: number, threshold: number): boolean {
  const a = aligned.a[row][column]
  const b = aligned.b[row][column]
  if (a === null && b === null) return false
  if (a === null || b === null) return true
  return Math.abs(b - a) > threshold
}

/** The rows and columns shown: all of them, or those where anything changed. */
export function shownOf(aligned: Aligned, threshold: number, hideUnchanged: boolean): { rows: number[]; columns: number[] } {
  const rows = aligned.rows.map((_, index) => index)
  const columns = aligned.columns.map((_, index) => index)
  if (!hideUnchanged) return { rows, columns }
  return {
    rows: rows.filter((row) => columns.some((column) => changed(aligned, row, column, threshold))),
    columns: columns.filter((column) => rows.some((row) => changed(aligned, row, column, threshold))),
  }
}

/** One side, or the difference, as a table any kind draws: the rows and columns shown, in the same order on every side. */
export function tableOf(aligned: Aligned, side: 'a' | 'b' | 'absolute' | 'percent', shown = shownOf(aligned, 0, false)): Table {
  const value = (row: number, column: number) =>
    side === 'a' ? aligned.a[row][column] : side === 'b' ? aligned.b[row][column] : change(aligned.a[row][column], aligned.b[row][column], side)
  const table: Table = {
    headers: [aligned.label || ' ', ...shown.columns.map((column) => aligned.columns[column])],
    rows: shown.rows.map((row) => [aligned.rows[row], ...shown.columns.map((column) => value(row, column))]),
  }
  if (aligned.rowLevels) table.rowLevels = aligned.rowLevels
  if (aligned.columnLevels) table.columnLevels = aligned.columnLevels
  return table
}

export interface Comparison {
  /** What the sides are parts of, once a missing time has fallen back to the rows. */
  by: CompareBy
  /** Every part there is to choose from. */
  sides: string[]
  a: string
  b: string
  aligned: Aligned
  shown: { rows: number[]; columns: number[] }
}

export interface CompareSettings {
  by: CompareBy
  a: string
  b: string
  threshold: number
  hideUnchanged: boolean
}

export function compare(table: Table | null, settings: CompareSettings): Comparison | null {
  if (!table || !table.rows.length) return null
  const { by, parts } = sidesOf(table, settings.by)
  const pair = pairOf(parts, settings.a, settings.b)
  if (!pair) return null
  const aligned = align(pair.a.table, pair.b.table)
  return {
    by,
    sides: parts.map((part) => part.label),
    a: pair.a.label,
    b: pair.b.label,
    aligned,
    shown: shownOf(aligned, settings.threshold, settings.hideUnchanged),
  }
}

/** The kinds that show a value below zero as such, and so draw a difference as they draw anything. */
export const SIGNED: ReadonlySet<Kind> = new Set<Kind>(['bars3d', 'surface', 'waterfall', 'calendar', 'bar', 'line', 'area'])

export interface Drawings {
  a?: Drawing
  b?: Drawing
  diff?: Drawing
}

/**
 * What the layout puts side by side: A and B on one scale, so a colour
 * means the same value in both, and their difference - in percent only
 * when that alone is asked for.
 */
export function drawingsOf(comparison: Comparison, look: Look, layout: CompareLayout, diffType: DiffType): Drawings {
  const { aligned, shown } = comparison
  const drawings: Drawings = {}
  if (layout !== 'diffOnly') {
    drawings.a = draw(tableOf(aligned, 'a', shown), { ...look, title: '' })
    drawings.b = draw(tableOf(aligned, 'b', shown), { ...look, title: '' })
    steady(look.kind, [drawings.a, drawings.b])
  }
  if (layout !== 'sideBySide') {
    const type = diffType === 'percent' ? 'percent' : 'absolute'
    const table = tableOf(aligned, type, shown)
    drawings.diff = SIGNED.has(look.kind) ? draw(table, { ...look, title: '' }) : divergingBars(table, look, type)
  }
  return drawings
}

/** Where a change is up, and where it is down. */
export const RISE = '#2f9e6b'
export const FALL = '#d9534f'

/**
 * A difference as bars to either side of zero, one row of the table each:
 * green for what grew from A to B, red for what shrank. Several columns of
 * numbers are as many bars per row, in the palette's colours.
 */
export function divergingBars(table: Table, look: Look, type: 'absolute' | 'percent'): Drawing {
  if (!table.rows.length || table.headers.length < 2) return { problem: 'noValues' }
  const context = new Context(table, { ...look, title: '' })
  const values = table.headers.slice(1)
  if (table.rows.every((row) => row.slice(1).every((cell) => cell === null))) return { problem: 'noValues' }
  const signed = (value: number) => {
    const text = context.format(Math.abs(value))
    return `${value > 0 ? '+' : value < 0 ? '−' : ''}${text}${type === 'percent' ? ' %' : ''}`
  }
  const option: Option = context.base()
  const one = values.length === 1
  option.tooltip = {
    ...option.tooltip,
    trigger: 'axis',
    axisPointer: { type: 'shadow' },
    valueFormatter: (value: unknown) => (typeof value === 'number' ? signed(value) : '–'),
  }
  option.grid = { left: 8, right: 16, top: one ? 8 : 28, bottom: 8, containLabel: true }
  if (!one) option.legend = { top: 0, textStyle: { color: context.text }, data: values }
  // The first row at the top, as a table reads.
  const labels = table.rows.map((row) => String(row[0] ?? '')).reverse()
  option.yAxis = {
    type: 'category',
    data: labels,
    axisTick: { show: false },
    // The category axis stands at zero, the line either side of which the bars grow.
    axisLine: { onZero: true, lineStyle: { color: withAlpha(context.text, 0.45) } },
    axisLabel: { color: context.text },
  }
  option.xAxis = {
    type: 'value',
    axisLabel: { color: context.text, formatter: (value: number) => signed(value) },
    splitLine: { lineStyle: { color: context.faint } },
  }
  option.series = values.map((name, index) => ({
    type: 'bar',
    name,
    data: table.rows.map((row) => row[index + 1]).reverse(),
    barMaxWidth: 28,
    itemStyle: one
      ? { color: (params: { value: number | null }) => ((params.value ?? 0) < 0 ? FALL : RISE), borderRadius: 2 }
      : { borderRadius: 2 },
  }))
  return { option }
}
