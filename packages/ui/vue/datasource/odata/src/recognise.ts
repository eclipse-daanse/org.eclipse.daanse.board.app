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
import { parseMetadata, serviceRootOf } from 'org.eclipse.daanse.board.app.lib.datasource.odata'

/**
 * Whether a pasted address is an OData service (#1512).
 *
 * An OData answer says where it comes from: `@odata.context` names the
 * service's `$metadata` and, after the `#`, the entity set. That is the
 * surest sign and it also gives the service root, which is what the
 * connection is on - the store asks `/<entity set>?$top=…` below it. The
 * query options of the address become the source's settings. A `$metadata`
 * document is recognised too, with its first entity set proposed.
 *
 * The `OData-Version` header would say it as well, but most services do
 * not let the browser see it.
 * i18n-keys: datasourceOdata:Recognised.*
 */
export function recogniseOData(input: RecognitionInput): SourceRecognition | undefined {
  const json = input.json as Record<string, unknown> | undefined
  const context = typeof json?.['@odata.context'] === 'string' ? (json['@odata.context'] as string) : undefined

  if (context) {
    const [metadata, fragment = ''] = context.split('#')
    const root = serviceRootOf(metadata)
    const entitySet = entitySetOf(fragment) || firstListed(json)
    if (!root || !entitySet) return undefined
    return {
      score: 0.95,
      reason: { key: 'datasourceOdata:Recognised.context', values: { entitySet } },
      connection: { type: 'rest', config: { url: root } },
      datasource: { config: { entitySet, ...queryOptionsOf(input.url) }, name: entitySet },
    }
  }

  if (/\/\$metadata$/i.test(input.url.pathname) && /<edmx:Edmx\b|"\$Version"/.test(input.body)) {
    const root = serviceRootOf(input.address)
    let entitySet = ''
    try {
      entitySet = parseMetadata(input.body).entitySets[0]?.name ?? ''
    } catch {
      entitySet = ''
    }
    /* Without an entity set the source would read nothing: not claimed. */
    if (!entitySet) return undefined
    return {
      score: 0.9,
      reason: { key: 'datasourceOdata:Recognised.metadata' },
      connection: { type: 'rest', config: { url: root } },
      datasource: { config: { entitySet }, name: entitySet },
    }
  }
  return undefined
}

/** `Customers(CustomerID,CompanyName)`, `Customers/$entity` -> `Customers`. */
function entitySetOf(fragment: string): string {
  return decodeURIComponent(fragment.split(/[(/]/)[0] ?? '').trim()
}

/** A service document lists its entity sets; the first is proposed. */
function firstListed(json: Record<string, unknown> | undefined): string {
  const value = json?.value
  if (!Array.isArray(value)) return ''
  const set = value.find((each) => (each as { kind?: unknown })?.kind === 'EntitySet' || !(each as { kind?: unknown })?.kind)
  return String((set as { name?: unknown } | undefined)?.name ?? '')
}

/** The system query options of the address, as the source's settings name them. */
function queryOptionsOf(url: URL): Record<string, unknown> {
  const options: Record<string, unknown> = {}
  const text: [string, string][] = [
    ['$select', 'select'],
    ['$filter', 'filter'],
    ['$orderby', 'orderBy'],
    ['$expand', 'expand'],
  ]
  for (const [option, setting] of text) {
    const value = url.searchParams.get(option)
    if (value) options[setting] = value
  }
  for (const [option, setting] of [
    ['$top', 'top'],
    ['$skip', 'skip'],
  ] as const) {
    const value = Number(url.searchParams.get(option))
    if (url.searchParams.has(option) && Number.isFinite(value)) options[setting] = value
  }
  return options
}
