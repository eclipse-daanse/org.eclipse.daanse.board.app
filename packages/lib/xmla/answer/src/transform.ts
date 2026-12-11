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
 * An XMLA answer in the shapes the board's widgets read - PivotTable,
 * DataTable, ChartData - for whoever ran the statement themselves: a page
 * that embeds a widget, with its own XMLA client and its own cache. Nothing
 * here asks a server, holds a connection or needs a repository.
 *
 * The XMLA store, the chart composer and the workbench go through the same
 * functions, so a widget shows the same table or chart on such a page as it
 * does on a board.
 */

import { getSlice, parseCellset, sliceResponse, slicesOf, type Cellset, type LegacyNode, type SliceRef } from './Cellset'
import { chartDataOf, chartTable, LABEL_COLUMN, type CategoriesAxis, type ChartData } from './chart'
import { toLegacyEnvelope } from './legacyEnvelope'
import { parseRequestToTable } from './MdxRequestHelper'
import { pivotSlice } from './PivotSlice'
import { columnsOf, tabularRows } from './Tabular'

/**
 * An Execute answer as it may be at hand: the response body as text (what
 * XmlaClient.execute gives back), the envelope already read into objects
 * (what XMLAApi.getMDX gives back), or a cellset parsed from either.
 */
export type ExecuteAnswer = string | LegacyNode | Cellset

/** The first page and chapter: what a two-axis answer has anyway. */
const FIRST_SLICE: SliceRef = { axis2: 0, axis3: 0 }

function isCellset(answer: unknown): answer is Cellset {
  return !!answer && typeof answer === 'object' && Array.isArray((answer as Cellset).axes) && 'cells' in (answer as object)
}

/** The answer as the envelope object; a cellset has none, it was made from one. */
export function readEnvelope(answer: string | LegacyNode): LegacyNode {
  return typeof answer === 'string' ? toLegacyEnvelope(answer) : answer
}

/*
 * An answer of rows (DMV, DRILLTHROUGH) has a root without axes; eMondrian
 * answers a DMV Execute in a DiscoverResponse, as if it had been one.
 */
function holdsRows(envelope: LegacyNode): boolean {
  const result = (envelope?.Body?.ExecuteResponse ?? envelope?.Body?.DiscoverResponse)?.return
  const root = Array.isArray(result) ? result[0]?.root : result?.root
  return !!root && !root.Axes
}

/** The answer as a cellset, or null when it holds rows instead (DMV, DRILLTHROUGH). */
export function readCellset(answer: ExecuteAnswer): Cellset | null {
  if (isCellset(answer)) return answer
  const envelope = readEnvelope(answer)
  return holdsRows(envelope) ? null : parseCellset(envelope)
}

function cellsetOf(answer: ExecuteAnswer): Cellset {
  const cellset = readCellset(answer)
  if (!cellset) throw new Error('The answer holds rows, not a cellset')
  return cellset
}

export interface PivotTableOptions {
  /** Which page and chapter of an answer with more than two axes; the first by default. */
  slice?: SliceRef
  /** Member properties to show, as the designer passes them (DIMENSION_PROPERTIES of the query). */
  properties?: LegacyNode[]
  showRowsProperties?: boolean
  showColumnsProperties?: boolean
  /**
   * The members shown expanded or drilled into - the page keeps them, as it
   * runs the statements that expand them; the table draws their toggles.
   */
  expanded?: Partial<PivotTableState>
  /** Levels and dimensions of the hierarchies on pages and chapters, for their names in the navigator. */
  axisMetadata?: { levels: LegacyNode[]; dimensions: LegacyNode[] }
}

/** What the pivot table keeps of its members' state between answers. */
export interface PivotTableState {
  rowsExpandedMembers: LegacyNode[]
  rowsDrilldownMembers: LegacyNode[]
  columnsExpandedMembers: LegacyNode[]
  columnsDrilldownMembers: LegacyNode[]
}

