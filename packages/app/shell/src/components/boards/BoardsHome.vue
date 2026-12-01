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
 * The launcher - what the app opens with.
 *
 * A workspace holds one board, and the board holds the pages. Those are two
 * different things to look at, so they are two tabs: the board is what you
 * open and name, a page is what carries a layout and widgets. They used to
 * be one list, which is why making a page inside a board made it show up
 * here as a board of its own.
 */
import { computed, inject, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { v4 as uuidv4 } from 'uuid'
import { DButton, DIcon } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import BoardFloorplan from './BoardFloorplan.vue'
import WorkspaceStorage from './WorkspaceStorage.vue'
import NewBoardDialog from './NewBoardDialog.vue'
import { reportStoreFailure, useStoreBoard } from '@/composables/useStoreBoard'
import { useWorkspaceFile, useWorkspaceOrigin } from '@/composables/useWorkspaceFile'
import { useLastOpenedState } from '@/composables/useLastOpenedState'
import { useUnsavedChanges, useUnsavedState } from '@/composables/unsavedChanges'
import { summarizePage, type PageSummary } from '@/composables/pageSummary'
import { useBoardUsage } from '@/composables/useBoardUsage'
import {
  identifier as WORKSPACE,
  BoardImpl,
  type Workspace,
} from 'org.eclipse.daanse.board.app.lib.model.workspace'
import { useEList, useTranslation } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import {
  boardPath,
  type PageRegistryI,
  type PageI,
} from 'org.eclipse.daanse.board.app.lib.api.page'
import type { LayoutRepositoryI } from 'org.eclipse.daanse.board.app.lib.api.layout.page'
import type { Repository } from 'org.eclipse.daanse.board.app.lib.api.persistence'

const props = defineProps<{
  pageRepo?: PageRegistryI
  layoutRepo?: LayoutRepositoryI
}>()

const router = useRouter()
const route = useRoute()
const { t } = useTranslation('shell')

/* Used for the order the pages are counted in, nothing more. */
const { byUsage } = useBoardUsage()

const workspace = inject<Workspace>(WORKSPACE)!
const { save, storeAs, startEmpty } = useWorkspaceFile()
const origin = useWorkspaceOrigin()
const { remember: rememberOpened } = useLastOpenedState()

/*
 * Reading the pages is what makes everything here re-run: the list is
 * watched on the workspace with a deep adapter, so it also reports a board
 * being renamed or replaced.
 */
const modelledPages = useEList(workspace, (w) => w.board?.pages)
const board = computed(() => {
  void modelledPages.value
  return workspace.board
})

/*
 * Two views of the same question - which board to open. Pages are not one
 * of them: they live inside a board, so they are an area of the workspace
 * once it is open, not a tab out here.
 */
type View = 'recent' | 'storage'
const view = ref<View>(route.query.view === 'storage' ? 'storage' : 'recent')

/*
 * Ordered by how much each page is actually used, so the ones worked with
 * daily stay at the front and the rest keep their place behind them - a
 * page is never hidden, only ranked.
 */
const pages = computed<PageSummary[]>(() => {
  void modelledPages.value
  const repo = props.pageRepo
  if (!repo) return []

  return repo
    .getAllPageIds()
    .slice()
    .sort(byUsage)
    .map((id: string) =>
      summarizePage(
        id,
        repo.getPage(id) as PageI | undefined,
        repo.getPage(id)?.layout?.toArray() ?? [],
        repo.getPage(id)?.widgets?.toArray() ?? [],
      ),
    )
})


/*
 * The connections, sources and variables the board holds.
 *
 * Held, not used: `sources` below counts the kinds of source the widgets
 * on a page read through, which is a different number and says nothing
 * about a board that has no pages yet.
 */
const connections = useEList(workspace, (w) => w.connections)
const datasources = useEList(workspace, (w) => w.datasources)
const variables = useEList(workspace, (w) => w.variables)

/**
 * What the board is worth saying - what lies on it, and what it reads.
 *
 * A board can hold pages, and with them widgets, but it does not have to:
 * one holding only connections is what a person explores those
 * connections from. Counting pages alone reported such a board as three
 * zeroes, so what it holds is counted too.
 */
const boardTotals = computed(() => ({
  pages: pages.value.length,
  widgets: pages.value.reduce((sum, page) => sum + page.widgetCount, 0),
  sources: new Set(pages.value.flatMap((page) => page.kinds)).size,
  connections: connections.value.length,
  datasources: datasources.value.length,
  variables: variables.value.length,
}))


/*
 * Opening the board lands on a page, where there is one.
 *
 * A board that holds only connections has none, and the button used to
 * do nothing at all - silently, because the id it needed was undefined.
 * It goes to the data instead: that is what such a board is for, and it
 * is where the next step is taken from.
 */
/* The board's own screen; what it holds decides what is shown there. */
function openBoard() {
  const id = board.value?.id as string | undefined
  if (id) router.push(boardPath(id))
}

/** Asked before anything is made: what it is called, and where it lives. */
const naming = ref(false)

/*
 * A new board while one is open (#1435).
 *
 * It replaces the open one - a workspace holds one board - so work on it
 * that is not stored is asked about first: stored, dropped, or the new
 * board not made after all. Only the question comes first; nothing is
 * replaced until the new board is named, so cancelling the name keeps
 * everything as it was.
 */
const unsaved = useUnsavedState()
const confirmingNew = ref(false)
const { store } = useStoreBoard()

function startNewBoard() {
  if (board.value && unsaved.value) {
    confirmingNew.value = true
    return
  }
  naming.value = true
}

/*
 * Stored where it came from. A board with no place yet - or one that
 * cannot be reached - is asked about in the storage dialog, as the
 * topbar's save does; the new board is made once the old one is kept,
 * and otherwise asked for again.
 */
async function storeThenNew() {
  confirmingNew.value = false
  await store()
  if (!unsaved.value) naming.value = true
}

function discardThenNew() {
  confirmingNew.value = false
  naming.value = true
}

/**
 * A board, empty, opened on its overview.
 *
 * It used to come with a first page and open on it in edit mode: an empty
 * grid and a palette of widgets, on a board with no data for any of them
 * to read (#1455). A board needs no page - one that holds only
 * connections is a board like any other - so it is made bare, and its
 * overview says what to do first.
 *
 * Made here rather than by registering a page, which was the only other
 * way one came into being. Where a board is already open, the new one
 * replaces it with an empty workspace: the connections, sources and
 * variables are the workspace's, and they are cleared with the board
 * they were made for (#1435).
 *
 * It is written to its place at once. That write is what gives it an
 * origin, and the origin is what makes every later save a write rather
 * than a dialog asking where (#1174). A build with no writable place
 * offers none, and the board is made unstored.
 */
async function createBoard(name: string, place?: Repository) {
  if (workspace.board) {
    startEmpty(name)
  } else {
    const made = new BoardImpl()
    made.id = uuidv4()
    workspace.board = made
  }
  workspace.board!.name = name

  if (place) {
    try {
      await storeAs(place, name)
    } catch (error) {
      /*
       * The board exists either way; it is simply not kept yet. Said on
       * the screen as well as in the console: the person is about to be
       * taken to a board they believe is stored, and only the console
       * knew otherwise (#1200).
       */
      console.warn('the new board could not be stored yet', error)
      reportStoreFailure(
        t('Boards.new.notStored', { reason: (error as Error)?.message ?? String(error) }),
      )
    }
  }

  /* So a reload finds it again, the same as opening a stored state does
    - a board one just made is the one board one is least willing to
    lose. See useLastOpenedState. */
  const boardId = workspace.board?.id as string | undefined
  if (boardId) {
    rememberOpened({ boardId, name, data: save(), origin: origin.value, unsaved: useUnsavedChanges()?.dirty ?? false })
  }

  router.push(boardPath(boardId))
}

function openStorage() {
  view.value = 'storage'
}

/**
 * Loading a state opens the board it holds.
 *
 * Landing back on the launcher was the old behaviour and the wrong one:
 * you came here to open something, and after opening it the app still
 * showed the list of things to open.
 */
/*
 * Loading a state opens the board it holds - at its own address.
 *
 * It used to drop back to the "often used" list when the state had no
 * pages, which is the screen one picks a board from and therefore the
 * one place opening a board must not end. There is a route for an open
 * board now, so there is somewhere to go whether or not it has pages.
 */
function openRestored() {
  const id = workspace.board?.id as string | undefined
  router.push(boardPath(id))
}
</script>

<template>
  <div class="boards">
  <div class="boards__panel">
    <header class="boards__bar">
      <div class="boards__views" role="tablist" :aria-label="t('Boards.views')">
        <button
          type="button"
          role="tab"
          :aria-selected="view === 'recent'"
          :class="['boards__view', { on: view === 'recent' }]"
          @click="view = 'recent'"
        >
          {{ t('Boards.recent') }}
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="view === 'storage'"
          :class="['boards__view', { on: view === 'storage' }]"
          @click="view = 'storage'"
        >
          {{ t('Boards.storage') }}
        </button>
      </div>

    </header>

    <div class="boards__body">
    <!--
      No board open: the only thing to do here is open one, so that is all
      there is. What a board holds - pages, connections, sources - is a
      property of an open board, and none of it applies yet.
    -->
    <div v-if="view === 'recent' && !board" class="boards__empty">
      <BoardFloorplan
        class="boards__empty-plan"
        :items="[
          { id: 'a', x: 0, y: 0, width: 2, height: 1 },
          { id: 'b', x: 2, y: 0, width: 1, height: 2 },
          { id: 'c', x: 0, y: 1, width: 1, height: 1 },
          { id: 'd', x: 1, y: 1, width: 1, height: 1 },
        ]"
        :type-by-id="{ a: 'chart', b: 'map', c: 'table', d: 'text' }"
      />
      <h2 class="boards__empty-title">{{ t('Boards.empty.title') }}</h2>
      <p class="boards__empty-text">
        {{ t('Boards.empty.text') }}
      </p>
      <div class="boards__empty-actions">
        <DButton intent="primary" size="sm" @click="naming = true">{{ t('Boards.empty.create') }}</DButton>
        <DButton size="sm" @click="openStorage">{{ t('Boards.empty.openStored') }}</DButton>
      </div>
    </div>

    <!-- The board this workspace holds: one, so one card rather than a grid -->
    <div v-else-if="view === 'recent'" class="single">
      <div class="single__bar">
        <h2 class="single__heading">{{ t('Boards.open.heading') }}</h2>
        <DButton size="sm" @click="startNewBoard">{{ t('Boards.new.action') }}</DButton>
      </div>

      <!-- Asked before the open board is replaced, never after. -->
      <div v-if="confirmingNew" class="confirm" role="alert">
        <span>{{ t('Boards.new.unsaved', { name: board?.name || t('Boards.open.fallbackName') }) }}</span>
        <div class="confirm__actions">
          <DButton size="sm" intent="primary" @click="storeThenNew">{{ t('common:Action.save') }}</DButton>
          <DButton size="sm" intent="danger" @click="discardThenNew">{{ t('Boards.new.discard') }}</DButton>
          <DButton size="sm" @click="confirmingNew = false">{{ t('common:Action.cancel') }}</DButton>
        </div>
      </div>
      <article
        class="single__card"
        tabindex="0"
        role="button"
        :aria-label="t('Boards.open.label', { name: board?.name ?? '' })"
        @click="openBoard"
        @keydown.enter="openBoard"
        @keydown.space.prevent="openBoard"
      >
        <span class="single__icon" aria-hidden="true">
          <DIcon :name="board?.icon || 'dashboard'" size="lg" />
        </span>
        <div class="single__text">
          <h3 class="single__name">{{ board?.name || t('Boards.open.fallbackName') }}</h3>
          <p v-if="board?.description" class="single__desc">{{ board.description }}</p>
          <!-- What lies on it, then what it reads through: a board with no
            pages is still worth describing by its connections. -->
          <p class="single__meta">
            {{ t('Boards.open.pages', { count: boardTotals.pages }) }}
            · {{ t('Boards.open.widgets', { count: boardTotals.widgets }) }}
            · {{ t('Boards.open.connections', { count: boardTotals.connections }) }}
            · {{ t('Boards.open.datasources', { count: boardTotals.datasources }) }}
          </p>
        </div>
        <div class="single__actions">
          <DButton intent="primary" size="sm" @click.stop="openBoard">{{ t('Boards.open.action') }}</DButton>
        </div>
      </article>

      <p class="single__note">
        {{ t('Boards.open.note') }}
      </p>
    </div>

    <WorkspaceStorage v-else @restored="openRestored" />
    </div>
  </div>

  <NewBoardDialog v-model:open="naming" @create="createBoard" />
  </div>
