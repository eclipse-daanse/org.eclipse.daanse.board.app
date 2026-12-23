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

import { describe, expect, it, vi } from 'vitest'
import { ChartComposer, chartFrames, seriesColor } from './index'

describe('ChartComposer', () => {
  it('charts the values as they are, without touching the table', async () => {
    const table = {
      headers: ['Caption', 'Unit Sales'],
      items: [
        { Caption: 'Drink', 'Unit Sales': '24597' },
        { Caption: 'Food', 'Unit Sales': '191940' },
      ],
      rows: [],
    }
    const source = { getData: async () => table, subscribe() {} }
    const repository = { getDatasource: () => source } as any
    const composer = new ChartComposer(repository)
    composer.init({
      uid: 'chart',
      name: 'chart',
      type: 'chart',
      connectedDatasources: ['source'],
      composeBy: 'Caption',
      labelColumn: 'Caption',
      usedSets: ['Unit Sales'],
    } as any)

    const chart = await composer.getData('ChartData')
    expect(chart.labels).toEqual(['Drink', 'Food'])
    expect(chart.datasets[0].data).toEqual([24597, 191940])
    expect(table.items[0]['Unit Sales']).toBe('24597')
  })

  it('gives every series a colour of its own', async () => {
    const table = {
      headers: ['Caption', 'Unit Sales', 'Store Sales', 'Store Cost'],
      items: [{ Caption: 'Drink', 'Unit Sales': '1', 'Store Sales': '2', 'Store Cost': '3' }],
      rows: [],
    }
    const source = { getData: async () => table, subscribe() {} }
    const composer = new ChartComposer({ getDatasource: () => source } as any)
    composer.init({
      uid: 'chart',
      name: 'chart',
      type: 'chart',
      connectedDatasources: ['source'],
      composeBy: 'Caption',
      labelColumn: 'Caption',
      usedSets: ['Unit Sales', 'Store Sales', 'Store Cost'],
    } as any)

    const chart = await composer.getData('ChartData')
    const colours = chart.datasets.map((dataset: any) => dataset.backgroundColor)
    expect(new Set(colours).size).toBe(3)
    expect(colours[0]).toBe(seriesColor(0))
    expect(seriesColor(10)).toBe(seriesColor(0))
  })

  it('hands out a period per quarter when the source names the quarters as time', async () => {
    const member = (caption: string, level: string) => ({ Caption: caption, UName: `[${caption}]`, LName: level })
    const captions = ['Drink - Q1', 'Food - Q1', 'Drink - Q2']
    const table = {
      headers: ['Caption', 'Unit Sales'],
      items: captions.map((caption, index) => ({ Caption: caption, 'Unit Sales': String(index + 1) })),
      rows: [],
      rowProperties: Object.fromEntries(
        captions.map((caption) => {
          const [family, quarter] = caption.split(' - ')
          return [caption, [member(family, '[Product].[Family]'), member(quarter, '[Time].[Quarter]')]]
        }),
      ),
      timeLevels: ['[Time].[Quarter]'],
    }
    const source = { getData: async () => table, subscribe() {} }
    const composer = new ChartComposer({ getDatasource: () => source } as any)
    composer.init({
      uid: 'chart',
      name: 'chart',
      type: 'chart',
      connectedDatasources: ['source'],
      composeBy: 'Caption',
      labelColumn: 'Caption',
      usedSets: ['Unit Sales'],
    } as any)

    const chart = await composer.getData('ChartData')
    expect(chart.frames.map((frame: any) => frame.label)).toEqual(['Q1', 'Q2'])
    expect(chart.frames[0].labels).toEqual(['Drink', 'Food'])
    expect(chart.frames[0].datasets[0].data).toEqual([1, 2])
    // Food sold nothing in Q2: a gap where its bar stood, the bars keeping their places.
    expect(chart.frames[1].datasets[0].data).toEqual([3, null])
  })

  it('tells two periods of the same caption apart by their members, as two years have a Q1 each', () => {
    const member = (caption: string, unique: string, level: string) => ({ Caption: caption, UName: unique, LName: level })
    const rows: [string, string, string][] = [
      ['Drink', '[Time].[1997].[Q1]', '1'],
      ['Drink', '[Time].[1998].[Q1]', ''],
    ]
    const items = rows.map(([family, quarter, value]) => ({ Caption: `${family} - ${quarter}`, 'Unit Sales': value }))
    const rowProperties = Object.fromEntries(
      rows.map(([family, quarter]) => [`${family} - ${quarter}`, [member(family, `[Product].[${family}]`, '[Product].[Family]'), member('Q1', quarter, '[Time].[Quarter]')]]),
    )
    const frames = chartFrames({ items, rowProperties, timeLevels: ['[Time].[Quarter]'] }, 'Caption')!
    expect(frames.map((frame) => frame.label)).toEqual(['1997 › Q1', '1998 › Q1'])
    expect(frames[0].items[0]?.['Unit Sales']).toBe('1')
  })

  it('has no periods where time is all a row holds, or where nothing is named time', () => {
    const quarter = (caption: string) => ({ Caption: caption, LName: '[Time].[Quarter]' })
    const items = [{ Caption: 'Q1' }, { Caption: 'Q2' }]
    expect(chartFrames({ items, rowProperties: { Q1: quarter('Q1'), Q2: quarter('Q2') }, timeLevels: ['[Time].[Quarter]'] }, 'Caption')).toBeNull()
    expect(chartFrames({ items, rowProperties: { Q1: quarter('Q1'), Q2: quarter('Q2') } }, 'Caption')).toBeNull()
  })

  it('names what a configuration lacks, compose-by among it', () => {
    const complete = {
      connectedDatasources: ['source'],
      composeBy: 'Caption',
      labelColumn: 'Caption',
      usedSets: ['Unit Sales'],
    } as any

    expect(ChartComposer.missingConfiguration(complete)).toEqual([])
    expect(ChartComposer.validateConfiguration(complete)).toBe(true)

    const withoutComposeBy = { ...complete, composeBy: '' }
    expect(ChartComposer.missingConfiguration(withoutComposeBy)).toEqual(['composeBy'])
    expect(ChartComposer.validateConfiguration(withoutComposeBy)).toBe(false)

    expect(ChartComposer.missingConfiguration({} as any)).toEqual([...ChartComposer.requiredConfiguration])
  })
})

