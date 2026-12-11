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

import { EVENT_ACTIONS_REGISTRY_ID, EVENT_REGISTRY_ID } from 'org.eclipse.daanse.board.app.lib.api.events'
import { component, inject, activate, deactivate } from '@eclipse-daanse/tsm'
import Icon from './assets/pivot_table.svg'
import PivotTableWidget from './PivotTableWidget.vue'
import PivotTableWidgetSettings from './PivotTableWidgetSettings.vue'
import { PivotTableEvents } from './events/PivotTableEvents'
import { PivotTableInterfaceImpl } from './gen/PivotTableInterfaceImpl'
import { PivotTablePackage } from './gen/PivotTablePackage'
import ecoreModelContent from '../model/model.ecore?raw'
import type { EventRegistry, EventActionsRegistry } from 'org.eclipse.daanse.board.app.lib.api.events'
import { WIDGET_SERVICE_ID, type WidgetProvider } from 'org.eclipse.daanse.board.app.lib.api.widget'

interface IPivotTable {
  rows: any[][]
  columns: any[][]
  cells: any[][]
  tableState: any
}

/*
 * Touching eINSTANCE is what builds the EPackage: until then the class
 * literals are null, and a generated instance cannot say what it is -
 * eClass() returns null, so the action interface registered below fails
 * the moment anything asks it for a feature. EMF expects the package to
 * register itself when its code is loaded, and for a bundle that moment
 * is here.
 */
void PivotTablePackage.eINSTANCE

const WIDGET_TYPE = 'PivotTableWidget'

/**
 * Declared component: the loader registers it under WIDGET_SERVICE_ID, the
 * WidgetRepository tracks it into the palette, unloading withdraws it.
 */
@component({
  service: [WIDGET_SERVICE_ID],
  properties: { 'widget.type': WIDGET_TYPE },
})
export class PivotTableWidgetProvider implements WidgetProvider {
  readonly type = WIDGET_TYPE
  readonly component = PivotTableWidget
  readonly settingsComponent = PivotTableWidgetSettings
  readonly reads = ['PivotTable']
  readonly icon = Icon
  readonly name = 'PivotTable'
  readonly nameKey = 'tablePivot:Widget.name'

  constructor(
    @inject(EVENT_REGISTRY_ID) private readonly events: EventRegistry,
    @inject(EVENT_ACTIONS_REGISTRY_ID) private readonly actions: EventActionsRegistry,
  ) {}

  @activate()
  register(): void {
    this.events.registerWidget(WIDGET_TYPE, PivotTableEvents)
    this.actions.registerWidgetType(WIDGET_TYPE, PivotTableInterfaceImpl, 'widget')
  }

  @deactivate()
  unregister(): void {
    this.events.unregisterWidget(WIDGET_TYPE)
    this.actions.unregisterWidgetType(WIDGET_TYPE)
  }
}

export { PivotTableWidget, PivotTableWidgetSettings }
export type { IPivotTable }

/* Its texts - collected by lib.i18next, see src/i18n. */
export { TablePivotTranslations } from './i18n'
// For a page that shows the widget without the board: its model, and plain settings made into it.
export { PivotTablePackage }
export { modelledSettings } from './settings'
