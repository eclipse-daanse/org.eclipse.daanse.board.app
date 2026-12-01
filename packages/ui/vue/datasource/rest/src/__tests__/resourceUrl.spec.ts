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
import { joinResourceUrl, splitResourceUrl } from '../resourceUrl'

/*
 * A path and parameters as names and values, and the one string the model
 * keeps (#1456). The string a person had to write by hand is the one these
 * have to read and write.
 */
const OPEN_METEO =
  'v1/forecast?latitude=50.93&longitude=11.59&hourly=temperature_2m&forecast_days=2&timezone=Europe%2FBerlin'

describe('splitResourceUrl', () => {
  it('takes a stored address apart, decoded', () => {
    expect(splitResourceUrl(OPEN_METEO)).toEqual({
      path: 'v1/forecast',
      parameters: [
        { name: 'latitude', value: '50.93' },
        { name: 'longitude', value: '11.59' },
        { name: 'hourly', value: 'temperature_2m' },
        { name: 'forecast_days', value: '2' },
        { name: 'timezone', value: 'Europe/Berlin' },
      ],
    })
  })

  it('cuts the connection off a whole address pasted from a browser', () => {
    const pasted = `https://api.open-meteo.com/${OPEN_METEO}#top`
    expect(splitResourceUrl(pasted, 'https://api.open-meteo.com/').path).toBe('v1/forecast')
    expect(splitResourceUrl(pasted, 'https://api.open-meteo.com/').parameters).toHaveLength(5)
  })

  it('keeps a path without parameters as it is', () => {
    expect(splitResourceUrl('posts/1')).toEqual({ path: 'posts/1', parameters: [] })
    expect(splitResourceUrl('')).toEqual({ path: '', parameters: [] })
  })

  it('reads a parameter without a value, and a value that is not valid encoding', () => {
    expect(splitResourceUrl('a?flag&broken=100%').parameters).toEqual([
      { name: 'flag', value: '' },
      { name: 'broken', value: '100%' },
    ])
  })
})

describe('joinResourceUrl', () => {
  it('writes the address a person had to type by hand', () => {
    expect(joinResourceUrl(splitResourceUrl(OPEN_METEO))).toBe(OPEN_METEO)
  })

  it('encodes what URL syntax would misread', () => {
    expect(
      joinResourceUrl({
        path: 'search',
        parameters: [
          { name: 'q', value: 'a&b = c/d' },
          { name: 'timezone', value: 'Europe/Berlin' },
        ],
      }),
    ).toBe('search?q=a%26b%20%3D%20c%2Fd&timezone=Europe%2FBerlin')
  })

  it('leaves a variable as it is written, for the source to replace', () => {
    expect(
      joinResourceUrl({ path: 'stations/$station', parameters: [{ name: 'from', value: '$start day' }] }),
    ).toBe('stations/$station?from=$start%20day')
  })

  it('leaves out a row without a name, and the ? where nothing is left', () => {
    expect(joinResourceUrl({ path: 'posts', parameters: [{ name: ' ', value: 'x' }] })).toBe('posts')
    expect(joinResourceUrl({ path: 'posts', parameters: [{ name: 'flag', value: '' }] })).toBe('posts?flag')
  })
})
