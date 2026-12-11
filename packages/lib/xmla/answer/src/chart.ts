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
 * An answer as a chart reads it: categories along the axis, one series per
 * member of the other side. The board's chart composer, the XMLA store and
 * the workbench draw through this one mapping, and so does a page that
 * embeds the chart widget - a chart looks the same wherever it is drawn.
 */

import { numericValue, type SliceMatrix } from './Cellset'

/** A table as the chart composer and the chart widget read it. */
export interface ChartTable {
  headers: string[]
  rows: unknown[][]
  items: Record<string, unknown>[]
}

/** One series as Chart.js draws it; null is a gap. */
export interface ChartDataset {
  label: string
  data: (number | null)[]
  backgroundColor: string
  borderColor: string
}

/** What the chart widget draws: Chart.js data. */
export interface ChartData {
  labels: unknown[]
  datasets: ChartDataset[]
}

/** Which side of the answer becomes the categories along the axis. */
export type CategoriesAxis = 'rows' | 'columns'

/** The table's label column; not a caption any answer can carry. */
export const LABEL_COLUMN = '\u0000label'

/*
 * One colour per series, so a legend can tell them apart. A colour set on
 * the chart widget or its series still wins over these.
 */
const SERIES_COLORS = ['#4e79a7', '#f28e2b', '#e15759', '#76b7b2', '#59a14f', '#edc948', '#b07aa1', '#ff9da7', '#9c755f', '#bab0ac']

export function seriesColor(index: number): string {
  return SERIES_COLORS[index % SERIES_COLORS.length]!
}

/** Captions made unique: series and categories are keyed by them. */
function unique(labels: string[]): string[] {
  const seen = new Map<string, number>()
  return labels.map(label => {
    const count = (seen.get(label) ?? 0) + 1
    seen.set(label, count)
    return count === 1 ? label : `${label} (${count})`
  })
}

export interface ChartTableOptions {
  /** Rows (the default) or columns along the axis; the other side gives the series. */
  categoriesAxis?: CategoriesAxis
  /** Names the one series of an answer that has nothing on the other side. */
  valueLabel?: string
}

/**
 * A slice of an answer as the chart's table: one item per category, one
 * series per member of the other side, in the answer's order - so the n-th
 * series is the n-th tuple, which is what a series setting's seriesIndex
 * means. An answer with only columns has one series, its columns along the
 * axis, whichever side was asked for.
 */
export function chartTable(matrix: SliceMatrix, options: ChartTableOptions = {}): ChartTable {
  const { categoriesAxis = 'rows', valueLabel = 'Value' } = options
  const flat = matrix.rows.length === 0
  const byRows = flat || categoriesAxis === 'rows'
  const across = flat ? matrix.columns : byRows ? matrix.rows : matrix.columns
  const down = flat ? [] : byRows ? matrix.columns : matrix.rows
  const labels = unique(across.map(p => p.label))
  const series = flat ? [valueLabel] : unique(down.map(p => p.label))
  const value = (category: number, serie: number) => {
    const cell = flat
      ? matrix.cells[0]?.[category]
      : byRows
        ? matrix.cells[category]?.[serie]
        : matrix.cells[serie]?.[category]
    // An empty cell is a gap in the line, not a zero.
    return numericValue(cell ?? null) ?? undefined
  }
  const items = labels.map((label, category) => {
    const item: Record<string, unknown> = { [LABEL_COLUMN]: label }
    series.forEach((name, serie) => (item[name] = value(category, serie)))
    return item
  })
  const headers = [LABEL_COLUMN, ...series]
  return { headers, items, rows: items.map(item => headers.map(h => item[h])) }
}

/**
 * A table as Chart.js data: the label column along the axis, a dataset per
 * used set, coloured in order. The values are read as numbers, the items
 * left as they are - they belong to the table.
 */
export function chartDataOf(table: Pick<ChartTable, 'items'>, labelColumn: string, usedSets: string[]): ChartData {
  return {
    labels: table.items.map(item => item[labelColumn]),
    datasets: chartDatasets(table.items, usedSets),
  }
}

/**
 * One dataset per used column, coloured by its place. The value is read as
 * a number, not changed: the items are the table's own. A row a period lacks
 * is a gap.
 */
export function chartDatasets(items: (Record<string, unknown> | undefined)[], usedSets: string[]): ChartDataset[] {
  return usedSets.map((set, index) => ({
    label: set,
    data: items.map(item => (item === undefined ? null : Number(item[set]))),
    backgroundColor: seriesColor(index),
    borderColor: seriesColor(index),
  }))
}
