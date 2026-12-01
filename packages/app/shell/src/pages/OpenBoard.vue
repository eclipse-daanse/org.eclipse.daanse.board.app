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
 * The board that is open.
 *
 * The state the shell had no route for: a board is open, and no page of
 * it is being looked at. The launcher and the page both existed; what
 * sat between them was reconstructed in three places from
 * `workspace.board`, because no address said it.
 *
 * A board with no pages belongs here too - it is what a person explores
 * its connections from - which is why nothing on this screen asks
 * whether there are pages before deciding that a board is open.
 */
import { computed, inject, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { DButton } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import {
  identifier as WORKSPACE,
  type Workspace,
} from 'org.eclipse.daanse.board.app.lib.model.workspace'
import {
  type PageRegistryI,
  identifier as PageIdentifier,
  dataPath,
  pagePath,
  pagesPath,
} from 'org.eclipse.daanse.board.app.lib.api.page'
import { useEList, useRegistrations, useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import BoardFloorplan from '@/components/boards/BoardFloorplan.vue'
import { useRestoreLastOpened } from '@/composables/useRestoreLastOpened'
import { useWorkspaceFile } from '@/composables/useWorkspaceFile'
import { useNewConnection } from '@/composables/useNewConnection'
import { useFromUrl } from '@/composables/useFromUrl'
import { findFromUrl } from '@/components/connections/FromUrlDialog.vue'
import { registerNewPage } from '@/composables/newPage'
import { addExampleData } from '@/exampleData'
import {
  identifier as CONNECTION_REPOSITORY,
  type ConnectionRepository,
} from 'org.eclipse.daanse.board.app.lib.api.connection'
import {
  identifier as DATASOURCE_REPOSITORY,
  type DatasourceRepository,
} from 'org.eclipse.daanse.board.app.lib.api.datasource'

const route = useRoute()
const router = useRouter()
const { t } = useTranslation('shell')

const workspace = inject<Workspace>(WORKSPACE)!
const pageRepo = inject<PageRegistryI>(PageIdentifier)
const { load } = useWorkspaceFile()

/*
 * Watched on the workspace, not on the board.
 *
 * A board arrives here by being loaded, which replaces workspace.board -
 * and an adapter attached to the board that was there at setup is
 * attached to nothing when there was none. The list is watched on the
 * workspace with a deep adapter, so a board appearing is a change it
 * reports; reading it is what makes everything below re-run.
 */
const pages = useEList(workspace, (w) => w.board?.pages)
const board = computed(() => {
  void pages.value
  return workspace.board
})
/** A page's address is inside its board; see lib.api.page. */
const boardId = computed(() => board.value?.id as string | undefined)

const connections = useEList(workspace, (w) => w.connections)
const datasources = useEList(workspace, (w) => w.datasources)

/*
 * The address names a board; this screen shows the one that is open.
 *
 * A reload arrives here with nothing loaded, because the workspace lives
 * in memory. The state this browser opened last is kept beside it, so a
 * reload of the same board finds it again. A link followed on another
 * machine does not - nothing in the id says where the state is stored -
 * and lands on the launcher, which is where one opens something.
 */
const { restoreLastOpened } = useRestoreLastOpened()

function settle() {
  const asked = route.params.boardid as string | undefined
  const open = board.value?.id as string | undefined
  if (open && (!asked || asked === open)) return

  /* The shell restores on the way up, so this is reached when the
    address names a board other than the one that came back - and then
    only a remembered state of that very id will do. */
  if (asked && restoreLastOpened(asked)) return
  router.replace('/')
}

watch(() => route.params.boardid, settle, { immediate: true })

const variables = useEList(workspace, (w) => w.variables)
const eventMappings = useEList(workspace, (w) => w.eventMappings)

/*
 * What the board holds, as figures.
 *
 * Counted off what the workspace holds rather than off what lies on a
 * page: a board whose purpose is its connections has none of the latter
 * and plenty of the former.
 */
/* Named through a key, so the collector is told they are in use.
  i18n-keys: shell:Board.figure.pages,
  i18n-keys: shell:Board.figure.connections,
  i18n-keys: shell:Board.figure.datasources,
  i18n-keys: shell:Board.figure.variables,
  i18n-keys: shell:Board.figure.events */
const totals = computed(() => [
  { key: 'pages', value: pages.value.length },
  { key: 'connections', value: connections.value.length },
  { key: 'datasources', value: datasources.value.length },
  { key: 'variables', value: variables.value.length },
  { key: 'events', value: eventMappings.value.length },
])

/** Named, not only counted - a list of two is worth reading. */
const held = computed(() => [
  {
    key: 'connections',
    kind: 'Connection' as const,
    items: connections.value.map((each: any) => ({
      uid: each.uid as string,
      name: (each.name as string) || (each.uid as string),
      type: each.type as string,
    })),
  },
  {
    key: 'datasources',
    kind: 'DataSource' as const,
    items: datasources.value.map((each: any) => ({
      uid: each.uid as string,
      name: (each.name as string) || (each.uid as string),
      type: each.type as string,
    })),
  },
])

/* A name one can follow. The data screen takes the selection from the
  address, so pointing at one connection is a link like any other. */
function show(kind: 'Connection' | 'DataSource', uid: string) {
  router.push({ path: dataPath(boardId.value), query: { select: uid, kind } })
}

/**
 * Where a figure leads: the area it counts.
 *
 * Asked of the router rather than assumed - events are contributed by a
 * module, so that area exists only where the module is loaded, and a
 * figure with nowhere to go stays a figure rather than a dead button.
 *
 * The guard is also what hid a plain mistake: variables pointed at
 * `/variables`, a path registered nowhere - the screen is
 * `/configuration` - so the tile silently stayed a figure forever.
 */
/* Computed, not a constant: the board settles after this screen is set
  up, and the pages of a board are addressed inside it. */
const figureTargets = computed<Record<string, string>>(() => ({
  pages: pagesPath(boardId.value),
  connections: dataPath(boardId.value),
  datasources: dataPath(boardId.value),
  variables: '/configuration',
  events: '/events',
}))

function targetFor(key: string): string | undefined {
  const path = figureTargets.value[key]
  if (!path) return undefined
  return router.resolve(path).matched.length ? path : undefined
}

/*
 * Picking a page means working on it.
 *
 * A board is built far more often than it is watched, and the view is
 * one press away in the topbar - where the mode has always lived.
 */
function openPage(id: string) {
  router.push(pagePath(boardId.value, id, true))
}

/* --------------------------------------------------------- first steps */

/**
 * The next steps, offered while the board has no page.
 *
 * A board just made has none, and it opens here (#1455). It used to open
 * on an empty page in edit mode, with a palette of widgets that had
 * nothing to read from. Here the steps are actions instead: a connection
 * first while there is none to read from, a page once there is.
 *
 * Only while there is no page - where the note on a board without pages
 * stood before. A board with pages has them to show, and every step is
 * reachable from the rail and the topbar; its overview stays as it was.
 */
const startsOut = computed(() => !pages.value.length)

/* Nothing to read from yet: the connection is what to do first. */
const needsConnection = computed(() => !connections.value.length && !datasources.value.length)

const { show: showNewConnection } = useNewConnection()

/* The data screen's tree opens the dialog the moment it is there. */
function createConnection() {
  showNewConnection()
  router.push(dataPath(boardId.value))
}

/*
 * One pasted address, made into a connection and a source (#1502) - for
 * most people the quicker first step, since what they have is a URL.
 * The data screen's tree opens the dialog, like the connection dialog.
 */
const { show: showFromUrl } = useFromUrl()

function createFromUrl() {
  showFromUrl()
  router.push(dataPath(boardId.value))
}

/* The same page the pages area and the topbar make, opened to be built. */
function createPage() {
  if (!pageRepo) return
  const id = registerNewPage(pageRepo, t('Page.newName'))
  router.push(pagePath(boardId.value, id, true))
}

/*
 * An example to start from, made only when asked for (#1451).
 *
 * Offered beside making a connection, while there is nothing to read
 * from; it is a connection and a source, named as an example. Where it
 * lands is the source, on the data screen - its data is what shows the
 * example works.
 */
const connectionRepository = inject<ConnectionRepository | undefined>(CONNECTION_REPOSITORY, undefined)
const datasourceRepository = inject<DatasourceRepository | undefined>(DATASOURCE_REPOSITORY, undefined)
/* Followed, so a type whose bundle activates after this page mounted is offered too. */
const connectionKinds = useRegistrations(connectionRepository, () => connectionRepository?.registeredConnections)
const offersFromUrl = computed(() => {
  void connectionKinds.value
  return !!connectionRepository && !!findFromUrl(connectionRepository)
})
const canAddExample = !!connectionRepository && !!datasourceRepository

function startWithExample() {
  if (!connectionRepository || !datasourceRepository) return
  const uid = addExampleData(connectionRepository, datasourceRepository, {
    connection: t('Board.example.connection'),
    source: t('Board.example.source'),
  })
  router.push({ path: dataPath(boardId.value), query: { select: uid, kind: 'DataSource' } })
}

/* ------------------------------------------------------------ the name */

/**
 * The heading is the name, and editing it is editing the board.
 *
 * A board made in the app is called nothing at all and shows a label
 * standing in for a name; this is the one screen that is about the
 * board itself, so it is where the name is given.
 */
const renaming = ref(false)
const draft = ref('')
const nameField = ref<HTMLInputElement | undefined>()

function startRenaming() {
  draft.value = (board.value?.name as string) ?? ''
  renaming.value = true
  nextTick(() => {
    nameField.value?.focus()
    nameField.value?.select()
  })
}

/* An empty name is no name: the board keeps the one it had. */
function commitName() {
  if (!renaming.value) return
  renaming.value = false
  const named = draft.value.trim()
  if (!board.value || !named || named === board.value.name) return
  board.value.name = named
}

function cancelRenaming() {
  renaming.value = false
}
</script>

<template>
  <div v-if="board" class="board">
    <!--
      The board, then what it holds, then the way on. A board whose
      purpose is its connections has no pages to show, so what it holds
      is the substance of this screen rather than a footnote under it.
    -->
    <header class="head">
      <div class="head__what">
        <input
          v-if="renaming"
          ref="nameField"
          v-model="draft"
          class="head__name head__name--editing"
          type="text"
          :aria-label="t('Board.rename')"
          @keydown.enter="commitName"
          @keydown.esc="cancelRenaming"
          @blur="commitName"
        />
        <button
          v-else
          type="button"
          class="head__name head__name--button"
          :title="t('Board.rename')"
          @click="startRenaming"
        >
          {{ board.name || t('Boards.open.fallbackName') }}
        </button>
        <p v-if="board.description" class="head__desc">{{ board.description }}</p>
      </div>
      <!--
        Keeping the board and the way into its pages are in the topbar
        now, on every one of the board's screens rather than on this one
        alone. Repeating them here would be the same press twice.
      -->
    </header>

    <!-- A board without a page says what to do next. -->
    <section v-if="startsOut" class="start">
      <h2 v-if="needsConnection" class="section__heading">{{ t('Board.start.heading') }}</h2>
      <p class="start__text">
        {{ needsConnection ? t('Board.start.text') : t('Board.noPages.text') }}
      </p>
      <div class="start__actions">
        <DButton
          :intent="needsConnection ? 'primary' : 'default'"
          size="sm"
          @click="createConnection"
        >
          {{ t('Tree.newConnection') }}
        </DButton>
        <DButton v-if="needsConnection && offersFromUrl" size="sm" data-from-url @click="createFromUrl">
          {{ t('Tree.fromUrl') }}
        </DButton>
        <DButton
          v-if="pageRepo"
          :intent="needsConnection ? 'default' : 'primary'"
          size="sm"
          @click="createPage"
        >
          {{ t('Board.start.page') }}
        </DButton>
        <DButton
          v-if="needsConnection && canAddExample"
          intent="quiet"
          size="sm"
          @click="startWithExample"
        >
          {{ t('Board.start.example') }}
        </DButton>
      </div>
    </section>

    <!-- Figures speak mono, as everything countable in this interface does. -->
    <ul class="figures">
      <li v-for="total in totals" :key="total.key">
        <button
          v-if="targetFor(total.key)"
          type="button"
          class="figure figure--link"
          @click="router.push(targetFor(total.key)!)"
        >
          <span class="figure__value">{{ total.value }}</span>
          <span class="figure__label">{{ t(`Board.figure.${total.key}`) }}</span>
        </button>
        <div v-else class="figure">
          <span class="figure__value">{{ total.value }}</span>
          <span class="figure__label">{{ t(`Board.figure.${total.key}`) }}</span>
        </div>
      </li>
    </ul>

    <section v-if="pages.length" class="pages">
      <h2 class="section__heading">{{ t('Header.crumb.pages') }}</h2>
      <ul class="pages__list">
        <li v-for="page in pages" :key="page.id as string">
          <button type="button" class="page" @click="openPage(page.id as string)">
            <BoardFloorplan
              class="page__plan"
              :items="page.layout.toArray().map((item: any) => ({
                id: item.widgetId ?? item.id,
                x: item.x ?? 0,
                y: item.y ?? 0,
                width: item.width ?? 1,
                height: item.height ?? 1,
              }))"
            />
            <span class="page__name">{{ page.name || page.id }}</span>
          </button>
        </li>
      </ul>
    </section>

    <!-- What it reads through, named. Counting them says a board exists;
      naming them says what it is for. -->
    <section v-for="group in held" :key="group.key" class="holds">
      <h2 class="section__heading">
        {{ t(`Board.figure.${group.key}`) }}
        <span class="section__count">{{ group.items.length }}</span>
      </h2>
      <p v-if="!group.items.length" class="holds__none">{{ t('Board.holds.none') }}</p>
      <ul v-else class="holds__list">
        <li v-for="item in group.items" :key="item.uid">
          <button type="button" class="holds__item" @click="show(group.kind, item.uid)">
            <span class="holds__name">{{ item.name }}</span>
            <span class="holds__type">{{ item.type }}</span>
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.board {
  display: flex;
  flex-direction: column;
  gap: 20px;
  height: 100%;
  min-height: 0;
  padding: 20px 24px;
  overflow: auto;
}

