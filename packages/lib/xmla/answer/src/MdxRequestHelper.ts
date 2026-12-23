/*********************************************************************
 * Copyright (c) 2025 Contributors to the Eclipse Foundation.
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
import { optionalArrayToArray } from './array'
import { CELL_ERROR, cellErrorOf, memberName } from './Cellset'

interface QueryParams {
  rows: any[]
  columns: any[]
  measures: any[]
  properties: any[]
  showRowsProperties: boolean
  showColumnsProperties: boolean
}

const buildPropKeyMap = (hierarchyInfo: any): Map<string, string> => {
  const map = new Map<string, string>()
  if (!hierarchyInfo) return map
  for (const [key, val] of Object.entries(hierarchyInfo)) {
    if (Array.isArray(val)) {
      for (const entry of val) {
        if (entry?.__attrs?.name) {
          map.set(entry.__attrs.name, key)
        }
      }
    } else if (val && typeof val === 'object') {
      const name = (val as any).__attrs?.name
      if (name) {
        map.set(name, key)
      }
    }
  }
  return map
}

/** The tuples of an axis, in either shape the envelope has them. */
const tuplesOf = (tuples: any): any[] =>
  Array.isArray(tuples) ? tuples.map((e: any) => e.Tuple) : optionalArrayToArray(tuples?.Tuple)

/** The measure the slicer fixes, where it names one. */
const slicerMeasure = (tuples: any): any =>
  tuplesOf(tuples)
    .flatMap((tuple: any) => optionalArrayToArray(tuple?.Member))
    .find((member: any) => (member?.__attrs?.Hierarchy ?? member?.HIERARCHY_UNIQUE_NAME) === '[Measures]')

