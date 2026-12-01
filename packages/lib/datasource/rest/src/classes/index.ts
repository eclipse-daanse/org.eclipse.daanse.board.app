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

// import { extractDataByPath } from "@/utils/helpers";
import { inject, injectable } from '@eclipse-daanse/tsm'
import {
  BaseDatasource,
  IBaseConnectionConfiguration,
  type ConfigurationOf,
} from 'org.eclipse.daanse.board.app.lib.datasource.base'
import { CONNECTION_REPOSITORY,
  identifier,
  type IConnection,
  ConnectionRepository,} from 'org.eclipse.daanse.board.app.lib.api.connection'
import { ComputedStoreParameter } from 'org.eclipse.daanse.board.app.lib.variables'
import helpers from 'org.eclipse.daanse.board.app.lib.utils.helpers'

/* The configuration is the model's; see ../gen. */
export type { IRestStoreConfiguration } from '../gen/IRestStoreConfiguration'
import type { IRestStoreConfiguration } from '../gen/IRestStoreConfiguration'
import { resolveResourceUrl } from '../resolveResourceUrl'

/** What a read asked for, and what came back - see RestStore.describeLastRead. */
export interface ReadReport {
  /** The whole address that was asked, the connection's part included. */
  url: string
  ok: boolean
  /** The HTTP status, where an answer came back at all. */
  status?: number
  statusText?: string
  /** An answer came back, and it was not JSON. */
  notJson?: boolean
  /** The first lines of an answer that was not the data. */
  excerpt?: string
  /** Why no answer came back - a refused connection, a blocked request. */
  error?: string
}

/* Enough of an answer to say what it is, not so much it fills the pane. */
const EXCERPT_LINES = 8
const EXCERPT_CHARACTERS = 600

function excerptOf(text: string): string {
  const lines = text.split(/\r?\n/).slice(0, EXCERPT_LINES).join('\n')
  return lines.length > EXCERPT_CHARACTERS ? `${lines.slice(0, EXCERPT_CHARACTERS)}…` : lines
}

@injectable()
export class RestStore extends BaseDatasource {
  private connection: any
  private resourceUrl: ComputedStoreParameter | null = null
  /* The address as configured, its `$variables` still in it. */
  private resourceTemplate = ''
  private selectedJSONValue?: string

  @inject(CONNECTION_REPOSITORY)
  private connectionRepository!: ConnectionRepository

  init(configuration: ConfigurationOf<IRestStoreConfiguration>) {
    super.init(configuration)

    this.connection = configuration.connection

    this.resourceTemplate = configuration.resourceUrl ?? ''
    this.resourceUrl = super.initVariable(this.resourceTemplate)

    this.selectedJSONValue = configuration.selectedJSONValue
    this.pollingInterval = configuration.pollingInterval ?? 5000
    if (this.pollingEnabled) {
      this.startPolling(this.pollingInterval)
    }
  }

  //   async getData<T extends keyof DataMap>(type: T): Promise<DataMap[T]> {
  async getData(type: string): Promise<any> {
    let response = null
    if (!this.connectionRepository) {
      throw new Error('ConnectionRepository is not provided to Store Classes')
    }
    try {
      /*
       * Through the one reader, not a second request for the same
       * address. Both of these fetched and parsed the whole answer on
       * their own, and the preview calls both - so opening a rest
       * source asked its endpoint twice for the same bytes.
       */
      const data = await this.getOriginalData()

      response = data

      // TODO: Restore after creating utils
      if (this.selectedJSONValue) {
        response = helpers.extractDataByPath(data, this.selectedJSONValue)
      }
      if (type === 'DataTable') {
        response = this.parseToDataTable(response)
      } else if (type === 'object') {
        // Do nothing
      } else if (type === 'string') {
        response = JSON.stringify(response)
      }
      return response
    } catch (e: any) {
      console.log(e)
      console.warn('Invalid resource URL', e.name)
    }
    return response
  }

