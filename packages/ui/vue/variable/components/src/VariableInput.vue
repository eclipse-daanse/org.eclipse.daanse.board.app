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
/*
 * A value typed in, or a variable to take it from - for a setting held in
 * a VariableWrapper.
 *
 * The look and the list are VariableBinding's, shared with every other
 * place a value can be bound (#1508); this is only the adapter between
 * that and the wrapper: a chosen name is set on the wrapper, a typed value
 * written into it.
 */
import { inject, ref, computed, watch } from 'vue'
import { identifier, VariableRepository } from 'org.eclipse.daanse.board.app.lib.api.variable'
import { VariableWrapper } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import VariableBinding from './VariableBinding.vue'

/*
 * Resolved here, which is the only place inject() works. It used to be
 * called inside four functions and a computed, where Vue hands back
 * undefined - the same mistake the variables page had.
 */
const variableRepository = inject<VariableRepository>(identifier)!

const model = defineModel<VariableWrapper<any>>({ required: true })
const props = defineProps<{ label?: string }>()

const usesVariable = ref(false)

watch(
  () => model.value?.isSet,
  (isSet) => {
    if (isSet) usesVariable.value = true
  },
  { immediate: true },
)

/** Which variable is bound, as its name. */
const boundName = computed<string>({
  get: () => (model.value?.variable as string) ?? '',
  set(name: string) {
    if (!model.value) return
    const variable = variableRepository?.getVariable(name)
    if (variable) model.value.setTo(variable)
  },
})

/**
 * The new value, however the control reports it.
 *
 * A control in the slot may hand back the value or the event that carried
 * it - some inputs emit update:modelValue with the value, a plain input
 * emits an event. Reading both here is what lets the slot take any control
 * without its caller knowing which kind it got.
 */
function valueOf(given: unknown): string {
  const event = given as { target?: { value?: unknown } } | null
  if (event && typeof event === 'object' && event.target && 'value' in event.target) {
    return String(event.target.value ?? '')
  }
  return given == null ? '' : String(given)
}

const onChange = (given: unknown) => {
  if (model.value) model.value.value = valueOf(given)
}
</script>

<template>
  <VariableBinding
    v-if="model"
    v-model:using="usesVariable"
    v-model:bound="boundName"
    class="variable-input"
    :label="props.label"
  >
    <slot :value="model.value" :change="onChange" />
  </VariableBinding>
</template>
