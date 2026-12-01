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

import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkReachability, classifyStatus, isFetchable } from '../reachability'

/*
 * What a browser hands a script: a status where the server answered, a
 * TypeError where it did not - for a network error and for a CORS refusal
 * alike, which is why the check asks again in no-cors mode.
 */
const answer = (status: number) => ({ ok: status >= 200 && status < 300, status, body: null })
const failed = () => Promise.reject(new TypeError('Failed to fetch'))

function stub(handler: (url: string, init: RequestInit) => Promise<unknown>) {
  const fetch = vi.fn(handler)
  vi.stubGlobal('fetch', fetch)
  return fetch
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('classifyStatus', () => {
  it('calls 2xx and 3xx reachable', () => {
    expect(classifyStatus(200)).toEqual({ kind: 'ok', status: 200 })
    expect(classifyStatus(301)).toEqual({ kind: 'ok', status: 301 })
  })

  it('calls every other status an answer, not a failure (#1447)', () => {
    for (const status of [401, 404, 405, 500]) {
      expect(classifyStatus(status)).toEqual({ kind: 'answers', status })
    }
  })
})

describe('checkReachability', () => {
  it('asks with HEAD and is content with a 200', async () => {
    const fetch = stub(async () => answer(200))
    expect(await checkReachability('https://api.example.com/')).toEqual({ kind: 'ok', status: 200 })
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch.mock.calls[0][1]).toMatchObject({ method: 'HEAD' })
  })

  it('calls a base URL that answers 404 a server that answers - open-meteo /v1/', async () => {
    const fetch = stub(async () => answer(404))
    expect(await checkReachability('https://api.open-meteo.com/v1/')).toEqual({
      kind: 'answers',
      status: 404,
    })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('asks once more with GET where HEAD is refused with 405 - Bright Sky', async () => {
    const cancel = vi.fn().mockResolvedValue(undefined)
    const fetch = stub(async (_url, init) =>
      init.method === 'HEAD' ? answer(405) : { ...answer(404), body: { cancel } },
    )
    expect(await checkReachability('https://api.brightsky.dev/')).toEqual({
      kind: 'answers',
      status: 404,
    })
    expect(fetch.mock.calls.map(([, init]) => init.method)).toEqual(['HEAD', 'GET'])
    /* Only the status was wanted. */
    expect(cancel).toHaveBeenCalled()
  })

  it('still calls the server there where GET is refused too', async () => {
    stub(async () => answer(405))
    expect(await checkReachability('https://api.example.com/')).toEqual({
      kind: 'answers',
      status: 405,
    })
  })

  it('calls a host that nothing answers for unreachable', async () => {
    const fetch = stub(failed)
    expect(await checkReachability('https://nowhere.invalid/')).toEqual({ kind: 'unreachable' })
    /* HEAD, GET, and the no-cors probe that tells network from CORS. */
    expect(fetch.mock.calls.map(([, init]) => init.mode ?? 'cors')).toEqual(['cors', 'cors', 'no-cors'])
  })

  it('tells a CORS refusal apart: the no-cors probe comes back', async () => {
    stub(async (_url, init) => (init.mode === 'no-cors' ? { ok: false, status: 0, type: 'opaque' } : failed()))
    expect(await checkReachability('https://no-cors-headers.example.com/')).toEqual({ kind: 'cors' })
  })

  it('lets the no-cors probe decide where HEAD is refused and GET fails without a status', async () => {
    const fetch = stub(async (_url, init) => {
      if (init.mode === 'no-cors') return { ok: false, status: 0, type: 'opaque' }
      return init.method === 'HEAD' ? answer(405) : failed()
    })
    expect(await checkReachability('https://head-refused.example.com/')).toEqual({ kind: 'cors' })
    expect(fetch.mock.calls.map(([, init]) => `${init.method}/${init.mode ?? 'cors'}`)).toEqual([
      'HEAD/cors',
      'GET/cors',
      'HEAD/no-cors',
    ])
  })

  it('gives the whole check one deadline, not one per request', async () => {
    const fetch = stub(failed)
    await checkReachability('https://nowhere.invalid/')
    const signals = fetch.mock.calls.map(([, init]) => init.signal)
    expect(signals).toHaveLength(3)
    expect(new Set(signals).size).toBe(1)
  })

  it('withdraws its requests when the caller gives up', async () => {
    const fetch = stub(failed)
    const cancel = new AbortController()
    cancel.abort()
    await checkReachability('https://nowhere.invalid/', 8000, cancel.signal)
    expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true)
  })

  it('calls a server silent that does not answer in time', async () => {
    stub(() => Promise.reject(Object.assign(new Error('timed out'), { name: 'TimeoutError' })))
    expect(await checkReachability('https://slow.example.com/', 5000)).toEqual({
      kind: 'timeout',
      seconds: 5,
    })
  })

  it('does not ask for a data: address, which fetch reads from itself', async () => {
    const fetch = stub(async () => answer(200))
    expect(await checkReachability('data:text/csv,a;b')).toEqual({ kind: 'ok', status: 200 })
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('isFetchable', () => {
  it('takes http, https and data, and nothing else', () => {
    expect(isFetchable('https://a.example')).toBe(true)
    expect(isFetchable('http://a.example')).toBe(true)
    expect(isFetchable('data:text/plain,x')).toBe(true)
    expect(isFetchable('ftp://a.example')).toBe(false)
    expect(isFetchable('not a url')).toBe(false)
  })
})
