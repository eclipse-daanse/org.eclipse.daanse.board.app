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
 * Two servers, as they answer:
 *
 * - eMondrian (demo.emondrian.com, FoodMart, Sales): its slicer holds only
 *   the WHERE clause, and the cube's [Time] has no All member - it stands
 *   at 1997, a default that filters, which nothing in the statement says.
 * - Analysis Services (a public Adventure Works): its slicer holds every
 *   hierarchy on no axis, 173 of them, with Germany in the WHERE clause
 *   carried over to the customer geography (auto-exists).
 */
import { describe, expect, it, vi } from 'vitest'
import type { QueryDefaults } from 'org.eclipse.daanse.board.app.lib.core'
import {
  answeredHierarchies,
  cubeOf,
  defaultMembersOf,
  defaultMembersStatement,
  dimensionOf,
  hierarchyLabel,
  isWhereSet,
  memberNamed,
  resolveDefaults,
  subselectsOf,
  whereClauseOf,
  xmlaQueryDetails,
  type CubeContext,
  type CubeHierarchy,
  type CubeMeasureGroupDimension,
} from './details'
import type { Cellset } from './Cellset'
import { readCellset } from './transform'
import foodmartHierarchies from './__tests__/fixtures/foodmart-hierarchies.json'
import foodmartDimensions from './__tests__/fixtures/foodmart-dimensions.json'
import awHierarchies from './__tests__/fixtures/aw-hierarchies.json'
import awDimensions from './__tests__/fixtures/aw-dimensions.json'
import defaultsAnswer from './__tests__/fixtures/foodmart-defaults.xml?raw'
import noWhereAnswer from './__tests__/fixtures/foodmart-no-where.xml?raw'
import whereAnswer from './__tests__/fixtures/foodmart-where.xml?raw'
import awAnswer from './__tests__/fixtures/aw-slicer.xml?raw'

const NO_WHERE = 'SELECT {[Measures].[Unit Sales]} ON COLUMNS, [Product].[Product Family].Members ON ROWS FROM [Sales]'
const WHERE = `${NO_WHERE} WHERE ([Time].[1997].[Q1])`
const AW =
  'SELECT {[Measures].[Internet Sales Amount]} ON COLUMNS, [Date].[Calendar].[Calendar Year].Members ON ROWS ' +
  'FROM [Adventure Works] WHERE ([Customer].[Country].&[Germany])'

const foodmart: CubeContext = {
  hierarchies: foodmartHierarchies as CubeHierarchy[],
  dimensions: foodmartDimensions,
  cubeDescription: 'FoodMart Schema - Sales Cube',
}
const adventureWorks: CubeContext = { hierarchies: awHierarchies as CubeHierarchy[], dimensions: awDimensions }
const visibleIn = (context: CubeContext) => context.hierarchies.filter(h => h.HIERARCHY_IS_VISIBLE !== 'false')

describe('reading names', () => {
  it('reads dimension and hierarchy off a unique name, once where they are the same', () => {
    expect(hierarchyLabel('[Zeit].[Kalender]')).toBe('Zeit · Kalender')
    expect(hierarchyLabel('[Time.Weekly]')).toBe('Time · Weekly')
    expect(hierarchyLabel('[Wertpapierart].[Wertpapierart]')).toBe('Wertpapierart')
    expect(dimensionOf('[Date].[Calendar]')).toBe('[Date]')
    expect(dimensionOf('[Time.Weekly]')).toBe('[Time]')
    expect(dimensionOf('[Gender]')).toBe('[Gender]')
  })

  it('finds the statement’s own WHERE clause, not a subselect’s, nor a name that holds the word', () => {
    expect(whereClauseOf(WHERE)).toBe(' ([Time].[1997].[Q1])')
    expect(whereClauseOf(NO_WHERE)).toBe('')
    expect(whereClauseOf('SELECT {} ON 0 FROM (SELECT [A].[x] ON 0 FROM [C] WHERE [B].[y])')).toBe('')
    expect(whereClauseOf('SELECT [Somewhere].[Where] ON 0 FROM [C] where [D].[z]')).toBe(' [D].[z]')
    expect(whereClauseOf('SELECT [A]]WHERE].[b] ON 0 FROM [C]')).toBe('')
  })
})

describe('what an answer alone tells', () => {
  it('places the hierarchies of each axis', () => {
    const { explicit, implicit } = answeredHierarchies(readCellset(noWhereAnswer)!, NO_WHERE)
    expect(explicit.map(h => [h.hierarchy, h.place])).toEqual([
      ['[Measures]', 'columns'],
      ['[Product]', 'rows'],
    ])
    expect(implicit).toEqual([])
  })

  it('takes a slicer member as the WHERE clause’s where the clause names its hierarchy', () => {
    const { explicit } = answeredHierarchies(readCellset(whereAnswer)!, WHERE)
    expect(explicit.find(h => h.place === 'where')).toMatchObject({
      hierarchy: '[Time]',
      member: 'Q1',
      memberUniqueName: '[Time].[1997].[Q1]',
      levelNumber: 1,
    })
  })

  it('takes every other slicer member as filled in by the server - all of them, from Analysis Services', () => {
    const { explicit, implicit } = answeredHierarchies(readCellset(awAnswer)!, AW)
    expect(explicit.map(h => [h.hierarchy, h.place, h.member])).toEqual([
      ['[Measures]', 'columns', undefined],
      ['[Date].[Calendar]', 'rows', undefined],
      ['[Customer].[Country]', 'where', 'Germany'],
    ])
    expect(implicit.length).toBeGreaterThan(150)
    // Auto-exists: the country in the WHERE clause moved the geography with it.
    expect(implicit.find(h => h.hierarchy === '[Customer].[Customer Geography]')).toMatchObject({
      member: 'Germany',
      levelNumber: 1,
      place: 'default',
    })
  })
})

