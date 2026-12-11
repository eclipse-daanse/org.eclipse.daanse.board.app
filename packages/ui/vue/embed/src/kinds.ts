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
 * The widgets a page can embed, and what each needs: the shape of data it
 * reads, how its plain settings become its model, and the language packs it
 * draws with. A widget's package is loaded when the first widget of its
 * kind is - a page with only pivot tables never loads Chart.js or Vega.
 */

import 'reflect-metadata'
import type { Component } from 'vue'
import { EPackageRegistry } from '@emfts/core'
import { EventsPackage } from 'org.eclipse.daanse.board.app.lib.api.events'
import type { EClass, EObject } from '@emfts/core'
import { CommonTranslations } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import { ControlsTranslations } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { declaredOnly, modelFrom, type PlainSettings } from './settings'
import type { LanguagePack } from './translations'

export type WidgetKind = 'chart' | 'vega' | 'pivot'

/** What the data of a kind has to be: what the widget asks its source for. */
export const SHAPES: Record<WidgetKind, 'ChartData' | 'DataTable' | 'PivotTable'> = {
  chart: 'ChartData',
  vega: 'DataTable',
  pivot: 'PivotTable',
}

export interface LoadedKind {
  component: Component
  settings(plain: PlainSettings | undefined): unknown
  languages: LanguagePack[]
}

const SHARED_LANGUAGES = (): LanguagePack[] => [new CommonTranslations(), new ControlsTranslations()]

const LOADERS: Record<WidgetKind, () => Promise<LoadedKind>> = {
  async chart() {
    const chart = await import('org.eclipse.daanse.board.app.ui.vue.widget.chart')
    return {
      component: chart.ChartWidget,
      settings: plain => modelFrom(plain, () => new chart.ChartSettingsImpl() as unknown as EObject),
      languages: [new chart.ChartTranslations(), ...SHARED_LANGUAGES()],
    }
  },
  async vega() {
    const vega = await import('org.eclipse.daanse.board.app.ui.vue.widget.vega')
    const eClass = (new vega.VegaWidgetSettingsImpl() as unknown as EObject).eClass()
    return {
      component: vega.VegaWidget,
      // The widget makes its settings into its model itself, migrations included.
      settings: plain => vega.modelledSettings(declaredOnly(plain, eClass)),
      languages: [new vega.VegaTranslations(), ...SHARED_LANGUAGES()],
    }
  },
  async pivot() {
    const [pivot, xmla] = await Promise.all([
      import('org.eclipse.daanse.board.app.ui.vue.widget.table.pivot'),
      import('org.eclipse.daanse.board.app.ui.vue.common.xmla'),
    ])
    const eClass = pivot.PivotTablePackage.eINSTANCE.getEClassifier('PivotTable') as unknown as EClass
    return {
      component: pivot.PivotTableWidget,
      settings: plain => pivot.modelledSettings(declaredOnly(plain, eClass)),
      languages: [new pivot.TablePivotTranslations(), new xmla.XmlaTranslations(), ...SHARED_LANGUAGES()],
    }
  },
}

const loaded = new Map<WidgetKind, Promise<LoadedKind>>()

let prepared = false
/*
 * As the board's bundles do on load: the events model first, which the
 * widgets' settings models refer to. reflect-metadata, imported above,
 * gives the widgets' event decorators the Reflect API they use.
 */
function prepare(): void {
  if (prepared) return
  EPackageRegistry.INSTANCE.registerPackage(EventsPackage.eINSTANCE)
  prepared = true
}

/** The kind, loaded once for the page. */
export function loadKind(kind: WidgetKind): Promise<LoadedKind> {
  const loader = LOADERS[kind]
  if (!loader) return Promise.reject(new Error(`Unknown widget kind "${kind}": chart, vega or pivot`))
  prepare()
  let pending = loaded.get(kind)
  if (!pending) {
    pending = loader()
    loaded.set(kind, pending)
  }
  return pending
}
