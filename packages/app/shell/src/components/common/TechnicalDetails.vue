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
 * What identifies a connection or a data source, out of the way.
 *
 * The uid used to be the first field of the settings, with the same weight
 * as the name - the first thing anyone read, and nothing anyone changes:
 * widgets and boards find the source by it, so changing it cuts them off.
 * It is shown at the end, folded away, read-only, and with a button that
 * copies it - which is the one thing a person ever needs it for (#1457).
 */
import { onBeforeUnmount, ref } from 'vue'
import { DButton, DIcon, DInput } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'

const props = defineProps<{ uid?: string }>()

const { t } = useTranslation('shell')

const copied = ref(false)
let resetting: ReturnType<typeof setTimeout> | undefined

onBeforeUnmount(() => clearTimeout(resetting))

async function copy() {
  if (!props.uid) return
  clearTimeout(resetting)
  try {
    await navigator.clipboard.writeText(props.uid)
    copied.value = true
    resetting = setTimeout(() => (copied.value = false), 2000)
  } catch {
    /* No clipboard here (an insecure origin, a denied permission): the
      field is still there to select the text from. */
    copied.value = false
  }
}
</script>

<template>
  <details class="technical">
    <summary class="technical__summary">{{ t('Editor.technical') }}</summary>
    <div class="technical__row">
      <DInput :model-value="uid ?? ''" :label="t('Editor.uid')" :hint="t('Editor.uidHint')" readonly />
      <DButton
        intent="quiet"
        size="sm"
        class="technical__copy"
        :title="t('Editor.copyUid')"
        :disabled="!uid"
        @click="copy"
      >
        <DIcon :name="copied ? 'check' : 'content_copy'" size="sm" />
        {{ copied ? t('Editor.copied') : t('Editor.copy') }}
      </DButton>
    </div>
  </details>
</template>

<style scoped>
.technical {
  margin-top: 8px;
  border-top: 1px solid var(--color-divider);
  padding-top: 6px;
}

.technical__summary {
  cursor: pointer;
  font-size: var(--text-sm);
  color: var(--color-dim);
  padding: 4px 0;
}

.technical__row {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-top: 6px;
}

.technical__row > :first-child {
  flex: 1 1 auto;
  min-width: 0;
}

.technical__copy {
  flex: none;
}
</style>
