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
import { entryNameOf, entryPathOf, shownEntryName } from './index'

/* An entry's name survives the trip into a uri and back (#1450). */
describe('the name of an entry', () => {
  const uriOf = (name: string) => {
    const uri = new URL('file://localhost')
    uri.pathname = entryPathOf(name)
    return uri
  }

  it.each(['Wetter Jena', 'Bodenfeuchte Süd', 'dash/Wetter Jena', '100% Regen', 'a?b#c'])(
    '%s comes back as it was typed',
    (name) => {
      expect(entryNameOf(uriOf(name))).toBe(name)
    },
  )

  it('is encoded in the path, and a slash stays a folder', () => {
    expect(entryPathOf('dash/Wetter Jena')).toBe('/dash/Wetter%20Jena.json')
  })

  it('stored encoded before #1450 is shown decoded, and kept as it is', () => {
    expect(shownEntryName('Wetter%20Jena')).toBe('Wetter Jena')
    expect(shownEntryName('Bodenfeuchte%20S%C3%BCd')).toBe('Bodenfeuchte Süd')
    /* Its key round-trips exactly, so it is still found under it. */
    expect(entryNameOf(uriOf('Wetter%20Jena'))).toBe('Wetter%20Jena')
  })

  it('typed with a literal escape is shown decoded - it cannot be told from an old encoded one', () => {
    expect(shownEntryName('Q3%20Plan')).toBe('Q3 Plan')
    /* Kept and found under what was typed all the same. */
    const uri = new URL('file://localhost')
    uri.pathname = entryPathOf('Q3%20Plan')
    expect(entryNameOf(uri)).toBe('Q3%20Plan')
  })

  it('that does not decode is shown as it stands', () => {
    expect(shownEntryName('100%')).toBe('100%')
    expect(shownEntryName('Wetter Jena')).toBe('Wetter Jena')
  })
})
