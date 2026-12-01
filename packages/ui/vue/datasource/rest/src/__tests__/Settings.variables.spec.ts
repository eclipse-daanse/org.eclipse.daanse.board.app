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
    },
  })
  return { config, wrapper }
}

type Wrapper = ReturnType<typeof mount>

const requested = (wrapper: Wrapper) => wrapper.find('.settings__url').text()
const rowAt = (wrapper: Wrapper, index: number) => wrapper.findAll('.parameters__row')[index]
const modelled = (wired: ReturnType<typeof board>) =>
  wired.workspace.variables.toArray().map((each: any) => [each.name, each.definition?.value])

/* The row's own value field, where it shows one. */
const ownValue = (wrapper: Wrapper, index: number) =>
  (rowAt(wrapper, index).find('.parameters__value').element as HTMLInputElement | undefined)?.value

/* The texts the row's variable list offers. */
const offered = (wrapper: Wrapper, index: number) =>
  rowAt(wrapper, index)
    .findAll('select option')
    .map((each) => each.text())
    .filter((text) => text !== 'Input.choose')

/* The text the row's variable list shows as chosen. */
const chosenIn = (wrapper: Wrapper, index: number) => {
  const select = rowAt(wrapper, index).find('select').element as HTMLSelectElement
  return select.selectedOptions[0]?.text ?? ''
}

async function toggle(wrapper: Wrapper, index: number) {
  await rowAt(wrapper, index).find('.toggle').trigger('click')
  await flushPromises()
}

async function choose(wrapper: Wrapper, index: number, text: string) {
  const select = rowAt(wrapper, index).find('select')
  const option = select.findAll('option').find((each) => each.text() === text)
  if (!option) throw new Error(`no option ${text} in ${offered(wrapper, index).join(', ')}`)
  await select.setValue((option.element as HTMLOptionElement).value)
  await flushPromises()
}

/* No `$name` reaches the screen: not as text, not in a field, not in a list. */
function showsNoDollar(wrapper: Wrapper) {
  const fields = wrapper.findAll('input').map((each) => (each.element as HTMLInputElement).value)
  const listed = wrapper.findAll('option').map((each) => each.text())
  const parameterTexts = wrapper.find('.parameters').text()
  for (const text of [...fields, ...listed, parameterTexts]) expect(text).not.toMatch(/\$[A-Za-z_]/)
}

