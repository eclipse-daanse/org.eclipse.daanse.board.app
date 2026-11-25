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
 * The plain charts - bars, lines, areas, a pie - as the visual widget draws
 * them, and as they stand beside each other: on one axis, in one colour per member.
 */

import { describe, expect, it } from 'vitest'
import { draw, type Look } from '../drawing'
import { steady } from '../film'
import { nice } from '../kinds/plain'
import { LOOK } from './fixtures'

const look = (kind: Look['kind']): Look => ({ ...LOOK, kind })
const table = (rows: [string, number | null, number | null][]) => ({ headers: ['Family', 'Unit Sales', 'Store Sales'], rows })
const SALES = table([
  ['Drink', 100, 210],
  ['Food', 400, 860],
  ['Non-Consumable', -20, null],
])
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- an ECharts option, read as the test needs it
const optionOf = (drawing: ReturnType<typeof draw>) => (drawing as { option: Record<string, any> }).option

describe('bars, lines and areas', () => {
  it.each(['bar', 'line', 'area'] as const)('%s: the rows along the axis, one series per column of numbers', (kind) => {
    const option = optionOf(draw(SALES, look(kind)))
    expect(option.xAxis.data).toEqual(['Drink', 'Food', 'Non-Consumable'])
    expect(option.series.map((series: { name: string }) => series.name)).toEqual(['Unit Sales', 'Store Sales'])
    expect(option.series[0].type).toBe(kind === 'bar' ? 'bar' : 'line')
    expect(option.series[0].data).toEqual([100, 400, -20])
    expect(option.series[1].data[2]).toBeNull()
    expect(Boolean(option.series[0].areaStyle)).toBe(kind === 'area')
  })

  it('name the problem where there is nothing to draw', () => {
    expect(draw({ headers: ['Family', 'Name'], rows: [['Drink', 'x']] }, look('bar'))).toEqual({ problem: 'needsNumbers' })
    expect(draw(table([['Drink', null, null]]), look('line'))).toEqual({ problem: 'noValues' })
  })

  it('side by side stand on one axis, rounded to where a line can stand', () => {
    const a = draw(table([['Drink', 100, 120]]), look('bar'))
    const b = draw(table([['Drink', 430, -15]]), look('bar'))
    steady('bar', [a, b])
    for (const each of [a, b]) {
      expect(optionOf(each).yAxis.min).toBe(-20)
      expect(optionOf(each).yAxis.max).toBe(500)
    }
    expect(nice(430)).toBe(500)
    expect(nice(2100)).toBe(2500)
    expect(nice(0)).toBe(0)
  })
})

describe('a pie', () => {
  it('has a slice per row above zero, from the value column', () => {
    const option = optionOf(draw(SALES, look('pie')))
    expect(option.series[0].data).toEqual([
      { name: 'Drink', value: 100 },
      { name: 'Food', value: 400 },
    ])
    expect(optionOf(draw(SALES, { ...look('pie'), valueColumn: 'Store Sales' })).series[0].data[1].value).toBe(860)
  })

  it('side by side gives each member one colour in both, whichever rows each has', () => {
    const a = draw(table([['Drink', 1, null], ['Food', 2, null]]), look('pie'))
    const b = draw(table([['Food', 3, null], ['Drink', 4, null]]), look('pie'))
    steady('pie', [a, b])
    const colour = (drawing: typeof a, name: string) => optionOf(drawing).series[0].data.find((slice: { name: string }) => slice.name === name).itemStyle.color
    expect(colour(a, 'Food')).toBe(colour(b, 'Food'))
    expect(colour(a, 'Drink')).not.toBe(colour(a, 'Food'))
  })
})