</template>

<style scoped>
.single {
  display: flex;
  flex-direction: column;
  gap: 12px;
  /* The same frame the grid view has, so switching tabs does not move the
    content it shows. */
  padding: 16px;
  max-width: 640px;
}

.single__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.confirm {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 10px 12px;
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  color: var(--color-fg);
  background-color: color-mix(in srgb, var(--color-warn) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--color-warn) 40%, transparent);
  border-radius: var(--radius-sm);
}

.confirm__actions {
  display: flex;
  gap: 8px;
}

.single__heading {
  margin: 0;
  font-size: 0.78rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--color-dim);
  text-transform: uppercase;
}

.single__card {
  cursor: pointer;
}

.single__card:hover,
.single__card:focus-visible {
  border-color: var(--color-accent);
}

.single__card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px;
  background-color: var(--color-pane);
  border: 1px solid var(--color-outline);
  border-radius: var(--radius-md);
}

.single__icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 48px;
  height: 48px;
  color: var(--color-accent);
  background-color: var(--color-sunken);
  border: 1px solid var(--color-outline);
  border-radius: var(--radius-sm);
}

.single__text {
  flex: 1;
  min-width: 0;
}

.single__name {
  margin: 0;
  font-size: 1.05rem;
  color: var(--color-fg);
}

