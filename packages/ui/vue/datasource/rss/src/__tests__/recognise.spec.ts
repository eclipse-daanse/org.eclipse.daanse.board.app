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

import { describe, expect, it } from 'vitest'
import type { RecognitionInput } from 'org.eclipse.daanse.board.app.lib.api.datasource'
import { recogniseRss, rootElementOf, titleOf } from '../recognise'

/* Recorded from tagesschau.de (sent as application/xml) and a GitHub Atom feed, shortened. */
const TAGESSCHAU = `<?xml version='1.0' encoding='UTF-8'?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>tagesschau.de - die erste Adresse für Nachrichten und Information</title>
    <link>https://www.tagesschau.de/</link>
  </channel>
</rss>`
const ATOM = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="en-US">
  <id>tag:github.com,2008:/eclipse-daanse/org.eclipse.daanse.board.app/commits/main</id>
  <title>Recent Commits to org.eclipse.daanse.board.app:main</title>
</feed>`

function input(address: string, contentType: string, body: string, json?: unknown): RecognitionInput {
  return { address, url: new URL(address), status: 200, contentType, header: () => null, body, json }
}

describe('recognising a feed', () => {
  it('by its root element where the server says only XML, on an RSS connection on the whole address', () => {
    const address = 'https://www.tagesschau.de/index~rss2.xml'
    const found = recogniseRss(input(address, 'application/xml;charset=utf-8', TAGESSCHAU))

    expect(found?.connection).toEqual({ type: 'rss', config: { url: address } })
    expect(found?.reason).toEqual({ key: 'datasourceRss:Recognised.element', values: { feed: 'RSS' } })
    expect(found?.datasource.name).toBe('tagesschau.de - die erste Adresse für Nachrichten und Information')
  })

  it('by the content type of an Atom feed', () => {
    const found = recogniseRss(
      input('https://github.com/eclipse-daanse/org.eclipse.daanse.board.app/commits/main.atom', 'application/atom+xml; charset=utf-8', ATOM),
    )

    expect(found?.reason).toEqual({ key: 'datasourceRss:Recognised.contentType', values: { feed: 'Atom' } })
    expect(found?.score).toBe(0.9)
  })

  it('leaves other XML and JSON alone', () => {
    expect(recogniseRss(input('https://example.org/wfs', 'application/xml', '<wfs:FeatureCollection/>'))).toBeUndefined()
    expect(recogniseRss(input('https://example.org/x', 'application/json', '{}', {}))).toBeUndefined()
  })
})

describe('reading the start of a feed', () => {
  it('skips the byte order mark, the declaration, processing instructions and comments', () => {
    const body = '\uFEFF<?xml version="1.0"?>\n<?xml-stylesheet href="feed.xsl"?>\n<!-- made by hand -->\n<rss version="2.0"/>'
    expect(rootElementOf(body)).toBe('<rss version="2.0"/>')
    expect(recogniseRss(input('https://example.org/feed', 'text/xml', body))?.reason.values?.feed).toBe('RSS')
  })

  it('finds no root element behind an unclosed comment', () => {
    expect(rootElementOf('<!-- <rss>')).toBe('')
  })

  it('takes the title from plain text or a CDATA section, the first that says something', () => {
    expect(titleOf('<channel><title type="text">  News  </title></channel>')).toBe('News')
    expect(titleOf('<title><![CDATA[ Nachrichten ]]></title>')).toBe('Nachrichten')
    expect(titleOf('<title> </title><item><title>Item</title></item>')).toBe('Item')
    expect(titleOf('<titles>x</titles>')).toBeUndefined()
  })

  it('reads bodies built to make a pattern backtrack at once', () => {
    const started = performance.now()
    rootElementOf('<?xml'.repeat(50_000))
    rootElementOf('<!--'.repeat(50_000))
    titleOf('<title'.repeat(50_000))
    titleOf(`<title>${' '.repeat(50_000)}`)
    titleOf(`<title><![CDATA[${' '.repeat(50_000)}`)
    expect(performance.now() - started).toBeLessThan(500)
  })
})
