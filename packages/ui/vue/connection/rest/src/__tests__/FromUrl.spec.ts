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

/*
 * What the data source types recognise (#1512). The shell asks them; here a
 * stand-in answers as the SensorThings and CSV types would.
 */
describe('create from URL, recognised', () => {
  const STA = 'https://iot.hamburg.de/v1.1/Things?$top=1'
  const sta = {
    type: 'ogcsta',
    label: 'SensorThings (OGC)',
    score: 0.95,
    reason: { key: 'datasourceOgcsta:Recognised.path', values: { path: '/v1.1/Things' } },
    connection: { type: 'rest', config: { url: 'https://iot.hamburg.de' } },
    datasource: { config: {}, name: 'iot.hamburg.de' },
  }
  const csv = {
    type: 'csv',
    label: 'CSV',
    score: 0.5,
    reason: { key: 'datasourceCsv:Recognised.extension' },
    datasource: { config: { separators: [';'] } },
  }

  it('hands the answer to the types and shows the best match first, chosen, with why', async () => {
    answering(200, '{"value":[{"@iot.id":3}]}')
    const recognise = vi.fn(() => [sta, csv])
    const wrapper = mount(FromUrl, { props: { recognise, sourceTypes: TYPES } })
    await pasteAndRead(wrapper, STA)

    const [input] = recognise.mock.calls[0] as any[]
    expect(input.address).toBe(STA)
    expect(input.url.pathname).toBe('/v1.1/Things')
    expect(input.json).toEqual({ value: [{ '@iot.id': 3 }] })
    expect(input.contentType).toBe('application/json')

    const choices = wrapper.findAll('[data-choice]')
    expect(choices.map((each) => each.attributes('data-choice'))).toEqual(['ogcsta', 'csv', 'rest'])
    expect(choices[0].attributes('aria-checked')).toBe('true')
    expect(wrapper.find('[data-why]').text()).toBe('datasourceOgcsta:Recognised.path')
    /* A service brings its base: nothing to cut. */
    expect(wrapper.find('[data-split]').exists()).toBe(false)
    expect(wrapper.find('[data-base]').text()).toBe('https://iot.hamburg.de')
  })

  it('makes the recognised source on the service root', async () => {
    answering(200, '{}')
    const wrapper = mount(FromUrl, { props: { recognise: () => [sta] } })
    await pasteAndRead(wrapper, STA)
    await createButton(wrapper).trigger('click')

    expect((wrapper.emitted('create')![0] as any[])[0]).toEqual({
      connection: { type: 'rest', name: 'Hamburg', config: { url: 'https://iot.hamburg.de' } },
      datasource: { type: 'ogcsta', name: 'iot.hamburg.de', config: {} },
    })
  })

  it('reuses a connection of that type on the service root', async () => {
    answering(200, '{}')
    const wrapper = mount(FromUrl, {
      props: {
        recognise: () => [sta],
        connections: [{ uid: 'hh', name: 'Hamburg IoT', type: 'rest', config: { url: 'https://iot.hamburg.de/' } }],
      },
    })
    await pasteAndRead(wrapper, STA)

    expect(wrapper.find('[data-reused]').exists()).toBe(true)
    await createButton(wrapper).trigger('click')
    expect((wrapper.emitted('create')![0] as any[])[0].connection).toEqual({ reuse: 'hh' })
  })

  it('makes a plain REST source instead where that is chosen, cut as before', async () => {
    answering(200, '{}')
    const wrapper = mount(FromUrl, { props: { recognise: () => [sta] } })
    await pasteAndRead(wrapper, STA)
    await wrapper.find('[data-choice="rest"]').trigger('click')

    expect(wrapper.find('[data-split]').exists()).toBe(true)
    await createButton(wrapper).trigger('click')
    const [proposal] = wrapper.emitted('create')![0] as any[]
    expect(proposal.datasource.type).toBe('rest')
    expect(proposal.datasource.config).toEqual({ resourceUrl: proposal.datasource.config.resourceUrl })
    expect(proposal.connection.config.url + proposal.datasource.config.resourceUrl).toBe(STA)
  })

  it('cuts the address for a type that reads a path, and keeps its own settings', async () => {
    answering(200, 'a;b\n1;2', 'text/csv')
    const wrapper = mount(FromUrl, { props: { recognise: () => [csv], sourceTypes: TYPES } })
    await pasteAndRead(wrapper, 'https://example.org/data/levels.csv')

    expect(wrapper.find('[data-split]').exists()).toBe(true)
    expect(wrapper.find('[data-settings]').text()).toContain('separators')
    await createButton(wrapper).trigger('click')
    const [proposal] = wrapper.emitted('create')![0] as any[]
    expect(proposal.connection).toEqual({ type: 'rest', name: 'Example', config: { url: 'https://example.org/' } })
    expect(proposal.datasource).toEqual({
      type: 'csv',
      name: 'levels.csv',
      config: { separators: [';'], resourceUrl: 'data/levels.csv' },
    })
  })

  it('stays a REST source where nothing recognises the address', async () => {
    answering(200, '{}')
    const wrapper = mount(FromUrl, { props: { recognise: () => [] } })
    await pasteAndRead(wrapper, METEO)

    expect(wrapper.find('[data-recognised]').exists()).toBe(false)
    await createButton(wrapper).trigger('click')
    expect((wrapper.emitted('create')![0] as any[])[0].datasource.type).toBe('rest')
  })

  const TYPES = [
    { type: 'rest', label: 'REST (JSON)' },
    { type: 'csv', label: 'CSV' },
  ]

  it('offers every type that reads a path, also where nothing recognised the address (#1515)', async () => {
    answering(200, 'a;b\n1;2', 'text/plain')
    const wrapper = mount(FromUrl, { props: { recognise: () => [], sourceTypes: TYPES } })
    await pasteAndRead(wrapper, 'https://example.org/export/levels')

    const choices = wrapper.findAll('[data-choice]')
    expect(choices.map((each) => each.attributes('data-choice'))).toEqual(['rest', 'csv'])
    expect(choices[0].attributes('aria-checked')).toBe('true')
    await wrapper.find('[data-choice="csv"]').trigger('click')
    await createButton(wrapper).trigger('click')
    const [proposal] = wrapper.emitted('create')![0] as any[]
    expect(proposal.datasource).toMatchObject({ type: 'csv', config: { resourceUrl: 'export/levels' } })
  })

  it('offers a recognised type once, with its own proposal, before the types that read a path', async () => {
    answering(200, 'a;b\n1;2', 'text/csv')
    const wrapper = mount(FromUrl, { props: { recognise: () => [csv], sourceTypes: TYPES } })
    await pasteAndRead(wrapper, 'https://example.org/data/levels.csv')

    expect(wrapper.findAll('[data-choice]').map((each) => each.attributes('data-choice'))).toEqual(['csv', 'rest'])
    await createButton(wrapper).trigger('click')
    const [proposal] = wrapper.emitted('create')![0] as any[]
    expect(proposal.datasource.config).toEqual({ separators: [';'], resourceUrl: 'data/levels.csv' })
  })

  it('does not offer a match that brings no connection where its type reads no path', async () => {
    answering(200, '{}')
    const pathless = { ...csv, type: 'wfs', label: 'WFS' }
    const wrapper = mount(FromUrl, { props: { recognise: () => [pathless], sourceTypes: TYPES } })
    await pasteAndRead(wrapper, 'https://example.org/data/levels')

    expect(wrapper.findAll('[data-choice]').map((each) => each.attributes('data-choice'))).toEqual(['rest', 'csv'])
  })

  it('shows why a single match was recognised, also where it is the only choice', async () => {
    answering(200, 'a;b\n1;2', 'text/csv')
    const wrapper = mount(FromUrl, { props: { recognise: () => [csv], sourceTypes: [{ type: 'csv', label: 'CSV' }] } })
    await pasteAndRead(wrapper, 'https://example.org/data/levels.csv')

    expect(wrapper.find('[data-why]').exists()).toBe(true)
  })

  it('never makes a type that reads otherwise of a cut address', async () => {
    answering(200, '{}')
    /* SensorThings recognised it; the cut is offered as REST, not as SensorThings. */
    const wrapper = mount(FromUrl, { props: { recognise: () => [sta], sourceTypes: TYPES } })
    await pasteAndRead(wrapper, STA)

    expect(wrapper.findAll('[data-choice]').map((each) => each.attributes('data-choice'))).toEqual(['ogcsta', 'rest', 'csv'])
    await wrapper.find('[data-choice="rest"]').trigger('click')
    await createButton(wrapper).trigger('click')
    const [proposal] = wrapper.emitted('create')![0] as any[]
    expect(proposal.datasource.type).toBe('rest')
    expect(wrapper.find('[data-type]').exists()).toBe(false)
  })

  /* 4.2 MB, 3714 datastreams, no paging - this held the browser (#1517). */
  it('shows an excerpt of a large answer, and the recognisers still see all of it', async () => {
    answering(200, JSON.stringify({ value: Array.from({ length: 5000 }, (_, i) => ({ '@iot.id': i, name: `Datastream ${i}` })) }))
    const recognise = vi.fn(() => [])
    const wrapper = mount(FromUrl, { props: { recognise } })
    await pasteAndRead(wrapper, 'https://example.org/v1.1/Datastreams')

    const drawn = JSON.parse(wrapper.find('.tree').text())
    expect(drawn.value).toHaveLength(11)
    expect(drawn.value[10]).toBe('… and 4990 more')
    expect(((recognise.mock.calls[0] as any[])[0].json as any).value).toHaveLength(5000)
  })
})
