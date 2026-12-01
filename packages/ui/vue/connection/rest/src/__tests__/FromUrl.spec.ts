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
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import FromUrl from '../FromUrl.vue'

vi.mock('vue-json-pretty', () => ({
  default: {
    name: 'VueJsonPretty',
    props: ['data', 'height', 'deep', 'virtual'],
    template: '<pre class="tree">{{ JSON.stringify(data) }}</pre>',
  },
}))

const METEO =
  'https://api.open-meteo.com/v1/forecast?latitude=50.93&longitude=11.59&hourly=temperature_2m&timezone=Europe%2FBerlin'
const PATH = 'forecast?latitude=50.93&longitude=11.59&hourly=temperature_2m&timezone=Europe%2FBerlin'

function answering(status: number, body: string, contentType = 'application/json') {
  const fetch = vi.fn(async () => ({
    status,
    ok: status >= 200 && status < 300,
    text: async () => body,
    headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? contentType : null) },
  }))
  vi.stubGlobal('fetch', fetch)
  return fetch
}

async function pasteAndRead(wrapper: ReturnType<typeof mount>, address: string) {
  await wrapper.find('input').setValue(address)
  await wrapper.find('form').trigger('submit')
  await flushPromises()
}

const createButton = (wrapper: ReturnType<typeof mount>) => wrapper.find('[data-create]')

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('create from URL', () => {
  it('reads the address once and proposes base, path and parameters from it', async () => {
    const fetch = answering(200, '{"hourly":{"temperature_2m":[4.2]}}')
    const wrapper = mount(FromUrl)
    await pasteAndRead(wrapper, METEO)

    expect(fetch).toHaveBeenCalledTimes(1)
    expect((fetch.mock.calls[0] as any)[0]).toBe(METEO)
    expect(wrapper.find('[data-base]').text()).toBe('https://api.open-meteo.com/v1/')
    expect(wrapper.find('[data-path]').text()).toBe(PATH)
    expect(wrapper.findAll('[data-parameters] tbody tr').map((row) => row.text())).toEqual([
      'latitude50.93',
      'longitude11.59',
      'hourlytemperature_2m',
      'timezoneEurope/Berlin',
    ])
    expect(wrapper.find('.tree').text()).toContain('temperature_2m')
  })

  it('asks to create a new connection on the base, and a source that reads exactly the address', async () => {
    answering(200, '{}')
    const wrapper = mount(FromUrl)
    await pasteAndRead(wrapper, METEO)
    await createButton(wrapper).trigger('click')

    const [proposal] = wrapper.emitted('create')![0] as any[]
    expect(proposal).toEqual({
      connection: { type: 'rest', name: 'Open-Meteo', config: { url: 'https://api.open-meteo.com/v1/' } },
      datasource: { type: 'rest', name: 'forecast', config: { resourceUrl: PATH } },
    })
    expect(proposal.connection.config.url + proposal.datasource.config.resourceUrl).toBe(METEO)
  })

  it('reuses a connection on the same base, and says so', async () => {
    answering(200, '{}')
    const wrapper = mount(FromUrl, {
      props: {
        connections: [
          { uid: 'meteo', name: 'Open-Meteo', type: 'rest', config: { url: 'https://api.open-meteo.com/v1/' } },
        ],
      },
    })
    await pasteAndRead(wrapper, 'https://api.open-meteo.com/v1/air-quality?latitude=50.93')

    expect(wrapper.find('[data-reused]').exists()).toBe(true)
    await createButton(wrapper).trigger('click')
    expect((wrapper.emitted('create')![0] as any[])[0]).toEqual({
      connection: { reuse: 'meteo' },
      datasource: { type: 'rest', name: 'air-quality', config: { resourceUrl: 'air-quality?latitude=50.93' } },
    })
  })

  it('moves the cut where the person clicks, base and path following', async () => {
    answering(200, '{}')
    const wrapper = mount(FromUrl)
    await pasteAndRead(wrapper, METEO)

    /* The first piece after the host: the path starts with v1/. */
    await wrapper.findAll('[data-point]')[0].trigger('click')

    expect(wrapper.find('[data-base]').text()).toBe('https://api.open-meteo.com/')
    expect(wrapper.find('[data-path]').text()).toBe(`v1/${PATH}`)
    await createButton(wrapper).trigger('click')
    const [proposal] = wrapper.emitted('create')![0] as any[]
    expect(proposal.connection.config.url).toBe('https://api.open-meteo.com/')
    expect(proposal.datasource.config.resourceUrl).toBe(`v1/${PATH}`)
    /* A name that was only proposed follows the new path. */
    expect(proposal.datasource.name).toBe('forecast')
  })

  it('drops the proposal once the address is changed after it was read', async () => {
    answering(200, '{}')
    const wrapper = mount(FromUrl)
    await pasteAndRead(wrapper, METEO)
    expect(wrapper.find('[data-split]').exists()).toBe(true)

    await wrapper.find('input').setValue('https://api.open-meteo.com/v1/elevation?latitude=50')

    expect(wrapper.find('[data-split]').exists()).toBe(false)
    expect(createButton(wrapper).attributes('disabled')).toBeDefined()
  })

  it('refuses an address with a user name and password, without reading it', async () => {
    const fetch = answering(200, '{}')
    const wrapper = mount(FromUrl)
    await pasteAndRead(wrapper, 'https://me:secret@api.example.com/v1/items')

    expect(fetch).not.toHaveBeenCalled()
    expect(wrapper.find('[data-problem]').attributes('data-problem')).toBe('credentials')
    expect(createButton(wrapper).attributes('disabled')).toBeDefined()
  })

  it('warns about a parameter that looks like a key, and creates only once that is accepted', async () => {
    answering(200, '{}')
    const wrapper = mount(FromUrl)
    await pasteAndRead(wrapper, 'https://api.example.com/v1/items?apikey=abc123&limit=10')

    expect(wrapper.find('[data-secrets]').text()).toContain('FromUrl.secrets')
    expect(createButton(wrapper).attributes('disabled')).toBeDefined()

    await wrapper.find('[data-secrets] input[type="checkbox"]').setValue(true)
    expect(createButton(wrapper).attributes('disabled')).toBeUndefined()
  })

  describe('creates nothing where there is nothing to read', () => {
    it('for an address that is not one', async () => {
      const fetch = answering(200, '{}')
      const wrapper = mount(FromUrl)
      await pasteAndRead(wrapper, 'open-meteo forecast')

      expect(fetch).not.toHaveBeenCalled()
      expect(wrapper.find('[data-problem]').attributes('data-problem')).toBe('invalid')
      await createButton(wrapper).trigger('click')
      expect(wrapper.emitted('create')).toBeUndefined()
    })

    it('for an answer that is not 2xx', async () => {
      answering(404, '{"error":true}')
      const wrapper = mount(FromUrl)
      await pasteAndRead(wrapper, 'https://api.open-meteo.com/v1/')

      expect(wrapper.find('[data-reach]').attributes('data-reach')).toBe('answers')
      expect(wrapper.find('[data-nothing]').exists()).toBe(true)
      expect(wrapper.find('[data-split]').exists()).toBe(false)
      /* What the server said instead is shown, as the reach line promises. */
      expect(wrapper.find('[data-answer]').text()).toContain('"error":true')
      await createButton(wrapper).trigger('click')
      expect(wrapper.emitted('create')).toBeUndefined()
    })

    it('for a host that does not answer', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
      const wrapper = mount(FromUrl)
      await pasteAndRead(wrapper, 'https://nowhere.invalid/v1/items')

      expect(wrapper.find('[data-reach]').attributes('data-reach')).toBe('unreachable')
      expect(wrapper.find('[data-nothing]').exists()).toBe(true)
      expect(createButton(wrapper).attributes('disabled')).toBeDefined()
    })
  })
})