describe('the statement of default members', () => {
  it('selects the tuple of the default members from the cube', () => {
    expect(defaultMembersStatement('Sales', ['[Time]', '[Gender]'])).toBe(
      'SELECT {([Time].DefaultMember, [Gender].DefaultMember)} ON COLUMNS FROM [Sales]',
    )
    expect(defaultMembersStatement('A]B', ['[X]'])).toContain('FROM [A]]B]')
    expect(defaultMembersStatement('Sales', [])).toBeNull()
  })

  it('has its answer read into one member per hierarchy', () => {
    const members = defaultMembersOf(defaultsAnswer)
    expect(members.size).toBe(foodmartHierarchies.length)
    expect(members.get('[Time]')).toMatchObject({ caption: '1997', uniqueName: '[Time].[1997]', levelNumber: 0 })
  })
})

describe('the whole picture, eMondrian', () => {
  const answered = answeredHierarchies(readCellset(noWhereAnswer)!, NO_WHERE)
  const resolved = resolveDefaults(answered, foodmart, defaultMembersOf(defaultsAnswer))

  it('lists every visible hierarchy the statement leaves to the server', () => {
    const names = resolved.implicit.map(h => h.hierarchy)
    expect(names).not.toContain('[Product]')
    expect(names).not.toContain('[Measures]')
    expect(names).not.toContain('[Product.Product Id]')
    expect(resolved.implicit).toHaveLength(visibleIn(foodmart).length - 2)
  })

  it('says a member of a hierarchy without an All member filters, and puts it first', () => {
    expect(resolved.implicit[0]).toMatchObject({ hierarchy: '[Time]', member: '1997', isAll: false, levelNumber: 0 })
    expect(resolved.implicit.find(h => h.hierarchy === '[Gender]')).toMatchObject({ member: 'All Gender', isAll: true })
  })

  it('captions and describes each hierarchy, apart and together', () => {
    expect(resolved.implicit.find(h => h.hierarchy === '[Time.Day]')).toMatchObject({
      caption: 'Time · Day',
      hierarchyCaption: 'Day',
      dimension: '[Time]',
      dimensionCaption: 'Time',
      description: 'Sales Cube - Time.Day Hierarchy',
      userHierarchy: false,
    })
    expect(resolved.implicit.find(h => h.hierarchy === '[Time]')?.userHierarchy).toBe(true)
    expect(resolved.cubeDescription).toBe('FoodMart Schema - Sales Cube')
  })

  it('names the default each of the statement’s own hierarchies stands in for', () => {
    expect(resolved.explicit.find(h => h.hierarchy === '[Product]')).toMatchObject({ caption: 'Product', instead: 'All Products' })
    expect(resolved.explicit.find(h => h.hierarchy === '[Measures]')).not.toHaveProperty('instead')
  })

  it('reads the cube a dimension at a time', () => {
    const byName = new Map(resolved.dimensions!.map(d => [d.caption, d]))
    expect(byName.get('Time')).toMatchObject({ kind: 'implicit', description: 'Sales Cube - Time Dimension' })
    expect(byName.get('Time')!.shown).toMatchObject({ hierarchy: '[Time]', member: '1997' })
    expect(byName.get('Product')).toMatchObject({ kind: 'explicit', shown: { hierarchy: '[Product]', place: 'rows' } })
    expect(byName.get('Gender')).toMatchObject({ kind: 'open' })
    expect(byName.get('Gender')).not.toHaveProperty('shown')
    expect(resolved.dimensions!.map(d => d.caption)).toEqual(foodmartDimensions.map(d => d.DIMENSION_CAPTION))
  })

  it('leaves the default measure to the server only where the statement names none', () => {
    const noMeasure = { ...answered, explicit: answered.explicit.filter(h => h.hierarchy !== '[Measures]') }
    const without = resolveDefaults(noMeasure, foodmart, defaultMembersOf(defaultsAnswer))
    expect(without.implicit.find(h => h.hierarchy === '[Measures]')).toMatchObject({ member: 'Unit Sales', isAll: false })
    expect(without.dimensions!.find(d => d.dimension === '[Measures]')).toMatchObject({ kind: 'implicit' })
  })

  it('reads a caption off the unique name when the default members could not be asked', () => {
    const offline = resolveDefaults(answered, foodmart)
    expect(offline.implicit[0]).toMatchObject({ hierarchy: '[Time]', member: '1997', isAll: false })
  })

  it('leaves out a hierarchy the cube hides', () => {
    const hidden = foodmart.hierarchies.map(h => (h.HIERARCHY_UNIQUE_NAME === '[Gender]' ? { ...h, HIERARCHY_IS_VISIBLE: 'false' } : h))
    expect(resolveDefaults(answered, { hierarchies: hidden }).implicit.some(h => h.hierarchy === '[Gender]')).toBe(false)
  })

  it('takes a hierarchy of a WHERE set as the statement’s, though no slicer holds it', () => {
    const statement = `${NO_WHERE} WHERE {[Gender].[F], [Gender].[M]}`
    const fromSet = resolveDefaults(answeredHierarchies(readCellset(noWhereAnswer)!, statement), foodmart)
    expect(fromSet.explicit.find(h => h.hierarchy === '[Gender]')).toMatchObject({ place: 'where' })
    expect(fromSet.explicit.find(h => h.hierarchy === '[Gender]')).not.toHaveProperty('member')
    expect(fromSet.implicit.some(h => h.hierarchy === '[Gender]')).toBe(false)
    expect(fromSet.dimensions!.find(d => d.dimension === '[Gender]')).toMatchObject({ kind: 'explicit' })
  })
})

