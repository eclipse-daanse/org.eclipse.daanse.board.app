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
 * A list of colours in order - one per series of a chart, say.
 *
 * The value is text, colours separated by commas, so it can be stored in
 * one setting, bound to a variable and pasted from a style guide. Each
 * colour is a picker of its own; a ready palette or the person's own
 * colours replace the whole list at once.
 */
import { computed, useId } from 'vue'
import { useText } from './useText'
// i18n-keys: controls:Palette.*
import { PALETTES, formatPalette, parsePalette, useOwnColors } from './colors'

const model = defineModel<string>()

withDefaults(defineProps<{ label?: string; hint?: string; disabled?: boolean; stacked?: boolean }>(), {
  disabled: false,
  stacked: false,
})

const id = useId()
const t = useText()
const own = useOwnColors()

const colors = computed(() => parsePalette(model.value))
const write = (next: string[]) => (model.value = formatPalette(next))

/** The native picker only speaks #rrggbb; anything else shows as black there. */
function pickable(color: string): string {
  if (/^#[0-9a-f]{6}$/i.test(color)) return color
  if (/^#[0-9a-f]{3}$/i.test(color)) return '#' + [...color.slice(1)].map(c => c + c).join('')
  return '#000000'
}

function change(index: number, color: string) {
  const next = [...colors.value]
  next[index] = color
  write(next)
}

function remove(index: number) {
  write(colors.value.filter((_, i) => i !== index))
}

function move(index: number, by: number) {
  const to = index + by
  if (to < 0 || to >= colors.value.length) return
  const next = [...colors.value]
  ;[next[index], next[to]] = [next[to]!, next[index]!]
  write(next)
}

/* A new colour is the next of the person's own not yet in the list, or grey. */
function add() {
  const unused = own.colors.value.find(c => !colors.value.some(x => x.toLowerCase() === c.toLowerCase()))
  write([...colors.value, unused ?? '#888888'])
}

function startFrom(event: Event) {
  const select = event.target as HTMLSelectElement
  const choice = select.value
  select.value = ''
  if (choice === 'own') write([...own.colors.value])
  else if (choice === 'none') write([])
  else {
    const palette = PALETTES.find(p => p.id === choice)
    if (palette) write([...palette.colors])
  }
}
</script>

<template>
  <div :class="['field', { 'field--stacked': stacked }]">
    <label v-if="label" class="field__label" :for="id">{{ label }}</label>

    <div class="field__control">
      <div class="chips" role="list">
        <span v-for="(color, index) in colors" :key="index" class="chip" role="listitem">
          <input
            class="chip__picker"
            type="color"
            :value="pickable(color)"
            :disabled="disabled"
            :title="color"
            :aria-label="t('Palette.colorAt', 'Colour {n}', { n: index + 1 })"
            @input="change(index, ($event.target as HTMLInputElement).value)"
          />
          <button
            type="button"
            class="chip__button"
            :disabled="disabled || index === 0"
            :title="t('Palette.earlier', 'Move earlier')"
            :aria-label="t('Palette.earlier', 'Move earlier')"
            @click="move(index, -1)"
          >‹</button>
          <button
            type="button"
            class="chip__button"
            :disabled="disabled"
            :title="t('Palette.remove', 'Remove')"
            :aria-label="t('Palette.remove', 'Remove')"
            @click="remove(index)"
          >×</button>
        </span>
        <button type="button" class="add" :disabled="disabled" :title="t('Palette.add', 'Add a colour')" @click="add">+</button>
      </div>

      <div class="row">
        <input
          :id="id"
          v-model="model"
          class="text"
          type="text"
          spellcheck="false"
          :disabled="disabled"
          :placeholder="t('Palette.placeholder', '#4e79a7, #f28e2b, …')"
        />
        <select class="preset" :disabled="disabled" :aria-label="t('Palette.startFrom', 'Start from…')" @change="startFrom">
          <option value="">{{ t('Palette.startFrom', 'Start from…') }}</option>
          <option v-for="palette in PALETTES" :key="palette.id" :value="palette.id">{{ t(`Palette.${palette.id}`, palette.name) }}</option>
          <option value="own" :disabled="!own.colors.value.length">{{ t('Color.own', 'Your colours') }}</option>
          <option value="none">{{ t('Palette.none', 'None - the data source decides') }}</option>
        </select>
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

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 4px;
}

.chip {
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-xs);
  background-color: var(--color-bg);
}

.chip__picker {
  width: 22px;
  height: 22px;
  padding: 1px;
  border: none;
  background: transparent;
  cursor: pointer;
}

.chip__button,
.add {
  height: 22px;
  min-width: 18px;
  padding: 0 3px;
  border: none;
  background: transparent;
  color: var(--color-dim);
  font-size: var(--text-sm);
  cursor: pointer;
}

.add {
  border: 1px dashed var(--color-divider);
  border-radius: var(--radius-xs);
  min-width: 24px;
}

.chip__button:disabled,
.add:disabled {
  opacity: 0.4;
  cursor: default;
}

.row {
  display: flex;
  gap: 6px;
}

.text,
.preset {
  height: 26px;
  font-size: var(--text-sm);
  color: var(--color-fg);
  background-color: var(--color-bg);
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-xs);
}

.text {
  flex: 1 1 auto;
  min-width: 0;
  padding: 0 8px;
  font-family: var(--font-mono);
}

.preset {
  flex: none;
  max-width: 45%;
  font-family: var(--font-sans);
}

.chip__picker:focus-visible,
.chip__button:focus-visible,
.add:focus-visible,
.text:focus-visible,
.preset:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 1px;
}
</style>
