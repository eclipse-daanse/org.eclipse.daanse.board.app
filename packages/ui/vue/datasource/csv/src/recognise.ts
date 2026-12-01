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

import type { RecognitionInput, SourceRecognition } from 'org.eclipse.daanse.board.app.lib.api.datasource'

/**
 * Whether a pasted address answers CSV (#1512).
 *
 * The content type says it surely; an address ending in `.csv` whose answer
 * is text, not JSON, says it nearly as well - many servers send CSV as
 * `text/plain` or `application/octet-stream`. A CSV source reads a path
 * below a REST connection, so no connection is proposed: the address is
 * cut into base and path as for a REST source. The separator the first
 * lines agree on is proposed with it.
 * i18n-keys: datasourceCsv:Recognised.*
 */
export function recogniseCsv(input: RecognitionInput): SourceRecognition | undefined {
  const byType = /\b(text|application)\/(csv|x-csv)\b/.test(input.contentType)
  const byName = /\.csv$/i.test(input.url.pathname)
  if (!byType && !(byName && input.json === undefined)) return undefined

  const separator = separatorOf(input.body)
  return {
    score: byType ? 0.9 : 0.7,
    reason: byType
      ? { key: 'datasourceCsv:Recognised.contentType', values: { type: input.contentType.split(';')[0] } }
      : { key: 'datasourceCsv:Recognised.extension' },
    datasource: { config: separator ? { separators: [separator] } : {} },
  }
}

/** The separator the first lines have in equal number, if one does. */
export function separatorOf(body: string): string | undefined {
  const lines = body.split(/\r?\n/).filter((line) => line.trim()).slice(0, 5)
  if (!lines.length) return undefined
  for (const candidate of [';', '\t', ',', '|']) {
    const counts = lines.map((line) => line.split(candidate).length - 1)
    if (counts[0] > 0 && counts.every((count) => count === counts[0])) return candidate
  }
  return undefined
}
