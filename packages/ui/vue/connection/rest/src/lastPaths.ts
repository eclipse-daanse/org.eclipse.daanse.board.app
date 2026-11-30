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
 * The path last read in the preview of each connection, by connection uid.
 *
 * Kept in this browser, so it is still there after a reload - the
 * tutorials open a board again and expected the path where they left it
 * (#1161). Not in the model, on purpose:
 *
 * - reading a path in a preview would then change the connection, and the
 *   board would be "unsaved" after somebody merely looked at an answer;
 * - the path would travel with the board to everyone who opens it, as if
 *   it were a setting of the connection - which path one person looked at
 *   is their visit, not the connection's configuration.
 *
 * The path that should last for everyone is the one kept by the data
 * source made of it, which "Datenquelle daraus anlegen" carries over.
 *
 * Storage can be missing or refuse - a private window, blocked site data -
 * and then the preview simply starts empty, as it did before.
 */
const KEY = 'daanse.board.restPreviewPaths'

function readAll(): Record<string, string> {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {}
  } catch {
    return {}
  }
}

function writeAll(paths: Record<string, string>) {
  try {
    if (Object.keys(paths).length) localStorage.setItem(KEY, JSON.stringify(paths))
    else localStorage.removeItem(KEY)
  } catch {
    /* Not kept; the preview starts empty next time. */
  }
}

/** The path last read for this connection, or nothing. */
export function lastPathOf(uid: string): string | undefined {
  const path = readAll()[uid]
  return typeof path === 'string' && path ? path : undefined
}

/** Remembers a path for this connection; an empty one forgets it. */
export function rememberPath(uid: string, path: string) {
  const paths = readAll()
  if (path) paths[uid] = path
  else delete paths[uid]
  writeAll(paths)
}

/** Forgets every path - for tests, which each start without any. */
export function forgetPaths() {
  writeAll({})
}
