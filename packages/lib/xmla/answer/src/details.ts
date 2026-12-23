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
 * What an MDX statement fixed, read from its answer and the cube.
 *
 * A statement fixes a member for every hierarchy of the cube, not only for
 * those it names. The answer tells which: AxisInfo names the hierarchies of
 * each axis, and the one tuple of the SlicerAxis holds the member of every
 * hierarchy on no axis - the one the WHERE clause names, the one it moved
 * along with it (auto-exists: Jena as the city puts the country at
 * Germany), else the default. That is read first, and the cube's metadata
 * only where the answer is silent: a role or the cube script can move a
 * default member, so DEFAULT_MEMBER is not what was used.
 *
 * Servers differ in how much of the slicer they send. Analysis Services
 * and Daanse send every hierarchy the caller may see; eMondrian only those
 * of the WHERE clause; a WHERE set of several members gets no slicer at
 * all, or a tuple for each member (eMondrian). For the hierarchies an answer leaves out, one more statement - the
 * tuple of their default members, on one axis - brings every member with
 * its caption in a single answer.
 *
 * The answer does not say which slicer members the WHERE clause named:
 * those are the ones whose hierarchy the WHERE clause of the statement
 * names. Neither the order of the slicer nor a member differing from the
 * default tells it.
 *
 * Two things the slicer never shows. A subselect restricts the cells to
 * what it selects but sets no current member, so it is read off the
 * statement. And a WHERE member of a dimension that a measure's group does
 * not relate to may not be applied to that measure. Daanse then sends no
 * slicer at all, though the WHERE clause is one tuple. Analysis Services
 * sends the slicer as if it were applied, and the number unrestricted:
 * Adventure Works' Reseller Sales read the same with France as without. A
 * server that does apply it (eMondrian, or IgnoreUnrelatedDimensions off)
 * has no value to send. So a measure whose group does not relate to the
 * dimension, and that has a value all the same, went without it.
 */

import type { QueryDefaults, QueryDetails, QueryDimension, QueryHierarchy, QueryPlace } from 'org.eclipse.daanse.board.app.lib.core'
import { optionalArrayToArray } from './array'
import type { Cellset, CellsetMember, LegacyNode } from './Cellset'
import { readCellset, type ExecuteAnswer } from './transform'

const MEASURES = '[Measures]'
const PLACES: QueryPlace[] = ['columns', 'rows', 'pages', 'chapters', 'sections']

/** A row of MDSCHEMA_HIERARCHIES, as far as it is read here. */
export interface CubeHierarchy {
  HIERARCHY_UNIQUE_NAME: string
  HIERARCHY_CAPTION?: string
  DIMENSION_UNIQUE_NAME?: string
  DEFAULT_MEMBER?: string
  ALL_MEMBER?: string
  /** "false" for a hierarchy the cube hides; such a one is not listed. */
  HIERARCHY_IS_VISIBLE?: string | boolean
  /** A bit mask: 1 a user hierarchy, 2 an attribute hierarchy, 4 a key attribute. */
  HIERARCHY_ORIGIN?: string | number
  DESCRIPTION?: string
}

/** A row of MDSCHEMA_DIMENSIONS, as far as it is read here. */
export interface CubeDimension {
  DIMENSION_UNIQUE_NAME: string
  DIMENSION_CAPTION?: string
  DESCRIPTION?: string
}

/** A row of MDSCHEMA_MEASURES, as far as it is read here. */
export interface CubeMeasure {
  MEASURE_UNIQUE_NAME: string
  MEASURE_CAPTION?: string
  MEASUREGROUP_NAME?: string
  /** 127 for a calculated measure: a server may file it under a group all the same. */
  MEASURE_AGGREGATOR?: string | number
}

/** A row of MDSCHEMA_MEASUREGROUP_DIMENSIONS: a dimension a measure group relates to. */
export interface CubeMeasureGroupDimension {
  MEASUREGROUP_NAME: string
  DIMENSION_UNIQUE_NAME: string
}

/** What the cube says about itself, asked once per cube. */
export interface CubeContext {
  hierarchies: CubeHierarchy[]
  dimensions?: CubeDimension[]
  /** Which measure groups relate to which dimensions: a WHERE member of any other did not reach the measure. */
  measures?: CubeMeasure[]
  measureGroupDimensions?: CubeMeasureGroupDimension[]
  serverDescription?: string
  catalogDescription?: string
  cubeDescription?: string
}

/** What the details need to ask the server for the rest of the cube. */
export interface DefaultsSource {
  /** The hierarchies, dimensions and descriptions of the cube the statement reads. */
  context(cube: string): Promise<CubeContext>
  /** Runs a statement and hands back its answer. */
  execute(statement: string): Promise<ExecuteAnswer>
}

export interface QueryDetailsOptions {
  statement: string
  server?: string
  /** The name of the connection that addresses the server. */
  connection?: string
  catalog?: string
  /** The cube the connection stands at, for a statement that names none. */
  cube?: string
  /** Where the rest of the cube is asked for; without one, only the answer is read. */
  source?: DefaultsSource
}