const parseMdxRequest = (mdxResponce: any, params: QueryParams) => {
  let columns = [] as any[]
  let rows = [] as any[]
  let cells = [] as any[]
  let propertiesRows = [] as any[]
  let propertiesCols = [] as any[]

  // const mdxResponce = await store.getData({
  //     rows: params.rows,
  //     columns: params.columns,
  //     measures: params.measures,
  //     rowsExpandedMembers: params.rowsExpandedMembers,
  //     rowsDrilldownMembers: params.rowsDrilldownMembers,
  //     columnsExpandedMembers: params.columnsExpandedMembers,
  //     columnsDrilldownMembers: params.columnsDrilldownMembers,
  // });

  if (!mdxResponce.Body.ExecuteResponse) return null

  // const properties = (await metadataStorage.getMetadataStorage()).properties;
  const properties = params.properties;

  let tupples = optionalArrayToArray(
      mdxResponce.Body.ExecuteResponse.return?.root.Axes?.Axis,
  )?.[0]?.Tuples
  const axis0 = Array.isArray(tupples) ? tupples.map(e => e.Tuple) : optionalArrayToArray(
    tupples?.Tuple,
  );

  tupples = optionalArrayToArray(
    mdxResponce.Body.ExecuteResponse.return?.root?.Axes?.Axis
  )?.[1]?.Tuples;

  let axis1 = [] as any[];
  if (mdxResponce.Body.ExecuteResponse.return.root.Axes?.Axis?.[1]?.__attrs.name === 'Axis1') {
    axis1 = Array.isArray(tupples) ? tupples.map((e: any) => e.Tuple) : optionalArrayToArray(
      tupples?.Tuple,
    )
  }
  else if (
    mdxResponce.Body.ExecuteResponse.return.root.Axes?.Axis?.[1]?.__attrs
      .name === "SlicerAxis"
  ) {
    /*
     * One axis: the slicer is no second one. Analysis Services fills it with
     * every hierarchy of the cube, which became a hundred headers on the one
     * row; only the measure says what the row's numbers are.
     */
    const measure = slicerMeasure(tupples)
    axis1 = measure ? [{ Member: measure }] : []
  }

  const cellsArray = optionalArrayToArray(
    mdxResponce.Body.ExecuteResponse.return.root.CellData?.Cell,
  )

  if (!params.rows.length && !params.columns.length) {
    columns = axis0.map((e: { Member: any }) => {
      return optionalArrayToArray(e.Member);
    });
    rows = axis1.map((e: { Member: any }) => {
      return optionalArrayToArray(e.Member);
    });
    cells = parseCells(cellsArray, columns, rows);
  } else if (!params.columns.length) {
    columns = axis1.map((e: { Member: any }) => {
      return optionalArrayToArray(e.Member);
    });
    rows = axis0.map((e: { Member: any }) => {
      return optionalArrayToArray(e.Member);
    });
    cells = parseCells(cellsArray, columns, rows);
  } else {
    columns = axis0.map((e: { Member: any }) => {
      return optionalArrayToArray(e.Member)
    })
    rows = axis1.map((e: { Member: any }) => {
      return optionalArrayToArray(e.Member)
    })
    cells = parseCells(cellsArray, columns, rows)
  }

  const columnProperties = [] as any[]
  const rowsProperties = [] as any[]


  columns[0]?.forEach((col: any) => {
    // const colPropsShown = pivotTableStore.state.membersWithProps.includes(
    //   col.HIERARCHY_UNIQUE_NAME,
    // );
    if (!params.showColumnsProperties) return;

    const colProps: any[] = properties.filter(
      (prop) => prop.HIERARCHY_UNIQUE_NAME === col.HIERARCHY_UNIQUE_NAME,
    );
    columnProperties.push(...colProps);
  });

  rows[0]?.forEach((row: any) => {
    // const rowPropsShown = pivotTableStore.state.membersWithProps.includes(
    //   row.HIERARCHY_UNIQUE_NAME,
    // );
    if (!params.showRowsProperties) return;

    const rowProps: any[] = properties.filter(
      (prop) => prop.HIERARCHY_UNIQUE_NAME === row.HIERARCHY_UNIQUE_NAME,
    );
    rowsProperties.push(...rowProps);
  });

  const colPropertiesDescription = optionalArrayToArray(
    optionalArrayToArray(
      mdxResponce.Body.ExecuteResponse.return.root.OlapInfo?.AxesInfo.AxisInfo,
    )[0]?.HierarchyInfo,
  )

  let rowPropertiesDescription = [] as any[]
  if (!params.columns.length) {
    rowPropertiesDescription = optionalArrayToArray(
      optionalArrayToArray(
        mdxResponce.Body.ExecuteResponse.return.root.OlapInfo?.AxesInfo
          .AxisInfo,
      )[0]?.HierarchyInfo,
    );
  } else {
    rowPropertiesDescription = optionalArrayToArray(
      optionalArrayToArray(
        mdxResponce.Body.ExecuteResponse.return.root.OlapInfo?.AxesInfo.AxisInfo,
      )[1]?.HierarchyInfo,
    );
  }

  propertiesRows = columnProperties.map(e => ({
    ...e,
    isProperty: true,
  }))

  propertiesCols = rowsProperties.map(e => ({
    ...e,
    isProperty: true,
  }))

  const colPropMaps = colPropertiesDescription.map(buildPropKeyMap)
  const rowPropMaps = rowPropertiesDescription.map(buildPropKeyMap)

  const propertiesCells = propertiesRows.map(prop => {
    return columns.map(col => {
      const propsOrigin = col.find(
        (e: any) => e.HIERARCHY_UNIQUE_NAME === prop.HIERARCHY_UNIQUE_NAME,
      )
      if (!propsOrigin) return { Value: '' }

      const colHierarchyIndex = col.indexOf(propsOrigin)
      const propMap = colPropMaps[colHierarchyIndex]
      const propName = `${prop.HIERARCHY_UNIQUE_NAME}.[${prop.PROPERTY_NAME}]`
      const objPropKey = propMap?.get(propName)

      if (objPropKey) {
        return {
          Value: propsOrigin[objPropKey],
        }
      }

      return {
        Value: '',
      }
    })
  })

  if (params.showColumnsProperties) {
    cells = [...propertiesCells, ...cells]
  }

  // The property rows stand on top and belong to no member of the rows.
  const headerRows = params.showColumnsProperties ? propertiesCells.length : 0
  cells = cells.map((row, i) => {
    const propertiesCells = propertiesCols.map(prop => {
      const rowDesc = rows[i - headerRows]

      const propsOrigin = rowDesc?.find(
        (e: any) => e.HIERARCHY_UNIQUE_NAME === prop.HIERARCHY_UNIQUE_NAME,
      )
      if (!propsOrigin) return { Value: '' }

      const rowHierarchyIndex = rowDesc.indexOf(propsOrigin)
      const propMap = rowPropMaps[rowHierarchyIndex]
      const propName = `${prop.HIERARCHY_UNIQUE_NAME}.[${prop.PROPERTY_NAME}]`
      const objPropKey = propMap?.get(propName)

      if (objPropKey) {
        return {
          Value: propsOrigin[objPropKey],
        }
      }

      return {
        Value: '',
      }
    })

    if (params.showRowsProperties) {
      return [...propertiesCells, ...row]
    }
    return row
  })


  return {
    columns,
    rows,
    cells,
    propertiesRows,
    propertiesCols,
  }
}

/**
 * Cells by their ordinal. A server may leave empty cells out - SSAS does -
 * so a cell's place is its CellOrdinal, never its index in the list.
 */