describe('a parameter bound to a board variable, as the widget editors bind one', () => {
  it('lists the variables with their values, and a chosen one goes into the address unchanged', async () => {
    const wired = board({ lat: '50.93', city: 'Jena' })
    const { config, wrapper } = settingsOn(wired)
    const before = requested(wrapper)
    expect(rowAt(wrapper, 0).find('select').exists()).toBe(false)

    await toggle(wrapper, 0)
    expect(rowAt(wrapper, 0).find('.toggle').attributes('aria-pressed')).toBe('true')
    expect(offered(wrapper, 0)).toEqual(['Input.fromValue', 'lat (50.93)', 'city (Jena)'])

    await choose(wrapper, 0, 'lat (50.93)')
    await settle()

    expect(config.resourceUrl).toBe('v1/forecast?latitude=$lat&longitude=11.59&timezone=Europe%2FBerlin')
    expect(chosenIn(wrapper, 0)).toBe('lat (50.93)')
    expect(requested(wrapper)).toBe(before)
    expect(config.selectedJSONValue).toBe('root.hourly')
    showsNoDollar(wrapper)
  })

  it('switched off, the variable’s value is the row’s own value again', async () => {
    const wired = board({ station: 'Jena Nord' })
    const { config, wrapper } = settingsOn(wired, 'stations?name=$station')
    await flushPromises()
    expect(chosenIn(wrapper, 0)).toBe('station (Jena Nord)')

    await toggle(wrapper, 0)
    await settle()

    expect(ownValue(wrapper, 0)).toBe('Jena Nord')
    expect(config.resourceUrl).toBe('stations?name=Jena%20Nord')
    showsNoDollar(wrapper)
  })

  it('switched on and off without a choice, the typed value stays', async () => {
    const wired = board({ city: 'Jena' })
    const { config, wrapper } = settingsOn(wired)

    await toggle(wrapper, 2)
    await toggle(wrapper, 2)
    await settle()

    expect(ownValue(wrapper, 2)).toBe('Europe/Berlin')
    expect(config.resourceUrl).toBe(OPEN_METEO)
  })

  it('makes a new variable from the row’s value, and ends with it chosen', async () => {
    const wired = board()
    const { config, wrapper } = settingsOn(wired)
    const before = requested(wrapper)

    await toggle(wrapper, 0)
    await choose(wrapper, 0, 'Input.fromValue')
    await settle()

    expect(modelled(wired)).toEqual([['latitude', '50.93']])
    expect(wired.variables.getVariable('latitude').value).toBe('50.93')
    expect(config.resourceUrl).toBe('v1/forecast?latitude=$latitude&longitude=11.59&timezone=Europe%2FBerlin')
    expect(rowAt(wrapper, 0).find('.toggle').attributes('aria-pressed')).toBe('true')
    expect(chosenIn(wrapper, 0)).toBe('latitude (50.93)')
    /* A row that is a variable offers no new one. */
    expect(offered(wrapper, 0)).not.toContain('Input.fromValue')

    /* The same address is asked, so the part chosen from its answer stands. */
    expect(requested(wrapper)).toBe(before)
    expect(config.selectedJSONValue).toBe('root.hourly')
    expect(wrapper.find('[role="status"]').text()).toContain('Variables.created')
    showsNoDollar(wrapper)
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
    expect([0, 1, 2].map((index) => chosenIn(wrapper, index))).toEqual([
      'latitude (50.93)',
      'longitude (11.59)',
      'timezone (Europe/Berlin)',
    ])
    /* Nothing left to make. */
    expect(wrapper.find('.parameters__make-all').exists()).toBe(false)
    showsNoDollar(wrapper)
  })

  it('does not overwrite a variable of the same name', async () => {
    const wired = board({ latitude: '48.1' })
    const { config, wrapper } = settingsOn(wired)

    await toggle(wrapper, 0)
    await choose(wrapper, 0, 'Input.fromValue')
    await settle()

    expect(modelled(wired)).toEqual([
      ['latitude', '48.1'],
      ['latitude2', '50.93'],
    ])
    expect(wired.variables.getVariable('latitude').value).toBe('48.1')
    expect(config.resourceUrl).toContain('latitude=$latitude2&')
    expect(chosenIn(wrapper, 0)).toBe('latitude2 (50.93)')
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

    wired.variables.renameVariable('city', 'station')
    wired.variables.removeVariable('from')
    /* The list is read again when it is about to be looked at. */
    await rowAt(wrapper, 1).find('.input-block').trigger('focusin')
    await flushPromises()

    expect(chosenIn(wrapper, 1)).toBe('Input.missing')
    showsNoDollar(wrapper)
  })

  it('offers nothing where no variable repository is there', () => {
    const wrapper = mount(Settings, {
      props: { config: { connection: 'meteo', resourceUrl: OPEN_METEO }, connections, dataSources: [] },
    })
    expect(wrapper.find('.toggle').exists()).toBe(false)
    expect(wrapper.find('.parameters__make-all').exists()).toBe(false)
  })
})