describe('the whole picture, Analysis Services', () => {
  const answered = answeredHierarchies(readCellset(awAnswer)!, AW)
  const resolved = resolveDefaults(answered, adventureWorks)
  const dimension = (caption: string) => resolved.dimensions!.find(d => d.caption === caption)!

  it('shows a dimension the WHERE clause names by the hierarchy it names', () => {
    expect(dimension('Customer')).toMatchObject({ kind: 'explicit', shown: { hierarchy: '[Customer].[Country]', member: 'Germany' } })
    // The geography it moved is there too, a level below its top.
    expect(dimension('Customer').hierarchies.find(h => h.hierarchy === '[Customer].[Customer Geography]')).toMatchObject({
      member: 'Germany',
      isAll: false,
    })
  })

  it('shows a dimension on an axis by that axis', () => {
    expect(dimension('Date')).toMatchObject({ kind: 'explicit', shown: { hierarchy: '[Date].[Calendar]', place: 'rows' } })
  })

  it('leaves a dimension at its All members open', () => {
    expect(dimension('Product')).toMatchObject({ kind: 'open' })
    const open = resolved.dimensions!.filter(d => d.kind === 'open')
    expect(open.length).toBeGreaterThan(5)
    expect(open.every(d => d.hierarchies.every(h => h.isAll === true))).toBe(true)
  })

  it('counts the measures as named when one is on an axis', () => {
    expect(resolved.implicit.some(h => h.hierarchy === '[Measures]')).toBe(false)
  })
})

describe('a dimension nobody named', () => {
  it('is shown by its deepest member, a user hierarchy before an attribute one', () => {
    const hierarchies: CubeHierarchy[] = [
      { HIERARCHY_UNIQUE_NAME: '[Date].[Year]', DIMENSION_UNIQUE_NAME: '[Date]', ALL_MEMBER: '[Date].[Year].[All]', HIERARCHY_ORIGIN: '2' },
      { HIERARCHY_UNIQUE_NAME: '[Date].[Calendar]', DIMENSION_UNIQUE_NAME: '[Date]', ALL_MEMBER: '[Date].[Calendar].[All]', HIERARCHY_ORIGIN: '1' },
      { HIERARCHY_UNIQUE_NAME: '[Date].[Fiscal]', DIMENSION_UNIQUE_NAME: '[Date]', ALL_MEMBER: '[Date].[Fiscal].[All]', HIERARCHY_ORIGIN: '1' },
    ]
    const member = (hierarchy: string, uniqueName: string, caption: string, levelNumber: number) => ({
      hierarchy,
      caption: hierarchy,
      place: 'default' as const,
      member: caption,
      memberUniqueName: uniqueName,
      levelNumber,
    })
    const answered = {
      explicit: [],
      implicit: [
        member('[Date].[Year]', '[Date].[Year].&[2025]', '2025', 1),
        member('[Date].[Calendar]', '[Date].[Calendar].[Year].&[2025]', '2025', 1),
        member('[Date].[Fiscal]', '[Date].[Fiscal].[All]', 'All', 0),
      ],
      where: '',
    }
    const [date] = resolveDefaults(answered, { hierarchies }).dimensions!
    expect(date).toMatchObject({ kind: 'implicit', shown: { hierarchy: '[Date].[Calendar]', member: '2025' } })
  })
})

