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
import { computed, inject, onMounted, ref, shallowRef, watch } from 'vue'
import {
  type ConnectionRepository,
  identifier as CONNECTION_REPOSITORY,
} from 'org.eclipse.daanse.board.app.lib.api.connection'
import { DButton, DInput, DJsonTree } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import {
  type Datasource,
  identifier as WORKSPACE,
  type Workspace,
} from 'org.eclipse.daanse.board.app.lib.model.workspace'
import { useEList, useEObject, useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import ReachLine from './ReachLine.vue'
import { classifyFailure, classifyStatus, type Reach } from './reachability'
import { lastPathOf, rememberPath } from './lastPaths'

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
/** What of the connection's model this reads: the address in its configuration. */
type Addressed = { config?: { url?: string } }

const held = useEObject(() => connections.getConnectionModel(props.itemId))
const base = computed(() => (held.value as Addressed | undefined)?.config?.url ?? '')

/** A preview waits longer than a reachability check: it reads the whole answer. */
const READ_TIMEOUT_MS = 30000

/** More than this many characters of a text answer are not drawn. */
const TEXT_LIMIT = 50000

/*
 * Paths known to work on this connection: those its data sources read.
 *
 * The empty preview used to offer `users?limit=10` below every address,
 * and on most APIs that path does not exist - the example led to a 404
 * (#1161). A path one of this connection's own sources reads has worked
 * before; where there is none, the example is a general one, on an
 * address that is plainly not this connection's.
 *
 * Read through the workspace's list, watched: a source made from this
 * preview, or changed elsewhere, is offered without opening it again.
 */
const workspace = inject<Workspace | null>(WORKSPACE, null)
const datasources = useEList(workspace ?? undefined, (w: Workspace) => w.datasources)

/** At most this many known paths are offered. */
const KNOWN_LIMIT = 3

const knownPaths = computed(() => {
  const found = new Set<string>()
  for (const each of datasources.value as Datasource[]) {
    const config = each.config as { connection?: string; resourceUrl?: string } | undefined
    const reads = each.connection?.uid ?? config?.connection
    const resource = config?.resourceUrl?.trim()
    if (reads === props.itemId && resource) found.add(resource)
  }
  return [...found].slice(0, KNOWN_LIMIT)
})

function readKnown(known: string) {
  path.value = known
  void readAsked()
}

const path = ref(lastPathOf(props.itemId) ?? '')
const reach = ref<Reach | 'checking' | undefined>(undefined)
/* Shallow: the answer is shown and thrown away, never written into. */
const tree = shallowRef<unknown>(undefined)
const text = ref<string | undefined>(undefined)
/* Set where the text was cut, not guessed from its length afterwards. */
const truncated = ref(false)
const notLive = ref(false)
/* The path the answer shown belongs to - not the one being typed. */
const answered = ref('')

/*
 * Which read is the current one. A path read while another read is still
 * under way starts over, and the first may come back last.
 */
let reading = 0

/*
 * Waits at most `ms` for `promise`, without aborting it.
 *
 * The connection answers a GET that is already on its way with the one in
 * flight, to every caller that asks for it. An abort signal handed to it
 * would end that shared request for a data source waiting on it too - and
 * a signal of the data source's would end the preview's. So the preview
 * stops waiting, and the request runs on for whoever else needs it.
 */
function withDeadline<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(Object.assign(new Error('no answer in time'), { name: 'TimeoutError' })),
      ms,
    )
  })
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer))
}

async function read() {
  const mine = ++reading
  const asked = path.value.trim()
  answered.value = asked
  reach.value = 'checking'
  tree.value = undefined
  text.value = undefined
  truncated.value = false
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
    const response: Response = await withDeadline(connection.fetch({ url: asked }), READ_TIMEOUT_MS)
    const body = await response.text()
    if (mine !== reading) return
    reach.value = classifyStatus(response.status)
    show(body)
    /*
     * Kept only once it answered with data. Kept before the answer, a path
     * that answered 404 was read again on the next visit, after a reload
     * too - the failure greeting the user again (#1161). A failing read
     * leaves the path that worked last in place.
     */
    if (answeredWithData.value) rememberPath(props.itemId, asked)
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
    truncated.value = body.length > TEXT_LIMIT
    text.value = truncated.value ? body.slice(0, TEXT_LIMIT) : body
  }
}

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
  if (!segments.length) return undefined
  const last = segments[segments.length - 1]
  /* A path is typed by hand; `rate%` is not an escape, and stays as typed. */
  try {
    return decodeURIComponent(last)
  } catch {
    return last
  }
}