describe('ChartComposer query details', () => {
  const details = (statement: string) => ({ language: 'MDX', statement, explicit: [] })

  function describing(statement: string) {
    let current = [details(statement)]
    const listeners = new Set<() => void>()
    return {
      getData: async () => null,
      subscribe() {},
      queryLanguages: () => ['MDX'],
      queryDetails: () => current,
      onQueryDetails: (listener: () => void) => {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
      ran(next: string) {
        current = [details(next)]
        listeners.forEach(listener => listener())
      },
    }
  }

  function composed(sources: Record<string, unknown>) {
    const composer = new ChartComposer({ getDatasource: (id: string) => sources[id] } as any)
    composer.init({
      uid: 'chart',
      name: 'chart',
      type: 'chart',
      connectedDatasources: Object.keys(sources),
      composeBy: 'Caption',
      labelColumn: 'Caption',
      usedSets: [],
    } as any)
    return composer
  }

  it('are those of the sources it reads from', () => {
    const plain = { getData: async () => null, subscribe() {} }
    const composer = composed({ a: describing('SELECT 1'), b: plain, c: describing('SELECT 3') })
    expect(composer.queryDetails().map(d => d.statement)).toEqual(['SELECT 1', 'SELECT 3'])
  })

  it('change when a source runs again', () => {
    const source = describing('SELECT 1')
    const composer = composed({ a: source })
    const listener = vi.fn()
    const stop = composer.onQueryDetails(listener)
    source.ran('SELECT 2')
    expect(listener).toHaveBeenCalledTimes(1)
    expect(composer.queryDetails()[0]!.statement).toBe('SELECT 2')
    stop()
    source.ran('SELECT 3')
    expect(listener).toHaveBeenCalledTimes(1)
  })
})
