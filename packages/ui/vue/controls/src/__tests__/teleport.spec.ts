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
 * Where a dialog opens: in body on the board, as before; inside the
 * element an embedding page provides - a template ref of its own, bound
 * only once it is mounted - so that it opens within a modal <dialog> or
 * an overlay of that page rather than behind it.
 */

import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import DModal from '../DModal.vue'
import { provideTeleportTarget } from '../teleport'

let view: VueWrapper | undefined

afterEach(() => {
  view?.unmount()
  view = undefined
  document.body.innerHTML = ''
})

const modal = () => h(DModal, { modelValue: true, title: 'Settings' }, { default: () => 'content' })

describe('a teleported dialog', () => {
  it('opens in body where nothing is provided', async () => {
    view = mount(defineComponent({ render: modal }), { attachTo: document.body })
    await flushPromises()

    const dialog = document.querySelector('[role="dialog"]')!
    expect(dialog.closest('.scrim')!.parentElement).toBe(document.body)
    expect(dialog.closest('.daanse-widget')).not.toBeNull()
  })

  it('opens inside the element an embedding page provides', async () => {
    const Embedding = defineComponent({
      setup() {
        const host = ref<HTMLElement | null>(null)
        provideTeleportTarget(host)
        return () => h('dialog', { open: true, class: 'page-dialog' }, [h('div', { ref: host, class: 'host' }), modal()])
      },
    })
    view = mount(Embedding, { attachTo: document.body })
    await flushPromises()
    await nextTick()

    const dialog = document.querySelector('[role="dialog"]')!
    expect(dialog.closest('.host')).not.toBeNull()
    expect(dialog.closest('dialog.page-dialog')).not.toBeNull()
  })

  it('opens inside an element given by selector', async () => {
    const target = document.createElement('section')
    target.id = 'overlay'
    document.body.appendChild(target)
    const Embedding = defineComponent({
      setup() {
        provideTeleportTarget('#overlay')
        return modal
      },
    })
    view = mount(Embedding, { attachTo: document.body })
    await flushPromises()

    expect(target.querySelector('[role="dialog"]')).not.toBeNull()
  })
})
