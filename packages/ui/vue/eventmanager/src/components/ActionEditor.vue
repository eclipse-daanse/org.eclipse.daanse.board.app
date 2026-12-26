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
 * Where an action provider's own editor stands in the rule dialog (#1617).
 *
 * The editor comes from another bundle. When it fails to load, to set up or
 * to render, this says so and the dialog shows its list instead. An error in
 * one of its event handlers is passed on: the editor is still on the screen,
 * and what was entered with it is not taken away for that.
 */
import { onErrorCaptured, type Component } from 'vue'
import type { ActionCall, PayloadPropertyInfo } from 'org.eclipse.daanse.board.app.lib.api.events'

defineProps<{
  editor: Component
  targetId: string
  payloadProperties: PayloadPropertyInfo[]
  modelValue: ActionCall
}>()
const emit = defineEmits<{
  'update:modelValue': [call: ActionCall]
  'update:complete': [complete: boolean]
  failed: []
}>()

/*
 * Complete until the editor says otherwise. Said before the editor is set up,
 * so what an earlier instance said about the action does not outlive it.
 */
emit('update:complete', true)

/* Named in a development build of Vue, numbered in a release build. */
const IN_A_HANDLER = /event handler$|#runtime-[56]$/

onErrorCaptured((error, _instance, info) => {
  if (IN_A_HANDLER.test(info)) return
  console.error('The editor of an action failed; the list is shown instead:', error)
  emit('failed')
  return false
})
</script>

<template>
  <component
    :is="editor"
    :target-id="targetId"
    :payload-properties="payloadProperties"
    :model-value="modelValue"
    @update:model-value="emit('update:modelValue', $event)"
    @update:complete="emit('update:complete', $event)"
  />
</template>
