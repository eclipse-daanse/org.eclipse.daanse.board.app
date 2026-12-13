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
 * The `$metadata` of the service behind a REST connection, for the settings
 * and the preview of an OData data source (#1442). It is read through the
 * connection itself - the same address, the same headers - and kept per
 * connection instance, so settings and preview open side by side ask once.
 */
import { inject, ref, shallowRef, watch, type Ref } from 'vue'
import { CONNECTION_REPOSITORY, type ConnectionRepository, type IConnection } from 'org.eclipse.daanse.board.app.lib.api.connection'
import { METADATA_PATH, errorMessageOf, parseMetadata, type ODataServiceModel } from 'org.eclipse.daanse.board.app.lib.datasource.odata'

/** Why the metadata could not be read: a key of the language pack, or the service's own words. */
export interface MetadataFailure {
  key: 'unreachable' | 'unreadable' | 'answered'
  message?: string
}

const read = new WeakMap<IConnection, Promise<ODataServiceModel>>()

async function readMetadata(connection: IConnection): Promise<ODataServiceModel> {
  let response: Response
  try {
    // JSON first where the service offers CSDL JSON; most answer XML regardless.
    response = await connection.fetch({ url: METADATA_PATH }, { headers: { Accept: 'application/json, application/xml;q=0.9' } })
  } catch {
    throw { key: 'unreachable' } satisfies MetadataFailure
  }
  const answer = await response.text()
  if (!response.ok) {
    throw { key: 'answered', message: errorMessageOf(answer) ?? `${response.status} ${response.statusText}`.trim() } satisfies MetadataFailure
  }
  try {
    return parseMetadata(answer)
  } catch (e) {
    throw { key: 'unreadable', message: (e as Error).message } satisfies MetadataFailure
  }
}

/** The metadata of a connection, read once per connection instance; a failure is read again. */
export function metadataOf(connection: IConnection, again = false): Promise<ODataServiceModel> {
  const kept = read.get(connection)
  if (kept && !again) return kept
  const reading = readMetadata(connection)
  read.set(connection, reading)
  reading.catch(() => {
    if (read.get(connection) === reading) read.delete(connection)
  })
  return reading
}

/** The service model of the connection with this uid, read again whenever the uid changes. */
export function useServiceModel(connectionUid: () => string | undefined | null) {
  const repository = inject<ConnectionRepository | null>(CONNECTION_REPOSITORY, null)
  const model = shallowRef<ODataServiceModel | null>(null)
  const loading = ref(false)
  const failure: Ref<MetadataFailure | null> = ref(null)
  /** The address of the connection: the service root the paths are read after. */
  const address = ref('')

  async function load(again = false) {
    const uid = connectionUid()
    model.value = null
    failure.value = null
    address.value = ''
    if (!uid || !repository) return
    address.value = String((repository.getConnectionModel?.(uid) as { config?: { url?: unknown } } | undefined)?.config?.url ?? '')
    let connection: IConnection
    try {
      connection = repository.getConnection(uid) as IConnection
    } catch {
      return
    }
    if (!connection) return
    loading.value = true
    try {
      const answer = await metadataOf(connection, again)
      if (connectionUid() === uid) model.value = answer
    } catch (e) {
      if (connectionUid() === uid) failure.value = (e as MetadataFailure)?.key ? (e as MetadataFailure) : { key: 'unreachable' }
    } finally {
      loading.value = false
    }
  }

  watch(connectionUid, () => void load(), { immediate: true })
  return { model, loading, failure, address, reload: () => load(true) }
}
