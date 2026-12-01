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

/* The generated package first: it reaches the factory, the factory every
  class, and the compare settings extend VisualSettingsImpl. Entered from the
  base class instead, the chain reaches the compare settings while their base
  is not yet initialised - the order the control widgets need too. */
import './gen/VisualwidgetsPackage'
import { EVENT_ACTIONS_REGISTRY_ID, EVENT_REGISTRY_ID } from 'org.eclipse.daanse.board.app.lib.api.events'
import type { EventActionsRegistry, EventRegistry } from 'org.eclipse.daanse.board.app.lib.api.events'
import { component, inject, activate, deactivate } from '@eclipse-daanse/tsm'
import { WIDGET_SERVICE_ID, type WidgetProvider } from 'org.eclipse.daanse.board.app.lib.api.widget'
import { defineComponent, h, type Component } from 'vue'
import VisualWidget from './VisualWidget.vue'
import Icon from './assets/visual.svg'
import PartsIcon from './assets/parts.svg'
import FlowsIcon from './assets/flows.svg'
import TimeIcon from './assets/time.svg'
import SpreadIcon from './assets/spread.svg'
import CompareIcon from './assets/compare.svg'
import { VisualWidgetEvents } from './events/VisualWidgetEvents'
import { VisualWidgetInterface } from './api/VisualWidgetInterface'
import { VisualSettingsImpl } from './gen/VisualSettingsImpl'
import { VisualCompareSettingsImpl } from './gen/VisualCompareSettingsImpl'
import { VisualwidgetsPackage } from './gen/VisualwidgetsPackage'
import { VisualKind } from './gen/VisualKind'
/* The forms for these settings, written as models beside the Ecore: every kind, and each family's. */
import visualSettingsFormXmi from '../model/ui.xmi?raw'
import spaceFormXmi from '../model/ui-space.xmi?raw'
import partsFormXmi from '../model/ui-parts.xmi?raw'
import flowsFormXmi from '../model/ui-flows.xmi?raw'
import timeFormXmi from '../model/ui-time.xmi?raw'
import spreadFormXmi from '../model/ui-spread.xmi?raw'
import compareFormXmi from '../model/ui-compare.xmi?raw'
/* The Ecore itself, for the sentences the generator drops. */
import settingsEcore from '../model/model.ecore?raw'

/*
 * Building the EPackage on load: until it exists the class literals are
 * null, an instance cannot say what it is, and nothing can render it from
 * the model.
 */
void VisualwidgetsPackage.eINSTANCE

/**
 * The palette's entries for the visual widget.
 *
 * The kinds fall into families that are read alike and asked for alike -
 * charts in a box that turns, parts of a whole, flows, time along its own
 * axis, change and spread - and each family is a widget of its own in the
 * palette, with a form that offers only its kinds. They share one
 * component and one model: a family is which kinds are offered, what a new
 * one starts as, and its name and icon - nothing a board stores differs.
 *
 * The widget of every kind stays as it was, so that boards made with it
 * still open; a family's widget can be switched to another family's kind
 * only by its board file, never by its form.
 *
 * One entry is not a family of kinds but a way of looking at any of them:
 * the widget that compares puts two parts of the table against each other,
 * drawn as any kind or written out as a table. Its settings are the visual
 * widget's and a few more (VisualCompareSettings).
 */
interface Family {
  type: string
  name: string
  nameKey: string
  icon: string
  form: string
  uri: string
  /** What a new one is drawn as. */
  kind: VisualKind
  /** Whether it compares two parts of the table, rather than drawing it whole. */
  compare?: boolean
}

