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

// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import DQueryDetails, {
  type QueryDefaultsView,
  type QueryDetailsView,
  type QueryDimensionView,
  type QueryHierarchyView,
} from '../DQueryDetails.vue'

const STATEMENT = 'SELECT {[Measures].[Umlaufvolumen]} ON COLUMNS, [Wertpapierart].Members ON ROWS FROM [Schulden]'

const hierarchy = (name: string, dimension: string, more: Partial<QueryHierarchyView> = {}): QueryHierarchyView => ({
  hierarchy: `[${dimension}].[${name}]`,
  caption: dimension === name ? name : `${dimension} · ${name}`,
  hierarchyCaption: name,
  dimension: `[${dimension}]`,
  dimensionCaption: dimension,
  place: 'default',
  ...more,
})

const measures = hierarchy('Measures', 'Measures', { hierarchy: '[Measures]', place: 'columns' })
const art = hierarchy('Wertpapierart', 'Wertpapierart', { place: 'rows', instead: 'Alle Bundeswertpapiere' })
const stand = hierarchy('Stand', 'Veröffentlichung', {
  member: 'Aktueller Stand',
  memberUniqueName: '[Veröffentlichung].[Stand].&[aktuell]',
  levelNumber: 0,
  isAll: false,
  description: 'Welcher Stand der Veröffentlichung',
})
const jahr = hierarchy('Jahr', 'Zeit', { member: 'Alle Jahre', isAll: true, levelNumber: 0 })
const kalender = hierarchy('Kalender', 'Zeit', { member: 'Alle Jahre', isAll: true, levelNumber: 0, userHierarchy: true })

const dimension = (caption: string, kind: QueryDimensionView['kind'], hierarchies: QueryHierarchyView[], shown?: QueryHierarchyView): QueryDimensionView => ({
  dimension: `[${caption}]`,
  caption,
  description: `Die Dimension ${caption}`,
  kind,
  ...(shown ? { shown } : {}),
  hierarchies,
})

/** A cube of a few dimensions, and of as many as the table is for. */
function defaultsOf(extraOpen = 0): QueryDefaultsView {
  const open = Array.from({ length: extraOpen }, (_, i) => {
    const all = hierarchy(`D${i}`, `D${i}`, { member: `Alle D${i}`, isAll: true, levelNumber: 0 })
    return dimension(`D${i}`, 'open', [all])
  })
  return {
    explicit: [measures, art],
    implicit: [stand, jahr, kalender],
    dimensions: [
      dimension('Measures', 'explicit', [measures], measures),
      dimension('Wertpapierart', 'explicit', [art], art),
      dimension('Veröffentlichung', 'implicit', [stand], stand),
      dimension('Zeit', 'open', [kalender, jahr]),
      ...open,
    ],
    serverDescription: 'Daanse auf data.example',
    catalogDescription: 'Die Bundesschulden',
    cubeDescription: 'Schulden nach Art und Laufzeit',
  }
}

function details(overrides: Partial<QueryDetailsView> = {}): QueryDetailsView {
  return {
    language: 'MDX',
    statement: STATEMENT,
    server: 'https://data.example',
    connection: 'Bund',
    catalog: 'bund',
    cube: 'Schulden',
    explicit: [
      { hierarchy: '[Measures]', caption: 'Measures', place: 'columns' },
      { hierarchy: '[Wertpapierart]', caption: 'Wertpapierart', place: 'rows' },
    ],
    ...overrides,
  }
}

function mounted(list: QueryDetailsView[], props: Record<string, unknown> = {}) {
  const wrapper = mount(DQueryDetails, {
    props: {
      details: list,
      open: false,
      'onUpdate:open': (value: boolean) => wrapper.setProps({ open: value }),
      ...props,
    },
  })
  return wrapper
}

const chips = (wrapper: ReturnType<typeof mounted>, row: number) =>
  wrapper.findAll('.qd__row')[row]!.findAll('.qd__chip').map(chip => chip.text())

