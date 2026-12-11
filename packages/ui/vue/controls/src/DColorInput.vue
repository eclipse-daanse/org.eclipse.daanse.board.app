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
 * A colour: picker and hex field side by side.
 *
 * Both are needed. The picker is how you find a colour, the text is how you
 * paste the one from the spec - and how you read back what is set without
 * opening anything.
 *
 * A third way is to pick it from a list: the person's own colours, which
 * any colour field can add to, and the ready palettes (colors.ts). The list
 * opens on demand, so a form full of colours stays a column of rows.
 */
import { computed, ref, useId } from 'vue'
import { useText } from './useText'
// i18n-keys: controls:Palette.*
import { PALETTES, useOwnColors } from './colors'

const model = defineModel<string>()

const props = withDefaults(
  defineProps<{ label?: string; hint?: string; disabled?: boolean; stacked?: boolean; swatches?: boolean }>(),
  { disabled: false, stacked: false, swatches: true },
)

const id = useId()
const t = useText()
const own = useOwnColors()
const open = ref(false)

const current = computed(() => (model.value ?? '').trim())
const saveable = computed(() => current.value !== '' && !own.has(current.value))

function pick(color: string) {
  if (props.disabled) return
  model.value = color
}

/* Delete or Backspace on one of the own colours takes it off the list. */
function onOwnKey(event: KeyboardEvent, color: string) {
  if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault()
    own.remove(color)
  }
}

/** The native picker only speaks #rrggbb; anything else keeps it from opening. */
const pickable = computed(() => {
  const value = (model.value ?? '').trim()
  if (/^#[0-9a-f]{6}$/i.test(value)) return value
  if (/^#[0-9a-f]{3}$/i.test(value)) {
    return '#' + [...value.slice(1)].map((c) => c + c).join('')
  }
  return '#000000'
})
</script>

<template>
  <div :class="['field', { 'field--stacked': stacked }]">
    <label v-if="label" class="field__label" :for="id">{{ label }}</label>

    <div class="field__control">
      <div class="row">
        <input
          :id="id"
          class="picker"
          type="color"
          :value="pickable"
          :disabled="disabled"
          :aria-label="label ?? t('Color.label', 'Colour')"
          @input="model = ($event.target as HTMLInputElement).value"
        />
        <input
          v-model="model"
          class="hex"
          type="text"
          spellcheck="false"
          :disabled="disabled"
          :aria-label="label ? t('Color.hexOf', '{label} as hex value', { label }) : t('Color.hex', 'Colour as hex value')"
        />
        <button
          v-if="swatches"
          type="button"
          class="toggle"
          :aria-expanded="open"
          :aria-controls="`${id}-swatches`"
          :disabled="disabled"
          :title="t('Color.swatches', 'Pick from a list')"
          @click="open = !open"
        >
          <span class="toggle__dots" aria-hidden="true" />
        </button>
      </div>
      <div v-if="swatches && open" :id="`${id}-swatches`" class="swatches">
        <div class="swatches__row" role="group" :aria-label="t('Color.own', 'Your colours')">
          <span class="swatches__name">{{ t('Color.own', 'Your colours') }}</span>
          <button
            v-for="color in own.colors.value"
            :key="color"
            type="button"
            class="swatch"
            :class="{ 'swatch--on': color.toLowerCase() === current.toLowerCase() }"
            :style="{ background: color }"
            :title="t('Color.ownHint', '{color} - Delete removes it from your colours', { color })"
            :aria-label="color"
            :disabled="disabled"
            @click="pick(color)"
            @keydown="onOwnKey($event, color)"
          />
          <button
            type="button"
            class="swatch swatch--add"
            :disabled="disabled || !saveable"
            :title="t('Color.save', 'Add this colour to your colours')"
            :aria-label="t('Color.save', 'Add this colour to your colours')"
            @click="own.add(current)"
          >+</button>
        </div>
        <div v-for="palette in PALETTES" :key="palette.id" class="swatches__row" role="group" :aria-label="t(`Palette.${palette.id}`, palette.name)">
          <span class="swatches__name">{{ t(`Palette.${palette.id}`, palette.name) }}</span>
          <button
            v-for="color in palette.colors"
            :key="color"
            type="button"
            class="swatch"
            :class="{ 'swatch--on': color.toLowerCase() === current.toLowerCase() }"
            :style="{ background: color }"
            :title="color"
            :aria-label="color"
            :disabled="disabled"
            @click="pick(color)"
          />
        </div>
      </div>
      <p v-if="hint" class="field__hint">{{ hint }}</p>
    </div>
  </div>
</template>

<style scoped>
.field {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 7px;
}

.field--stacked {
  flex-direction: column;
  align-items: stretch;
  gap: 3px;
}

.field__label {
  width: 112px;
  flex: none;
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  color: var(--color-dim);
}

.field--stacked .field__label {
  width: auto;
}

.field__control {
  flex: 1 1 auto;
  min-width: 0;
}

.field__hint {
  margin: 3px 0 0;
  font-family: var(--font-sans);
  font-size: var(--text-xs);
  color: var(--color-dim);
}

.row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.picker {
  width: 26px;
  height: 26px;
  flex: none;
  padding: 2px;
  background-color: var(--color-bg);
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-xs);
  cursor: pointer;
}

.picker:focus-visible,
.hex:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 1px;
}

.hex {
  flex: 1 1 auto;
  min-width: 0;
  height: 26px;
  padding: 0 8px;
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  color: var(--color-fg);
  background-color: var(--color-bg);
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-xs);
}

.picker:disabled,
.hex:disabled,
.toggle:disabled {
  opacity: 0.5;
}

.toggle {
  width: 26px;
  height: 26px;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  background-color: var(--color-bg);
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-xs);
  cursor: pointer;
}

.toggle[aria-expanded='true'] {
  border-color: var(--color-accent);
}

/* Four dots in a square: a swatch card, drawn without an icon font. */
.toggle__dots {
  width: 12px;
  height: 12px;
  background:
    radial-gradient(circle, #e15759 2.5px, transparent 3px) 0 0 / 6px 6px no-repeat,
    radial-gradient(circle, #4e79a7 2.5px, transparent 3px) 6px 0 / 6px 6px no-repeat,
    radial-gradient(circle, #59a14f 2.5px, transparent 3px) 0 6px / 6px 6px no-repeat,
    radial-gradient(circle, #edc948 2.5px, transparent 3px) 6px 6px / 6px 6px no-repeat;
}

.toggle:focus-visible,
.swatch:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 1px;
}

.swatches {
  margin-top: 6px;
  padding: 6px;
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-xs);
  background-color: var(--color-bg);
}

.swatches__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 3px;
  margin-bottom: 4px;
}

.swatches__row:last-child {
  margin-bottom: 0;
}

.swatches__name {
  width: 100%;
  font-family: var(--font-sans);
  font-size: var(--text-xs);
  color: var(--color-dim);
}

.swatch {
  width: 18px;
  height: 18px;
  padding: 0;
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-xs);
  cursor: pointer;
}

.swatch--on {
  outline: 2px solid var(--color-fg);
  outline-offset: 1px;
}

.swatch--add {
  background-color: var(--color-bg);
  color: var(--color-dim);
  font-size: var(--text-sm);
  line-height: 1;
}

.swatch:disabled {
  cursor: default;
  opacity: 0.4;
}
</style>
