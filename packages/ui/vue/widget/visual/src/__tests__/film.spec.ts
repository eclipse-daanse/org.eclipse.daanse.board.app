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
 * ********************************************************************/

/*
 * A chart played through time and repeated side by side: the table cut by
 * its member of time and by its outermost member, every part drawn as any
 * table is, and the drawings made to agree.
 */

import { describe, expect, it } from 'vitest'
import { asTable } from '../table'
import { cellsOf, framesOf } from '../parts'
import { filmOf, gridOf, steady } from '../film'
import { LOOK } from './fixtures'
import type { Look } from '../drawing'

const member = (caption: string, level: string, unique = caption) => ({ Caption: caption, UName: `[${unique}]`, LName: level })
const FAMILY = '[Product].[Product Family]'
const QUARTER = '[Time].[Quarter]'
const COUNTRY = '[Store].[Store Country]'

/*
 * What an XMLA source answers for
 *   SELECT {[Measures].[Unit Sales]} ON 0,
 *     CrossJoin([Product].[Product Family].Members, [Time].[Quarter].Members) ON 1
 * with the levels of time named, as the source names them from the metadata.
 */
function families(quarters = ['Q1', 'Q2', 'Q3']) {
  const rows: unknown[][] = []
  const rowProperties: Record<string, unknown> = {}
  ;['Drink', 'Food'].forEach((family, f) =>
    quarters.forEach((quarter, q) => {
      const caption = `${family} - ${quarter}`
      rows.push([caption, (f + 1) * 100 + q * 10])
      rowProperties[caption] = [member(family, FAMILY), member(quarter, QUARTER, `1997.${quarter}`)]
    }),
  )
  return {
    headers: ['Caption', 'Unit Sales'],
    rows,
    rowProperties,
    columnProperties: { 'Unit Sales': member('Unit Sales', '[Measures].[MeasuresLevel]') },
    timeLevels: [QUARTER, '[Time].[Year]'],
  }
}

/* Country × Family down, the quarters across: what a repeated chart is cut from. */
function countries() {
  const rows: unknown[][] = []
  const rowProperties: Record<string, unknown> = {}
  ;['Canada', 'USA'].forEach((country, c) =>
    ['Drink', 'Food'].forEach((family, f) => {
      const caption = `${country} - ${family}`
      rows.push([caption, c * 1000 + f * 100 + 1, c * 1000 + f * 100 + 2])
      rowProperties[caption] = [member(country, COUNTRY), member(family, FAMILY)]
    }),
  )
  return {
    headers: ['Caption', 'Q1', 'Q2'],
    rows,
    rowProperties,
    columnProperties: { Q1: member('Q1', QUARTER), Q2: member('Q2', QUARTER) },
    timeLevels: [QUARTER],
  }
}

const look = (kind: Look['kind'], more: Partial<Look> = {}): Look => ({ ...LOOK, kind, ...more })

describe('where time stands', () => {
  it('is read from the levels the source names, in rows and in headers', () => {
    const rows = asTable(families())!
    expect(rows.rowTime).toBe(1)
    expect(rows.columnTime).toBeUndefined()
    const columns = asTable(countries())!
    expect(columns.columnTime).toBe(0)
    expect(columns.rowTime).toBeUndefined()
  })

  it('is nowhere when the source names no time, whatever the captions say', () => {
    const without: Partial<ReturnType<typeof families>> = families()
    delete without.timeLevels
    expect(asTable(without)!.rowTime).toBeUndefined()
  })

  it('is no frame where time is all a row holds: a line of quarters stays a line', () => {
    const table = asTable({
      headers: ['Caption', 'Unit Sales'],
      rows: [['Q1', 1], ['Q2', 2]],
      rowProperties: { Q1: member('Q1', QUARTER), Q2: member('Q2', QUARTER) },
      timeLevels: [QUARTER],
    })!
    expect(table.rowTime).toBeUndefined()
    expect(framesOf(table)).toEqual([])
  })
})