interface CellNode {
  Value?: unknown
  __attrs?: { CellOrdinal?: string }
}

const cellsByOrdinal = <T extends CellNode>(cells: T[]): Map<number, T> => {
  const byOrdinal = new Map<number, T>()
  cells.forEach((cell, index) => byOrdinal.set(Number(cell?.__attrs?.CellOrdinal ?? index), cell))
  return byOrdinal
}

const parseCells = (sparse: CellNode[], columns: unknown[], rows: unknown[]) => {
  if (!sparse.length) return []
  const byOrdinal = cellsByOrdinal(sparse)
  const size = Math.max(columns.length, 1) * Math.max(rows.length, 1)
  // A cell left out is there all the same, empty, so the ones after it keep their place.
  const cells: CellNode[] = Array.from({ length: size }, (_, ordinal) => byOrdinal.get(ordinal) ?? { __attrs: { CellOrdinal: String(ordinal) } })
  if (!rows.length) {
    return [cells]
  } else if (!columns.length) {
    return cells.map(e => [e])
  }
  const cp = [...cells] as any[]

  const columnsArray = [] as any[]
  const count = columns.length
  while (cp.length) {
    columnsArray.push(cp.splice(0, count))
  }
  return columnsArray
}

/**
 * The captions a table is keyed by - its headers, its item fields and its
 * rowProperties. A member whose caption stands for two members (Q1 of 1997
 * and of 1998) is told apart by its path; otherwise one would overwrite the
 * other and its values would be lost.
 */
const tableCaptions = (tuples: { Member: unknown }[], taken: string[] = []): string[] => {
  const members = tuples.map(t => optionalArrayToArray(t.Member))
  /*
   * Only the members whose caption stands for more than one member at their
   * place in the tuple get their path: in Department × State, Dairy is both
   * Drink's and Food's, but CA is one state and stays CA - spelt out as
   * USA › CA it would read as a second state beside the plain one.
   */
  const meanings = new Map<string, Set<string>>()
  members.forEach(tuple =>
    tuple.forEach((m, at) => {
      const key = `${at}\u0000${m.Caption}`
      if (!meanings.has(key)) meanings.set(key, new Set())
      meanings.get(key)!.add(m.UName ?? m.Caption)
    }),
  )
  const shared = (m: { Caption: string }, at: number) => (meanings.get(`${at}\u0000${m.Caption}`)?.size ?? 0) > 1
  // Whether or not its tuple's caption repeats: Dairy - Berkeley beside Food › Dairy - Altadena would read as a third Dairy.
  const distinct = members.map(tuple =>
    tuple.map((m, at) => (shared(m, at) ? memberName(m.UName ?? m.Caption, m.Caption) : m.Caption)).join(' - '),
  )
  // Two tuples of the very same members: numbered, rather than lost. So is a measure called as the column of the names is.
  const used = new Map<string, number>(taken.map(caption => [caption, 1]))
  return distinct.map(caption => {
    const n = (used.get(caption) ?? 0) + 1
    used.set(caption, n)
    return n > 1 ? `${caption} (${n})` : caption
  })
}

/**
 * A number written with an exponent - Analysis Services sends 4.11E-1 for
 * a share and 1.26E7 for a sum - as people write it; anything else as it is.
 */
const plainNumber = (value: any) =>
  typeof value === 'string' && /^[-+]?\d+(?:\.\d+)?E[-+]?\d+$/i.test(value) ? String(Number(value)) : value

/** More members than a WHERE clause names: a slicer the server filled in by itself. */
const MOST_IN_A_WHERE = 6

