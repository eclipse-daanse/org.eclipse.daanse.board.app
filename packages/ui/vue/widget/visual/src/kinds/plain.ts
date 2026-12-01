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
 * The plain charts: bars, lines, areas and a pie. The board draws these with
 * its Chart.js chart too; here they are the same as every other kind of the
 * visual widget - played through time, repeated, compared - so a comparison
 * of two quarters can be two bar charts on one axis rather than two treemaps.
 *
 * Bars, lines and areas stand the rows along the axis and draw one series per
 * column of numbers; a value below zero is drawn below the axis, so they draw
 * a difference as they draw anything. A pie takes one value per row.
 */

import { toNumber } from '../table'
import { withAlpha } from '../palettes'
import { type Context, escape, type Drawing, type Option } from '../context'

type Shape = 'bar' | 'line' | 'area'

function axes(context: Context, shape: Shape): Drawing {
  const { table, columns, look, format } = context
  if (!columns.numbers.length) return { problem: 'needsNumbers' }
  if (table.rows.every((row) => columns.numbers.every((column) => toNumber(row[column]) === null))) return { problem: 'noValues' }
  const several = columns.numbers.length > 1
  const labels = table.rows.map((row) => context.label(row))
  const rotated = labels.length > (look.small ? 4 : 10)
  const option: Option = context.base()
  option.tooltip.trigger = 'axis'
  option.tooltip.axisPointer = { type: shape === 'bar' ? 'shadow' : 'line' }
  option.tooltip.valueFormatter = (value: unknown) => (typeof value === 'number' ? format(value) : '–')
  const top = (look.title ? 36 : 12) + (several ? 24 : 0)
  option.grid = { left: 8, right: 16, top, bottom: 8, containLabel: true }
  if (several) option.legend = { top: look.title ? 30 : 4, type: 'scroll', textStyle: { color: context.text }, data: columns.numbers.map((column) => table.headers[column]) }
  option.xAxis = {
    type: 'category',
    data: labels,
    boundaryGap: shape === 'bar',
    axisTick: { show: false },
    axisLine: { onZero: true, lineStyle: { color: withAlpha(context.text, 0.45) } },
    // Every name where there are few - ECharts would drop one between two longer ones; turned, every n-th.
    axisLabel: { color: context.text, interval: rotated ? 'auto' : 0, rotate: rotated ? 40 : 0, width: rotated ? (look.small ? 70 : 140) : 120, overflow: 'truncate', hideOverlap: rotated },
  }
  option.yAxis = {
    type: 'value',
    splitNumber: look.small ? 3 : 5,
    axisLabel: { color: context.text, formatter: (value: number) => format(value) },
    splitLine: { lineStyle: { color: context.faint } },
  }
  const label = { show: look.showLabels && labels.length <= (look.small ? 6 : 16), position: 'top', color: context.text, fontSize: 11, formatter: (p: { value: number | null }) => (p.value === null ? '' : format(p.value)) }
  option.series = columns.numbers.map((column) => ({
    type: shape === 'bar' ? 'bar' : 'line',
    name: table.headers[column],
    data: table.rows.map((row) => toNumber(row[column])),
    ...(shape === 'bar'
      ? { barMaxWidth: 36, itemStyle: { borderRadius: 2 } }
      : { smooth: 0.25, symbolSize: 5, connectNulls: false, ...(shape === 'area' ? { areaStyle: { opacity: several ? 0.25 : 0.4 } } : {}) }),
    label,
  }))
  return { option }
}

export const bar = (context: Context): Drawing => axes(context, 'bar')
export const line = (context: Context): Drawing => axes(context, 'line')
export const area = (context: Context): Drawing => axes(context, 'area')

/** One slice per row, sized by the value column; a row with nothing above zero has no slice. */
export function pie(context: Context): Drawing {
  const { table, columns, look, format } = context
  const value = context.column(look.valueColumn, columns.numbers[0])
  if (value === undefined) return { problem: 'needsNumbers' }
  const slices = table.rows
    .map((row) => ({ name: context.label(row), value: toNumber(row[value]) }))
    .filter((slice): slice is { name: string; value: number } => slice.value !== null && slice.value > 0)
  if (!slices.length) return { problem: table.rows.some((row) => toNumber(row[value]) !== null) ? 'needsValues' : 'noValues' }
  const total = slices.reduce((sum, slice) => sum + slice.value, 0)
  const option: Option = context.base()
  option.tooltip.trigger = 'item'
  option.tooltip.formatter = (p: { name: string; value: number }) =>
    `${escape(p.name)}<br/><b>${format(p.value)}</b> (${format((p.value / total) * 100)} %)`
  option.series = [
    {
      type: 'pie',
      name: table.headers[value],
      radius: ['38%', look.small ? '72%' : '68%'],
      center: ['50%', look.title ? '55%' : '50%'],
      // The slices stay in the order of the rows: two pies compared side by side keep each member at its place.
      startAngle: 90,
      itemStyle: { borderColor: context.gap, borderWidth: 1, borderRadius: 3 },
      label: { show: look.showLabels && !look.small, color: context.text, formatter: '{b}' },
      labelLine: { lineStyle: { color: withAlpha(context.text, 0.45) } },
      data: slices,
    },
  ]
  return { option }
}

/**
 * Bars, lines or areas drawn side by side - the periods of a film, the
 * members of a repeated chart, the two sides of a comparison - on one value
 * axis, so that a bar as high is a value as large in each.
 */
export function steadyAxes(options: Option[]): void {
  const values = options.flatMap((option) =>
    (Array.isArray(option.series) ? option.series : []).flatMap((series: { data?: unknown[] }) =>
      (series.data ?? []).filter((value): value is number => typeof value === 'number'),
    ),
  )
  if (!values.length) return
  // Rounded outwards to a number the axis can stand a line at, or the top line reads 1,234,567.
  const min = -nice(-Math.min(0, ...values))
  const max = nice(Math.max(0, ...values))
  for (const option of options) {
    if (!option.yAxis || Array.isArray(option.yAxis)) continue
    option.yAxis.min = min
    option.yAxis.max = max > min ? max : min + 1
  }
}

/** The next round number up from a value at or above zero: 1, 2, 2.5 or 5 times a power of ten. */
export function nice(value: number): number {
  if (value <= 0) return 0
  const unit = 10 ** Math.floor(Math.log10(value))
  const step = [1, 2, 2.5, 5, 10].find((times) => times * unit >= value)!
  return Number((step * unit).toPrecision(12))
}

/** Pies side by side: each member in the same colour in each, whichever rows a pie has. */
export function steadyPies(options: Option[]): void {
  const names: string[] = []
  for (const option of options) for (const slice of option.series?.[0]?.data ?? []) if (!names.includes(slice.name)) names.push(slice.name)
  for (const option of options) {
    const set: string[] = option.color ?? []
    if (!set.length) continue
    for (const slice of option.series?.[0]?.data ?? []) slice.itemStyle = { ...slice.itemStyle, color: set[names.indexOf(slice.name) % set.length] }
  }
}
