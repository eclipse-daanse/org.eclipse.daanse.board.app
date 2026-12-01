/*********************************************************************
 * Copyright (c) 2025 Contributors to the Eclipse Foundation.
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 *
 * Contributors:
 *   Smart City Jena
 * ********************************************************************/

// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import Settings from '../Settings.vue'

const mockFetch = vi.fn().mockResolvedValue({
  ok: true,
  status: 200,
  statusText: 'OK'
})

vi.stubGlobal('fetch', mockFetch)

/*
 * Mounted with its real controls. These tests were written when the dialogs
 * used Vuestic; the project's own DSelect and DInput render a plain select
 * and input, so there is nothing left to stand in for - and a stub left the
 * assertions with nothing to find.
 *
 * Without a translator the labels show their raw keys, which is what the
 * fields are found by here.
 */
function fieldNamed(wrapper: ReturnType<typeof mount>, label: string) {
  const tag = wrapper.findAll('label').find((l) => l.text().includes(label))
  return tag ? wrapper.find(`#${tag.attributes('for')}`) : undefined
}

/*
 * DSelect gives its options the entry's index as value and maps back
 * internally, so a test picks an option by the words it shows.
 */
async function chooseOption(wrapper: ReturnType<typeof mount>, text: string, at = 0) {
  const select = wrapper.findAll('select')[at]
  const option = select.findAll('option').find((o) => o.text().includes(text))
  await select.setValue(option!.element.value)
}

describe('REST Datasource Settings.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders standard fields', () => {
    const config = { connection: '', resourceUrl: '', selectedJSONValue: '', pollingEnabled: false }
    const wrapper = mount(Settings, {
      props: {
        config,
        connections: [],
        dataSources: []
      }
    })

    expect(wrapper.find('select').exists()).toBe(true)
    expect(fieldNamed(wrapper, 'Fields.resourceUrl')?.exists()).toBe(true)
    expect(fieldNamed(wrapper, 'Fields.selectedJSONValue')?.exists()).toBe(true)
    expect(wrapper.find('[role="switch"]').exists()).toBe(true)
    // The interval is only asked for once polling is on
    expect(fieldNamed(wrapper, 'common:Fields.pollingInterval')).toBeUndefined()
  })

  it('filters connections list to type rest', () => {
    const config = { connection: '', resourceUrl: '', selectedJSONValue: '', pollingEnabled: false }
    const connections = [
      { name: 'Conn 1', uid: 'conn1', type: 'rest', config: { url: 'https://api.test.com/' } },
      { name: 'Conn 2', uid: 'conn2', type: 'mqtt' }
    ]
    const wrapper = mount(Settings, {
      props: {
        config,
        connections,
        dataSources: []
      }
    })

    const vm = wrapper.vm as any
    expect(vm.connectionsFiltered).toEqual([
      { name: 'Conn 1', uid: 'conn1', type: 'rest', config: { url: 'https://api.test.com/' } }
    ])
  })

  it('updates the config object when inputs are modified', async () => {
    const config = { connection: '', resourceUrl: '', selectedJSONValue: '', pollingEnabled: false, pollingInterval: 5000 }
    const connections = [
      { name: 'Conn 1', uid: 'conn1', type: 'rest', config: { url: 'https://api.test.com/' } }
    ]
    const wrapper = mount(Settings, {
      props: {
        config,
        connections,
        dataSources: []
      }
    })

    // Modify Connection
    await chooseOption(wrapper, 'Conn 1')
    expect(config.connection).toBe('conn1')

    // Modify Resource Url (debounced)
    await fieldNamed(wrapper, 'Fields.resourceUrl')!.setValue('users')
    // wait for 700ms debounce in updateResourceUrl
    await new Promise(resolve => setTimeout(resolve, 800))
    expect(config.resourceUrl).toBe('users')

    // Modify Selected Value
    await fieldNamed(wrapper, 'Fields.selectedJSONValue')!.setValue('data.items')
    expect(config.selectedJSONValue).toBe('data.items')

    // Enable Polling
    await wrapper.find('[role="switch"]').trigger('click')
    expect(config.pollingEnabled).toBe(true)

    // Wait for DOM update
    await wrapper.vm.$nextTick()

    // Modify Polling Interval (debounced) - asked in seconds, stored in ms
    await fieldNamed(wrapper, 'common:Fields.pollingInterval')!.setValue('7.5')
    // wait for 700ms debounce in intervalDebounce
    await new Promise(resolve => setTimeout(resolve, 800))
    expect(config.pollingInterval).toBe(7500)
  })

  /*
   * It used to send a HEAD request on opening and on every change of the
   * address, and showed nothing of the answer; endpoints that serve the
   * GET refuse a HEAD. The preview reads the address as the source will.
   */
  it('does not ask the endpoint itself', async () => {
    const connections = [
      { name: 'Conn 1', uid: 'conn1', type: 'rest', config: { url: 'https://api.test.com/' } },
    ]
    const config = {
      connection: 'conn1',
      resourceUrl: 'posts',
      selectedJSONValue: '',
      pollingEnabled: false,
    }
    const wrapper = mount(Settings, { props: { config, dataSources: [], connections } })
    await fieldNamed(wrapper, 'Fields.resourceUrl')!.setValue('users')

    await new Promise((done) => setTimeout(done, 900))

    expect(mockFetch).not.toHaveBeenCalled()
  })
})

