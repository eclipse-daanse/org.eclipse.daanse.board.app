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
 * The pivot widget pre-rendered on a server, as a static site generator
 * (VitePress) does with a page that embeds it: no window, no document, no
 * body to teleport to. Importing the package - with common/xmla and the
 * controls it draws with - and rendering the widget with its table, its
 * navigator and the map's popover must not reach for any of them; a
 * ReferenceError there fails the build of the embedding page.
 */

import { describe, expect, it, vi } from 'vitest'
import { createSSRApp, h, markRaw } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { identifiers } from 'org.eclipse.daanse.board.app.lib.core'
import { pivotSlice, slicesOf } from 'org.eclipse.daanse.board.app.lib.datasource.xmla'
import { i18n, metadata, salesCellset } from '../navigation/testing'
import { EventsPackage } from '../../../../../../../lib/api/events/src/gen/EventsPackage'
import { ComposablesPackage } from 'org.eclipse.daanse.board.app.ui.vue.composables'

// As the bundles do on load: the packages the widget's model builds on.
void EventsPackage.eINSTANCE
void ComposablesPackage.eINSTANCE

/* The variable repository's injection key, as lib.api.variable makes it. */
const VARIABLES = Symbol.for('VariableRepository')

const params = { rows: [{}], columns: [{}], measures: [], properties: [], showRowsProperties: false, showColumnsProperties: false }

/*
 * The answer at hand, as a page that pre-renders it would have it: the
 * table is rendered, not only the frame around it. What XmlaStore.getData
 * answers for a query with pages and chapters.
 */
vi.mock('org.eclipse.daanse.board.app.ui.vue.composables', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>
  return {
    ...actual,
    useDatasourceRepository: (_id: unknown, _type: string, data: { value: unknown }) => {
      const cellset = salesCellset()
      data.value = {
        ...pivotSlice(cellset, slicesOf(cellset)[0], params),
        cellset,
        sliceParams: params,
        axisMetadata: metadata,
        tableState: { rowsExpandedMembers: [], columnsExpandedMembers: [] },
      }
      return {
        data,
        update: () => {},
        callEvent: () => {},
        loading: { value: false },
        error: { value: null },
        getDatasourceInstance: () => undefined,
      }
    },
  }
})

async function render(settings: Record<string, unknown>) {
  const { default: PivotTableWidget } = await import('../PivotTableWidget.vue')
  const { PivotTablePackage } = await import('../gen/PivotTablePackage')
  void PivotTablePackage.eINSTANCE

  const app = createSSRApp({
    render: () => h(PivotTableWidget, { datasourceId: 'ds', id: 'pivot-ssr', configv: markRaw(settings) as never }),
  })
  app.provide('i18n', i18n)
  app.provide(VARIABLES, { getVariable: () => null, getVariables: () => [] })
  app.provide(identifiers.TINY_EMITTER as unknown as symbol, { on() {}, off() {}, emit() {} })
  return renderToString(app)
}

describe('the pivot widget on the server', () => {
  it('has no document to look for', () => {
    expect(typeof window).toBe('undefined')
    expect(typeof document).toBe('undefined')
  })

  it('imports its package and what it draws with without a browser', async () => {
    await import('../index')
    await import('org.eclipse.daanse.board.app.ui.vue.common.xmla')
    await import('org.eclipse.daanse.board.app.ui.vue.controls')
  })

  it('renders its table and the navigator around it', async () => {
    const html = await render({})

    expect(html).toContain('daanse-widget')
    expect(html).toContain('navigator')
    expect(html).toContain('pivotTable_container')
  })

  it('renders the matrix, whose popover has no body to go to', async () => {
    const html = await render({ mode: 'matrix' })

    expect(html).toContain('class="matrix')
    expect(html).toContain('Standard')
  })
})
