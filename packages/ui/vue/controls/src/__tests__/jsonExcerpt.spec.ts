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
import { excerptOf } from '../jsonExcerpt'

const more = (count: number) => `+${count}`

describe('the excerpt of an answer', () => {
  it('keeps the first entries of a list in their places and marks the rest', () => {
    const { data, cut, markers } = excerptOf({ value: Array.from({ length: 3714 }, (_, i) => ({ id: i })) }, more)

    expect((data as any).value.slice(0, 2)).toEqual([{ id: 0 }, { id: 1 }])
    expect((data as any).value[10]).toBe('+3704')
    expect(cut).toBe(true)
    expect([...markers]).toEqual(['root.value[10]'])
  })

  it('marks the keys of an object beyond the limit, and the levels below the depth', () => {
    const wide = Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`k${i}`, i]))
    const deep = { a: { b: { c: { d: 1 } } } }
    const { data, markers } = excerptOf({ wide, 'a key': deep }, more, { items: 10, keys: 3, depth: 3 })

    expect(Object.keys((data as any).wide)).toEqual(['k0', 'k1', 'k2', '…'])
    expect((data as any).wide['…']).toBe('+2')
    /* Levels 0 to 3 are shown: the top, 'a key', a and b; c is not. */
    expect((data as any)['a key']).toEqual({ a: { b: { c: '+1' } } })
    expect(markers).toEqual(new Set(['root.wide["…"]', 'root["a key"].a.b.c']))
  })

  it('names its marker key so it does not take the place of a key the object has', () => {
    const wide = { a: 1, b: 2, '…': 3 }
    const { data } = excerptOf(wide, more, { items: 10, keys: 2, depth: 5 })

    expect(Object.keys(data as object)).toEqual(['a', 'b', '……'])
  })

  it('leaves a small answer as it is', () => {
    const answer = { latitude: 50.9, hourly: { time: ['a', 'b'] } }
    const { data, cut } = excerptOf(answer, more)

    expect(data).toEqual(answer)
    expect(cut).toBe(false)
  })
})
