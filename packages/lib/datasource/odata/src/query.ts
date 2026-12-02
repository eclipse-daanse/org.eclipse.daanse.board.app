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
 * The query of an OData data source as a request path, and its answer as
 * rows and as a table (#1442). Read only: only the system query options of
 * a GET are built.
 */

/** What is asked of an entity set; the options as they go into the URL. */
export interface ODataQuery {
  entitySet?: string
  select?: string
  filter?: string
  orderBy?: string
  expand?: string
  top?: number | null
  skip?: number | null
}

export type ODataRow = Record<string, unknown>

/** How many pages the service cuts are followed without a $top. */
export const MAX_PAGES = 50

const text = (value: unknown) => (value === undefined || value === null ? '' : String(value).trim())

/** A whole number of at least 0, or 0. */
const count = (value: unknown) => {
  const n = Number(value ?? 0)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

/**
 * Percent-encodes what has to be and leaves readable what OData expressions
 * are made of - the path is shown in the preview and meant to be read.
 */
function encodeOption(value: string): string {
  return encodeURIComponent(value)
    .replace(/%2C/g, ',')
    .replace(/%2F/g, '/')
    .replace(/%3A/g, ':')
    .replace(/%40/g, '@')
    .replace(/%24/g, '$')
    .replace(/%3D/g, '=')
    .replace(/%28/g, '(')
    .replace(/%29/g, ')')
    .replace(/%27/g, "'")
}

/** The service root of an address: no `$metadata`, query or trailing slash. */
export function serviceRootOf(url: string): string {
  let root = text(url)
  /* Cut by position: an unanchored pattern would rescan the rest at every `?` or `#` */
  const query = root.search(/[?#]/)
  if (query >= 0) root = root.slice(0, query)
  root = root.replace(/\/\$metadata$/i, '')
  let end = root.length
  while (end > 0 && root[end - 1] === '/') end--
  return root.slice(0, end)
}

/** The path of `$metadata`, after the address of the connection. */
export const METADATA_PATH = '/$metadata'

/**
 * The path of the query after the service root: `/Products?$select=…`.
 * Empty options are left out; `$top` only where it is above 0.
 */
export function queryPath(query: ODataQuery): string {
  const set = text(query.entitySet)
  const options: [string, string][] = []
  const add = (name: string, value: string) => {
    if (value) options.push([name, value])
  }
  // Spaces around the commas of a list are no part of the names.
  const list = (value: unknown) =>
    text(value)
      .split(',')
      .map((each) => each.trim())
      .filter(Boolean)
      .join(',')
  add('$select', list(query.select))
  add('$filter', text(query.filter))
  add('$orderby', list(query.orderBy))
  add('$expand', list(query.expand))
  const top = count(query.top)
  if (top) add('$top', String(top))
  const skip = count(query.skip)
  if (skip) add('$skip', String(skip))
  const joined = options.map(([name, value]) => `${name}=${encodeOption(value)}`).join('&')
  const path = `/${encodeURIComponent(set)}`
  return joined ? `${path}?${joined}` : path
}

/**
 * The path of a next page (`@odata.nextLink`) after the service root. The
 * link is absolute, or relative to the service root; either way the path
 * from the entity set on is kept. Null where it does not name the set.
 */
export function nextPathOf(nextLink: unknown, entitySet: string): string | null {
  const link = text(nextLink)
  if (!link) return null
  const set = encodeURIComponent(text(entitySet))
  if (!set) return null
  if (link.startsWith(set) && /^[?(/]|^$/.test(link.slice(set.length, set.length + 1))) return `/${link}`
  const at = new RegExp(`/${set.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[?(/]|$)`).exec(link)
  return at ? link.slice(at.index) : null
}

/** One page of a collection: its rows and where the next one is. */
export interface ODataPage {
  rows: ODataRow[]
  nextLink: string | null
}

/**
 * A page read from an answer. A collection answers `{ value: [...] }`, a
 * single entity itself. 4.01 allows the annotations without `odata.`.
 */
export function pageOf(body: unknown): ODataPage {
  const object = (body ?? {}) as Record<string, unknown>
  const rows = Array.isArray(object.value) ? (object.value as ODataRow[]) : [object]
  const next = object['@odata.nextLink'] ?? object['@nextLink']
  return { rows, nextLink: typeof next === 'string' ? next : null }
}

/** The message of an OData error answer, JSON or XML; null where it has none. */
export function errorMessageOf(answer: string): string | null {
  try {
    const body = JSON.parse(answer) as { error?: { message?: unknown } }
    const message = body?.error?.message
    // Some 4.0 services wrapped it: { message: { value } }.
    const value = typeof message === 'object' && message !== null ? (message as { value?: unknown }).value : message
    if (typeof value === 'string' && value) return value
  } catch {
    /* not JSON */
  }
  /* `[^<>]` keeps a run of unclosed `<message` from being rescanned at each one */
  const xml = /<(?:\w+:)?message(?:\s[^<>]*)?>([^<]+)</i.exec(answer)?.[1]
  return xml?.trim() || null
}

/** An annotation of the answer, not a value: `@odata.etag`, `Name@odata.type`. */
const isAnnotation = (key: string) => key.startsWith('@') || key.includes('@')

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * A row as flat columns: the values of an expanded to-one link become
 * columns `Nav/Property`; a to-many link and complex values have no single
 * value and are left out, as are the annotations.
 */
export function flatRowOf(row: ODataRow): Record<string, unknown> {
  const flat: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(row)) {
    if (isAnnotation(key) || Array.isArray(value)) continue
    if (isPlainObject(value)) {
      for (const [inner, innerValue] of Object.entries(value)) {
        if (isAnnotation(inner) || Array.isArray(innerValue) || isPlainObject(innerValue)) continue
        flat[`${key}/${inner}`] = innerValue
      }
      continue
    }
    flat[key] = value
  }
  return flat
}

/** The rows as the data table the widgets read: headers, items and rows. */
export function tableOf(rows: readonly ODataRow[]): { headers: string[]; items: Record<string, unknown>[]; rows: unknown[][] } {
  const items = rows.map(flatRowOf)
  const headers: string[] = []
  const seen = new Set<string>()
  for (const item of items) {
    for (const key of Object.keys(item)) {
      if (seen.has(key)) continue
      seen.add(key)
      headers.push(key)
    }
  }
  return { headers, items, rows: items.map((item) => headers.map((header) => item[header] ?? null)) }
}
