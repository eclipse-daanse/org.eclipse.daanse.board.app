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
 * A length of time, typed in the unit a person thinks in.
 *
 * The model keeps milliseconds, and the forms used to ask for them: an
 * interval of a quarter of an hour was "900000" (#1456). This asks for a
 * number and a unit - seconds, minutes, hours - and hands on milliseconds,
 * so what is stored is what was stored before.
 *
 * A stored value opens in the largest unit it is a whole number of: 300000
 * shows as 5 minutes, 90000 as 90 seconds, 1500 as 1.5 seconds.
 */
import { computed, ref, useId, watch } from 'vue'
import DField from './DField.vue'
import { useText } from './useText'

const model = defineModel<number | null | undefined>()

const props = withDefaults(
  defineProps<{
    label?: string
    hint?: string
    error?: string
    required?: boolean
    disabled?: boolean
    stacked?: boolean
    /** The smallest value that may be stored, in milliseconds. */
    min?: number
  }>(),
  { required: false, disabled: false, stacked: false, min: 0 },
)

const t = useText()
const id = useId()

const UNITS = [
  { id: 's', factor: 1000 },
  { id: 'min', factor: 60_000 },
  { id: 'h', factor: 3_600_000 },
] as const
type Unit = (typeof UNITS)[number]['id']

const factorOf = (unit: Unit) => UNITS.find((each) => each.id === unit)!.factor

const unitNames = computed<Record<Unit, string>>(() => ({
  s: t('Duration.seconds', 'seconds'),
  min: t('Duration.minutes', 'minutes'),
  h: t('Duration.hours', 'hours'),
}))

function unitFor(milliseconds: number): Unit {
  for (const each of [...UNITS].reverse()) {
    if (milliseconds >= each.factor && milliseconds % each.factor === 0) return each.id
  }
  return 's'
}

const unit = ref<Unit>(unitFor(model.value ?? 0))
const amount = ref<string>(model.value == null ? '' : String(model.value / factorOf(unit.value)))

/*
 * A value set from outside - another form, a reset - is shown anew. One
 * that is what was just typed is left alone, or "1.50" would turn into
 * "1.5" under the cursor.
 */
watch(model, (stored) => {
  if (stored == null) {
    amount.value = ''
    return
  }
  if (Number(amount.value) * factorOf(unit.value) === stored) return
  unit.value = unitFor(stored)
  amount.value = String(stored / factorOf(unit.value))
})

/*
 * Below the minimum is not stored while it is typed: "0.5 min" starts as
 * "0", and storing the minimum for that would rewrite the field under the
 * cursor. It is raised to the minimum when the field is left.
 */
function store() {
  const typed = amount.value.trim().replace(',', '.')
  if (typed === '') {
    model.value = undefined
    return
  }
  const number = Number(typed)
  if (!Number.isFinite(number)) return
  const milliseconds = Math.round(number * factorOf(unit.value))
  if (milliseconds < props.min) return
  model.value = milliseconds
}

function settle() {
  const typed = amount.value.trim().replace(',', '.')
  if (typed === '' || !Number.isFinite(Number(typed))) return
  if (Math.round(Number(typed) * factorOf(unit.value)) >= props.min) return
  unit.value = unitFor(props.min)
  amount.value = String(props.min / factorOf(unit.value))
  model.value = props.min
}

function onAmount(event: Event) {
  amount.value = (event.target as HTMLInputElement).value
  store()
}

function onUnit(event: Event) {
  unit.value = (event.target as HTMLSelectElement).value as Unit
  store()
}
</script>

<template>
  <DField :label="label" :for="id" :hint="hint" :error="error" :required="required" :stacked="stacked">
    <div :class="['duration', { 'duration--invalid': !!error, 'duration--off': disabled }]">
      <input
        :id="id"
        class="duration__amount"
        type="number"
        inputmode="decimal"
        min="0"
        step="any"
        :value="amount"
        :disabled="disabled"
        :required="required"
        :aria-invalid="!!error || undefined"
        @input="onAmount"
        @blur="settle"
      />
      <select
        class="duration__unit"
        :value="unit"
        :disabled="disabled"
        :aria-label="t('Duration.unit', 'Unit')"
        @change="onUnit"
      >
        <option v-for="each in UNITS" :key="each.id" :value="each.id">{{ unitNames[each.id] }}</option>
      </select>
    </div>
  </DField>
</template>

<style scoped>
.duration {
  display: flex;
  align-items: center;
  height: 26px;
  background-color: var(--color-bg);
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-xs);
}

.duration:focus-within {
  border-color: var(--color-accent);
  outline: 1px solid var(--color-accent);
}

.duration--invalid {
  border-color: var(--color-err);
}

.duration--off {
  opacity: 0.5;
}

.duration__amount {
  flex: 1 1 auto;
  min-width: 0;
  padding: 0 8px;
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  font-variant-numeric: tabular-nums;
  color: var(--color-fg);
  background: none;
  border: 0;
  outline: none;
}

.duration__unit {
  flex: none;
  height: 100%;
  padding: 0 6px;
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  color: var(--color-fg);
  background-color: var(--color-raised);
  border: 0;
  border-left: 1px solid var(--color-divider);
  outline: none;
}
</style>
