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
 * A new REST connection: its address, and whether anything answers there.
 *
 * The address is the one field the model declares, asked in the words the
 * generic form used for it. What the generic form could not do is say
 * whether the server is there - the person found that out only after
 * "Create", in the settings of the connection (#1447).
 */
import { computed } from 'vue'
import { DInput } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import ReachabilityCheck from './ReachabilityCheck.vue'
import { isFetchable } from './reachability'

const props = defineProps<{
  /** The configuration being filled in - written through directly. */
  config: Record<string, unknown>
}>()

const { t } = useTranslation('connectionRest')

const url = computed({
  get: () => (props.config.url as string | undefined) ?? '',
  set: (value: string) => {
    props.config.url = value
  },
})

const urlError = computed(() => (!url.value || isFetchable(url.value) ? undefined : t('Rest.invalidUrl')))
</script>

<template>
  <div class="create">
    <DInput
      v-model="url"
      :label="t('Fields.url')"
      :hint="t('Hints.url')"
      :error="urlError"
      :placeholder="t('Placeholders.url')"
      stacked
      required
    />
    <ReachabilityCheck :url="url" />
  </div>
</template>

<style scoped>
.create {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
</style>