const FAMILIES = {
  all: { type: 'VisualWidget', name: 'Visual chart', nameKey: 'visual:Widget.name', icon: Icon, form: visualSettingsFormXmi, uri: '/visual-settings.ui.xmi', kind: VisualKind.BARS3D },
  space: { type: 'VisualSpaceWidget', name: '3D chart', nameKey: 'visual:Widget.space', icon: Icon, form: spaceFormXmi, uri: '/visual-space-settings.ui.xmi', kind: VisualKind.BARS3D },
  parts: { type: 'VisualPartsWidget', name: 'Parts of a whole', nameKey: 'visual:Widget.parts', icon: PartsIcon, form: partsFormXmi, uri: '/visual-parts-settings.ui.xmi', kind: VisualKind.TREEMAP },
  flows: { type: 'VisualFlowsWidget', name: 'Flows', nameKey: 'visual:Widget.flows', icon: FlowsIcon, form: flowsFormXmi, uri: '/visual-flows-settings.ui.xmi', kind: VisualKind.SANKEY },
  time: { type: 'VisualTimeWidget', name: 'Time chart', nameKey: 'visual:Widget.time', icon: TimeIcon, form: timeFormXmi, uri: '/visual-time-settings.ui.xmi', kind: VisualKind.CANDLESTICK },
  spread: { type: 'VisualSpreadWidget', name: 'Change and spread', nameKey: 'visual:Widget.spread', icon: SpreadIcon, form: spreadFormXmi, uri: '/visual-spread-settings.ui.xmi', kind: VisualKind.WATERFALL },
  compare: { type: 'VisualCompareWidget', name: 'Compare', nameKey: 'visual:Widget.compare', icon: CompareIcon, form: compareFormXmi, uri: '/visual-compare-settings.ui.xmi', kind: VisualKind.BAR, compare: true },
} satisfies Record<string, Family>

/**
 * The component a family's widget is drawn by: the visual widget, told
 * which type it is, so that what it raises on the board is named after it -
 * widget:VisualFlowsWidget:click - and its actions are found under it.
 */
function componentOf(family: Family) {
  if (family.type === 'VisualWidget') return VisualWidget
  return defineComponent({
    name: family.type,
    inheritAttrs: false,
    setup(_, { attrs }) {
      // The attributes the board hands a widget - its source, its id, its settings and their update - pass through as they are.
      return () => h(VisualWidget as Component, { ...attrs, widgetType: family.type, startKind: family.kind, compare: !!family.compare })
    },
  })
}

/** What every entry has in common: everything but its family, which each hands in. */
abstract class VisualFamilyProvider implements WidgetProvider {
  readonly type: string
  readonly name: string
  readonly nameKey: string
  readonly icon: string
  readonly settingsForm: WidgetProvider['settingsForm']
  /* A column of labels and columns of numbers - what XMLA, CSV, SQL and REST sources all answer. */
  readonly reads = ['DataTable']
  readonly component: unknown

  constructor(
    family: Family,
    private readonly events: EventRegistry,
    private readonly actions: EventActionsRegistry,
  ) {
    this.type = family.type
    this.name = family.name
    this.nameKey = family.nameKey
    this.icon = family.icon
    /*
     * No hand-written form: the model covers all of it. The names of the
     * kinds and palettes are put together in the form's optionLabel.
     * i18n-keys: visual:Options.*
     */
    this.settingsForm = {
      xmi: family.form,
      ecore: settingsEcore,
      uri: family.uri,
      ePackage: () => VisualwidgetsPackage.eINSTANCE,
      create: () => {
        const settings = family.compare ? new VisualCompareSettingsImpl() : new VisualSettingsImpl()
        settings.kind = family.kind
        return settings
      },
    }
    this.component = componentOf(family)
  }

  protected start(): void {
    this.events.registerWidget(this.type, VisualWidgetEvents)
    this.actions.registerWidgetType(this.type, VisualWidgetInterface, 'widget')
  }

  protected stop(): void {
    this.events.unregisterWidget(this.type)
    this.actions.unregisterWidgetType(this.type)
  }
}

/*
 * One component per entry, each declared on its own: the loader registers
 * it under WIDGET_SERVICE_ID, the WidgetRepository tracks that into the
 * palette, and unloading the bundle withdraws it.
 */

/** Every kind, as the visual widget always was. */
@component({ service: [WIDGET_SERVICE_ID], properties: { 'widget.type': FAMILIES.all.type } })
export class VisualWidgetProvider extends VisualFamilyProvider {
  constructor(@inject(EVENT_REGISTRY_ID) events: EventRegistry, @inject(EVENT_ACTIONS_REGISTRY_ID) actions: EventActionsRegistry) {
    super(FAMILIES.all, events, actions)
  }
  @activate()
  register(): void {
    this.start()
  }
  @deactivate()
  unregister(): void {
    this.stop()
  }
}

