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
 * Whether a pasted address is an RSS or Atom feed (#1512).
 *
 * By the content type where the server names it, by the root element
 * otherwise - many feeds come as `text/xml` or `application/xml`. A feed
 * reads through an RSS connection on the whole address, so that is the
 * connection proposed; the source itself has nothing more to set.
 * i18n-keys: datasourceRss:Recognised.*
 */
export function recogniseRss(input: RecognitionInput): SourceRecognition | undefined {
  const kind = kindOf(input)
  if (!kind) return undefined
  return {
    score: kind.byType ? 0.9 : 0.85,
    reason: { key: `datasourceRss:Recognised.${kind.byType ? 'contentType' : 'element'}`, values: { feed: kind.feed } },
    connection: { type: 'rss', config: { url: input.address } },
    datasource: { config: {}, name: titleOf(input.body) ?? input.url.hostname },
  }
}

function kindOf(input: RecognitionInput): { feed: string; byType: boolean } | undefined {
  if (/application\/rss\+xml/.test(input.contentType)) return { feed: 'RSS', byType: true }
  if (/application\/atom\+xml/.test(input.contentType)) return { feed: 'Atom', byType: true }
  if (input.json !== undefined) return undefined
  const head = input.body.replace(/^﻿/, '').replace(/<\?xml[^>]*\?>/, '').replace(/<!--[\s\S]*?-->/g, '').trimStart()
  if (/^<rss[\s>]/i.test(head) || /^<rdf:RDF[\s>]/i.test(head)) return { feed: 'RSS', byType: false }
  if (/^<feed[\s>][^>]*http:\/\/www\.w3\.org\/2005\/Atom/i.test(head)) return { feed: 'Atom', byType: false }
  return undefined
}

/** The feed's own title, the first one in it. */
function titleOf(body: string): string | undefined {
  const found = /<title[^>]*>\s*(?:<!\[CDATA\[)?([^<\]]+?)(?:\]\]>)?\s*<\/title>/i.exec(body)
  return found?.[1]?.trim() || undefined
}
