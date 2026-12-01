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
 * A table cut into parts by one member of its tuples.
 *
 * Two things are made of this. The frames of a timeline: the rows of
 * Drink - Q1, Drink - Q2, Food - Q1 ... become one table per quarter, each
 * with Drink and Food, and a chart draws one of them at a time. And the
 * cells of a chart repeated: Canada - Drink, USA - Drink ... become one
 * table per country, drawn side by side.
 *
 * A part is an ordinary table, so every kind draws it without knowing it
 * is one. The member the parts are cut by is taken out of each row's
 * caption and levels, and the member's own name becomes the part's label.
 */

import { columnsOf, toNumber, type Table } from './table'

export interface Part {
  /** The member the part stands for, as it is read: Q1, or 1997 › Q1 where Q1 alone would be two. */
  label: string
  table: Table
}

/** XMLA joins a tuple's captions with this; a part's captions are joined the same way. */
const JOIN = ' - '

/** Labels in the order they first come, with what belongs to each. */
function grouped<T>(entries: [string, T][]): Map<string, T[]> {
  const groups = new Map<string, T[]>()
  for (const [label, item] of entries) {
    const group = groups.get(label)
    if (group) group.push(item)
    else groups.set(label, [item])
  }
  return groups
}

const without = <T>(list: T[], at: number) => list.filter((_, index) => index !== at)

/** Where the member of time stands once the member at `at` is taken out: none if it was that one. */
const shifted = (time: number | undefined, at: number) =>
  time === undefined || time === at ? undefined : time > at ? time - 1 : time

/**
 * The parts by the member at a place in each row's tuple.
 *
 * The rows' captions are read through rowLevels, one level per member, as
 * a source like XMLA names them; a table without them - a CSV with two
 * label columns - is cut by the label column at that place instead. Fewer
 * than two parts, or rows that cannot be read so, give none.
 */
export function partsByRows(table: Table, at: number): Part[] {
  const { labels } = columnsOf(table)
  if (labels.length === 1 && table.rowLevels) {
    const label = labels[0]
    const levels = table.rows.map((row) => table.rowLevels!.get(String(row[label] ?? '')))
    if (!levels.every((each) => each && each.length > at && each.length > 1)) return []
    const groups = grouped(table.rows.map((row, index) => [levels[index]![at], { row, rest: without(levels[index]!, at) }]))
    if (groups.size < 2) return []
    return [...groups].map(([name, rows]) => {
      const rowLevels = new Map<string, string[]>()
      const cut = rows.map(({ row, rest }) => {
        const caption = rest.join(JOIN)
        rowLevels.set(caption, rest)
        return row.map((cell, column) => (column === label ? caption : cell))
      })
      return { label: name, table: { ...table, rows: cut, rowLevels, rowTime: shifted(table.rowTime, at) } }
    })
  }
  if (labels.length < 2 || at >= labels.length) return []
  const column = labels[at]
  const groups = grouped(table.rows.map((row) => [String(row[column] ?? '').trim(), row]))
  if (groups.size < 2) return []
  const headers = without(table.headers, column)
  return [...groups].map(([name, rows]) => ({
    label: name,
    table: { ...table, headers, rows: rows.map((row) => without(row, column)), rowTime: shifted(table.rowTime, at) },
  }))
}

/**
 * The parts by the member at a place in each column header's tuple: the
 * columns of numbers are shared out by that member, the label columns go
 * with every part. A header of that member alone keeps its name, since
 * nothing would be left of it - the race's columns of years, one per part.
 */
export function partsByColumns(table: Table, at: number): Part[] {
  const known = table.columnLevels
  if (!known) return []
  const { labels, numbers } = columnsOf(table)
  const levels = numbers.map((column) => known.get(table.headers[column] ?? ''))
  if (!levels.every((each) => each && each.length > at)) return []
  const groups = grouped(numbers.map((column, index) => [levels[index]![at], { column, rest: without(levels[index]!, at) }]))
  if (groups.size < 2) return []
  return [...groups].map(([name, columns]) => {
    const columnLevels = new Map<string, string[]>()
    const headers = [
      ...labels.map((column) => table.headers[column]),
      ...columns.map(({ column, rest }) => {
        const header = rest.length ? rest.join(JOIN) : table.headers[column]
        columnLevels.set(header, rest.length ? rest : [name])
        return header
      }),
    ]
    const kept = [...labels, ...columns.map(({ column }) => column)]
    return {
      label: name,
      table: {
        ...table,
        headers,
        rows: table.rows.map((row) => kept.map((column) => row[column])),
        columnLevels,
        columnTime: shifted(table.columnTime, at),
      },
    }
  })
}

/**
 * The frames of a timeline: the table's parts by its member of time, from
 * the rows if they have one, otherwise from the columns. None where the
 * source named no time, or where time is all there is to draw along.
 */
export function framesOf(table: Table): Part[] {
  let parts: Part[] = []
  if (table.rowTime !== undefined) parts = partsByRows(table, table.rowTime)
  if (!parts.length && table.columnTime !== undefined) parts = partsByColumns(table, table.columnTime)
  // A period nobody has a value in - 1998 asked beside 1997 - is one the cube does not hold, not one where everything fell to zero.
  return parts.filter((part) => holdsValues(part.table))
}

/** Whether any cell of a table holds a number - the labels aside. */
function holdsValues(table: Table): boolean {
  const { numbers } = columnsOf(table)
  return table.rows.some((row) => numbers.some((column) => toNumber(row[column]) !== null))
}

/**
 * The cells of a chart repeated: the parts by the outermost member of the
 * rows that is not time - or, with repeat by columns, of the headers.
 */
export function cellsOf(table: Table, by: 'rows' | 'columns'): Part[] {
  if (by === 'rows') return partsByRows(table, table.rowTime === 0 ? 1 : 0)
  return partsByColumns(table, table.columnTime === 0 ? 1 : 0)
}
