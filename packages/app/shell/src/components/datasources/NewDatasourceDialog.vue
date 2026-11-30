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
 * Creating a data source.
 *
 * Same two steps as the connection dialog, with the connection to read
 * through in between: a source without one has nowhere to fetch from, and
 * the model says so by declaring a `connection` field.
 */
import { computed, inject, nextTick, ref, watch } from 'vue'
import {
  type DatasourceRepository,
  identifier as DATASOURCE_REPOSITORY,
} from 'org.eclipse.daanse.board.app.lib.api.datasource'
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
import { DIconPicker, DInput, DSelect } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { useTypeTexts } from '../../composables/useTypeTexts'
import CreateWizard from './CreateWizard.vue'
import ModelFields, { type Choice } from './ModelFields.vue'
import TagInput from './TagInput.vue'

const open = defineModel<boolean>({ required: true })
const props = defineProps<{
  /** Opened from a connection's menu: that one is the obvious choice. */
  forConnection?: string
  /**
   * Opened for something whose type is already known - a catalogue hit
   * says what it is read with, so asking is asking a question whose
   * answer is on the screen (#1163).
   */
  forType?: string
  /** A name worth offering - a catalogue hit carries its own title. */
  forName?: string
  /** Fields the caller can already answer; see useNewDatasource. */
  forConfig?: Record<string, unknown>
}>()
const emit = defineEmits<{ created: [uid: string] }>()
const { t } = useTranslation('shell')

const datasources = inject<DatasourceRepository>(DATASOURCE_REPOSITORY)!
const workspace = inject<Workspace>(WORKSPACE)!
const connections = useEList(workspace, (w) => w.connections)
const held = useEList(workspace, (w) => w.datasources)

const type = ref('')
const name = ref('')
const icon = ref('')
const tags = ref<string[]>([])
const connection = ref<string | undefined>(undefined)
const config = ref<Record<string, unknown>>({})

/* A type whose bundle activates after the dialog mounted is offered too. */
const types = useRegistrations(datasources, () => datasources.registeredDatasources)
const kindOf = (each: string) => datasources.getDatasourceIdentifiers(each)?.kind

/*
 * Two kinds of thing register the same way and are picked for different
 * reasons: a source reads from an endpoint, a composer reads from sources
 * that already exist. Listing them together made the second kind look like
 * an endpoint that had lost its settings.
 */
const groups = computed(() => [
  {
    label: t('Datasource.groups.connected'),
    types: types.value.filter((each) => kindOf(each) !== 'composer'),
  },
  {
    label: t('Datasource.groups.composed'),
    types: types.value.filter((each) => kindOf(each) === 'composer'),
  },
])

/* Named and described by the type's language pack, the model as fallback (#1448). */
const { nameOf, summaryOf } = useTypeTexts('datasource')

const iconOf = (each: string) => datasources.getDatasourceIdentifiers(each)?.icon ?? 'database'

const doc = computed(() =>
  type.value ? describeModel(datasources.getDatasourceIdentifiers(type.value)?.Model) : undefined,
)

const knownTags = computed(() => {
  const all = new Set<string>()
  for (const source of held.value as any[]) {
    for (const tag of source.tags ?? []) all.add(tag)
  }
  return [...all].sort()
})

/**
 * Whether this type reads through a connection.
 *
 * The model answers it: a source that needs one declares a `connection`
 * field. A composer does not, and is not asked.
 */
const needsConnection = computed(() =>
  (doc.value?.features ?? []).some((f) => f.name === 'connection'),
)

/**
 * The connections this type reads through, first.
 *
 * The type says which kinds it expects, and those are grouped as suited.
 * The rest stay in the list: the hint is what the type's author
 * anticipated, not a rule, and a connection that works but was not foreseen
 * has to remain choosable.
 */
const connectionOptions = computed(() => {
  const suits = new Set(datasources.getDatasourceIdentifiers(type.value)?.connections ?? [])
  return connections.value.map((each: any) => ({
    label: each.name || each.uid,
    value: each.uid,
    suited: suits.has(each.type),
    group:
      suits.size === 0
        ? t('Datasource.connections.all')
        : suits.has(each.type)
          ? t('Datasource.connections.suited')
          : t('Datasource.connections.other'),
  }))
})

/** Whether anything at all suits - said plainly rather than left to guess. */
const nothingSuits = computed(
  () =>
    connectionOptions.value.length > 0 &&
    !connectionOptions.value.some((each) => each.suited) &&
    (datasources.getDatasourceIdentifiers(type.value)?.connections ?? []).length > 0,
)

/*
 * Changing the type throws its fields away, because they were another
 * type's. The type being put in as the dialog opens is not a change of
 * mind, though, and the caller may have answered some of them already -
 * so that one assignment is marked as such.
 */
let seeding = false

