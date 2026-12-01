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
 * ********************************************************************/

/*
 * The visual widget in the palette: one entry per family of kinds, each
 * offering its own kinds and starting as one of them, and the entry of
 * every kind that boards made before still open with.
 */

import { describe, expect, it, vi } from 'vitest'
import {
  VisualCompareWidgetProvider,
  VisualFlowsWidgetProvider,
  VisualPartsWidgetProvider,
  VisualSpaceWidgetProvider,
  VisualSpreadWidgetProvider,
  VisualTimeWidgetProvider,
  VisualWidgetProvider,
} from '../index'
import { KINDS, PLAIN, kindOf } from '../drawing'
import { VisualKind } from '../gen/VisualKind'
import { VisualCompareSettingsImpl } from '../gen/VisualCompareSettingsImpl'

vi.mock('vue-router', () => ({ useRoute: () => ({ params: {} }) }))

const events = { registerWidget: vi.fn(), unregisterWidget: vi.fn() }
const actions = { registerWidgetType: vi.fn(), unregisterWidgetType: vi.fn() }
const make = <T>(Provider: new (events: never, actions: never) => T) => new Provider(events as never, actions as never)

/**
 * The kinds a form offers, from its kind select: the literals of the enum,
 * which is what a board stores and what the select shows as chosen.
 */
function offered(xmi: string): string[] {
  const select = xmi.slice(xmi.indexOf('name="kind"'), xmi.indexOf('</fields>', xmi.indexOf('name="kind"')))
  return [...select.matchAll(/<values>([^<]+)<\/values>/g)].map((match) => match[1])
}

const FAMILIES = [
  { Provider: VisualSpaceWidgetProvider, type: 'VisualSpaceWidget', kinds: ['BARS3D', 'SURFACE', 'SCATTER3D', 'CUBE'], starts: 'BARS3D' },
  { Provider: VisualPartsWidgetProvider, type: 'VisualPartsWidget', kinds: ['SUNBURST', 'TREEMAP'], starts: 'TREEMAP' },
  { Provider: VisualFlowsWidgetProvider, type: 'VisualFlowsWidget', kinds: ['SANKEY', 'CHORD', 'SANKEY3D'], starts: 'SANKEY' },
  { Provider: VisualTimeWidgetProvider, type: 'VisualTimeWidget', kinds: ['RACE', 'CALENDAR', 'STREAM', 'CANDLESTICK'], starts: 'CANDLESTICK' },
  { Provider: VisualSpreadWidgetProvider, type: 'VisualSpreadWidget', kinds: ['WATERFALL', 'BOXPLOT'], starts: 'WATERFALL' },
]

describe('the families of the visual widget', () => {
  it.each(FAMILIES)('$type offers its own kinds and starts as one of them', ({ Provider, type, kinds, starts }) => {
    const provider = make(Provider)
    expect(provider.type).toBe(type)
    expect(offered(provider.settingsForm!.xmi)).toEqual(kinds.map((kind) => kind.toLowerCase()))
    expect(String((provider.settingsForm!.create() as { kind?: unknown }).kind)).toBe(starts)
    expect(provider.nameKey).toBe(`visual:Widget.${type.replace(/^Visual|Widget$/g, '').toLowerCase()}`)
  })

  it('shares every kind out among the families, each to one - but the plain charts, which the board has a chart of its own for', () => {
    const shared = FAMILIES.flatMap((family) => family.kinds).map((kind) => kindOf(kind))
    expect([...shared].sort()).toEqual(KINDS.filter((kind) => !PLAIN.has(kind)).sort())
    expect(new Set(shared).size).toBe(shared.length)
  })

  it('keeps the widget of every kind for the boards made with it', () => {
    const provider = make(VisualWidgetProvider)
    expect(provider.type).toBe('VisualWidget')
    expect(offered(provider.settingsForm!.xmi)).toEqual([...KINDS])
  })

  it('compares two parts of a table drawn as any kind, with settings of its own', () => {
    const provider = make(VisualCompareWidgetProvider)
    expect(provider.type).toBe('VisualCompareWidget')
    expect(provider.nameKey).toBe('visual:Widget.compare')
    expect(offered(provider.settingsForm!.xmi)).toEqual([...KINDS])
    const fresh = provider.settingsForm!.create() as VisualCompareSettingsImpl
    expect(fresh).toBeInstanceOf(VisualCompareSettingsImpl)
    expect(String(fresh.kind)).toBe('BAR')
    // Neither played nor repeated: the form does not ask.
    expect(provider.settingsForm!.xmi).not.toContain('name="repeatBy"')
    expect(provider.settingsForm!.xmi).not.toContain('name="timeline"')
  })

  it('registers its events and actions under its own type', () => {
    const provider = make(VisualFlowsWidgetProvider)
    provider.register()
    expect(events.registerWidget).toHaveBeenCalledWith('VisualFlowsWidget', expect.anything())
    expect(actions.registerWidgetType).toHaveBeenCalledWith('VisualFlowsWidget', expect.anything(), 'widget')
    provider.unregister()
    expect(events.unregisterWidget).toHaveBeenCalledWith('VisualFlowsWidget')
  })

  it('draws with a component named after its type', () => {
    expect((make(VisualTimeWidgetProvider).component as { name?: string }).name).toBe('VisualTimeWidget')
  })

  it('knows a drawing for every kind the model has, and no other', () => {
    const modelled: string[] = Object.values(VisualKind)
    expect(modelled.map((kind) => kindOf(kind)).sort()).toEqual([...KINDS].sort())
  })
})