type Answered = {
  explicit: QueryHierarchy[]
  implicit: QueryHierarchy[]
  where: string
  /** What each subselect selects, outermost first. */
  subselects?: string[]
  /** The members the subselects name, as text. */
  restriction?: string
  /** Whether the answer has a value in any cell. */
  hasValues?: boolean
  /** Whether the answer held a slicer member at all; taken as so where not said. */
  slicer?: boolean
  /** The measures on the answer's axes, by unique name. */
  measures?: string[]
  /** Those of the answer's measures that have a value in some cell. */
  valued?: string[]
}

function placeOf(ordinal: number): Pick<QueryHierarchy, 'place' | 'axis'> {
  return ordinal < PLACES.length ? { place: PLACES[ordinal]! } : { place: 'axis', axis: ordinal }
}

/** The name between the brackets of each part, ]] read as ]. */
function parts(uniqueName: string): string[] {
  const found: string[] = []
  const pattern = /\[((?:[^\]]|\]\])*)\]/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(uniqueName))) found.push(match[1]!.replace(/\]\]/g, ']'))
  return found.length ? found : [uniqueName]
}

const bracket = (name: string) => `[${name.replace(/\]/g, ']]')}]`

/**
 * A hierarchy as people read it, from its unique name alone: [Zeit].[Kalender]
 * is "Zeit · Kalender", Mondrian's [Time.Weekly] "Time · Weekly", and a
 * hierarchy named as its dimension only once.
 */
export function hierarchyLabel(uniqueName: string): string {
  const found = parts(uniqueName)
  const names = found.length === 1 ? found[0]!.split('.') : found
  const unique = names.filter((name, at) => at === 0 || name !== names[at - 1])
  return unique.join(' · ')
}

/** The dimension of a hierarchy by its unique name: [Date].[Calendar] and Mondrian's [Date.Fiscal] are both [Date]. */
export function dimensionOf(uniqueName: string): string {
  const found = parts(uniqueName)
  return bracket(found.length === 1 ? found[0]!.split('.')[0]! : found[0]!)
}

/** The index of the last character of the bracketed name or the quoted text that starts at i; i itself for neither. */
export function skipQuoted(text: string, i: number): number {
  const c = text[i]!
  if (c !== '[' && c !== '"' && c !== "'") return i
  const closing = c === '[' ? ']' : c
  let close = text.indexOf(closing, i + 1)
  // ]] inside a name is one ], not its end; '' and "" likewise.
  while (close >= 0 && text[close + 1] === closing) close = text.indexOf(closing, close + 2)
  return close < 0 ? text.length : close
}

/** The statement with its comments blanked, in place: what stands in one names nothing. */
export function withoutComments(statement: string): string {
  let out = ''
  for (let i = 0; i < statement.length; i++) {
    const quoted = skipQuoted(statement, i)
    if (quoted > i) {
      out += statement.slice(i, quoted + 1)
      i = quoted
      continue
    }
    const two = statement.slice(i, i + 2)
    if (two === '/*' || two === '--' || two === '//') {
      const end = two === '/*' ? statement.indexOf('*/', i + 2) + 2 : statement.slice(i).search(/[\r\n]|$/) + i
      const stop = two === '/*' && end < i + 4 ? statement.length : end
      out += ' '.repeat(stop - i)
      i = stop - 1
    } else out += statement[i]
  }
  return out
}

/** Where a keyword stands outside any parentheses, braces, brackets or quotes, each time it does. */
export function keywordAt(text: string, keyword: string): number[] {
  const found: number[] = []
  let depth = 0
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    const quoted = skipQuoted(text, i)
    if (quoted > i) i = quoted
    else if (c === '(' || c === '{') depth++
    else if (c === ')' || c === '}') depth--
    else if (
      depth === 0 &&
      text.slice(i, i + keyword.length).toUpperCase() === keyword &&
      !/\w/.test(text[i + keyword.length] ?? ' ') &&
      !/[\w.]/.test(text[i - 1] ?? ' ')
    ) {
      found.push(i)
    }
  }
  return found
}

/**
 * The statement's own WHERE clause: the last one outside any parentheses -
 * a subselect's WHERE is not the statement's. Empty without one.
 */
export function whereClauseOf(statement: string): string {
  const text = withoutComments(statement)
  const at = keywordAt(text, 'WHERE').at(-1)
  return at === undefined ? '' : text.slice(at + 'WHERE'.length)
}

/** What follows the FROM of a statement, or of a subselect: a cube, or a subselect in parentheses. */
export function afterFrom(text: string): string | undefined {
  const at = keywordAt(text, 'FROM')[0]
  // NON VISUAL before a subselect says how its totals add up; what is read stays the same.
  return at === undefined ? undefined : text.slice(at + 'FROM'.length).trimStart().replace(/^NON\s+VISUAL\s*(?=\()/i, '')
}

/** The sets a statement names in its WITH clause, by name in lower case, each with what it stands for. */
export function namedSetsOf(statement: string): Map<string, string> {
  const text = withoutComments(statement)
  const found = new Map<string, string>()
  const select = keywordAt(text, 'SELECT')[0]
  if (select === undefined || !/^\s*WITH\b/i.test(text)) return found
  const head = text.slice(0, select)
  const starts = [...keywordAt(head, 'SET'), ...keywordAt(head, 'MEMBER'), ...keywordAt(head, 'CELL')].sort((a, b) => a - b)
  for (const at of keywordAt(head, 'SET')) {
    const end = starts.find(start => start > at) ?? head.length
    const definition = /^SET\s+(\[(?:[^\]]|\]\])*\]|[\p{L}_][\p{L}\p{N}_$]*)\s+AS\b([\s\S]*)$/iu.exec(head.slice(at, end))
    // An older spelling holds the expression in quotes.
    if (definition) found.set(parts(definition[1]!)[0]!.toLowerCase(), definition[2]!.trim().replace(/^'([\s\S]*)'$/, '$1'))
  }
  return found
}

