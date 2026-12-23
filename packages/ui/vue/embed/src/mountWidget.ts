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

/*
 * The same widget for a page without Vue of its own:
 *
 *   const handle = mountWidget(element, { kind: 'pivot', data, settings, locale: 'de' })
 *   handle.update({ data })   // a new answer: drawn again, not mounted again
 *   handle.unmount()
 */

import { createApp, h, shallowReactive } from 'vue'
import DaanseWidget from './DaanseWidget.vue'
import type { QueryDetails } from 'org.eclipse.daanse.board.app.lib.core'
import type { WidgetKind } from './kinds'
import type { PlainSettings } from './settings'
import type { RequestEvent } from './source'

export interface WidgetOptions {
  kind: WidgetKind
  data?: unknown
  settings?: PlainSettings
  locale?: string
  /** The cube the data is from: what a pivot table writes back to (UPDATE CUBE). */
  cube?: string
  /** Where the data came from; see the query prop of DaanseWidget. */
  query?: QueryDetails | QueryDetails[]
  /** Whether those details are shown under the widget. */
  showQueryDetails?: boolean
}

/** What the widget asks of the page and announces to it. */
export interface WidgetHandlers {
  onExpand?(params: unknown): void
  onCollapse?(params: unknown): void
  onDrilldown?(params: unknown): void
  onDrillup?(params: unknown): void
  onRequest?(event: RequestEvent): void
  onEvent?(name: string, payload: unknown): void
  /** The widget changed its own settings; they are kept for the next update as well. */
  onSettingsChange?(settings: PlainSettings): void
  onError?(error: unknown): void
}

export interface WidgetHandle {
  /** New data, settings or language for the widget that is there. */
  update(changes: Partial<Omit<WidgetOptions, 'kind'>>): void
  unmount(): void
}

export function mountWidget(element: Element, options: WidgetOptions & WidgetHandlers): WidgetHandle {
  const { kind, data = null, settings = {}, locale, cube, query, showQueryDetails = false, onSettingsChange, ...handlers } = options
  /*
   * Shallow: the page's data and settings go to the widget as they are.
   * A deep proxy around them would reach into the model the widget builds.
   */
  const state = shallowReactive({ data, settings, locale, cube, query, showQueryDetails }) as {
    data: unknown
    settings: PlainSettings
    locale?: string
    cube?: string
    query?: QueryDetails | QueryDetails[]
    showQueryDetails: boolean
  }
  const app = createApp({
    render: () =>
      h(DaanseWidget, {
        kind,
        data: state.data,
        settings: state.settings,
        ...(state.locale ? { locale: state.locale } : {}),
        ...(state.cube ? { cube: state.cube } : {}),
        query: state.query,
        showQueryDetails: state.showQueryDetails,
        ...handlers,
        'onUpdate:settings': (next: PlainSettings) => {
          state.settings = next
          onSettingsChange?.(next)
        },
      }),
  })
  app.mount(element)
  return {
    update(changes) {
      if ('data' in changes) state.data = changes.data
      if (changes.settings) state.settings = changes.settings
      if (changes.locale) state.locale = changes.locale
      if (changes.cube) state.cube = changes.cube
      if ('query' in changes) state.query = changes.query
      if (changes.showQueryDetails !== undefined) state.showQueryDetails = changes.showQueryDetails
    },
    unmount() {
      app.unmount()
    },
  }
}
