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
 * Whether the server at an address answers - checked when the address
 * settles, and again on request.
 *
 * The same check in the settings of a connection and in the dialog that
 * creates one, so the person finds out before "Create" and not afterwards
 * in a different view (#1447).
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { debounce } from 'lodash'
import { DButton } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import ReachLine from './ReachLine.vue'
import { checkReachability, isFetchable, type Reach } from './reachability'

const props = withDefaults(
  defineProps<{
    url?: string
    /** How long the address has to stand still before it is checked. */
    settle?: number
  }>(),
  { url: '', settle: 700 },
)

const { t } = useTranslation('connectionRest')

const reach = ref<Reach | 'checking' | undefined>(undefined)

/*
 * Which check is the current one. An address typed on while a check is
 * under way starts another, and the first may come back last - it would
 * then write its answer over the newer one. Counted, as a promise cannot
 * be withdrawn.
 */
let asking = 0

/* The requests of the check under way, withdrawn when the form closes. */
let running: AbortController | undefined

async function check() {
  const url = props.url
  const mine = ++asking
  if (!url || !isFetchable(url)) {
    reach.value = undefined
    return
  }
  reach.value = 'checking'
  running = typeof AbortController === 'undefined' ? undefined : new AbortController()
  const found = await checkReachability(url, undefined, running?.signal)
  if (mine === asking) reach.value = found
}

const settled = debounce(check, props.settle)

watch(
  () => props.url,
  () => {
    /* What is shown belongs to the old address until the new one is checked. */
    asking++
    reach.value = undefined
    settled()
  },
)

onMounted(() => {
  if (props.url) void check()
})

/* A form closed while an address was settling asks nothing more. */
onBeforeUnmount(() => {
  settled.cancel()
  asking++
  running?.abort()
})

defineExpose({ check })
</script>

<template>
  <div v-if="url" class="check">
    <ReachLine :reach="reach" />
    <DButton
      intent="quiet"
      size="sm"
      class="check__again"
      :disabled="reach === 'checking' || !isFetchable(url)"
      @click="check"
    >
      {{ t('Reach.check') }}
    </DButton>
  </div>
</template>

<style scoped>
.check {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin: 0 0 4px;
}

.check__again {
  flex: none;
}
</style>
