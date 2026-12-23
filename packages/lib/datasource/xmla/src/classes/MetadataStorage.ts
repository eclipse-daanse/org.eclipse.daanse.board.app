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

import type { XMLAApi } from 'org.eclipse.daanse.board.app.lib.connection.xmla'
import { cacheKey, readCached, writeCached, type CachedMetadata } from './metadataCache'

const MEASURES = '[Measures]'

interface MetadataStorage {
  hierarchies: MDSchemaHierarchy[]
  dimensions: MDSchemaDimension[]
  levels: MDSchemaLevel[]
  measureGroups: MDSchemaMeasureGroup[]
  measures: MDSchemaMeasure[]
  sets: MDSchemaSet[]
  properties: MDSchemaProperty[]
}

interface Cache {
  levelsState: Map<string, any>
  membersState: Map<string, any>
  levelMembers: Map<string, { loaded: boolean; hasMore: boolean }>
  childMembers: Map<string, { loaded: boolean; hasMore: boolean }>
  members: Map<string, any>
}

type Restrictions = Record<string, string>

// const MDDISPINFO_CHILD_COUNT = 65535;

/*
 * The metadata of one cube, asked for in the pieces that are needed.
 *
 * A Discover over the whole cube is what costs: eMondrian works out the
 * cardinality of every hierarchy on the first one that touches them all -
 * some ten seconds on OnTime, two hierarchies of airports doing most of it.
 * Restricted to one hierarchy or one dimension the same rows come in
 * milliseconds to half a second. So nothing here asks MDSCHEMA_HIERARCHIES
 * or MDSCHEMA_LEVELS for the whole cube:
 *
 * - a query needs the levels of its own hierarchies and the properties
 *   (loadQueryMetadata), and gets its answer without waiting for the rest;
 * - the cube explorer starts from the dimensions' names, measures and sets
 *   (loadMetadata), which cost nothing; the dimensions' captions follow
 *   (dimensionsReady), and a dimension's hierarchies are asked for when it
 *   is opened (loadHierarchies) - the airports of OnTime, three seconds
 *   each, only for whoever opens them. A hierarchy's levels come the same
 *   way when it is opened (loadHierarchyLevels), and a level's members a
 *   page at a time when that is opened (loadLevelMembers), never kept: a
 *   level can hold millions of them.
 *
 * Whatever came is kept between page loads (metadataCache), under the
 * cube's LAST_SCHEMA_UPDATE.
 */
export class MetadataStore {
  private storage: MetadataStorage = {
    hierarchies: [],
    dimensions: [],
    levels: [],
    measureGroups: [],
    measures: [],
    sets: [],
    properties: [],
  }

  private cache: Cache = {
    levelsState: new Map(),
    membersState: new Map(),
    levelMembers: new Map(),
    childMembers: new Map(),
    members: new Map(),
  }

  private api: XMLAApi | null = null

  private initPromiseResolve: any
  private initPromise: Promise<void> | null = null;

  private catalog = ''
  private cube = ''
  private kept: Promise<{ key: string | null; entry: CachedMetadata }> | null = null
  private loads = new Map<string, Promise<unknown>>()
  private treeLoad: Promise<void> | null = null
  private dimensionDetails: Promise<void> = Promise.resolve()

  public init(api: XMLAApi) {
    this.api = api

    this.initPromise = new Promise(resolve => {
      this.initPromiseResolve = resolve
    });
  }

  public async waitForInit() {
    return this.initPromise
  }

  /** The top of the cube explorer: dimensions by name, measures, sets. */
  public async loadMetadata(catalogName: string, cubeName: string) {
    this.forCube(catalogName, cubeName)
    this.treeLoad ??= this.loadTree()
    try {
      await this.treeLoad
    } catch (error) {
      this.treeLoad = null
      throw error
    }
    this.initPromiseResolve()
    return this.initPromise
  }

  /** What a query on these hierarchies needs: their levels and the properties. */
  public async loadQueryMetadata(catalogName: string, cubeName: string, hierarchies: string[]) {
    this.forCube(catalogName, cubeName)
    const levels = await Promise.all([this.loadProperties(), ...hierarchies.map(h => this.loadLevels(h))])
    const dimensions = new Set(
      levels.slice(1).flatMap(list => (list as MDSchemaLevel[]).map(l => l.DIMENSION_UNIQUE_NAME)),
    )
    await Promise.all([...dimensions].map(d => this.loadDimension(d)))
  }

