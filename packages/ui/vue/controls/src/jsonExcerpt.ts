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
 * The part of an answer a tree can show (#1517).
 *
 * The tree draws only the rows on screen, but it lays out every node of the
 * answer first. A SensorThings server that answers 3714 datastreams in one
 * 4.2 MB document made that layout hold the browser for longer than anyone
 * waits. What is shown is therefore an excerpt: the first entries of every
 * list and the first keys of every object, with a marker that says how many
 * more there are, and nothing below a depth nobody opens. The walk stops
 * where the excerpt does, so it costs the excerpt, not the answer.
 *
 * Entries and keys that are shown keep their place - `value[3].name` is
 * the same path in the excerpt as in the answer - so a path chosen in the
 * tree still names the answer's own value. What is not shown cannot be
 * chosen: an entry past the first ones, or anything below the depth - the
 * marker there sits on the path of the object it stands for, and is no
 * more choosable than the others.
 */

export interface ExcerptLimits {
  /** Entries of a list shown. */
  items: number
  /** Keys of an object shown. */
  keys: number
  /** Levels below the top that are shown at all. */
  depth: number
}

export const EXCERPT_LIMITS: ExcerptLimits = { items: 10, keys: 100, depth: 12 }

export interface Excerpt {
  data: unknown
  /** Whether anything was left out. */
  cut: boolean
  /** The paths of the markers, in the tree's own spelling, so they are not offered for choosing. */
  markers: Set<string>
}

/**
 * @param more the marker for `count` entries or keys left out.
 * @param root the path of the top, as the tree names it.
 */
export function excerptOf(
  data: unknown,
  more: (count: number) => string,
  limits: ExcerptLimits = EXCERPT_LIMITS,
  root = 'root',
): Excerpt {
  const markers = new Set<string>()
  let cut = false

  const walk = (value: unknown, path: string, level: number): unknown => {
    if (value === null || typeof value !== 'object') return value
    if (level > limits.depth) {
      cut = true
      markers.add(path)
      return more(Array.isArray(value) ? value.length : Object.keys(value).length)
    }
    if (Array.isArray(value)) {
      const shown = value.slice(0, limits.items).map((each, index) => walk(each, `${path}[${index}]`, level + 1))
      if (value.length > limits.items) {
        cut = true
        markers.add(`${path}[${shown.length}]`)
        shown.push(more(value.length - limits.items))
      }
      return shown
    }
    const keys = Object.keys(value)
    const shown: Record<string, unknown> = {}
    for (const key of keys.slice(0, limits.keys)) {
      shown[key] = walk((value as Record<string, unknown>)[key], childPath(path, key), level + 1)
    }
    if (keys.length > limits.keys) {
      cut = true
      let key = '…'
      while (key in (value as object)) key += '…'
      markers.add(childPath(path, key))
      shown[key] = more(keys.length - limits.keys)
    }
    return shown
  }

  return { data: walk(data, root, 0), cut, markers }
}

/** A key's path as the tree spells it: `.name`, or `["a key"]`. */
function childPath(parent: string, key: string): string {
  return /^[a-zA-Z_]\w*$/.test(key) ? `${parent}.${key}` : `${parent}["${key}"]`
}
