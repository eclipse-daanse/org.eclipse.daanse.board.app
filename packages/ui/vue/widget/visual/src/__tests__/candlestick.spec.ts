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

import { describe, expect, it } from 'vitest'
import { option, problem } from './fixtures'

const member = (caption: string, level: string) => ({ Caption: caption, UName: `[${caption}]`, LName: level })

describe('candlestick', () => {
  it('reads open, close, low and high from measures named so, in whatever order they come', () => {
    const drawn = option('candlestick', {
      headers: ['Caption', 'High', 'Low', 'Close', 'Open'],
      rows: [
        ['Q1', 12, 7, 11, 8],
        ['Q2', 14, 9, 10, 11],
      ],
    })
    expect(drawn.xAxis.data).toEqual(['Q1', 'Q2'])
    expect(drawn.series).toHaveLength(1)
    expect(drawn.series[0].type).toBe('candlestick')
    // ECharts takes a candle as open, close, lowest, highest.
    expect(drawn.series[0].data).toEqual([
      [8, 11, 7, 12],
      [11, 10, 9, 14],
    ])
  })

  it('takes the columns the settings name, members of any dimension as well as measures', () => {
    const drawn = option(
      'candlestick',
      {
        headers: ['Caption', 'Budget', 'Actual', 'Floor', 'Ceiling'],
        rows: [['Q1', 5, 6, 1, 9]],
      },
      { openColumn: 'budget', closeColumn: 'Actual', lowColumn: 'Floor', highColumn: 'Ceiling' },
    )
    expect(drawn.series[0].data).toEqual([[5, 6, 1, 9]])
  })

  it('takes the columns in order where nothing names them', () => {
    const drawn = option('candlestick', { headers: ['Caption', 'A', 'B', 'C', 'D'], rows: [['Q1', 5, 6, 1, 9]] })
    expect(drawn.series[0].data).toEqual([[5, 6, 1, 9]])
  })

  it('reaches from open to close where there is no low and no high', () => {
    const drawn = option('candlestick', { headers: ['Caption', 'Open', 'Close'], rows: [['Q1', 8, 3]] })
    expect(drawn.series[0].data).toEqual([[8, 3, 3, 8]])
  })

  it('leaves a gap for a period that opened or closed with nothing', () => {
    const drawn = option('candlestick', { headers: ['Caption', 'Open', 'Close'], rows: [['Q1', 8, 3], ['Q2', null, 4]] })
    expect(drawn.series[0].data).toEqual([[8, 3, 3, 8], '-'])
  })

  it('stands several candles side by side for headers of a value and a member', () => {
    const drawn = option('candlestick', {
      headers: ['Caption', 'Open - USA', 'Close - USA', 'Open - Mexico', 'Close - Mexico'],
      rows: [['Q1', 1, 2, 3, 4]],
    })
    expect(drawn.series.map((series: { name: string }) => series.name)).toEqual(['USA', 'Mexico'])
    expect(drawn.series[0].type).toBe('custom')
    expect(drawn.series[1].data[0].value).toEqual([0, 3, 4, 3, 4])
    expect(drawn.legend.show).toBe(true)
  })

  it('cuts the headers at the member that names the value, wherever it stands in the tuple', () => {
    const drawn = option('candlestick', {
      headers: ['Caption', 'USA - Open', 'USA - Close', 'Mexico - Open', 'Mexico - Close'],
      rows: [['Q1', 1, 2, 3, 4]],
    })
    expect(drawn.series.map((series: { name: string }) => series.name)).toEqual(['USA', 'Mexico'])
  })

  it('puts the member of time along the axis and a candle per other member of the rows', () => {
    const rows = [
      ['1997 - USA', 1, 2],
      ['1997 - Mexico', 3, 4],
      ['1998 - USA', 5, 6],
      ['1998 - Mexico', 7, 8],
    ]
    const rowProperties = Object.fromEntries(
      rows.map(([caption]) => {
        const [year, country] = String(caption).split(' - ')
        return [caption, [member(year, '[Time].[Year]'), member(country, '[Store].[Store Country]')]]
      }),
    )
    const drawn = option('candlestick', { headers: ['Caption', 'Open', 'Close'], rows, rowProperties, timeLevels: ['[Time].[Year]'] })
    expect(drawn.xAxis.data).toEqual(['1997', '1998'])
    expect(drawn.series.map((series: { name: string }) => series.name)).toEqual(['USA', 'Mexico'])
    expect(drawn.series[1].data.map((point: { value: unknown[] }) => point.value)).toEqual([
      [0, 3, 4, 3, 4],
      [1, 7, 8, 7, 8],
    ])
  })

  it('zooms only a long run of periods', () => {
    const short = option('candlestick', { headers: ['Caption', 'Open', 'Close'], rows: [['Q1', 1, 2]] })
    expect(short.dataZoom).toBeUndefined()
    const rows = Array.from({ length: 60 }, (_, day) => [`D${day}`, day, day + 1])
    expect(option('candlestick', { headers: ['Caption', 'Open', 'Close'], rows }).dataZoom).toHaveLength(2)
  })

  it('needs at least two columns of numbers', () => {
    expect(problem('candlestick', { headers: ['Caption', 'Open'], rows: [['Q1', 1]] })).toBe('needsCandles')
  })

  it('says so when every cell is empty', () => {
    expect(problem('candlestick', { headers: ['Caption', 'Open', 'Close'], rows: [['Q1', null, null]] })).toBe('noValues')
  })
})
