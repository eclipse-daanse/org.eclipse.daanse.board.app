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

import { randomUUID, type QueryDescribing, type QueryDetails } from 'org.eclipse.daanse.board.app.lib.core'
import { getMdxRequest, queryAxes, type NavigationItem } from '../utils/MdxRequestConstructor'
import {
  answerTimeLevels,
  parseCellset,
  parseMdxRequest,
  parseRequestToTable,
  pivotSlice,
  slicesOf,
  type Cellset,
  type PivotSliceParams,
  xmlaQueryDetails,
} from 'org.eclipse.daanse.board.app.lib.xmla.answer'
import { DrilldownHandler, DrilldownPayload } from './DrilldownHandler'
import { MetadataStore } from './MetadataStorage'
import { BaseDatasource, IBaseConnectionConfiguration, type ConfigurationOf } from 'org.eclipse.daanse.board.app.lib.datasource.base'
import { CONNECTION_REPOSITORY,
  identifier,
  ConnectionRepository,} from 'org.eclipse.daanse.board.app.lib.api.connection'
import { type XmlaConnection } from 'org.eclipse.daanse.board.app.lib.connection.xmla'
import { injectable, inject } from '@eclipse-daanse/tsm'

/*
 * Still hand-written: requestParams is a nested object this store reads
 * and writes directly, and the model's XMLARequestParams is an EObject
 * with EList axes. Taking the generated type here means rewiring the
 * store's internals - a separate step. The Ecore beside this now says
 * what the four axes are, so the two no longer disagree.
 */
export interface IXmlaStoreConfiguration extends ConfigurationOf<IBaseConnectionConfiguration> {
  connection: string
  requestParams?: XMLARequestParams
  useMdx: boolean
  mdx: string
  cube: string
  drilldownState?: any
  pollingInterval?: number
}

interface XMLARequestParams {
  rows: any[]
  columns: any[]
  measures: any[]
  filters: any[]
  /** Axis 2 and 3: which slice of the result the table shows. */
  pages?: NavigationItem[]
  chapters?: NavigationItem[]
}

const AXIS_LISTS = ['rows', 'columns', 'measures', 'filters', 'pages', 'chapters'] as const

/**
 * The request a store starts from, out of whatever the configuration holds.
 *
 * A source is created with a connection and a cube; what it asks for is
 * built afterwards in its editor. So the value may be missing, may be the
 * text "{}" a create form once demanded, or may lack an axis - each of
 * them means an empty query, not a broken store. An object that is there is
 * completed in place, because the store and the stored configuration share
 * it.
 */
export function requestParamsFrom(raw: unknown): XMLARequestParams {
  let held: unknown = raw
  if (typeof held === 'string') {
    try {
      held = held.trim() ? JSON.parse(held) : undefined
    } catch {
      held = undefined
    }
  }
  const params = (held && typeof held === 'object' ? held : {}) as Record<string, unknown>
  for (const axis of AXIS_LISTS) {
    if (!Array.isArray(params[axis])) params[axis] = []
  }
  return params as unknown as XMLARequestParams
}

export interface SecurityOptions {
  type: 'None' | 'Basic'
  user?: string
  password?: string
}

export interface FilterChangePayload {
  area: 'rows' | 'columns' | 'filters' | 'pages' | 'chapters'
  filters: any
  id: string
}

/** The hierarchies on the pages and chapters of an answer. */
function navigatedHierarchiesOf(cellset: Cellset): string[] {
  return [...new Set(cellset.axes.slice(2).flatMap(a => a.positions.flatMap(p => p.members.map(m => m.hierarchy))))]
}

function navigatedHierarchies(mdxResponse: unknown): string[] {
  const cellset = parseCellset(mdxResponse)
  return cellset && cellset.axes.length > 2 ? navigatedHierarchiesOf(cellset) : []
}

/*
 * Request params as stored can lack axes - older boards have no pages or
 * chapters - and the generic create form hands over whatever was typed,
 * "{}" as text included. Every list the query is built from is there.
 */

/** An Execute answer with its cell values taken out; the axes stay. */
function withoutCells(mdxResponse: any) {
  const root = mdxResponse?.Body?.ExecuteResponse?.return?.root
  if (root) delete root.CellData
}

/* eMondrian's fault for a cell property it does not know: a null CellProperty. */
const refusesUpdateable = (error: unknown) =>
  /cellProperty|UPDATEABLE/i.test(error instanceof Error ? error.message : String(error))