.single__desc {
  margin: 3px 0 0;
  font-size: 0.85rem;
  color: var(--color-dim);
}

.single__meta {
  margin: 4px 0 0;
  font-size: 0.82rem;
  color: var(--color-dim);
}

.single__actions {
  display: flex;
  flex: none;
  gap: 6px;
}

.single__note {
  margin: 0;
  font-size: 0.82rem;
  line-height: 1.5;
  color: var(--color-dim);
}

.boards {
  /* The page container is a column flexbox; without this the launcher
    shrinks to its content width instead of filling the surface. */
  display: flex;
  width: 100%;
  flex: 1 1 auto;
  min-height: 0;
  padding: 14px 16px 16px;
  background-color: var(--color-bg);
}

/*
 * One panel holds both views. The switch rides on its top edge the way the
 * other detail screens carry their tabs, so it reads as part of the surface
 * instead of floating above it.
 */
.boards__panel {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  background-color: var(--color-pane);
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-sm);
  overflow: hidden;
}

.boards__body {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
  background-color: var(--color-bg);
  overflow: auto;
}

/* The panel's top edge: the switch on the left, the tools for the current
  view on the right. */
.boards__bar {
  display: flex;
  align-items: center;
  gap: 12px;
  height: var(--spacing-panelHeader);
  flex: none;
  padding: 0 8px;
  border-bottom: 1px solid var(--color-divider);
}