watch(type, () => {
  if (!seeding) config.value = {}
})

watch(open, (isOpen) => {
  if (!isOpen) return
  seeding = true
  type.value = props.forType ?? ''
  name.value = props.forName ?? ''
  icon.value = ''
  tags.value = []
  connection.value = props.forConnection
  config.value = { ...(props.forConfig ?? {}) }
  nextTick(() => {
    seeding = false
  })
})

/**
 * The values the type can offer for its fields, once it knows enough.
 *
 * Asked again whenever the connection changes, because that is what the
 * answers come from - an xmla source's cubes are the cubes of the catalogue
 * its connection names. An answer that arrives after the person moved on
 * to another type or connection is dropped. A failed one leaves the field
 * a text box rather than the form stuck.
 */
const choices = ref<Record<string, Choice[] | undefined>>({})
let asked = 0

watch(
  [type, connection],
  async () => {
    const ask = ++asked
    choices.value = {}
    const sources = datasources.getDatasourceIdentifiers(type.value)?.choices
    if (!sources) return
    const settings = { ...config.value, connection: connection.value }
    for (const [feature, source] of Object.entries(sources)) {
      try {
        const offered = await source(settings)
        if (ask !== asked) return
        choices.value = { ...choices.value, [feature]: offered }
        /* A cube of the previous connection is not one of this one's. */
        const held = config.value[feature]
        if (offered.length && held && !offered.some((each) => each.value === held)) {
          delete config.value[feature]
        }
      } catch (error) {
        console.warn(`No choices for ${type.value}.${feature}:`, error)
      }
    }
  },
)

const namespace = computed(() => datasources.getDatasourceIdentifiers(type.value)?.namespace)

/* `connection` is answered by its own select, not by ModelFields. */
const missing = computed(() => {
  const required = missingFields(doc.value, config.value, ['connection'])
  if (needsConnection.value && !connection.value) required.push('connection')
  return required
})

const ready = computed(() => !!type.value && !!name.value.trim() && !missing.value.length)

function create() {
  if (!ready.value) return
  const settings = { ...config.value }
  if (needsConnection.value) settings.connection = connection.value

  const datasource = datasources.createDatasource(type.value, settings)
  datasource.name = name.value.trim()
  /* Empty means "the one the type carries" - storing that here would freeze
    a default that should follow the type. */
  if (icon.value.trim()) datasource.icon = icon.value.trim()
  for (const tag of tags.value) datasource.tags.add(tag)
  /* The settings name the connection by id; the model holds the reference. */
  datasource.connection = connections.value.find((each: any) => each.uid === connection.value)
  /*
   * A type that brings no model - a composer - is configured afterwards, in
   * the editor, and until then its live store cannot be built. That is a
   * half-finished source, not a failed one.
   */
  try {
    datasources.saveDatasource(datasource)
  } catch (error) {
    console.warn(`${datasource.uid} is not live yet:`, error)
  }
  open.value = false
  emit('created', datasource.uid as string)
}
</script>

<template>
  <CreateWizard
    v-model="open"
    v-model:type="type"
    :title="t('Tree.newSource')"
    :lead="t('Datasource.createLead')"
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
        :placeholder="t('Datasource.namePlaceholder')"
        :hint="t('Datasource.nameHint')"
        stacked
        required
      />

      <template v-if="needsConnection">
        <p v-if="!connectionOptions.length" class="note note--warn">
          {{ t('Datasource.noConnection') }}
        </p>
        <template v-else>
          <p v-if="nothingSuits" class="note">
            {{ t('Datasource.nothingSuits') }}
          </p>
          <DSelect
            v-model="connection"
            :label="t('Datasource.connection')"
            :options="connectionOptions"
            value-key="value"
            label-key="label"
            group-key="group"
            :placeholder="t('Datasource.connectionPlaceholder')"
            :hint="t('Datasource.connectionHint')"
            stacked
            required
          />
        </template>
      </template>

      <DIconPicker
        v-model="icon"
        :label="t('Editor.icon')"
        :fallback="iconOf(type)"
        :hint="t('Editor.iconHint')"
      />

      <TagInput
        v-model="tags"
        :label="t('Editor.tags')"
        :hint="t('Datasource.tagsHint')"
        :known="knownTags"
      />

      <ModelFields
        :doc="doc"
        :config="config"
        :omit="['connection']"
        :namespace="namespace"
        :choices="choices"
      />
    </template>
  </CreateWizard>
</template>

<style scoped>
.note {
  margin: 0;
  padding: 10px 12px;
  font-size: 0.85rem;
  line-height: 1.45;
  color: var(--color-dim);
  background-color: var(--color-sunken);
  border-radius: var(--radius-sm);
}

.note--warn {
  color: var(--color-fg);
  border-left: 2px solid var(--color-warn, var(--color-accent));
}



</style>
