<!--
Copyright (c) 2025 Contributors to the Eclipse Foundation.

This program and the accompanying materials are made
available under the terms of the Eclipse Public License 2.0
which is available at https://www.eclipse.org/legal/epl-2.0/

SPDX-License-Identifier: EPL-2.0

Contributors:
    Smart City Jena
-->

<!--
  What the endpoint answers, and what the chosen path picks out of it.

  Both are trees of the same answer, which is why they are side by side:
  one points at a value, the other shows what pointing there yields.

  Measured on 1500 records, 0.23 MB: the two trees stood after 15.8
  seconds and left 54,008 nodes in the document, and scrolling stuttered
  for the rest of the visit. A preview is a look at the data, and a
  quarter of a megabyte is a small file.
-->

<script setup lang="ts">
import { useTemporaryStore, useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables';
import { DJsonTree } from 'org.eclipse.daanse.board.app.ui.vue.controls';
import { computed, ref, shallowRef, watch } from 'vue';
import { isEmptyAnswer } from './answerState';

const props = defineProps<{ dataSource: any }>();

const { t } = useTranslation('datasourceRest');

/*
 * Shallow, both of them.
 *
 * A plain ref makes the whole answer reactive - every object and every
 * array in it gets a proxy, and every read of every value goes through
 * one. Nothing here writes into the answer; it is shown and thrown away.
 */
const data = shallowRef(null as any);
const originalData = shallowRef(null as any);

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
 *
 * And why there is nothing, where there is nothing (#1194): an answer
 * that did not come back, one that came back empty, and one that has not
 * come back yet all drew the same blank pane. The same four states the
 * CSV preview tells apart.
 */
const asked = ref(false);
const failed = ref(false);
const loading = ref(false);

/*
 * Which read is the current one.
 *
 * A store replaced while a read is in flight leaves the old read still
 * running, and it finishes later - writing its answer, and its failed
 * and asked, over the store that replaced it. Counted rather than
 * cancelled, because a promise cannot be withdrawn: a read that comes
 * back to find itself outdated says nothing.
 */
let reading = 0;

watch(tempStore, async (store) => {
  const mine = ++reading;
  asked.value = false;
  failed.value = false;
  data.value = null;
  originalData.value = null;
  if (!store) return;

  loading.value = true;
  try {
    /*
     * Both at once, not one after the other.
     *
     * They read the same address, and the connection answers a request
     * that is already on its way with the one in flight - which it can
     * only do while both are. Awaited in turn, the second set off after
     * the first had come back, and the endpoint was asked twice.
     */
    const [narrowed, original] = await Promise.all([
      store.getData('object'),
      store.getOriginalData(),
    ]);
    if (mine !== reading) return;
    data.value = narrowed;
    originalData.value = original;
    failed.value = original === null || original === undefined;
  } catch (error) {
    if (mine !== reading) return;
    /*
     * A read that throws rather than answering null. The stores answer
     * null for an endpoint that refused - this is for the ones that
     * cannot even ask, a missing connection repository among them.
     */
    console.warn('the endpoint could not be read:', error);
    failed.value = true;
  } finally {
    if (mine === reading) {
      loading.value = false;
      asked.value = true;
    }
  }
});

/*
 * Measured on the whole answer, which is what the other view measures
 * too (#1194). A selected path that matches nothing is a path to fix,
 * not an empty endpoint - and this pane shows the whole answer beside
 * the narrowed one, so it has something to draw either way.
 */
const empty = computed(
  () => asked.value && !failed.value && isEmptyAnswer(originalData.value),
);

</script>

<template>
  <p v-if="loading" class="preview__note" role="status">{{ t('Preview.loading') }}</p>
  <p v-else-if="failed" class="preview__note" role="alert">{{ t('Preview.failed') }}</p>
  <p v-else-if="empty" class="preview__note" role="status">{{ t('Preview.empty') }}</p>

  <div
    v-else-if="tempStore"
    class="grid grid-cols-2 grid-rows-4 gap-4 overflow-hidden w-full h-full"
  >
    <!--
      Opened two levels deep, and drawn a screenful at a time. A tree
      that renders every node of every record hands the browser tens of
      thousands of them before anyone has looked at one.
    -->
    <div class="row-span-4 col-span-1 overflow-hidden border border-gray-200 rounded-lg p-4">
      <DJsonTree :data="originalData" v-model:selectedValue="props.dataSource.config.selectedJSONValue"
        showSelectController highlightSelectedNode collapsedOnClickBrackets selectableType="single" editable />
    </div>
    <div v-if="!data" class="row-span-4 col-span-1 overflow-auto bg-gray-300 border border-gray-200 rounded-lg p-4">
    </div>
    <div v-else class="row-span-4 col-span-1 overflow-hidden border border-gray-200 rounded-lg p-4">
      <DJsonTree :data="data" />
    </div>
  </div>
</template>

<style scoped>
.preview__note {
  margin: 0;
  padding: 12px;
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  color: var(--color-dim);
}
</style>