/* A column to read down, not a sheet pulled to the window's width. */
.board > * {
  width: 100%;
  max-width: 880px;
}

/* ------------------------------------------------------------- the head */

.head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--color-divider);
}

/* The name takes the room; the actions keep theirs. */
.head__what {
  min-width: 0;
  flex: 1 1 auto;
  max-width: 40ch;
}

.head__name {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--text-xl);
  font-weight: 600;
  line-height: 1.2;
  color: var(--color-fg);
}

/*
 * The name reads as a heading and is one; that it can be edited shows
 * on approach rather than as a control sitting beside it the whole time.
 */
.head__name--button {
  display: block;
  padding: 2px 6px;
  margin-left: -6px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm, 3px);
  background: transparent;
  text-align: left;
  cursor: text;
}
.head__name--button:hover {
  border-color: var(--color-divider);
}
.head__name--button:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 1px;
}

/* The same box, so committing the name does not make the heading jump. */
.head__name--editing {
  display: block;
  width: 100%;
  min-width: 14ch;
  padding: 2px 6px;
  margin-left: -6px;
  border: 1px solid var(--color-accent);
  border-radius: var(--radius-sm, 3px);
  background: var(--color-bg);
}
.head__name--editing:focus {
  outline: none;
}


.head__desc {
  margin: 4px 0 0;
  font-family: var(--font-sans);
  font-size: var(--text-base);
  color: var(--color-dim);
}


