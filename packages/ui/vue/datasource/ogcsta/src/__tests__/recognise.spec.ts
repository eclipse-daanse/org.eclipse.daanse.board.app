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
import { recogniseOgcSta } from '../recognise'

/* Answers recorded from https://iot.hamburg.de (FROST), shortened. */
const ROOT = {
  value: [
    { name: 'Datastreams', url: 'https://iot.hamburg.de/v1.1/Datastreams' },
    { name: 'Things', url: 'https://iot.hamburg.de/v1.1/Things' },
  ],
  serverSettings: { conformance: ['http://www.opengis.net/spec/iot_sensing/1.1/req/datamodel'] },
}
const THINGS = {
  value: [
    {
      '@iot.selfLink': 'https://iot.hamburg.de/v1.1/Things(3)',
      '@iot.id': 3,
      name: 'StadtRad-Station 4afa5a3f-5257-4336-b12d-7990693673c5',
    },
  ],
}

function input(address: string, json?: unknown): RecognitionInput {
  return {
    address,
    url: new URL(address),
    status: 200,
    contentType: 'application/json;charset=utf-8',
    header: () => null,
    body: JSON.stringify(json ?? {}),
    json,
  }
}

describe('recognising an OGC SensorThings API', () => {
  it('takes the service root before the version as the connection, and says it was the path', () => {
    const found = recogniseOgcSta(input('https://iot.hamburg.de/v1.1/Things?$top=1', THINGS))

    expect(found?.connection).toEqual({ type: 'rest', config: { url: 'https://iot.hamburg.de' } })
    expect(found?.reason).toEqual({ key: 'datasourceOgcsta:Recognised.path', values: { path: '/v1.1/Things' } })
    expect(found?.datasource).toEqual({ config: {}, name: 'iot.hamburg.de' })
    /* The answer carries @iot.id: surer than the path alone. */
    expect(found!.score).toBeGreaterThan(0.9)
  })

  it('keeps a path in front of the version: FROST-Server below a host', () => {
    const found = recogniseOgcSta(
      input('https://example.org/FROST-Server/v1.1/Datastreams(42)/Observations?$top=10'),
    )

    expect(found?.connection?.config.url).toBe('https://example.org/FROST-Server')
    expect(found?.reason.values?.path).toBe('/v1.1/Datastreams')
  })

  it('recognises the root of a service by the entity sets it lists', () => {
    const found = recogniseOgcSta(input('https://iot.hamburg.de/v1.1', ROOT))

    expect(found?.reason.key).toBe('datasourceOgcsta:Recognised.root')
    expect(found?.connection?.config.url).toBe('https://iot.hamburg.de')
  })

  it('leaves alone what is not one: another version, another path, a plain API', () => {
    expect(recogniseOgcSta(input('https://example.org/v1.0/Things'))).toBeUndefined()
    expect(recogniseOgcSta(input('https://example.org/v1.1/forecast', { hourly: {} }))).toBeUndefined()
    expect(recogniseOgcSta(input('https://api.open-meteo.com/v1/forecast?latitude=50'))).toBeUndefined()
  })

  it('reads a path of thousands of parentheses at once', () => {
    const started = performance.now()
    const found = recogniseOgcSta(input(`https://example.org/v1.1/Things${'(a'.repeat(50_000)}`))
    expect(performance.now() - started).toBeLessThan(500)
    expect(found?.reason.values?.path).toBe('/v1.1/Things')
  })
})
