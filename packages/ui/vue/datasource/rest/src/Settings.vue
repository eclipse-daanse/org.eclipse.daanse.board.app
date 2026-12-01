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
import { DDurationInput, DInput, DSelect, DSwitch } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { computed, ref, watch } from 'vue';
import { debounce } from 'lodash';
import { useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import ParameterList from './ParameterList.vue'
import { joinResourceUrl, splitResourceUrl, type UrlParameter } from './resourceUrl'

const { config, connections } = defineProps<{
    config: any;
    connections: any[];
    dataSources: any[];
}>()

const { t } = useTranslation('datasourceRest');

const connection = computed(() => connections.find((e) => config.connection === e.uid));
const base = computed<string>(() => connection.value?.config?.url ?? '');

/*
 * A path and its parameters, as names and values - not one string in URL
 * syntax (#1456). What is stored is still that one string, joined from
 * these; it is only written when one of them is changed, so a source
 * written by hand is not rewritten by opening it.
 */
const initial = splitResourceUrl(config.resourceUrl ?? '');
const path = ref(initial.path);
const parameters = ref<UrlParameter[]>(initial.parameters);

/*
 * A whole address pasted into the path - copied from a browser, say - is
 * taken apart: the connection's own address is cut off, and what followed
 * the `?` becomes rows of the list.
 */
watch(path, (typed) => {
    if (!typed.includes('?') && !(base.value && typed.startsWith(base.value))) return;
    const split = splitResourceUrl(typed, base.value || undefined);
    path.value = split.path;
    if (split.parameters.length) parameters.value = split.parameters;
});

const resourceUrl = computed(() => joinResourceUrl({ path: path.value, parameters: parameters.value }));

const innerInterval = ref<number | null | undefined>(config.pollingInterval ?? 5000);

const fullUrl = computed(() => connection.value ? `${base.value}${resourceUrl.value}` : '');
const connectionsFiltered = computed(() => connections.filter((c: any) => c.type === 'rest'));

/*
 * Written when the path or a parameter changes - also to nothing, when
 * both are cleared. There used to be a HEAD request against the address
 * here, whose answer nothing showed; and endpoints that answer the GET
 * refuse a HEAD. The preview reads the address as the source will.
 */
const updateResourceUrl = debounce((newUrl: string) => {
    if (config.resourceUrl !== newUrl) {
        config.resourceUrl = newUrl;
        config.selectedJSONValue = '';
    }
}, 700);

/*
 * Stored in milliseconds, as the model has it; asked for in seconds,
 * minutes or hours (#1456). Debounced, because every stored change
 * rebuilds the source and reads the endpoint again.
 */
const intervalDebounce = debounce((interval: number) => {
    config.pollingInterval = interval;
}, 700);

watch(innerInterval, (milliseconds) => {
    if (!milliseconds || milliseconds <= 0) return;
    intervalDebounce(milliseconds);
});

watch(resourceUrl, (newUrl) => updateResourceUrl(newUrl));
</script>

<template>
    <!-- eslint-disable-next-line vue/no-mutating-props -->
    <DSelect v-model="config.connection" :label="t('Settings.connection')" :options="connectionsFiltered" label-key="name"
        value-key="uid" />

    <DInput v-model="path" :label="t('Fields.resourceUrl')" :hint="t('Hints.path')" />
    <ParameterList v-model="parameters" :label="t('Parameters.label')" :hint="t('Parameters.hint')" />
    <p v-if="fullUrl" class="settings__requested">
        {{ t('Settings.requested') }}
        <code class="settings__url">{{ fullUrl }}</code>
    </p>
    <!-- eslint-disable-next-line vue/no-mutating-props -->
    <DInput v-model="config.selectedJSONValue" :label="t('Fields.selectedJSONValue')" />
    <!-- eslint-disable-next-line vue/no-mutating-props -->
    <DSwitch class="m-2" v-model="config.pollingEnabled" :label="t('common:Fields.pollingEnabled')" />
    <DDurationInput v-if="config.pollingEnabled" v-model="innerInterval" :label="t('common:Fields.pollingInterval')"
        :hint="t('common:Hints.pollingInterval')" :min="1000" />
</template>

<style scoped>
.settings__requested {
    margin: 0 0 7px;
    font-family: var(--font-sans);
    font-size: var(--text-xs);
    color: var(--color-dim);
    overflow-wrap: anywhere;
}

.settings__url {
    font-family: var(--font-mono);
    color: var(--color-fg);
}
</style>
