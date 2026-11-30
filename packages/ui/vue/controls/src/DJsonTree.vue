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
 * An answer, as a tree - opened two levels deep and drawn a screenful at
 * a time.
 *
 * Measured on 1500 records, 0.23 MB: a tree that renders every node of
 * every record stood after 15.8 seconds with 54,008 nodes in the
 * document, and scrolling stuttered for the rest of the visit. Virtual
 * scrolling draws the rows that fit and no others.
 *
 * It needs a number for that, not a stretched box, so the tree fills the
 * element it is put in and follows that element's height. Anything else
 * the tree takes - selecting a node, editing - is passed through as it is.
 *
 * Here rather than in one preview, because more than one place shows an
 * answer: the REST data source, and the REST connection that the source
 * reads through (#1161).
 */
import { onBeforeUnmount, ref, watch } from 'vue'
import VueJsonPretty from 'vue-json-pretty'
import 'vue-json-pretty/lib/styles.css'

defineOptions({ inheritAttrs: false })

withDefaults(
  defineProps<{
    data: unknown
    /** How many levels are open to begin with. */
    deep?: number
  }>(),
  { deep: 2 },
)

const pane = ref<HTMLElement | undefined>()
const height = ref(360)

/** What is left of the element once its own padding is taken off. */
function roomIn(element: HTMLElement): number {
  const box = getComputedStyle(element)
  const padding = parseFloat(box.paddingTop || '0') + parseFloat(box.paddingBottom || '0')
  return Math.max(120, element.clientHeight - padding)
}

/*
 * Measured when the element appears, not when this component mounts:
 * the caller may hold it behind a v-if, and an element measured before
 * it exists keeps the height it started with - a tree drawn in the top
 * third of its pane with the rest left empty.
 */
let watched: HTMLElement | undefined
const observer =
  typeof ResizeObserver === 'undefined'
    ? undefined
    : new ResizeObserver(() => {
        if (watched) height.value = roomIn(watched)
      })

const stop = watch(
  pane,
  (element) => {
    if (watched) observer?.unobserve(watched)
    watched = element
    if (!element) return
    height.value = roomIn(element)
    observer?.observe(element)
  },
  { immediate: true, flush: 'post' },
)

onBeforeUnmount(() => {
  stop()
  observer?.disconnect()
})
</script>

<template>
  <div ref="pane" class="json-tree">
    <VueJsonPretty v-bind="$attrs" :data="data as any" :deep="deep" virtual :height="height" />
  </div>
</template>

<style scoped>
.json-tree {
  height: 100%;
  min-height: 0;
  overflow: hidden;
}
</style>