describe('frames', () => {
  it('cuts the rows by their quarter, each with the families of that quarter', () => {
    const frames = framesOf(asTable(families())!)
    expect(frames.map((frame) => frame.label)).toEqual(['Q1', 'Q2', 'Q3'])
    expect(frames[1].table.rows).toEqual([
      ['Drink', 110],
      ['Food', 210],
    ])
    expect(frames[1].table.rowLevels!.get('Drink')).toEqual(['Drink'])
  })

  it('cuts the columns by their quarter where time is across', () => {
    const frames = framesOf(asTable(countries())!)
    expect(frames.map((frame) => frame.label)).toEqual(['Q1', 'Q2'])
    expect(frames[0].table.headers).toEqual(['Caption', 'Q1'])
    expect(frames[1].table.rows[2]).toEqual(['USA - Drink', 1002])
  })

  it('leaves out a period nobody has a value in, as a year the cube holds no sales for', () => {
    const data = families(['Q1', 'Q2', 'Q3'])
    data.rows = data.rows.map((row) => (String(row[0]).endsWith('Q3') ? [row[0], null] : row))
    expect(framesOf(asTable(data)!).map((frame) => frame.label)).toEqual(['Q1', 'Q2'])
  })

  it('tells two periods of the same caption apart, as two years have a Q1 each', () => {
    const data = families(['Q1'])
    const rows = [...data.rows, ['Drink - Q1 (2)', 5], ['Food - Q1 (2)', 6]]
    const rowProperties = {
      ...data.rowProperties,
      'Drink - Q1 (2)': [member('Drink', FAMILY), member('Q1', QUARTER, '1998].[Q1')],
      'Food - Q1 (2)': [member('Food', FAMILY), member('Q1', QUARTER, '1998].[Q1')],
    }
    const frames = framesOf(asTable({ ...data, rows, rowProperties })!)
    expect(frames).toHaveLength(2)
    expect(frames[0].label).not.toBe(frames[1].label)
  })

  it('draws each period as the kind draws any table, with a timeline of them', () => {
    const film = filmOf(asTable(families()), look('treemap'))
    expect(film.frames).toEqual(['Q1', 'Q2', 'Q3'])
    expect(film.drawings).toHaveLength(3)
    const names = (frame: number) => {
      const drawing = film.drawings[frame][0]
      if (!('option' in drawing)) throw new Error('no chart')
      return drawing.option.series[0].data.map((node: { name: string }) => node.name)
    }
    expect(names(0)).toEqual(expect.arrayContaining(['Drink', 'Food']))
  })

  it('leaves alone the kinds that draw time themselves', () => {
    for (const kind of ['race', 'calendar', 'stream', 'candlestick'] as const) {
      expect(filmOf(asTable(families()), look(kind)).frames).toEqual([])
    }
  })

  it('draws everything at once with the timeline turned off', () => {
    const film = filmOf(asTable(families()), look('treemap', { timeline: false }))
    expect(film.frames).toEqual([])
    expect(film.drawings).toHaveLength(1)
  })

  it('gives every period one scale, so a colour stands for the same value in each', () => {
    const film = filmOf(asTable(countries()), look('bars3d'))
    const maps = film.drawings.map(([drawing]) => ('option' in drawing ? drawing.option.visualMap : undefined))
    expect(maps[0].min).toBe(maps[1].min)
    expect(maps[0].max).toBe(maps[1].max)
    expect(maps[0].max).toBe(1102)
  })

  it('keeps every node of a sankey in its place across the periods', () => {
    const data = families()
    // Food leads in Q1, Drink in Q2: laid out on their own, the two bands would swap.
    data.rows = data.rows.map((row) => [row[0], String(row[0]).startsWith('Drink - Q2') ? 900 : row[1]])
    const table = asTable({
      ...data,
      headers: ['Caption', 'Unit Sales'],
    })!
    // Two levels besides time make flows: family into a made-up stage per row.
    const film = filmOf(
      {
        ...table,
        rows: table.rows.map((row) => [String(row[0]).replace(' - ', ' - Shop - '), row[1]]),
        rowLevels: new Map([...table.rowLevels!].map(([caption, levels]) => [caption.replace(' - ', ' - Shop - '), [levels[0], 'Shop', levels[1]]])),
        rowTime: 2,
      },
      look('sankey'),
    )
    const nodes = film.drawings.map(([drawing]) => ('option' in drawing ? drawing.option.series[0].data.map((node: { name: string }) => node.name) : []))
    expect(nodes[0]).toEqual(nodes[1])
    expect(nodes[1]).toEqual(nodes[2])
    const series = film.drawings.map(([drawing]) => ('option' in drawing ? drawing.option.series[0] : undefined))
    expect(series.every((each) => each.layoutIterations === 0)).toBe(true)
  })
  it('keeps every tile of a treemap at its place and in its colour across the periods', () => {
    const data = families()
    // Food leads in Q1, Drink in Q2: sorted period by period, the two tiles would swap places and colours.
    data.rows = data.rows.map((row) => [row[0], String(row[0]).startsWith('Drink - Q2') ? 900 : row[1]])
    const film = filmOf(asTable(data), look('treemap'))
    expect(film.frames).toHaveLength(3)
    type Tile = { name: string; itemStyle: { color: string } }
    const tiles = film.drawings.map(([drawing]) => ('option' in drawing ? (drawing.option.series[0].data as Tile[]) : []))
    const names = tiles.map((each) => each.map((tile) => tile.name))
    // Drink, the larger over all three periods, first in each - even in Q1, where Food is larger.
    expect(names[0]).toEqual(['Drink', 'Food'])
    expect(names.every((each) => each.join() === names[0].join())).toBe(true)
    const colours = tiles.map((each) => each.map((tile) => tile.itemStyle.color).join())
    expect(new Set(colours).size).toBe(1)
    const series = film.drawings.map(([drawing]) => ('option' in drawing ? drawing.option.series[0] : undefined))
    expect(series.every((each) => each.sort === false)).toBe(true)
  })
})