/** The text with each named set written out, sets named within sets too. */
export function withSets(text: string, sets: Map<string, string>, depth = 0): string {
  if (!sets.size || depth > 8) return text
  return text.replace(
    /(\.\s*&?\s*)?(\[(?:[^\]]|\]\])*\]|"[^"]*"|'[^']*'|[\p{L}_][\p{L}\p{N}_$]*)/gu,
    (whole, before: string | undefined, name: string) => {
      const set = before ? undefined : sets.get(parts(name)[0]!.toLowerCase())
      return set === undefined ? whole : `{${withSets(set, sets, depth + 1)}}`
    },
  )
}

/** Functions of which only the first argument is what they return the members of; the rest orders, counts or tests. */
const FIRST_ONLY = new Set(
  'FILTER ORDER TOPCOUNT TOPPERCENT TOPSUM BOTTOMCOUNT BOTTOMPERCENT BOTTOMSUM NONEMPTY EXISTS HEAD TAIL SUBSET'.split(' '),
)
/** Those whose first argument is what they go through or test, not what they return. */
const NOT_FIRST = new Set(['GENERATE', 'EXTRACT', 'IIF'])

/**
 * The text without what only decides which members a function returns: in
 * Filter(countries, sales > 3) the countries are selected, the sales are
 * not - the measure of the cells is still the cube's own.
 */
function selectedOnly(text: string): string {
  let out = ''
  for (let i = 0; i < text.length; i++) {
    const quoted = skipQuoted(text, i)
    if (quoted > i) {
      out += text.slice(i, quoted + 1)
      i = quoted
      continue
    }
    if (text[i] !== '(') {
      out += text[i]
      continue
    }
    const args: string[] = []
    let start = i + 1
    let depth = 0
    let at = start
    for (; at < text.length; at++) {
      const skip = skipQuoted(text, at)
      const c = text[at]!
      if (skip > at) at = skip
      else if (c === '(' || c === '{') depth++
      else if ((c === ')' || c === '}') && depth-- === 0) break
      else if (c === ',' && depth === 0) {
        args.push(text.slice(start, at))
        start = at + 1
      }
    }
    args.push(text.slice(start, at))
    const name = /([A-Za-z_]\w*)\s*$/.exec(out)?.[1]?.toUpperCase() ?? ''
    const kept = FIRST_ONLY.has(name) ? args.slice(0, 1) : NOT_FIRST.has(name) ? args.slice(1) : args
    out += `(${kept.map(selectedOnly).join(',')})`
    i = at
  }
  return out
}

/** What the WHERE clause and the subselects of a statement fix, its named sets written out: for telling hierarchies, not for showing. */
function fixedBy(statement: string): { where: string; restriction: string } {
  const sets = namedSetsOf(statement)
  const read = (text: string) => selectedOnly(withSets(text, sets))
  return { where: read(whereClauseOf(statement)), restriction: subselectsOf(statement).map(read).join('\n') }
}

/**
 * What each subselect of a statement selects - its axes as written, from
 * SELECT to its own FROM - outermost first. A subselect restricts the cells
 * and sets no current member, so no answer tells of it.
 */
export function subselectsOf(statement: string): string[] {
  const found: string[] = []
  let from = afterFrom(withoutComments(statement))
  while (from?.startsWith('(')) {
    const select = /^\(\s*SELECT\b/i.exec(from)
    if (!select) break
    const inner = from.slice(select[0].length)
    const axes = inner.slice(0, keywordAt(inner, 'FROM')[0]).replace(/\s+/g, ' ').trim()
    if (axes) found.push(axes)
    from = afterFrom(inner)
  }
  return found
}

/**
 * The cube the statement reads: the one its innermost FROM names, which
 * need not be the one its connection stands at. Undefined where none is read.
 */
export function cubeOf(statement: string): string | undefined {
  let from = afterFrom(withoutComments(statement))
  while (from?.startsWith('(')) from = afterFrom(from.slice(1))
  if (!from) return undefined
  if (from.startsWith('[')) return parts(from.slice(0, skipQuoted(from, 0) + 1))[0]
  return /^[\p{L}_][\p{L}\p{N}_$]*/u.exec(from)?.[0]
}

/**
 * Whether a WHERE clause holds more than one tuple: a set in braces, a
 * range, a function that returns one, or a member's children, a level's
 * members. Such a clause sets no single member, and the server sends no
 * slicer for it - or one tuple for each.
 */
export function isWhereSet(where: string): boolean {
  const unquoted = where.replace(/\[(?:[^\]]|\]\])*\]/g, '[]')
  return /[{:]/.test(unquoted) || /[A-Za-z_]\w*\s*\(/.test(unquoted) || /\.\s*(?:(?:All)?Members|Children|Siblings)\b/i.test(unquoted)
}

/**
 * The member a WHERE clause of one tuple names for a hierarchy, as its
 * caption reads off the unique name: [Store].[USA].[CA] is CA for [Store],
 * [Customer].[Country].&[Germany] is Germany for [Customer].[Country].
 */
export function memberNamed(where: string, hierarchy: string): { caption: string; uniqueName: string } | undefined {
  const chain = /(?:\[(?:[^\]]|\]\])*\]|&\[(?:[^\]]|\]\])*\]|\.)+/g
  const flat = (text: string) => text.replace(/\s+/g, '').toLowerCase()
  const prefix = flat(hierarchy) + '.'
  let match: RegExpExecArray | null
  while ((match = chain.exec(where))) {
    const uniqueName = match[0]
    if (!flat(uniqueName).startsWith(prefix)) continue
    const caption = parts(uniqueName).at(-1)
    if (caption !== undefined) return { caption, uniqueName }
  }
  return undefined
}

