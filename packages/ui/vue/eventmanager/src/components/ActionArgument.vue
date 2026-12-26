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
/**
 * One argument of an action: a fixed value, or a field of the event with an
 * expression that computes from it.
 *
 * It reads and writes the call as a rule stores it, and touches nothing but
 * its own argument. The dialog shows one per parameter; an action's own
 * editor uses the same control for the arguments it leaves to the event
 * (#1617).
 */
import { computed, inject, ref } from 'vue'
import type { ActionCall, PayloadToArgMapping, WidgetActionParameter } from 'org.eclipse.daanse.board.app.lib.api.events'
import { DInput, DSelect } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { useGlobalVariables, useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import { ARGUMENT_SOURCES } from '../argumentSources'

type Source = 'payload' | 'manual'

const props = defineProps<{
  modelValue: ActionCall
  parameter: WidgetActionParameter
  /** The argument's position, which a mapping's argIndex refers to. */
  index: number
}>()
const emit = defineEmits<{ 'update:modelValue': [call: ActionCall] }>()

const { t } = useTranslation('eventmanager')
const sources = inject(ARGUMENT_SOURCES, undefined)

const label = computed(() => (props.parameter.label ? t(props.parameter.label) : props.parameter.name))
const isVariable = computed(() => props.parameter.kind === 'variable')

const mapping = computed(() => props.modelValue.payloadMapping?.find((each) => each.argIndex === props.index))
const argument = computed(() => props.modelValue.actionArgs?.[props.index])

/*
 * The call says where the value comes from. Only while it says neither does
 * the last choice count, and before any choice the parameter: one naming a
 * variable is fixed, since the variable is chosen, not taken from the event.
 */
const chosen = ref<Source>()
const source = computed<Source>(() => {
  if (mapping.value) return 'payload'
  /* null is an argument left unset, once the rule was stored as JSON. */
  if (argument.value !== undefined && argument.value !== null) return 'manual'
  return chosen.value ?? (isVariable.value ? 'manual' : 'payload')
})

const change = (part: Partial<ActionCall>) => {
  emit('update:modelValue', {
    actionName: props.modelValue.actionName,
    actionArgs: props.modelValue.actionArgs ?? [],
    payloadMapping: props.modelValue.payloadMapping ?? [],
    ...part,
  })
}

const withArgument = (value: unknown): unknown[] => {
  const args = [...(props.modelValue.actionArgs ?? [])]
  while (args.length <= props.index) args.push(undefined)
  args[props.index] = value
  return args
}

const withMapping = (next?: PayloadToArgMapping): PayloadToArgMapping[] => [
  ...(props.modelValue.payloadMapping ?? []).filter((each) => each.argIndex !== props.index),
  ...(next ? [next] : []),
]

const setSource = (next: Source) => {
  chosen.value = next
  if (next === 'manual') change({ payloadMapping: withMapping() })
  else if (argument.value !== undefined) change({ actionArgs: withArgument(undefined) })
}

/* A field chosen afterwards keeps the expression, which computes from
  whichever field is chosen (#1224). */
const setPath = (payloadPath: string) => {
  chosen.value = 'payload'
  const expression = mapping.value?.expression
  change({
    payloadMapping: withMapping(
      payloadPath || expression
        ? { payloadPath, argIndex: props.index, ...(expression ? { expression } : {}) }
        : undefined,
    ),
  })
}

/* Emptied, the key goes, so the rule is stored as one without an expression. */
const setExpression = (expression: string) => {
  chosen.value = 'payload'
  const payloadPath = mapping.value?.payloadPath ?? ''
  const given = !!expression.trim()
  change({
    payloadMapping: withMapping(
      payloadPath || given
        ? { payloadPath, argIndex: props.index, ...(given ? { expression } : {}) }
        : undefined,
    ),
  })
}

const parse = (text: string): unknown => {
  if (props.parameter.type.includes('number')) return parseFloat(text) || 0
  if (props.parameter.type === 'boolean') return text === 'true'
  return text
}

/*
 * What was typed, as long as it is what the call holds: "1." is 1 on the way
 * to 1.5, and writing the number back would take the point away.
 */
const typed = ref<string>()
const manualValue = computed(() => {
  if (argument.value === undefined || argument.value === null) return ''
  const text = typed.value
  return text !== undefined && parse(text) === argument.value ? text : String(argument.value)
})
const setManual = (text: string) => {
  chosen.value = 'manual'
  typed.value = text
  change({ actionArgs: withArgument(parse(text)) })
}

/* The global variables, for a parameter declared as naming one (#1237). */
const globalVariables = useGlobalVariables()
const variableOptions = computed(() =>
  isVariable.value
    ? globalVariables().map((variable) => ({
        text: variable.type ? `${variable.name} (${variable.type})` : variable.name,
        value: variable.name,
      }))
    : [],
)

const result = computed(() => {
  const current = mapping.value
  if (!current || (!current.payloadPath && !current.expression?.trim())) return undefined
  return sources?.evaluate(current)
})
</script>

<template>
  <div class="param">
    <span class="param__name">
      {{ label }}<span v-if="parameter.optional" class="param__optional">, {{ t('Rule.optional') }}</span>
    </span>
    <div class="param__value">
      <div class="source" role="group" :aria-label="t('Rule.valueFor', { name: label })">
        <button
          type="button"
          :class="['source__side', { 'source__side--on': source === 'payload' }]"
          :aria-pressed="source === 'payload'"
          @click.stop="setSource('payload')"
        >
          {{ t('Rule.fromEvent') }}
        </button>
        <button
          type="button"
          :class="['source__side', { 'source__side--on': source === 'manual' }]"
          :aria-pressed="source === 'manual'"
          @click.stop="setSource('manual')"
        >
          {{ t('Rule.fixedValue') }}
        </button>
      </div>
      <template v-if="source === 'payload'">
        <DSelect
          :model-value="mapping?.payloadPath ?? ''"
          :options="sources?.options.value ?? []"
          label-key="text"
          value-key="value"
          :placeholder="parameter.optional ? t('Rule.optional') : t('Rule.chooseProperty')"
          clearable
          @update:model-value="setPath(String($event ?? ''))"
        />
        <DInput
          v-if="sources?.freePathExample.value !== undefined"
          :model-value="mapping?.payloadPath ?? ''"
          :placeholder="t('Rule.freePath', { example: sources.freePathExample.value })"
          @update:model-value="setPath(String($event ?? ''))"
        />
        <DInput
          class="param__expression"
          :model-value="mapping?.expression ?? ''"
          :aria-label="t('Rule.expression')"
          placeholder="value * 100"
          @update:model-value="setExpression(String($event ?? ''))"
        />
      </template>
      <template v-else>
        <!-- The field beside the variables still takes a name for one that
          does not exist yet (#1237). -->
        <DSelect
          v-if="isVariable"
          class="param__variable"
          :model-value="manualValue"
          :options="variableOptions"
          label-key="text"
          value-key="value"
          :placeholder="t('Rule.chooseVariable')"
          @update:model-value="setManual(String($event ?? ''))"
        />
        <DInput
          :model-value="manualValue"
          :placeholder="isVariable ? t('Rule.newVariable') : parameter.type"
          @update:model-value="setManual(String($event ?? ''))"
        />
      </template>
    </div>
    <p
      v-if="source === 'payload' && result"
      :class="['param__result', { 'param__result--failed': result.failed }]"
      aria-live="polite"
    >
      {{ result.text }}
    </p>
  </div>
</template>

<style scoped>
.param {
  display: grid;
  grid-template-columns: 9rem minmax(0, 1fr);
  gap: 12px;
  align-items: center;
}

.param__name {
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  overflow-wrap: anywhere;
}

.param__optional {
  font-family: var(--font-sans);
  color: var(--color-dim);
}

.param__value {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.param__value > *:last-child,
.param__value > .param__expression {
  flex: 1 1 0;
  min-width: 0;
}

/* What the mapping yields, under the fields that make it. */
.param__result {
  grid-column: 2;
  margin: -6px 0 0;
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  color: var(--color-dim);
  overflow-wrap: anywhere;
}

.param__result--failed {
  color: var(--color-err);
}

/* Where a value comes from is a choice between two, so it is shown as two. */
.source {
  display: inline-flex;
  flex: 0 0 auto;
  border: 1px solid var(--color-outline);
  border-radius: var(--radius-md);
  overflow: hidden;
}

.source__side {
  padding: 5px 10px;
  border: 0;
  background-color: transparent;
  color: var(--color-dim);
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}

.source__side + .source__side {
  border-left: 1px solid var(--color-outline);
}

.source__side:hover {
  color: var(--color-fg);
}

.source__side--on {
  background-color: var(--color-accent);
  color: var(--color-onAccent);
}

.source__side:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: -2px;
}

@media (max-width: 640px) {
  .param {
    grid-template-columns: minmax(0, 1fr);
    align-items: start;
  }
}
</style>
