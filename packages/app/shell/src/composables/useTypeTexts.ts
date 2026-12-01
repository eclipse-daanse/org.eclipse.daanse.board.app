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

/**
 * What a connection or data source type is called, and what it is for.
 *
 * A type registers under an id - `rest`, `sql_xmla`, `KpiComposer` - which
 * is what a board stores and nothing a reader should have to decode. Its
 * language pack names it: `<namespace>:Type.name` and `<namespace>:Type.summary`,
 * the namespace being the one the type registers with, the same pack that
 * holds its `Fields.*` and `Hints.*`. Where the pack is silent the id and the
 * model's documentation stand in, so a type nobody translated still shows
 * something (#1448).
 */
import { inject } from 'vue'
import {
  type ConnectionRepository,
  identifier as CONNECTION_REPOSITORY,
} from 'org.eclipse.daanse.board.app.lib.api.connection'
import {
  type DatasourceRepository,
  identifier as DATASOURCE_REPOSITORY,
} from 'org.eclipse.daanse.board.app.lib.api.datasource'
import {
  describeModel,
  useRegistrations,
  useTranslation,
} from 'org.eclipse.daanse.board.app.ui.vue.composables'

/** The part of a type's registration this reads - both kinds carry it. */
interface Registered {
  namespace?: string
  Model?: string
}

export interface TypeTexts {
  /** What the type is called - its id where the pack has no name. */
  nameOf(type: string | undefined): string
  /** What it is good for, where anybody said so. */
  summaryOf(type: string | undefined): string | undefined
}

/**
 * The texts of one kind of type.
 *
 * Read on every call, not kept: the language can change, and a type's
 * bundle may bring its pack after the view mounted - the translator the
 * component holds re-renders it when either happens.
 */
export function useTypeTexts(kind: 'connection' | 'datasource'): TypeTexts {
  const { t } = useTranslation('shell')
  const connections = inject<ConnectionRepository | undefined>(CONNECTION_REPOSITORY, undefined)
  const datasources = inject<DatasourceRepository | undefined>(DATASOURCE_REPOSITORY, undefined)

  /*
   * Followed, so a name asked for before the type's bundle registered it
   * is asked again once it has: on a reload into a source's page the
   * header read the id and kept it (#1519).
   */
  const types = useRegistrations(kind === 'connection' ? connections : datasources, () =>
    kind === 'connection' ? connections?.registeredConnections : datasources?.registeredDatasources,
  )

  const registered = (type: string): Registered | undefined => {
    void types.value
    return kind === 'connection'
      ? connections?.getConnectionIdentifiers(type)
      : datasources?.getDatasourceIdentifiers(type)
  }

  /* A text of the type's pack, or nothing when the pack does not hold it. */
  function fromPack(type: string, key: string): string | undefined {
    const namespace = registered(type)?.namespace
    if (!namespace) return undefined
    const full = `${namespace}:${key}`
    const text = t(full, { defaultValue: '' })
    return text && text !== full && text !== key ? text : undefined
  }

  return {
    nameOf: (type) => (type ? (fromPack(type, 'Type.name') ?? type) : ''),
    summaryOf: (type) =>
      type
        ? (fromPack(type, 'Type.summary') ?? describeModel(registered(type)?.Model)?.documentation)
        : undefined,
  }
}
