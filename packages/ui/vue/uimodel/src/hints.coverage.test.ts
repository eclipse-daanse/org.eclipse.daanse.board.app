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
 * Every hint a shipped settings form shows is in German and English (#1448).
 *
 * A field of a generated form shows the documentation of its feature under
 * it. That sentence is English and written for whoever reads the model; a
 * German label with an English sentence under it is what the tutorials
 * kept running into. The form looks for a translation first -
 * `<ns>:<Section>Help.<field>` beside the label `<ns>:<Section>.<field>`, or
 * `<ns>:Hints.<Class>.<feature>` (see SettingsFieldWidget) - so every field
 * whose feature is documented has to have one of them, in every language.
 *
 * Read from the files: the forms (ui*.xmi), the models they bind and the
 * packs beside them. A new documented field without its texts fails here.
 */
import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const ROOT = resolve(__dirname, '../../../../..')
const PACKAGES = join(ROOT, 'packages')
const LANGUAGES = ['de', 'en']
const SKIP = new Set(['node_modules', 'dist', 'dist-bundle', 'gen'])

function walk(dir: string, wanted: (path: string) => boolean, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) walk(path, wanted, out)
    else if (wanted(path)) out.push(path)
  }
  return out
}

const unescape = (text: string) =>
  text
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')

/**
 * The text with its `<!-- … -->` comments cut out, by position: what is
 * left is only searched, never shown, and an unclosed comment runs to the end.
 */
function withoutComments(text: string): string {
  let out = ''
  let at = 0
  for (;;) {
    const start = text.indexOf('<!--', at)
    if (start < 0) return out + text.slice(at)
    out += text.slice(at, start)
    const end = text.indexOf('-->', start + 4)
    if (end < 0) return out
    at = end + 3
  }
}

/* `<nsURI>#//<Class>/<feature>` -> the feature's documentation. */
function documentedFeatures(): Map<string, string> {
  const docs = new Map<string, string>()
  for (const file of walk(PACKAGES, (path) => path.endsWith('.ecore'))) {
    const model = readFileSync(file, 'utf8')
    const nsURI = /nsURI="([^"]+)"/.exec(model)?.[1]
    if (!nsURI) continue
    for (const [owner, name] of model.matchAll(/<eClassifiers[^>]*name="([^"]+)"[\s\S]*?<\/eClassifiers>/g)) {
      for (const feature of owner.matchAll(
        /<eStructuralFeatures[^>]*name="([^"]+)"[^>]*?(?:\/>|>([\s\S]*?)<\/eStructuralFeatures>)/g,
      )) {
        const doc = feature[2] && /key="documentation" value="([^"]*)"/.exec(feature[2])?.[1]
        if (doc) docs.set(`${nsURI}#//${name}/${feature[1]}`, unescape(doc))
      }
    }
  }
  return docs
}

function flatten(texts: Record<string, unknown>, prefix = '', out = new Map<string, string>()) {
  for (const [key, value] of Object.entries(texts)) {
    const full = prefix ? `${prefix}.${key}` : key
    if (value && typeof value === 'object') flatten(value as Record<string, unknown>, full, out)
    else out.set(full, String(value))
  }
  return out
}

function packOf(packageDir: string, language: string): Map<string, string> {
  const file = join(packageDir, 'src/i18n', `${language}.json`)
  return existsSync(file) ? flatten(JSON.parse(readFileSync(file, 'utf8'))) : new Map()
}

describe('the hints of every shipped settings form', () => {
  const docs = documentedFeatures()
  const forms = walk(join(PACKAGES, 'ui'), (path) => /\/model\/ui[^/]*\.xmi$/.test(path))

  it('finds the forms and the models they bind', () => {
    expect(forms.length).toBeGreaterThan(30)
    expect(docs.size).toBeGreaterThan(300)
  })

  it('has every documented field explained in every language', () => {
    const missing: string[] = []
    for (const form of forms) {
      const packageDir = form.split('/model/')[0]
      const namespace = /NAMESPACE = '([^']+)'/.exec(
        existsSync(join(packageDir, 'src/i18n/index.ts')) ? readFileSync(join(packageDir, 'src/i18n/index.ts'), 'utf8') : '',
      )?.[1]
      const packs = Object.fromEntries(LANGUAGES.map((language) => [language, packOf(packageDir, language)]))
      const xmi = withoutComments(readFileSync(form, 'utf8'))
      for (const [, attributes] of xmi.matchAll(/<fields\b([^>]*)>/g)) {
        const feature = /feature="([^"]+)"/.exec(attributes)?.[1]
        const label = /label="([^"]+)"/.exec(attributes)?.[1]
        if (!feature || !docs.has(feature)) continue
        /* No label at all: an object or a list drawn in its group, with no hint of its own. */
        if (!label) continue
        /* A label written as text instead of a key has no pack to look the hint up in. */
        const keyed = /^([a-z][A-Za-z0-9]*):([^.]+)\.(.+)$/.exec(label)
        if (!keyed) {
          missing.push(`${relative(ROOT, form)}: ${label} is not a key`)
          continue
        }
        /* The hint is looked up in the label's namespace, which has to be this package's pack. */
        if (keyed[1] !== namespace) {
          missing.push(`${relative(ROOT, form)}: ${label} is not in ${namespace}`)
          continue
        }
        const [, owner, name] = /#\/\/([^/]+)\/(.+)$/.exec(feature)!
        const candidates = [`${keyed[2]}Help.${keyed[3]}`, `Hints.${owner}.${name}`]
        for (const language of LANGUAGES) {
          if (!candidates.some((key) => packs[language].get(key))) {
            missing.push(`${relative(ROOT, form)} ${language}: ${label}`)
          }
        }
      }
    }
    expect(missing).toEqual([])
  })
})
