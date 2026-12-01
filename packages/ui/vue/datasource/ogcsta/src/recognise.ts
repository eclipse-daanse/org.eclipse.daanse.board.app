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
 * Whether a pasted address is an OGC SensorThings API (#1512).
 *
 * The store reads `/v1.1/Things`, `/v1.1/Datastreams` and so on below its
 * connection, so the connection is the service root *before* the version:
 * `https://host/FROST-Server/v1.1/Things` reads through
 * `https://host/FROST-Server`. Only 1.1 is proposed - that is the version
 * the store asks for; a 1.0 address stays what it was, a REST source.
 *
 * The entity set and the query of the address are not kept: the source
 * reads the server's things and datastreams, not one collection. They are
 * what recognised it.
 * i18n-keys: datasourceOgcsta:Recognised.*
 */

const ENTITY_SETS = [
  'Things',
  'Datastreams',
  'MultiDatastreams',
  'Observations',
  'Locations',
  'HistoricalLocations',
  'Sensors',
  'ObservedProperties',
  'FeaturesOfInterest',
  'TaskingCapabilities',
  'Tasks',
  'Actuators',
]

const VERSION = /\/v1\.1(?=\/|$)/

export function recogniseOgcSta(input: RecognitionInput): SourceRecognition | undefined {
  const path = input.url.pathname
  const at = VERSION.exec(path)
  if (!at) return undefined

  const root = `${input.url.origin}${path.slice(0, at.index)}`
  const after = path.slice(at.index + at[0].length).replace(/^\//, '')
  /* `Things(1)` names the set `Things` */
  const segment = after.split('/')[0]
  const set = segment.includes('(') ? segment.slice(0, segment.indexOf('(')) : segment
  const json = input.json as Record<string, unknown> | undefined

  let score = 0
  let reason: SourceRecognition['reason'] | undefined
  if (ENTITY_SETS.includes(set)) {
    score = 0.9
    reason = { key: 'datasourceOgcsta:Recognised.path', values: { path: `/v1.1/${set}` } }
  } else if (!set && isServiceRoot(json)) {
    score = 0.95
    reason = { key: 'datasourceOgcsta:Recognised.root', values: { path: '/v1.1' } }
  }
  if (!reason) return undefined
  /* What the answer says confirms what the address said. */
  if (answersEntities(json)) score = Math.min(1, score + 0.05)

  return {
    score,
    reason,
    connection: { type: 'rest', config: { url: root } },
    datasource: { config: {}, name: input.url.hostname },
  }
}

/** A service root lists its entity sets: `value[].name`, or names the conformance. */
function isServiceRoot(json: Record<string, unknown> | undefined): boolean {
  if (!json) return false
  const settings = json.serverSettings as { conformance?: unknown } | undefined
  if (Array.isArray(settings?.conformance) && settings.conformance.some((each) => /sensorthings/i.test(String(each)))) {
    return true
  }
  const value = json.value
  return Array.isArray(value) && value.some((each) => ENTITY_SETS.includes(String((each as { name?: unknown })?.name)))
}

/** An entity or a collection of them carries `@iot.id`. */
function answersEntities(json: Record<string, unknown> | undefined): boolean {
  if (!json) return false
  if ('@iot.id' in json || '@iot.selfLink' in json) return true
  const value = json.value
  return Array.isArray(value) && value.some((each) => each && typeof each === 'object' && '@iot.id' in each)
}