const parseRequestToTable = (mdxResponce: any, mainAxis = 0) => {
  // The slicer is no axis of the table: its members are what the answer is fixed at.
  const all = optionalArrayToArray(mdxResponce.Body.ExecuteResponse.return?.root?.Axes?.Axis)
  const axes = all.filter((axis: any) => axis?.__attrs?.name !== 'SlicerAxis')
  const axis0 = tuplesOf(axes[0]?.Tuples)
  const axis1 = tuplesOf(axes[1]?.Tuples)

  const cells = cellsByOrdinal(optionalArrayToArray(
    mdxResponce.Body.ExecuteResponse.return.root.CellData?.Cell,
  ))

  const table = {
    rows: [],
    items: [],
    headers: ['Caption'],
    rowProperties: {},
    /*
     * The members a column header stands for, by header, as rowProperties
     * has them for a row: a header joins its tuple's captions with ' - ',
     * and a caption may hold ' - ' itself ($30K - $50K), so only these say
     * where one member ends and the next begins.
     */
    columnProperties: {},
  } as any

  const getCaption = (member: any) => {
    return optionalArrayToArray(member).map(m => m.Caption).join(' - ')
  }

  const valueAt = (ordinal: number) => {
    const cell = cells.get(ordinal)
    if (cellErrorOf(cell?.Value)) return CELL_ERROR
    // A text is as it was written, also one that reads like a number.
    return cell?.__attrs?.ValueType === 'string' ? cell.Value : plainNumber(cell?.Value)
  }

  /*
   * A table has room for two axes. Of a third and a fourth it shows the
   * first position, and says so: those are only a part of the numbers.
   */
  const slice = axes.slice(2).map((axis: any) => getCaption(tuplesOf(axis?.Tuples)[0]?.Member)).filter(Boolean)
  if (slice.length) table.slice = slice

  const measure = () => slicerMeasure(all.find((axis: any) => axis?.__attrs?.name === 'SlicerAxis')?.Tuples)?.Caption ?? 'Value'
  /*
   * What a statement's own WHERE says, joined as any header is: saved
   * settings know the column by that name. Not where a set is sliced by, of
   * which the first member is not all, and not where the slicer holds every
   * hierarchy of the cube, as Analysis Services fills it.
   */
  const slicerCaption = () => {
    const tuples = tuplesOf(all.find((axis: any) => axis?.__attrs?.name === 'SlicerAxis')?.Tuples)
    const members = optionalArrayToArray(tuples[0]?.Member)
    return tuples.length === 1 && members.length <= MOST_IN_A_WHERE ? getCaption(members) || undefined : undefined
  }
  if (!axes.length && cells.size) {
    // No axis at all: the one number the statement asks for.
    const name = measure()
    table.headers.push(name === 'Caption' ? 'Caption (2)' : name)
    table.rows[0] = [name, valueAt(0)]
  } else if (mainAxis === 0 && axes.length === 1) {
    // One axis: a value beside each of its members, under what the slicer holds.
    const name = slicerCaption() ?? measure()
    table.headers.push(name === 'Caption' ? 'Caption (2)' : name)
    const rowCaptions = tableCaptions(axis0)
    axis0.forEach((item, i) => {
      table.rows[i] = [rowCaptions[i], valueAt(i)]
      table.rowProperties[rowCaptions[i]] = item.Member
    })
  } else if (mainAxis === 0) {
    const columnCaptions = tableCaptions(axis1, table.headers)
    table.headers.push(...columnCaptions)
    axis1.forEach((item, j) => {
      table.columnProperties[columnCaptions[j]] = item.Member
    })

    const rowCaptions = tableCaptions(axis0)
    axis0.forEach((item, i) => {
      const caption = rowCaptions[i]
      table.rows[i] = [caption]
      table.rowProperties[caption] = item.Member;
      axis1.forEach((subItem, j) => {
        table.rows[i].push(valueAt(j * axis0.length + i))
      })
    })
  } else if (mainAxis === 1) {
    axis0.forEach((item, index) => {
      const caption = getCaption(item.Member)
      table.headers.push(caption)
      table.columnProperties[caption] = item.Member
    })

    axis1.forEach((item, i) => {
      const caption = getCaption(item.Member)
      table.items[i] = [caption]
      table.rowProperties[caption] = item.Member;
      axis0.forEach((subItem, j) => {
        table.items[i].push(valueAt(i * axis0.length + j))
      })
    })
  }

  table.items = table.rows.map((row: any, i: number) => {
    const mappedItem = {} as any

    row.forEach((value: any, i: number) => {
      mappedItem[table.headers[i]] = value
    })

    return mappedItem
  })

  // if (mainAxis === 0) {
  //     axis1.forEach((item, index) => {
  //         const newItem = item.Member.Caption;
  //         table.headers.push(newItem);
  //     });

  //     axis0.forEach((item, i) => {
  //         table.items[item.Member.Caption] = [];
  //         axis1.forEach((subItem, j) => {
  //             table.items[item.Member.Caption].push(
  //                 cellsArray[j * axis0.length + i].Value,
  //             );
  //         });
  //     });
  // } else if (mainAxis === 1) {
  //     axis0.forEach((item, index) => {
  //         const newItem = item.Member.Caption;
  //         table.headers.push(newItem);
  //     });

  //     axis1.forEach((item, i) => {
  //         table.items[item.Member.Caption] = [];
  //         axis0.forEach((subItem, j) => {
  //             table.items[item.Member.Caption].push(
  //                 cellsArray[i * axis0.length + j].Value,
  //             );
  //         });
  //     });
  // }

  return table
}

export { parseMdxRequest, parseRequestToTable }