.boards__views {
  display: flex;
  align-items: center;
  gap: 2px;
  height: 100%;
}

.boards__view {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 100%;
  padding: 0 12px;
  font-size: var(--text-sm);
  font-family: inherit;
  font-weight: 500;
  color: var(--color-dim);
  background: none;
  border: 0;
  cursor: pointer;
}

.boards__view:hover {
  color: var(--color-fg);
}

.boards__view.on {
  color: var(--color-fg);
  font-weight: 600;
}

/* Sits on the panel edge, over the divider */
.boards__view.on::after {
  content: '';
  position: absolute;
  left: 8px;
  right: 8px;
  bottom: -1px;
  height: 2px;
  background-color: var(--color-accent);
  border-radius: 2px;
}

.boards__view:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 1px;
}

.boards__title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: var(--text-lg);
  font-weight: 600;
  color: var(--color-fg);
}

.boards__count {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: var(--text-xs);
  font-weight: 500;
  color: var(--color-dim);
  padding: 1px 6px;
  border: 1px solid var(--color-divider);
  border-radius: 999px;
}

.boards__tools {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.boards__search {
  height: 22px;
  min-width: 180px;
  padding: 0 8px;
  font-size: var(--text-sm);
  color: var(--color-fg);
  background-color: var(--color-raised);
  border: 1px solid var(--color-divider);
  border-radius: 4px;
}

.boards__search:focus-visible,
.board:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 1px;
}

