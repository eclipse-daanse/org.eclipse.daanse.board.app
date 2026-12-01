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
 * A connection and a data source, from one pasted address (#1502).
 *
 * Reading one endpoint took two dialogs and a split made in one's head:
 * a connection with a base address, then a path in its preview. What
 * people have is one URL, copied from documentation or the browser. Here
 * it is pasted and read once; the answer - or why there is none - is
 * shown, and a cut into base and path is proposed, which can be moved.
 *
 * Nothing is created here. "Create" hands the proposal to the shell, which
 * makes it through the same repository calls as the two create dialogs.
 * Nothing is proposed for an address that is not valid, not reachable, or
 * not answered with data - so nothing can be created from one.
 */
import { computed, ref, shallowRef, watch } from 'vue'
import type { FromUrlProposal } from 'org.eclipse.daanse.board.app.lib.api.connection'
import { DButton, DCheckbox, DInput, DJsonTree, DSelect } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'
/*
 * The source's own reading of its address - path and parameters - not a
 * second one: what is shown here is what its settings will show (#1456).
 */
import { splitResourceUrl } from 'org.eclipse.daanse.board.app.ui.vue.datasource.rest/src/resourceUrl'
import ReachLine from './ReachLine.vue'
import { classifyFailure, classifyStatus, type Reach } from './reachability'
import {
  connectionAt,
  connectionName,
  cutAt,
  cutPoints,
  parseAddress,
  proposeCut,
  secretParameters,
  sourceName,
  sourceTypeFor,
  type KnownConnection,
} from './fromUrl'

const props = withDefaults(
  defineProps<{
    /** The connections already in the workspace, to reuse one that fits. */
    connections?: readonly KnownConnection[]
    /** The source types that read through a REST connection, with their names. */
    sourceTypes?: readonly { type: string; label: string }[]
  }>(),
  { connections: () => [], sourceTypes: () => [{ type: 'rest', label: 'rest' }] },
)

const emit = defineEmits<{
  create: [proposal: FromUrlProposal]
  cancel: []
}>()

const { t } = useTranslation('connectionRest')

/** How long the one read may take. */
const READ_TIMEOUT_MS = 30000

const pasted = ref('')
const problem = ref<'invalid' | 'scheme' | 'credentials' | undefined>(undefined)
const reach = ref<Reach | 'checking' | undefined>(undefined)
/* Shallow: shown and thrown away, never written into. */
const answer = shallowRef<unknown>(undefined)
const answerText = ref<string | undefined>(undefined)

/** The address that was read, and what the proposal is made of. */
const read = shallowRef<{ address: string; url: URL; contentType: string | null } | undefined>(undefined)

const cut = ref(0)
const connectionLabel = ref('')
const sourceLabel = ref('')
const sourceType = ref('rest')
const secretsAccepted = ref(false)

/* Which read is the current one; an address read again while one is under way. */
let reading = 0

function timeoutSignal(ms: number): AbortSignal | undefined {
  return typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
    ? AbortSignal.timeout(ms)
    : undefined
}

async function fetchAddress() {
  const mine = ++reading
  read.value = undefined
  answer.value = undefined
  answerText.value = undefined
  reach.value = undefined
  secretsAccepted.value = false

  const parsed = parseAddress(pasted.value)
  if (!parsed.ok) {
    problem.value = parsed.reason
    return
  }
  problem.value = undefined
  reach.value = 'checking'

  try {
    const response = await fetch(parsed.address, { signal: timeoutSignal(READ_TIMEOUT_MS) })
    const body = await response.text()
    if (mine !== reading) return
    reach.value = classifyStatus(response.status)
    if (!body) return
    /* Also what a failing server says instead - the reach line points to it. */
    try {
      answer.value = JSON.parse(body)
    } catch {
      answerText.value = body.slice(0, 5000)
    }
    if (response.status < 200 || response.status >= 300) return
    propose(parsed.address, parsed.url, response.headers?.get?.('content-type') ?? null)
  } catch (error) {
    const found = await classifyFailure(error, parsed.address, READ_TIMEOUT_MS)
    if (mine === reading) reach.value = found
  }
}

/** The cut, the names and the type, proposed from what was read. */
function propose(address: string, url: URL, contentType: string | null) {
  read.value = { address, url, contentType }
  cut.value = proposeCut(address, url, props.connections)
  connectionLabel.value = connectionName(url)
  sourceLabel.value = sourceName(address.slice(cut.value)) ?? connectionLabel.value
  sourceType.value = sourceTypeFor(
    contentType,
    props.sourceTypes.map((each) => each.type),
  )
}

/*
 * An address changed after it was read is not the one the proposal shows:
 * the proposal goes, so nothing is made of an address that was not read.
 */
watch(pasted, (text) => {
  const parsed = parseAddress(text)
  if (read.value && parsed.ok && parsed.address === read.value.address) return
  if (!read.value && !problem.value && !reach.value) return
  reading++
  read.value = undefined
  answer.value = undefined
  answerText.value = undefined
  reach.value = undefined
  problem.value = undefined
})

/** The places the address can be cut, and the piece each one starts the path with. */
const pieces = computed(() => {
  const at = read.value
  if (!at) return []
  const points = cutPoints(at.address, at.url)
  const query = at.address.indexOf('?', at.url.origin.length)
  const pathEnd = query < 0 ? at.address.length : query
  return points.map((point, index) => ({
    point,
    text: at.address.slice(point, points[index + 1] ?? pathEnd) || '/',
  }))
})

const origin = computed(() => (read.value ? read.value.address.slice(0, pieces.value[0]?.point ?? 0) : ''))

/** The base and the path at the current cut, and the connection that has that base. */
const split = computed(() => {
  const at = read.value
  if (!at) return undefined
  const { base } = cutAt(at.address, cut.value)
  const reused = connectionAt(base, props.connections)
  /* Cut after the reused connection's own base, so the two still make the address. */
  const reusedBase = reused ? String(reused.config?.url) : base
  const path = at.address.slice(reusedBase.length)
  return { base: reusedBase, path, reused }
})

const parameters = computed(() => (split.value ? splitResourceUrl(split.value.path).parameters : []))

const secrets = computed(() => secretParameters(parameters.value.map((each) => each.name)))

function moveCut(point: number) {
  const before = split.value?.path
  cut.value = point
  /* A name still the proposed one follows the path; one typed is kept. */
  if (before !== undefined && sourceLabel.value === (sourceName(before) ?? connectionLabel.value)) {
    sourceLabel.value = sourceName(split.value!.path) ?? connectionLabel.value
  }
}

const ready = computed(
  () =>
    !!split.value &&
    !!split.value.path &&
    !!sourceLabel.value.trim() &&
    (!!split.value.reused || !!connectionLabel.value.trim()) &&
    (!secrets.value.length || secretsAccepted.value),
)

function create() {
  if (!ready.value || !split.value) return
  const { base, path, reused } = split.value
  emit('create', {
    connection: reused
      ? { reuse: reused.uid }
      : { type: 'rest', name: connectionLabel.value.trim(), config: { url: base } },
    datasource: {
      type: sourceType.value,
      name: sourceLabel.value.trim(),
      config: { resourceUrl: path },
    },
  })
}

defineExpose({ fetchAddress })
</script>

<template>
  <div class="from-url">
    <form class="from-url__ask" @submit.prevent="fetchAddress">
      <DInput
        v-model="pasted"
        class="from-url__address"
        :label="t('FromUrl.address')"
        :hint="t('FromUrl.addressHint')"
        stacked
      />
      <DButton type="submit" :disabled="reach === 'checking'">{{ t('Preview.read') }}</DButton>
    </form>

    <p v-if="problem" class="from-url__problem" role="alert" :data-problem="problem">
      {{ t(`FromUrl.problem.${problem}`) }}
    </p>
    <!-- i18n-keys: connectionRest:FromUrl.problem.* -->

    <template v-if="reach">
      <ReachLine :reach="reach" subject="path" />
      <p v-if="reach !== 'checking' && !read" class="from-url__nothing" data-nothing>
        {{ t('FromUrl.nothing') }}
      </p>
    </template>

    <template v-if="read && split">
      <section class="from-url__part" data-split>
        <h3 class="from-url__heading">{{ t('FromUrl.split') }}</h3>
        <p class="from-url__note">{{ t('FromUrl.splitHint') }}</p>
        <div class="from-url__pieces" role="group" :aria-label="t('FromUrl.split')">
          <span class="from-url__piece from-url__piece--base">{{ origin }}</span>
          <button
            v-for="piece in pieces"
            :key="piece.point"
            type="button"
            class="from-url__piece"
            :class="{ 'from-url__piece--base': piece.point < cut, 'from-url__piece--start': piece.point === cut }"
            :aria-pressed="piece.point === cut"
            :data-point="piece.point"
            @click="moveCut(piece.point)"
          >
            {{ piece.text }}
          </button>
        </div>
        <dl class="from-url__result">
          <dt>{{ t('FromUrl.base') }}</dt>
          <dd><code data-base>{{ split.base }}</code></dd>
          <dt>{{ t('Preview.path') }}</dt>
          <dd><code data-path>{{ split.path }}</code></dd>
        </dl>
      </section>

      <section class="from-url__part">
        <h3 class="from-url__heading">{{ t('FromUrl.connection') }}</h3>
        <p v-if="split.reused" class="from-url__note" data-reused>
          {{ t('FromUrl.reused', { name: split.reused.name || split.reused.uid }) }}
        </p>
        <DInput v-else v-model="connectionLabel" :label="t('FromUrl.connectionName')" stacked required />
      </section>

      <section class="from-url__part">
        <h3 class="from-url__heading">{{ t('FromUrl.datasource') }}</h3>
        <DInput v-model="sourceLabel" :label="t('FromUrl.datasourceName')" stacked required />
        <DSelect
          v-if="sourceTypes.length > 1"
          v-model="sourceType"
          :label="t('FromUrl.type')"
          :options="sourceTypes as any"
          value-key="type"
          label-key="label"
        />
        <table v-if="parameters.length" class="from-url__parameters" data-parameters>
          <thead>
            <tr>
              <th>{{ t('FromUrl.parameter') }}</th>
              <th>{{ t('FromUrl.value') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(each, index) in parameters" :key="index">
              <td><code>{{ each.name }}</code></td>
              <td><code>{{ each.value }}</code></td>
            </tr>
          </tbody>
        </table>
        <div v-if="secrets.length" class="from-url__secrets" role="alert" data-secrets>
          <p>{{ t('FromUrl.secrets', { names: secrets.join(', ') }) }}</p>
          <DCheckbox v-model="secretsAccepted" :label="t('FromUrl.secretsAccept')" />
        </div>
      </section>

    </template>

    <section v-if="answer !== undefined || answerText !== undefined" class="from-url__part" data-answer>
      <h3 class="from-url__heading">{{ t('FromUrl.answer') }}</h3>
      <div class="from-url__answer">
        <DJsonTree v-if="answer !== undefined" :data="answer" />
        <pre v-else class="from-url__text">{{ answerText }}</pre>
      </div>
    </section>

    <div class="from-url__actions">
      <DButton intent="quiet" @click="emit('cancel')">{{ t('FromUrl.cancel') }}</DButton>
      <DButton intent="primary" :disabled="!ready" data-create @click="create">{{ t('FromUrl.create') }}</DButton>
    </div>
  </div>
</template>

<style scoped>
.from-url {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.from-url__ask {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.from-url__ask > :last-child {
  margin-top: 22px;
}

.from-url__address {
  flex: 1 1 auto;
  min-width: 0;
}

.from-url__problem,
.from-url__secrets {
  margin: 0;
  padding: 8px 10px;
  border-left: 3px solid var(--color-warn);
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  color: var(--color-fg);
}

.from-url__secrets p {
  margin: 0 0 6px;
}

.from-url__nothing,
.from-url__note {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--text-xs);
  color: var(--color-dim);
}

.from-url__part {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.from-url__heading {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-fg);
}

.from-url__pieces {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px;
  font-family: var(--font-mono, monospace);
  font-size: var(--text-xs);
}

.from-url__piece {
  padding: 3px 4px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm, 4px);
  background: none;
  color: var(--color-fg);
  font: inherit;
  cursor: pointer;
  overflow-wrap: anywhere;
}

span.from-url__piece {
  cursor: default;
}

.from-url__piece--base {
  color: var(--color-dim);
}

.from-url__piece--start {
  border-left: 3px solid var(--color-primary);
}

button.from-url__piece:hover,
button.from-url__piece:focus-visible {
  border-color: var(--color-primary);
}

.from-url__result {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 2px 10px;
  margin: 0;
  font-size: var(--text-xs);
}

.from-url__result dt {
  color: var(--color-dim);
}

.from-url__result dd {
  margin: 0;
  overflow-wrap: anywhere;
}

.from-url__parameters {
  border-collapse: collapse;
  font-size: var(--text-xs);
}

.from-url__parameters th,
.from-url__parameters td {
  padding: 2px 10px 2px 0;
  text-align: left;
  overflow-wrap: anywhere;
}

.from-url__parameters th {
  color: var(--color-dim);
  font-weight: 500;
}

.from-url__answer {
  height: 240px;
  overflow: hidden;
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-md, 6px);
  padding: 8px;
}

.from-url__text {
  margin: 0;
  height: 100%;
  overflow: auto;
  font-size: var(--text-xs);
  white-space: pre-wrap;
}

.from-url__actions {
  display: flex;
  justify-content: flex-end;
  gap: 7px;
}
</style>