/**
 * Whether the text names the hierarchy, or something of it: its name at the
 * start of a chain. [Ship Date].[Date].[Date] is not [Date].[Date]. Names
 * written without brackets are read with them: Gender.F is [Gender].[F].
 */
function names(text: string, hierarchy: string): boolean {
  if (!text) return false
  const flat = text
    .replace(/\[(?:[^\]]|\]\])*\]|[\p{L}_][\p{L}\p{N}_$]*/gu, name => (name.startsWith('[') ? name : `[${name}]`))
    .replace(/\s+/g, '')
    .toLowerCase()
  const wanted = hierarchy.replace(/\s+/g, '').toLowerCase()
  for (let at = flat.indexOf(wanted); at >= 0; at = flat.indexOf(wanted, at + 1)) {
    if (flat[at - 1] !== '.') return true
  }
  return false
}

/** The chains of names in a text - [Customer].[France], [USA].[CA] - each by the parts between its brackets, in lower case. */
function chainsOf(text: string): { text: string; parts: string[] }[] {
  const bracketed = text.replace(/\[(?:[^\]]|\]\])*\]|[\p{L}_][\p{L}\p{N}_$]*/gu, name => (name.startsWith('[') ? name : `[${name}]`))
  const chain = /&?\[(?:[^\]]|\]\])*\](?:\s*[.&]+\s*\[(?:[^\]]|\]\])*\])*/g
  return (bracketed.match(chain) ?? []).map(found => ({ text: found, parts: parts(found).map(part => part.toLowerCase()) }))
}

/**
 * Whether a chain is a member's name in short: [Customer].[France] or
 * [USA].[CA], which the server finds without the hierarchy or its levels.
 */
function shortFor(chain: string[], member: { uniqueName?: string; caption?: string }): boolean {
  if (!member.uniqueName) return false
  const own = parts(member.uniqueName).map(part => part.toLowerCase())
  const last = chain.at(-1)!
  return (last === own.at(-1) || last === member.caption?.toLowerCase()) && chain.slice(0, -1).every(part => own.includes(part))
}

function textOf(value: LegacyNode): string | null {
  return value === undefined || value === null || typeof value === 'object' ? null : String(value)
}

type SlicerMember = Pick<CellsetMember, 'hierarchy'> & Partial<Pick<CellsetMember, 'uniqueName' | 'caption' | 'levelNumber'>>

/**
 * The slicer, a hierarchy at a time. eMondrian answers a WHERE set with one
 * tuple for each of its members: a hierarchy they differ in stands at no
 * single one, and comes without a member.
 */
function slicerMembersOf(cellset: Cellset): SlicerMember[] {
  const found = new Map<string, SlicerMember>()
  for (const tuple of optionalArrayToArray(cellset.slicerAxis?.Tuples?.Tuple)) {
    for (const raw of optionalArrayToArray((tuple as LegacyNode)?.Member) as LegacyNode[]) {
      const hierarchy: string = raw.__attrs?.Hierarchy ?? ''
      const uniqueName = textOf(raw.UName) ?? ''
      const known = found.get(hierarchy)
      if (!known) found.set(hierarchy, { hierarchy, uniqueName, caption: textOf(raw.Caption) ?? uniqueName, levelNumber: Number(textOf(raw.LNum) ?? 0) })
      else if (known.uniqueName !== uniqueName) found.set(hierarchy, { hierarchy })
    }
  }
  return [...found.values()]
}

/** The hierarchies of one axis: as AxisInfo declares them, else as its members show. */
function axisHierarchies(cellset: Cellset, ordinal: number): string[] {
  const info = cellset.axesInfo.find((axis: LegacyNode) => axis?.__attrs?.name === `Axis${ordinal}`)
  const declared = optionalArrayToArray(info?.HierarchyInfo)
    .map((h: LegacyNode) => h?.__attrs?.name)
    .filter((name: unknown): name is string => typeof name === 'string' && name !== '')
  if (declared.length) return declared
  return [...new Set(cellset.axes[ordinal]?.positions.flatMap(p => p.members.map(m => m.hierarchy)) ?? [])]
}

