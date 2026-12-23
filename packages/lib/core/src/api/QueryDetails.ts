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
 * What a source says about the statement behind the data it handed out:
 * where it ran, what it said, and which parts of the cube it fixed.
 *
 * A number on a board is only as good as the question it answers, and an
 * MDX statement leaves most of that question unsaid: every hierarchy it
 * does not name is still part of the coordinate of every cell, filled in
 * by the server with that hierarchy's default member. A default that is
 * not the All member - the current publication, the latest year - filters
 * as surely as a WHERE clause, and nobody reading the chart can tell.
 *
 * Here rather than beside the XMLA source, because the frame of a widget
 * reads it without knowing what kind of source it is, and a composer hands
 * on what the sources it combines say. Plain data and one function; nothing
 * of it survives into the bundle but the guard.
 */

/**
 * Where a hierarchy stands in the statement, or that the server chose its
 * member. A subselect - FROM (SELECT ... FROM [Cube]) - restricts the cells
 * to what it selects but sets no member: it shows nowhere in the answer.
 */
export type QueryPlace = 'columns' | 'rows' | 'pages' | 'chapters' | 'sections' | 'axis' | 'where' | 'subselect' | 'default'

/** One hierarchy of the cube as the statement used it. */
export interface QueryHierarchy {
  /** Its unique name, [Time].[Calendar]. */
  hierarchy: string
  /** As people read it: the hierarchy's caption, its dimension's before it where the two differ. */
  caption: string
  /** The hierarchy's own caption, and its dimension's - for a table that shows them apart. */
  hierarchyCaption?: string
  dimension?: string
  dimensionCaption?: string
  /** What the cube says the hierarchy is, where it says anything. */
  description?: string
  /** A user hierarchy (levels someone designed) rather than an attribute hierarchy. */
  userHierarchy?: boolean
  place: QueryPlace
  /** For an axis beyond the fourth, its ordinal. */
  axis?: number
  /**
   * The member that stood for it: the one in the WHERE clause, or the one
   * the server filled in. Absent for a hierarchy on an axis, which stands
   * for many, and for one the WHERE clause names in a set.
   */
  member?: string
  /** That member's unique name, and its level's number: 0 is the top. */
  memberUniqueName?: string
  levelNumber?: number
  /**
   * Whether that member is the top of a hierarchy that adds up - its All
   * member, which filters nothing. False for one below it, for a hierarchy
   * without an All member (a scenario, a currency), and for the measure.
   */
  isAll?: boolean
  /**
   * For a hierarchy left to the server: it stands at its own default member,
   * below All, whatever another hierarchy of its dimension was set to -
   * 1997 still holds beside a WHERE of [Time.Year].[1998].
   */
  filtersToo?: boolean
  /**
   * For a hierarchy the statement places: the default member it stands in
   * for, which is what the answer would have used without it.
   */
  instead?: string
  /**
   * For a member of the WHERE clause the server did not apply: the
   * measures whose group does not relate to its dimension, so their cells
   * were read without it. Empty where the server said so - it sent no
   * slicer for a WHERE clause of one tuple - but the cube did not say which.
   */
  notApplied?: string[]
}

/**
 * One dimension of the cube and what the statement made of it. The slicer
 * holds a member for every hierarchy of a dimension, and those agree with
 * each other - Germany as the country puts the geography at Germany too -
 * so a dimension is read as one: the hierarchy the statement names, else
 * the one held deepest.
 */
export interface QueryDimension {
  dimension: string
  caption: string
  description?: string
  /**
   * explicit: the statement names one of its hierarchies; implicit: none,
   * but one of them is held below its top; open: every one at its All member.
   */
  kind: 'explicit' | 'implicit' | 'open'
  /** The hierarchy that stands for the dimension; none for an open one. */
  shown?: QueryHierarchy
  /** Every hierarchy of it the answer says something about, in the cube's order. */
  hierarchies: QueryHierarchy[]
}

/** What a source learns about the cube only when asked: it costs a round trip. */
export interface QueryDefaults {
  /** The hierarchies the statement leaves to the server, with the member it used. */
  implicit: QueryHierarchy[]
  /** The statement's own hierarchies again, now with their captions and defaults. */
  explicit: QueryHierarchy[]
  /** The same, a dimension at a time, in the cube's order. */
  dimensions?: QueryDimension[]
  /** What the server, the catalog and the cube say they are. */
  serverDescription?: string
  catalogDescription?: string
  cubeDescription?: string
}

export interface QueryDetails {
  /** The language of the statement: MDX for a cube, SQL for a table. */
  language: 'MDX' | 'SQL' | (string & {})
  statement: string
  /** The address of the server it was sent to, and the connection that names it. */
  server?: string
  connection?: string
  catalog?: string
  cube?: string
  /** The hierarchies the statement names: on an axis, in the WHERE clause or in a subselect. */
  explicit: QueryHierarchy[]
  /** What each subselect of the statement selects, outermost first: its axes, as written. */
  subselects?: string[]
  /**
   * The hierarchies the statement leaves to the server. A function, because
   * finding them asks the server again; a value, where whoever built the
   * details already knows them.
   */
  defaults?: QueryDefaults | (() => Promise<QueryDefaults>)
}

/** A source that tells what statements its data came from. */
export interface QueryDescribing {
  /** The languages of the statements it sends, known before the first is sent; empty for a composer whose sources send none. */
  queryLanguages(): QueryDetails['language'][]
  /** The statements behind the data handed out last; empty before the first. */
  queryDetails(): QueryDetails[]
  /**
   * The statement one answer came from, by the object getData resolved to.
   * Widgets that share a source may each have asked it something else.
   */
  queryDetailsOf?(answer: object): QueryDetails[] | undefined
  /** Called whenever those change; hands back the way to stop listening. */
  onQueryDetails(listener: () => void): () => void
}

export function describesQueries(source: unknown): source is QueryDescribing {
  return (
    typeof (source as QueryDescribing | null)?.queryLanguages === 'function' &&
    typeof (source as QueryDescribing | null)?.queryDetails === 'function' &&
    typeof (source as QueryDescribing | null)?.onQueryDetails === 'function'
  )
}

/**
 * What the sources a composer reads from say about their statements, as
 * the composer's own: a chart drawn from an XMLA source through the chart
 * composer came from that source's MDX, and its frame shows it.
 *
 * The sources are asked each time rather than kept: a composer's list
 * changes with its settings, and a source that is gone has nothing to say.
 */
export function forwardedQueries(sources: () => unknown[]): QueryDescribing {
  const describing = () => {
    try {
      return sources().filter(describesQueries)
    } catch {
      return []
    }
  }
  return {
    queryLanguages: () => [...new Set(describing().flatMap(source => source.queryLanguages()))],
    queryDetails: () => describing().flatMap(source => source.queryDetails()),
    onQueryDetails: (listener: () => void) => {
      const stops = describing().map(source => source.onQueryDetails(listener))
      return () => stops.forEach(stop => stop())
    },
  }
}
