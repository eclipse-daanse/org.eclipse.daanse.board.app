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
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { TinyEmitter } from 'tiny-emitter'
import { identifier as VARIABLE_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.variable'
import { CONSTANT_VARIABLE, ConstantVariable, ConstantVariableSymbol } from 'org.eclipse.daanse.board.app.lib.variables'
import { identifier as WORKSPACE_KEY, WORKSPACE, WorkspaceImpl } from 'org.eclipse.daanse.board.app.lib.model.workspace'
import { VariableRepository } from 'org.eclipse.daanse.board.app.lib.repository.variable'
import Settings from '../Settings.vue'

vi.stubGlobal('fetch', vi.fn())

/*
 * A parameter made into a board variable with one click (#1501), against
 * the real variable repository and workspace: what is checked is that a
 * model object exists in the workspace afterwards, not that a mock was
 * called.
 */
function board(existing: Record<string, string> = {}) {
  const bus = new TinyEmitter()
  const workspace = new WorkspaceImpl()
  const services = new Map<string, unknown>([
    ['TINY_EMITTER', bus],
    [WORKSPACE, workspace],
    [
      CONSTANT_VARIABLE,
      (name: string, config: any) => {
        const variable = new ConstantVariable()
        variable.eventBus = bus
        variable.init(name, config)
        return variable
      },
    ],
  ])
  const variables = new VariableRepository({
    getRequired<T>(id: string): T {
      if (!services.has(id)) throw new Error(`no ${id}`)
      return services.get(id) as T
    },
  } as any)
  variables.registerVariableType(CONSTANT_VARIABLE, { Variable: ConstantVariableSymbol, Settings: undefined })
  for (const [name, value] of Object.entries(existing)) {
    variables.registerVariable(name, CONSTANT_VARIABLE, { value, scope: 'global' })
  }
  return { bus, workspace, variables }
}

const OPEN_METEO = 'v1/forecast?latitude=50.93&longitude=11.59&timezone=Europe%2FBerlin'
const connections = [{ name: 'Meteo', uid: 'meteo', type: 'rest', config: { url: 'https://api.open-meteo.com/' } }]
/* The settings write the address after a 700 ms pause in typing. */
beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }))
afterEach(() => vi.useRealTimers())
const settle = async () => {
  await flushPromises()
  vi.advanceTimersByTime(800)
  await flushPromises()
}

function settingsOn(wired: ReturnType<typeof board>, resourceUrl = OPEN_METEO) {
  const config = { connection: 'meteo', resourceUrl, selectedJSONValue: 'root.hourly', pollingEnabled: false }
  const wrapper = mount(Settings, {
    props: { config, connections, dataSources: [] },
    global: {
      provide: {
        [VARIABLE_REPOSITORY as symbol]: wired.variables,
        [WORKSPACE_KEY as symbol]: wired.workspace,
        [Symbol.for('TINY_EMITTER') as symbol]: wired.bus,
      },
      components: {
        RouterLink: {
          props: ['to'],
          template: '<a class="router-link" :data-to="JSON.stringify(to)"><slot /></a>',
        },
      },
    },
  })
  return { config, wrapper }
}

const requested = (wrapper: ReturnType<typeof mount>) => wrapper.find('.settings__url').text()
const values = (wrapper: ReturnType<typeof mount>) =>
  wrapper.findAll('.parameters__value').map((each) => (each.element as HTMLInputElement).value)
const modelled = (wired: ReturnType<typeof board>) =>
  wired.workspace.variables.toArray().map((each: any) => [each.name, each.definition?.value])

