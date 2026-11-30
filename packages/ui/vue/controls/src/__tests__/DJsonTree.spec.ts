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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import VueJsonPretty from 'vue-json-pretty'
import DJsonTree from '../DJsonTree.vue'

/*
 * Virtual scrolling draws the rows that fit in the height it is handed and
 * no others, so the tree has to be handed the height of the element it
 * fills - and follow it. Mounted with the real tree, which both previews
 * that use this mock away.
 */
let height = 500
let resized: (() => void) | undefined

class Observer {
  constructor(callback: () => void) {
    resized = callback
  }
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  height = 500
  vi.stubGlobal('ResizeObserver', Observer)
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get: () => height,
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  delete (HTMLElement.prototype as any).clientHeight
})

describe('DJsonTree', () => {
  it('draws the answer with the height of the element it fills', async () => {
    const wrapper = mount(DJsonTree, { props: { data: { temperature_2m: 4.2 } } })
    await flushPromises()

    const tree = wrapper.findComponent(VueJsonPretty)
    expect(tree.props('height')).toBe(500)
    expect(tree.props('virtual')).toBe(true)
    expect(wrapper.text()).toContain('temperature_2m')
  })

  it('follows that element when it is resized', async () => {
    const wrapper = mount(DJsonTree, { props: { data: [1, 2, 3] } })
    await flushPromises()

    height = 720
    resized?.()
    await flushPromises()

    expect(wrapper.findComponent(VueJsonPretty).props('height')).toBe(720)
  })

  it('passes on what else the tree takes, selecting a node among it', async () => {
    const wrapper = mount(DJsonTree, {
      props: { data: { a: 1 }, selectedValue: 'root.a', selectableType: 'single' } as any,
    })
    await flushPromises()

    const tree = wrapper.findComponent(VueJsonPretty)
    expect(tree.props('selectedValue')).toBe('root.a')
    expect(tree.props('selectableType')).toBe('single')
  })
})
