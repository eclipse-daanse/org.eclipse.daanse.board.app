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
 * Candlesticks: per period, what it opened and closed with, and how low and
 * how high it went between.
 *
 * The four values come from columns - measures (Open, Close, Low, High), or
 * the members of any other dimension that stand for them (a Scenario with
 * Opening, Closing ...). Which column is which the settings say; where they
 * do not, a column whose name says so, otherwise the columns of numbers in
 * order. Low and high may be missing: then a candle reaches from its open to
 * its close.
 *
 * Several candles stand side by side in one period when the table has more
 * than one set of the four: columns of Open - USA, Close - USA, Open -
 * Mexico ... give one candle per country, and so do rows of 1997 - USA,
 * 1997 - Mexico when the source says which member of the rows is time.
 */

import { toNumber } from '../table'
import { type Context, escape, type Drawing, type Option } from '../context'

const ROLES = ['open', 'close', 'low', 'high'] as const
type Role = (typeof ROLES)[number]

/** A column's name says which value it holds, in English or German. */
const NAMED: Record<Role, RegExp> = {
  open: /\b(open|opening|er[öo]ffnung|anfang|start|first)\b/i,
  close: /\b(close|closing|schluss|ende|end|last)\b/i,
  low: /\b(low|lowest|min|minimum|tief|tiefst)\b/i,
  high: /\b(high|highest|max|maximum|hoch|h[öo]chst)\b/i,
}

/** The four columns of one candle, by role; low and high may be missing. */
type Roles = Partial<Record<Role, number>>

