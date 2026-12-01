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
import { debounce } from 'lodash';
import { computed, ref, watch } from 'vue';
import { useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'

const { config, connections } = defineProps<{
    config: any;
    dataSources: any;
    connections: any;
}>()

const { t } = useTranslation('datasourceGraphql');

const innerInterval = ref<number | null | undefined>(config.pollingInterval ?? 5000);

const connectionsFiltered = computed(() => {
    return connections.filter((c: any) => c.type === 'graphql');
});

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
</script>

<template>
    <!-- eslint-disable-next-line vue/no-mutating-props -->
    <DSelect v-model="config.connection" :label="t('Settings.connection')" :options="connectionsFiltered" label-key="name"
        value-key="uid" />
    <DSwitch v-model="config.pollingEnabled" :label="t('common:Fields.pollingEnabled')" />
    <DDurationInput v-if="config.pollingEnabled" v-model="innerInterval" :label="t('common:Fields.pollingInterval')" :hint="t('Hints.pollingInterval')" :min="1000" />
</template>