// Built through services.construct, which takes only declared classes.
@injectable()
export class XmlaStore extends BaseDatasource implements QueryDescribing {
  private connection: any
  private requestParams: XMLARequestParams = {
    rows: [],
    columns: [],
    measures: [],
    filters: [],
    pages: [],
    chapters: [],
  }
  private useMdx: boolean = false
  private mdx: string = ''
  private drilldownHandler: DrilldownHandler | null = null
  public metadata: MetadataStore = null as unknown as MetadataStore
  private cube: string = ''

  private initPromiseResolve: (() => void) | undefined
  private initPromise: Promise<void> = null as unknown as Promise<void>;

  /* Loaded once per configuration - every query and every widget needs it. */
  private metadataPromise: Promise<MetadataStore> | null = null

  @inject(CONNECTION_REPOSITORY)
  private connectionRepository!: ConnectionRepository

  constructor() {
    super()
  }

  init(configuration: ConfigurationOf<IXmlaStoreConfiguration>) {
    super.init(configuration)

    this.initPromise = new Promise(resolve => {
      this.initPromiseResolve = resolve
    })

    this.metadataPromise = null

    this.connection = configuration.connection
    this.cube = configuration.cube

    if (!this.connectionRepository) {
      throw new Error('ConnectionRepository is not provided to Store Classes')
    }
    const connection = this.connectionRepository.getConnection(
      this.connection,
    ) as XmlaConnection

    if (!connection) {
      throw new Error(`Connection ${this.connection} not found`)
    }

    this.drilldownHandler = new DrilldownHandler(
      connection,
      configuration.drilldownState,
    )

    if (configuration.useMdx) {
      this.useMdx = configuration.useMdx
    }

    if (configuration.mdx) {
      this.mdx = configuration.mdx
    }
    this.requestParams = requestParamsFrom(configuration.requestParams)
    /* What is saved next is the request this store works with, not the text. */
    ;(configuration as { requestParams?: XMLARequestParams }).requestParams = this.requestParams

    this.pollingInterval = configuration.pollingInterval ?? 5000
    if (this.pollingEnabled) {
      this.startPolling(this.pollingInterval)
    }

    this.initPromiseResolve?.()
  }

  /** One metadata store per configuration, built on the connection's API. */
  private metadataStore(): Promise<MetadataStore> {
    if (!this.metadataPromise) {
      const loading = (async () => {
        const connection = this.connectionRepository.getConnection(this.connection) as XmlaConnection
        const metadata = new MetadataStore()
        metadata.init(await connection.getApi())
        this.metadata = metadata
        return metadata
      })()
      this.metadataPromise = loading
      // A failed start is not kept; the next call tries again.
      loading.catch(() => {
        if (this.metadataPromise === loading) this.metadataPromise = null
      })
    }
    return this.metadataPromise
  }

  private catalogName(): string {
    const connection = this.connectionRepository.getConnection(this.connection) as XmlaConnection
    return connection.catalogName
  }

  /** The hierarchies the query is built from, on every axis and in the filters. */
  private queryHierarchies(): string[] {
    const params = this.requestParams
    const items = [params.rows, params.columns, params.pages, params.chapters, params.filters]
      .flatMap(list => (list ?? []) as any[])
      .filter(item => item?.type !== 'Values')
      .map(item => item?.originalItem?.HIERARCHY_UNIQUE_NAME)
      .filter((name): name is string => typeof name === 'string' && name !== '')
    return [...new Set(items)]
  }

  /** Metadata a query needs - its own hierarchies' levels - not the whole cube's. */
  private async queryMetadata(hierarchies: string[]): Promise<MetadataStore> {
    const metadata = await this.metadataStore()
    await metadata.loadQueryMetadata(this.catalogName(), this.cube, hierarchies)
    return metadata
  }

  /** The repository arrives as a parameter - callers inject it Vue-side. */
  static async fetchCubes(
    connection: string,
    connectionRepository: ConnectionRepository,
  ): Promise<MDSchemaCube[]> {
    if (!connectionRepository) {
      throw new Error('ConnectionRepository is required')
    }

    const conn = connectionRepository.getConnection(connection) as XmlaConnection
    if (!conn) {
      throw new Error(`Connection ${connection} not found`)
    }

    const api = await conn.getApi()
    const { cubes } = await api.getCubes(conn.catalogName)
    return cubes
  }

  public async setRequestParams(requestParams: XMLARequestParams) {
    this.requestParams = requestParamsFrom(requestParams);
    this.executeCleanup();
    // MDX somebody wrote is theirs; a change in the designer does not replace it.
    if (!this.useMdx) this.mdx = await this.getMdxRequest();
  }

