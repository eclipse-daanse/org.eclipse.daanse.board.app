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
 * Two parts of a table against each other: which parts there are, how they
 * are lined up, the difference, and what each panel is drawn as.
 */

import { describe, expect, it } from 'vitest'
import { asTable } from '../table'
import { align, change, compare, drawingsOf, FALL, literalOf, pairOf, RISE, shownOf, sidesOf, tableOf, LAYOUTS, type CompareSettings } from '../compare'
import { LOOK } from './fixtures'
import type { Look } from '../drawing'
import { COMPARE_BY, DIFF_TYPES, DISPLAYS } from '../compare'
import { VisualwidgetsPackage } from '../gen/VisualwidgetsPackage'

const member = (caption: string, level: string, unique = caption) => ({ Caption: caption, UName: `[${unique}]`, LName: level })
const FAMILY = '[Product].[Product Family]'
const QUARTER = '[Time].[Quarter]'
const STATE = '[Store].[Store State]'

/* Families by quarter, the quarters named as time: Food grows, Drink shrinks, Non-Consumable is there in Q2 only. */
function quarters() {
  const values: [string, string, number][] = [
    ['Drink', 'Q1', 100],
    ['Food', 'Q1', 200],
    ['Drink', 'Q2', 90],
    ['Food', 'Q2', 260],
    ['Non-Consumable', 'Q2', 40],
  ]
  return asTable({
    headers: ['Caption', 'Unit Sales'],
    rows: values.map(([family, quarter, value]) => [`${family} - ${quarter}`, value]),
    rowProperties: Object.fromEntries(values.map(([family, quarter]) => [`${family} - ${quarter}`, [member(family, FAMILY), member(quarter, QUARTER, `1997.${quarter}`)]])),
    timeLevels: [QUARTER],
  })!
}

/* States by family, without time. */
function states() {
  const values: [string, string, number][] = [
    ['CA', 'Drink', 10],
    ['CA', 'Food', 20],
    ['OR', 'Drink', 12],
    ['OR', 'Food', 18],
    ['WA', 'Drink', 9],
    ['WA', 'Food', 30],
  ]
  return asTable({
    headers: ['Caption', 'Unit Sales'],
    rows: values.map(([state, family, value]) => [`${state} - ${family}`, value]),
    rowProperties: Object.fromEntries(values.map(([state, family]) => [`${state} - ${family}`, [member(state, STATE), member(family, FAMILY)]])),
  })!
}

const SETTINGS: CompareSettings = { by: 'time', a: '', b: '', threshold: 0, hideUnchanged: false }
const look = (kind: Look['kind']): Look => ({ ...LOOK, kind })

describe('the sides of a comparison', () => {
  it('are the periods of the table when it has time', () => {
    const { by, parts } = sidesOf(quarters(), 'time')
    expect(by).toBe('time')
    expect(parts.map((part) => part.label)).toEqual(['Q1', 'Q2'])
  })

  it('are the members of the rows where time is asked for and the table has none', () => {
    const { by, parts } = sidesOf(states(), 'time')
    expect(by).toBe('rows')
    expect(parts.map((part) => part.label)).toEqual(['CA', 'OR', 'WA'])
  })

  it('are the first and the last unless named, and never one against itself', () => {
    const { parts } = sidesOf(states(), 'rows')
    expect(Object.values(pairOf(parts, '', '')!).map((part) => part.label)).toEqual(['CA', 'WA'])
    expect(Object.values(pairOf(parts, 'OR', 'CA')!).map((part) => part.label)).toEqual(['OR', 'CA'])
    expect(Object.values(pairOf(parts, 'WA', 'WA')!).map((part) => part.label)).toEqual(['WA', 'CA'])
    expect(Object.values(pairOf(parts, 'Nowhere', 'OR')!).map((part) => part.label)).toEqual(['CA', 'OR'])
  })

  it('are none in a table with one part to compare', () => {
    const one = asTable({ headers: ['Caption', 'Unit Sales'], rows: [['Drink', 1]] })
    expect(compare(one, SETTINGS)).toBeNull()
  })
})

describe('two sides lined up', () => {
  it('have the same rows, a row only one side has empty in the other', () => {
    const { parts } = sidesOf(quarters(), 'time')
    const aligned = align(parts[0].table, parts[1].table)
    expect(aligned.rows).toEqual(['Drink', 'Food', 'Non-Consumable'])
    expect(aligned.columns).toEqual(['Unit Sales'])
    expect(aligned.a).toEqual([[100], [200], [null]])
    expect(aligned.b).toEqual([[90], [260], [40]])
  })

  it('differ by B minus A, or by that as a share of A', () => {
    expect(change(100, 90, 'absolute')).toBe(-10)
    expect(change(200, 260, 'percent')).toBe(30)
    expect(change(-50, -25, 'percent')).toBe(50)
    expect(change(0, 5, 'percent')).toBeNull()
    expect(change(null, 5, 'absolute')).toBeNull()
  })

  it('leave out what did not change beyond the threshold, when asked', () => {
    const comparison = compare(quarters(), { ...SETTINGS, threshold: 15, hideUnchanged: true })!
    // Drink moved by 10, within the threshold; Food by 60; Non-Consumable is new.
    expect(comparison.shown.rows.map((row) => comparison.aligned.rows[row])).toEqual(['Food', 'Non-Consumable'])
    expect(shownOf(comparison.aligned, 15, false).rows).toHaveLength(3)
  })

  it('make a table of the difference that any kind draws', () => {
    const comparison = compare(quarters(), SETTINGS)!
    expect(tableOf(comparison.aligned, 'absolute').rows).toEqual([
      ['Drink', -10],
      ['Food', 60],
      ['Non-Consumable', null],
    ])
    expect(tableOf(comparison.aligned, 'b', comparison.shown).rows.map((row) => row[1])).toEqual([90, 260, 40])
  })
})

