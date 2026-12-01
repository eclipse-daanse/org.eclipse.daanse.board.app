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
import source from '../DJsonTree.vue?raw'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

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

  /*
   * 5000 datastreams in one answer (#1517): laid out in full, they held the
   * browser. The tree gets the first ten and a marker for the rest.
   */
  it('draws a bounded excerpt of a large answer, and says how much is left out', async () => {
    const value = Array.from({ length: 5000 }, (_, index) => ({ '@iot.id': index, name: `Datastream ${index}` }))
    const wrapper = mount(DJsonTree, { props: { data: { value } } })
    await flushPromises()

    const drawn = wrapper.findComponent(VueJsonPretty).props('data') as { value: unknown[] }
    expect(drawn.value).toHaveLength(11)
    expect(drawn.value[10]).toBe('… and 4990 more')
    /* The rows in the document are bounded too, not only the data. */
    expect(wrapper.findAll('.vjs-tree-node').length).toBeLessThan(200)
    expect(wrapper.text()).toContain('… and 4990 more')
  })

  it('does not offer a marker for choosing, and keeps what the caller says on the rest', async () => {
    const asked = vi.fn((node: { path: string }) => node.path !== 'root.value[1]')
    const wrapper = mount(DJsonTree, {
      props: { data: { value: Array.from({ length: 20 }, (_, i) => i) }, nodeSelectable: asked } as any,
    })
    await flushPromises()

    const selectable = wrapper.findComponent(VueJsonPretty).props('nodeSelectable') as (node: unknown) => boolean
    expect(selectable({ path: 'root.value[10]' })).toBe(false)
    expect(selectable({ path: 'root.value[1]' })).toBe(false)
    expect(selectable({ path: 'root.value[2]' })).toBe(true)
  })

  it('chooses an entry that is shown by its own path, and nothing on a click on the marker', async () => {
    const chosen = vi.fn()
    const wrapper = mount(DJsonTree, {
      props: {
        data: { value: Array.from({ length: 20 }, (_, i) => i) },
        selectableType: 'single',
        'onUpdate:selectedValue': chosen,
      } as any,
    })
    await flushPromises()

    const rows = wrapper.findAll('.vjs-tree-node')
    const marker = rows.find((row) => row.text().includes('… and 10 more'))!
    await marker.trigger('click')
    expect(chosen).not.toHaveBeenCalled()

    const third = rows.find((row) => row.text().trim().startsWith('2'))!
    await third.trigger('click')
    expect(chosen).toHaveBeenCalledWith('root.value[2]')
  })

  it('draws all of it where asked to', async () => {
    const wrapper = mount(DJsonTree, { props: { data: Array.from({ length: 50 }, (_, i) => i), limits: false } })
    await flushPromises()

    expect(wrapper.findComponent(VueJsonPretty).props('data')).toHaveLength(50)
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

/*
 * The tree brings colours for a white page. On the dark ground a selected
 * row turned near-white under light text, and the selection circles were
 * white discs nobody took for controls (#1454). jsdom applies no style
 * sheet, so what is checked is the sheet itself: each of those states is
 * drawn here, and from the theme's tokens, not from a colour of its own.
 */
describe('the colours the tree is drawn in', () => {
  const style = source.slice(source.indexOf('<style'))

  it.each([
    '.vjs-tree-node:hover',
    '.vjs-tree-node.is-highlight',
    '.vjs-check-controller-inner',
    '.vjs-check-controller.is-checked .vjs-check-controller-inner',
  ])('draws %s itself', (selector) => {
    expect(style).toContain(`:deep(${selector})`)
  })

  /* A class the library renames would leave these rules drawing nothing. */
  const libraryStyles = readFileSync(
    createRequire(import.meta.url).resolve('vue-json-pretty/lib/styles.css'),
    'utf8',
  )

  it.each(['.vjs-tree-node', '.is-highlight', '.vjs-check-controller-inner', '.is-checked', '.vjs-tree-node-actions'])(
    'targets %s, which the library still draws',
    (name) => {
      expect(libraryStyles).toContain(name)
    },
  )

  it('takes every colour from the theme', () => {
    const rules = style.replace(/\/\*[\s\S]*?\*\//g, '')
    expect(rules).not.toMatch(/#[0-9a-f]{3,8}\b/i)
    expect(rules).not.toMatch(/rgba?\(/i)
  })
})
