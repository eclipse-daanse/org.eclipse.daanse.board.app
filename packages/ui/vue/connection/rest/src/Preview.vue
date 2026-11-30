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
 * What a REST connection answers, before any data source is built on it.
 *
 * A connection was an address and nothing to look at: to see whether the
 * API held what one was after, one had to create a data source first, and
 * the only feedback on the connection itself was a reachability line that
 * was often wrong (#1161, #1447). Here a path below the address is asked
 * for, the answer is shown in the tree the REST data source shows, and the
 * path becomes a data source in one step.
 *
 * The path is not saved with the connection. A connection is an address
 * and how to reach it; which of its paths someone looked at is a visit, not
 * a setting - and the place where a path is kept is the data source it
 * turns into, which is what the button below is for.
 *
 * Read through the connection the app holds, not past it: whatever that
 * connection does with a request - its cache among it - happens here too,
 * and what is shown is what a data source on it would get.
 */
import { computed, inject, onMounted, ref, shallowRef } from 'vue'
import {
  type ConnectionRepository,
  identifier as CONNECTION_REPOSITORY,
} from 'org.eclipse.daanse.board.app.lib.api.connection'
import { DButton, DInput, DJsonTree } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { useEObject, useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import ReachLine from './ReachLine.vue'
import { classifyFailure, classifyStatus, type Reach } from './reachability'

const props = defineProps<{ itemId: string }>()

const emit = defineEmits<{
  /** A data source to be made of what is shown - the page holds the dialog. */
  createDatasource: [
    proposal: { type: string; name?: string; config?: Record<string, unknown> },
  ]
}>()

const { t } = useTranslation('connectionRest')

const connections = inject<ConnectionRepository>(CONNECTION_REPOSITORY)!

/* Through the watched model, so an address saved in the settings is the
  one shown here (#1093). */
const held = useEObject(() => connections.getConnectionModel(props.itemId) as any)
const base = computed(() => ((held.value as any)?.config?.url as string | undefined) ?? '')

/** A preview waits longer than a reachability check: it reads the whole answer. */
const READ_TIMEOUT_MS = 30000

/** More than this many characters of a text answer are not drawn. */
const TEXT_LIMIT = 50000

const path = ref('')
const reach = ref<Reach | 'checking' | undefined>(undefined)
/* Shallow: the answer is shown and thrown away, never written into. */
const tree = shallowRef<unknown>(undefined)
const text = ref<string | undefined>(undefined)
const notLive = ref(false)
/* The path the answer shown belongs to - not the one being typed. */
const answered = ref('')

/*
 * Which read is the current one. A path read while another read is still
 * under way starts over, and the first may come back last.
 */
let reading = 0

function timeoutSignal(ms: number): AbortSignal | undefined {
  return typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
    ? AbortSignal.timeout(ms)
    : undefined
}

async function read() {
  const mine = ++reading
  const asked = path.value.trim()
  answered.value = asked
  reach.value = 'checking'
  tree.value = undefined
  text.value = undefined
  notLive.value = false

  let connection: any
  try {
    connection = connections.getConnection(props.itemId)
  } catch {
    connection = undefined
  }
  if (!connection?.fetch) {
    /* Modelled, but its configuration is not complete enough to be live. */
    notLive.value = true
    reach.value = undefined
    return
  }

  try {
    const response: Response = await connection.fetch(
      { url: asked },
      { signal: timeoutSignal(READ_TIMEOUT_MS) },
    )
    const body = await response.text()
    if (mine !== reading) return
    reach.value = classifyStatus(response.status)
    show(body)
  } catch (error) {
    const found = await classifyFailure(error, base.value + asked, READ_TIMEOUT_MS)
    if (mine === reading) reach.value = found
  }
}

/** JSON as a tree; anything else as the text it is. */
function show(body: string) {
  if (!body) return
  try {
    tree.value = JSON.parse(body)
  } catch {
    text.value = body.length > TEXT_LIMIT ? body.slice(0, TEXT_LIMIT) : body
  }
}

const truncated = computed(() => (text.value?.length ?? 0) >= TEXT_LIMIT)

const nothing = computed(
  () =>
    reach.value !== undefined &&
    reach.value !== 'checking' &&
    (reach.value.kind === 'ok' || reach.value.kind === 'answers') &&
    tree.value === undefined &&
    text.value === undefined,
)

/** "forecast?latitude=…" -> "forecast": what the new source is called. */
function nameFrom(asked: string): string | undefined {
  const segments = asked.split(/[?#]/)[0].split('/').filter(Boolean)
  return segments.length ? decodeURIComponent(segments[segments.length - 1]) : undefined
}

function createSource() {
  const asked = path.value.trim()
  emit('createDatasource', {
    type: 'rest',
    name: nameFrom(asked),
    config: asked ? { resourceUrl: asked } : undefined,
  })
}

/* Opening on the preview is asking what the address answers. */
onMounted(() => {
  void read()
})
</script>

<template>
  <div class="preview">
    <form class="preview__ask" @submit.prevent="read">
      <DInput
        v-model="path"
        class="preview__path"
        :label="t('Preview.path')"
        stacked
        placeholder="forecast?latitude=50.93&longitude=11.59"
      />
      <DButton type="submit" :disabled="reach === 'checking'">{{ t('Preview.read') }}</DButton>
    </form>
    <!-- Below the row, not as the field's hint, so the button lines up with the field. -->
    <p class="preview__base">{{ t('Preview.pathHint', { base }) }}</p>

    <div class="preview__state">
      <p v-if="notLive" class="preview__note" role="alert">{{ t('Preview.notLive') }}</p>
      <!-- The base itself answering 404 is normal; a path doing so is not. -->
      <ReachLine v-else-if="reach" :reach="reach" :subject="answered ? 'path' : 'address'" />
      <DButton intent="primary" size="sm" class="preview__make" @click="createSource">
        {{ t('Preview.createDatasource') }}
      </DButton>
    </div>

    <div class="preview__answer">
      <DJsonTree v-if="tree !== undefined" :data="tree" />
      <template v-else-if="text !== undefined">
        <p v-if="truncated" class="preview__note">{{ t('Preview.truncated', { count: TEXT_LIMIT }) }}</p>
        <pre class="preview__text">{{ text }}</pre>
      </template>
      <p v-else-if="nothing" class="preview__note">{{ t('Preview.empty') }}</p>
    </div>
  </div>
</template>

<style scoped>
.preview {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  min-height: 0;
}

.preview__ask {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}

.preview__base {
  margin: -6px 0 0;
  font-family: var(--font-sans);
  font-size: var(--text-xs);
  color: var(--color-dim);
  overflow-wrap: anywhere;
}

.preview__path {
  flex: 1 1 auto;
  min-width: 0;
}

.preview__state {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.preview__make {
  flex: none;
  margin-left: auto;
}

.preview__answer {
  flex: 1 1 auto;
  min-height: 240px;
  overflow: hidden;
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-md, 6px);
  padding: 12px;
}

.preview__text {
  margin: 0;
  height: 100%;
  overflow: auto;
  font-family: var(--font-mono, monospace);
  font-size: var(--text-xs);
  white-space: pre-wrap;
  word-break: break-word;
}

.preview__note {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  color: var(--color-dim);
}
</style>
