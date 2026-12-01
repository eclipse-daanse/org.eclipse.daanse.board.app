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
import { computed, onMounted, ref, watch } from 'vue';
import { XmlaStore } from 'org.eclipse.daanse.board.app.lib.datasource.xmla';
import { inject } from 'vue'
import { type ConnectionRepository, identifier as connectionIdentifier } from 'org.eclipse.daanse.board.app.lib.api.connection'
import { useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'

const connectionRepository = inject<ConnectionRepository>(connectionIdentifier)!

const { config, connections } = defineProps<{
    config: any;
    connections: any;
    dataSources: any;
}>()

const { t } = useTranslation('datasourceXmla');

const innerInterval = ref<number | null | undefined>(config.pollingInterval ?? 5000);
const cubes = ref([] as any[]);

const connectionsFiltered = computed(() => {
    return connections.filter((c: any) => c.type === 'xmla');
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

watch(async () => config.connection, async () => {
  if (config.connection) {
    cubes.value = await XmlaStore.fetchCubes(config.connection, connectionRepository);
  }
});

onMounted(async () => {
  if (config.connection) {
    cubes.value = await XmlaStore.fetchCubes(config.connection, connectionRepository);
  }
});
</script>

<template>
    <!-- eslint-disable-next-line vue/no-mutating-props -->
    <DSelect v-model="config.connection" :label="t('Settings.connection')" :options="connectionsFiltered" label-key="name"
        value-key="uid" />
    <DSelect v-model="config.cube" :label="t('Fields.cube')" :options="cubes" label-key="CUBE_NAME" value-key="CUBE_NAME" required />
    <DSwitch v-model="config.pollingEnabled" :label="t('Fields.pollingEnabled')" />
    <DDurationInput v-if="config.pollingEnabled" v-model="innerInterval" :label="t('Fields.pollingInterval')" :min="1000" />
    <!-- eslint-disable-next-line vue/no-mutating-props -->
    <!-- <DInput v-model="config.resourceUrl" label="Pfad" /> -->
</template>
