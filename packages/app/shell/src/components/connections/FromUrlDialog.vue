<!--
Copyright (c) 2026 Contributors to the Eclipse Foundation.

This program and the accompanying materials are made
available under the terms of the Eclipse Public License 2.0
which is available at https://www.eclipse.org/legal/epl-2.0/

SPDX-License-Identifier: EPL-2.0

Contributors:
    Smart City Jena
-->
<script setup lang="ts">
/**
 * "Create from URL" (#1502): the frame, and the making.
 *
 * What a pasted address is - where its base ends, what reads it - is the
 * business of the connection type that offers this, through its `FromUrl`
 * form. The shell knows none of it. It hands the form the connections
 * there are, so one that fits is reused, and makes what the form proposes
 * with the same steps as the two create dialogs (makeModelled).
 */
import { computed, inject, ref, watch, type Component } from 'vue'
import {
  type ConnectionRepository,
  type FromUrlProposal,
  identifier as CONNECTION_REPOSITORY,
} from 'org.eclipse.daanse.board.app.lib.api.connection'
import {
  type DatasourceRepository,
  type RecognisedSource,
  type RecognitionInput,
  type SourceRecogniser,
  identifier as DATASOURCE_REPOSITORY,
} from 'org.eclipse.daanse.board.app.lib.api.datasource'
import {
  identifier as WORKSPACE,
  type Connection,
  type Workspace,
} from 'org.eclipse.daanse.board.app.lib.model.workspace'
import { DModal } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { useEList, useRegistrations, useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import { useTypeTexts } from '../../composables/useTypeTexts'
import { makeConnection, makeDatasource } from '../../composables/makeModelled'

const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{ created: [uid: string] }>()
const { t } = useTranslation('shell')

const connections = inject<ConnectionRepository>(CONNECTION_REPOSITORY)!
const datasources = inject<DatasourceRepository>(DATASOURCE_REPOSITORY)!
const workspace = inject<Workspace>(WORKSPACE)!
const held = useEList(workspace, (w) => w.connections)

/** The connection type that offers a form for this, and the form. */
const connectionTypes = useRegistrations(connections, () => connections.registeredConnections)
const offered = computed(() => {
  void connectionTypes.value
  return findFromUrl(connections)
})

/*
 * The source types that read a path below that kind of connection, with
 * their names - what an address cut into base and path can become. A type
 * that reads otherwise is offered only where it recognised the address
 * (#1515): given `{ resourceUrl }` it would be modelled, but not live.
 */
const { nameOf } = useTypeTexts('datasource')
const sourceTypes = computed(() => {
  const kind = offered.value?.type
  if (!kind) return []
  return datasources.registeredDatasources
    .filter((type) => {
      const identifiers = datasources.getDatasourceIdentifiers(type)
      return !!identifiers?.readsPath && !!identifiers.connections?.includes(kind)
    })
    .map((type) => ({ type, label: nameOf(type) }))
})

/*
 * Whether the pasted address is a service a type reads (#1512): every type
 * that brings a recogniser is asked, and what they claim is offered, the
 * surest first. A recogniser that fails costs its own type the offer.
 */
function recognise(answer: RecognitionInput): RecognisedSource[] {
  const found: RecognisedSource[] = []
  for (const type of datasources.registeredDatasources ?? []) {
    const symbol = datasources.getDatasourceIdentifiers(type)?.Recognise
    if (!symbol) continue
    try {
      const claim = datasources.resolveIdentifier<SourceRecogniser>(symbol)?.(answer)
      if (claim && claim.score > 0) found.push({ ...claim, type, label: nameOf(type) })
    } catch (error) {
      console.warn(`recogniser of "${type}" failed:`, error)
    }
  }
  return found.sort((a, b) => b.score - a.score)
}

const known = computed(() =>
  (held.value as Connection[]).map((each) => ({
    uid: each.uid as string,
    name: each.name as string | undefined,
    type: each.type as string | undefined,
    config: each.config as { url?: unknown } | undefined,
  })),
)

/*
 * The connection the form chose to reuse was removed meanwhile. The form
 * follows the connections there are and now proposes a new one; nothing
 * is made from the old proposal, and the person is told why.
 */
const lost = ref(false)
watch(open, () => {
  lost.value = false
})

function create(proposal: FromUrlProposal) {
  let connection: Connection | undefined
  if ('reuse' in proposal.connection) {
    const uid = proposal.connection.reuse
    connection = (held.value as Connection[]).find((each) => each.uid === uid)
  } else {
    connection = makeConnection(connections, proposal.connection)
  }
  lost.value = !connection
  if (!connection) return
  const source = makeDatasource(datasources, { ...proposal.datasource, connection })
  open.value = false
  emit('created', source.uid as string)
}
</script>

<script lang="ts">
/** The first registered connection type with a FromUrl form, resolved. */
export function findFromUrl(
  repository: ConnectionRepository,
): { type: string; form: Component } | undefined {
  for (const type of repository.registeredConnections ?? []) {
    const symbol = repository.getConnectionIdentifiers(type)?.FromUrl
    if (!symbol) continue
    try {
      const form = repository.resolveIdentifier<Component>(symbol)
      if (form) return { type, form }
    } catch (error) {
      console.warn(`create-from-URL form of "${type}" not available:`, error)
    }
  }
  return undefined
}
</script>

<template>
  <DModal v-model="open" size="lg" :title="t('Tree.fromUrl')">
    <p v-if="lost" class="from-url-lost" role="alert" data-lost>{{ t('Tree.fromUrlLost') }}</p>
    <component
      :is="offered.form"
      v-if="offered && open"
      :connections="known"
      :source-types="sourceTypes"
      :recognise="recognise"
      @create="create"
      @cancel="open = false"
    />
  </DModal>
</template>

<style scoped>
.from-url-lost {
  margin: 0 0 12px;
  padding: 8px 10px;
  border-left: 3px solid var(--color-warn);
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  color: var(--color-fg);
}
</style>