describe('xmlaQueryDetails', () => {
  it('tells where and what ran, and the axes, without asking anything', () => {
    const details = xmlaQueryDetails(noWhereAnswer, {
      statement: NO_WHERE,
      server: 'https://demo.emondrian.com/xmla',
      connection: 'FoodMart demo',
      catalog: 'FoodMart',
      cube: 'Sales',
    })
    expect(details).toMatchObject({
      language: 'MDX',
      statement: NO_WHERE,
      server: 'https://demo.emondrian.com/xmla',
      connection: 'FoodMart demo',
      catalog: 'FoodMart',
    })
    expect(details.explicit).toHaveLength(2)
    expect(details.defaults).toBeUndefined()
  })

  it('asks the cube once, when first opened, and for the default members only of what the slicer left out', async () => {
    const source = {
      context: vi.fn(async () => foodmart),
      execute: vi.fn(async (_statement: string) => defaultsAnswer),
    }
    const details = xmlaQueryDetails(whereAnswer, { statement: WHERE, cube: 'Sales', source })
    expect(source.context).not.toHaveBeenCalled()

    const load = details.defaults as () => Promise<QueryDefaults>
    const [first, second] = await Promise.all([load(), load()])
    expect(first).toBe(second)
    expect(source.context).toHaveBeenCalledTimes(1)
    expect(source.execute).toHaveBeenCalledTimes(1)
    const asked = source.execute.mock.calls[0]![0]
    expect(asked).toContain('[Gender].DefaultMember')
    // What the WHERE member stands instead of, by its caption.
    expect(asked).toContain('[Time].DefaultMember')
    expect(first.explicit.find(h => h.place === 'where')).toMatchObject({ hierarchy: '[Time]', member: 'Q1' })
  })

  it('asks Analysis Services only for the defaults of the axes: the slicer holds the rest', async () => {
    const source = { context: async () => adventureWorks, execute: vi.fn(async (_statement: string) => awAnswer) }
    const details = xmlaQueryDetails(awAnswer, { statement: AW, cube: 'Adventure Works', source })
    await (details.defaults as () => Promise<QueryDefaults>)()
    const asked = source.execute.mock.calls[0]![0]
    expect(asked.match(/DefaultMember/g)!.length).toBeLessThan(5)
    expect(asked).toContain('[Date].[Calendar].DefaultMember')
  })

  it('asks again after a failure', async () => {
    const source = {
      context: vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(foodmart),
      execute: vi.fn(async () => defaultsAnswer),
    }
    const details = xmlaQueryDetails(noWhereAnswer, { statement: NO_WHERE, cube: 'Sales', source })
    const load = details.defaults as () => Promise<QueryDefaults>
    await expect(load()).rejects.toThrow('offline')
    await expect(load()).resolves.toMatchObject({ implicit: expect.any(Array) })
  })

  it('keeps the list when only the members could not be asked', async () => {
    const source = {
      context: async () => foodmart,
      execute: async () => {
        throw new Error('no')
      },
    }
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const details = xmlaQueryDetails(noWhereAnswer, { statement: NO_WHERE, cube: 'Sales', source })
    const defaults = await (details.defaults as () => Promise<QueryDefaults>)()
    expect(defaults.implicit[0]).toMatchObject({ hierarchy: '[Time]', member: '1997' })
    warn.mockRestore()
  })

  it('hands on what the slicer holds, by dimension, when nothing can be asked', () => {
    const details = xmlaQueryDetails(awAnswer, { statement: AW })
    const defaults = details.defaults as QueryDefaults
    expect(defaults.implicit.length).toBeGreaterThan(150)
    expect(defaults.dimensions!.find(d => d.dimension === '[Customer]')).toMatchObject({ kind: 'explicit' })
  })
})

describe('a subselect', () => {
  const SUBSELECT =
    'SELECT {[Measures].[Unit Sales]} ON COLUMNS, [Product].[Product Family].Members ON ROWS ' +
    'FROM (SELECT {[Store].[USA].[CA], [Store].[USA].[OR]} ON COLUMNS FROM [Sales])'

  it('is read off the statement, nested ones outermost first, its own WHERE and a bracketed FROM left alone', () => {
    expect(subselectsOf(SUBSELECT)).toEqual(['{[Store].[USA].[CA], [Store].[USA].[OR]} ON COLUMNS'])
    expect(
      subselectsOf('SELECT {} ON 0 FROM ( SELECT [A].[x] ON 0 FROM (SELECT [B].[y] ON 0, [C].[z] ON 1 FROM [Cube] WHERE [D].[w]) ) WHERE [E].[v]'),
    ).toEqual(['[A].[x] ON 0', '[B].[y] ON 0, [C].[z] ON 1'])
    expect(subselectsOf('SELECT [From].[x] ON 0 FROM (SELECT [Cities].[From (here)] ON 0 FROM [C])')).toEqual(['[Cities].[From (here)] ON 0'])
    expect(subselectsOf(NO_WHERE)).toEqual([])
  })

  it('makes the hierarchy it restricts the statement’s own, with no member, where the slicer says nothing of it', () => {
    const resolved = resolveDefaults(answeredHierarchies(readCellset(noWhereAnswer)!, SUBSELECT), foodmart, defaultMembersOf(defaultsAnswer))
    const store = resolved.explicit.find(h => h.hierarchy === '[Store]')
    expect(store).toMatchObject({ place: 'subselect' })
    expect(store).not.toHaveProperty('member')
    expect(store).not.toHaveProperty('instead')
    expect(resolved.implicit.some(h => h.hierarchy === '[Store]')).toBe(false)
    expect(resolved.dimensions!.find(d => d.dimension === '[Store]')).toMatchObject({ kind: 'explicit', shown: { place: 'subselect' } })
  })

  it('takes a hierarchy out of the slicer that a subselect restricts: the All member it stands at there restricts nothing', () => {
    const statement = AW.replace('FROM [Adventure Works]', 'FROM (SELECT {[Product].[Category].&[1]} ON 0 FROM [Adventure Works])')
    const answered = answeredHierarchies(readCellset(awAnswer)!, statement)
    expect(answered.explicit.find(h => h.hierarchy === '[Product].[Category]')).toEqual({
      hierarchy: '[Product].[Category]',
      caption: 'Product · Category',
      place: 'subselect',
    })
    expect(answered.implicit.some(h => h.hierarchy === '[Product].[Category]')).toBe(false)
  })

  it('is handed on with the details, though nothing can be asked', () => {
    expect(xmlaQueryDetails(null, { statement: SUBSELECT }).subselects).toEqual(['{[Store].[USA].[CA], [Store].[USA].[OR]} ON COLUMNS'])
    expect(xmlaQueryDetails(null, { statement: NO_WHERE })).not.toHaveProperty('subselects')
  })
})

