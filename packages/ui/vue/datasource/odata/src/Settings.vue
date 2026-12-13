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
 * The settings of an OData data source (#1442): the REST connection that is
 * the service root, the entity set - chosen from what $metadata lists - and
 * the system query options. $select, $expand and $orderby are offered from
 * the type of the set; each stays text in the configuration, as it goes
 * into the URL, so an option the lists do not know is kept.
 */
import { computed } from 'vue'
import { DButton, DIcon, DInput, DSelect } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import { DEFAULT_SKIP, DEFAULT_TOP } from 'org.eclipse.daanse.board.app.lib.datasource.odata'
import { useServiceModel } from './serviceModel'

const { config, connections } = defineProps<{ config: any; dataSources?: any; connections: any[] }>()
const { t } = useTranslation('datasourceOdata')

const restConnections = computed(() =>
  (connections ?? []).filter((c: any) => c.type === 'rest').map((c: any) => ({ value: c.uid, label: c.name || c.uid })),
)

const { model, loading, failure, reload } = useServiceModel(() => config.connection)

const entitySets = computed(() => (model.value?.entitySets ?? []).map((set) => ({ value: set.name, label: set.name })))
const entityType = computed(() => model.value?.entitySets.find((set) => set.name === config.entitySet)?.entityType)

/* i18n-keys: datasourceOdata:Settings.failure.* */
const error = computed(() => {
  if (failure.value) return t(`Settings.failure.${failure.value.key}`, { message: failure.value.message ?? '' })
  if (model.value && !model.value.entitySets.length) return t('Settings.noSets')
  return ''
})

/** A comma separated option as a list, and back. */
const listOf = (value: unknown) =>
  String(value ?? '')
    .split(',')
    .map((each) => each.trim())
    .filter(Boolean)
function listed(name: 'select' | 'expand') {
  return computed({
    get: () => listOf(config[name]),
    set: (value: unknown) => {
      config[name] = (Array.isArray(value) ? value : []).join(',')
    },
  })
}
const select = listed('select')
const expand = listed('expand')

/* Names in the configuration the type does not have stay selectable, so they are not lost. */
const withKept = (names: string[], kept: string[]) => [...names, ...kept.filter((each) => !names.includes(each))].map((each) => ({ value: each, label: each }))
const properties = computed(() => withKept((entityType.value?.properties ?? []).map((p) => p.name), select.value))
const navigations = computed(() => withKept((entityType.value?.navigationProperties ?? []).map((n) => n.name), expand.value))
const orderSuggestions = computed(() =>
  (entityType.value?.properties ?? []).filter((p) => !p.structured).flatMap((p) => [p.name, `${p.name} desc`]),
)

/** A number field writes a number; empty or not a number writes the model's default. */
function setNumber(name: 'top' | 'skip', value: unknown, fallback: number) {
  const n = Number(value)
  config[name] = value === '' || value === null || !Number.isFinite(n) || n < 0 ? fallback : Math.floor(n)
}
</script>

<template>
  <div class="odata-settings">
    <DSelect v-model="config.connection" :options="restConnections" value-key="value" label-key="label"
      :label="t('Fields.connection')" :hint="t('Hints.connection')" />
    <div class="odata-settings__row">
      <DSelect v-if="entitySets.length" v-model="config.entitySet" :options="entitySets" value-key="value" label-key="label"
        :label="t('Fields.entitySet')" />
      <DInput v-else v-model="config.entitySet" :label="t('Fields.entitySet')" placeholder="Products" />
      <DButton intent="quiet" :busy="loading" :title="t('Settings.reload')" @click="reload">
        <DIcon name="refresh" size="sm" />
      </DButton>
    </div>
    <p v-if="error" class="odata-settings__error">{{ error }}</p>
    <DSelect v-model="select" multiple clearable :options="properties" value-key="value" label-key="label"
      :label="t('Fields.select')" :hint="t('Hints.select')" />
    <DSelect v-model="expand" multiple clearable :options="navigations" value-key="value" label-key="label"
      :label="t('Fields.expand')" :hint="t('Hints.expand')" />
    <DInput v-model="config.filter" :label="t('Fields.filter')" placeholder="UnitPrice gt 20" :hint="t('Hints.filter')" />
    <DInput v-model="config.orderBy" :label="t('Fields.orderBy')" :suggestions="orderSuggestions" placeholder="UnitPrice desc"
      :hint="t('Hints.orderBy')" />
    <div class="odata-settings__row">
      <DInput type="number" :min="0" :model-value="config.top ?? DEFAULT_TOP" :label="t('Fields.top')" :hint="t('Hints.top')"
        @update:model-value="(v) => setNumber('top', v, DEFAULT_TOP)" />
      <DInput type="number" :min="0" :model-value="config.skip ?? DEFAULT_SKIP" :label="t('Fields.skip')"
        @update:model-value="(v) => setNumber('skip', v, DEFAULT_SKIP)" />
    </div>
  </div>
</template>

<style scoped>
.odata-settings {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.odata-settings__row {
  display: flex;
  gap: 8px;
  align-items: flex-end;
}

.odata-settings__row > :first-child {
  flex: 1 1 auto;
}

.odata-settings__error {
  margin: -8px 0 0;
  color: var(--color-err);
  font-size: var(--text-sm);
}
</style>
