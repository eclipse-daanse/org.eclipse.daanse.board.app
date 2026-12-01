<!--
Copyright (c) 2025 Contributors to the Eclipse Foundation.

This program and the accompanying materials are made
available under the terms of the Eclipse Public License 2.0
which is available at https://www.eclipse.org/legal/epl-2.0/

SPDX-License-Identifier: EPL-2.0

Contributors:
    Smart City Jena
-->
<script setup lang="ts">
import { inject, computed, onMounted, ref } from 'vue'
import {
  ConnectionRepository,
  identifier,
} from 'org.eclipse.daanse.board.app.lib.api.connection'
import { DButton, DIconPicker, DInput, DSelect } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { useTypeTexts } from '../../composables/useTypeTexts'
import TechnicalDetails from '../common/TechnicalDetails.vue'
import TagInput from '../datasources/TagInput.vue'
import { useRegistrations, useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'

const props = withDefaults(
  defineProps<{
    itemId: string
    /**
     * Which half of a connection is shown.
     *
     * Only a type that registers a Preview has two; for everyone else the
     * page offers one tab and this stays at its default.
     */
    view?: 'settings' | 'preview'
  }>(),
  { view: 'settings' },
)

/*
 * `createDatasource` is a preview's: what it shows, asked to become a data
 * source on this connection. The editor adds which connection that is and
 * carries it up to the page that holds the dialog, as DatasourceEditor
 * does for a catalogue hit (#1161).
 */
const emit = defineEmits<{
  close: []
  createDatasource: [
    proposal: { connection: string; type?: string; name?: string; config?: Record<string, unknown> },
  ]
}>()

function createDatasource(proposal: { type?: string; name?: string; config?: Record<string, unknown> }) {
  emit('createDatasource', { ...proposal, connection: props.itemId })
}
const { t } = useTranslation('shell')

const connectionProxy = ref({} as any)

const connectionRepository = inject<ConnectionRepository>(identifier)!

const availableConnections = useRegistrations(
  connectionRepository,
  () => connectionRepository.registeredConnections,
)

/* The types by name, the id kept as the value a board stores (#1448). */
const { nameOf } = useTypeTexts('connection')
const typeOptions = computed(() =>
  availableConnections.value.map((each: string) => ({ value: each, label: nameOf(each) })),
)

/*
 * Edited on a copy and committed on Save, the way it always was - what
 * changed is only where the copy comes from and where it goes back to.
 */
onMounted(() => {
  const connection = connectionRepository.getConnectionModel(props.itemId)
  connectionProxy.value = connection
    ? {
        uid: connection.uid,
        name: connection.name,
        type: connection.type,
        icon: connection.icon ?? '',
        tags: [...(connection.tags ?? [])],
        config: JSON.parse(JSON.stringify(connection.config ?? {})),
      }
    : { tags: [] }
})

/* What the connection's type registered, followed: the type's bundle may
  register it after this editor mounted, on a reload into its page (#1519). */
const identifiers = useRegistrations(connectionRepository, () =>
  connectionProxy.value.type
    ? connectionRepository.getConnectionIdentifiers(connectionProxy.value.type)
    : undefined,
)

const typeIcon = computed(() => identifiers.value?.icon ?? 'link')

/* Every tag already in use, so the same thing is not filed twice. */
const knownTags = computed(() => {
  const all = new Set<string>()
  for (const connection of connectionRepository.getConnections() as any[]) {
    for (const tag of connection.tags ?? []) all.add(tag)
  }
  return [...all].sort()
})

const settingsComponent = computed(() => {
  const registered = identifiers.value
  if (!registered) return null

  return connectionRepository.resolveIdentifier(registered.Settings)
})

/* Absent for every type that has nothing to look at, which is most of them. */
const previewComponent = computed(() => {
  const registered = identifiers.value
  if (!registered?.Preview) return null

  return connectionRepository.resolveIdentifier(registered.Preview)
})

const saveConnection = () => {
  const connection = connectionRepository.getConnectionModel(props.itemId)
  if (connection) {
    connection.name = connectionProxy.value.name
    connection.type = connectionProxy.value.type
    connection.icon = connectionProxy.value.icon?.trim() || undefined
    /* Replaced wholesale: the EList is the model's, the array was a copy. */
    connection.tags.clear()
    for (const tag of connectionProxy.value.tags ?? []) connection.tags.add(tag)
    connection.config = connectionProxy.value.config
    connectionRepository.saveConnection(connection)
  }
  emit('close')
}
</script>
<template>
  <!-- The frame, the heading and the tabs belong to the page around this -->
  <div class="editor" :class="{ 'editor--preview': view === 'preview' }">
    <template v-if="view === 'settings'">
      <div class="editor__fields">
        <DInput v-model="connectionProxy.name" :label="t('Editor.name')" />
        <DSelect v-model="connectionProxy.type" :label="t('Editor.type')" :options="typeOptions" value-key="value" label-key="label" />
        <!-- What the type needs comes right after what it is called: the
          address or path is what a person opens the settings for (#1457) -->
        <component :is="settingsComponent" :config="connectionProxy.config" />
        <DIconPicker
          v-model="connectionProxy.icon"
          :label="t('Editor.icon')"
          :fallback="typeIcon"
          :hint="t('Editor.iconHint')"
        />
        <TagInput
          v-model="connectionProxy.tags"
          :label="t('Editor.tags')"
          :hint="t('Connection.tagsHint')"
          :known="knownTags"
        />
        <TechnicalDetails :uid="connectionProxy.uid" />
      </div>
      <div class="editor__actions">
        <DButton intent="quiet" @click="$emit('close')">{{ t('common:Action.close') }}</DButton>
        <DButton intent="primary" @click="saveConnection">{{ t('common:Action.save') }}</DButton>
      </div>
    </template>

    <!-- The saved connection, not the draft: what is on offer here is read
      through the connection the rest of the app holds, and a half-typed
      address would only fail to answer. -->
    <template v-else>
      <div class="editor__preview">
        <component :is="previewComponent" :item-id="itemId" @create-datasource="createDatasource" />
      </div>
    </template>
  </div>
</template>

<style scoped>
.editor {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* Only the preview fills the pane; the settings keep the height they had. */
.editor--preview {
  height: 100%;
  min-height: 0;
}

.editor__preview {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  overflow: auto;
}

.editor__fields {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: 620px;
}




.editor__actions {
  display: flex;
  justify-content: flex-end;
  gap: 7px;
}
</style>