  /** Once the dimensions' own rows - captions, types - have come in. */
  public dimensionsReady(): Promise<void> {
    return this.dimensionDetails
  }

  /** A dimension's hierarchies, for the explorer opening it. */
  public loadHierarchies(dimension: string): Promise<MDSchemaHierarchy[]> {
    return this.once(`hierarchies ${dimension}`, async () => {
      const { entry } = await this.keptEntry()
      let rows = entry.hierarchies?.[dimension]
      if (!rows) {
        rows = await this.discover('MDSCHEMA_HIERARCHIES', { DIMENSION_UNIQUE_NAME: dimension })
        const loaded = rows
        await this.keep(e => ((e.hierarchies ??= {})[dimension] = loaded))
      }
      this.storage.hierarchies = [
        ...this.storage.hierarchies.filter(h => h.DIMENSION_UNIQUE_NAME !== dimension),
        ...rows,
      ]
      return rows
    })
  }

  /**
   * Every hierarchy of the cube, its dimensions and what the server, the
   * catalog and the cube say they are - for the details of a query: which
   * hierarchies the statement left to the server, and what they mean.
   * Asked a dimension at a time, as the explorer does and for the same
   * reason, and only when those details are opened.
   */
  public async loadCubeContext(catalogName: string, cubeName: string): Promise<{
    hierarchies: MDSchemaHierarchy[]
    dimensions: MDSchemaDimension[]
    serverDescription?: string
    catalogDescription?: string
    cubeDescription?: string
    measures: MDSchemaMeasure[]
    measureGroupDimensions: { MEASUREGROUP_NAME: string; DIMENSION_UNIQUE_NAME: string }[]
  }> {
    await this.loadMetadata(catalogName, cubeName)
    const names = this.storage.dimensions.map(d => d.DIMENSION_UNIQUE_NAME)
    const [hierarchies, descriptions, measureGroupDimensions] = await Promise.all([
      Promise.all(names.map(name => this.loadHierarchies(name))).then(lists => lists.flat()),
      this.api ? descriptionsOf(this.api, this.catalog, this.cube) : Promise.resolve({}),
      this.api ? measureGroupDimensionsOf(this.api, this.catalog, this.cube) : Promise.resolve([]),
    ])
    await this.dimensionDetails
    return {
      hierarchies,
      dimensions: [...this.storage.dimensions],
      ...descriptions,
      measures: [...this.storage.measures],
      measureGroupDimensions,
    }
  }

  /** A hierarchy's levels, in level order, for the explorer opening it. */
  public async loadHierarchyLevels(hierarchy: string): Promise<MDSchemaLevel[]> {
    const levels = await this.loadLevels(hierarchy)
    return [...levels].sort((a, b) => Number(a.LEVEL_NUMBER) - Number(b.LEVEL_NUMBER))
  }

  /**
   * One page of a level's members: amount of them from start, and whether
   * more remain - the client answers one tuple beyond the page to tell.
   */
  public async loadLevelMembers(
    level: MDSchemaLevel,
    start: number,
    amount: number,
  ): Promise<{ members: MDSchemaMember[]; hasMore: boolean }> {
    if (!this.api) throw new Error('API is not initialized')
    const tuples = await this.api.getLevelMembers(level, amount, start, this.catalog || level.CATALOG_NAME)
    const members = tuples
      .map((tuple: any) => (Array.isArray(tuple?.Member) ? tuple.Member[0] : tuple?.Member))
      .filter(Boolean)
      .map((member: any) => ({
        CATALOG_NAME: level.CATALOG_NAME,
        CUBE_NAME: level.CUBE_NAME,
        DIMENSION_UNIQUE_NAME: level.DIMENSION_UNIQUE_NAME,
        HIERARCHY_UNIQUE_NAME: level.HIERARCHY_UNIQUE_NAME,
        LEVEL_UNIQUE_NAME: member.LName ?? level.LEVEL_UNIQUE_NAME,
        LEVEL_NAME: level.LEVEL_NAME,
        LEVEL_CAPTION: level.LEVEL_CAPTION,
        LEVEL_NUMBER: member.LNum ?? level.LEVEL_NUMBER,
        MEMBER_NAME: member.Caption,
        MEMBER_UNIQUE_NAME: member.UName,
        MEMBER_CAPTION: member.Caption,
        HAS_CHILDREN: false,
        PARENT_UNIQUE_NAME: '',
      })) as MDSchemaMember[]
    return { members: members.slice(0, amount), hasMore: members.length > amount }
  }