/**
 * The answer as the pivot table reads it - the shape XmlaStore answers
 * getData('PivotTable') with. A free statement has no designer settings to
 * say what lies where: axis 0 is the columns and axis 1 the rows, which is
 * what the designer's settings come to as well.
 *
 * An answer with pages and chapters goes along whole, as the store hands
 * it over, so the table's navigator can show any slice without the page
 * running anything again; the table of the slice asked for is ready-made.
 */
export function toPivotTable(answer: ExecuteAnswer, options: PivotTableOptions = {}): LegacyNode {
  const cellset = cellsetOf(answer)
  const params = {
    rows: [],
    columns: [],
    measures: [],
    properties: options.properties ?? [],
    showRowsProperties: options.showRowsProperties ?? false,
    showColumnsProperties: options.showColumnsProperties ?? false,
  }
  const tableState: PivotTableState = {
    rowsExpandedMembers: [...(options.expanded?.rowsExpandedMembers ?? [])],
    rowsDrilldownMembers: [...(options.expanded?.rowsDrilldownMembers ?? [])],
    columnsExpandedMembers: [...(options.expanded?.columnsExpandedMembers ?? [])],
    columnsDrilldownMembers: [...(options.expanded?.columnsDrilldownMembers ?? [])],
  }
  const slice = options.slice ?? slicesOf(cellset)[0] ?? FIRST_SLICE
  const table = pivotSlice(cellset, slice, params)
  if (cellset.axes.length <= 2) return { ...table, tableState }
  return {
    ...table,
    cellset,
    sliceParams: params,
    axisMetadata: options.axisMetadata ?? { levels: [], dimensions: [] },
    tableState,
  }
}

/** What a table widget reads. */
export interface DataTable {
  headers: string[]
  rows: unknown[][]
  items?: Record<string, unknown>[]
  [more: string]: unknown
}

/**
 * The answer as a table. A cellset is read as the XMLA store reads it -
 * a row per tuple of axis 0 (`mainAxis` 1 turns it); an answer of rows
 * (DMV, DRILLTHROUGH) is that table as it came. A cellset with more than
 * two axes is first cut to one slice.
 */
export function toDataTable(answer: ExecuteAnswer, options: { mainAxis?: 0 | 1; slice?: SliceRef } = {}): DataTable {
  if (!isCellset(answer)) {
    const envelope = readEnvelope(answer)
    const cellset = holdsRows(envelope) ? null : parseCellset(envelope)
    if (!cellset) {
      const items = tabularRows(envelope)
      const headers = columnsOf(items)
      return { headers, items, rows: items.map(item => headers.map(h => item[h])) }
    }
    if (cellset.axes.length <= 2) return parseRequestToTable(envelope, options.mainAxis ?? 0)
    answer = cellset
  }
  // A parsed cellset: one slice of it, as the two-axis envelope pivotSlice reads too.
  return parseRequestToTable(sliceResponse(answer, options.slice ?? FIRST_SLICE), options.mainAxis ?? 0)
}

export interface ChartDataOptions {
  /** Rows (the default) or columns along the axis; the other side gives one series per tuple. */
  categoriesAxis?: CategoriesAxis
  /** Which page and chapter of an answer with more than two axes; the first by default. */
  slice?: SliceRef
  /** Formats the values of the cells, as getSlice does. */
  locale?: string
  /** Names the one series of an answer with only columns. */
  valueLabel?: string
}

/**
 * The answer as the chart widget reads it: by default a category per row
 * and a series per column tuple, the n-th series being the n-th tuple - so
 * a series setting's seriesIndex keeps meaning the same thing.
 */
export function toChartData(answer: ExecuteAnswer, options: ChartDataOptions = {}): ChartData {
  const matrix = getSlice(cellsetOf(answer), options.slice ?? FIRST_SLICE, options.locale)
  const table = chartTable(matrix, { categoriesAxis: options.categoriesAxis, valueLabel: options.valueLabel })
  return chartDataOf(table, LABEL_COLUMN, table.headers.slice(1))
}
