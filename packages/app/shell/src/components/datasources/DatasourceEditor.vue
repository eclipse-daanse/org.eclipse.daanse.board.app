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
  DatasourceRepository,
  identifier,
} from 'org.eclipse.daanse.board.app.lib.api.datasource'
import {
  identifier as WORKSPACE,
  type Workspace,
} from 'org.eclipse.daanse.board.app.lib.model.workspace'
import { useEList, useRegistrations, useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import { cloneDeep } from 'lodash'
import { DButton, DIconPicker, DInput, DSelect } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { useTypeTexts } from '../../composables/useTypeTexts'
import TechnicalDetails from '../common/TechnicalDetails.vue'
import TagInput from './TagInput.vue'

const props = withDefaults(
  defineProps<{
    itemId: string
    /**
     * Which view the type's tabs are on.
     *
     * The settings and the data used to sit side by side in one strip.
     * The page around this makes them tabs, because reading the data and
     * changing the settings are two different visits.
     *
     * 'settings' is the one the shell adds; anything else is a view the
     * type declared, or 'preview' for a type that declared none (#1178).
     */
    view?: string
  }>(),
  { view: 'settings' },
)

const datasourceProxy = ref({} as any)

const datasourceRepository = inject<DatasourceRepository>(identifier)!
const workspace = inject<Workspace>(WORKSPACE)!
const connections = useEList(workspace, (w) => w.connections)
/* A composer's settings pick the sources it reads from. */
const dataSources = useEList(workspace, (w) => w.datasources)

/*
 * What the source's type registered, followed rather than read once: on a
 * reload into this page the editor mounts before the type's bundle has
 * registered it, and a plain computed kept the nothing it found then - no
 * preview, no settings, the id for a name (#1519).
 */
const identifiers = useRegistrations(datasourceRepository, () =>
  datasourceProxy.value.type
    ? datasourceRepository.getDatasourceIdentifiers(datasourceProxy.value.type)
    : undefined,
)

const typeIcon = computed(() => identifiers.value?.icon ?? 'database')

/* Every tag already in use, so the same thing is not filed twice. */
const knownTags = computed(() => {
  const all = new Set<string>()
  for (const source of dataSources.value as any[]) {
    for (const tag of source.tags ?? []) all.add(tag)
  }
  return [...all].sort()
})

const availableDatasources = useRegistrations(
  datasourceRepository,
  () => datasourceRepository.registeredDatasources,
)

/* The types by name, the id kept as the value a board stores (#1448). */
const { nameOf } = useTypeTexts('datasource')
const typeOptions = computed(() =>
  availableDatasources.value.map((each: string) => ({ value: each, label: nameOf(each) })),
)

/*
 * Edited on a copy and committed on Save, the way it always was - what
 * changed is only where the copy comes from and where it goes back to.
 */
const load = () => {
  const dataSource = datasourceRepository.getDatasourceModel(props.itemId)
  datasourceProxy.value = dataSource
    ? {
        uid: dataSource.uid,
        name: dataSource.name,
        type: dataSource.type,
        icon: dataSource.icon ?? '',
        tags: [...(dataSource.tags ?? [])],
        config: cloneDeep(dataSource.config ?? {}),
      }
    : { tags: [] }
  saved.value = JSON.stringify(datasourceProxy.value.config ?? {})
}

/*
 * Set when the settings were stored but the live source could not be built
 * from them - a composer told too little to compose, say. The editor stays
 * open and says so, next to the fields its settings mark as missing; it
 * used to close on an uncaught error and show nothing at all.
 */
const notLive = ref(false)

/*
 * What the configuration was when it was last loaded or saved, as text.
 *
 * A preview edits the copy - the query a person builds there is a change
 * to the source - and it used to vanish with the tab: nothing said it had
 * not been kept, and the only way to keep it was the Save of another tab.
 * Comparing against this is what lets the preview say so and offer Save.
 * Saving there is deliberate, not automatic: every step of building a
 * query would otherwise rebuild the live store and every widget on it.
 */
const saved = ref('{}')
const unsaved = computed(() => JSON.stringify(datasourceProxy.value.config ?? {}) !== saved.value)

onMounted(load)

/* The preview holds the query it shows in state of its own, so going back
  to the saved version builds it afresh. */
const discarded = ref(0)
const discard = () => {
  load()
  discarded.value += 1
}

/**
 * Applies the copy to the source and keeps editing. Answers whether the live
 * source could be built from it, which is what decides the editor closes.
 */
const commit = () => {
  notLive.value = false
  const dataSource = datasourceRepository.getDatasourceModel(props.itemId)
  if (dataSource) {
    dataSource.name = datasourceProxy.value.name
    dataSource.type = datasourceProxy.value.type
    dataSource.icon = datasourceProxy.value.icon?.trim() || undefined
    /* Replaced wholesale: the EList is the model's, the array was a copy. */
    dataSource.tags.clear()
    for (const tag of datasourceProxy.value.tags ?? []) dataSource.tags.add(tag)
    /*
     * A copy, as load() takes one: the preview goes on editing the draft's
     * configuration in place, and handed over itself, the next change made
     * there was in the stored source at once - Save or not, and with no
     * "not saved" left to say so after the source was opened again.
     */
    dataSource.config = cloneDeep(datasourceProxy.value.config)
    /* The settings name the connection by id; the model holds the reference. */
    dataSource.connection = connections.value.find(
      (connection) => connection.uid === datasourceProxy.value.config?.connection,
    )
    try {
      datasourceRepository.saveDatasource(dataSource)
    } catch (error) {
      console.warn(`${dataSource.uid} is not live yet:`, error)
      notLive.value = true
    }
    /* saveDatasource writes the configuration to the model before it builds
      the store from it, so what the editor holds is what is stored - also
      when the store could not be built, which is what notLive says. */
    saved.value = JSON.stringify(datasourceProxy.value.config ?? {})
  }
  return !notLive.value
}

const saveDataSource = () => {
  if (commit()) emit('close')
}

/**
 * The component for the view that is open.
 *
 * A type's own view where it declared one of that id, and its preview
 * otherwise - which is every type that has not said it has more than
 * one thing to show.
 */
const previewComponent = computed(() => {
  const registered = identifiers.value
  if (!registered) return null

  const declared = registered.Views?.find((each) => each.id === props.view)
  return datasourceRepository.resolveIdentifier(declared?.component ?? registered.Preview)
})

const settingsComponent = computed(() => {
  const registered = identifiers.value
  if (!registered) return null

  return datasourceRepository.resolveIdentifier(registered.Settings)
})

const updateConfig = (config: any) => {
  datasourceProxy.value.config = config
}

/* `createDatasource` is a view's: a catalogue hit asking for a source
  to be made of it. The editor knows nothing about what that takes, so
  it carries it up to the page that holds the dialog (#1163). */
const emit = defineEmits(['close', 'createDatasource'])
const { t } = useTranslation('shell')

/* The page asks before it opens something else over a draft that is not saved. */
defineExpose({ unsaved, commit })
</script>
<template>
  <div class="editor">
    <template v-if="view === 'settings'">
      <div class="editor__fields">
        <DInput v-model="datasourceProxy.name" :label="t('Editor.name')" />
        <DSelect v-model="datasourceProxy.type" :label="t('Editor.type')" :options="typeOptions" value-key="value" label-key="label" />
        <!-- What the type needs comes right after what it is called: the
          address or path is what a person opens the settings for (#1457) -->
        <component
          :is="settingsComponent"
          :config="datasourceProxy.config"
          :connections="connections"
          :dataSources="dataSources"
        />
        <DIconPicker
          v-model="datasourceProxy.icon"
          :label="t('Editor.icon')"
          :fallback="typeIcon"
          :hint="t('Editor.iconHint')"
        />
        <TagInput
          v-model="datasourceProxy.tags"
          :label="t('Editor.tags')"
          :hint="t('Datasource.tagsHint')"
          :known="knownTags"
        />
        <TechnicalDetails :uid="datasourceProxy.uid" />
      </div>
      <p v-if="notLive" class="editor__error" role="alert">{{ t('Editor.notLive') }}</p>
      <div class="editor__actions">
        <DButton intent="quiet" @click="$emit('close')">{{ t('common:Action.close') }}</DButton>
        <DButton intent="primary" @click="saveDataSource">{{ t('common:Action.save') }}</DButton>
      </div>
    </template>

    <template v-else>
      <div v-if="unsaved" class="editor__unsaved" role="status">
        <span class="editor__unsaved-text">{{ t('Editor.unsaved') }}</span>
        <DButton intent="quiet" size="sm" @click="discard">{{ t('Editor.discard') }}</DButton>
        <DButton intent="primary" size="sm" @click="commit">{{ t('common:Action.save') }}</DButton>
      </div>
      <!--
        Not before the source is in hand.
        The proxy starts empty and is filled once the repository answers,
        and the key is built from its uid - so this mounted once on
        "undefined", built a store from nothing, read its endpoint, and
        was thrown away a few milliseconds later when the key changed.
        Every preview asked twice; measured on a csv source, two GETs
        20ms apart for one opening.
      -->
      <div v-if="datasourceProxy.uid" class="editor__preview">
        <component
          :is="previewComponent"
          :data-source="datasourceProxy"
          :key="`${datasourceProxy.uid}-${discarded}`"
          @updateConfig="updateConfig"
          @create-datasource="$emit('createDatasource', $event)"
        />
      </div>
    </template>
  </div>
</template>

<style scoped>
.editor {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
  min-height: 0;
}




.editor__fields {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: 620px;
}

.editor__error {
  margin: 0;
  padding: 10px 12px;
  font-size: var(--text-sm);
  line-height: 1.45;
  color: var(--color-err);
  border: 1px solid var(--color-err);
  border-radius: var(--radius-xs);
}

.editor__actions {
  display: flex;
  justify-content: flex-end;
  gap: 7px;
}

.editor__unsaved {
  display: flex;
  align-items: center;
  gap: 7px;
  flex: none;
  padding: 8px 12px;
  font-size: var(--text-sm);
  color: var(--color-fg);
  background-color: var(--color-sunken);
  border-left: 2px solid var(--color-warn, var(--color-accent));
  border-radius: var(--radius-sm);
}

.editor__unsaved-text {
  flex: 1;
}

.editor__preview {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  overflow: auto;
}
</style>
