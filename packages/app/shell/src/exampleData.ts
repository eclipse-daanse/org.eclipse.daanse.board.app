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

/** What the example is called where a person sees it; from the language packs. */
export interface ExampleNames {
  connection: string
  source: string
}

/**
 * An example to start from: a REST connection to JSONPlaceholder and the
 * posts read through it.
 *
 * It used to be seeded into every empty workspace at startup, named
 * "Test Connection 01", so every new board held a connection its owner
 * had not made and was not told about (#1451). It is made on request now -
 * from a new board's first steps - and named as an example, so it is clear
 * what it is and that it can go.
 *
 * Workspaces that already hold the old seed keep it: it is stored with
 * them, and is theirs now.
 *
 * Returns the uid of the source, which is what there is to look at.
 */
export function addExampleData(
  connectionRepository: ConnectionRepository,
  datasourceRepository: DatasourceRepository,
  names: ExampleNames,
): string {
  /*
   * Created without a type, then filled in, then saved once. Creating
   * with the type would build the live object straight away - from a
   * configuration that is not finished yet. A source would be rejected
   * outright for naming no connection.
   */
  const connection = connectionRepository.createConnection('')
  connection.name = names.connection
  connection.type = 'rest'
  connection.config = { url: 'https://jsonplaceholder.typicode.com/' }
  try {
    connectionRepository.saveConnection(connection)
  } catch (error) {
    /* Modelled but not live - a build without the REST connection type. */
    console.warn(`${connection.uid} is not live yet:`, error)
  }

  const source = datasourceRepository.createDatasource('')
  source.name = names.source
  source.type = 'rest'
  source.connection = connection
  source.config = { resourceUrl: 'posts' }
  try {
    datasourceRepository.saveDatasource(source)
  } catch (error) {
    console.warn(`${source.uid} is not live yet:`, error)
  }

  return source.uid as string
}
