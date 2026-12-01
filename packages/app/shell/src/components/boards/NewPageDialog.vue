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
  What a page needs before it exists: a name, and nothing more.

  Opened where a page is missing in the middle of something else - making
  a widget from a source on a board that has none yet (#1498). The page
  itself is made by the caller, through registerNewPage, the same way the
  overview, the pages area and the topbar make one; this only asks.
-->

<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { DButton, DInput, DModal } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  /** The name it opens with - the caller knows how many pages there are. */
  suggestion: string
}>()
const emit = defineEmits<{ create: [name: string] }>()

const { t } = useTranslation('shell')

const name = ref('')
const field = ref<{ focus?: () => void } | undefined>()

watch(open, async (isOpen) => {
  if (!isOpen) return
  name.value = props.suggestion
  await nextTick()
  field.value?.focus?.()
})

function confirm() {
  const named = name.value.trim()
  if (!named) return
  open.value = false
  emit('create', named)
}
</script>

<template>
  <DModal v-model="open" size="sm" :title="t('Board.start.page')">
    <DInput
      ref="field"
      v-model="name"
      :label="t('Boards.new.name')"
      :placeholder="suggestion"
      @keydown.enter="confirm"
    />

    <template #actions>
      <DButton size="sm" @click="open = false">{{ t('common:Action.cancel') }}</DButton>
      <DButton intent="primary" size="sm" :disabled="!name.trim()" @click="confirm">
        {{ t('common:Action.create') }}
      </DButton>
    </template>
  </DModal>
</template>
