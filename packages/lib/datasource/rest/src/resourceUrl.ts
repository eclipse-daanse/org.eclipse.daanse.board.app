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
 * A path below the connection, and the parameters asked with it - as a
 * person names them, not as a URL spells them.
 *
 * The model keeps one string, `resourceUrl`, and the store hands it to the
 * connection as it is. Asking for that string meant knowing URL syntax:
 * `?` before the first parameter, `&` between them, `%2F` for a slash in a
 * value. A typo there is not an error anywhere, just an answer that is not
 * the one meant (#1456). So the form asks for a path and a list of names
 * and values, and this is what turns one into the other and back. What is
 * stored is the same string as before, so a source written by hand still
 * opens, and one written by the form still reads.
 */

export interface UrlParameter {
  name: string
  value: string
}

export interface ResourceAddress {
  path: string
  parameters: UrlParameter[]
}

/*
 * A variable in the address - `$station` - is replaced when the source
 * reads, after this string is stored. Encoded, it would be `%24station`,
 * which nothing replaces; so a variable is left as it is written.
 */
const VARIABLE = /(\$[A-Za-z_]\w*)/

function encode(text: string): string {
  return text
    .split(VARIABLE)
    .map((part, index) => (index % 2 === 1 ? part : encodeURIComponent(part)))
    .join('')
}

/* A value that is not valid percent-encoding is shown as it was typed. */
function decode(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

/**
 * The address split into its path and its parameters, decoded.
 *
 * Takes what is stored, and also what is pasted: a whole URL copied from a
 * browser starts with the connection's address, which is cut off when it
 * is given here - the connection puts it in front again.
 */
export function splitResourceUrl(text: string, base?: string): ResourceAddress {
  let rest = (text ?? '').trim()
  if (base && rest.startsWith(base)) rest = rest.slice(base.length)

  /* Never sent to a server; a fragment has no part in what is read. */
  const hash = rest.indexOf('#')
  if (hash >= 0) rest = rest.slice(0, hash)

  const question = rest.indexOf('?')
  if (question < 0) return { path: rest, parameters: [] }

  const parameters = rest
    .slice(question + 1)
    .split('&')
    .filter((pair) => pair !== '')
    .map((pair) => {
      const equals = pair.indexOf('=')
      return equals < 0
        ? { name: decode(pair), value: '' }
        : { name: decode(pair.slice(0, equals)), value: decode(pair.slice(equals + 1)) }
    })
  return { path: rest.slice(0, question), parameters }
}

/**
 * The address as the connection is handed it: the path, then each named
 * parameter, encoded. A row without a name is one still being filled in,
 * and is left out rather than sent as `=value`.
 */
export function joinResourceUrl({ path, parameters }: ResourceAddress): string {
  const query = parameters
    .filter((each) => each.name.trim() !== '')
    .map((each) =>
      each.value === '' ? encode(each.name.trim()) : `${encode(each.name.trim())}=${encode(each.value)}`,
    )
    .join('&')
  return query ? `${path}?${query}` : path
}
