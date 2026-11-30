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
import { DInput } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'

const { config } = defineProps<{
  config: any
}>()

/* The same words the create wizard uses for this field (#1449). */
const { t } = useTranslation('connectionGraphql')
</script>

<template>
  <!-- eslint-disable-next-line vue/no-mutating-props -->
  <DInput v-model="config.url" :label="t('Fields.url')" :hint="t('Hints.url')" />
</template>
