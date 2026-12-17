<!--
Copyright (c) 2026 Contributors to the Eclipse Foundation.

This program and the accompanying materials are made
available under the terms of the Eclipse Public License 2.0
which is available at https://www.eclipse.org/legal/epl-2.0/

SPDX-License-Identifier: EPL-2.0

Contributors:
    Smart City Jena
-->

<!--
  Above the cube tree: in a perspective, the way to the cube behind it; in
  a cube, its perspectives. Going from a perspective to its cube leaves the
  way back, so the two can be compared.
-->
<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue'
import { useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import { WORKBENCH } from '../state/workbench'
import { perspectiveContext } from '../state/perspectives'

const wb = inject(WORKBENCH)!
const { t } = useTranslation('workbench')

const context = computed(() => perspectiveContext(wb.cubes.value, wb.cube.value))
/* The perspective left for its cube: offered as the way back. */
const cameFrom = ref<{ name: string; caption: string } | null>(null)
watch(() => wb.catalog.value, () => (cameFrom.value = null))

function toCube() {
  const { base, current } = context.value
  if (!base || !current) return
  cameFrom.value = { name: current.name, caption: current.caption }
  void wb.useCube(base.name)
}

function open(name: string) {
  cameFrom.value = null
  void wb.useCube(name)
}
</script>

<template>
  <div v-if="context.base || context.perspectives.length" class="perspectives">
    <template v-if="context.base">
      <span class="perspectives__note">{{ t('Perspectives.of') }}</span>
      <button type="button" class="perspectives__link" :title="t('Perspectives.toCubeHint')" @click="toCube">
        ↑ {{ context.base.caption }}
      </button>
    </template>
    <template v-else>
      <button
        v-if="cameFrom && context.perspectives.some(p => p.name === cameFrom!.name)"
        type="button"
        class="perspectives__link"
        :title="t('Perspectives.backHint')"
        @click="open(cameFrom.name)"
      >← {{ cameFrom.caption }}</button>
      <label class="perspectives__note" :for="'wb-perspectives'">{{ t('Perspectives.title', { count: context.perspectives.length }) }}</label>
      <select id="wb-perspectives" class="perspectives__select" :value="''" @change="open(($event.target as HTMLSelectElement).value)">
        <option value="" disabled>{{ t('Perspectives.pick') }}</option>
        <option v-for="p in context.perspectives" :key="p.name" :value="p.name">{{ p.caption }}</option>
      </select>
    </template>
  </div>
</template>

<style scoped>
.perspectives {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 4px 8px;
  border-bottom: 1px solid var(--color-divider);
  font-size: var(--text-xs);
}

.perspectives__note {
  color: var(--color-dim);
}

.perspectives__link {
  padding: 1px 6px;
  border: 1px solid var(--color-outline);
  border-radius: var(--radius-xs);
  background: var(--color-raised);
  color: var(--color-fg);
  font-size: var(--text-xs);
  cursor: pointer;
}

.perspectives__select {
  flex: 1 1 120px;
  min-width: 0;
  height: 22px;
  font-size: var(--text-xs);
  color: var(--color-fg);
  background: var(--color-bg);
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-xs);
}

.perspectives__link:focus-visible,
.perspectives__select:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 1px;
}
</style>