describe('a WHERE clause the server did not apply', () => {
  // eMondrian's answer to a statement without WHERE has no slicer member - as Analysis Services answers one it did not apply.
  const NOT_APPLIED = `${NO_WHERE} WHERE ([Gender].[F], [Marital Status].[M])`
  const related = (group: string, except: string[]): CubeMeasureGroupDimension[] =>
    (foodmartDimensions as { DIMENSION_UNIQUE_NAME: string }[])
      .filter(d => !except.includes(d.DIMENSION_UNIQUE_NAME))
      .map(d => ({ MEASUREGROUP_NAME: group, DIMENSION_UNIQUE_NAME: d.DIMENSION_UNIQUE_NAME }))
  const withGroups: CubeContext = {
    ...foodmart,
    measures: [{ MEASURE_UNIQUE_NAME: '[Measures].[Unit Sales]', MEASURE_CAPTION: 'Unit Sales', MEASUREGROUP_NAME: 'Sales' }],
    measureGroupDimensions: related('Sales', ['[Gender]']),
  }

  it('tells a WHERE set from one tuple, and reads a member off the clause', () => {
    expect(isWhereSet(' ([Gender].[F], [Marital Status].[M])')).toBe(false)
    expect(isWhereSet(' [Store].[USA].[CA]')).toBe(false)
    expect(isWhereSet(' {[Gender].[F], [Gender].[M]}')).toBe(true)
    expect(isWhereSet(' [Time].[1997].[Q1] : [Time].[1997].[Q3]')).toBe(true)
    expect(isWhereSet(' Filter([Store].Members, 1)')).toBe(true)
    expect(memberNamed(' ([Gender].[F], [Store].[USA].[CA])', '[Store]')).toEqual({ caption: 'CA', uniqueName: '[Store].[USA].[CA]' })
    expect(memberNamed(' [Customer].[Country].&[Germany]', '[Customer].[Country]')).toEqual({
      caption: 'Germany',
      uniqueName: '[Customer].[Country].&[Germany]',
    })
    expect(memberNamed(' [Store Type].[Supermarket]', '[Store]')).toBeUndefined()
  })

  it('names the measures whose group does not relate to the dimension, and only for that dimension', () => {
    const resolved = resolveDefaults(answeredHierarchies(readCellset(noWhereAnswer)!, NOT_APPLIED), withGroups)
    expect(resolved.explicit.find(h => h.hierarchy === '[Gender]')).toMatchObject({ place: 'where', member: 'F', notApplied: ['Unit Sales'] })
    const marital = resolved.explicit.find(h => h.hierarchy === '[Marital Status]')!
    expect(marital).toMatchObject({ place: 'where', member: 'M' })
    expect(marital).not.toHaveProperty('notApplied')
  })

  it('says it was not applied without naming a measure where the cube does not say how its groups relate', () => {
    const resolved = resolveDefaults(answeredHierarchies(readCellset(noWhereAnswer)!, NOT_APPLIED), foodmart)
    expect(resolved.explicit.find(h => h.hierarchy === '[Gender]')).toMatchObject({ member: 'F', notApplied: [] })
  })

  it('is not suspected for a WHERE set without a word from the cube, nor where every group relates', () => {
    const set = resolveDefaults(answeredHierarchies(readCellset(noWhereAnswer)!, `${NO_WHERE} WHERE {[Gender].[F], [Gender].[M]}`), foodmart)
    expect(set.explicit.find(h => h.hierarchy === '[Gender]')).not.toHaveProperty('notApplied')
    const applied = resolveDefaults(answeredHierarchies(readCellset(whereAnswer)!, WHERE), { ...withGroups, measureGroupDimensions: related('Sales', []) })
    expect(applied.explicit.some(h => h.notApplied)).toBe(false)
  })

  describe('though its slicer holds the member, as Analysis Services does', () => {
    /* Adventure Works: Reseller Sales does not relate to the customers, and reads 80,450,596.98 with France as without. */
    const member = (hierarchy: string, uniqueName: string, caption: string, level: number) =>
      `<Member Hierarchy="${hierarchy}"><UName>${uniqueName.replace(/&/g, '&amp;')}</UName><Caption>${caption}</Caption><LName>x</LName><LNum>${level}</LNum></Member>`
    const reseller = member('[Measures]', '[Measures].[Reseller Sales Amount]', 'Reseller Sales Amount', 0)
    const internet = member('[Measures]', '[Measures].[Internet Sales Amount]', 'Internet Sales Amount', 0)
    const france = member('[Customer].[Country]', '[Customer].[Country].&[France]', 'France', 1)
    const answer = (columns: string[], slicer: string, cells: Record<number, number>) =>
      readCellset(
        `<Envelope xmlns="http://schemas.xmlsoap.org/soap/envelope/"><Body><ExecuteResponse xmlns="urn:schemas-microsoft-com:xml-analysis"><return><root xmlns="urn:schemas-microsoft-com:xml-analysis:mddataset"><OlapInfo><AxesInfo><AxisInfo name="Axis0"><HierarchyInfo name="[Measures]"/></AxisInfo></AxesInfo></OlapInfo><Axes><Axis name="Axis0"><Tuples>${columns.map(c => `<Tuple>${c}</Tuple>`).join('')}</Tuples></Axis><Axis name="SlicerAxis"><Tuples><Tuple>${slicer}</Tuple></Tuples></Axis></Axes><CellData>${Object.entries(cells)
          .map(([at, value]) => `<Cell CellOrdinal="${at}"><Value>${value}</Value></Cell>`)
          .join('')}</CellData></root></return></ExecuteResponse></Body></Envelope>`,
      )!
    const cube: CubeContext = {
      hierarchies: [
        { HIERARCHY_UNIQUE_NAME: '[Customer].[Country]', DIMENSION_UNIQUE_NAME: '[Customer]', ALL_MEMBER: '[Customer].[Country].[All Customers]' },
        { HIERARCHY_UNIQUE_NAME: '[Measures]', DIMENSION_UNIQUE_NAME: '[Measures]' },
      ],
      measures: [
        { MEASURE_UNIQUE_NAME: '[Measures].[Reseller Sales Amount]', MEASURE_CAPTION: 'Reseller Sales Amount', MEASUREGROUP_NAME: 'Reseller Sales' },
        { MEASURE_UNIQUE_NAME: '[Measures].[Internet Sales Amount]', MEASURE_CAPTION: 'Internet Sales Amount', MEASUREGROUP_NAME: 'Internet Sales' },
      ],
      measureGroupDimensions: [
        { MEASUREGROUP_NAME: 'Reseller Sales', DIMENSION_UNIQUE_NAME: '[Product]' },
        { MEASUREGROUP_NAME: 'Internet Sales', DIMENSION_UNIQUE_NAME: '[Customer]' },
      ],
    }
    const STATEMENT = 'SELECT {...} ON COLUMNS FROM [Adventure Works] WHERE ([Customer].[Country].&[France])'
    const country = (cellset: Cellset, statement = STATEMENT, context = cube) =>
      resolveDefaults(answeredHierarchies(cellset, statement), context).explicit.find(h => h.hierarchy === '[Customer].[Country]')!

    it('names the measure that has a value without relating to the dimension, not the one beside it', () => {
      expect(country(answer([reseller, internet], france, { 0: 80450596.98, 1: 2644017.71 }))).toMatchObject({
        place: 'where',
        member: 'France',
        notApplied: ['Reseller Sales Amount'],
      })
      expect(country(answer([internet], france, { 0: 2644017.71 }))).not.toHaveProperty('notApplied')
    })

    it('names it for a subselect too, which restricts only the measures that relate', () => {
      const restricted = 'SELECT {...} ON COLUMNS FROM (SELECT {[Customer].[Country].&[France]} ON 0 FROM [Adventure Works])'
      expect(country(answer([reseller, internet], '', { 0: 80450596.98, 1: 2644017.71 }), restricted)).toMatchObject({
        place: 'subselect',
        notApplied: ['Reseller Sales Amount'],
      })
      expect(country(answer([internet], '', { 0: 2644017.71 }), restricted)).not.toHaveProperty('notApplied')
    })

    it('takes the default measure where a WHERE set left the answer without a slicer', () => {
      const product = member('[Product].[Category]', '[Product].[Category].&[1]', 'Bikes', 1)
      const set = 'SELECT {...} ON 0 FROM [Adventure Works] WHERE {[Customer].[Country].&[France], [Customer].[Country].&[Germany]}'
      const context = { ...cube, hierarchies: [cube.hierarchies[0]!, { ...cube.hierarchies[1]!, DEFAULT_MEMBER: '[Measures].[Reseller Sales Amount]' }] }
      expect(country(answer([product], '', { 0: 66302381.56 }), set, context)).toMatchObject({ place: 'where', notApplied: ['Reseller Sales Amount'] })
    })

    it('does not set a member against itself, though the metadata has it by its key', () => {
      const context = { ...cube, hierarchies: [{ ...cube.hierarchies[0]!, DEFAULT_MEMBER: '[Customer].[Country].&[France]' }, cube.hierarchies[1]!] }
      const caption = member('[Customer].[Country]', '[Customer].[Country].&[France]', 'La France', 1)
      expect(country(answer([internet], caption, { 0: 1 }), STATEMENT, context)).not.toHaveProperty('instead')
    })

    it('believes an empty cell: that server did apply the member', () => {
      expect(country(answer([reseller, internet], france, { 1: 2644017.71 }))).not.toHaveProperty('notApplied')
    })

    it('reads the one measure of an answer off its slicer', () => {
      const product = member('[Product].[Category]', '[Product].[Category].&[1]', 'Bikes', 1)
      expect(country(answer([product], france + reseller, { 0: 66302381.56 }))).toMatchObject({ notApplied: ['Reseller Sales Amount'] })
    })

    it('says nothing of the All member, nor of a measure the cube names no group for', () => {
      const all = member('[Customer].[Country]', '[Customer].[Country].[All Customers]', 'All Customers', 0)
      expect(country(answer([reseller], all, { 0: 80450596.98 }))).not.toHaveProperty('notApplied')
      const calculated = member('[Measures]', '[Measures].[Growth]', 'Growth', 0)
      expect(country(answer([calculated], france, { 0: 1 }))).not.toHaveProperty('notApplied')
    })
  })
})