/* ---------------------------------------------------------- first steps */

.start {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 18px;
  background-color: var(--color-pane);
  border: 1px solid var(--color-divider);
  border-left: 3px solid var(--color-accent);
  border-radius: var(--radius-sm);
}

.start .section__heading {
  margin: 0;
}

.start__text {
  margin: 0;
  max-width: 60ch;
  font-family: var(--font-sans);
  font-size: var(--text-base);
  color: var(--color-dim);
}

.start__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

/* ---------------------------------------------------------- the figures */

/* Tiles sized by their content: a single digit in a quarter of the window
  reads as a mistake, not as a figure. */
.figures {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.figures > li {
  min-width: 112px;
}

.figure {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  padding: 12px 14px;
  text-align: left;
  background-color: var(--color-pane);
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-sm);
}

.figure--link {
  cursor: pointer;
}

.figure--link:hover {
  border-color: var(--color-outline);
}

.figure--link:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 1px;
}

.figure__value {
  font-family: var(--font-mono);
  font-size: var(--text-xl);
  line-height: 1.1;
  color: var(--color-fg);
}

.figure__label {
  font-family: var(--font-sans);
  font-size: var(--text-xs);
  letter-spacing: 0.02em;
  color: var(--color-dim);
}

/* ------------------------------------------------- pages and what it reads */

.section__heading {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 0 0 8px;
  font-family: var(--font-sans);
  font-size: var(--text-lg);
  font-weight: 600;
  color: var(--color-fg);
}

.section__count {
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  color: var(--color-dim);
}

.pages__list {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.page {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  background-color: var(--color-pane);
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.page:hover {
  border-color: var(--color-outline);
}

.page__plan {
  width: 150px;
  height: 96px;
}

.page__name {
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  color: var(--color-fg);
}

.holds__list {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-sm);
  overflow: hidden;
}

.holds__item {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  padding: 7px 12px;
  text-align: left;
  background: var(--color-pane);
  border: 0;
  cursor: pointer;
}

.holds__item:hover {
  background-color: var(--color-raised);
}

.holds__item:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: -2px;
}

.holds__list > li + li .holds__item {
  border-top: 1px solid var(--color-divider);
}

.holds__name {
  font-family: var(--font-sans);
  font-size: var(--text-base);
  color: var(--color-fg);
}

.holds__type {
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  color: var(--color-dim);
}

.holds__none {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  color: var(--color-dim);
}
</style>
