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
/*
 * A row of periods a chart steps through: back, play or pause, forward,
 * and a track with a tick per period that can be clicked or dragged along.
 *
 * Only the position is kept here - which frame, and whether it plays. What
 * a frame shows is the chart's business, so one timeline can drive one
 * chart or a dozen drawn side by side, and a chart drawn by ECharts and one
 * drawn by Chart.js step the same way.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import DIcon from './DIcon.vue'
import { useText } from './useText'

const props = withDefaults(
  defineProps<{
    /** The periods, in the order they are played. */
    labels: string[]
    /** How long a period stays, in milliseconds. */
    interval?: number
    /** Back to the first period after the last, rather than stopping there. */
    loop?: boolean
    /** Only the buttons and the track: the name of a period is said by the chart. */
    compact?: boolean
  }>(),
  { interval: 1500, loop: true, compact: false },
)

const frame = defineModel<number>({ default: 0 })
const playing = defineModel<boolean>('playing', { default: false })
const t = useText()

const last = computed(() => Math.max(0, props.labels.length - 1))
const at = computed(() => Math.min(Math.max(0, Math.round(frame.value ?? 0)), last.value))
const current = computed(() => props.labels[at.value] ?? '')
/* Where a tick stands on the track, in percent; a single period stands at the start. */
const place = (index: number) => (last.value ? (index / last.value) * 100 : 0)

function go(to: number) {
  frame.value = Math.min(Math.max(0, to), last.value)
}

function step(by: number) {
  const next = at.value + by
  if (next > last.value) go(props.loop ? 0 : last.value)
  else if (next < 0) go(props.loop ? last.value : 0)
  else go(next)
}

let timer: ReturnType<typeof setInterval> | undefined
function stop() {
  if (timer !== undefined) clearInterval(timer)
  timer = undefined
}

function tick() {
  // At the end without a loop the play stops there, rather than standing on the last period pressing on.
  if (!props.loop && at.value >= last.value) {
    playing.value = false
    return
  }
  step(1)
}

watch(
  [playing, () => props.interval, last],
  ([on, interval, end]) => {
    stop()
    if (!on || end < 1) return
    timer = setInterval(tick, Math.max(100, Number(interval) || 1500))
  },
  { immediate: true },
)
onBeforeUnmount(stop)

function toggle() {
  // Played from the end without a loop, it would stop at once: it starts over instead.
  if (!playing.value && !props.loop && at.value >= last.value) go(0)
  playing.value = !playing.value
}

/* The track takes a click and a drag: the period nearest to the pointer. */
const track = ref<HTMLElement>()
let dragging = false
function seek(event: PointerEvent) {
  const box = track.value?.getBoundingClientRect()
  if (!box || !box.width) return
  const share = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width))
  go(Math.round(share * last.value))
}
function press(event: PointerEvent) {
  dragging = true
  playing.value = false
  ;(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId)
  seek(event)
}
function move(event: PointerEvent) {
  if (dragging) seek(event)
}
function release() {
  dragging = false
}

function key(event: KeyboardEvent) {
  const moves: Record<string, () => void> = {
    ArrowLeft: () => step(-1),
    ArrowRight: () => step(1),
    Home: () => go(0),
    End: () => go(last.value),
  }
  const action = moves[event.key]
  if (!action) return
  event.preventDefault()
  playing.value = false
  action()
}
</script>

<template>
  <div class="timeline" :class="{ 'timeline--compact': compact }">
    <button type="button" class="timeline__button" :aria-label="t('Timeline.back', 'Previous period')" :title="t('Timeline.back', 'Previous period')" @click="playing = false; step(-1)">
      <DIcon name="skip_previous" size="lg" />
    </button>
    <button
      type="button"
      class="timeline__button timeline__button--play"
      :aria-pressed="playing"
      :aria-label="playing ? t('Timeline.pause', 'Pause') : t('Timeline.play', 'Play')"
      :title="playing ? t('Timeline.pause', 'Pause') : t('Timeline.play', 'Play')"
      @click="toggle"
    >
      <DIcon :name="playing ? 'pause' : 'play_arrow'" size="lg" />
    </button>
    <button type="button" class="timeline__button" :aria-label="t('Timeline.forward', 'Next period')" :title="t('Timeline.forward', 'Next period')" @click="playing = false; step(1)">
      <DIcon name="skip_next" size="lg" />
    </button>
    <div
      ref="track"
      class="timeline__track"
      role="slider"
      tabindex="0"
      :aria-label="t('Timeline.period', 'Period')"
      :aria-valuemin="0"
      :aria-valuemax="last"
      :aria-valuenow="at"
      :aria-valuetext="current"
      @pointerdown="press"
      @pointermove="move"
      @pointerup="release"
      @pointercancel="release"
      @keydown="key"
    >
      <div class="timeline__line" />
      <div class="timeline__progress" :style="{ width: `${place(at)}%` }" />
      <span
        v-for="(label, index) in labels"
        :key="index"
        class="timeline__tick"
        :class="{ 'timeline__tick--passed': index <= at }"
        :style="{ left: `${place(index)}%` }"
        :title="label"
      />
      <span class="timeline__knob" :style="{ left: `${place(at)}%` }" />
    </div>
    <span v-if="!compact" class="timeline__label" :title="current">{{ current }}</span>
  </div>
</template>

<style scoped>
.timeline {
  display: flex;
  align-items: center;
  gap: 2px;
  height: 32px;
  padding: 0 6px;
  color: inherit;
  font-size: 0.75rem;
  user-select: none;
}

.timeline__button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: inherit;
  opacity: 0.75;
  cursor: pointer;
}

.timeline__button:hover,
.timeline__button:focus-visible {
  opacity: 1;
  background: color-mix(in srgb, currentColor 12%, transparent);
}

.timeline__button--play {
  opacity: 1;
  color: var(--color-accent, #4f7cff);
}


.timeline__track {
  position: relative;
  flex: 1;
  min-width: 40px;
  height: 24px;
  margin: 0 10px;
  cursor: pointer;
  touch-action: none;
  outline: none;
}

.timeline__track:focus-visible .timeline__knob {
  outline: 2px solid var(--color-accent, #4f7cff);
  outline-offset: 2px;
}

.timeline__line,
.timeline__progress {
  position: absolute;
  top: 50%;
  left: 0;
  height: 2px;
  transform: translateY(-50%);
  border-radius: 1px;
}

.timeline__line {
  right: 0;
  background: color-mix(in srgb, currentColor 22%, transparent);
}

.timeline__progress {
  background: var(--color-accent, #4f7cff);
  transition: width 0.25s ease;
}

.timeline__tick {
  position: absolute;
  top: 50%;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  background: color-mix(in srgb, currentColor 35%, transparent);
}

.timeline__tick--passed {
  background: var(--color-accent, #4f7cff);
}

.timeline__knob {
  position: absolute;
  top: 50%;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  background: var(--color-accent, #4f7cff);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--color-accent, #4f7cff) 25%, transparent);
  transition: left 0.25s ease;
}

.timeline__label {
  flex: none;
  max-width: 40%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

/* On a small tile the ticks would run into each other: only the line and the knob. */
.timeline--compact .timeline__tick {
  display: none;
}
</style>
