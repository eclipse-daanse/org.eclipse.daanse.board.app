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
 * ********************************************************************/

// @vitest-environment jsdom

/*
 * A feed that cannot be read says why, instead of leaving the preview
 * blank (#1513). The store is the one the preview builds for itself; here
 * it is replaced by one that answers as a feed without CORS headers does.
 */
import { describe, it, expect, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import i18next from 'i18next'
import en from '../i18n/en.json'
import { NAMESPACE } from '../i18n'

const getData = vi.fn()
/* The ref the preview holds its store in, so a test can hand it a new one. */
let storeRef: { value: unknown } | undefined

vi.mock('org.eclipse.daanse.board.app.ui.vue.composables', async (original) => {
  const actual = await original<typeof import('org.eclipse.daanse.board.app.ui.vue.composables')>()
  return {
    ...actual,
    useTemporaryStore: (_type: string, _settings: unknown, store: { value: unknown }) => {
      storeRef = store
      queueMicrotask(() => {
        store.value = { getData }
      })
      return { update: () => {} }
    },
  }
})

const { default: Preview } = await import('../Preview.vue')
const { FeedUnreadable } = await import('org.eclipse.daanse.board.app.lib.connection.rss')

async function mounted() {
  const i18n = i18next.createInstance()
  await i18n.init({ lng: 'en', fallbackLng: 'en', resources: { en: { [NAMESPACE]: en } } })
  const view = mount(Preview, {
    props: { dataSource: { uid: 'feed', type: 'rss', config: {} } },
    global: { provide: { i18n } },
  })
  await flushPromises()
  return view
}

describe('the RSS preview', () => {
  it('says the feed is refused by CORS, and what helps', async () => {
    /* What the connection throws, not a stand-in: a renamed field fails here. */
    getData.mockRejectedValueOnce(new FeedUnreadable('https://no-cors.example.com/feed', 'cors'))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const view = await mounted()

    const alert = view.find('[role="alert"]')
    expect(alert.text()).toContain(en.Preview.cors)
    expect(alert.text()).toContain(en.Preview.corsWhy)
    warn.mockRestore()
  })

  it('names the status of an answer that is an error', async () => {
    getData.mockRejectedValueOnce(new FeedUnreadable('https://example.com/old', 'status', 404))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const view = await mounted()

    expect(view.find('[role="alert"]').text()).toBe('The server answered with status 404.')
    warn.mockRestore()
  })

  it('says nothing answered, and that an answer was no feed', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    getData.mockRejectedValueOnce(Object.assign(new Error('gone'), { reason: 'unreachable' }))
    expect((await mounted()).find('[role="alert"]').text()).toBe(en.Preview.unreachable)

    /* A parser error carries no reason. */
    getData.mockRejectedValueOnce(new Error('Unable to parse XML.'))
    expect((await mounted()).find('[role="alert"]').text()).toBe(en.Preview.unreadable)
    warn.mockRestore()
  })

  it('drops the failure once a rebuilt store reads the feed', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    getData.mockRejectedValueOnce(new FeedUnreadable('https://example.com/feed', 'unreachable'))
    const view = await mounted()
    expect(view.find('[role="alert"]').exists()).toBe(true)

    getData.mockResolvedValueOnce({ items: [{ title: 'Back', content: '' }] })
    storeRef!.value = { getData }
    await flushPromises()

    expect(view.find('[role="alert"]').exists()).toBe(false)
    expect(view.find('.preview-item-title').text()).toBe('Back')
    warn.mockRestore()
  })

  it('shows the entries of a feed that could be read', async () => {
    getData.mockResolvedValueOnce({ items: [{ title: 'Item 1', content: '<p>One</p>' }] })

    const view = await mounted()

    expect(view.find('[role="alert"]').exists()).toBe(false)
    expect(view.find('.preview-item-title').text()).toBe('Item 1')
  })
})