describe('the panels of a comparison', () => {
  it('are A and B, A and B with the difference, or the difference alone', () => {
    const comparison = compare(quarters(), SETTINGS)!
    expect(Object.keys(drawingsOf(comparison, look('treemap'), 'sideBySide', 'absolute'))).toEqual(['a', 'b'])
    expect(Object.keys(drawingsOf(comparison, look('treemap'), 'sideBySideDiff', 'absolute'))).toEqual(['a', 'b', 'diff'])
    expect(Object.keys(drawingsOf(comparison, look('treemap'), 'diffOnly', 'absolute'))).toEqual(['diff'])
  })

  it('draw A and B on one scale, so that a colour means the same value in both', () => {
    const comparison = compare(states(), { ...SETTINGS, by: 'rows' })!
    const { a, b } = drawingsOf(comparison, look('bars3d'), 'sideBySide', 'absolute')
    const scale = (drawing: typeof a) => (drawing && 'option' in drawing ? drawing.option.visualMap : undefined)
    expect(scale(a).min).toBe(scale(b).min)
    expect(scale(a).max).toBe(scale(b).max)
  })

  it('draw the difference as the kind where the kind shows a value below zero', () => {
    const comparison = compare(quarters(), SETTINGS)!
    const { diff } = drawingsOf(comparison, look('waterfall'), 'diffOnly', 'absolute')
    // The waterfall's steps along its own axis, not the bars either side of zero, which stand the rows down the side.
    const option = (diff as { option: { xAxis: { type: string; data: string[] }; yAxis: { type: string } } }).option
    expect(option.xAxis.type).toBe('category')
    expect(option.xAxis.data).toEqual(expect.arrayContaining(['Drink', 'Food']))
    expect(option.yAxis.type).not.toBe('category')
  })

  it('draw the difference as plain bars do anything, below the axis where B fell', () => {
    const comparison = compare(quarters(), SETTINGS)!
    const { a, b, diff } = drawingsOf(comparison, look('bar'), 'sideBySideDiff', 'absolute')
    const option = (diff as { option: { xAxis: { type: string }; series: { data: unknown[] }[] } }).option
    expect(option.xAxis.type).toBe('category')
    expect(option.series[0].data).toEqual([-10, 60, null])
    // A and B on one axis: a bar as high is as much in both.
    const axis = (drawing: typeof a) => (drawing as { option: { yAxis: { max: number } } }).option.yAxis.max
    expect(axis(a)).toBe(axis(b))
  })

  it('draw the difference as bars either side of zero where the kind cannot - green up, red down', () => {
    const comparison = compare(quarters(), SETTINGS)!
    const { diff } = drawingsOf(comparison, look('treemap'), 'diffOnly', 'absolute')
    expect(diff && 'option' in diff).toBe(true)
    const option = (diff as unknown as { option: unknown }).option as { yAxis: { data: string[] }; series: { type: string; data: (number | null)[]; itemStyle: { color: (p: { value: number }) => string } }[] }
    // The first row at the top, as the table reads.
    expect(option.yAxis.data).toEqual(['Non-Consumable', 'Food', 'Drink'])
    expect(option.series[0].type).toBe('bar')
    expect(option.series[0].data).toEqual([null, 60, -10])
    expect(option.series[0].itemStyle.color({ value: 60 })).toBe(RISE)
    expect(option.series[0].itemStyle.color({ value: -10 })).toBe(FALL)
  })

  it('draw the difference in percent only when that alone is asked for', () => {
    const comparison = compare(quarters(), SETTINGS)!
    const data = (type: 'percent' | 'both') => {
      const { diff } = drawingsOf(comparison, look('treemap'), 'diffOnly', type)
      return (diff as { option: { series: { data: unknown[] }[] } }).option.series[0].data
    }
    expect(data('percent')).toEqual([null, 30, -10])
    expect(data('both')).toEqual([null, 60, -10])
  })
})

describe('a setting as a board stores it', () => {
  it('is read by the enum name as by its literal', () => {
    expect(literalOf('SIDE_BY_SIDE', LAYOUTS, 'sideBySideDiff')).toBe('sideBySide')
    expect(literalOf('diffOnly', LAYOUTS, 'sideBySideDiff')).toBe('diffOnly')
    expect(literalOf(undefined, LAYOUTS, 'sideBySideDiff')).toBe('sideBySideDiff')
  })
})

describe('the settings a comparison reads', () => {
  it('name every literal of the model, and no other', () => {
    const literals = (name: string) =>
      ((VisualwidgetsPackage.eINSTANCE.getEClassifier(name) as unknown as { getELiterals(): Iterable<{ getLiteral(): string }> }).getELiterals() as Iterable<{ getLiteral(): string }>)
    const of = (name: string) => [...literals(name)].map((literal) => literal.getLiteral())
    expect(of('VisualCompareBy')).toEqual([...COMPARE_BY])
    expect(of('VisualCompareLayout')).toEqual([...LAYOUTS])
    expect(of('VisualDiffType')).toEqual([...DIFF_TYPES])
    expect(of('VisualDisplay')).toEqual([...DISPLAYS])
  })
})