  /**
   * The MDX written in the editor, and whether it is what runs. Taken
   * from the configuration only when the store is built, so an editor that
   * changes them says so here - otherwise the store kept running the
   * designer's query, whatever was typed.
   */
  public setMdx(mdx: string, useMdx: boolean) {
    this.mdx = mdx
    this.useMdx = useMdx
  }

  /** Drilldowns and expansions of hierarchies no longer on their axis are dropped. */
  private executeCleanup() {
    if (this.drilldownHandler) {
      this.drilldownHandler.flushExpands(this.requestParams.columns, this.requestParams.rows)
      this.drilldownHandler.flushDrilldowns(this.requestParams.columns, this.requestParams.rows)
    }
  }

  /*
   * Polling only has to notify: every subscriber refetches through getData.
   * Running the query here as well would send it twice per tick.
   */
  async getOriginalData() {}

  async getData(type: string, requestConfig: any = {}): Promise<any> {
    let request
    let response = null

    // Before the query, not after: an unknown type is not worth a round trip.
    if (type !== 'PivotTable' && type !== 'DataTable' && type !== 'Cellset') {
      throw new Error('Invalid data type')
    }

    if (!this.connectionRepository) {
      throw new Error('ConnectionRepository is not provided to Store Classes')
    }
    const connection = this.connectionRepository.getConnection(
      this.connection,
    ) as any

    if (this.useMdx) {
      request = this.mdx
      // The pivot parser reads the properties even for hand-written MDX.
      if (type === 'PivotTable') await this.queryMetadata([])
    } else {
      request = await this.getMdxRequest(requestConfig)
    }

    const send = (mdx: string) =>
      connection.fetch({
        data: { mdx },
        // A caller that no longer needs the answer can give up on it.
        signal: requestConfig.signal,
      })

    let mdxResponse
    try {
      try {
        mdxResponse = await send(request)
      } catch (error) {
        // A server without writeback refuses UPDATEABLE; asked once, it is left out from then on.
        if (this.useMdx || !this.askUpdateable || !refusesUpdateable(error)) throw error
        this.askUpdateable = false
        request = await this.getMdxRequest(requestConfig)
        mdxResponse = await send(request)
      }
    } catch (error) {
      // What failed did not produce what is on screen; the statement before it did not either.
      // Given up on, it says nothing: the others on this source still show what they had.
      if (!requestConfig.signal?.aborted) this.forgetQuery()
      throw error
    }

    /*
     * A query built without a measure still gets values: the server fills
     * in the cube's default measure. Nobody asked for that one, and the
     * table showed its numbers under no header - so the members come
     * without values, as a pivot with an empty Data area does elsewhere.
     */
    if (!this.useMdx && !this.requestParams.measures.length) withoutCells(mdxResponse)

    const details = this.recordQuery(request, mdxResponse, connection)

    if (type === 'PivotTable') {
      // Pages and chapters of hand-written MDX are known only from the answer.
      await this.queryMetadata(navigatedHierarchies(mdxResponse))
      response = this.parseToPivotTable(mdxResponse, requestConfig)
      if (!response) return null

      /*
       * Copies, not the handler's own lists: it changes those in place, so
       * every answer handed out the same array, and a view that had read
       * it once - the table's set of expanded members - never saw a member
       * added. An expanded member then had no collapse toggle.
       */
      const handler = this.drilldownHandler
      response.tableState = {
        rowsExpandedMembers: [...(handler?.rowsExpandedMembers ?? [])],
        rowsDrilldownMembers: [...(handler?.rowsDrilldownMembers ?? [])],
        columnsExpandedMembers: [...(handler?.columnsExpandedMembers ?? [])],
        columnsDrilldownMembers: [...(handler?.columnsDrilldownMembers ?? [])],
      }
    } else if (type === 'DataTable') {
      response = this.parseToDataTable(mdxResponse)
      if (response) response.timeLevels = await this.timeLevelsOf(mdxResponse)
    } else if (type === 'Cellset') {
      /*
       * Every axis as it came, whatever their number: for a widget that
       * lays the answer out itself, such as the cube. Wrapped, so that an
       * answer without cells is still an object and not the absence of one.
       */
      response = { cellset: parseCellset(mdxResponse) }
    } else {
      throw new Error('Invalid data type')
    }

    if (response && typeof response === 'object') (this.answered ??= new WeakMap()).set(response, details)
    return response
  }