.boards__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(232px, 1fr));
  align-content: start;
  gap: 16px;
  padding: 16px;
}

.board {
  position: relative;
  display: flex;
  flex-direction: column;
  padding: 0;
  overflow: hidden;
  text-align: left;
  background-color: var(--color-pane);
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-sm);
  box-shadow: var(--shadow-e1);
  cursor: pointer;
  transition: border-color 120ms ease, box-shadow 120ms ease, transform 120ms ease;
}

.board:hover {
  border-color: var(--color-outline);
  box-shadow: var(--shadow-e2);
  transform: translateY(-1px);
}

.board__body {
  padding: 12px;
}

.board__name {
  margin: 0;
  font-size: var(--text-base);
  font-weight: 600;
  color: var(--color-fg);
}

.board__meta {
  margin: 2px 0 0;
  font-size: var(--text-xs);
  color: var(--color-dim);
}

.board__kinds {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}

.board__kind {
  padding: 1px 6px;
  font-size: var(--text-xs);
  color: var(--color-dim);
  background-color: var(--color-canvas);
  border-radius: 3px;
}

.board__kind--more {
  color: var(--color-outline);
}

.board__edit {
  position: absolute;
  top: 8px;
  right: 8px;
  padding: 2px 8px;
  font-size: var(--text-xs);
  font-family: inherit;
  color: var(--color-fg);
  background-color: var(--color-raised);
  border: 1px solid var(--color-divider);
  border-radius: 3px;
  opacity: 0;
  cursor: pointer;
}

.board:hover .board__edit,
.board__edit:focus-visible {
  opacity: 1;
}

.board--new {
  box-shadow: none;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-height: 180px;
  font-family: inherit;
  background-color: transparent;
  border-style: dashed;
}

.board__plus {
  font-size: 20px;
  line-height: 1;
  color: var(--color-outline);
}

.board__usage {
  margin: 3px 0 0;
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
  color: var(--color-dim);
}

.boards__nomatch {
  grid-column: 1 / -1;
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-dim);
}

.boards__empty {
  max-width: 420px;
  margin: 10vh auto 0;
  padding: 0 16px;
  text-align: center;
}

.boards__empty-plan {
  width: 200px;
  margin: 0 auto 16px;
  border: 1px solid var(--color-divider);
  border-radius: 4px;
}

.boards__empty-title {
  margin: 0;
  font-size: var(--text-lg);
  font-weight: 600;
  color: var(--color-fg);
}

.boards__empty-text {
  margin: 8px 0 16px;
  font-size: var(--text-sm);
  line-height: 1.5;
  color: var(--color-dim);
}

.boards__empty-actions {
  display: flex;
  justify-content: center;
  gap: 8px;
}

@media (prefers-reduced-motion: reduce) {
  .board {
    transition: none;
  }

  .board:hover {
    transform: none;
  }
}
</style>