  public async getMetadataStorage() {
    await this.initPromise
    return this.storage
  }

  public getHierarchies() {
    return this.storage.hierarchies
  }

  public getMeasures() {
    return this.storage.measures
  }

  public getProperties() {
    return this.storage.properties
  }

  /** The levels loaded so far: those of the hierarchies asked for. */
  public getLevels() {
    return this.storage.levels
  }

  public getDimensions() {
    return this.storage.dimensions
  }

  private forCube(catalogName: string, cubeName: string) {
    if (this.catalog === catalogName && this.cube === cubeName) return
    this.catalog = catalogName
    this.cube = cubeName
    this.kept = null
    this.loads.clear()
    this.treeLoad = null
  }

  private discover(type: string, restrictions: Restrictions = {}): Promise<any[]> {
    if (!this.api) throw new Error('API is not initialized')
    return this.api.discover(type, { CATALOG_NAME: this.catalog, CUBE_NAME: this.cube, ...restrictions })
  }

  /** Once per store: the entry kept for this cube at its current schema. */
  private keptEntry() {
    this.kept ??= (async () => {
      let key: string | null = null
      try {
        const cubes = await this.api!.discover('MDSCHEMA_CUBES', { CATALOG_NAME: this.catalog })
        const version = cubes.find((c: MDSchemaCube) => c.CUBE_NAME === this.cube)?.LAST_SCHEMA_UPDATE
        // Without a version there is nothing to tell a stale entry by.
        if (version) key = cacheKey(this.api!.url, this.catalog, this.cube, String(version))
      } catch {
        key = null
      }
      const entry = (key && (await readCached(key))) || { levels: {}, dimensions: {} }
      entry.levels ??= {}
      entry.dimensions ??= {}
      return { key, entry }
    })()
    return this.kept
  }

  private async keep(change: (entry: CachedMetadata) => void) {
    const { key, entry } = await this.keptEntry()
    change(entry)
    if (key) void writeCached(key, entry)
  }

  /** One load per piece; a failed one is not kept, the next call tries again. */
  private once<T>(id: string, load: () => Promise<T>): Promise<T> {
    let pending = this.loads.get(id) as Promise<T> | undefined
    if (!pending) {
      pending = load()
      this.loads.set(id, pending)
      pending.catch(() => this.loads.delete(id))
    }
    return pending
  }

  private loadProperties(): Promise<MDSchemaProperty[]> {
    return this.once('properties', async () => {
      const { entry } = await this.keptEntry()
      const properties = entry.properties ?? (await this.discover('MDSCHEMA_PROPERTIES'))
      if (!entry.properties) await this.keep(e => (e.properties = properties))
      this.storage.properties = properties
      return properties
    })
  }

  private loadLevels(hierarchy: string): Promise<MDSchemaLevel[]> {
    return this.once(`levels ${hierarchy}`, async () => {
      const { entry } = await this.keptEntry()
      let levels = entry.levels[hierarchy]
      if (!levels) {
        levels = await this.discover('MDSCHEMA_LEVELS', { HIERARCHY_UNIQUE_NAME: hierarchy })
        await this.keep(e => (e.levels[hierarchy] = levels))
      }
      this.storage.levels = [
        ...this.storage.levels.filter(l => l.HIERARCHY_UNIQUE_NAME !== hierarchy),
        ...levels,
      ]
      return levels
    })
  }