/**
 * The measures an answer has a value for. Where none is on an axis, the
 * whole answer is of one measure, the slicer's.
 */
function valuedMeasures(cellset: Cellset, inSlicer: string | undefined): string[] {
  const ordinals = Object.keys(cellset.cells)
  let stride = 1
  for (const axis of cellset.axes) {
    const size = axis.positions.length
    const at = axis.positions.map(p => p.members.find(m => m.hierarchy === MEASURES)?.uniqueName)
    if (at.some(name => name !== undefined)) {
      const found = new Set<string>()
      for (const ordinal of ordinals) {
        const name = at[Math.floor(Number(ordinal) / stride) % size]
        if (name !== undefined) found.add(name)
      }
      return [...found]
    }
    stride *= size
  }
  return ordinals.length && inSlicer ? [inSlicer] : []
}

/**
 * What the answer alone tells: the hierarchies on its axes, the slicer
 * members whose hierarchy the WHERE clause names, and the rest of the
 * slicer - what the server filled in.
 */
export function answeredHierarchies(cellset: Cellset, statement: string): Answered {
  const { where, restriction } = fixedBy(statement)
  const subselects = subselectsOf(statement)
  const explicit: QueryHierarchy[] = cellset.axes.flatMap((_, ordinal) =>
    axisHierarchies(cellset, ordinal).map(hierarchy => ({ hierarchy, caption: hierarchyLabel(hierarchy), ...placeOf(ordinal) })),
  )
  const measures = [
    ...new Set(cellset.axes.flatMap(axis => axis.positions.flatMap(p => p.members.filter(m => m.hierarchy === MEASURES).map(m => m.uniqueName)))),
  ]
  const implicit: QueryHierarchy[] = []
  const slicer = slicerMembersOf(cellset)
  const onAxis = new Set(explicit.map(h => h.hierarchy))
  // Members the WHERE clause writes in short: each chain that names no hierarchy of the slicer stands for one member.
  const inShort = new Set<string>()
  for (const chain of chainsOf(where)) {
    if (slicer.some(member => names(chain.text, member.hierarchy) && !shortFor(chain.parts, { uniqueName: member.hierarchy }))) continue
    const meant = slicer.find(member => !names(where, member.hierarchy) && shortFor(chain.parts, member))
    if (meant) inShort.add(meant.hierarchy)
  }
  for (const member of slicer) {
    const entry: QueryHierarchy = {
      hierarchy: member.hierarchy,
      caption: hierarchyLabel(member.hierarchy),
      place: 'where',
      ...(member.uniqueName === undefined ? {} : { member: member.caption, memberUniqueName: member.uniqueName, levelNumber: member.levelNumber }),
    }
    if (names(where, member.hierarchy) || inShort.has(member.hierarchy)) explicit.push(entry)
    // A subselect sets no member: the one the slicer holds for it says nothing of the restriction.
    else if (!onAxis.has(member.hierarchy) && names(restriction, member.hierarchy)) {
      explicit.push({ hierarchy: member.hierarchy, caption: entry.caption, place: 'subselect' })
    } else implicit.push({ ...entry, place: 'default' })
  }
  const ofSlicer = slicer.find(m => m.hierarchy === MEASURES)?.uniqueName ?? memberNamed(where, MEASURES)?.uniqueName
  return {
    explicit,
    implicit,
    where,
    subselects,
    restriction,
    slicer: slicer.length > 0,
    hasValues: Object.keys(cellset.cells).length > 0,
    measures,
    valued: valuedMeasures(cellset, ofSlicer),
  }
}

/**
 * One statement that selects the tuple of the default member of each
 * hierarchy given: its one position carries every member. Null for none.
 */
export function defaultMembersStatement(cube: string, hierarchies: string[]): string | null {
  if (!hierarchies.length) return null
  const cubeName = cube.startsWith('[') ? cube : bracket(cube)
  return `SELECT {(${hierarchies.map(h => `${h}.DefaultMember`).join(', ')})} ON COLUMNS FROM ${cubeName}`
}

/** The default members the statement above was answered with, by hierarchy. */
export function defaultMembersOf(answer: ExecuteAnswer): Map<string, CellsetMember> {
  const cellset = readCellset(answer)
  const members = cellset?.axes[0]?.positions[0]?.members ?? []
  return new Map(members.map(member => [member.hierarchy, member]))
}

const visible = (row: CubeHierarchy) => String(row.HIERARCHY_IS_VISIBLE ?? 'true').toLowerCase() !== 'false'
const isUser = (row: CubeHierarchy | undefined) => (Number(row?.HIERARCHY_ORIGIN ?? 0) & 1) === 1

/**
 * Whether a member is the top of a hierarchy that adds up: its All member,
 * which filters nothing. A hierarchy without an All member - a scenario, a
 * currency, the measures - has no such top; whatever member it is at, it
 * decides the numbers.
 */
function atAll(row: CubeHierarchy | undefined, uniqueName: string | undefined, levelNumber: number | undefined): boolean | undefined {
  if (row) {
    if (!row.ALL_MEMBER) return false
    if (uniqueName !== undefined) return uniqueName === row.ALL_MEMBER
    return levelNumber === undefined ? undefined : levelNumber === 0
  }
  if (levelNumber === undefined) return undefined
  return levelNumber === 0 ? undefined : false
}

