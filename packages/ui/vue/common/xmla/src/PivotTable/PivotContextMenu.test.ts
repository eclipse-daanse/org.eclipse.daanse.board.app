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
 * The table's right-click menu opens in body on the board and inside the
 * element a page provides when it embeds the table - in a modal <dialog>,
 * where a menu in body would sit behind the dialog's top layer.
 */

import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { provideTeleportTarget } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import PivotContextMenu from './PivotContextMenu.vue'
import type { MenuTarget } from './context'

const i18n = { t: (key: string) => key }
const target = { kind: 'cell', cell: { i: 0, j: 0 } } as unknown as MenuTarget

let view: VueWrapper | undefined

afterEach(() => {
  view?.unmount()
  view = undefined
  document.body.innerHTML = ''
})

const menu = () => h(PivotContextMenu, { target, x: 10, y: 10 })

describe('the pivot context menu', () => {
  it('opens in body where nothing is provided', async () => {
    view = mount(defineComponent({ render: menu }), { attachTo: document.body, global: { provide: { i18n } } })
    await flushPromises()

    expect(document.querySelector('.pivotContextMenu')!.parentElement).toBe(document.body)
  })

  it('opens inside the element an embedding page provides', async () => {
    const Embedding = defineComponent({
      setup() {
        const host = ref<HTMLElement | null>(null)
        provideTeleportTarget(host)
        return () => h('dialog', { open: true }, [h('div', { ref: host, class: 'host' }), menu()])
      },
    })
    view = mount(Embedding, { attachTo: document.body, global: { provide: { i18n } } })
    await flushPromises()

    const opened = document.querySelector('.pivotContextMenu')!
    expect(opened.parentElement!.classList.contains('host')).toBe(true)
    expect(opened.closest('dialog')).not.toBeNull()
    /* The tokens of widget-tokens.css apply wherever it lands. */
    expect(opened.classList.contains('daanse-widget')).toBe(true)
    expect(opened.querySelectorAll('[role="menuitem"]')).toHaveLength(2)
  })
})
