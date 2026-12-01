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
import { useTemporaryStore, sanitizeHtml, useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables';
import { computed, ref, watch, shallowRef } from 'vue';

const props = defineProps<{ dataSource: any }>();
const data = ref(null as any);

const tempStore = shallowRef(null as any)
const settingsRef = ref(props.dataSource);
const { update } = useTemporaryStore(props.dataSource.type, settingsRef, tempStore);

watch(props.dataSource, () => {
  update();
}, { deep: true });

/*
 * Watched for being rebuilt, not for being used.
 *
 * `deep` made this fire again whenever the store changed anything inside
 * itself while answering - so every read was two reads, 60ms apart,
 * against the same endpoint. What this is waiting for is a new store.
 */
/*
 * Why the feed could not be read, where it could not.
 *
 * The connection says which of three it was (see FeedUnreadable in
 * lib.connection.rss); anything else is a feed that came back but could
 * not be parsed. A preview that stayed blank said none of this (#1513).
 */
const failure = ref<{ reason: string; status?: number } | null>(null);
const { t } = useTranslation('datasourceRss');

/* Spelled out, so each text is found where it is used. */
const failureText = computed(() => {
  switch (failure.value?.reason) {
    case undefined:
      return '';
    case 'cors':
      return t('Preview.cors');
    case 'status':
      return t('Preview.status', { status: failure.value.status });
    case 'unreachable':
      return t('Preview.unreachable');
    default:
      return t('Preview.unreadable');
  }
});

watch(tempStore, async () => {
  failure.value = null;
  try {
    data.value = await tempStore.value.getData('object');
  } catch (error) {
    console.warn('the feed could not be read:', error);
    data.value = null;
    const { reason, status } = (error ?? {}) as { reason?: string; status?: number };
    failure.value = { reason: reason ?? 'unreadable', status };
  }
});

</script>
<template>
  <div v-if="failure" class="preview-failure" role="alert">
    <p class="preview-failure-title">{{ failureText }}</p>
    <p v-if="failure.reason === 'cors'" class="preview-failure-why">{{ t('Preview.corsWhy') }}</p>
  </div>
  <div v-else-if="tempStore && data" class="preview-container" style="overflow: auto; height: 100%;">
    <!-- <div v-text="data"></div> -->

    <div v-for="item in data.items" class="preview-item">
        <div class="preview-item-title">{{ item.title }}</div>
        <!-- eslint-disable-next-line vue/no-v-html -- Feed HTML from a third party. -->
    <div v-html="sanitizeHtml(item.content)" class="preview-item-content">
        </div>
    </div>
  </div>
</template>
<style scoped>
  .preview-failure {
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .preview-failure-title {
    font-weight: 600;
  }

  .preview-failure-why {
    opacity: 0.8;
  }

  .preview-container {
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .preview-item {
    border: 1px solid #000;
    border-radius: 8px;
  }

  .preview-item-title {
    background-color: #f0f0f0;
    font-size: 1.25rem;
    font-weight: bold;
    padding: 8px;
    border-radius: 8px 8px 0 0;
  }

  .preview-item-content {
    padding: 8px;
  }
</style>