/**
 * The hierarchy that stands for a dimension nobody named: the one held
 * deepest, a user hierarchy before an attribute one - Germany shown once,
 * for the geography, not again for the country.
 */
function standIn(hierarchies: QueryHierarchy[]): QueryHierarchy | undefined {
  return hierarchies
    .filter(h => h.isAll === false)
    .sort((a, b) => (b.levelNumber ?? 0) - (a.levelNumber ?? 0) || Number(!!b.userHierarchy) - Number(!!a.userHierarchy))[0]
}

/** MDMEASURE_AGGR_CALCULATED. */
const CALCULATED = 127

/**
 * Which measures went without a dimension of the WHERE clause, by caption;
 * undefined for none.
 *
 * Where the server dropped the slicer, that is known to have happened: it
 * is those on the axes, else the one the WHERE clause names, whose measure
 * group does not relate to the dimension, and an empty list where the cube
 * does not say how its measure groups relate. Where the slicer stands,
 * only a measure with a value counts, and only if the cube says its group
 * does not relate - a calculated measure has no group and is not judged.
 */
function unappliedMeasures(
  answered: Answered,
  context: CubeContext,
  dropped: boolean,
  defaultMeasure: string | undefined,
): (dimension: string) => string[] | undefined {
  const measureRows = new Map((context.measures ?? []).map(m => [m.MEASURE_UNIQUE_NAME, m]))
  const related = new Map<string, Set<string>>()
  for (const row of context.measureGroupDimensions ?? []) {
    let dimensions = related.get(row.MEASUREGROUP_NAME)
    if (!dimensions) related.set(row.MEASUREGROUP_NAME, (dimensions = new Set()))
    dimensions.add(row.DIMENSION_UNIQUE_NAME)
  }
  const named = memberNamed(answered.where, MEASURES)?.uniqueName
  // Neither the axes nor the statement nor the slicer - a WHERE set gets none - name a measure: the numbers are the cube's own one.
  const unnamed = !answered.measures?.length && !named && !answered.valued?.length && answered.hasValues && defaultMeasure ? [defaultMeasure] : []
  const used = unnamed.length ? unnamed : !dropped ? (answered.valued ?? []) : answered.measures?.length ? answered.measures : named ? [named] : []
  const groups = used.map(measure => ({ measure, row: measureRows.get(measure) }))
  const ofGroup = groups.filter(g => Number(g.row?.MEASURE_AGGREGATOR) !== CALCULATED && g.row?.MEASUREGROUP_NAME && related.has(g.row.MEASUREGROUP_NAME))
  const known = ofGroup.length > 0 && ofGroup.length === groups.length
  return dimension => {
    if (dropped && !known) return []
    const without = ofGroup.filter(g => !related.get(g.row!.MEASUREGROUP_NAME!)!.has(dimension))
    return without.length ? without.map(g => g.row?.MEASURE_CAPTION ?? parts(g.measure).at(-1)!) : undefined
  }
}

/**
 * The whole picture, from what the answer said, the cube's metadata and
 * the default members asked for: every hierarchy, captioned and described,
 * those the statement leaves to the server with the member it used, and
 * the same a dimension at a time.
 *
 * The measures count as left to the server only where the statement names
 * no measure: then the cube's default measure is what the numbers are.
 */