  /**
   * What the last read asked for, and how it went.
   *
   * A read that failed used to answer undefined and say why only in the
   * console - the preview could show "nothing came back" and no more. And
   * an endpoint that refused with a JSON body of its own (Open-Meteo's
   * `{"error": true, "reason": ...}` with a 400) was handed on as the data,
   * as if it had answered. Kept here so whoever shows the answer can show
   * the address that was asked and what came back instead (#1456).
   */
  private lastRead?: ReadReport

  describeLastRead(): ReadReport | undefined {
    return this.lastRead
  }

  /* The address as the connection completes it - its own address in front. */
  private requestedUrl(connection: unknown, path: string): string {
    let base: unknown
    try {
      const model = this.connectionRepository.getConnectionModel?.(this.connection) as
        | { config?: { url?: unknown } }
        | undefined
      base = model?.config?.url
    } catch {
      /* A repository without stored models - the live connection still knows. */
    }
    base ??= (connection as { url?: unknown } | undefined)?.url
    return `${typeof base === 'string' ? base : ''}${path}`
  }

  /**
   * The address with its variables put in, a parameter's value encoded as
   * the settings encode one typed by hand (#1501) - see resolveResourceUrl.
   */
  private resolvedPath(): string {
    const parameter = this.resourceUrl
    if (!parameter) return ''
    /*
     * Read for what reading it does besides (#1505): the parameter follows the
     * variables it names, so a changed one reads the source again. The
     * same one read per request as before - no subscription is added.
     */
    void parameter.value
    return resolveResourceUrl(this.resourceTemplate, (name) => {
      const value = parameter.storage?.getVariable(name)?.value
      return value === undefined ? undefined : value
    })
  }

  async getOriginalData() {
    // const connectionRepository = this.container.get(
    //   identifier,
    // ) as ConnectionRepository
    if (!this.connectionRepository) {
      throw new Error('ConnectionRepository is not provided to Store Classes')
    }
    const path = this.resolvedPath()
    let url = path
    try {
      const connection = this.connectionRepository.getConnection(
        this.connection,
      ) as IConnection
      url = this.requestedUrl(connection, path)
      const req: Response = await connection.fetch({ url: path })
      const text = await req.text()
      if (!req.ok) {
        this.lastRead = { url, ok: false, status: req.status, statusText: req.statusText, excerpt: excerptOf(text) }
        return undefined
      }
      try {
        const data = JSON.parse(text)
        this.lastRead = { url, ok: true, status: req.status, statusText: req.statusText }
        return data
      } catch {
        this.lastRead = {
          url,
          ok: false,
          status: req.status,
          statusText: req.statusText,
          notJson: true,
          excerpt: excerptOf(text),
        }
        return undefined
      }
    } catch (e: any) {
      console.warn('Invalid resource URL', e.name)
      this.lastRead = { url, ok: false, error: e?.message ? String(e.message) : String(e) }
    }
  }

  // TODO: Add proper typing and imports for interfaces
  // parseToDataTable(data: any): IDataTable {
  parseToDataTable(data: any): any {
    if (!Array.isArray(data)) return { items: [], headers: [], rows: [] }
    const headers: string[] = ['index']
    const rows: any[] = []
    const items = data.map((item: any, index: number) => {
      if (typeof item !== 'object') return {}
      // const row: IDataTableRow = {
      const row: any = {
        index,
      }
      for (const key in item) {
        if (typeof item[key] === 'object' || Array.isArray(item[key])) continue
        if (!headers.includes(key)) {
          headers.push(key)
        }
        row[key] = item[key]
      }
      return row
    })
    // items.forEach((item: IDataTableRow, index:number) => {
    items.forEach((item: any, index: number) => {
      rows[index] = []
      headers.forEach((header: string) => {
        rows[index].push(item[header])
      })
    })
    return { items, headers, rows }
  }

  callEvent(event: string, params: any) {
    console.warn(
      `Event "${event}" is not available for this type of store`,
      params,
    )
  }

  destroy(): void {
    this.stopPolling()
  }

  static validateConfiguration(configuration: IRestStoreConfiguration) {
    if (!configuration.connection) {
      return false
    }

    if (!configuration.resourceUrl) {
      return false
    }

    return true
  }
}
