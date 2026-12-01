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
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { debounce } from 'lodash';
import { useEList, useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import {
    identifier as VARIABLE_REPOSITORY,
    VARIABLE_CHANGED_EVENT,
    type VariableRepository,
} from 'org.eclipse.daanse.board.app.lib.api.variable'
import { identifier as WORKSPACE, type Workspace } from 'org.eclipse.daanse.board.app.lib.model.workspace'
import type { TinyEmitter } from 'tiny-emitter'
/*
 * The rule the store fills an address's variables in by, so the address
 * shown is the one asked. Shared with the store's bundle, not copied.
 */
import { resolveResourceUrl } from 'org.eclipse.daanse.board.app.lib.datasource.rest'
import ParameterList, { type BoundVariable } from './ParameterList.vue'
import { joinResourceUrl, splitResourceUrl, type UrlParameter } from './resourceUrl'
import { CONSTANT_VARIABLE_TYPE, makeVariables } from './parameterVariables'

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

/*
 * The board's variables, for a parameter that is one (#1501).
 *
 * Which variables there are is the workspace's model, followed through
 * EMF. What one holds is its running object's, and changes without the
 * model changing; the bus is where a variable says so, as on the
 * variables page.
 */
const repository = inject<VariableRepository | null>(VARIABLE_REPOSITORY, null);
const workspace = inject<Workspace | null>(WORKSPACE, null);
/* lib.core's TINY_EMITTER, by its id: the constant would bring lib.core in. */
const eventBus = inject<TinyEmitter | null>(Symbol.for('TINY_EMITTER'), null);
const variables = useEList(workspace ?? undefined, (w: Workspace) => w.variables);

/*
 * The same counter the variables page keeps (Configuration.vue): a
 * variable's live value is not in the model, so its events are counted.
 */
const valueTick = ref(0);
const onValueChange = () => (valueTick.value += 1);
/*
 * A variable's settings changed says VariableUpdated; a value written to it
 * - by a widget, a rule - says only VARIABLE_CHANGED_EVENT. Both are heard.
 */
const VALUE_EVENTS = ['VariableUpdated', VARIABLE_CHANGED_EVENT];
onMounted(() => VALUE_EVENTS.forEach((event) => eventBus?.on(event, onValueChange)));
onBeforeUnmount(() => VALUE_EVENTS.forEach((event) => eventBus?.off(event, onValueChange)));

function valueOf(name: string): unknown {
    void valueTick.value;
    try {
        return repository?.getVariable(name)?.value;
    } catch {
        /* A page-only variable read from outside its page refuses. */
        return undefined;
    }
}

function shown(value: unknown): string {
    if (value === undefined || value === null) return '';
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

function variableOf(name: string): BoundVariable | undefined {
    const held = variables.value.find((each: any) => each.name === name);
    return held ? { uid: held.uid as string, value: shown(valueOf(name)) } : undefined;
}

/* The address as the source will ask it - its variables put in. */
const resolve = (url: string) => resolveResourceUrl(url, valueOf);

/* Only where the plain variable type is running is there one to make. */
const canMakeVariables = computed(
    () => !!repository && !!workspace && repository.getRegisteredVariableTypes().includes(CONSTANT_VARIABLE_TYPE),
);

/* What was made, said once - with where it stays when the change is not kept. */
const created = ref<string[]>([]);
const createdNames = computed(() => created.value.map((name) => '$' + name).join(', '));

function makeVariablesOf(rows: number[]) {
    if (!repository || !canMakeVariables.value) return;
    const made = makeVariables(
        repository,
        parameters.value,
        rows,
        variables.value.map((each: any) => each.name as string),
    );
    if (!made.created.length) return;
    created.value = made.created;
    parameters.value = made.parameters;
}

const makeOne = (index: number) => makeVariablesOf([index]);
const makeAll = () => makeVariablesOf(parameters.value.map((_, index) => index));

const fullUrl = computed(() => connection.value ? `${base.value}${resolve(resourceUrl.value)}` : '');
const connectionsFiltered = computed(() => connections.filter((c: any) => c.type === 'rest'));

/*
 * Written when the path or a parameter changes - also to nothing, when
 * both are cleared. There used to be a HEAD request against the address
 * here, whose answer nothing showed; and endpoints that answer the GET
 * refuse a HEAD. The preview reads the address as the source will.
 */
const updateResourceUrl = debounce((newUrl: string) => {
    if (config.resourceUrl !== newUrl) {
        /*
         * A different address answers differently, and the chosen part
         * may not be in it. A value moved into a variable asks the same
         * address, so the choice stands (#1501).
         */
        const same = resolve(config.resourceUrl ?? '') === resolve(newUrl);
        config.resourceUrl = newUrl;
        if (!same) config.selectedJSONValue = '';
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
    <ParameterList v-model="parameters" :label="t('Parameters.label')" :hint="t('Parameters.hint')"
        :can-make-variables="canMakeVariables" :variable-of="variableOf"
        @make-variable="makeOne" @make-all-variables="makeAll" />
    <p v-if="created.length" class="settings__created" role="status">
        {{ t('Variables.created', { names: createdNames, count: created.length }) }}
    </p>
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

.settings__created {
    margin: 0 0 7px;
    padding: 6px 8px;
    font-family: var(--font-sans);
    font-size: var(--text-xs);
    line-height: 1.4;
    color: var(--color-fg);
    background-color: var(--color-raised);
    border-left: 2px solid var(--color-accent);
    border-radius: var(--radius-xs);
}

.settings__url {
    font-family: var(--font-mono);
    color: var(--color-fg);
}
</style>
