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

// @vitest-environment jsdom

/*
 * Every connection and data source type that ships speaks German and
 * English in the create wizard (#1448).
 *
 * The wizard names a type by `<namespace>:Type.name`, describes it by
 * `Type.summary`, and labels each field the type's model declares by
 * `Fields.<feature>` with `Hints.<feature>` under it - all from the pack of
 * the namespace the type registers with. Whatever a pack leaves out falls
 * back to the id and the model's documentation, which are English and
 * written for developers; that fallback is for types from elsewhere, not
 * for the ones in this repository. Read from the files, so a new type or a
 * new modelled field without its texts fails here.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import {
  describeModel,
  formFields,
  registerModelDocs,
  resetModelDocs,
} from 'org.eclipse.daanse.board.app.ui.vue.composables'

const ROOT = resolve(__dirname, '../../../../../../..')
const PACKAGES = join(ROOT, 'packages')
const KINDS = ['ui/vue/connection', 'ui/vue/datasource', 'ui/vue/composer']
const LANGUAGES = ['de', 'en']

const read = (path: string) => readFileSync(path, 'utf8')

/* Package name -> directory, for the model file a registration imports. */
function packageDirs(): Map<string, string> {
  const found = new Map<string, string>()
  const walk = (dir: string) => {
    for (const name of readdirSync(dir, { withFileTypes: true })) {
      if (!name.isDirectory() || ['node_modules', 'dist', 'dist-bundle', 'src'].includes(name.name)) continue
      const path = join(dir, name.name)
      const manifest = join(path, 'package.json')
      if (existsSync(manifest)) found.set(JSON.parse(read(manifest)).name, path)
      walk(path)
    }
  }
  walk(join(PACKAGES, 'lib'))
  return found
}

function flatten(texts: Record<string, unknown>, prefix = '', out = new Map<string, string>()) {
  for (const [key, value] of Object.entries(texts)) {
    const full = prefix ? `${prefix}.${key}` : key
    if (value && typeof value === 'object') flatten(value as Record<string, unknown>, full, out)
    else out.set(full, String(value))
  }
  return out
}

interface Shipped {
  dir: string
  id: string
  kind: 'connection' | 'datasource'
  namespaced: boolean
  model?: string
  texts: Record<string, Map<string, string>>
}

function shippedTypes(): Shipped[] {
  const libraries = packageDirs()
  const types: Shipped[] = []
  for (const kind of KINDS) {
    for (const name of readdirSync(join(PACKAGES, kind))) {
      const dir = join(PACKAGES, kind, name)
      const index = join(dir, 'src/index.ts')
      if (!existsSync(index)) continue
      const source = read(index)
      const registered = /register(Connection|Datasource)Type\(\s*'([^']+)'\s*,\s*\{([\s\S]*?)\n\s*\}\)/.exec(source)
      if (!registered) continue
      const [, which, id, body] = registered
      const modelImport = /from '([^']+)\/(model\/[^']+\.ecore)\?raw'/.exec(source)
      const model =
        /\bModel:/.test(body) && modelImport
          ? read(join(libraries.get(modelImport[1]) ?? '', modelImport[2]))
          : undefined
      const texts: Record<string, Map<string, string>> = {}
      for (const language of LANGUAGES) {
        const file = join(dir, 'src/i18n', `${language}.json`)
        texts[language] = existsSync(file) ? flatten(JSON.parse(read(file))) : new Map()
      }
      types.push({
        dir: `${kind}/${name}`,
        id,
        kind: which === 'Connection' ? 'connection' : 'datasource',
        namespaced: /\bnamespace:\s*NAMESPACE\b/.test(body),
        model,
        texts,
      })
    }
  }
  return types
}

/* The base models a type's configuration inherits from. */
const BASES = [
  'packages/lib/connection/base/model/model.ecore',
  'packages/lib/datasource/base/model/baseDataSourceModel.ecore',
]

/* The words every type shares - common:Fields.pollingEnabled and the like. */
const common = Object.fromEntries(
  LANGUAGES.map((language) => [
    language,
    flatten(JSON.parse(read(join(PACKAGES, 'ui/vue/composables/src/i18n', `${language}.json`)))),
  ]),
) as Record<string, Map<string, string>>

describe('the texts of every shipped type', () => {
  beforeEach(() => {
    resetModelDocs()
    for (const base of BASES) registerModelDocs(read(join(ROOT, base)))
  })

  const types = shippedTypes()

  it('finds the types', () => {
    /* A parser that found nothing would pass everything below. */
    expect(types.length).toBeGreaterThan(20)
    expect(types.map((each) => each.id)).toContain('rest')
  })

  it('registers each type with its language pack', () => {
    expect(types.filter((each) => !each.namespaced).map((each) => each.dir)).toEqual([])
  })

  it('names and describes each type in every language', () => {
    const missing = types.flatMap((each) =>
      LANGUAGES.flatMap((language) =>
        ['Type.name', 'Type.summary']
          .filter((key) => !each.texts[language].get(key))
          .map((key) => `${each.dir} ${language}: ${key}`),
      ),
    )
    expect(missing).toEqual([])
  })

  it('labels and explains each field the wizard asks for, in every language', () => {
    const missing = types.flatMap((each) => {
      if (!each.model) return []
      /* A data source's connection is asked for by the dialog itself. */
      const doc = describeModel(each.model)
      const fields = formFields(doc, each.kind === 'datasource' ? ['connection'] : [])
      return LANGUAGES.flatMap((language) => {
        /* The same lookup as ModelFields: the type's pack, then the shared one. */
        const has = (...keys: string[]) =>
          keys.some((key) => each.texts[language].get(key) || common[language].get(key))
        return fields.flatMap((field) => [
          ...(has(`Fields.${field.name}`) ? [] : [`${each.dir} ${language}: Fields.${field.name}`]),
          ...(has(`Hints.${field.name}`) || each.texts[language].get(`Hints.${doc?.name}.${field.name}`)
            ? []
            : [`${each.dir} ${language}: Hints.${field.name}`]),
        ])
      })
    })
    expect(missing).toEqual([])
  })
})