describe('a statement as people write it', () => {
  const explicitIn = (statement: string, context: CubeContext = foodmart, answer = whereAnswer) =>
    resolveDefaults(answeredHierarchies(readCellset(answer)!, statement), context).explicit

  it('names a set in its WITH clause and reads it in WHERE', () => {
    const sets = `WITH SET [quarters] AS {[Time].[1997].[Q1], [Time].[1997].[Q2]} SET old AS '{[quarters], [Gender].[F]}' MEMBER [Measures].[x] AS 1 ${NO_WHERE}`
    const time = explicitIn(`${sets} WHERE [quarters]`).find(h => h.hierarchy === '[Time]')
    expect(time).toMatchObject({ place: 'where' })
    const both = explicitIn(`${sets} WHERE old`, foodmart, noWhereAnswer)
    expect(both.filter(h => h.place === 'where').map(h => h.hierarchy).sort()).toEqual(['[Gender]', '[Time]'])
  })

  it('names a measure to filter by, which is not the measure it shows', () => {
    const filtered = `SELECT {[Product].Children} ON 0 FROM (SELECT Filter([Store].[Store Country].Members, [Measures].[Store Sales] > 3) ON 0 FROM [Sales]) WHERE Filter([Gender].Members, [Measures].[Store Sales] > 3)`
    const explicit = explicitIn(filtered, foodmart, noWhereAnswer)
    expect(explicit.find(h => h.hierarchy === '[Store]')).toMatchObject({ place: 'subselect' })
    expect(explicit.find(h => h.hierarchy === '[Gender]')).toMatchObject({ place: 'where' })
    expect(explicit.some(h => h.hierarchy === '[Measures]' && (h.place === 'where' || h.place === 'subselect'))).toBe(false)
  })

  it('may ask for a subselect’s totals NON VISUAL', () => {
    const statement = 'SELECT {[Measures].[Unit Sales]} ON 0 FROM NON VISUAL (SELECT {[Gender].[F]} ON 0 FROM [Sales])'
    expect(cubeOf(statement)).toBe('Sales')
    expect(subselectsOf(statement)).toEqual(['{[Gender].[F]} ON 0'])
  })

  it('has comments, which name nothing', () => {
    expect(whereClauseOf(`${NO_WHERE} WHERE [Gender].[F] -- not WHERE [Time].[1997]\n`).trim()).toBe('[Gender].[F]')
    expect(whereClauseOf(`${NO_WHERE} /* it's 2013 */ WHERE [Gender].[F] // WHERE [x]`).trim()).toBe('[Gender].[F]')
    expect(whereClauseOf(`${NO_WHERE} /* WHERE [Gender].[F] */`)).toBe('')
    expect(whereClauseOf(`${NO_WHERE} /* never closed WHERE [Gender].[F]`)).toBe('')
    // Dashes in a name are the name's own.
    expect(whereClauseOf(`${NO_WHERE} WHERE [a--b].[c]`).trim()).toBe('[a--b].[c]')
    expect(subselectsOf('SELECT {} ON 0 FROM /* only */ (SELECT {[Gender].[F]} ON 0 FROM [Sales])')).toEqual(['{[Gender].[F]} ON 0'])
  })

  it('names the cube it reads, whatever its connection stands at', () => {
    expect(cubeOf(WHERE)).toBe('Sales')
    expect(cubeOf('SELECT FROM (SELECT {[Gender].[F]} ON 0 FROM (SELECT x ON 0 FROM [Ware]]house])) WHERE [y]')).toBe('Ware]house')
    expect(cubeOf('with member [Measures].[FROM x] as 1 select [Measures].[FROM x] on 0 from Sales')).toBe('Sales')
    expect(cubeOf('UPDATE CUBE [Sales] SET ([Gender].[F]) = 1')).toBeUndefined()
    expect(xmlaQueryDetails(noWhereAnswer, { statement: NO_WHERE, cube: 'Warehouse' }).cube).toBe('Sales')
  })

  it('writes a set without braces: the members of a level, the children of a member', () => {
    expect(isWhereSet(' [Customer].[Country].[Country].Members')).toBe(true)
    expect(isWhereSet(' [Date].[Calendar].[Calendar Year].&[2012].children')).toBe(true)
    expect(isWhereSet(' [Children].[Members: all {x}]')).toBe(false)
  })

  it('names a hierarchy at the start of a chain only: the ship date is not the date', () => {
    const roles: CubeContext = {
      hierarchies: ['[Date].[Date]', '[Ship Date].[Date]'].map(name => ({ HIERARCHY_UNIQUE_NAME: name, DIMENSION_UNIQUE_NAME: dimensionOf(name) })),
    }
    const where = explicitIn(`${NO_WHERE} WHERE [Ship Date].[Date].[Date].&[20130105]`, roles, noWhereAnswer).filter(h => h.place === 'where')
    expect(where.map(h => h.hierarchy)).toEqual(['[Ship Date].[Date]'])
  })

  it('may leave the brackets out', () => {
    expect(explicitIn(`${NO_WHERE} WHERE Time.[1997].Q1`).find(h => h.hierarchy === '[Time]')).toMatchObject({ place: 'where', member: 'Q1' })
  })
})

