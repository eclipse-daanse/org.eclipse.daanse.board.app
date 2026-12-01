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
import { debounce } from 'lodash';
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { DDurationInput, DInput, DSelect, DSwitch } from 'org.eclipse.daanse.board.app.ui.vue.controls';
import { useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'

const { config, connections } = defineProps<{
    config: any;
    dataSources: any;
    connections: any;
}>()

const { t } = useTranslation('datasourceCsv');

const tempResourceUrl = ref(config.resourceUrl);
const innerInterval = ref<number | null | undefined>(config.pollingInterval ?? 5000);
const available = ref(false);

/*
 * The separators the file may use, as data. They were five object
 * literals inside the template, one of them carrying an escaped tab
 * through two levels of quoting.
 */
/**
 * What the endpoint said, when it said no.
 *
 * The old message was "Invalid resource URL", which the path is not: it is
 * a path, and it is joined to the connection's address before anything is
 * fetched. What can be wrong is the answer, so that is what this reports.
 */
const urlError = computed(() => {
  if (!tempResourceUrl.value || available.value) return undefined
  if (response.code) return `${response.code} ${response.statusText}`.trim()
  return t('Settings.unreachable')
})

/* Named in the language pack; computed so a language switch reaches them. */
const separatorOptions = computed(() => [
  { label: t('Csv.separators.comma'), value: ',' },
  { label: t('Csv.separators.semicolon'), value: ';' },
  { label: t('Csv.separators.tab'), value: '\t' },
  { label: t('Csv.separators.pipe'), value: '|' },
  { label: t('Csv.separators.colon'), value: ':' },
])
const response = reactive<{
    code: number | null;
    statusText: string;
}>({
    code: null,
    statusText: '',
});

const connection = computed(() => connections.find((e: any) => config.connection === e.uid));
const fullUrl = computed(() => connection.value ? `${connection.value?.config?.url}${tempResourceUrl.value}` : '');
const connectionsFiltered = computed(() => {
    return connections.filter((c: any) => c.type === 'rest');
});

const checkUrl = async (url: string) => {
    try {
        const fetchResponse = await fetch(url, { method: "HEAD" });
        response.code = fetchResponse.status;
        response.statusText = fetchResponse.statusText;

        if (!fetchResponse.ok) {
            console.warn("Invalid resource URL");
            return { available: false };
        }
        return { available: true };
    } catch (error: any) {
        console.warn("Invalid resource URL", error.name);
        return { available: false }
    }
};

const updateResourceUrl = debounce(async (newUrl: string) => {
    if (!newUrl) {
        available.value = false;
        return;
    }

    if (config.resourceUrl !== newUrl) {
        config.resourceUrl = newUrl;
        config.selectedJSONValue = '';
    }

    const resp = await checkUrl(fullUrl.value);
    available.value = resp.available;
}, 700);

/*
 * Stored in milliseconds, as the model has it; asked for in seconds,
 * minutes or hours (#1456).
 */
const intervalDebounce = debounce((interval: number) => {
    config.pollingInterval = interval;
}, 700);

watch(innerInterval, (milliseconds) => {
    if (!milliseconds || milliseconds <= 0) return;
    intervalDebounce(milliseconds);
});

/*
 * Once per opening, not twice.
 *
 * This watch was declared immediate and onMounted below checked the same
 * address again, so opening the editor of a configured source sent two
 * HEAD requests to it before the preview had asked for anything. An
 * endpoint that builds its answer in order to serve it does that work for
 * a HEAD as well, and throws the body away - two of them is two downloads
 * nobody sees.
 */
watch([tempResourceUrl, connection], ([newTempUrl, newConnection]) => {
    if (newTempUrl && newConnection) {
        updateResourceUrl(newTempUrl);
    }
});

onMounted(async () => {
    if (fullUrl.value) {
        const resp = await checkUrl(fullUrl.value);
        available.value = resp.available;
    }
});
</script>

<template>
  <div class="settings">
    <!-- eslint-disable-next-line vue/no-mutating-props -->
    <DSelect v-model="config.connection" :label="t('Settings.connection')" :options="connectionsFiltered" />

    <!-- eslint-disable-next-line vue/no-mutating-props -->
    <DInput
      v-model="tempResourceUrl"
      :label="t('Fields.resourceUrl')"
      :error="urlError"
      :hint="t('Hints.resourceUrl')"
      required
    />

    <DSelect
      v-model="config.separators"
      :label="t('Csv.separator')"
      :options="separatorOptions"
      label-key="label"
      value-key="value"
    />

    <DInput
      v-model.number="config.skipRowsFromStart"
      type="number"
      :label="t('Fields.skipRowsFromStart')"
      :min="0"
      placeholder="0"
    />

    <DInput
      v-model.number="config.skipRowsFromEnd"
      type="number"
      :label="t('Fields.skipRowsFromEnd')"
      :min="0"
      placeholder="0"
    />

    <DSwitch v-model="config.pollingEnabled" :label="t('Fields.pollingEnabled')" />

    <DDurationInput
      v-if="config.pollingEnabled"
      v-model="innerInterval"
      :label="t('Fields.pollingInterval')"
      :min="1000"
    />
  </div>
</template>

<style scoped>
.settings {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
</style>
