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

// @vitest-environment node

/*
 * The chart widget pre-rendered on a server, as a static site generator
 * (VitePress) does with a page that embeds it: no window, no document, no
 * stylesheet of the board. Importing the package and rendering the widget
 * must not reach for any of them - a ReferenceError there fails the build
 * of the embedding page.
 */

import { describe, expect, it, vi } from 'vitest'
import { createSSRApp, h, markRaw } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { EVENT_ACTIONS_REGISTRY } from 'org.eclipse.daanse.board.app.lib.api.events'
import { identifiers } from 'org.eclipse.daanse.board.app.lib.core'

/* The variable repository's injection key, as lib.api.variable makes it. */
const VARIABLES = Symbol.for('VariableRepository')

/* The page's route; an embedding page has none of the board's. */
vi.mock('vue-router', () => ({ useRoute: () => ({ params: {} }) }))

/* Data at hand, as a page that pre-renders it would have: the chart itself is rendered, not only its frame. */
vi.mock('org.eclipse.daanse.board.app.ui.vue.composables', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>
  return {
    ...actual,
    useDatasourceRepository: (_id: unknown, _type: string, data: { value: unknown }) => {
      data.value = { labels: ['a', 'b'], datasets: [{ label: 'x', data: [1, 2] }] }
      return { data, update: () => {} }
    },
  }
})

describe('the chart widget on the server', () => {
  it('has no document to look for', () => {
    expect(typeof window).toBe('undefined')
    expect(typeof document).toBe('undefined')
  })

  it('imports its package and renders without a browser', async () => {
    await import('../index')
    const { default: ChartWidget } = await import('../ChartWidget.vue')
    const { ChartSettingsImpl } = await import('../gen/ChartSettingsImpl')
    const { ChartsettingsPackage } = await import('../gen/ChartsettingsPackage')
    void ChartsettingsPackage.eINSTANCE

    const app = createSSRApp({
      render: () => h(ChartWidget, { datasourceId: 'ds', configv: markRaw(new ChartSettingsImpl()) }),
    })
    app.provide(EVENT_ACTIONS_REGISTRY, { registerInstance() {}, unregisterInstance() {} } as never)
    app.provide(VARIABLES, { getVariable: () => null, getVariables: () => [] })
    app.provide(identifiers.TINY_EMITTER as unknown as symbol, { on() {}, off() {}, emit() {} })

    const html = await renderToString(app)

    expect(html).toContain('class="w-full h-full daanse-widget"')
    expect(html).toContain('<canvas')
  })
})