describe('a parameter made into a board variable', () => {
  it('creates the variable with the row’s value and puts its name in the row', async () => {
    const wired = board()
    const { config, wrapper } = settingsOn(wired)
    const before = requested(wrapper)

    await wrapper.findAll('.parameters__make')[0].trigger('click')
    await settle()

    expect(modelled(wired)).toEqual([['latitude', '50.93']])
    expect(wired.variables.getVariable('latitude').value).toBe('50.93')
    expect(values(wrapper)).toEqual(['$latitude', '11.59', 'Europe/Berlin'])
    expect(config.resourceUrl).toBe('v1/forecast?latitude=$latitude&longitude=11.59&timezone=Europe%2FBerlin')

    /* The same address is asked, so the part chosen from its answer stands. */
    expect(requested(wrapper)).toBe(before)
    expect(config.selectedJSONValue).toBe('root.hourly')
    expect(wrapper.find('[role="status"]').text()).toContain('Variables.created')
  })

  it('makes every row a variable at once, and the address stays the same', async () => {
    const wired = board()
    const { config, wrapper } = settingsOn(wired)
    const before = requested(wrapper)

    await wrapper.find('.parameters__make-all').trigger('click')
    await settle()

    expect(modelled(wired)).toEqual([
      ['latitude', '50.93'],
      ['longitude', '11.59'],
      ['timezone', 'Europe/Berlin'],
    ])
    expect(config.resourceUrl).toBe('v1/forecast?latitude=$latitude&longitude=$longitude&timezone=$timezone')
    expect(requested(wrapper)).toBe(before)
    expect(requested(wrapper)).toBe(
      'https://api.open-meteo.com/v1/forecast?latitude=50.93&longitude=11.59&timezone=Europe%2FBerlin',
    )
    /* Nothing left to make. */
    expect(wrapper.find('.parameters__make-all').exists()).toBe(false)
    expect(wrapper.findAll('.parameters__make')).toHaveLength(0)
  })

  it('does not overwrite a variable of the same name', async () => {
    const wired = board({ latitude: '48.1' })
    const { wrapper } = settingsOn(wired)

    await wrapper.findAll('.parameters__make')[0].trigger('click')
    await settle()

    expect(modelled(wired)).toEqual([
      ['latitude', '48.1'],
      ['latitude2', '50.93'],
    ])
    expect(wired.variables.getVariable('latitude').value).toBe('48.1')
    expect(values(wrapper)[0]).toBe('$latitude2')
  })

  it('shows a row that is a variable as one, with its value and a link to it', async () => {
    const wired = board({ station: 'Jena' })
    const { wrapper } = settingsOn(wired, 'stations?name=$station&from=$nowhere')
    await flushPromises()

    const [bound, missing] = wrapper.findAll('.parameters__bound')
    const uid = wired.workspace.variables.toArray()[0].uid
    expect(bound.find('.router-link').text()).toBe('station')
    expect(JSON.parse(bound.find('.router-link').attributes('data-to')!)).toEqual({
      path: '/configuration',
      query: { variable: uid },
    })
    expect(bound.text()).toContain('Variables.now')
    expect(missing.find('.parameters__missing').exists()).toBe(true)
  })

  it('follows a variable whose value changes while the settings are open', async () => {
    const wired = board({ station: 'Jena' })
    const { wrapper } = settingsOn(wired, 'stations?name=$station')
    await flushPromises()
    expect(requested(wrapper)).toBe('https://api.open-meteo.com/stations?name=Jena')

    wired.variables.getVariable('station').value = 'Jena Nord'
    await flushPromises()

    expect(requested(wrapper)).toBe('https://api.open-meteo.com/stations?name=Jena%20Nord')
  })

  it('says a row’s variable is missing once it is renamed or removed', async () => {
    const wired = board({ station: 'Jena', from: '2026' })
    const { wrapper } = settingsOn(wired, 'stations?name=$station&from=$from')
    await flushPromises()
    expect(wrapper.findAll('.parameters__missing')).toHaveLength(0)

    wired.variables.renameVariable('city', 'station')
    wired.variables.removeVariable('from')
    await flushPromises()

    expect(wrapper.findAll('.parameters__missing')).toHaveLength(2)
  })

  it('shows the variable without a link where there is no router', async () => {
    const wired = board({ station: 'Jena' })
    const wrapper = mount(Settings, {
      props: { config: { connection: 'meteo', resourceUrl: 'stations?name=$station' }, connections, dataSources: [] },
      global: {
        provide: {
          [VARIABLE_REPOSITORY as symbol]: wired.variables,
          [WORKSPACE_KEY as symbol]: wired.workspace,
          [Symbol.for('TINY_EMITTER') as symbol]: wired.bus,
        },
      },
    })
    await flushPromises()
    const bound = wrapper.find('.parameters__bound')
    expect(bound.find('span.parameters__link').text()).toBe('station')
    expect(bound.find('a').exists()).toBe(false)
  })

  it('offers nothing where no variable repository is there', () => {
    const wrapper = mount(Settings, {
      props: { config: { connection: 'meteo', resourceUrl: OPEN_METEO }, connections, dataSources: [] },
    })
    expect(wrapper.find('.parameters__make').exists()).toBe(false)
    expect(wrapper.find('.parameters__make-all').exists()).toBe(false)
  })
})
