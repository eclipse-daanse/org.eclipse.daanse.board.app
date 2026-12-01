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
import type { ReadReport } from 'org.eclipse.daanse.board.app.lib.datasource.rest';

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

/*
 * What was asked, and what came back where it was not the data (#1456).
 * "Nothing came back" alone left a person guessing between a wrong path,
 * a misspelt parameter and an endpoint that is down; the store keeps the
 * address it asked and the status and first lines of a refusal. A store
 * that keeps nothing of the kind simply shows none of it.
 */
const report = shallowRef<ReadReport | undefined>(undefined);

watch(tempStore, async (store) => {
  const mine = ++reading;
  asked.value = false;
  failed.value = false;
  data.value = null;
  originalData.value = null;
  report.value = undefined;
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
    report.value = store.describeLastRead?.();
  } catch (error) {
    if (mine !== reading) return;
    report.value = store.describeLastRead?.();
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

/* What the widgets are handed, named - the path the left pane points at. */
const selectedPath = computed(() => props.dataSource.config?.selectedJSONValue);

/*
 * A chosen path that hands on nothing - no value there, null, or an empty
 * list - says so, rather than drawing a blank tree. Without a path the
 * whole answer is handed on, and that is never "nothing at this path".
 */
const nothingSelected = computed(
  () => !!selectedPath.value && (data.value === null || data.value === undefined || isEmptyAnswer(data.value)),
);

</script>

<template>
  <p v-if="loading" class="preview__note" role="status">{{ t('Preview.loading') }}</p>
  <div v-else-if="failed" class="preview__failure">
    <p class="preview__note" role="alert">{{ t('Preview.failed') }}</p>
    <dl v-if="report" class="preview__report">
      <dt>{{ t('Preview.requested') }}</dt>
      <dd><code class="preview__code">{{ report.url }}</code></dd>
      <template v-if="report.status !== undefined">
        <dt>{{ t('Preview.status') }}</dt>
        <dd>
          {{ `${report.status} ${report.statusText ?? ''}`.trim() }}
          <template v-if="report.notJson"> - {{ t('Preview.notJson') }}</template>
        </dd>
      </template>
      <template v-if="report.error">
        <dt>{{ t('Preview.error') }}</dt>
        <dd>{{ report.error }}</dd>
      </template>
    </dl>
    <template v-if="report?.excerpt">
      <p class="preview__path">{{ t('Preview.excerpt') }}</p>
      <pre class="preview__excerpt">{{ report.excerpt }}</pre>
    </template>
  </div>
  <p v-else-if="empty" class="preview__note" role="status">{{ t('Preview.empty') }}</p>

  <div v-else-if="tempStore" class="preview">
    <p class="preview__hint">{{ t('Preview.chooseHint') }}</p>
    <p v-if="report?.url" class="preview__path">
      {{ t('Preview.requested') }}
      <code class="preview__code preview__requested">{{ report.url }}</code>
    </p>
    <div class="preview__panes">
      <!--
        Opened two levels deep, and drawn a screenful at a time. A tree
        that renders every node of every record hands the browser tens of
        thousands of them before anyone has looked at one.

        Each pane says what it is (#1454): side by side and unnamed, the
        whole answer and the part handed on looked like two copies of the
        same thing.
      -->
      <section class="preview__pane" aria-labelledby="rest-preview-whole">
        <h3 id="rest-preview-whole" class="preview__heading">{{ t('Preview.whole') }}</h3>
        <div class="preview__tree">
          <DJsonTree :data="originalData" v-model:selectedValue="props.dataSource.config.selectedJSONValue"
            showSelectController highlightSelectedNode collapsedOnClickBrackets selectableType="single" editable />
        </div>
      </section>
      <section class="preview__pane" aria-labelledby="rest-preview-passed">
        <h3 id="rest-preview-passed" class="preview__heading">{{ t('Preview.passedOn') }}</h3>
        <p class="preview__path">
          {{ t('Preview.selected') }}
          <code v-if="selectedPath" class="preview__code">{{ selectedPath }}</code>
          <span v-else>{{ t('Preview.selectedWhole') }}</span>
        </p>
        <p v-if="nothingSelected" class="preview__note">
          {{ t('Preview.selectedNothing') }}
        </p>
        <div v-else class="preview__tree">
          <DJsonTree :data="data" />
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.preview__failure {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-bottom: 12px;
  overflow: auto;
}

.preview__report {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 4px 12px;
  margin: 0;
  padding: 0 12px;
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  color: var(--color-fg);
}

.preview__report dt {
  color: var(--color-dim);
}

.preview__report dd {
  margin: 0;
  overflow-wrap: anywhere;
}

.preview__failure .preview__path {
  padding: 0 12px;
}

.preview__excerpt {
  margin: 0 12px;
  padding: 8px;
  max-height: 12em;
  overflow: auto;
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  color: var(--color-fg);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  background-color: var(--color-bg);
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-sm);
}

.preview__requested {
  overflow-wrap: anywhere;
}

.preview {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.preview__hint {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  color: var(--color-dim);
}

.preview__panes {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  flex: 1;
  min-height: 0;
}

.preview__pane {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-height: 0;
  padding: 12px;
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-lg);
  background-color: var(--color-bg);
}

.preview__heading {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--text-base);
  font-weight: 600;
  color: var(--color-fg);
}

.preview__path {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  color: var(--color-dim);
}

.preview__code {
  font-family: var(--font-mono);
  color: var(--color-fg);
}

.preview__tree {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.preview__note {
  margin: 0;
  padding: 12px;
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  color: var(--color-dim);
}
</style>
