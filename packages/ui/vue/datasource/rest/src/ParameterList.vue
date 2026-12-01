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
import { computed, getCurrentInstance } from 'vue'
import type { UrlParameter } from 'org.eclipse.daanse.board.app.lib.datasource.rest'
import { candidates, variableIn } from './parameterVariables'

/** A board variable a row's value is, as the row shows it. */
export interface BoundVariable {
  uid: string
  /** Its current value, as text. */
  value: string
}

const parameters = defineModel<UrlParameter[]>({ required: true })

const props = withDefaults(
  defineProps<{
    label?: string
    hint?: string
    /**
     * Whether a row can be made into a board variable (#1501) - there is a
     * variable repository and a plain variable type to make one of.
     */
    canMakeVariables?: boolean
    /** The variable of that name on the board, if there is one. */
    variableOf?: (name: string) => BoundVariable | undefined
  }>(),
  { canMakeVariables: false, variableOf: () => undefined },
)

const emit = defineEmits<{
  'make-variable': [index: number]
  'make-all-variables': []
}>()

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

/*
 * The link to a variable needs the app's router; where the list is shown
 * without one, the name is shown without a link.
 */
const linkable = !!getCurrentInstance()?.appContext.components.RouterLink

/* Rows that are named and hold no variable yet. */
const open = computed(() => new Set(candidates(parameters.value)))

/*
 * A row whose value is nothing but `$name`: named, with what the variable
 * holds now and a way to it - or said to be missing, where no variable of
 * that name is on the board and the source would ask with `$name` itself.
 */
function boundOf(parameter: UrlParameter) {
  const name = variableIn(parameter.value)
  if (!name) return undefined
  return { name, variable: props.variableOf(name) }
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
          v-if="canMakeVariables && open.has(index)"
          class="parameters__make"
          intent="quiet"
          size="sm"
          :title="t('Variables.make')"
          :aria-label="t('Variables.makeOf', { name: parameter.name })"
          @click="emit('make-variable', index)"
        >
          <DIcon name="variable_add" />
        </DButton>
        <DButton
          intent="quiet"
          size="sm"
          :title="t('Parameters.remove')"
          :aria-label="t('Parameters.remove')"
          @click="remove(index)"
        >
          <DIcon name="close" />
        </DButton>
        <p v-if="boundOf(parameter)" class="parameters__bound">
          <DIcon name="data_object" />
          <template v-if="boundOf(parameter)!.variable">
            {{ t('Variables.bound') }}
            <RouterLink
              v-if="linkable"
              class="parameters__link"
              :to="{ path: '/configuration', query: { variable: boundOf(parameter)!.variable!.uid } }"
            >{{ boundOf(parameter)!.name }}</RouterLink>
            <span v-else class="parameters__link">{{ boundOf(parameter)!.name }}</span>
            <span class="parameters__now">
              {{ t('Variables.now', { value: boundOf(parameter)!.variable!.value }) }}
            </span>
          </template>
          <span v-else class="parameters__missing">
            {{ t('Variables.missing', { name: boundOf(parameter)!.name }) }}
          </span>
        </p>
      </li>
    </ul>
    <div class="parameters__actions">
      <DButton size="sm" class="parameters__add" @click="add">
        <DIcon name="add" />
        {{ t('Parameters.add') }}
      </DButton>
      <DButton
        v-if="canMakeVariables && open.size"
        size="sm"
        class="parameters__make-all"
        @click="emit('make-all-variables')"
      >
        <DIcon name="variable_add" />
        {{ t('Variables.makeAll') }}
      </DButton>
    </div>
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
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.parameters__bound {
  display: flex;
  flex-basis: 100%;
  align-items: center;
  gap: 4px;
  margin: 0 0 2px;
  font-family: var(--font-sans);
  font-size: var(--text-xs);
  color: var(--color-dim);
}

.parameters__link {
  font-family: var(--font-mono);
  color: var(--color-accent);
}

.parameters__now {
  overflow-wrap: anywhere;
}

.parameters__missing {
  color: var(--color-warn);
}

.parameters__actions {
  display: flex;
  flex-wrap: wrap;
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