interface Group {
  /** What the candles of this group are told apart by, empty when there is one group. */
  label: string
  roles: Roles
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * Which of the columns, each known by a name, holds which value: the name
 * the settings give, then a name that says so, then the order of the rest.
 */
function rolesOf(columns: { column: number; name: string }[], wanted: Record<Role, string>): Roles {
  const roles: Roles = {}
  const free = new Set(columns.map((each) => each.column))
  const take = (role: Role, found: { column: number } | undefined) => {
    if (!found || roles[role] !== undefined || !free.has(found.column)) return
    roles[role] = found.column
    free.delete(found.column)
  }
  for (const role of ROLES) if (wanted[role]) take(role, columns.find((each) => same(each.name, wanted[role])))
  for (const role of ROLES) take(role, columns.find((each) => free.has(each.column) && NAMED[role].test(each.name)))
  // In the order a table of prices is usually written: open, close, then low and high.
  for (const role of ROLES) take(role, columns.find((each) => free.has(each.column)))
  return roles
}

/**
 * The sets of four in the columns. Headers of one member each are one set.
 * Headers of several members - Open - USA - are cut at the member that names
 * the value: the place in the tuple whose members repeat across the others,
 * with the members of the remaining places telling the sets apart. Of two
 * places that would do, the one whose members say open, close, low and high.
 */
function groupsOf(context: Context): Group[] {
  const { table, columns } = context
  const look = context.look
  const wanted: Record<Role, string> = { open: look.openColumn, close: look.closeColumn, low: look.lowColumn, high: look.highColumn }
  const whole = (): Group[] => [{ label: '', roles: rolesOf(columns.numbers.map((column) => ({ column, name: table.headers[column] ?? '' })), wanted) }]
  const levels = columns.numbers.map((column) => context.headerLevels(column))
  const width = Math.min(...levels.map((each) => each.length))
  if (!columns.numbers.length || width < 2) return whole()

  let best: { groups: Group[]; score: number } | undefined
  for (let at = 0; at < width; at++) {
    const sets = new Map<string, { column: number; name: string }[]>()
    columns.numbers.forEach((column, index) => {
      const rest = levels[index].filter((_, place) => place !== at).join(' - ')
      const set = sets.get(rest) ?? sets.set(rest, []).get(rest)!
      set.push({ column, name: levels[index][at] })
    })
    const lists = [...sets.values()]
    const names = (list: { name: string }[]) => list.map((each) => each.name.toLowerCase()).sort().join('\u0000')
    if (sets.size < 2 || lists.some((list) => list.length < 2) || lists.some((list) => names(list) !== names(lists[0]))) continue
    const score = lists[0].filter((each) => ROLES.some((role) => NAMED[role].test(each.name) || same(each.name, wanted[role]))).length
    if (!best || score > best.score) {
      best = { score, groups: [...sets].map(([label, list]) => ({ label, roles: rolesOf(list, wanted) })) }
    }
  }
  return best?.groups ?? whole()
}

/** The periods along the axis, and the rows of each set of candles that stand in them. */
function periodsOf(context: Context): { periods: string[]; series: { label: string; rows: Map<string, unknown[]> }[] } {
  const { table } = context
  const at = table.rowTime
  // With the member of time known, it goes along the axis and the rest of a row's members make a set of candles each.
  if (at !== undefined) {
    const periods: string[] = []
    const series = new Map<string, Map<string, unknown[]>>()
    for (const row of table.rows) {
      const path = context.path(row)
      if (path.length <= at) continue
      const period = path[at]
      const label = path.filter((_, place) => place !== at).join(' - ')
      if (!periods.includes(period)) periods.push(period)
      const rows = series.get(label) ?? series.set(label, new Map()).get(label)!
      rows.set(period, row)
    }
    if (periods.length) return { periods, series: [...series].map(([label, rows]) => ({ label, rows })) }
  }
  const rows = new Map<string, unknown[]>()
  for (const row of table.rows) rows.set(context.label(row), row)
  return { periods: [...rows.keys()], series: [{ label: '', rows }] }
}

/** Open, close, low and high of a row for one set of columns; null where it opened or closed with nothing. */
function candleOf(row: unknown[] | undefined, roles: Roles): [number, number, number, number] | null {
  if (!row) return null
  const read = (role: Role) => (roles[role] === undefined ? null : toNumber(row[roles[role]!]))
  const open = read('open')
  const close = read('close')
  if (open === null || close === null) return null
  const low = read('low')
  const high = read('high')
  return [open, close, Math.min(open, close, low ?? Infinity), Math.max(open, close, high ?? -Infinity)]
}

/** Rising and falling, in the colours a reader of prices expects. */
const RISING = '#26a269'
const FALLING = '#e01b24'

export function candlestick(context: Context): Drawing {
  const { columns, look } = context
  if (columns.numbers.length < 2) return { problem: 'needsCandles' }
  const groups = groupsOf(context).filter((group) => group.roles.open !== undefined && group.roles.close !== undefined)
  if (!groups.length) return { problem: 'needsCandles' }
  const { periods, series: rowSets } = periodsOf(context)

  const sets = rowSets.flatMap((rows) =>
    groups.map((group) => ({
      name: [rows.label, group.label].filter(Boolean).join(' - '),
      candles: periods.map((period) => candleOf(rows.rows.get(period), group.roles)),
    })),
  )
  const drawn = sets.filter((set) => set.candles.some(Boolean))
  if (!drawn.length) return { problem: 'noValues' }

  const option: Option = context.base()
  const words = look.words
  const many = drawn.length > 1
  const tip = (name: string, candle: number[]) =>
    `${name ? `${escape(name)}<br/>` : ''}${words.open}: <b>${context.format(candle[0])}</b><br/>${words.close}: <b>${context.format(candle[1])}</b><br/>${words.low}: <b>${context.format(candle[2])}</b><br/>${words.high}: <b>${context.format(candle[3])}</b>`
  option.tooltip.trigger = 'item'
  // A long run of periods gets a zoom by the wheel and by dragging; a short one is shown whole.
  const zoom = periods.length > 40
  option.grid = { left: 8, right: 16, top: (look.title ? 40 : 16) + (many ? 24 : 0), bottom: zoom ? 32 : 8, containLabel: true }
  option.xAxis = {
    type: 'category',
    data: periods,
    axisLabel: { color: context.text, hideOverlap: true },
    axisLine: { lineStyle: { color: context.faint } },
    axisTick: { show: false },
  }
  option.yAxis = {
    type: 'value',
    scale: true,
    axisLabel: { color: context.text, formatter: (value: number) => context.format(value) },
    splitLine: { lineStyle: { color: context.faint } },
  }
  if (zoom) option.dataZoom = [{ type: 'inside' }, { type: 'slider', height: 18, bottom: 6, textStyle: { color: context.text } }]
  option.legend = many
    ? { show: true, top: look.title ? 30 : 4, type: 'scroll', textStyle: { color: context.text }, pageTextStyle: { color: context.text } }
    : { show: false }

  if (!many) {
    const [only] = drawn
    option.tooltip.formatter = (p: { name: string; data: number[] }) => tip(p.name, p.data)
    option.series = [
      {
        type: 'candlestick',
        name: only.name,
        data: only.candles.map((candle) => candle ?? '-'),
        itemStyle: { color: RISING, color0: FALLING, borderColor: RISING, borderColor0: FALLING },
        barMaxWidth: 28,
      },
    ]
    return { option }
  }

  /*
   * ECharts draws the candlesticks of several series over one another in
   * the middle of their period. Drawn here instead: side by side, each set
   * in its colour, a rising candle hollow and a falling one filled, as a
   * chart of several prices is read.
   */
  const set = context.palette.set
  const count = drawn.length
  option.tooltip.formatter = (p: { seriesName: string; name: string; value: number[] }) =>
    tip([p.name, p.seriesName].filter(Boolean).join(' · '), p.value.slice(1))
  option.series = drawn.map((each, index) => {
    const colour = set[index % set.length]
    return {
      type: 'custom',
      name: each.name,
      color: colour,
      encode: { x: 0, y: [1, 2, 3, 4], tooltip: [1, 2, 3, 4] },
      data: each.candles.map((candle, period) => (candle ? { name: periods[period], value: [period, ...candle] } : { name: periods[period], value: [period, '-', '-', '-', '-'] })),
      renderItem: (params: unknown, api: CustomApi) => {
        const period = api.value(0)
        const open = api.value(1)
        const close = api.value(2)
        if (!Number.isFinite(open) || !Number.isFinite(close)) return null
        const band = api.size([1, 0])[0]
        const width = Math.max(2, Math.min(28, (band * 0.8) / count))
        const middle = api.coord([period, 0])[0] + (index - (count - 1) / 2) * width
        const [, top] = api.coord([period, Math.max(open, close)])
        const [, bottom] = api.coord([period, Math.min(open, close)])
        const [, high] = api.coord([period, api.value(4)])
        const [, low] = api.coord([period, api.value(3)])
        const rising = close >= open
        const body = width * 0.7
        return {
          type: 'group',
          children: [
            { type: 'line', shape: { x1: middle, y1: high, x2: middle, y2: low }, style: { stroke: colour, lineWidth: 1 } },
            {
              type: 'rect',
              shape: { x: middle - body / 2, y: top, width: body, height: Math.max(1, bottom - top) },
              style: { fill: rising ? 'transparent' : colour, stroke: colour, lineWidth: 1.2 },
            },
          ],
        }
      },
    }
  })
  return { option }
}

/** What a custom series' renderItem is handed, as far as it is read here. */
interface CustomApi {
  value(dimension: number): number
  coord(point: [number, number]): [number, number]
  size(span: [number, number]): [number, number]
}
