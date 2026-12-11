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

import { component, inject, activate, deactivate } from '@eclipse-daanse/tsm'
import { EVENT_REGISTRY_ID, type EventRegistry } from 'org.eclipse.daanse.board.app.lib.api.events'
import { WIDGET_SERVICE_ID, type WidgetProvider } from 'org.eclipse.daanse.board.app.lib.api.widget'
import Icon from './assets/cube.svg'
import CubeWidget from './CubeWidget.vue'
import { CubeWidgetEvents } from './events/CubeWidgetEvents'
import { CubeSettingsImpl } from './gen/CubeSettingsImpl'
import { CubewidgetPackage } from './gen/CubewidgetPackage'
/* The form for these settings, written as a model beside the Ecore. */
import cubeSettingsFormXmi from '../model/ui.xmi?raw'

/*
 * Building the EPackage on load: until it exists the class literals are
 * null, an instance cannot say what it is, and nothing can render it from
 * the model.
 */
void CubewidgetPackage.eINSTANCE

const WIDGET_TYPE = 'CubeWidget'

/**
 * Declared component: the loader registers it under WIDGET_SERVICE_ID, the
 * WidgetRepository tracks it into the palette, unloading withdraws it.
 */
@component({
  service: [WIDGET_SERVICE_ID],
  properties: { 'widget.type': WIDGET_TYPE },
})
export class CubeWidgetProvider implements WidgetProvider {
  readonly type = WIDGET_TYPE
  readonly component = CubeWidget
  readonly reads = ['Cellset']
  readonly icon = Icon
  readonly name = 'Cube'
  readonly nameKey = 'tableCube:Widget.name'

  /*
   * The settings form, as a model. The layout is not in it: it is chosen
   * on the cube itself and stored as the viewer leaves it.
   */
  readonly settingsForm = {
    xmi: cubeSettingsFormXmi,
    uri: '/cube-settings.ui.xmi',
    ePackage: () => CubewidgetPackage.eINSTANCE,
    create: () => new CubeSettingsImpl(),
  }

  constructor(@inject(EVENT_REGISTRY_ID) private readonly events: EventRegistry) {}

  @activate()
  register(): void {
    this.events.registerWidget(WIDGET_TYPE, CubeWidgetEvents)
  }

  @deactivate()
  unregister(): void {
    this.events.unregisterWidget(WIDGET_TYPE)
  }
}

export { CubeWidget, CubeSettingsImpl, CubewidgetPackage, cubeSettingsFormXmi }

/* Its texts - collected by lib.i18next, see src/i18n. */
export { TableCubeTranslations } from './i18n'