  /*
   * The statement that ran last and what its answer fixed, for whoever
   * shows where a widget's numbers come from; and the statement of each
   * answer handed out, for a widget that shares the store with others that
   * ask it for another shape.
   */
  private lastQuery: QueryDetails | null = null
  /* Made on first use: a store set up without its constructor (a test's) has none yet. */
  private queryListeners?: Set<() => void>

  queryLanguages(): QueryDetails['language'][] {
    return ['MDX']
  }

  private answered?: WeakMap<object, QueryDetails>

  queryDetailsOf(answer: object): QueryDetails[] | undefined {
    const details = this.answered?.get(answer)
    return details && [details]
  }

  queryDetails(): QueryDetails[] {
    return this.lastQuery ? [this.lastQuery] : []
  }

  onQueryDetails(listener: () => void): () => void {
    const listeners = (this.queryListeners ??= new Set())
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  private recordQuery(statement: string, answer: unknown, connection: XmlaConnection): QueryDetails {
    // As they were when the statement ran: the details may be opened after the store moved on.
    const catalog = connection?.catalogName
    const cube = this.cube
    const details = xmlaQueryDetails(answer, {
      statement,
      server: connection?.url,
      connection: (connection as { name?: string } | undefined)?.name || undefined,
      catalog,
      cube,
      source: {
        context: async read => {
          // The store's own metadata only while it reads that cube; it is shared with the explorer.
          const metadata = this.cube === read ? await this.metadataStore() : new MetadataStore()
          if (this.cube !== read) metadata.init(await connection.getApi())
          return metadata.loadCubeContext(catalog, read)
        },
        execute: mdx => connection.fetch({ data: { mdx } }),
      },
    })
    this.lastQuery = details
    this.queryListeners?.forEach(listener => listener())
    return details
  }

  private forgetQuery() {
    if (!this.lastQuery) return
    this.lastQuery = null
    this.queryListeners?.forEach(listener => listener())
  }

  /** The levels of the answer that run through time, from the metadata of its hierarchies. */
  private timeLevelsOf(mdxResponse: unknown): Promise<string[]> {
    return answerTimeLevels(mdxResponse, async hierarchies => {
      const metadata = await this.queryMetadata(hierarchies)
      return { levels: metadata.getLevels() ?? [], dimensions: metadata.getDimensions() ?? [] }
    })
  }

  /** Whether the server takes UPDATEABLE among the cell properties; eMondrian does not. */
  private askUpdateable = true

  async getMdxRequest(requestConfig: any = {}) {
    const metadata = await this.queryMetadata(this.queryHierarchies())
    this.executeCleanup();
    const properties = metadata.getProperties()
    const levels = metadata.getLevels()

    const mdxRequest = await getMdxRequest(
      this.cube,
      this.drilldownHandler?.rowsDrilldownMembers || [],
      this.drilldownHandler?.columnsDrilldownMembers || [],
      this.drilldownHandler?.rowsExpandedMembers || [],
      this.drilldownHandler?.columnsExpandedMembers || [],
      this.requestParams.rows,
      this.requestParams.columns,
      this.requestParams.measures,
      { ...requestConfig, updateable: this.askUpdateable },
      properties,
      this.requestParams.filters,
      levels,
      this.requestParams.pages ?? [],
      this.requestParams.chapters ?? [],
    )

    return mdxRequest
  }

  /** Everything the cube explorer shows. */
  async getMetadata() {
    await this.initPromise
    const metadata = await this.metadataStore()
    await metadata.loadMetadata(this.catalogName(), this.cube)
    return metadata
  }

  public getCubeName(): string {
    return this.cube
  }

  expand(e: DrilldownPayload): any {
    this.drilldownHandler?.handleExpand(e)

    return this.drilldownHandler?.getDrilldownState()
  }

  collapse(e: DrilldownPayload): any {
    this.drilldownHandler?.handleCollapse(e)

    return this.drilldownHandler?.getDrilldownState()
  }

  drilldown(e: DrilldownPayload): any {
    this.drilldownHandler?.handleDrilldown(e)

    return this.drilldownHandler?.getDrilldownState()
  }

  drillup(e: DrilldownPayload): any {
    this.drilldownHandler?.handleDrillup(e, this.metadata?.getLevels?.() ?? [])

    return this.drilldownHandler?.getDrilldownState()
  }

  getConnection() {
    const connectionRepository = (this as any).connectionRepository
    return connectionRepository.getConnection(this.connection)
  }

  changeFilters(e: FilterChangePayload) {

    const originalItem = this.requestParams[e.area]?.find(
      (item) => item.id === e.id
    );

    if (originalItem) {
      originalItem.filters = e.filters;
    }
  }

  private generateUUID(): string {
    // Upper case: the Analysis Services properties this feeds are written
    // that way everywhere else, and the server echoes them back verbatim.
    return randomUUID().toUpperCase();
  }

  /** A statement that changes the cube rather than asks it: writeback and its transaction. */
  private async executeStatement(mdx: string) {
    const connection = this.getConnection()
    try {
      await connection.fetch({
        format: 'Native',
        properties: {
          Timeout: 0,
          VisualMode: 1,
          DbpropMsmdFlattened2: false,
          SafetyOptions: 2,
          Dialect: 'MDX',
          MdxMissingMemberMode: 'Error',
          DbpropMsmdActivityID: this.generateUUID(),
          DbpropMsmdRequestID: this.generateUUID(),
          LocaleIdentifier: 1049,
          DbpropMsmdMDXCompatibility: 1,
        },
        data: { mdx },
      })
    } catch (e) {
      console.error(`Error executing ${mdx}:`, e)
      throw e
    }
  }

  cellUpdate(params: { query: string }) {
    return this.executeStatement(params.query)
  }

  beginTransaction() {
    return this.executeStatement('BEGIN TRANSACTION')
  }

  commitTransaction() {
    return this.executeStatement('COMMIT TRANSACTION')
  }

  rollbackTransaction() {
    return this.executeStatement('ROLLBACK TRANSACTION')
  }

  async callEvent(event: string, params: any) {
    switch (event) {
      case 'expand':
        this.expand(params)
        break
      case 'collapse':
        this.collapse(params)
        break
      // The table's context menu: these had nowhere to go, so the menu did nothing.
      case 'drilldown':
        this.drilldown(params)
        break
      case 'drillup':
        this.drillup(params)
        break
      case 'filterChange':
        this.changeFilters(params)
        break
      case 'cellUpdate':
        await this.cellUpdate(params)
        break
      case 'beginTransaction':
        await this.beginTransaction()
        break
      case 'commitTransaction':
        await this.commitTransaction()
        break
      case 'rollbackTransaction':
        await this.rollbackTransaction()
        break
      default:
        console.warn('Event is not available for this type of store')
    }

    this.notify()
  }

  parseToPivotTable(mdxResponse: any, requestConfig: any = {}): any {
    const properties = this.metadata.getProperties()
    // Read against the axes the request was sent with, not the stored ones.
    const { rows, columns } = queryAxes(
      this.requestParams.rows,
      this.requestParams.columns,
      this.requestParams.measures,
      requestConfig,
      this.requestParams.pages ?? [],
    )
    const params: PivotSliceParams = {
      rows,
      columns,
      measures: this.requestParams.measures,
      properties,
      showRowsProperties: requestConfig.showRowsProperties,
      showColumnsProperties: requestConfig.showColumnsProperties
    }

    const cellset = parseCellset(mdxResponse)
    if (!cellset || cellset.axes.length <= 2) {
      return parseMdxRequest(mdxResponse, params)
    }

    /*
     * Pages and chapters: the whole cellset goes along, so the widget can
     * show any slice without asking again. The table for the first slice
     * is ready-made, for a widget that knows nothing of slices.
     */
    const navigated = new Set(navigatedHierarchiesOf(cellset))
    const levels = (this.metadata.getLevels() ?? []).filter(l => navigated.has(l.HIERARCHY_UNIQUE_NAME))
    const dimensionNames = new Set(levels.map(l => l.DIMENSION_UNIQUE_NAME))
    const dimensions = (this.metadata.getDimensions() ?? []).filter(d => dimensionNames.has(d.DIMENSION_UNIQUE_NAME))

    const first = slicesOf(cellset)[0]
    const table = first
      ? pivotSlice(cellset, first, params)
      : { columns: [], rows: [], cells: [], propertiesRows: [], propertiesCols: [] }
    return {
      ...table,
      cellset,
      sliceParams: params,
      axisMetadata: { levels, dimensions },
    }
  }

  parseToDataTable(mdxResponce: any): any {
    return parseRequestToTable(mdxResponce, 0)
  }

  destroy(): void {
    this.stopPolling()
  }

  static validateConfiguration(configuration: IXmlaStoreConfiguration) {
    if (!configuration?.connection) {
      return false
    }
    if (!configuration?.cube) {
      return false
    }
    return true
  }
}