  private loadDimension(dimension: string): Promise<MDSchemaDimension[]> {
    return this.once(`dimension ${dimension}`, async () => {
      const { entry } = await this.keptEntry()
      // The explorer may be asking for every dimension at this moment; its answer serves this one too.
      const all = this.loads.get('dimensions') as Promise<MDSchemaDimension[]> | undefined
      if (!entry.dimensions[dimension] && all) await all.catch(() => undefined)
      let rows = entry.dimensions[dimension]
      if (!rows) {
        rows = await this.discover('MDSCHEMA_DIMENSIONS', { DIMENSION_UNIQUE_NAME: dimension })
        await this.keep(e => (e.dimensions[dimension] = rows))
      }
      this.mergeDimensions(rows)
      return rows
    })
  }

  /*
   * Every dimension's row in one Discover. The explorer wants all of them,
   * and asked one by one that was a request per dimension - fourteen on
   * FoodMart's Sales, all at once, each costing the server what its share
   * of the single request costs.
   */
  private loadAllDimensions(): Promise<MDSchemaDimension[]> {
    return this.once('dimensions', async () => {
      const rows: MDSchemaDimension[] = await this.discover('MDSCHEMA_DIMENSIONS')
      await this.keep(e => rows.forEach(d => (e.dimensions[d.DIMENSION_UNIQUE_NAME] = [d])))
      this.mergeDimensions(rows)
      return rows
    })
  }

  /** A row replaces the one of its name where that stands, so the explorer's order holds. */
  private mergeDimensions(rows: MDSchemaDimension[]) {
    const byName = new Map(rows.map(d => [d.DIMENSION_UNIQUE_NAME, d]))
    const known = new Set(this.storage.dimensions.map(d => d.DIMENSION_UNIQUE_NAME))
    this.storage.dimensions = [
      ...this.storage.dimensions.map(d => byName.get(d.DIMENSION_UNIQUE_NAME) ?? d),
      ...rows.filter(d => !known.has(d.DIMENSION_UNIQUE_NAME)),
    ]
  }

  private async loadTree() {
    const { entry } = await this.keptEntry()
    // A kept cube with nothing in it is a load that went wrong, not a cube: asked again.
    let explorer = entry.explorer && !isEmpty(entry.explorer) ? entry.explorer : undefined
    if (!explorer) {
      /*
       * The dimensions' names from MDSCHEMA_MEASUREGROUP_DIMENSIONS, which
       * computes nothing; a server without that rowset gets the one
       * whole-cube MDSCHEMA_DIMENSIONS instead, with the rows it needs.
       */
      let names: string[] = []
      try {
        const rows = await this.discover('MDSCHEMA_MEASUREGROUP_DIMENSIONS')
        names = [...new Set(rows.map((r: { DIMENSION_UNIQUE_NAME: string }) => r.DIMENSION_UNIQUE_NAME))]
      } catch {
        names = []
      }
      if (!names.length) {
        const all: MDSchemaDimension[] = await this.discover('MDSCHEMA_DIMENSIONS')
        names = all.map(d => d.DIMENSION_UNIQUE_NAME)
        await this.keep(e => all.forEach(d => (e.dimensions[d.DIMENSION_UNIQUE_NAME] = [d])))
      }
      const [measureGroups, measures, sets] = await Promise.all([
        this.discover('MDSCHEMA_MEASUREGROUPS'),
        this.discover('MDSCHEMA_MEASURES'),
        this.discover('MDSCHEMA_SETS'),
      ])
      explorer = { dimensionNames: names, measureGroups, measures, sets }
      const loaded = explorer
      // Nothing is kept for a cube that came back empty, so the next load asks again.
      if (!isEmpty(loaded)) await this.keep(e => (e.explorer = loaded))
    }
    /*
     * Analysis Services leaves the measures out of
     * MDSCHEMA_MEASUREGROUP_DIMENSIONS - a measure group is not related to
     * them, it holds them - so a cube whose measures came would show none.
     * Applied to a kept entry as well: one written before this was known
     * lacks them too.
     */
    if (explorer.measures.length && !explorer.dimensionNames.includes(MEASURES)) {
      explorer = { ...explorer, dimensionNames: [...explorer.dimensionNames, MEASURES] }
    }
    await this.loadProperties()
    this.storage.measureGroups = explorer.measureGroups
    this.storage.measures = explorer.measures
    this.storage.sets = explorer.sets
    for (const hierarchies of Object.values(entry.hierarchies ?? {})) {
      const dimension = hierarchies[0]?.DIMENSION_UNIQUE_NAME
      if (dimension) void this.loadHierarchies(dimension)
    }

    /*
     * The tree is drawn from the names at once; a dimension's own row, with
     * its caption, replaces the stand-in when it comes.
     */
    const kept = explorer.dimensionNames.filter(d => entry.dimensions[d])
    const missing = explorer.dimensionNames.filter(d => !entry.dimensions[d])
    this.mergeDimensions([
      ...kept.flatMap(d => entry.dimensions[d]),
      ...missing.map(standIn),
    ])
    this.storage.dimensions = explorer.dimensionNames
      .map(name => this.storage.dimensions.find(d => d.DIMENSION_UNIQUE_NAME === name))
      .filter((d): d is MDSchemaDimension => !!d)
    const details = missing.length ? this.loadAllDimensions() : Promise.resolve([])
    this.dimensionDetails = details.then(() => {
      this.storage.dimensions = explorer!.dimensionNames
        .map(name => this.storage.dimensions.find(d => d.DIMENSION_UNIQUE_NAME === name))
        .filter((d): d is MDSchemaDimension => !!d)
    })
  }
}