describe('a chart repeated', () => {
  it('is cut by the outermost member of the rows', () => {
    const cells = cellsOf(asTable(countries())!, 'rows')
    expect(cells.map((cell) => cell.label)).toEqual(['Canada', 'USA'])
    expect(cells[1].table.rows).toEqual([
      ['Drink', 1001, 1002],
      ['Food', 1101, 1102],
    ])
  })

  it('is cut by the outermost member of the headers', () => {
    const member2 = (measure: string, country: string) => [member(measure, '[Measures].[MeasuresLevel]'), member(country, COUNTRY)]
    const headers = ['Caption', 'Unit Sales - Canada', 'Store Sales - Canada', 'Unit Sales - USA', 'Store Sales - USA']
    const table = asTable({
      headers,
      rows: [['Drink', 1, 2, 3, 4]],
      columnProperties: Object.fromEntries(headers.slice(1).map((header) => [header, member2(...(header.split(' - ') as [string, string]))])),
    })!
    const cells = cellsOf(table, 'columns')
    expect(cells.map((cell) => cell.label)).toEqual(['Unit Sales', 'Store Sales'])
    expect(cells[1].table.headers).toEqual(['Caption', 'Canada', 'USA'])
    expect(cells[1].table.rows).toEqual([['Drink', 2, 4]])
  })

  it('is cut by a label column where the source names no members', () => {
    const table = asTable({ headers: ['Country', 'Family', 'Sales'], rows: [['Canada', 'Drink', 1], ['USA', 'Drink', 2], ['USA', 'Food', 3]] })!
    const cells = cellsOf(table, 'rows')
    expect(cells.map((cell) => cell.label)).toEqual(['Canada', 'USA'])
    expect(cells[1].table.headers).toEqual(['Family', 'Sales'])
  })

  it('draws one chart per cell, each named by its member, on one scale', () => {
    const film = filmOf(asTable(countries()), look('treemap', { repeatBy: 'rows', timeline: false }))
    expect(film.cells).toEqual(['Canada', 'USA'])
    const [canada, usa] = film.drawings[0]
    if (!('option' in canada) || !('option' in usa)) throw new Error('no chart')
    expect(canada.option.title.text).toBe('Canada')
    expect(usa.option.title.text).toBe('USA')
  })

  it('plays every cell through the same periods under one timeline', () => {
    const film = filmOf(asTable(countries()), look('treemap', { repeatBy: 'rows' }))
    expect(film.frames).toEqual(['Q1', 'Q2'])
    expect(film.cells).toEqual(['Canada', 'USA'])
    expect(film.drawings.map((cells) => cells.length)).toEqual([2, 2])
  })

  it('has nothing to repeat by where a period holds one member of the rows', () => {
    const data = families(['Q1', 'Q2'])
    // Food sold nothing in Q2: there is no row for it then.
    data.rows = data.rows.filter((row) => row[0] !== 'Food - Q2')
    delete (data.rowProperties as Record<string, unknown>)['Food - Q2']
    const film = filmOf(asTable(data), look('treemap', { repeatBy: 'rows' }))
    expect(film.cells).toEqual([])
    // With one member per period there is nothing to repeat by: the families are the chart.
    expect(film.frames).toEqual(['Q1', 'Q2'])
  })

  it('is not done for the kinds drawn by three.js or with a timeline of their own', () => {
    expect(filmOf(asTable(countries()), look('race', { repeatBy: 'rows' })).cells).toEqual([])
    expect(filmOf(asTable(countries()), look('cube', { repeatBy: 'rows' })).cells).toEqual([])
  })

  it('shows at most a few cells of WebGL charts and says how many more there were', () => {
    const rows = Array.from({ length: 9 }, (_, index) => [`C${index}`, 'Drink', index + 1])
    const film = filmOf(asTable({ headers: ['Country', 'Family', 'Sales'], rows }), look('bars3d', { repeatBy: 'rows' }))
    expect(film.cells).toHaveLength(6)
    expect(film.hidden).toBe(3)
  })
})

describe('steady', () => {
  it('leaves a single drawing as it is', () => {
    const drawing = { option: { visualMap: { min: 1, max: 2 } } }
    steady('bars3d', [drawing])
    expect(drawing.option.visualMap).toEqual({ min: 1, max: 2 })
  })
})

describe('gridOf', () => {
  it('lays cells out so each is a little wider than high', () => {
    expect(gridOf(4, 800, 600)).toMatchObject({ columns: 2, rows: 2 })
    expect(gridOf(3, 1200, 300)).toMatchObject({ columns: 3, rows: 1 })
    expect(gridOf(3, 300, 900)).toMatchObject({ columns: 1, rows: 3 })
  })

  it('is the whole box for one cell, or for a box not measured yet', () => {
    expect(gridOf(1, 500, 400)).toEqual({ columns: 1, rows: 1, width: 500, height: 400 })
    expect(gridOf(5, 0, 0)).toMatchObject({ columns: 1, rows: 1 })
  })
})
