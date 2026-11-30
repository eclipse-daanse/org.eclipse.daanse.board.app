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
 * Creating a connection.
 *
 * The type comes first because its model is what says which fields exist
 * and what each is for - see CreateWizard for the two steps, and modelDocs
 * for where the descriptions come from.
 */
import { computed, inject, ref, watch, type Component } from 'vue'
import {
  type ConnectionRepository,
  identifier as CONNECTION_REPOSITORY,
} from 'org.eclipse.daanse.board.app.lib.api.connection'
import {
  identifier as WORKSPACE,
  type Workspace,
} from 'org.eclipse.daanse.board.app.lib.model.workspace'
import {
  describeModel,
  missingFields,
  useEList,
  useRegistrations,
  useTranslation,
} from 'org.eclipse.daanse.board.app.ui.vue.composables'
import { DIconPicker, DInput } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { useTypeTexts } from '../../composables/useTypeTexts'
import CreateWizard from '../datasources/CreateWizard.vue'
import ModelFields from '../datasources/ModelFields.vue'
import TagInput from '../datasources/TagInput.vue'

const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{ created: [uid: string] }>()
const { t } = useTranslation('shell')

const connections = inject<ConnectionRepository>(CONNECTION_REPOSITORY)!
const workspace = inject<Workspace>(WORKSPACE)!
const held = useEList(workspace, (w) => w.connections)

const type = ref('')
const name = ref('')
const icon = ref('')
const tags = ref<string[]>([])
const config = ref<Record<string, unknown>>({})

/* A type whose bundle activates after the dialog mounted is offered too. */
const types = useRegistrations(connections, () => connections.registeredConnections)

const groups = computed(() => [{ label: t('Connection.types'), types: types.value }])

/* Named and described by the type's language pack, the model as fallback (#1448). */
const { nameOf, summaryOf } = useTypeTexts('connection')

const iconOf = (each: string) => connections.getConnectionIdentifiers(each)?.icon ?? 'link'

const doc = computed(() =>
  type.value ? describeModel(connections.getConnectionIdentifiers(type.value)?.Model) : undefined,
)

/*
 * A type that knows more than its model can say brings its own form - XMLA
 * offers the server's catalogues. Everyone else is asked what the model
 * declares.
 */
const createForm = computed(() => {
  const identifier = type.value ? connections.getConnectionIdentifiers(type.value)?.Create : undefined
  if (!identifier) return undefined
  try {
    return connections.resolveIdentifier<Component>(identifier)
  } catch (error) {
    console.warn(`create form of "${type.value}" not available:`, error)
    return undefined
  }
})

/* Every tag already in use, so the same thing is not filed twice under two
  spellings. */
const knownTags = computed(() => {
  const all = new Set<string>()
  for (const connection of held.value as any[]) {
    for (const tag of connection.tags ?? []) all.add(tag)
  }
  return [...all].sort()
})

/* A new type is a new set of fields; what was typed for the old one does
  not belong to it. */
watch(type, () => {
  config.value = {}
})

/* Opening again starts over rather than resuming a form nobody finished. */
watch(open, (isOpen) => {
  if (!isOpen) return
  type.value = ''
  name.value = ''
  icon.value = ''
  tags.value = []
  config.value = {}
})

/** Every field the model marks as required has to hold something. */
const missing = computed(() => missingFields(doc.value, config.value))

const namespace = computed(() => connections.getConnectionIdentifiers(type.value)?.namespace)

const ready = computed(() => !!type.value && !!name.value.trim() && !missing.value.length)

function create() {
  if (!ready.value) return
  const connection = connections.createConnection(type.value, { ...config.value })
  connection.name = name.value.trim()
  /* Empty means "the one the type carries" - storing that here would freeze
    a default that should follow the type. */
  if (icon.value.trim()) connection.icon = icon.value.trim()
  for (const tag of tags.value) connection.tags.add(tag)
  /* Same as for a data source: a configuration that is not complete yet
    leaves a connection that is modelled but not live. */
  try {
    connections.saveConnection(connection)
  } catch (error) {
    console.warn(`${connection.uid} is not live yet:`, error)
  }
  open.value = false
  emit('created', connection.uid as string)
}
</script>

<template>
  <CreateWizard
    v-model="open"
    v-model:type="type"
    :title="t('Connection.create')"
    :lead="t('Connection.createLead')"
    :groups="groups"
    :name-of="nameOf"
    :summary-of="summaryOf"
    :icon-of="iconOf"
    :ready="ready"
    @create="create"
  >
    <template #setup>
      <DInput
        v-model="name"
        :label="t('Editor.name')"
        :placeholder="t('Connection.namePlaceholder')"
        :hint="t('Connection.nameHint')"
        stacked
        required
      />

      <DIconPicker
        v-model="icon"
        :label="t('Editor.icon')"
        :fallback="iconOf(type)"
        :hint="t('Editor.iconHint')"
      />

      <TagInput
        v-model="tags"
        :label="t('Editor.tags')"
        :hint="t('Connection.tagsHint')"
        :known="knownTags"
      />

      <component :is="createForm" v-if="createForm" :config="config" />
      <ModelFields v-else :doc="doc" :config="config" :namespace="namespace" />
    </template>
  </CreateWizard>
</template>

<style scoped>


</style>
