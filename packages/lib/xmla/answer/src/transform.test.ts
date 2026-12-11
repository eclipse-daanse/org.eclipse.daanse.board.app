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
import { describe, expect, it } from 'vitest'
import { parseCellset, type Cellset } from './Cellset'
import { toLegacyEnvelope } from './legacyEnvelope'
import { parseRequestToTable } from './MdxRequestHelper'
import { pivotSlice } from './PivotSlice'
import { readCellset, toChartData, toDataTable, toPivotTable } from './transform'
import sales from './__fixtures__/sales-4-axes.json'

const member = (hierarchy: string, unique: string, caption: string) =>
  `<Member Hierarchy="${hierarchy}"><UName>${unique}</UName><Caption>${caption}</Caption><LName>${hierarchy}.[L]</LName><LNum>0</LNum></Member>`
const cell = (ordinal: number, value: number) =>
  `<Cell CellOrdinal="${ordinal}"><Value xsi:type="xsd:double">${value}</Value><FmtValue>${value}</FmtValue></Cell>`

/*
 * SELECT {[Measures].[Unit Sales], [Measures].[Store Sales]} ON 0,
 *        {[Time].[1997], [Time].[1998]} ON 1 FROM [Sales]
 * as the server sends it - the text XmlaClient.execute hands back.
 */
const XML =
  '<?xml version="1.0"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>' +
  '<ExecuteResponse xmlns="urn:schemas-microsoft-com:xml-analysis"><return>' +
  '<root xmlns="urn:schemas-microsoft-com:xml-analysis:mddataset" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">' +
  '<OlapInfo><AxesInfo><AxisInfo name="Axis0"><HierarchyInfo name="[Measures]"/></AxisInfo><AxisInfo name="Axis1"><HierarchyInfo name="[Time]"/></AxisInfo></AxesInfo></OlapInfo>' +
  '<Axes>' +
  '<Axis name="Axis0"><Tuples>' +
  `<Tuple>${member('[Measures]', '[Measures].[Unit Sales]', 'Unit Sales')}</Tuple>` +
  `<Tuple>${member('[Measures]', '[Measures].[Store Sales]', 'Store Sales')}</Tuple>` +
  '</Tuples></Axis>' +
  '<Axis name="Axis1"><Tuples>' +
  `<Tuple>${member('[Time]', '[Time].[1997]', '1997')}</Tuple>` +
  `<Tuple>${member('[Time]', '[Time].[1998]', '1998')}</Tuple>` +
  '</Tuples></Axis>' +
  '</Axes>' +
  `<CellData>${cell(0, 10)}${cell(1, 20)}${cell(2, 30)}${cell(3, 40)}</CellData>` +
  '</root></return></ExecuteResponse></soap:Body></soap:Envelope>'

/* An answer of rows, as DRILLTHROUGH or a DMV statement gives. */
const ROWS_XML =
  '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>' +
  '<ExecuteResponse xmlns="urn:schemas-microsoft-com:xml-analysis"><return><root xmlns="urn:schemas-microsoft-com:xml-analysis:rowset">' +
  '<row><CUBE_NAME>Sales</CUBE_NAME><CUBE_TYPE>CUBE</CUBE_TYPE></row>' +
  '<row><CUBE_NAME>HR</CUBE_NAME><CUBE_TYPE>CUBE</CUBE_TYPE></row>' +
  '</root></return></ExecuteResponse></soap:Body></soap:Envelope>'

/* What the designer passes for the same statement: rows and columns named, no properties. */
const DESIGNER = {
  rows: [{ HIERARCHY_UNIQUE_NAME: '[Time]' }],
  columns: [{ HIERARCHY_UNIQUE_NAME: '[Measures]' }],
  measures: [],
  properties: [],
  showRowsProperties: false,
  showColumnsProperties: false,
}

describe('an answer at hand', () => {
  it('is read from the text the client hands back, the envelope, or a cellset alike', () => {
    const fromText = readCellset(XML)!
    expect(fromText.axes.map(a => a.positions.map(p => p.label))).toEqual([
      ['Unit Sales', 'Store Sales'],
      ['1997', '1998'],
    ])
    expect(readCellset(toLegacyEnvelope(XML))).toEqual(fromText)
    expect(readCellset(fromText)).toBe(fromText)
  })

  it('has no cellset when it holds rows', () => {
    expect(readCellset(ROWS_XML)).toBeNull()
  })
})

