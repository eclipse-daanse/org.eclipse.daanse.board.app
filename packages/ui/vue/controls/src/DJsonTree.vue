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
 *
 * And only an excerpt of it (#1517): drawing a screenful still meant
 * laying out every node first, and a 4.2 MB answer held the browser for
 * longer than anyone waits. Lists show their first entries and say how
 * many more there are; see jsonExcerpt. The markers are not offered for
 * choosing, and a path chosen in the excerpt is the answer's own path.
 * What the tree emits as edited data is the excerpt, markers and all -
 * nothing listens to that today; a caller that wants edits passes
 * `:limits="false"`.
 */
import { computed, onBeforeUnmount, ref, useAttrs, watch } from 'vue'
import VueJsonPretty from 'vue-json-pretty'
import 'vue-json-pretty/lib/styles.css'
import { EXCERPT_LIMITS, excerptOf, type ExcerptLimits } from './jsonExcerpt'
import { useText } from './useText'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    data: unknown
    /** How many levels are open to begin with. */
    deep?: number
    /** How much of the answer is drawn; `false` draws all of it. */
    limits?: ExcerptLimits | false
  }>(),
  { deep: 2, limits: () => EXCERPT_LIMITS },
)

const t = useText()
const attrs = useAttrs()

const shown = computed(() => {
  if (props.limits === false) return { data: props.data, cut: false, markers: new Set<string>() }
  return excerptOf(
    props.data,
    (count) => t('JsonTree.more', '… and {count} more', { count }),
    props.limits,
    String(attrs.rootPath ?? attrs['root-path'] ?? 'root'),
  )
})

/* A marker stands for what is left out; it is nothing to choose. */
const selectable = (node: { path: string }) => {
  if (shown.value.markers.has(node.path)) return false
  const asked = (attrs.nodeSelectable ?? attrs['node-selectable']) as ((node: unknown) => boolean) | undefined
  return asked ? asked(node) : true
}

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
    <VueJsonPretty
      v-bind="$attrs"
      :data="shown.data as any"
      :deep="deep"
      :node-selectable="selectable"
      virtual
      :height="height"
    />
  </div>
</template>

<style scoped>
.json-tree {
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

/*
 * The tree's own colours are for a white page: a selected or hovered row
 * on a near-white fill, a white circle in front of each row, and values
 * in greens and blues picked against white. On the dark ground the light
 * text on that fill could not be read, and the circles looked like
 * decoration rather than something to click (#1454). Every colour below
 * comes from the theme, so both themes are measured ones.
 */
.json-tree :deep(.vjs-tree) {
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  color: var(--color-fg);
}

.json-tree :deep(.vjs-tree-node:hover) {
  background-color: var(--color-raised);
}

.json-tree :deep(.vjs-tree-node.is-highlight),
.json-tree :deep(.vjs-tree-node.is-highlight:hover) {
  background-color: color-mix(in srgb, var(--color-accent) 22%, transparent);
  box-shadow: inset 2px 0 0 var(--color-accent);
  color: var(--color-fg);
}

.json-tree :deep(.vjs-tree-node-actions) {
  background-color: var(--color-raised);
}

/* On a selected row it would sit as a grey patch on the accent tint. */
.json-tree :deep(.vjs-tree-node.is-highlight .vjs-tree-node-actions) {
  background-color: transparent;
}

/* A control, drawn as one: an outlined ring that answers the pointer. */
.json-tree :deep(.vjs-check-controller-inner) {
  background-color: var(--color-bg);
  border: 1px solid var(--color-outline);
}

.json-tree :deep(.vjs-tree-node:hover .vjs-check-controller-inner),
.json-tree :deep(.vjs-check-controller:focus-within .vjs-check-controller-inner) {
  border-color: var(--color-accent);
}

.json-tree :deep(.vjs-check-controller.is-checked .vjs-check-controller-inner) {
  background-color: var(--color-accent);
  border-color: var(--color-accent);
}

.json-tree :deep(.vjs-check-controller-inner.is-radio::after),
.json-tree :deep(.vjs-check-controller-inner.is-checkbox::after) {
  border-color: var(--color-onAccent);
}

.json-tree :deep(.vjs-check-controller-inner.is-radio::after) {
  background-color: var(--color-onAccent);
}

.json-tree :deep(.vjs-tree-brackets:hover),
.json-tree :deep(.vjs-carets:hover),
.json-tree :deep(.vjs-tree-node-actions-item:hover) {
  color: var(--color-accent);
}

.json-tree :deep(.vjs-indent-unit.has-line) {
  border-left-color: var(--color-divider);
}

.json-tree :deep(.vjs-comment) {
  color: var(--color-dim);
}

.json-tree :deep(.vjs-value-string) {
  color: var(--color-ok);
}

.json-tree :deep(.vjs-value-number),
.json-tree :deep(.vjs-value-boolean) {
  color: var(--color-kw);
}

.json-tree :deep(.vjs-value-null),
.json-tree :deep(.vjs-value-undefined) {
  color: var(--color-fn);
}
</style>
