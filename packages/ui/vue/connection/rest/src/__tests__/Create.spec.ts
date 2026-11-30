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
import { reactive } from 'vue'
import Create from '../Create.vue'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

/*
 * The form the create dialog shows for a REST connection (#1447): the
 * address, and whether a server answers there - before "Create".
 */
describe('REST connection create form', () => {
  it('writes the address into the configuration being filled in', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: 200 }))
    const config = reactive<Record<string, unknown>>({})
    const wrapper = mount(Create, { props: { config } })

    await wrapper.find('input').setValue('https://api.open-meteo.com/v1/')

    expect(config.url).toBe('https://api.open-meteo.com/v1/')
  })

  it('checks the address once it settles, and calls a 404 a server that answers', async () => {
    vi.useFakeTimers()
    const fetch = vi.fn().mockResolvedValue({ status: 404 })
    vi.stubGlobal('fetch', fetch)
    const config = reactive<Record<string, unknown>>({})
    const wrapper = mount(Create, { props: { config } })

    await wrapper.find('input').setValue('https://api.open-meteo.com/v1/')
    expect(fetch).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(800)
    await flushPromises()

    expect(fetch).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-reach]').attributes('data-reach')).toBe('answers')
    expect(wrapper.text()).toContain('Reach.answers')
    expect(wrapper.text()).not.toContain('Reach.unreachable')
  })

  it('checks again on request', async () => {
    const fetch = vi.fn().mockResolvedValue({ status: 200 })
    vi.stubGlobal('fetch', fetch)
    const config = reactive<Record<string, unknown>>({ url: 'https://api.example.com/' })
    const wrapper = mount(Create, { props: { config } })
    await flushPromises()
    expect(fetch).toHaveBeenCalledTimes(1)

    const button = wrapper.findAll('button').find((b) => b.text().includes('Reach.check'))!
    await button.trigger('click')
    await flushPromises()

    expect(fetch).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-reach]').attributes('data-reach')).toBe('ok')
  })

  it('says unreachable where nothing answers', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const config = reactive<Record<string, unknown>>({ url: 'https://nowhere.invalid/' })
    const wrapper = mount(Create, { props: { config } })
    await flushPromises()

    expect(wrapper.find('[data-reach]').attributes('data-reach')).toBe('unreachable')
  })

  it('shows what the newest address answered, not whichever answer came back last', async () => {
    vi.useFakeTimers()
    let answerFirst: (value: unknown) => void = () => undefined
    const fetch = vi.fn((url: string) =>
      url.includes('first')
        ? new Promise((resolve) => (answerFirst = resolve))
        : Promise.resolve({ status: 200 }),
    )
    vi.stubGlobal('fetch', fetch)
    const config = reactive<Record<string, unknown>>({ url: 'https://first.example.com/' })
    const wrapper = mount(Create, { props: { config } })

    await wrapper.find('input').setValue('https://second.example.com/')
    await vi.advanceTimersByTimeAsync(800)
    await flushPromises()
    expect(wrapper.find('[data-reach]').attributes('data-reach')).toBe('ok')

    /* The first address answers now - too late to be shown. */
    answerFirst({ status: 404 })
    await flushPromises()
    expect(wrapper.find('[data-reach]').attributes('data-reach')).toBe('ok')
  })

  it('asks nothing more, and withdraws what it asked, once the form is closed', async () => {
    vi.useFakeTimers()
    const fetch = vi.fn(() => new Promise(() => undefined))
    vi.stubGlobal('fetch', fetch)
    const config = reactive<Record<string, unknown>>({ url: 'https://api.example.com/' })
    const wrapper = mount(Create, { props: { config } })
    const signal = (fetch.mock.calls[0] as any)[1].signal as AbortSignal

    await wrapper.find('input').setValue('https://other.example.com/')
    wrapper.unmount()
    await vi.advanceTimersByTimeAsync(800)

    expect(fetch).toHaveBeenCalledTimes(1)
    expect(signal.aborted).toBe(true)
  })
})
