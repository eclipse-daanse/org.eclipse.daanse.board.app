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
 * The address a REST source asks, with its variables put in.
 *
 * A `$name` in the address is replaced by that variable's value when the
 * source reads. The value used to go in as it was typed, so a variable
 * holding `Europe/Berlin` or `Jena Nord` asked a different address than
 * the same value written into the parameter by hand - which the settings
 * encode (#1456). Turning a parameter into a variable has to leave the
 * address as it was (#1501), so a variable that stands in a parameter's
 * value is encoded the way that value was.
 *
 * Only there: a variable in the path, or one standing for a whole
 * `name=value` pair, goes in as it is - it may carry slashes or `&` that
 * are meant as such. A value that is already percent-encoded is not
 * encoded twice.
 *
 * The settings form uses the same rule for the address it shows (see
 * ui.vue.datasource.rest), so what it shows is what is asked.
 */

const VARIABLE = /\$([A-Za-z_]\w*)/g

/* A value already encoded is decoded first, so it comes out the same. */
function encodeValue(text: string): string {
  let plain = text
  try {
    plain = decodeURIComponent(text)
  } catch {
    /* Not valid percent-encoding: taken as written, a `%` among it. */
  }
  return encodeURIComponent(plain)
}

/** Whether the token at `offset` stands inside a parameter's value. */
function inParameterValue(template: string, offset: number): boolean {
  const query = template.indexOf('?')
  if (query < 0 || offset < query) return false
  const pairStart = Math.max(template.lastIndexOf('&', offset), query) + 1
  return template.slice(pairStart, offset).includes('=')
}

/**
 * @param valueOf a variable's current value, or undefined where there is no
 *   such variable or it holds nothing yet - its token is then left as it is.
 */
export function resolveResourceUrl(template: string, valueOf: (name: string) => unknown): string {
  return template.replace(VARIABLE, (token: string, name: string, offset: number) => {
    const value = valueOf(name)
    if (value === undefined) return token
    const text = typeof value === 'number' ? value.toString() : `${value}`
    return inParameterValue(template, offset) ? encodeValue(text) : text
  })
}
