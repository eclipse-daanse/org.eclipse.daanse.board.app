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
import { DIcon } from "org.eclipse.daanse.board.app.ui.vue.controls";
import { computed } from "vue";
import { default as icons } from "./svg";

const props = defineProps({
  icon: {
    type: String,
    required: true,
  },
  primaryColor: {
    type: String,
    default: "",
  },
  secondaryColor: {
    type: String,
    default: "",
  },
  height: {
    type: [String, Number],
    default: 24,
  },
  width: {
    type: [String, Number],
    default: 24,
  },
});

const icon = computed(() => icons[props.icon as keyof typeof icons]);
// Unset, an icon takes the text's colour and the theme's accent, light or dark.
const primaryColor = computed(() => props.primaryColor || 'currentColor');
const secondaryColor = computed(() => props.secondaryColor || 'var(--color-accent)');
const containerHeight = computed(() => typeof props.height === "number" ? props.height + "px" : props.height);
const containerWidth = computed(() => typeof props.width === "number" ? props.width + "px" : props.width);
</script>
<template>
  <div class="icon-container" v-if="icon">
    <component :is="icon"></component>
  </div>
  <DIcon v-else :name="props.icon" class="icon-fallback" />
</template>
<style scoped>
.icon-fallback {
  margin-right: 4px;
}

.icon-container {
  height: v-bind(containerHeight);
  width: v-bind(containerWidth);
  margin-right: 4px;
}

/* The paths belong to the icon component inside, which this scope does not reach. */
.icon-container :deep(.stPrimary) {
  fill: v-bind(primaryColor);
}

.icon-container :deep(.stSecondary) {
  fill: v-bind(secondaryColor);
}

.icon-container :deep(.st0) {
  fill: none;
}
</style>
