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
 * One field, one name: in the create wizard and in the settings (#1449).
 *
 * The wizard draws a type's fields from its model (ModelFields), the editor
 * draws them with the type's own Settings.vue. The tutorials found "Adresse"
 * in one and "URL" in the other, "Resource Url" and "Pfad". Both now read
 * `Fields.<feature>` of the type's pack - or of the common pack for the
 * fields every source has - and this mounts both halves of the REST types
 * in German and compares what they call each field.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import i18next from 'i18next'
import {
  describeModel,
  registerModelDocs,
  resetModelDocs,
} from 'org.eclipse.daanse.board.app.ui.vue.composables'
import ModelFields from '../ModelFields.vue'
import RestConnectionSettings from '../../../../../../ui/vue/connection/rest/src/Settings.vue'
import RestSourceSettings from '../../../../../../ui/vue/datasource/rest/src/Settings.vue'

const ROOT = resolve(__dirname, '../../../../../../..')
const file = (path: string) => readFileSync(resolve(ROOT, path), 'utf8')
const pack = (dir: string) => JSON.parse(file(`packages/${dir}/src/i18n/de.json`))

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

async function german() {
  const i18n = i18next.createInstance()
  await i18n.init({
    lng: 'de',
    fallbackLng: 'de',
    resources: {
      de: {
        shell: pack('app/shell'),
        common: pack('ui/vue/composables'),
        connectionRest: pack('ui/vue/connection/rest'),
        datasourceRest: pack('ui/vue/datasource/rest'),
      },
    },
  })
  return i18n
}

const labelsOf = (view: ReturnType<typeof mount>) =>
  view.findAll('label').map((each) => each.text().replaceAll('*', '').trim()).filter(Boolean)

describe('a field has the same name in the wizard and in the settings', () => {
  beforeEach(() => {
    resetModelDocs()
    registerModelDocs(file('packages/lib/connection/base/model/model.ecore'))
    registerModelDocs(file('packages/lib/datasource/base/model/baseDataSourceModel.ecore'))
    /* Nothing is reachable from a test; the settings ask anyway. */
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404, statusText: '' })))
  })
  afterEach(() => vi.unstubAllGlobals())

  it('for the address of a REST connection', async () => {
    const i18n = await german()
    const wizard = mount(ModelFields, {
      props: {
        doc: describeModel(file('packages/lib/connection/rest/model/model.ecore')),
        config: {},
        namespace: 'connectionRest',
      },
      global: { provide: { i18n } },
    })
    const editor = mount(RestConnectionSettings, { props: { config: {} }, global: { provide: { i18n } } })
    await flushPromises()

    const name = pack('ui/vue/connection/rest').Fields.url
    expect(labelsOf(wizard)).toContain(name)
    expect(labelsOf(editor)).toContain(name)
    expect(labelsOf(editor)).not.toContain('URL')
  })

  it('for every field of a REST data source the settings show', async () => {
    const i18n = await german()
    const wizard = mount(ModelFields, {
      props: {
        doc: describeModel(file('packages/lib/datasource/rest/model/RestDataSourceModel.ecore')),
        config: {},
        omit: ['connection'],
        namespace: 'datasourceRest',
      },
      global: { provide: { i18n } },
    })
    const editor = mount(RestSourceSettings, {
      props: { config: { pollingEnabled: true }, connections: [], dataSources: [] },
      global: { provide: { i18n } },
    })
    await flushPromises()

    const de = pack('ui/vue/datasource/rest')
    const common = pack('ui/vue/composables')
    const asked = [
      de.Fields.resourceUrl,
      de.Fields.selectedJSONValue,
      common.Fields.pollingEnabled,
      common.Fields.pollingInterval,
    ]
    /* The wizard draws the switch's label outside a <label>; its text is enough. */
    for (const name of asked) expect(wizard.text()).toContain(name)
    for (const name of asked) expect(editor.text()).toContain(name)
  })

  /* Every .vue file of a connection or data source package, nested ones too. */
  function settingsSources(): Array<{ dir: string; file: string; text: string }> {
    const found: Array<{ dir: string; file: string; text: string }> = []
    const walk = (dir: string, at: string) => {
      for (const entry of readdirSync(at, { withFileTypes: true })) {
        const path = join(at, entry.name)
        if (entry.isDirectory() && !['__tests__', 'gen', 'i18n'].includes(entry.name)) walk(dir, path)
        else if (entry.name.endsWith('.vue')) found.push({ dir, file: path, text: readFileSync(path, 'utf8') })
      }
    }
    for (const kind of ['connection', 'datasource']) {
      const root = join(ROOT, 'packages/ui/vue', kind)
      for (const name of readdirSync(root)) walk(join(root, name), join(root, name, 'src'))
    }
    return found
  }

  it('in no settings of a connection or data source is a field named in code', () => {
    /* A label written as text cannot match the wizard's, in any language. */
    const literal: string[] = []
    for (const { file, text } of settingsSources()) {
      const template = withoutComments(text)
      for (const [found] of template.matchAll(/\s(?:label|hint)="[^"]+"|:(?:label|hint)="'[^']*'"/g)) {
        literal.push(`${file.slice(ROOT.length)}:${found}`)
      }
    }
    expect(literal).toEqual([])
  })

  it('names in the settings only fields the type models, so the wizard asks for them by the same key', () => {
    const features = (ecore: string) =>
      [...ecore.matchAll(/<eStructuralFeatures[^>]*name="([^"]+)"/g)].map(([, name]) => name)
    const base = [
      ...features(file('packages/lib/connection/base/model/model.ecore')),
      ...features(file('packages/lib/datasource/base/model/baseDataSourceModel.ecore')),
    ]
    const strangers: string[] = []
    for (const { dir, file: source, text } of settingsSources()) {
      const index = readFileSync(join(dir, 'src/index.ts'), 'utf8')
      const model = /from 'org\.eclipse\.daanse\.board\.app\.lib\.([^/']+)\/(model\/[^']+\.ecore)\?raw'/.exec(index)
      if (!model) continue
      const [, library, path] = model
      const libraryDir = join(ROOT, 'packages/lib', ...library.split('.').map((part) => (part === 'websocket' ? 'ws' : part)))
      const own = features(readFileSync(join(libraryDir, path), 'utf8'))
      for (const [, , name] of text.matchAll(/t\('(common:)?Fields\.(\w+)'\)/g)) {
        if (!own.includes(name) && !base.includes(name)) strangers.push(`${source.slice(ROOT.length)}: Fields.${name}`)
      }
    }
    expect(strangers).toEqual([])
  })

  it('names the fields of a WebSocket source as the wizard does, where the old words differed', async () => {
    const i18n = await german()
    i18n.addResourceBundle('de', 'datasourceWs', pack('ui/vue/datasource/ws'))
    const { default: WsSourceSettings } = await import('../../../../../../ui/vue/datasource/ws/src/Settings.vue')
    const wizard = mount(ModelFields, {
      props: {
        doc: describeModel(file('packages/lib/datasource/ws/model/WsDataSourceModel.ecore')),
        config: {},
        omit: ['connection'],
        namespace: 'datasourceWs',
      },
      global: { provide: { i18n } },
    })
    const editor = mount(WsSourceSettings, {
      props: { config: {}, connections: [], dataSources: [] },
      global: { provide: { i18n } },
    })
    await flushPromises()
    const de = pack('ui/vue/datasource/ws')
    for (const name of [de.Fields.topic, de.Fields.accumulate]) {
      expect(wizard.text()).toContain(name)
      expect(editor.text()).toContain(name)
    }
  })
})
