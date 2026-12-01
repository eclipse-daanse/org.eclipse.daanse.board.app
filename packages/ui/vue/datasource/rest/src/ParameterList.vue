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
/*
 * The parameters a request is asked with, one row each: a name and a value.
 *
 * Typed as words, not as URL syntax - see resourceUrl.ts, which turns them
 * into the query string (#1456). The list is handed back whole on every
 * change, so whoever holds it decides when that is stored.
 */
import { DButton, DField, DIcon } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import type { UrlParameter } from './resourceUrl'

const parameters = defineModel<UrlParameter[]>({ required: true })

defineProps<{ label?: string; hint?: string }>()

const { t } = useTranslation('datasourceRest')

function change(index: number, part: keyof UrlParameter, text: string) {
  parameters.value = parameters.value.map((each, at) =>
    at === index ? { ...each, [part]: text } : each,
  )
}

function add() {
  parameters.value = [...parameters.value, { name: '', value: '' }]
}

function remove(index: number) {
  parameters.value = parameters.value.filter((_, at) => at !== index)
}
</script>

<template>
  <DField :label="label" :hint="hint" stacked>
    <ul v-if="parameters.length" class="parameters">
      <li v-for="(parameter, index) in parameters" :key="index" class="parameters__row">
        <input
          class="parameters__input parameters__name"
          type="text"
          :value="parameter.name"
          :placeholder="t('Parameters.name')"
          :aria-label="t('Parameters.nameOf', { index: index + 1 })"
          @input="change(index, 'name', ($event.target as HTMLInputElement).value)"
        />
        <span class="parameters__equals" aria-hidden="true">=</span>
        <input
          class="parameters__input parameters__value"
          type="text"
          :value="parameter.value"
          :placeholder="t('Parameters.value')"
          :aria-label="t('Parameters.valueOf', { index: index + 1 })"
          @input="change(index, 'value', ($event.target as HTMLInputElement).value)"
        />
        <DButton
          intent="quiet"
          size="sm"
          :title="t('Parameters.remove')"
          :aria-label="t('Parameters.remove')"
          @click="remove(index)"
        >
          <DIcon name="close" />
        </DButton>
      </li>
    </ul>
    <DButton size="sm" class="parameters__add" @click="add">
      <DIcon name="add" />
      {{ t('Parameters.add') }}
    </DButton>
  </DField>
</template>

<style scoped>
.parameters {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0 0 6px;
  padding: 0;
  list-style: none;
}

.parameters__row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.parameters__input {
  flex: 1 1 0;
  min-width: 0;
  height: 26px;
  padding: 0 8px;
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  color: var(--color-fg);
  background-color: var(--color-bg);
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-xs);
  outline: none;
}

.parameters__input:focus {
  border-color: var(--color-accent);
  outline: 1px solid var(--color-accent);
}

.parameters__equals {
  font-family: var(--font-mono);
  color: var(--color-dim);
}
</style>
