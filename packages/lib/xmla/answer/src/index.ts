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
 * What an XMLA Execute answer is, and the shapes the board's widgets read
 * it in. Pure: no connection, no repository, no service registry - the
 * XMLA connection and data source build on it, and so can a page that runs
 * its statements itself and only wants a widget to draw the answer.
 */

export * from './Cellset'
export * from './Tabular'
export { pivotSlice, type PivotSliceParams } from './PivotSlice'
export { parseMdxRequest, parseRequestToTable } from './MdxRequestHelper'
export { optionalArrayToArray } from './array'
export { toLegacyEnvelope, toLegacyRecord } from './legacyEnvelope'
export {
  chartTable,
  chartDataOf,
  chartDatasets,
  seriesColor,
  LABEL_COLUMN,
  type ChartTable,
  type ChartTableOptions,
  type ChartData,
  type ChartDataset,
  type CategoriesAxis,
} from './chart'
export {
  readEnvelope,
  readCellset,
  toPivotTable,
  toDataTable,
  toChartData,
  type ExecuteAnswer,
  type PivotTableOptions,
  type PivotTableState,
  type DataTable,
  type ChartDataOptions,
} from './transform'
export {
  answeredHierarchies,
  dimensionOf,
  whereClauseOf,
  defaultMembersOf,
  defaultMembersStatement,
  hierarchyLabel,
  resolveDefaults,
  xmlaQueryDetails,
  cubeOf,
  type CubeContext,
  type CubeDimension,
  type CubeHierarchy,
  type DefaultsSource,
  type QueryDetailsOptions,
} from './details'
