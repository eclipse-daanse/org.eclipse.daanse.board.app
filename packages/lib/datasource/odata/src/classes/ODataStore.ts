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

import { injectable, inject } from '@eclipse-daanse/tsm'
import { type ConfigurationOf, BaseDatasource } from 'org.eclipse.daanse.board.app.lib.datasource.base'
import { CONNECTION_REPOSITORY, type IConnection, ConnectionRepository } from 'org.eclipse.daanse.board.app.lib.api.connection'
import type { ComputedStoreParameter } from 'org.eclipse.daanse.board.app.lib.variables'
import type { IODataStoreConfiguration } from '../gen/IODataStoreConfiguration'
import { DEFAULT_TOP } from '../defaults'
import { MAX_PAGES, errorMessageOf, nextPathOf, pageOf, queryPath, tableOf, type ODataQuery, type ODataRow } from '../query'

/** What the store says when it could not read: for the preview and the settings. */
export interface ODataFailure {
  status?: number
  message: string
}

/**
 * An entity set of an OData v4 service as a data source (#1442): a GET
 * through the REST connection whose address is the service root, with the
 * system query options of the configuration. Pages the service cuts are
 * followed up to $top. One read is shared by all that ask while it runs.
 */
@injectable()
export class ODataStore extends BaseDatasource {
  private connection = ''
  private query: ODataQuery = {}
  /* The filter may name variables; its value is computed at each read. */
  private filter: ComputedStoreParameter | null = null
  private reading?: Promise<ODataRow[]>
  /** Why the last read failed, if it did. */
  lastFailure?: ODataFailure

  @inject(CONNECTION_REPOSITORY)
  private connectionRepository!: ConnectionRepository

  static validateConfiguration(configuration: IODataStoreConfiguration) {
    return !!configuration.connection && !!String(configuration.entitySet ?? '').trim()
  }

  init(configuration: ConfigurationOf<IODataStoreConfiguration>) {
    super.init(configuration)
    this.connection = configuration.connection ?? ''
    this.query = {
      entitySet: configuration.entitySet,
      select: configuration.select,
      orderBy: configuration.orderBy,
      expand: configuration.expand,
      top: configuration.top ?? DEFAULT_TOP,
      skip: configuration.skip,
    }
    this.filter = super.initVariable(configuration.filter ?? '')
    if (this.pollingEnabled) this.startPolling(this.pollingInterval)
  }

  /** The path of the query after the service root, variables replaced. */
  get path(): string {
    return queryPath({ ...this.query, filter: this.filter?.value ?? '' })
  }

  private read(): Promise<ODataRow[]> {
    if (this.reading) return this.reading
    const reading = this.readPages()
    this.reading = reading
    void reading
      .then(() => (this.lastFailure = undefined))
      .catch((e: Error & { status?: number }) => (this.lastFailure = { status: e.status, message: e.message }))
      .finally(() => {
        if (this.reading === reading) this.reading = undefined
      })
    return reading
  }

  private async readPages(): Promise<ODataRow[]> {
    const connection = this.connectionRepository.getConnection(this.connection) as IConnection
    const top = Number(this.query.top ?? 0) > 0 ? Math.floor(Number(this.query.top)) : 0
    const rows: ODataRow[] = []
    let path: string | null = this.path
    for (let page = 0; path && page < MAX_PAGES; page++) {
      // Only Accept: any other header makes the request preflighted, and many services refuse that.
      const response = await connection.fetch({ url: path }, { headers: { Accept: 'application/json' } })
      const answer = await response.text()
      if (!response.ok) {
        throw Object.assign(new Error(errorMessageOf(answer) ?? (answer.slice(0, 200) || response.statusText)), { status: response.status })
      }
      let body: unknown
      try {
        body = JSON.parse(answer)
      } catch {
        throw Object.assign(new Error('The service did not answer JSON.'), { status: response.status })
      }
      const { rows: pageRows, nextLink } = pageOf(body)
      rows.push(...pageRows)
      if (top && rows.length >= top) return rows.slice(0, top)
      path = nextPathOf(nextLink, String(this.query.entitySet ?? ''))
    }
    return rows
  }

  async getOriginalData(): Promise<ODataRow[]> {
    return this.read().catch(() => [])
  }

  async getData(type: string): Promise<unknown> {
    const rows = await this.getOriginalData()
    if (type === 'DataTable') return tableOf(rows)
    if (type === 'string') return JSON.stringify(rows)
    return rows
  }

  /* No events of its own: a new read is a changed variable, polling or a reload. */
  callEvent(): void {}

  destroy(): void {
    this.stopPolling()
  }
}

export type { IODataStoreConfiguration }
