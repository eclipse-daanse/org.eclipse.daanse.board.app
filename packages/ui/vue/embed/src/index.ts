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

/**
 * The board's chart, Vega and pivot widgets on a page of your own.
 *
 * The page runs its statements itself and gives a widget the answer in the
 * shape it reads - lib.xmla.answer turns an XMLA answer into each - with
 * its settings as plain JSON. Colours and fonts follow the CSS custom
 * properties of ui.vue.controls/src/widget-tokens.css, set on .daanse-widget.
 */

export { default as DaanseWidget } from './DaanseWidget.vue'
export { mountWidget, type WidgetOptions, type WidgetHandlers, type WidgetHandle } from './mountWidget'
export { SHAPES, loadKind, type WidgetKind } from './kinds'
export { declaredOnly, modelFrom, type PlainSettings } from './settings'
export { StaticSource, type RequestEvent, type WidgetRequest } from './source'
