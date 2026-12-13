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

// @vitest-environment node

/*
 * widget-tokens.css against the sources it stands in for: every token the
 * chart and pivot widgets - and the controls and XMLA components they draw
 * with - use without a fallback of their own has a value there, so a page
 * without the board's stylesheet gets no unset colour. And the board's own
 * stylesheet does not load it, or its light values would override the
 * dark theme inside every widget.
 */

import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const vue = join(here, '../../..')
const sources = ['controls/src', 'common/xmla/src', 'widget/chart/src', 'widget/table/pivot/src'].map((dir) => join(vue, dir))
const tokens = readFileSync(join(here, '../widget-tokens.css'), 'utf-8')

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === '__tests__' || name === 'gen' ? [] : filesUnder(path)
    if (name === 'widget-tokens.css') return []
    return /\.(vue|ts|css|scss)$/.test(name) && !/\.(spec|test)\.ts$/.test(name) ? [path] : []
  })
}

const text = sources.flatMap(filesUnder).map((file) => readFileSync(file, 'utf-8')).join('\n')

describe('the widget tokens', () => {
  it('give a value to every token used without a fallback', () => {
    const used = new Set([...text.matchAll(/var\((--[\w-]+)\s*\)/g)].map((match) => match[1]))
    /* Set by the components themselves, e.g. PivotTable's --pt-* from its props. */
    const ownDeclared = new Set([...text.matchAll(/["']?(--[\w-]+)["']?\s*:/g)].map((match) => match[1]))
    const defined = new Set([...tokens.matchAll(/^\s*(--[\w-]+)\s*:/gm)].map((match) => match[1]))

    const missing = [...used].filter((name) => !ownDeclared.has(name) && !defined.has(name)).sort()
    expect(missing).toEqual([])
  })

  it('are only custom properties, only under .daanse-widget, with no weight', () => {
    const rules = tokens.replace(/\/\*[\s\S]*?\*\//g, '').trim()
    expect(rules.startsWith(':where(.daanse-widget) {')).toBe(true)
    expect(rules.match(/\{/g)).toHaveLength(1)
    const body = rules.slice(rules.indexOf('{') + 1, rules.lastIndexOf('}'))
    for (const declaration of body.split(';').map((part) => part.trim()).filter(Boolean)) {
      expect(declaration).toMatch(/^--[\w-]+\s*:/)
    }
  })

  it('are not loaded by the board, whose themes define them on :root', () => {
    const shell = readFileSync(join(vue, '../../app/shell/src/assets/main.css'), 'utf-8')
    expect(shell).not.toContain('widget-tokens')
    expect(text).not.toMatch(/import\s+['"][^'"]*widget-tokens\.css['"]/)
  })
})
