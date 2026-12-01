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
import { VariableBinding } from 'org.eclipse.daanse.board.app.ui.vue.variable.components'
import { computed, reactive, watch } from 'vue'
import type { UrlParameter } from 'org.eclipse.daanse.board.app.lib.datasource.rest'
import { candidates, variableIn } from './parameterVariables'

/** A board variable a row's value is, as the row needs it. */
export interface BoundVariable {
  /** Its current value, as text. */
  value: string
}

const parameters = defineModel<UrlParameter[]>({ required: true })

const props = withDefaults(
  defineProps<{
    label?: string
    hint?: string
    /**
     * Whether a row's value can be bound to a board variable at all -
     * there is a variable repository to list them from.
     */
    canBindVariables?: boolean
    /**
     * Whether a row can be made into a new board variable (#1501) - there
     * is also a plain variable type to make one of.
     */
    canMakeVariables?: boolean
    /** The variable of that name on the board, if there is one. */
    variableOf?: (name: string) => BoundVariable | undefined
  }>(),
  { canBindVariables: false, canMakeVariables: false, variableOf: () => undefined },
)

const emit = defineEmits<{
  'make-variable': [index: number]
  'make-all-variables': []
}>()

const { t } = useTranslation('datasourceRest')

function change(index: number, part: keyof UrlParameter, text: string) {
  own = true
  parameters.value = parameters.value.map((each, at) =>
    at === index ? { ...each, [part]: text } : each,
  )
}

function add() {
  own = true
  parameters.value = [...parameters.value, { name: '', value: '' }]
}

function remove(index: number) {
  parameters.value = parameters.value.filter((_, at) => at !== index)
  /* What was kept per row was kept by position, which has moved. */
  switched.clear()
  typed.clear()
}

/* Rows that are named and hold no variable yet. */
const open = computed(() => new Set(candidates(parameters.value)))

/*
 * A row's value bound to a variable, the way the widget editors bind one
 * (#1508): the switch beside the value, the list of variables when it is
 * thrown. The row stores a binding as `$name` in its text - the address's
 * own form - and that text is never shown; the list shows the variable.
 *
 * The switch is thrown wherever the value is a variable. It can also be
 * thrown before one is chosen, which only this list knows: `switched`.
 * What was typed before is kept, to come back when it is switched off and
 * the variable has nothing to give.
 */
const switched = reactive(new Map<number, boolean>())
const typed = reactive(new Map<number, string>())

/*
 * Kept by position, so forgotten when the list is replaced from outside
 * with other rows - an address pasted into the path - where a position
 * may now hold another parameter. A replacement that keeps the rows and
 * changes only values - a variable made from one, or from all - keeps
 * it: a row switched on to choose stays on. A change made here sets `own`.
 */
const namesOf = (rows: UrlParameter[] | undefined) => (rows ?? []).map((each) => each.name).join('\u0000')
let own = false
watch(parameters, (now, before) => {
  if (!own && namesOf(now) !== namesOf(before)) {
    switched.clear()
    typed.clear()
  }
  own = false
})

const boundIn = (index: number) => variableIn(parameters.value[index]?.value ?? '') ?? ''

function usingAt(index: number): boolean {
  return switched.get(index) ?? !!boundIn(index)
}

function setUsing(index: number, on: boolean) {
  const name = boundIn(index)
  if (on) {
    if (!name) typed.set(index, parameters.value[index].value)
    switched.set(index, true)
    return
  }
  switched.delete(index)
  /* Off: the variable's value becomes the row's own again. */
  if (name) change(index, 'value', props.variableOf(name)?.value ?? typed.get(index) ?? '')
}

function bind(index: number, name: string) {
  switched.delete(index)
  change(index, 'value', '$' + name)
}

function makeVariable(index: number) {
  switched.delete(index)
  emit('make-variable', index)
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
        <VariableBinding
          v-if="canBindVariables"
          class="parameters__binding"
          size="sm"
          :using="usingAt(index)"
          :bound="boundIn(index)"
          :can-create="canMakeVariables && open.has(index)"
          @update:using="setUsing(index, $event)"
          @update:bound="bind(index, $event)"
          @create="makeVariable(index)"
        >
          <input
            class="parameters__input parameters__value"
            type="text"
            :value="parameter.value"
            :placeholder="t('Parameters.value')"
            :aria-label="t('Parameters.valueOf', { index: index + 1 })"
            @input="change(index, 'value', ($event.target as HTMLInputElement).value)"
          />
        </VariableBinding>
        <input
          v-else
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

.parameters__binding {
  flex: 1 1 0;
  min-width: 0;
  align-items: center;
}

.parameters__binding .parameters__input {
  width: 100%;
}

.parameters__binding :deep(.toggle) {
  margin-bottom: 0;
}

.parameters__binding :deep(.field) {
  margin: 0;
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