export function resolveDefaults(
  answered: Answered,
  context: CubeContext,
  defaults: Map<string, CellsetMember> = new Map(),
): QueryDefaults {
  const rows = new Map(context.hierarchies.map(row => [row.HIERARCHY_UNIQUE_NAME, row]))
  const order = new Map(context.hierarchies.map((row, at) => [row.HIERARCHY_UNIQUE_NAME, at]))
  const dimensionRows = new Map((context.dimensions ?? []).map(d => [d.DIMENSION_UNIQUE_NAME, d]))
  const dimensionCaption = (dimension: string) => dimensionRows.get(dimension)?.DIMENSION_CAPTION ?? parts(dimension)[0]!

  const described = (h: QueryHierarchy): QueryHierarchy => {
    const row = rows.get(h.hierarchy)
    const dimension = row?.DIMENSION_UNIQUE_NAME ?? dimensionOf(h.hierarchy)
    const own = row?.HIERARCHY_CAPTION ?? hierarchyLabel(h.hierarchy).split(' · ').at(-1)!
    const ofDimension = dimensionCaption(dimension)
    return {
      ...h,
      caption: row?.HIERARCHY_CAPTION ? (ofDimension !== own ? `${ofDimension} · ${own}` : own) : h.caption,
      hierarchyCaption: own,
      dimension,
      dimensionCaption: ofDimension,
      ...(row?.DESCRIPTION ? { description: row.DESCRIPTION } : {}),
      userHierarchy: isUser(row),
    }
  }
  const defaultOf = (hierarchy: string) => {
    const row = rows.get(hierarchy)
    const member = defaults.get(hierarchy)
    const uniqueName = member?.uniqueName ?? row?.DEFAULT_MEMBER
    return {
      member: member?.caption ?? (uniqueName ? parts(uniqueName).at(-1) : undefined),
      memberUniqueName: uniqueName,
      levelNumber: member?.levelNumber,
    }
  }

  const named = new Set(answered.explicit.map(h => h.hierarchy))
  /*
   * A hierarchy of the WHERE clause the slicer does not hold. For a set of
   * several members that is how it is; for one tuple the server left the
   * slicer out because a measure's group does not relate to a dimension of
   * it - and then the cube tells which measures went without.
   */
  const whereSet = isWhereSet(answered.where)
  const dropped = answered.slicer === false && !whereSet && answered.where.trim() !== ''
  const defaultMeasure = defaultOf(MEASURES).memberUniqueName
  const notAppliedTo = unappliedMeasures(answered, context, dropped, defaultMeasure)
  // A missing slicer tells of the WHERE clause only, so a subselect is judged by the values.
  const notRestricted = unappliedMeasures(answered, context, false, defaultMeasure)
  const inWhere: QueryHierarchy[] = context.hierarchies
    .filter(row => !named.has(row.HIERARCHY_UNIQUE_NAME) && names(answered.where, row.HIERARCHY_UNIQUE_NAME))
    .map(row => {
      const hierarchy = row.HIERARCHY_UNIQUE_NAME
      const entry: QueryHierarchy = { hierarchy, caption: hierarchyLabel(hierarchy), place: 'where' }
      if (!dropped) return entry
      const member = memberNamed(answered.where, hierarchy)
      return { ...entry, ...(member ? { member: member.caption, memberUniqueName: member.uniqueName } : {}) }
    })
  inWhere.forEach(h => named.add(h.hierarchy))
  // With no slicer to find it in, a member written in short is known by its dimension alone.
  if (dropped) {
    for (const chain of chainsOf(answered.where)) {
      if (chain.parts.length < 2 || context.hierarchies.some(row => names(chain.text, row.HIERARCHY_UNIQUE_NAME))) continue
      const own = context.hierarchies.filter(
        row => visible(row) && parts(row.DIMENSION_UNIQUE_NAME ?? dimensionOf(row.HIERARCHY_UNIQUE_NAME))[0]!.toLowerCase() === chain.parts[0],
      )
      const row = own.find(isUser) ?? own[0]
      if (!row || row.HIERARCHY_UNIQUE_NAME === MEASURES || named.has(row.HIERARCHY_UNIQUE_NAME)) continue
      const hierarchy = row.HIERARCHY_UNIQUE_NAME
      inWhere.push({ hierarchy, caption: hierarchyLabel(hierarchy), place: 'where', member: parts(chain.text).at(-1)!, memberUniqueName: chain.text })
      named.add(hierarchy)
    }
  }
  // A hierarchy a subselect restricts, where the slicer did not already say so.
  const restriction = answered.restriction ?? ''
  const inSubselect: QueryHierarchy[] = context.hierarchies
    .filter(row => !named.has(row.HIERARCHY_UNIQUE_NAME) && names(restriction, row.HIERARCHY_UNIQUE_NAME))
    .map(row => ({ hierarchy: row.HIERARCHY_UNIQUE_NAME, caption: hierarchyLabel(row.HIERARCHY_UNIQUE_NAME), place: 'subselect' }))
  inSubselect.forEach(h => named.add(h.hierarchy))

  const explicit = [...answered.explicit, ...inWhere, ...inSubselect].map(h => {
    const entry = described(h)
    if (h.place === 'where') {
      const isAll = h.member === undefined ? undefined : atAll(rows.get(h.hierarchy), h.memberUniqueName, h.levelNumber)
      // At the All member there is nothing a measure could go without.
      const measures = isAll || h.hierarchy === MEASURES ? undefined : notAppliedTo(entry.dimension!)
      if (measures) entry.notApplied = measures
      else if (h.member !== undefined) entry.isAll = isAll
    } else if (h.place === 'subselect' && h.hierarchy !== MEASURES) {
      const measures = notRestricted(entry.dimension!)
      if (measures) entry.notApplied = measures
    }
    // A subselect sets no member, so the default stays what the cells are read at.
    if (h.hierarchy === MEASURES || h.place === 'subselect') return entry
    const { member: instead, memberUniqueName: insteadName } = defaultOf(h.hierarchy)
    return instead && instead !== h.member && insteadName !== h.memberUniqueName ? { ...entry, instead } : entry
  })

  const measureNamed = explicit.some(h => h.hierarchy === MEASURES)
  const fromSlicer = new Map(answered.implicit.map(h => [h.hierarchy, h]))
  const left = [
    ...context.hierarchies.filter(row => visible(row) && !named.has(row.HIERARCHY_UNIQUE_NAME)).map(row => row.HIERARCHY_UNIQUE_NAME),
    // What the server put in the slicer is shown even if the metadata hides it or lacks it.
    ...[...fromSlicer.keys()].filter(h => !named.has(h) && !(rows.has(h) && visible(rows.get(h)!))),
  ].filter(hierarchy => !(measureNamed && hierarchy === MEASURES))

  const implicit = [...new Set(left)].map(hierarchy => {
    const slicer = fromSlicer.get(hierarchy)
    const fallback = defaultOf(hierarchy)
    const memberUniqueName = slicer?.memberUniqueName ?? fallback.memberUniqueName
    const levelNumber = slicer?.levelNumber ?? fallback.levelNumber
    const isAll = atAll(rows.get(hierarchy), memberUniqueName, levelNumber)
    /*
     * In a dimension the statement names, the slicer moves the other
     * hierarchies along where they are related. One still at its own
     * default, below All, was not moved: it filters beside the one named.
     */
    const untouched = slicer ? memberUniqueName === fallback.memberUniqueName : !fromSlicer.size
    return described({
      hierarchy,
      caption: hierarchyLabel(hierarchy),
      place: 'default',
      member: slicer?.member ?? fallback.member,
      memberUniqueName,
      ...(levelNumber !== undefined ? { levelNumber } : {}),
      isAll,
      ...(isAll === false && untouched && hierarchy !== MEASURES && memberUniqueName !== undefined ? { filtersToo: true } : {}),
    })
  })
  const rank = (h: QueryHierarchy) => order.get(h.hierarchy) ?? Number.MAX_SAFE_INTEGER

  // A dimension at a time: in the cube's order, then any the metadata did not list.
  const dimensionOrder = [
    ...(context.dimensions ?? []).map(d => d.DIMENSION_UNIQUE_NAME),
    ...context.hierarchies.map(row => row.DIMENSION_UNIQUE_NAME ?? dimensionOf(row.HIERARCHY_UNIQUE_NAME)),
    ...[...explicit, ...implicit].map(h => h.dimension!),
  ]
  const dimensions: QueryDimension[] = [...new Set(dimensionOrder)]
    .map(dimension => {
      const own = explicit.filter(h => h.dimension === dimension)
      const left = implicit.filter(h => h.dimension === dimension)
      const hierarchies = [...own, ...left].sort((a, b) => rank(a) - rank(b))
      const where = own.find(h => h.place === 'where')
      const shown = where ?? own[0] ?? standIn(left)
      const description = dimensionRows.get(dimension)?.DESCRIPTION
      return {
        dimension,
        caption: dimensionCaption(dimension),
        ...(description ? { description } : {}),
        kind: own.length ? 'explicit' : shown ? 'implicit' : 'open',
        ...(shown ? { shown } : {}),
        hierarchies,
      } as QueryDimension
    })
    .filter(d => d.hierarchies.length)

  // Those that filter first, the rest in the cube's order.
  const weight = (h: QueryHierarchy) => (h.isAll === false ? 0 : h.isAll === undefined ? 1 : 2)
  implicit.sort((a, b) => weight(a) - weight(b) || rank(a) - rank(b))
  return {
    explicit,
    implicit,
    dimensions,
    ...(context.serverDescription ? { serverDescription: context.serverDescription } : {}),
    ...(context.catalogDescription ? { catalogDescription: context.catalogDescription } : {}),
    ...(context.cubeDescription ? { cubeDescription: context.cubeDescription } : {}),
  }
}