/** A dimension known by name only, until its row comes. */
/** Whether a cube's explorer holds neither a dimension nor a measure. */
function isEmpty(explorer: { dimensionNames: string[]; measures: unknown[] }): boolean {
  return !explorer.dimensionNames.length && !explorer.measures.length
}

function standIn(name: string): MDSchemaDimension {
  return {
    DIMENSION_UNIQUE_NAME: name,
    DIMENSION_NAME: name.replace(/^\[|\]$/g, ''),
    DIMENSION_CAPTION: name.replace(/^\[|\]$/g, ''),
    // MD_DIMTYPE_MEASURE is 2; the measures are the one dimension the explorer treats apart.
    DIMENSION_TYPE: name === '[Measures]' ? '2' : '0',
  } as MDSchemaDimension
}

/**
 * Which dimensions each measure group relates to: what tells whether a
 * WHERE member reached a measure. Empty on a server without the rowset.
 */
export async function measureGroupDimensionsOf(
  api: { discover(type: string, restrictions: Record<string, string>): Promise<any[]> },
  catalog: string,
  cube: string,
): Promise<{ MEASUREGROUP_NAME: string; DIMENSION_UNIQUE_NAME: string }[]> {
  try {
    return await api.discover('MDSCHEMA_MEASUREGROUP_DIMENSIONS', { CATALOG_NAME: catalog, CUBE_NAME: cube })
  } catch {
    return []
  }
}

/**
 * What the server, the catalog and the cube say they are, for whoever shows
 * where an answer came from; nothing where a server will not say.
 */
export async function descriptionsOf(
  api: { discover(type: string, restrictions: Record<string, string>): Promise<any[]> },
  catalog: string,
  cube: string,
): Promise<{ serverDescription?: string; catalogDescription?: string; cubeDescription?: string }> {
  const quietly = async (ask: () => Promise<any[]>) => {
    try {
      return await ask()
    } catch {
      return []
    }
  }
  const [sources, catalogs, cubes] = await Promise.all([
    quietly(() => api.discover('DISCOVER_DATASOURCES', {})),
    quietly(() => api.discover('DBSCHEMA_CATALOGS', {})),
    quietly(() => api.discover('MDSCHEMA_CUBES', { CATALOG_NAME: catalog })),
  ])
  const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : undefined)
  const described = {
    serverDescription: text(sources[0]?.DataSourceDescription),
    catalogDescription: text(catalogs.find((c: { CATALOG_NAME?: string }) => c.CATALOG_NAME === catalog)?.DESCRIPTION),
    cubeDescription: text(cubes.find((c: { CUBE_NAME?: string }) => c.CUBE_NAME === cube)?.DESCRIPTION),
  }
  return Object.fromEntries(Object.entries(described).filter(([, value]) => value !== undefined))
}
