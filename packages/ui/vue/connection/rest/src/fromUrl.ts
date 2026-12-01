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
 * One pasted address, cut into a connection's base and a data source's
 * path (#1502).
 *
 * What people have is a full URL. Where its base ends and its path starts
 * is a decision they should not have to make up front, so this proposes
 * one and lets it be moved. The cut always falls between path segments,
 * and what is stored is the address as it was pasted: the base and the
 * path put together again are that address, character for character, so
 * the source reads exactly what was pasted.
 */

/** An address that can be read - or why it cannot. */
export type Parsed =
  | { ok: true; url: URL; address: string }
  | { ok: false; reason: 'invalid' | 'scheme' | 'credentials' }

/** The address without its fragment, which is never sent to a server. */
function withoutFragment(text: string): string {
  const hash = text.indexOf('#')
  return hash < 0 ? text : text.slice(0, hash)
}

/**
 * Checks a pasted address.
 *
 * A user name or password in the address is refused, not cut out: fetch
 * will not send such an address at all, and quietly dropping them would
 * leave a source that is refused by the server for a reason no one can
 * see. The REST connection has no place for credentials yet.
 */
export function parseAddress(text: string): Parsed {
  const trimmed = (text ?? '').trim()
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return { ok: false, reason: 'invalid' }
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { ok: false, reason: 'scheme' }
  if (url.username || url.password) return { ok: false, reason: 'credentials' }
  /*
   * The address as typed, not as URL normalises it: a host in capitals
   * or an encoding the server cares about stays as it was given. URL
   * adds a slash after a bare host, which is harmless and kept.
   */
  const given = withoutFragment(trimmed)
  const address = given.startsWith(url.origin) ? given : withoutFragment(url.href)
  return { ok: true, url, address }
}

/**
 * The places the address can be cut: after the origin's slash, and after
 * each slash of the path that follows a segment. Offsets into the address.
 */
export function cutPoints(address: string, url: URL): number[] {
  const start = url.origin.length
  const query = address.indexOf('?', start)
  const pathEnd = query < 0 ? address.length : query
  const points: number[] = []
  for (let at = start; at < pathEnd; at++) {
    if (address[at] === '/') points.push(at + 1)
  }
  if (!points.length) points.push(start)
  return points
}

/** The base and the path an address falls into, cut at `at`. */
export function cutAt(address: string, at: number): { base: string; path: string } {
  return { base: address.slice(0, at), path: address.slice(at) }
}

/*
 * Leading segments that usually belong to an API's base rather than to
 * what is read: a version, an `api` prefix. `/v1/forecast` -> `/v1/`.
 */
const BASE_SEGMENT = /^(v\d+(\.\d+)*|api|rest|services?)$/i

/** A connection already in the workspace, as far as this needs it. */
export interface KnownConnection {
  uid: string
  name?: string
  type?: string
  config?: { url?: unknown }
}

/**
 * The connection an address can be read through, if one is there: a REST
 * connection whose base is a prefix of the address. The longest wins - it
 * says the most about where the address belongs.
 */
export function connectionFor(
  address: string,
  connections: readonly KnownConnection[],
): KnownConnection | undefined {
  let found: KnownConnection | undefined
  for (const each of connections) {
    if (each.type !== 'rest') continue
    const url = each.config?.url
    if (typeof url !== 'string' || !url || !address.startsWith(url)) continue
    if (!found || url.length > String(found.config!.url).length) found = each
  }
  return found
}

/**
 * Where to cut, proposed.
 *
 * Where a connection's base is a prefix ending at one of the cut points,
 * there - so the connection is reused. Otherwise after the leading
 * segments that look like a base (`v1`, `api`), and after the origin where
 * there are none: `https://api.brightsky.dev/weather` reads `weather`
 * through `https://api.brightsky.dev/`.
 */
export function proposeCut(address: string, url: URL, connections: readonly KnownConnection[]): number {
  const points = cutPoints(address, url)
  const reused = connectionFor(address, connections)
  if (reused) {
    const length = String(reused.config!.url).length
    if (points.includes(length)) return length
    /* A base stored without its closing slash still ends at that slash. */
    if (points.includes(length + 1)) return length + 1
  }

  let chosen = points[0]
  for (const point of points.slice(1)) {
    const segment = address.slice(chosen, point - 1)
    if (!BASE_SEGMENT.test(decodeSafe(segment))) break
    chosen = point
  }
  /* A source needs something to read below its base. */
  const last = points[points.length - 1]
  const query = address.indexOf('?', url.origin.length)
  const pathEnd = query < 0 ? address.length : query
  if (chosen === last && chosen === pathEnd && points.length > 1) chosen = points[points.length - 2]
  return chosen
}

function decodeSafe(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

/**
 * The connection whose base is `base`, if there is one - also where it was
 * stored without the closing slash. The source's path is then cut after
 * that connection's own base, so the two still make the pasted address.
 */
export function connectionAt(base: string, connections: readonly KnownConnection[]): KnownConnection | undefined {
  return (
    connections.find((each) => each.type === 'rest' && each.config?.url === base) ??
    connections.find((each) => each.type === 'rest' && `${each.config?.url}/` === base)
  )
}

/**
 * What a new connection is called: the host, without the `api.`, `www.`,
 * `iot.` or `data.` in front and without its top-level domain, as a name.
 * `api.open-meteo.com` -> `Open-Meteo`. A host that is an address or a
 * single label is kept as it is.
 */
export function connectionName(url: URL): string {
  const host = url.hostname
  if (/^[\d.]+$/.test(host) || host.includes(':') || !host.includes('.')) return host
  const labels = host.replace(/^(api|www|iot|data)\./i, '').split('.')
  const name = labels.length > 1 ? labels[0] : host
  return name
    .split('-')
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : part))
    .join('-')
}

/** What a new source is called: the last segment of its path, or nothing. */
export function sourceName(path: string): string | undefined {
  const segments = path.split(/[?#]/)[0].split('/').filter(Boolean)
  if (!segments.length) return undefined
  return decodeSafe(segments[segments.length - 1])
}

/*
 * Parameter names that carry credentials. Stored as a source's parameter,
 * such a value sits in the board as plain text and travels with it.
 */
const SECRET = /^(api[-_]?key|key|token|access[-_]?token|auth|authorization|password|passwd|pwd|secret|client[-_]?secret|signature|sig)$/i

/** The parameter names in a query that look like credentials. */
export function secretParameters(names: readonly string[]): string[] {
  return names.filter((name) => SECRET.test(name.trim()))
}

/**
 * A connection of `type` on `url`, if the workspace has one - for a
 * recognised service, whose base is fixed (#1512). A closing slash more or
 * less is the same address.
 */
export function connectionOn(
  type: string,
  url: string,
  connections: readonly KnownConnection[],
): KnownConnection | undefined {
  const bare = (text: unknown) => String(text ?? '').replace(/\/+$/, '')
  return connections.find((each) => each.type === type && bare(each.config?.url) === bare(url))
}
