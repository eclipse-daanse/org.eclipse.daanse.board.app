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
 * The uid of a connection or a data source is out of the way (#1457).
 *
 * It was the first field of both editors, as heavy as the name. Widgets and
 * boards find a source by it, so it is nothing a person changes - only
 * something they sometimes need to copy. It now sits last, in a folded
 * "Technisch" section, read-only, beside a copy button.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import i18next from 'i18next'
import { identifier as CONNECTIONS } from 'org.eclipse.daanse.board.app.lib.api.connection'
import { identifier as DATASOURCES } from 'org.eclipse.daanse.board.app.lib.api.datasource'
import { identifier as WORKSPACE } from 'org.eclipse.daanse.board.app.lib.model.workspace'
import ConnectionEditor from '../../connections/ConnectionEditor.vue'
import DatasourceEditor from '../DatasourceEditor.vue'

const ROOT = resolve(__dirname, '../../../../../../..')
const shell = JSON.parse(readFileSync(resolve(ROOT, 'packages/app/shell/src/i18n/de.json'), 'utf8'))

async function german() {
  const i18n = i18next.createInstance()
  await i18n.init({ lng: 'de', fallbackLng: 'de', resources: { de: { shell } } })
  return i18n
}

const UID = '636ae4b1-8a36-4408-ae2a-9bdbae81c584'
/* What a type's own settings stand for here: one recognisable element. */
const TypeSettings = defineComponent({ setup: () => () => h('div', { class: 'type-settings' }, 'address') })
const registered = { Settings: Symbol('settings'), Preview: Symbol('preview') }

const list = <T>(items: T[] = []) => ({ toArray: () => items })
const tags = () => Object.assign([] as string[], { clear() {}, add() {} })

async function editors() {
  const i18n = await german()
  const source = { uid: UID, name: 'Wetter', type: 'rest', tags: tags(), config: {} }
  const connection = { uid: UID, name: 'Open-Meteo', type: 'rest', tags: tags(), config: {} }
  const datasourceEditor = mount(DatasourceEditor, {
    props: { itemId: UID },
    attachTo: document.body,
    global: {
      provide: {
        i18n,
        [DATASOURCES]: {
          registeredDatasources: ['rest'],
          getDatasourceModel: () => source,
          getDatasourceIdentifiers: () => registered,
          resolveIdentifier: () => TypeSettings,
          saveDatasource: vi.fn(),
        },
        [WORKSPACE]: { connections: list(), datasources: list() },
      },
    },
  })
  const connectionEditor = mount(ConnectionEditor, {
    props: { itemId: UID },
    attachTo: document.body,
    global: {
      provide: {
        i18n,
        [CONNECTIONS]: {
          registeredConnections: ['rest'],
          getConnectionModel: () => connection,
          getConnections: () => [connection],
          getConnectionIdentifiers: () => registered,
          resolveIdentifier: () => TypeSettings,
          saveConnection: vi.fn(),
        },
      },
    },
  })
  await flushPromises()
  return [datasourceEditor, connectionEditor]
}

describe('the technical id in the editors', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('comes last, folded away, and cannot be typed into', async () => {
    for (const [view, name] of (await editors()).map((each, at) => [each, ['Wetter', 'Open-Meteo'][at]] as const)) {
      const inputs = view.findAll('input')
      /* The name is what the settings start with. */
      expect((inputs[0].element as HTMLInputElement).value).toBe(name)

      /* Then the type, and right after it what the type itself asks for. */
      const fields = [...view.find('.editor__fields').element.children]
      const settingsAt = fields.findIndex((each) => each.classList.contains('type-settings'))
      expect(settingsAt).toBeGreaterThan(0)
      expect(fields[settingsAt - 1].querySelector('select')).not.toBeNull()

      const section = view.find('details.technical')
      expect(section.exists()).toBe(true)
      expect((section.element as HTMLDetailsElement).open).toBe(false)
      expect(section.find('summary').text()).toBe(shell.Editor.technical)

      const held = section.find('input').element as HTMLInputElement
      expect(held.value).toBe(UID)
      expect(held.readOnly).toBe(true)
      /* Nothing after it: it is the last thing in the fields. */
      expect(view.find('.editor__fields').element.lastElementChild).toBe(section.element)
      view.unmount()
    }
  })

  it('is copied by its button', async () => {
    const writeText = vi.fn(async () => {})
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const [view, other] = await editors()
    other.unmount()
    const button = view.find('details.technical button')
    await button.trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith(UID)
    expect(button.text()).toContain(shell.Editor.copied)
    view.unmount()
  })
})