/*
 * A path and parameters as names and values, not one string in URL syntax
 * (#1456). What is stored is still that one string.
 */
describe('the path and its parameters', () => {
  const connections = [
    { name: 'Meteo', uid: 'meteo', type: 'rest', config: { url: 'https://api.open-meteo.com/' } },
  ]
  const settle = () => new Promise((done) => setTimeout(done, 800))

  function settingsFor(resourceUrl: string) {
    const config = { connection: 'meteo', resourceUrl, selectedJSONValue: 'root.hourly', pollingEnabled: false }
    const wrapper = mount(Settings, { props: { config, connections, dataSources: [] } })
    return { config, wrapper }
  }

  const rows = (wrapper: ReturnType<typeof mount>) =>
    wrapper.findAll('.parameters__row').map((row) => {
      const [name, value] = row.findAll('input')
      return [(name.element as HTMLInputElement).value, (value.element as HTMLInputElement).value]
    })

  it('opens a stored address as a path and rows of names and values', () => {
    const { wrapper } = settingsFor('v1/forecast?latitude=50.93&timezone=Europe%2FBerlin')

    expect((fieldNamed(wrapper, 'Fields.resourceUrl')!.element as HTMLInputElement).value).toBe('v1/forecast')
    expect(rows(wrapper)).toEqual([
      ['latitude', '50.93'],
      ['timezone', 'Europe/Berlin'],
    ])
  })

  it('does not rewrite a stored address by opening it', async () => {
    const { config } = settingsFor('v1/forecast?fields=a,b')
    await settle()
    expect(config.resourceUrl).toBe('v1/forecast?fields=a,b')
  })

  it('stores a parameter typed as words in URL syntax', async () => {
    const { config, wrapper } = settingsFor('v1/forecast')

    await wrapper.find('.parameters__add').trigger('click')
    const [name, value] = wrapper.findAll('.parameters__row input')
    await name.setValue('timezone')
    await value.setValue('Europe/Berlin')
    await settle()

    expect(config.resourceUrl).toBe('v1/forecast?timezone=Europe%2FBerlin')
    /* A different address answers differently; the old selection may not fit. */
    expect(config.selectedJSONValue).toBe('')
  })

  it('drops a parameter that is removed', async () => {
    const { config, wrapper } = settingsFor('v1/forecast?a=1&b=2')

    await wrapper.findAll('.parameters__row')[0].find('button').trigger('click')
    await settle()

    expect(config.resourceUrl).toBe('v1/forecast?b=2')
  })

  it('takes apart a whole address pasted into the path', async () => {
    const { config, wrapper } = settingsFor('')

    await fieldNamed(wrapper, 'Fields.resourceUrl')!.setValue(
      'https://api.open-meteo.com/v1/forecast?latitude=50.93&hourly=temperature_2m',
    )
    await settle()

    expect((fieldNamed(wrapper, 'Fields.resourceUrl')!.element as HTMLInputElement).value).toBe('v1/forecast')
    expect(rows(wrapper)).toEqual([
      ['latitude', '50.93'],
      ['hourly', 'temperature_2m'],
    ])
    expect(config.resourceUrl).toBe('v1/forecast?latitude=50.93&hourly=temperature_2m')
  })

  it('stores an empty address where path and parameters are cleared', async () => {
    const { config, wrapper } = settingsFor('posts?a=1')

    await wrapper.findAll('.parameters__row')[0].find('button').trigger('click')
    await fieldNamed(wrapper, 'Fields.resourceUrl')!.setValue('')
    await settle()

    expect(config.resourceUrl).toBe('')
  })

  it('shows the whole address that will be asked', async () => {
    const { wrapper } = settingsFor('v1/forecast?timezone=Europe%2FBerlin')

    expect(wrapper.find('.settings__url').text()).toBe(
      'https://api.open-meteo.com/v1/forecast?timezone=Europe%2FBerlin',
    )
  })
})

/* Milliseconds in the model, seconds or minutes on the screen (#1456). */
describe('the interval', () => {
  it('opens a stored interval in the unit it is a whole number of', () => {
    const config = { connection: '', resourceUrl: '', selectedJSONValue: '', pollingEnabled: true, pollingInterval: 300000 }
    const wrapper = mount(Settings, { props: { config, connections: [], dataSources: [] } })

    expect((fieldNamed(wrapper, 'common:Fields.pollingInterval')!.element as HTMLInputElement).value).toBe('5')
    const unit = wrapper.findAll('select').find((each) => each.classes('duration__unit'))!
    expect((unit.element as HTMLSelectElement).value).toBe('min')
  })
})