describe('the path bound to a board variable (#1508)', () => {
  const pathBinding = (wrapper: Wrapper) => wrapper.find('.settings__path')
  const pathChosen = (wrapper: Wrapper) =>
    (pathBinding(wrapper).find('select').element as HTMLSelectElement).selectedOptions[0]?.text ?? ''

  async function choosePath(wrapper: Wrapper, text: string) {
    const select = pathBinding(wrapper).find('select')
    const option = select.findAll('option').find((each) => each.text() === text)
    if (!option) throw new Error(`no option ${text}`)
    await select.setValue((option.element as HTMLOptionElement).value)
    await flushPromises()
  }

  it('makes a variable of the path, ends with it chosen, and asks the same address', async () => {
    const wired = board()
    const { config, wrapper } = settingsOn(wired)
    const before = requested(wrapper)

    await pathBinding(wrapper).find('.toggle').trigger('click')
    await flushPromises()
    await choosePath(wrapper, 'Input.fromValue')
    await settle()

    expect(modelled(wired)).toEqual([['path', 'v1/forecast']])
    expect(config.resourceUrl).toBe('$path?latitude=50.93&longitude=11.59&timezone=Europe%2FBerlin')
    expect(pathChosen(wrapper)).toBe('path (v1/forecast)')
    expect(requested(wrapper)).toBe(before)
    expect(config.selectedJSONValue).toBe('root.hourly')
    expect(wrapper.find('.settings__path').text()).not.toMatch(/\$[A-Za-z_]/)
  })

  it('takes an existing variable as the path, and gives its value back when switched off', async () => {
    const wired = board({ route: 'v1/forecast' })
    const { config, wrapper } = settingsOn(wired)
    const before = requested(wrapper)

    await pathBinding(wrapper).find('.toggle').trigger('click')
    await flushPromises()
    await choosePath(wrapper, 'route (v1/forecast)')
    await settle()
    expect(config.resourceUrl.startsWith('$route?')).toBe(true)
    expect(requested(wrapper)).toBe(before)

    await pathBinding(wrapper).find('.toggle').trigger('click')
    await settle()
    expect((pathBinding(wrapper).find('input').element as HTMLInputElement).value).toBe('v1/forecast')
    expect(config.resourceUrl).toBe(OPEN_METEO)
  })

  it('is left out of "make all variables", which is the parameters’ action', async () => {
    const wired = board()
    const { config, wrapper } = settingsOn(wired)

    await wrapper.find('.parameters__make-all').trigger('click')
    await settle()

    expect(modelled(wired).map(([name]) => name)).toEqual(['latitude', 'longitude', 'timezone'])
    expect(config.resourceUrl.startsWith('v1/forecast?')).toBe(true)
  })
})

describe('a row switched off whose variable is gone', () => {
  it('takes back the value typed before, or nothing - never the $name', async () => {
    const wired = board({ station: 'Jena' })
    const { config, wrapper } = settingsOn(wired, 'stations?name=$station')
    await flushPromises()

    wired.variables.removeVariable('station')
    await toggle(wrapper, 0)
    await settle()

    expect(ownValue(wrapper, 0)).toBe('')
    expect(config.resourceUrl).toBe('stations?name')
    showsNoDollar(wrapper)
  })
})

describe('which rows stay switched on', () => {
  it('keeps a row switched on while another row becomes a variable, and lists the new one', async () => {
    const wired = board()
    const { wrapper } = settingsOn(wired)

    await toggle(wrapper, 1)
    await toggle(wrapper, 0)
    await choose(wrapper, 0, 'Input.fromValue')
    await settle()

    expect(rowAt(wrapper, 1).find('.toggle').attributes('aria-pressed')).toBe('true')
    expect(offered(wrapper, 1)).toContain('latitude (50.93)')
  })

  it('forgets it when an address pasted into the path brings other rows', async () => {
    const wired = board({ city: 'Jena' })
    const { wrapper } = settingsOn(wired)

    await toggle(wrapper, 1)
    await wrapper.find('.settings__path input').setValue('stations?name=Jena&from=2026')
    await settle()

    expect(rowAt(wrapper, 1).find('select').exists()).toBe(false)
    expect(ownValue(wrapper, 1)).toBe('2026')
  })
})
