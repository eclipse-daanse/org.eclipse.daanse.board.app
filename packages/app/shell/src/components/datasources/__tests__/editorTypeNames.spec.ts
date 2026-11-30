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
 * The editors offer a type by its name and still store its id (#1448).
 *
 * The select used to list `rest`, `chart`, `KpiComposer`. It now shows what
 * the type's pack calls it - but a board stores the id, and a select that
 * stored the label instead would break every source saved through it
 * without anything saying so.
 */
import { describe, expect, it, vi } from 'vitest'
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
const pack = (dir: string) => JSON.parse(readFileSync(resolve(ROOT, `packages/${dir}/src/i18n/de.json`), 'utf8'))

async function german() {
  const i18n = i18next.createInstance()
  await i18n.init({
    lng: 'de',
    fallbackLng: 'de',
    resources: {
      de: {
        shell: pack('app/shell'),
        common: pack('ui/vue/composables'),
        composerChart: pack('ui/vue/composer/chart'),
        datasourceRest: pack('ui/vue/datasource/rest'),
        connectionRest: pack('ui/vue/connection/rest'),
        connectionWs: pack('ui/vue/connection/ws'),
      },
    },
  })
  return i18n
}

const list = <T>(items: T[] = []) => ({ toArray: () => items })
const tags = () => Object.assign([] as string[], { clear() {}, add() {} })

/* The select labelled with the shell's word for "type". */
function typeSelect(view: ReturnType<typeof mount>) {
  const label = view.findAll('label').find((each) => each.text().includes(pack('app/shell').Editor.type))!
  return view.find(`#${label.attributes('for')}`).element as HTMLSelectElement
}

async function choose(select: HTMLSelectElement, text: string) {
  const option = Array.from(select.options).find((each) => each.text.trim() === text)!
  select.value = option.value
  select.dispatchEvent(new Event('change'))
  await flushPromises()
}

describe('the type select of the editors', () => {
  it('lists data source types by name and stores the id of the one picked', async () => {
    const model = { uid: 's1', name: 'Werte', type: 'chart', tags: tags(), config: {} } as any
    const namespaces: Record<string, string> = { chart: 'composerChart', rest: 'datasourceRest' }
    const repository = {
      registeredDatasources: ['chart', 'rest'],
      getDatasourceModel: () => model,
      getDatasourceIdentifiers: (type: string) => (namespaces[type] ? { namespace: namespaces[type] } : undefined),
      resolveIdentifier: () => null,
      saveDatasource: vi.fn(),
    }
    const view = mount(DatasourceEditor, {
      props: { itemId: 's1' },
      global: {
        provide: {
          i18n: await german(),
          [DATASOURCES]: repository,
          [WORKSPACE]: { connections: list(), datasources: list() },
        },
      },
    })
    await flushPromises()

    const select = typeSelect(view)
    const shown = Array.from(select.options).map((each) => each.text.trim())
    const rest = pack('ui/vue/datasource/rest').Type.name
    expect(shown).toEqual(expect.arrayContaining([pack('ui/vue/composer/chart').Type.name, rest]))
    expect(shown).not.toContain('chart')

    await choose(select, rest)
    await view.findAll('.editor__actions button').at(-1)!.trigger('click')
    expect(model.type).toBe('rest')
    view.unmount()
  })

  it('lists connection types by name and stores the id of the one picked', async () => {
    const model = { uid: 'c1', name: 'Dienst', type: 'rest', tags: tags(), config: {} } as any
    const namespaces: Record<string, string> = { rest: 'connectionRest', ws: 'connectionWs' }
    const repository = {
      registeredConnections: ['rest', 'ws'],
      getConnectionModel: () => model,
      getConnections: () => [model],
      getConnectionIdentifiers: (type: string) => (namespaces[type] ? { namespace: namespaces[type] } : undefined),
      resolveIdentifier: () => null,
      saveConnection: vi.fn(),
    }
    const view = mount(ConnectionEditor, {
      props: { itemId: 'c1' },
      global: { provide: { i18n: await german(), [CONNECTIONS]: repository } },
    })
    await flushPromises()

    const select = typeSelect(view)
    const ws = pack('ui/vue/connection/ws').Type.name
    expect(Array.from(select.options).map((each) => each.text.trim())).toEqual(
      expect.arrayContaining([pack('ui/vue/connection/rest').Type.name, ws]),
    )

    await choose(select, ws)
    await view.findAll('.editor__actions button').at(-1)!.trigger('click')
    expect(model.type).toBe('ws')
    view.unmount()
  })
})
