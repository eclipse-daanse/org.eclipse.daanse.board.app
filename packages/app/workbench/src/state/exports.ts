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
 * What a result can be taken away as: the connection and query for Excel
 * (.odc), the cells as JSON, and any file the browser should save.
 *
 * The .odc is written by lib.connection.xmla from the saved connection the
 * run went to - never with its password, which Excel asks for itself.
 */

import { odcFileName, writeOdc } from 'org.eclipse.daanse.board.app.lib.connection.xmla'
import type { SavedConnection } from './connections'
import type { RunResult } from './workbench'

export interface OdcFile {
  name: string
  content: string
}

/**
 * The connection of a run for Excel: the cube itself, or - with `query` -
 * the run's MDX statement as the command. Either way the statement is in
 * the file's description, so it travels with the connection.
 */
export function odcFor(connection: SavedConnection, result: Pick<RunResult, 'catalog' | 'cube' | 'statement'>, lcid: number, query = false): OdcFile {
  const source = {
    url: connection.url,
    catalog: result.catalog || connection.catalog,
    cube: result.cube || connection.cube,
    security: connection.security,
    user: connection.user,
    localeIdentifier: lcid,
  }
  return {
    name: odcFileName(source, query ? ' - query' : ''),
    content: writeOdc(source, {
      statement: query ? result.statement : undefined,
      description: result.statement.trim(),
      keywords: 'MDX XMLA Daanse',
    }),
  }
}

/** Hands a file to the browser to save. */
export function saveFile(name: string, content: BlobPart, type: string): void {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([content], { type }))
  link.download = name
  link.click()
  // After the click has been handled: revoking at once can cancel it in some browsers.
  setTimeout(() => URL.revokeObjectURL(link.href), 0)
}

/** Saves a data: URL - a canvas drawn as PNG - under a name. */
export function saveDataUrl(name: string, url: string): void {
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
}