describe('a member written in short, and what still filters beside a named hierarchy', () => {
  const holding = (...members: [hierarchy: string, uniqueName: string, caption: string, level: number][]) =>
    readCellset(
      noWhereAnswer.replace(
        '</Axes>',
        `<Axis name="SlicerAxis"><Tuples><Tuple>${members
          .map(([h, u, c, l]) => `<Member Hierarchy="${h}"><UName>${u.replace(/&/g, '&amp;')}</UName><Caption>${c}</Caption><LName>x</LName><LNum>${l}</LNum></Member>`)
          .join('')}</Tuple></Tuples></Axis></Axes>`,
      ),
    )!
  const STORE: [string, string, string, number] = ['[Store]', '[Store].[USA].[CA]', 'CA', 2]

  it('is the statement’s own: [USA].[CA], [Scenario].[Budget]', () => {
    const short = answeredHierarchies(holding(STORE, ['[Gender]', '[Gender].[F]', 'F', 1]), `${NO_WHERE} WHERE [USA].[CA]`)
    expect(short.explicit.find(h => h.place === 'where')).toMatchObject({ hierarchy: '[Store]', member: 'CA' })
    expect(short.implicit.map(h => h.hierarchy)).toEqual(['[Gender]'])
    const keyed = answeredHierarchies(holding(['[Scenario].[Scenario]', '[Scenario].[Scenario].&[2]', 'Budget', 0]), `${NO_WHERE} WHERE [Scenario].[Budget]`)
    expect(keyed.explicit.find(h => h.place === 'where')).toMatchObject({ hierarchy: '[Scenario].[Scenario]', member: 'Budget' })
  })

  it('is known by its dimension where the server dropped the slicer', () => {
    const resolved = resolveDefaults(answeredHierarchies(readCellset(noWhereAnswer)!, `${NO_WHERE} WHERE [Customer].[France]`), adventureWorks)
    expect(resolved.dimensions!.find(d => d.dimension === '[Customer]')).toMatchObject({ kind: 'explicit', shown: { member: 'France', notApplied: [] } })
  })

  it('says a sibling hierarchy still at its own default filters too', () => {
    const cube: CubeContext = {
      hierarchies: [
        { HIERARCHY_UNIQUE_NAME: '[Time]', DIMENSION_UNIQUE_NAME: '[Time]', DEFAULT_MEMBER: '[Time].[1997]' },
        { HIERARCHY_UNIQUE_NAME: '[Time.Year]', DIMENSION_UNIQUE_NAME: '[Time]', DEFAULT_MEMBER: '[Time.Year].[1997]' },
        { HIERARCHY_UNIQUE_NAME: '[Time.Weekly]', DIMENSION_UNIQUE_NAME: '[Time]', DEFAULT_MEMBER: '[Time.Weekly].[All]', ALL_MEMBER: '[Time.Weekly].[All]' },
      ],
    }
    const filtering = (answer: ReturnType<typeof holding>) =>
      resolveDefaults(answeredHierarchies(answer, `${NO_WHERE} WHERE [Time.Year].[1998]`), cube)
        .dimensions![0]!.hierarchies.filter(h => h.filtersToo)
        .map(h => h.member)
    const year: [string, string, string, number] = ['[Time.Year]', '[Time.Year].[1998]', '1998', 0]
    expect(filtering(holding(year))).toEqual(['1997'])
    // Moved along with the year, as Analysis Services does, it adds nothing.
    expect(filtering(holding(year, ['[Time]', '[Time].[1998]', '1998', 0]))).toEqual([])
  })

  it('is not held against a calculated measure, whatever group the server files it under', () => {
    const measures = [{ MEASURE_UNIQUE_NAME: '[Measures].[Unit Sales]', MEASURE_CAPTION: 'Unit Sales', MEASUREGROUP_NAME: 'Sales', MEASURE_AGGREGATOR: '127' }]
    const measureGroupDimensions = [{ MEASUREGROUP_NAME: 'Sales', DIMENSION_UNIQUE_NAME: '[Time]' }]
    const resolved = resolveDefaults(answeredHierarchies(holding(STORE), `${NO_WHERE} WHERE [Store].[USA].[CA]`), { ...foodmart, measures, measureGroupDimensions })
    expect(resolved.explicit.find(h => h.hierarchy === '[Store]')).not.toHaveProperty('notApplied')
  })
})

describe('a slicer of several tuples, as eMondrian answers a WHERE set', () => {
  const tuple = (...members: [string, string][]) =>
    `<Tuple>${members.map(([h, m]) => `<Member Hierarchy="${h}"><UName>${h}.[${m}]</UName><Caption>${m}</Caption><LName>${h}.[${h}]</LName><LNum>1</LNum></Member>`).join('')}</Tuple>`
  const answer = noWhereAnswer.replace(
    '</Axes>',
    `<Axis name="SlicerAxis"><Tuples>${tuple(['[Gender]', 'F'], ['[Marital Status]', 'M'])}${tuple(['[Gender]', 'M'], ['[Marital Status]', 'M'])}</Tuples></Axis></Axes>`,
  )

  it('fixes a hierarchy only where all of them agree', () => {
    const answered = answeredHierarchies(readCellset(answer)!, `${NO_WHERE} WHERE {[Gender].[F], [Gender].[M]} * {[Marital Status].[M]}`)
    const where = answered.explicit.filter(h => h.place === 'where')
    expect(where.map(h => [h.hierarchy, h.member])).toEqual([['[Gender]', undefined], ['[Marital Status]', 'M']])
  })
})
