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
import {
  connectionAt,
  connectionName,
  connectionOn,
  cutAt,
  cutPoints,
  parseAddress,
  proposeCut,
  secretParameters,
  sourceName,
} from '../fromUrl'

const METEO =
  'https://api.open-meteo.com/v1/forecast?latitude=50.93&longitude=11.59&hourly=temperature_2m&timezone=Europe%2FBerlin'

function parsed(text: string) {
  const result = parseAddress(text)
  if (!result.ok) throw new Error(result.reason)
  return result
}

describe('parseAddress', () => {
  it('takes an http or https address, as it was typed, without its fragment', () => {
    expect(parsed(`  ${METEO}#top `).address).toBe(METEO)
  })

  it('refuses what is not an address, or not one that can be read', () => {
    expect(parseAddress('api.open-meteo.com/v1/forecast')).toEqual({ ok: false, reason: 'invalid' })
    expect(parseAddress('ftp://files.example.com/data.csv')).toEqual({ ok: false, reason: 'scheme' })
  })

  it('refuses an address that carries a user name or password, instead of storing it', () => {
    expect(parseAddress('https://user:secret@api.example.com/v1/items')).toEqual({
      ok: false,
      reason: 'credentials',
    })
  })
})

describe('the proposed cut', () => {
  it('puts a version segment into the base: open-meteo /v1/ | forecast', () => {
    const { address, url } = parsed(METEO)
    const { base, path } = cutAt(address, proposeCut(address, url, []))

    expect(base).toBe('https://api.open-meteo.com/v1/')
    expect(path).toBe('forecast?latitude=50.93&longitude=11.59&hourly=temperature_2m&timezone=Europe%2FBerlin')
    /* The source reads exactly what was pasted. */
    expect(base + path).toBe(METEO)
  })

  it('cuts after the host where nothing looks like a base: Bright Sky', () => {
    const { address, url } = parsed('https://api.brightsky.dev/weather?lat=50.93&lon=11.59&date=2026-07-01')
    expect(cutAt(address, proposeCut(address, url, [])).base).toBe('https://api.brightsky.dev/')
  })

  it('leaves the source something to read where the address ends in a slash', () => {
    const { address, url } = parsed('https://api.example.com/v1/')
    expect(cutAt(address, proposeCut(address, url, [])).path).toBe('v1/')
  })

  it('reuses a connection whose base is a prefix of the address, the longest one', () => {
    const { address, url } = parsed(METEO)
    const connections = [
      { uid: 'host', type: 'rest', config: { url: 'https://api.open-meteo.com/' } },
      { uid: 'v1', type: 'rest', config: { url: 'https://api.open-meteo.com/v1/' } },
      { uid: 'other', type: 'graphql', config: { url: 'https://api.open-meteo.com/v1/forecast' } },
    ]
    const at = proposeCut(address, url, connections)

    expect(cutAt(address, at).base).toBe('https://api.open-meteo.com/v1/')
    expect(connectionAt(cutAt(address, at).base, connections)?.uid).toBe('v1')
  })

  it('finds a connection stored without its closing slash', () => {
    const { address, url } = parsed(METEO)
    const connections = [{ uid: 'v1', type: 'rest', config: { url: 'https://api.open-meteo.com/v1' } }]
    const { base } = cutAt(address, proposeCut(address, url, connections))

    expect(connectionAt(base, connections)?.uid).toBe('v1')
  })

  it('offers a cut before every path segment', () => {
    const { address, url } = parsed(METEO)
    expect(cutPoints(address, url).map((at) => cutAt(address, at).base)).toEqual([
      'https://api.open-meteo.com/',
      'https://api.open-meteo.com/v1/',
    ])
  })
})

describe('names and kinds', () => {
  it('names a connection after its host', () => {
    expect(connectionName(new URL('https://api.open-meteo.com/v1/'))).toBe('Open-Meteo')
    expect(connectionName(new URL('https://jsonplaceholder.typicode.com/posts'))).toBe('Jsonplaceholder')
    expect(connectionName(new URL('http://localhost:8080/data'))).toBe('localhost')
  })

  it('names a source after the last segment of its path', () => {
    expect(sourceName('forecast?latitude=1')).toBe('forecast')
    expect(sourceName('?a=1')).toBeUndefined()
  })

  it('tells parameters that look like credentials', () => {
    expect(secretParameters(['latitude', 'apikey', 'API_KEY', 'token', 'key'])).toEqual([
      'apikey',
      'API_KEY',
      'token',
      'key',
    ])
  })

  it('finds a connection of a type on an address, a closing slash more or less', () => {
    const known = [
      { uid: 'a', type: 'rest', config: { url: 'https://iot.hamburg.de/' } },
      { uid: 'b', type: 'rss', config: { url: 'https://iot.hamburg.de' } },
    ]
    expect(connectionOn('rest', 'https://iot.hamburg.de', known)?.uid).toBe('a')
    expect(connectionOn('rss', 'https://iot.hamburg.de/', known)?.uid).toBe('b')
    expect(connectionOn('rest', 'https://example.org', known)).toBeUndefined()
  })
})
