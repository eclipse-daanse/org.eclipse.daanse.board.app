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

import type { ConnectionRepository } from 'org.eclipse.daanse.board.app.lib.api.connection'
import type { DatasourceRepository } from 'org.eclipse.daanse.board.app.lib.api.datasource'
import type { Connection, Datasource } from 'org.eclipse.daanse.board.app.lib.model.workspace'

/**
 * How a connection and a data source are made, wherever they are made.
 *
 * The two create dialogs did this each in their own words, and creating
 * from one pasted address (#1502) makes both at once. Three copies of the
 * same steps drift - one forgets the tags, another the reference - so the
 * steps are here, and every place that makes one calls them.
 */

export interface ToMake {
  type: string
  name: string
  config: Record<string, unknown>
  /** Empty means "the one the type carries". */
  icon?: string
  tags?: readonly string[]
}

/** Makes a connection, names it, and makes it live where its configuration allows. */
export function makeConnection(repository: ConnectionRepository, wanted: ToMake): Connection {
  const connection = repository.createConnection(wanted.type, { ...wanted.config })
  connection.name = wanted.name.trim()
  /* Storing an empty icon would freeze a default that should follow the type. */
  if (wanted.icon?.trim()) connection.icon = wanted.icon.trim()
  for (const tag of wanted.tags ?? []) connection.tags.add(tag)
  /* A configuration that is not complete yet leaves a connection that is
    modelled but not live. */
  try {
    repository.saveConnection(connection)
  } catch (error) {
    console.warn(`${connection.uid} is not live yet:`, error)
  }
  return connection
}

/**
 * Makes a data source, on a connection where it reads through one.
 *
 * The settings name the connection by uid, which is what a store's own
 * init reads; the model holds the reference.
 */
export function makeDatasource(
  repository: DatasourceRepository,
  wanted: ToMake & { connection?: Connection },
): Datasource {
  const settings = { ...wanted.config }
  if (wanted.connection) settings.connection = wanted.connection.uid
  const datasource = repository.createDatasource(wanted.type, settings)
  datasource.name = wanted.name.trim()
  if (wanted.icon?.trim()) datasource.icon = wanted.icon.trim()
  for (const tag of wanted.tags ?? []) datasource.tags.add(tag)
  if (wanted.connection) datasource.connection = wanted.connection
  /*
   * A type that brings no model - a composer - is configured afterwards, in
   * the editor, and until then its live store cannot be built. That is a
   * half-finished source, not a failed one.
   */
  try {
    repository.saveDatasource(datasource)
  } catch (error) {
    console.warn(`${datasource.uid} is not live yet:`, error)
  }
  return datasource
}