/**
 * The details of one statement and its answer. With a source, the cube is
 * asked about when the details are first opened, once; without one, what
 * the answer's slicer holds is all there is.
 */
export function xmlaQueryDetails(answer: ExecuteAnswer | null, options: QueryDetailsOptions): QueryDetails {
  const cellset = answer === null ? null : readCellset(answer)
  const cube = cubeOf(options.statement) ?? options.cube
  const answered: Answered = cellset
    ? answeredHierarchies(cellset, options.statement)
    : { explicit: [], implicit: [], subselects: subselectsOf(options.statement), ...fixedBy(options.statement) }
  const details: QueryDetails = {
    language: 'MDX',
    statement: options.statement,
    ...(options.server ? { server: options.server } : {}),
    ...(options.connection ? { connection: options.connection } : {}),
    ...(options.catalog ? { catalog: options.catalog } : {}),
    ...(cube ? { cube } : {}),
    explicit: answered.explicit,
    ...(answered.subselects?.length ? { subselects: answered.subselects } : {}),
  }
  const { source } = options
  if (source && cube) {
    let loading: Promise<QueryDefaults> | null = null
    details.defaults = () =>
      (loading ??= (async () => {
        const context = await source.context(cube)
        /*
         * Only what the answer left out - on a server that sends the whole
         * slicer, the statement's own. Those of the WHERE clause too: the
         * member they stand instead of is only a key in the metadata.
         */
        const inSlicer = new Set(
          answered.implicit.map(h => h.hierarchy).concat(answered.explicit.filter(h => h.place === 'subselect').map(h => h.hierarchy)),
        )
        const missing = context.hierarchies.filter(row => visible(row) && !inSlicer.has(row.HIERARCHY_UNIQUE_NAME))
        const statement = defaultMembersStatement(cube, missing.map(row => row.HIERARCHY_UNIQUE_NAME))
        let defaults = new Map<string, CellsetMember>()
        if (statement) {
          try {
            defaults = defaultMembersOf(await source.execute(statement))
          } catch (error) {
            // The captions are then read off the unique names; the list itself stands.
            console.warn('The default members of the cube could not be read', error)
          }
        }
        return resolveDefaults(answered, context, defaults)
      })().catch(error => {
        loading = null
        throw error
      }))
  } else if (answered.implicit.length) {
    details.defaults = resolveDefaults(answered, { hierarchies: [] })
  }
  return details
}
