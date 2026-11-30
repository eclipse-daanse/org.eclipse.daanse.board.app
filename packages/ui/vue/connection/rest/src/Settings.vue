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
import { computed, onMounted, ref, watch } from 'vue'
import { DCheckbox, DInput } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import ReachabilityCheck from './ReachabilityCheck.vue'
import { isFetchable } from './reachability'

const { config } = defineProps<{
  config: any
}>()

const { t } = useTranslation('connectionRest')

const url = ref(config.url)
const cacheEnabled = ref(config.cacheEnabled ?? false)
const cacheTTL = ref(config.cacheTTL ?? 30000)

/** The smallest cache lifetime that is worth keeping one for. */
const MIN_TTL = 1000

const urlError = computed(() => (!url.value || isFetchable(url.value) ? undefined : t('Rest.invalidUrl')))
const ttlError = computed(() => (cacheTTL.value >= MIN_TTL ? undefined : t('Rest.minTtl', { ms: MIN_TTL })))

/*
 * Written at once. It used to wait 700 ms, which was there to keep the
 * reachability check from asking on every keystroke - and a Save within
 * those 700 ms stored the address as it was before the last keystroke.
 * The check waits for the address to settle on its own now.
 */
watch(url, (newUrl) => {
  if (newUrl !== config.url) config.url = newUrl
})

watch(cacheEnabled, (newValue) => {
  config.cacheEnabled = newValue
})

watch(cacheTTL, (newValue) => {
  config.cacheTTL = newValue
})

onMounted(() => {
  if (config.url) url.value = config.url
  cacheEnabled.value = config.cacheEnabled ?? false
  cacheTTL.value = config.cacheTTL ?? 30000
})
</script>

<template>
  <div class="rest">
    <DInput v-model="url" :label="t('Fields.url')" :hint="t('Hints.url')" :error="urlError" />

    <ReachabilityCheck :url="url" />

    <DCheckbox v-model="cacheEnabled" :label="t('Rest.cache')" />

    <DInput
      v-if="cacheEnabled"
      v-model.number="cacheTTL"
      :label="t('Rest.ttl')"
      type="number"
      suffix="ms"
      :min="MIN_TTL"
      :max="3600000"
      :error="ttlError"
      :hint="t('Rest.ttlHint')"
    />
  </div>
</template>

<style scoped>
.rest {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
</style>