describe('DQueryDetails', () => {
  it('is folded at first and asks nothing', () => {
    const load = vi.fn(async () => defaultsOf())
    const wrapper = mounted([details({ defaults: load })])
    expect(wrapper.text()).toContain('Show query details')
    expect(wrapper.find('pre').exists()).toBe(false)
    expect(load).not.toHaveBeenCalled()
  })

  it('opened, shows the statement, where it ran and what the answer placed', async () => {
    const wrapper = mounted([details()])
    await wrapper.find('button').trigger('click')
    expect(wrapper.find('pre').text()).toBe(STATEMENT)
    expect(wrapper.text()).toContain('https://data.example')
    expect(chips(wrapper, 0)).toEqual(['Measures: on columns', 'Wertpapierart: on rows'])
    // Nothing to ask: no line of implicit members at all.
    expect(wrapper.text()).not.toContain('Implicitly used')
  })

  it('asks the cube once, and shows a few dimensions as chips: one each, those that filter marked', async () => {
    let answer!: (value: QueryDefaultsView) => void
    const load = vi.fn(() => new Promise<QueryDefaultsView>(resolve => (answer = resolve)))
    const wrapper = mounted([details({ defaults: load })])
    await wrapper.find('button').trigger('click')
    expect(wrapper.text()).toContain('Asking the cube')
    answer(defaultsOf())
    await flushPromises()

    expect(chips(wrapper, 0)).toEqual(['Measures: on columns', 'Wertpapierart: on rows (instead of Alle Bundeswertpapiere)'])
    expect(chips(wrapper, 1)).toEqual(['Veröffentlichung · Stand: Aktueller Stand'])
    expect(wrapper.find('.qd__row--implicit .qd__chip').classes()).toContain('qd__chip--filters')
    // Zeit is at All: counted, not shown.
    expect(wrapper.find('.qd__more').text()).toBe('+1 dimensions at All')
    expect(wrapper.find('.qd__table').exists()).toBe(false)

    await wrapper.find('.qd__toggle').trigger('click')
    await wrapper.find('.qd__toggle').trigger('click')
    await flushPromises()
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('lists the dimensions at All on request', async () => {
    const wrapper = mounted([details({ defaults: defaultsOf() })], { open: true })
    await flushPromises()
    await wrapper.find('.qd__more').trigger('click')
    expect(chips(wrapper, 1)).toEqual(['Veröffentlichung · Stand: Aktueller Stand', 'Zeit: Alle Jahre'])
    expect(wrapper.find('.qd__more').text()).toBe('hide those at All')
  })

  it('shows a cube of many dimensions as a table, each opening onto its hierarchies', async () => {
    const wrapper = mounted([details({ defaults: defaultsOf(8) })], { open: true })
    await flushPromises()
    const table = wrapper.find('.qd__table')
    expect(table.exists()).toBe(true)
    expect(table.findAll('th').map(th => th.text())).toEqual(['', 'Kind', 'Dimension', 'Hierarchy', 'Member'])
    const rows = () => table.findAll('tbody tr').map(tr => tr.findAll('td').slice(1).map(td => td.text()))
    expect(rows()).toEqual([
      ['explicit', 'Measures', 'Measures', 'on columns'],
      ['explicit', 'Wertpapierart', 'Wertpapierart', 'on rows (instead of Alle Bundeswertpapiere)'],
      ['implicit', 'Veröffentlichung', 'Stand', 'Aktueller Stand'],
    ])

    await wrapper.find('.qd__more').trigger('click')
    expect(rows()).toHaveLength(3 + 9)
    const zeit = table.findAll('tr.qd__dimension').find(tr => tr.text().includes('Zeit'))!
    expect(zeit.text()).toContain('1 of 2')
    await zeit.find('.qd__caret-button').trigger('click')
    expect(table.findAll('tr.qd__hierarchy').map(tr => tr.findAll('td').slice(1).map(td => td.text()))).toEqual([
      ['at All', '', 'Kalender', 'Alle Jahre'],
      ['at All', '', 'Jahr', 'Alle Jahre'],
    ])
  })

  it('shows what a subselect restricts, and a WHERE member a measure went without, marked', async () => {
    const restricted = hierarchy('Laufzeit', 'Laufzeit', { place: 'subselect' })
    const land = hierarchy('Land', 'Land', { place: 'where', member: 'Bayern', notApplied: ['Umlaufvolumen'] })
    const unknown = hierarchy('Emittent', 'Emittent', { place: 'where', member: 'Bund', notApplied: [] })
    const base = defaultsOf()
    const loaded = {
      ...base,
      explicit: [measures, art, restricted, land, unknown],
      dimensions: [
        ...base.dimensions!.slice(0, 2),
        ...[restricted, land, unknown].map(h => dimension(h.caption, 'explicit', [h], h)),
        ...base.dimensions!.slice(2),
      ],
    }
    const wrapper = mounted([details({ defaults: loaded, subselects: ['{[Laufzeit].[kurz]} ON 0'] })], { open: true })
    await flushPromises()

    expect(chips(wrapper, 0)).toEqual([
      'Measures: on columns',
      'Wertpapierart: on rows (instead of Alle Bundeswertpapiere)',
      'Laufzeit: restricted by a subselect',
      'Land: Bayern, not applied to Umlaufvolumen',
      'Emittent: Bund, not applied to every measure',
    ])
    expect(wrapper.findAll('.qd__chip--unapplied').map(chip => chip.text())).toEqual([
      'Land: Bayern, not applied to Umlaufvolumen',
      'Emittent: Bund, not applied to every measure',
    ])
    const subselect = wrapper.findAll('.qd__row').find(row => row.text().startsWith('Restricted by a subselect:'))!
    expect(subselect.find('code').text()).toBe('{[Laufzeit].[kurz]} ON 0')
  })

  it('shows every hierarchy of a dimension the statement names, in chips and in the table', async () => {
    const year = hierarchy('Jahr', 'Zeit', { place: 'where', member: '2025' })
    const week = hierarchy('Woche', 'Zeit', { place: 'where', member: 'KW 10' })
    const month = hierarchy('Monat', 'Zeit', { member: 'Alle Monate', isAll: true })
    const defaults = { explicit: [year, week], implicit: [month], dimensions: [dimension('Zeit', 'explicit', [week, year, month], year)] }
    const details = { language: 'MDX', statement: STATEMENT, explicit: [year, week], defaults }
    const wrapper = mount(DQueryDetails, { props: { details: [details], open: true } })
    await flushPromises()
    expect(wrapper.text()).toContain('2025')
    expect(wrapper.text()).toContain('KW 10')
    expect(wrapper.text()).not.toContain('Alle Monate')

    await wrapper.findAll('.qd__layout')[1]!.trigger('click')
    expect(wrapper.findAll('tbody tr').map(row => row.text())).toEqual([expect.stringContaining('2025'), expect.stringContaining('KW 10')])
    // Opened, the dimension lists them all itself.
    await wrapper.find('.qd__caret-button').trigger('click')
    expect(wrapper.findAll('tbody tr').filter(row => row.text().includes('KW 10'))).toHaveLength(1)
  })

  it('lets either layout be chosen by hand', async () => {
    const wrapper = mounted([details({ defaults: defaultsOf(8) })], { open: true })
    await flushPromises()
    const [asChips] = wrapper.findAll('.qd__layout')
    await asChips!.trigger('click')
    expect(wrapper.find('.qd__table').exists()).toBe(false)
    expect(chips(wrapper, 1)).toEqual(['Veröffentlichung · Stand: Aktueller Stand'])
  })

  it('says on hovering what the cube says a name is, and what a member is', async () => {
    const wrapper = mounted([details({ defaults: defaultsOf(8) })], { open: true })
    await flushPromises()
    const row = wrapper.findAll('tr.qd__dimension')[2]!
    const [, , dimensionCell, hierarchyCell, memberCell] = row.findAll('td')
    expect(dimensionCell!.attributes('title')).toBe('Die Dimension Veröffentlichung')
    expect(hierarchyCell!.attributes('title')).toBe('Welcher Stand der Veröffentlichung\n[Veröffentlichung].[Stand]')
    expect(memberCell!.attributes('title')).toContain('[Veröffentlichung].[Stand].&[aktuell]')
    expect(memberCell!.attributes('title')).toContain('it filters the numbers')

    const described = wrapper.findAll('.qd__where dd').map(dd => dd.attributes('title'))
    expect(described).toEqual(['Connection: Bund\nDaanse auf data.example', 'Die Bundesschulden', 'Schulden nach Art und Laufzeit'])
  })

  it('says when the cube could not be asked', async () => {
    const wrapper = mounted([details({ defaults: async () => Promise.reject(new Error('offline')) })], { open: true })
    await flushPromises()
    expect(wrapper.text()).toContain('The cube could not be asked: offline')
  })

  it('asks again for a new statement', async () => {
    const load = vi.fn(async () => defaultsOf())
    const wrapper = mounted([details({ defaults: load })], { open: true })
    await flushPromises()
    const next = vi.fn(async () => defaultsOf())
    await wrapper.setProps({ details: [details({ statement: `${STATEMENT} WHERE [X].[1]`, defaults: next })] })
    await flushPromises()
    expect(next).toHaveBeenCalledTimes(1)
  })

  it('shows one section per statement', async () => {
    const wrapper = mounted([details(), details({ statement: 'SELECT 2' })], { open: true })
    expect(wrapper.findAll('pre').map(pre => pre.text())).toEqual([STATEMENT, 'SELECT 2'])
  })

  it('speaks the language of a translator an ancestor provides', async () => {
    const translator = {
      t: (key: string) => (key === 'controls:QueryDetails.show' ? 'Abfragedetails anzeigen' : key),
      exists: (key: string) => key === 'controls:QueryDetails.show',
    }
    const Host = defineComponent({
      provide: { i18n: translator },
      render: () => h(DQueryDetails, { details: [details()] }),
    })
    const wrapper = mount(Host)
    expect(wrapper.text()).toContain('Abfragedetails anzeigen')
  })
})