describe('toChartData', () => {
  it('draws a category per row and a series per column tuple, in the order of the tuples', () => {
    const chart = toChartData(XML)
    expect(chart.labels).toEqual(['1997', '1998'])
    // The n-th dataset is the n-th tuple: what seriesSettings[].seriesIndex points at.
    expect(chart.datasets.map(d => d.label)).toEqual(['Unit Sales', 'Store Sales'])
    expect(chart.datasets.map(d => d.data)).toEqual([
      [10, 30],
      [20, 40],
    ])
  })

  it('turns with categoriesAxis columns', () => {
    const chart = toChartData(XML, { categoriesAxis: 'columns' })
    expect(chart.labels).toEqual(['Unit Sales', 'Store Sales'])
    expect(chart.datasets.map(d => [d.label, d.data])).toEqual([
      ['1997', [10, 20]],
      ['1998', [30, 40]],
    ])
  })

  it('gives each series its own colour, as the board does', () => {
    const [first, second] = toChartData(XML).datasets
    expect(first!.backgroundColor).not.toBe(second!.backgroundColor)
  })

  it('reads one slice of an answer with more than two axes', () => {
    const cellset = parseCellset(sales) as Cellset
    const chart = toChartData(cellset, { slice: { axis2: 1, axis3: 2 } })
    expect(chart.labels).toHaveLength(cellset.axes[1]!.positions.length)
    expect(chart.datasets).toHaveLength(cellset.axes[0]!.positions.length)
  })
})

describe('toPivotTable', () => {
  it('gives the table the designer gets for the same statement, without its settings', () => {
    const cellset = readCellset(XML)!
    const table = toPivotTable(XML)
    expect(table).toMatchObject(pivotSlice(cellset, { axis2: 0, axis3: 0 }, DESIGNER))
    // Nothing expanded yet, and no navigator for two axes.
    expect(table.tableState).toEqual({ rowsExpandedMembers: [], rowsDrilldownMembers: [], columnsExpandedMembers: [], columnsDrilldownMembers: [] })
    expect(table.cellset).toBeUndefined()
  })

  it('carries the members the page keeps expanded', () => {
    const expanded = [{ UName: '[Time].[1997]' }]
    expect(toPivotTable(XML, { expanded: { rowsExpandedMembers: expanded } }).tableState.rowsExpandedMembers).toEqual(expanded)
  })

  it('hands over an answer of four axes whole, with the slice asked for ready-made, as the XMLA store does', () => {
    const cellset = parseCellset(sales) as Cellset
    const slice = { axis2: 2, axis3: 1 }
    const table = toPivotTable(sales, { slice })
    expect(table).toMatchObject(pivotSlice(cellset, slice, DESIGNER))
    expect(table.cellset).toEqual(cellset)
    expect(table.sliceParams).toMatchObject({ rows: [], columns: [] })
    expect(table.axisMetadata).toEqual({ levels: [], dimensions: [] })
  })
})

describe('toDataTable', () => {
  it('reads a cellset as the XMLA store does', () => {
    expect(toDataTable(XML)).toEqual(parseRequestToTable(toLegacyEnvelope(XML), 0))
    expect(toDataTable(XML, { mainAxis: 1 })).toEqual(parseRequestToTable(toLegacyEnvelope(XML), 1))
  })

  it('gives an answer of rows as the table it is', () => {
    const table = toDataTable(ROWS_XML)
    expect(table.headers).toEqual(['CUBE_NAME', 'CUBE_TYPE'])
    expect(table.rows).toEqual([
      ['Sales', 'CUBE'],
      ['HR', 'CUBE'],
    ])
  })

  it('cuts a parsed cellset of more axes to one slice', () => {
    const cellset = parseCellset(sales) as Cellset
    const table = toDataTable(cellset, { slice: { axis2: 0, axis3: 0 } })
    expect(table.rows).toHaveLength(cellset.axes[0]!.positions.length)
  })
})
