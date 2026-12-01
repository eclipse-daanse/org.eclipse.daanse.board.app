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

/**
 * Whether a server is there, and what it said.
 *
 * The address of a REST connection is a base URL: a prefix for the paths
 * its data sources ask for. Many APIs answer that prefix itself with 404,
 * 401 or 405 - open-meteo answers `/v1/` with 404, Bright Sky answers a
 * HEAD on its root with 405 - and every one of those answers proves the
 * server is there. The check used to call any status outside 2xx
 * "unreachable", so a connection that worked was shown as broken (#1447).
 *
 * So there are two different questions, and they get different answers:
 *
 * - did anything answer? A status of any kind means yes.
 * - could the browser not ask at all? A network error, a name that does
 *   not resolve, a timeout - or a server that answers but does not let
 *   this page read the answer (CORS), which is told apart because the
 *   remedy is a different one.
 */

/*
 * What the connection can fetch from. A `data:` address is one: fetch reads
 * it like any other, and it is how a board carries a small dataset inline.
 * The form and the check agree on this - the check used to run on mount
 * without the form's test, so the same address was called invalid and
 * reachable at once.
 */
const FETCHABLE = new Set(['http:', 'https:', 'data:'])

/** Whether `value` is an address a connection can fetch from. */
export function isFetchable(value: string): boolean {
  try {
    return FETCHABLE.has(new URL(value).protocol)
  } catch {
    return false
  }
}

/** What a check found out. */
export type Reach =
  /** 2xx or 3xx: the address itself answers with something. */
  | { kind: 'ok'; status: number }
  /** Any other status: the server is there, the address itself has nothing. */
  | { kind: 'answers'; status: number }
  /** The server answers, but not to a script on this page. */
  | { kind: 'cors' }
  /** Nothing came back in time. */
  | { kind: 'timeout'; seconds: number }
  /** Nothing came back at all: address, name, network or server. */
  | { kind: 'unreachable' }

/** How long a whole check - every request it makes - waits before it calls the server silent. */
export const CHECK_TIMEOUT_MS = 8000

/** A status the server sent, sorted by what it says about the address. */
export function classifyStatus(status: number): Reach {
  return status >= 200 && status < 400 ? { kind: 'ok', status } : { kind: 'answers', status }
}

/** Whether an error is the one an aborted or timed-out fetch throws. */
function isTimeout(error: unknown): boolean {
  const name = (error as { name?: string } | null)?.name
  return name === 'AbortError' || name === 'TimeoutError'
}

/**
 * Why a request that never produced a response failed.
 *
 * A browser does not say whether a fetch failed on the network or on CORS:
 * both throw the same TypeError, on purpose. What it does allow is asking
 * again in `no-cors` mode - an answer the page may not read, but an answer.
 * If that comes back, the server is there and only the CORS headers are
 * missing; if it fails too, nothing is there to answer.
 *
 * One more request, and only on a path that has already failed.
 */
export async function classifyFailure(
  error: unknown,
  url: string,
  timeoutMs: number = CHECK_TIMEOUT_MS,
  /** The deadline of the check this belongs to; a fresh one where omitted. */
  signal: AbortSignal | undefined = timeoutSignal(timeoutMs),
): Promise<Reach> {
  if (isTimeout(error)) return { kind: 'timeout', seconds: Math.round(timeoutMs / 1000) }
  try {
    await fetch(url, { method: 'HEAD', mode: 'no-cors', signal })
    return { kind: 'cors' }
  } catch (second) {
    if (isTimeout(second)) return { kind: 'timeout', seconds: Math.round(timeoutMs / 1000) }
    return { kind: 'unreachable' }
  }
}

/** An abort signal that fires after `ms`, where the runtime has one. */
function timeoutSignal(ms: number): AbortSignal | undefined {
  return typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
    ? AbortSignal.timeout(ms)
    : undefined
}

/** One signal that fires when either does - the deadline, or the caller giving up. */
function eitherOf(a?: AbortSignal, b?: AbortSignal): AbortSignal | undefined {
  if (!a || !b) return a ?? b
  return 'any' in AbortSignal ? AbortSignal.any([a, b]) : a
}

/*
 * Statuses that refuse the method rather than the address: 405 Method Not
 * Allowed, and 501 Not Implemented from servers that never learned HEAD.
 */
const REFUSES_HEAD = new Set([405, 501])

/**
 * Asks whether anything answers at `url`, as cheaply as that can be asked.
 *
 * HEAD first: it carries no body, so asking costs a round trip and nothing
 * more. A server that refuses HEAD has answered already - it is reachable -
 * but its 405 says nothing about the address, so it is asked once more with
 * GET, whose status is what a data source will meet. That GET is cancelled
 * as soon as its headers are in: only the status is wanted, and a base URL
 * may well answer with megabytes.
 *
 * A HEAD that fails without a status is asked again with GET too, because
 * some servers send their CORS headers on GET only. Only when that fails as
 * well is the failure classified.
 */
export async function checkReachability(
  url: string,
  timeoutMs: number = CHECK_TIMEOUT_MS,
  /** Aborts every request of the check - a form closed while it runs. */
  cancel?: AbortSignal,
): Promise<Reach> {
  /* fetch reads a data: address from the address itself; nothing to reach. */
  if (url.startsWith('data:')) return { kind: 'ok', status: 200 }

  /*
   * One deadline for the whole check, not one per request: HEAD, GET and
   * the probe each waiting their own eight seconds left "checking" on the
   * screen for up to sixteen.
   */
  const signal = eitherOf(timeoutSignal(timeoutMs), cancel)

  try {
    const head = await fetch(url, { method: 'HEAD', signal })
    if (!REFUSES_HEAD.has(head.status)) return classifyStatus(head.status)
  } catch (error) {
    if (isTimeout(error)) return { kind: 'timeout', seconds: Math.round(timeoutMs / 1000) }
  }

  try {
    const get = await fetch(url, { method: 'GET', signal })
    /* The status is in; the body is not wanted. */
    get.body?.cancel().catch(() => undefined)
    return classifyStatus(get.status)
  } catch (error) {
    return classifyFailure(error, url, timeoutMs, signal)
  }
}
