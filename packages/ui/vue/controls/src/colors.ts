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

/*
 * Colours to pick from rather than type: a few ready palettes, and the
 * person's own colours - a brand's, a department's - which every colour
 * field offers once they are saved.
 *
 * The own colours are one list for the whole app, kept in this browser.
 * They are held at module level, so every field shows the same list and a
 * colour saved in one form is there in the next; the controls bundle is
 * loaded once, which is what makes that one list.
 */

import { readonly, ref } from 'vue'

export interface Palette {
  /** Also the key of its name under controls:Palette.* */
  id: string
  /** The English name, shown until a language pack has one. */
  name: string
  colors: readonly string[]
}

export const PALETTES: readonly Palette[] = [
  {
    id: 'tableau10',
    name: 'Tableau 10',
    colors: ['#4e79a7', '#f28e2b', '#e15759', '#76b7b2', '#59a14f', '#edc948', '#b07aa1', '#ff9da7', '#9c755f', '#bab0ac'],
  },
  {
    // Okabe & Ito: told apart with every common colour-vision deficiency.
    id: 'okabeIto',
    name: 'Colour-blind safe',
    colors: ['#0072b2', '#e69f00', '#009e73', '#cc79a7', '#56b4e9', '#d55e00', '#f0e442', '#000000'],
  },
  {
    id: 'pastel',
    name: 'Pastel',
    colors: ['#a1c9f4', '#ffb482', '#8de5a1', '#ff9f9b', '#d0bbff', '#debb9b', '#fab0e4', '#cfcfcf'],
  },
  {
    id: 'blues',
    name: 'Blues',
    colors: ['#08306b', '#08519c', '#2171b5', '#4292c6', '#6baed6', '#9ecae1', '#c6dbef'],
  },
  {
    id: 'greys',
    name: 'Greys',
    colors: ['#252525', '#525252', '#737373', '#969696', '#bdbdbd', '#d9d9d9'],
  },
]

/**
 * The colours in a palette text: separated by commas, semicolons or
 * white space, except inside parentheses - `rgba(0, 0, 0, 0.5)` is one.
 */
export function parsePalette(text: unknown): string[] {
  if (typeof text !== 'string') return []
  const colors: string[] = []
  let depth = 0
  let current = ''
  for (const char of text) {
    if (char === '(') depth += 1
    if (char === ')') depth = Math.max(0, depth - 1)
    if (depth === 0 && /[\s,;]/.test(char)) {
      if (current) colors.push(current)
      current = ''
      continue
    }
    current += char
  }
  if (current) colors.push(current)
  return colors
}

export function formatPalette(colors: readonly string[]): string {
  return colors.join(', ')
}

/* ---- the person's own colours ------------------------------------- */

const KEY = 'daanse.colors.own'

function load(): string[] {
  try {
    const raw = localStorage.getItem(KEY)
    const stored = raw === null ? null : JSON.parse(raw)
    return Array.isArray(stored) ? stored.filter((c): c is string => typeof c === 'string' && c.trim() !== '') : []
  } catch {
    return []
  }
}

const own = ref<string[]>(load())

function store() {
  try {
    localStorage.setItem(KEY, JSON.stringify(own.value))
  } catch {
    // A private window or a full quota: the colours last as long as the page.
  }
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export function useOwnColors() {
  return {
    colors: readonly(own),
    has: (color: string) => own.value.some(c => same(c, color)),
    add(color: string) {
      const value = color.trim()
      if (!value || own.value.some(c => same(c, value))) return
      own.value = [...own.value, value]
      store()
    },
    remove(color: string) {
      own.value = own.value.filter(c => !same(c, color))
      store()
    },
    /** Replaces the list, for an import or a reset. */
    set(colors: readonly string[]) {
      own.value = colors.map(c => c.trim()).filter(Boolean)
      store()
    },
  }
}

/** Reads the stored list again - for tests, and a change made in another tab. */
export function reloadOwnColors(): void {
  own.value = load()
}
