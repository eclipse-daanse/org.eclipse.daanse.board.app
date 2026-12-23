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

import { computed, inject, onUnmounted, provide, ref, type InjectionKey, type ShallowRef, shallowRef, watchEffect, type Ref } from 'vue'
import { describesQueries, type QueryDescribing, type QueryDetails } from 'org.eclipse.daanse.board.app.lib.core'
import { identifier, type DatasourceRepository } from 'org.eclipse.daanse.board.app.lib.api.datasource'

/**
 * What the widget in a frame last received, as the source handed it out:
 * null after a failed request, undefined until the widget asked anything.
 * The frame provides it, useDatasourceRepository fills it in - so widgets
 * on one source, which may each ask it for another shape, are told apart.
 */
export type ReceivedAnswer = ShallowRef<object | null | undefined>
const RECEIVED: InjectionKey<ReceivedAnswer> = Symbol.for('org.eclipse.daanse.board.app.ui.vue.composables.receivedAnswer')

export function provideReceivedAnswer(): ReceivedAnswer {
  const received: ReceivedAnswer = shallowRef(undefined)
  provide(RECEIVED, received)
  return received
}

export const injectReceivedAnswer = (): ReceivedAnswer | null => inject(RECEIVED, null)

/**
 * Whether a data source gets its data by MDX, and the statements it ran
 * last - for a composer, those of the sources it reads from.
 *
 * Through a listener on the source rather than through EMF: what a source
 * last ran is its runtime state, not a model, and there is nothing for EMF
 * to observe - the same way a widget's data comes. A composer's sources
 * can change under it, so its own notify - a new answer - attaches the
 * listener afresh. And the source itself may not be there yet - its type
 * registers later, or a changed type rebuilds it - so a change of the
 * repository looks it up again.
 */
export function useMdxQueries(datasourceId: Ref<string | undefined>, received?: ReceivedAnswer): {
  runsMdx: Readonly<Ref<boolean>>
  queries: Readonly<Ref<QueryDetails[]>>
} {
  const repository = inject<DatasourceRepository | null>(identifier, null)
  const runsMdx = ref(false)
  const all = shallowRef<QueryDetails[]>([])
  const describing = shallowRef<QueryDescribing | null>(null)
  /* Those of the answer this widget holds, where the source can tell; else what the source ran last. */
  const queries = computed(() => {
    const answer = received?.value
    if (answer === null) return []
    const own = answer && describing.value?.queryDetailsOf?.(answer)
    return own ? own.filter(query => query.language === 'MDX') : all.value
  })

  const repositoryChanges = ref(0)
  const stopRepository = repository?.onChange?.(() => repositoryChanges.value++)
  onUnmounted(() => stopRepository?.())

  watchEffect(onCleanup => {
    void repositoryChanges.value
    runsMdx.value = false
    all.value = []
    describing.value = null
    if (!datasourceId.value || !repository) return
    let source: unknown
    try {
      source = repository.getDatasource(datasourceId.value)
    } catch {
      return
    }
    if (!describesQueries(source)) return
    const described = source
    describing.value = source
    const read = () => {
      runsMdx.value = described.queryLanguages().includes('MDX')
      all.value = described.queryDetails().filter(query => query.language === 'MDX')
    }
    let stop = described.onQueryDetails(read)
    const listenAfresh = () => {
      stop()
      stop = described.onQueryDetails(read)
      read()
    }
    const unsubscribe = (source as { subscribe?: (fn: () => void) => (() => void) | void }).subscribe?.(listenAfresh)
    onCleanup(() => {
      stop()
      if (typeof unsubscribe === 'function') unsubscribe()
    })
    read()
  })

  return { runsMdx, queries }
}
