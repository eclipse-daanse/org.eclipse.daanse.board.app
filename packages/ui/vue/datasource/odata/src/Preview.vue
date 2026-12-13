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
 * What an OData data source reads (#1442): the entity sets $metadata lists,
 * the one chosen marked - a click on another reads that one, as an unsaved
 * change of the configuration - the query as it is sent, and its rows as a
 * table, or why there are none.
 */
import { computed, ref, shallowRef, watch } from 'vue'
import { DTable } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { useTemporaryStore, useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import { serviceRootOf } from 'org.eclipse.daanse.board.app.lib.datasource.odata'
import { useServiceModel } from './serviceModel'

const props = defineProps<{ dataSource: any }>()
const emit = defineEmits<{ updateConfig: [config: Record<string, unknown>] }>()
const { t } = useTranslation('datasourceOdata')
const tempStore = shallowRef(null as any)
const settingsRef = ref(props.dataSource)
const { update } = useTemporaryStore(props.dataSource.type, settingsRef, tempStore)
watch(props.dataSource, () => update(), { deep: true })

const { model, failure: metadataFailure, address } = useServiceModel(() => props.dataSource?.config?.connection)
/* i18n-keys: datasourceOdata:Settings.failure.* */
const metadataError = computed(() =>
  metadataFailure.value ? t(`Settings.failure.${metadataFailure.value.key}`, { message: metadataFailure.value.message ?? '' }) : '',
)

const entitySet = computed(() => props.dataSource?.config?.entitySet ?? '')
const sets = computed(() =>
  (model.value?.entitySets ?? []).map((set) => ({
    name: set.name,
    key: set.entityType.key.join(', '),
    properties: set.entityType.properties.length,
    links: set.entityType.navigationProperties.length,
  })),
)
const setColumns = computed(() => [
  { key: 'name', label: t('Preview.set') },
  { key: 'key', label: t('Preview.key') },
  { key: 'properties', label: t('Preview.properties') },
  { key: 'links', label: t('Preview.links') },
])
const chosenSet = computed(() => sets.value.find((set) => set.name === entitySet.value))
/* Another set is another query: its options named the properties of the old one. */
function choose(row: Record<string, unknown> | undefined) {
  if (!row || row.name === entitySet.value) return
  emit('updateConfig', { ...props.dataSource.config, entitySet: row.name, select: '', expand: '', orderBy: '', filter: '' })
}

const table = shallowRef<{ headers: string[]; items: Record<string, unknown>[] } | null>(null)
const loading = ref(false)
const failure = ref('')
const path = ref('')
const url = computed(() => (path.value ? `${serviceRootOf(address.value)}${path.value}` : ''))

/* Watched for being rebuilt: a new store is a new request. */
watch(tempStore, async (store) => {
  table.value = null
  failure.value = ''
  path.value = ''
  if (!store) return
  loading.value = true
  try {
    path.value = store.path ?? ''
    table.value = await store.getData('DataTable')
    const why = store.lastFailure
    if (why) failure.value = why.status ? `${why.status} ${why.message}` : why.message
  } finally {
    loading.value = false
  }
})

const count = computed(() => table.value?.items.length ?? 0)
</script>

<template>
  <div class="odata-preview">
    <section class="odata-preview__sets">
      <h4>{{ t('Preview.entitySets', { count: sets.length }) }}</h4>
      <p v-if="metadataError" class="odata-preview__error">{{ metadataError }}</p>
      <DTable v-else-if="sets.length" :items="sets" :columns="setColumns" :selected="chosenSet" selectable
        class="odata-preview__set-table" @update:selected="choose" />
    </section>
    <section class="odata-preview__result">
      <code v-if="url" class="odata-preview__url">{{ url }}</code>
      <p v-if="!tempStore" class="odata-preview__count">{{ t('Preview.noQuery') }}</p>
      <p v-else-if="loading" class="odata-preview__count">{{ t('Preview.loading') }}</p>
      <p v-else-if="failure" class="odata-preview__error">{{ t('Preview.failed', { message: failure }) }}</p>
      <template v-else-if="table">
        <p class="odata-preview__count">{{ t('Preview.count', { count }) }}</p>
        <DTable :items="table.items" :columns="table.headers" :empty="t('Preview.empty')" />
      </template>
    </section>
  </div>
</template>

<style scoped>
.odata-preview {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  gap: 12px;
  width: 100%;
  min-width: 0;
  height: 100%;
  min-height: 300px;
}

.odata-preview h4 {
  margin: 0 0 4px;
}

.odata-preview__sets {
  max-height: 35%;
  overflow: auto;
}

.odata-preview__result {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  gap: 8px;
  min-height: 0;
  overflow: auto;
}

.odata-preview__url {
  word-break: break-all;
  font-size: var(--text-sm);
  color: var(--color-dim);
}

.odata-preview__error {
  margin: 0;
  color: var(--color-err);
}

.odata-preview__count {
  margin: 0;
  color: var(--color-dim);
}
</style>
