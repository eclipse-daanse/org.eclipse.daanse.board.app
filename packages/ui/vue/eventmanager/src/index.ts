/*********************************************************************
 * Copyright (c) 2025 Contributors to the Eclipse Foundation.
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

import EventManagerUI from './components/EventManagerUI.vue'
import WidgetEventsTab from './components/WidgetEventsTab.vue'
import type { ActivationContext } from 'org.eclipse.daanse.board.app.lib.core'
import { NAVIGATION_REGISTRY_ID, type NavigationRegistry } from 'org.eclipse.daanse.board.app.lib.api.navigation'
import { NavigationItem } from 'org.eclipse.daanse.board.app.lib.api.navigation'
import { ROUTE_REGISTRY_ID, type RouteRegistry } from 'org.eclipse.daanse.board.app.lib.api.route'
import {
  WIDGET_SETTINGS_TAB_SERVICE_ID,
  type WidgetSettingsTab,
} from 'org.eclipse.daanse.board.app.lib.api.widget'
import { EVENT_REGISTRY_ID, type EventRegistry } from 'org.eclipse.daanse.board.app.lib.api.events'
import { RouteDefinition } from 'org.eclipse.daanse.board.app.lib.api.route'

const ROUTE_NAME = 'events'
const NAV_ID = 'events'

/*
 * Vorher stand beides auf Modulebene, jeweils in try/catch: fehlte eine der
 * Registries, verschwand der Event-Manager still aus Navigation und Router.
 * Als Modul ist die Bedingung deklariert statt abgefangen - fehlt eine
 * Registry, bricht die Aktivierung mit Grund ab.
 */
export function activate({ services }: ActivationContext) {
  const routeRegistry = services.getRequired<RouteRegistry>(ROUTE_REGISTRY_ID)
  const eventRoute = new RouteDefinition()
  eventRoute.path = '/events'
  eventRoute.name = ROUTE_NAME
  eventRoute.component = EventManagerUI
  routeRegistry.registerRoute(eventRoute)

  /*
   * And the same thing in a widget's settings, where the question is
   * about one widget rather than all of them.
   *
   * Offered only where the widget raises events at all: on one that
   * raises none the tab would open on an empty list and a dialog with
   * nothing to choose from.
   */
  const events = services.getRequired<EventRegistry>(EVENT_REGISTRY_ID)
  const tab: WidgetSettingsTab = {
    id: 'events',
    label: 'eventmanager:Tab.events',
    component: WidgetEventsTab,
    order: 50,
    /*
     * Asked of the registry rather than matched here: it keys its events
     * by `${widgetType}:${type}` and already answers this question.
     *
     * Re-asked only when a registration changes or the open widget is of
     * another kind - so a widget bundle that starts while the overlay is
     * open shows its tab the next time the overlay is opened, not at once.
     */
    appliesTo: (widgetType: string) => events.getWidgetEvents(widgetType).length > 0,
  }
  services.register(WIDGET_SETTINGS_TAB_SERVICE_ID, tab)

  const navRegistry = services.getRequired<NavigationRegistry>(NAVIGATION_REGISTRY_ID)
  const eventManagerNav = new NavigationItem()
  eventManagerNav.id = NAV_ID
  eventManagerNav.label = 'eventmanager:Nav.label'
  eventManagerNav.description = 'eventmanager:Nav.description'
  eventManagerNav.icon = 'event'
  eventManagerNav.route = '/events'
  eventManagerNav.routeName = ROUTE_NAME
  eventManagerNav.order = 15
  eventManagerNav.visible = true
  navRegistry.registerNavigationItem(eventManagerNav)
}

export function deactivate({ services }: ActivationContext) {
  services.unregister(WIDGET_SETTINGS_TAB_SERVICE_ID)
  services.getRequired<RouteRegistry>(ROUTE_REGISTRY_ID).unregisterRoute(ROUTE_NAME)
  services
    .getRequired<NavigationRegistry>(NAVIGATION_REGISTRY_ID)
    .unregisterNavigationItem(NAV_ID)
}

export { EventManagerUI, WidgetEventsTab }

/* For the editor an action provider brings (#1617): one argument, as the dialog shows it. */
export { default as ActionArgument } from './components/ActionArgument.vue'

/* Its texts - collected by lib.i18next, see src/i18n. */
export { EventmanagerTranslations } from './i18n'