/*
 * A data source is made of an answer seen, not of a path typed: only after
 * the path in the field has been read and answered with data. Offered
 * before the first read, the button made a source of whatever stood in the
 * field - in the tutorial, a source reading a 404 (#1161).
 */
const answeredWithData = computed(() => {
  const found = reach.value
  if (!found || found === 'checking' || found.kind !== 'ok') return false
  /* 2xx, not every 'ok': a redirect answered the address, not with data. */
  if (found.status >= 300) return false
  /* The bare base is a connection's, not a source's - a source needs a path. */
  if (!answered.value || answered.value !== path.value.trim()) return false
  /* An empty body is nothing to make a source of. */
  return tree.value !== undefined || text.value !== undefined
})

function createSource() {
  if (!answeredWithData.value) return
  const asked = path.value.trim()
  emit('createDatasource', {
    type: 'rest',
    name: nameFrom(asked),
    config: { resourceUrl: asked },
  })
}

/*
 * Nothing is read on opening, except a path read here before.
 *
 * It used to read the bare base address, and many APIs answer that with
 * 404 - so the first thing a new connection showed was an error code, for
 * a connection that worked. Now it opens on what to do, and on the path
 * from the last visit where there was one.
 */
const begun = ref(!!lastPathOf(props.itemId))

async function readAsked() {
  begun.value = true
  await read()
}

onMounted(() => {
  if (begun.value) void read()
})

/*
 * Another connection in the same component. The page keys the editor by
 * uid, so today this mounts afresh for each one; should that change, what
 * was shown and typed for the last connection must not be taken for this
 * one's.
 */
watch(
  () => props.itemId,
  (uid) => {
    reading++
    path.value = lastPathOf(uid) ?? ''
    answered.value = ''
    reach.value = undefined
    tree.value = undefined
    text.value = undefined
    truncated.value = false
    notLive.value = false
    begun.value = !!path.value
    if (begun.value) void read()
  },
)
</script>

<template>
  <div class="preview">
    <form class="preview__ask" @submit.prevent="readAsked">
      <DInput
        v-model="path"
        class="preview__path"
        :label="t('Preview.path')"
        stacked
      />
      <DButton type="submit" :disabled="reach === 'checking'">{{ t('Preview.read') }}</DButton>
    </form>
    <!-- Below the row, not as the field's hint, so the button lines up with the field. -->
    <p class="preview__base">{{ t('Preview.pathHint') }} <code class="preview__address">{{ base }}</code></p>

    <div class="preview__state">
      <p v-if="notLive" class="preview__note" role="alert">{{ t('Preview.notLive') }}</p>
      <!-- The base itself answering 404 is normal; a path doing so is not. -->
      <ReachLine v-else-if="reach" :reach="reach" :subject="answered ? 'path' : 'address'" />
      <DButton
        :intent="answeredWithData ? 'primary' : 'default'"
        size="sm"
        class="preview__make"
        :disabled="!answeredWithData"
        :title="answeredWithData ? undefined : t('Preview.createAfterRead')"
        @click="createSource"
      >
        {{ t('Preview.createDatasource') }}
      </DButton>
    </div>

    <div class="preview__answer">
      <div v-if="!begun" class="preview__start" data-empty>
        <p class="preview__lead">{{ t('Preview.start', { action: t('Preview.read') }) }}</p>
        <div v-if="knownPaths.length" class="preview__known" data-known>
          <p class="preview__note">{{ t('Preview.knownPaths') }}</p>
          <button
            v-for="known in knownPaths"
            :key="known"
            type="button"
            class="preview__known-path"
            @click="readKnown(known)"
          >
            <code class="preview__address">{{ known }}</code>
          </button>
        </div>
        <p v-else class="preview__note" data-example>{{ t('Preview.example') }}</p>
      </div>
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

.preview__address {
  font-family: var(--font-mono, monospace);
  color: var(--color-fg);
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

.preview__start {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.preview__known {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.preview__known-path {
  padding: 2px 6px;
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-sm, 4px);
  background: none;
  cursor: pointer;
  text-align: left;
}

.preview__known-path:hover,
.preview__known-path:focus-visible {
  border-color: var(--color-primary);
}

.preview__lead {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  color: var(--color-fg);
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