/** Bars, a surface, points and cells in a box that turns. */
@component({ service: [WIDGET_SERVICE_ID], properties: { 'widget.type': FAMILIES.space.type } })
export class VisualSpaceWidgetProvider extends VisualFamilyProvider {
  constructor(@inject(EVENT_REGISTRY_ID) events: EventRegistry, @inject(EVENT_ACTIONS_REGISTRY_ID) actions: EventActionsRegistry) {
    super(FAMILIES.space, events, actions)
  }
  @activate()
  register(): void {
    this.start()
  }
  @deactivate()
  unregister(): void {
    this.stop()
  }
}

/** Rings and tiles: a whole and its parts. */
@component({ service: [WIDGET_SERVICE_ID], properties: { 'widget.type': FAMILIES.parts.type } })
export class VisualPartsWidgetProvider extends VisualFamilyProvider {
  constructor(@inject(EVENT_REGISTRY_ID) events: EventRegistry, @inject(EVENT_ACTIONS_REGISTRY_ID) actions: EventActionsRegistry) {
    super(FAMILIES.parts, events, actions)
  }
  @activate()
  register(): void {
    this.start()
  }
  @deactivate()
  unregister(): void {
    this.stop()
  }
}

/** Sankey, chord and flows in layers: what goes from one thing to another. */
@component({ service: [WIDGET_SERVICE_ID], properties: { 'widget.type': FAMILIES.flows.type } })
export class VisualFlowsWidgetProvider extends VisualFamilyProvider {
  constructor(@inject(EVENT_REGISTRY_ID) events: EventRegistry, @inject(EVENT_ACTIONS_REGISTRY_ID) actions: EventActionsRegistry) {
    super(FAMILIES.flows, events, actions)
  }
  @activate()
  register(): void {
    this.start()
  }
  @deactivate()
  unregister(): void {
    this.stop()
  }
}

/** The race, the calendar, the stream and the candlestick: time along their own axis. */
@component({ service: [WIDGET_SERVICE_ID], properties: { 'widget.type': FAMILIES.time.type } })
export class VisualTimeWidgetProvider extends VisualFamilyProvider {
  constructor(@inject(EVENT_REGISTRY_ID) events: EventRegistry, @inject(EVENT_ACTIONS_REGISTRY_ID) actions: EventActionsRegistry) {
    super(FAMILIES.time, events, actions)
  }
  @activate()
  register(): void {
    this.start()
  }
  @deactivate()
  unregister(): void {
    this.stop()
  }
}

/** The waterfall and the box plot: how values change and spread. */
@component({ service: [WIDGET_SERVICE_ID], properties: { 'widget.type': FAMILIES.spread.type } })
export class VisualSpreadWidgetProvider extends VisualFamilyProvider {
  constructor(@inject(EVENT_REGISTRY_ID) events: EventRegistry, @inject(EVENT_ACTIONS_REGISTRY_ID) actions: EventActionsRegistry) {
    super(FAMILIES.spread, events, actions)
  }
  @activate()
  register(): void {
    this.start()
  }
  @deactivate()
  unregister(): void {
    this.stop()
  }
}

/** Two parts of a table against each other: two periods, or two members, side by side and with their difference. */
@component({ service: [WIDGET_SERVICE_ID], properties: { 'widget.type': FAMILIES.compare.type } })
export class VisualCompareWidgetProvider extends VisualFamilyProvider {
  constructor(@inject(EVENT_REGISTRY_ID) events: EventRegistry, @inject(EVENT_ACTIONS_REGISTRY_ID) actions: EventActionsRegistry) {
    super(FAMILIES.compare, events, actions)
  }
  @activate()
  register(): void {
    this.start()
  }
  @deactivate()
  unregister(): void {
    this.stop()
  }
}

export { VisualWidget, FAMILIES as VISUAL_FAMILIES }
export { VisualSettingsImpl, VisualCompareSettingsImpl, VisualwidgetsPackage, visualSettingsFormXmi }
export type { VisualSettings } from './gen/VisualSettings'
export type { VisualCompareSettings } from './gen/VisualCompareSettings'
export { draw, type Look, type Drawing } from './drawing'

/* Its texts - collected by lib.i18next, see src/i18n. */
export { VisualTranslations } from './i18n'
