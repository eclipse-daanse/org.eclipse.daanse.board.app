<!--
 * Copyright (c) 2026 Contributors to the Eclipse Foundation.
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 *
 * Contributors:
 *   Smart City Jena
-->

<script setup lang="ts">
/*
 * Where the numbers above come from: the statement, the server, catalog
 * and cube it ran on, and what it fixed in every dimension of the cube -
 * the hierarchies it names, and those it left to the server with the
 * member the server filled in.
 *
 * A cube of a few dimensions reads best as a line of chips, one per
 * dimension that matters; one of dozens, with hundreds of hierarchies, as
 * a table of its dimensions, each opening onto its hierarchies. Dimensions
 * left at their All members are counted, and shown on request. Hovering a
 * name shows what the cube says it is.
 *
 * Folded by default: a widget is for its numbers, and what the statement
 * left out costs the server more requests, asked only when opened.
 *
 * The shapes are spelled out here rather than imported: the controls depend
 * on nothing but Vue. They are those of QueryDetails in lib.core, which a
 * source hands out and this takes as it is.
 */
import { computed, reactive, watch } from 'vue'
import { useText } from './useText'

export interface QueryHierarchyView {
  hierarchy: string
  caption: string
  hierarchyCaption?: string
  dimension?: string
  dimensionCaption?: string
  description?: string
  userHierarchy?: boolean
  place: string
  axis?: number
  member?: string
  memberUniqueName?: string
  levelNumber?: number
  isAll?: boolean
  filtersToo?: boolean
  instead?: string
  notApplied?: string[]
}

export interface QueryDimensionView {
  dimension: string
  caption: string
  description?: string
  kind: 'explicit' | 'implicit' | 'open'
  shown?: QueryHierarchyView
  hierarchies: QueryHierarchyView[]
}

export interface QueryDefaultsView {
  implicit: QueryHierarchyView[]
  explicit: QueryHierarchyView[]
  dimensions?: QueryDimensionView[]
  serverDescription?: string
  catalogDescription?: string
  cubeDescription?: string
}

export interface QueryDetailsView {
  language: string
  statement: string
  server?: string
  connection?: string
  catalog?: string
  cube?: string
  explicit: QueryHierarchyView[]
  subselects?: string[]
  defaults?: QueryDefaultsView | (() => Promise<QueryDefaultsView>)
}

type Layout = 'chips' | 'table'

const props = withDefaults(
  defineProps<{
    details: QueryDetailsView[]
    /** From how many dimensions on the cube is drawn as a table rather than chips. */
    tableFrom?: number
  }>(),
  { tableFrom: 10 },
)
const open = defineModel<boolean>('open', { default: false })

const t = useText()

interface Loaded {
  defaults?: QueryDefaultsView
  loading: boolean
  error?: string
  /** The layout picked by hand; by the size of the cube until then. */
  layout?: Layout
  /** Whether the dimensions left at their All members are listed. */
  showOpen: boolean
  /** The dimensions of the table opened onto their hierarchies. */
  expanded: string[]
}

/*
 * By statement: new details for the same statement - a poll, a widget
 * mounted again - keep what was asked, rather than asking the cube again
 * each time. A default that moves on the server (the latest year) is seen
 * with the next statement, or when the view is opened afresh.
 */
const loaded = reactive(new Map<string, Loaded>())
const keyOf = (details: QueryDetailsView) => `${details.server ?? ''}\u0000${details.catalog ?? ''}\u0000${details.statement}`
const fresh = (): Loaded => ({ loading: false, showOpen: false, expanded: [] })

function stateOf(details: QueryDetailsView): Loaded {
  const key = keyOf(details)
  if (!loaded.has(key)) loaded.set(key, fresh())
  return loaded.get(key)!
}

async function load(details: QueryDetailsView) {
  const state = stateOf(details)
  if (state.defaults || state.loading || !details.defaults) return
  if (typeof details.defaults !== 'function') {
    state.defaults = details.defaults
    return
  }
  state.loading = true
  state.error = undefined
  try {
    state.defaults = await details.defaults()
  } catch (error) {
    state.error = error instanceof Error ? error.message : String(error)
  } finally {
    state.loading = false
  }
}

watch(
  [open, () => props.details],
  ([isOpen, list]) => {
    // Forget the statements no longer shown.
    const keys = new Set(list.map(keyOf))
    for (const key of [...loaded.keys()]) if (!keys.has(key)) loaded.delete(key)
    list.forEach(stateOf)
    if (isOpen) list.forEach(details => void load(details))
  },
  { immediate: true },
)

const sections = computed(() =>
  props.details.map(details => {
    // Made by the watch above, which runs before this is read.
    const state = loaded.get(keyOf(details)) ?? fresh()
    const dimensions = state.defaults?.dimensions ?? []
    const layout: Layout = state.layout ?? (dimensions.length >= props.tableFrom ? 'table' : 'chips')
    const named = dimensions.filter(d => d.kind === 'explicit')
    const filled = dimensions.flatMap(d => (d.kind === 'implicit' ? [d.shown!] : d.kind === 'explicit' ? besides(d) : []))
    // Details handed over as lists only - a page that ran its own statement: the hierarchies that filter.
    const filtering = dimensions.length ? [] : (state.defaults?.implicit ?? []).filter(h => h.isAll !== true)
    const atAll = dimensions.filter(d => d.kind === 'open')
    return {
      details,
      state,
      layout,
      dimensions,
      // Until the cube is asked, what the answer named is all there is.
      explicit: dimensions.length ? named.flatMap(namedOf) : (state.defaults?.explicit ?? details.explicit),
      filled,
      filtering,
      atAll,
      rows: dimensions.filter(d => d.kind !== 'open' || state.showOpen),
    }
  }),
)

/*
 * The hierarchies of a dimension the statement names, the one that stands
 * for it first: a second one - the week beside the year - decides the
 * numbers as well, so it is never folded away behind the first.
 */
function namedOf(dimension: QueryDimensionView): QueryHierarchyView[] {
  const { shown } = dimension
  const others = dimension.hierarchies.filter(h => h.place !== 'default' && h.hierarchy !== shown?.hierarchy)
  return shown ? [shown, ...others] : others
}

/** The hierarchies of a named dimension that filter beside it, at a default nobody asked for. */
const besides = (dimension: QueryDimensionView) => dimension.hierarchies.filter(h => h.filtersToo)

function toggle(list: string[], value: string) {
  const at = list.indexOf(value)
  if (at < 0) list.push(value)
  else list.splice(at, 1)
}

function placeText(h: QueryHierarchyView): string {
  switch (h.place) {
    case 'columns':
      return t('QueryDetails.columns', 'on columns')
    case 'rows':
      return t('QueryDetails.rows', 'on rows')
    case 'pages':
      return t('QueryDetails.pages', 'on pages')
    case 'chapters':
      return t('QueryDetails.chapters', 'on chapters')
    case 'sections':
      return t('QueryDetails.sections', 'on sections')
    case 'where':
      if (h.notApplied) {
        const member = h.member ?? t('QueryDetails.whereClause', 'in the WHERE clause')
        return h.notApplied.length
          ? t('QueryDetails.notApplied', '{member}, not applied to {measures}', { member, measures: h.notApplied.join(', ') })
          : t('QueryDetails.notAppliedSome', '{member}, not applied to every measure', { member })
      }
      return h.member === undefined
        ? t('QueryDetails.whereSet', 'in the WHERE clause, several members')
        : t('QueryDetails.where', 'fixed to {member}', { member: h.member })
    case 'subselect':
      return h.notApplied?.length
        ? t('QueryDetails.notApplied', '{member}, not applied to {measures}', {
            member: t('QueryDetails.subselect', 'restricted by a subselect'),
            measures: h.notApplied.join(', '),
          })
        : t('QueryDetails.subselect', 'restricted by a subselect')
    case 'default':
      return h.member ?? ''
    default:
      return t('QueryDetails.axis', 'on axis {axis}', { axis: h.axis ?? '' })
  }
}

/** What a hierarchy's name says on hovering: the cube's description, then its unique name. */
function hierarchyTitle(h: QueryHierarchyView): string {
  return [h.description, h.hierarchy].filter(Boolean).join('\n')
}

/** What a member says on hovering: its unique name and level, and whether it filters. */
function memberTitle(h: QueryHierarchyView): string {
  const lines = [h.memberUniqueName]
  if (h.levelNumber !== undefined) lines.push(t('QueryDetails.level', 'Level {level}', { level: h.levelNumber }))
  if (h.isAll === false && h.place === 'default') {
    lines.push(t('QueryDetails.filters', '{member} is not the All member: it filters the numbers', { member: h.member ?? '' }))
  }
  return lines.filter(Boolean).join('\n')
}

function kindText(kind: QueryDimensionView['kind'] | 'default', h?: QueryHierarchyView): string {
  if (kind === 'explicit' || (h && h.place !== 'default')) return t('QueryDetails.kindExplicit', 'explicit')
  if (kind === 'open' || h?.isAll === true) return t('QueryDetails.kindOpen', 'at All')
  return t('QueryDetails.kindImplicit', 'implicit')
}

function kindClass(h: QueryHierarchyView): string {
  return h.place !== 'default' ? 'explicit' : h.isAll ? 'open' : 'implicit'
}

function serverTitle(section: { details: QueryDetailsView; state: Loaded }): string | undefined {
  const lines = [
    section.details.connection ? t('QueryDetails.connection', 'Connection: {name}', { name: section.details.connection }) : '',
    section.state.defaults?.serverDescription ?? '',
  ]
  return lines.filter(Boolean).join('\n') || undefined
}
</script>

<template>
  <div class="qd" :class="{ 'qd--open': open }">
    <div class="qd__bar">
      <button type="button" class="qd__toggle" :aria-expanded="open" @click.stop="open = !open">
        <span class="qd__caret" aria-hidden="true">{{ open ? '▾' : '▸' }}</span>
        {{ open ? t('QueryDetails.hide', 'Hide query details') : t('QueryDetails.show', 'Show query details') }}
      </button>
      <slot name="actions" />
    </div>

    <div v-if="open" class="qd__body">
      <section v-for="(section, at) in sections" :key="at" class="qd__section">
        <div v-if="section.state.loading" class="qd__note">{{ t('QueryDetails.loading', 'Asking the cube…') }}</div>
        <div v-else-if="section.state.error" class="qd__note qd__note--err">
          {{ t('QueryDetails.failed', 'The cube could not be asked: {error}', { error: section.state.error }) }}
        </div>

        <div v-if="section.dimensions.length" class="qd__layouts" role="group" :aria-label="t('QueryDetails.layout', 'Layout')">
          <button
            v-for="layout in (['chips', 'table'] as const)"
            :key="layout"
            type="button"
            class="qd__layout"
            :class="{ 'qd__layout--on': section.layout === layout }"
            :aria-pressed="section.layout === layout"
            @click.stop="section.state.layout = layout"
          >
            {{ layout === 'chips' ? t('QueryDetails.chips', 'Chips') : t('QueryDetails.table', 'Table') }}
          </button>
        </div>

        <!-- A few dimensions: one chip each. -->
        <template v-if="section.layout === 'chips' || !section.dimensions.length">
          <div v-if="section.explicit.length" class="qd__row">
            <span class="qd__label">{{ t('QueryDetails.explicit', 'In the query:') }}</span>
            <span v-for="h in section.explicit" :key="`${h.place}${h.hierarchy}`" class="qd__chip" :class="{ 'qd__chip--unapplied': h.notApplied }">
              <span class="qd__dim" :title="hierarchyTitle(h)">{{ h.caption }}:</span> <span :title="memberTitle(h)">{{ placeText(h) }}</span> <span v-if="h.instead" class="qd__dim">{{ t('QueryDetails.instead', '(instead of {member})', { member: h.instead }) }}</span>
            </span>
          </div>
          <div v-if="!section.dimensions.length && section.filtering.length" class="qd__row qd__row--implicit">
            <span class="qd__label">{{ t('QueryDetails.implicit', 'Implicitly used:') }}</span>
            <span v-for="h in section.filtering" :key="h.hierarchy" class="qd__chip qd__chip--filters">
              <span class="qd__dim" :title="hierarchyTitle(h)">{{ h.caption }}:</span> <span :title="memberTitle(h)">{{ h.member }}</span>
            </span>
          </div>
          <div v-if="section.dimensions.length" class="qd__row qd__row--implicit">
            <span class="qd__label">{{ t('QueryDetails.implicit', 'Implicitly used:') }}</span>
            <span v-if="!section.filled.length" class="qd__note">{{ t('QueryDetails.none', 'nothing below its All member') }}</span>
            <span v-for="h in section.filled" :key="h.hierarchy" class="qd__chip qd__chip--filters">
              <span class="qd__dim" :title="hierarchyTitle(h)">{{ h.caption }}:</span> <span :title="memberTitle(h)">{{ h.member }}</span>
            </span>
            <template v-if="section.state.showOpen">
              <span v-for="d in section.atAll" :key="d.dimension" class="qd__chip">
                <span class="qd__dim" :title="d.description">{{ d.caption }}:</span> <span :title="memberTitle(d.hierarchies[0]!)">{{ d.hierarchies[0]?.member }}</span>
              </span>
            </template>
            <button v-if="section.atAll.length" type="button" class="qd__more" @click.stop="section.state.showOpen = !section.state.showOpen">
              {{
                section.state.showOpen
                  ? t('QueryDetails.hideOpen', 'hide those at All')
                  : t('QueryDetails.open', '+{count} dimensions at All', { count: section.atAll.length })
              }}
            </button>
          </div>
        </template>

        <!-- Many dimensions: a table of them, each opening onto its hierarchies. -->
        <template v-else>
          <table class="qd__table">
            <thead>
              <tr>
                <th class="qd__expander" />
                <th>{{ t('QueryDetails.kind', 'Kind') }}</th>
                <th>{{ t('QueryDetails.dimension', 'Dimension') }}</th>
                <th>{{ t('QueryDetails.hierarchy', 'Hierarchy') }}</th>
                <th>{{ t('QueryDetails.member', 'Member') }}</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="d in section.rows" :key="d.dimension">
                <tr class="qd__dimension" :class="`qd__dimension--${d.kind}`">
                  <td class="qd__expander">
                    <button
                      v-if="d.hierarchies.length > 1"
                      type="button"
                      class="qd__caret-button"
                      :aria-expanded="section.state.expanded.includes(d.dimension)"
                      :aria-label="t('QueryDetails.hierarchiesOf', 'Hierarchies of {dimension}', { dimension: d.caption })"
                      @click.stop="toggle(section.state.expanded, d.dimension)"
                    >
                      {{ section.state.expanded.includes(d.dimension) ? '▾' : '▸' }}
                    </button>
                  </td>
                  <td><span class="qd__kind" :class="`qd__kind--${d.kind}`">{{ kindText(d.kind) }}</span></td>
                  <td :title="d.description">{{ d.caption }}</td>
                  <td :title="d.shown ? hierarchyTitle(d.shown) : undefined">
                    {{ d.shown?.hierarchyCaption ?? d.shown?.caption ?? '' }}
                    <span v-if="d.hierarchies.length > 1" class="qd__dim">
                      {{ t('QueryDetails.ofCount', '1 of {count}', { count: d.hierarchies.length }) }}
                    </span>
                  </td>
                  <td :title="d.shown ? memberTitle(d.shown) : undefined" :class="{ qd__unapplied: d.shown?.notApplied }">
                    <template v-if="d.shown">
                      {{ placeText(d.shown) }}
                      <span v-if="d.shown.instead" class="qd__dim">{{ t('QueryDetails.instead', '(instead of {member})', { member: d.shown.instead }) }}</span>
                    </template>
                    <template v-else>{{ d.hierarchies[0]?.member }}</template>
                  </td>
                </tr>
                <template v-if="!section.state.expanded.includes(d.dimension)">
                  <tr v-for="h in d.kind === 'explicit' ? [...namedOf(d).slice(1), ...besides(d)] : []" :key="h.hierarchy" class="qd__also">
                    <td />
                    <td><span class="qd__kind" :class="`qd__kind--${kindClass(h)}`">{{ kindText('default', h) }}</span></td>
                    <td :title="d.description">{{ d.caption }}</td>
                    <td :title="hierarchyTitle(h)">{{ h.hierarchyCaption ?? h.caption }}</td>
                    <td :title="memberTitle(h)" :class="{ qd__unapplied: h.notApplied }">{{ placeText(h) }}</td>
                  </tr>
                </template>
                <template v-else>
                  <tr v-for="h in d.hierarchies" :key="h.hierarchy" class="qd__hierarchy">
                    <td />
                    <td><span class="qd__kind" :class="`qd__kind--${kindClass(h)}`">{{ kindText('default', h) }}</span></td>
                    <td />
                    <td :title="hierarchyTitle(h)">{{ h.hierarchyCaption ?? h.caption }}</td>
                    <td :title="memberTitle(h)" :class="{ qd__unapplied: h.notApplied }">{{ placeText(h) }}</td>
                  </tr>
                </template>
              </template>
            </tbody>
          </table>
          <button v-if="section.atAll.length" type="button" class="qd__more" @click.stop="section.state.showOpen = !section.state.showOpen">
            {{
              section.state.showOpen
                ? t('QueryDetails.hideOpen', 'hide those at All')
                : t('QueryDetails.open', '+{count} dimensions at All', { count: section.atAll.length })
            }}
          </button>
        </template>

        <!-- A subselect restricts the cells and sets no member: no answer tells of it, only the statement. -->
        <div v-if="section.details.subselects?.length" class="qd__row">
          <span class="qd__label">{{ t('QueryDetails.subselects', 'Restricted by a subselect:') }}</span>
          <code v-for="(subselect, i) in section.details.subselects" :key="i" class="qd__chip qd__subselect">{{ subselect }}</code>
        </div>

        <dl class="qd__where">
          <template v-if="section.details.server">
            <dt>{{ t('QueryDetails.server', 'Server') }}</dt>
            <dd :title="serverTitle(section)">{{ section.details.server }}</dd>
          </template>
          <template v-if="section.details.catalog">
            <dt>{{ t('QueryDetails.catalog', 'Catalog') }}</dt>
            <dd :title="section.state.defaults?.catalogDescription">{{ section.details.catalog }}</dd>
          </template>
          <template v-if="section.details.cube">
            <dt>{{ t('QueryDetails.cube', 'Cube') }}</dt>
            <dd :title="section.state.defaults?.cubeDescription">{{ section.details.cube }}</dd>
          </template>
        </dl>

        <pre class="qd__statement" :aria-label="section.details.language"><code>{{ section.details.statement }}</code></pre>
      </section>
    </div>
  </div>
</template>

<style scoped>
.qd {
  font-family: var(--font-sans);
  font-size: var(--text-xs);
  color: var(--color-dim);
}

.qd__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.qd__toggle,
.qd__more,
.qd__caret-button,
.qd__layout {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 0;
  font: inherit;
  color: var(--color-dim);
  background: none;
  border: none;
  cursor: pointer;
}

.qd__toggle:hover,
.qd__more:hover,
.qd__caret-button:hover,
.qd__layout:hover {
  color: var(--color-fg);
}

.qd__more {
  text-decoration: underline;
}

.qd__caret {
  width: 1em;
}

.qd__body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 6px;
}

.qd__section + .qd__section {
  padding-top: 10px;
  border-top: 1px solid var(--color-divider);
}

.qd__section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.qd__layouts {
  display: inline-flex;
  align-self: flex-end;
  gap: 2px;
  padding: 1px;
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-xs);
}

.qd__layout {
  padding: 1px 8px;
  border-radius: var(--radius-xs);
}

.qd__layout--on {
  color: var(--color-fg);
  background-color: var(--color-raised);
}

.qd__row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 6px;
}

.qd__label {
  font-weight: 600;
  color: var(--color-fg);
}

.qd__chip {
  padding: 1px 6px;
  color: var(--color-fg);
  background-color: var(--color-raised);
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-xs);
}

.qd__chip--filters {
  border-color: var(--color-warn);
  background-color: color-mix(in srgb, var(--color-warn) 10%, var(--color-raised));
}

.qd__dim {
  color: var(--color-dim);
}

.qd__note--err {
  color: var(--color-err);
}

/* A WHERE member a measure went without: the numbers are not what the clause says. */
.qd__chip--unapplied {
  border-color: var(--color-err);
  background-color: color-mix(in srgb, var(--color-err) 10%, var(--color-raised));
}

.qd__table .qd__unapplied {
  color: var(--color-err);
}

.qd__subselect {
  font-family: var(--font-mono);
  white-space: pre-wrap;
}

.qd__table {
  width: 100%;
  border-collapse: collapse;
}

.qd__table th {
  font-weight: 600;
  color: var(--color-fg);
  text-align: left;
}

.qd__table th,
.qd__table td {
  padding: 2px 8px 2px 0;
  border-bottom: 1px solid var(--color-divider);
  vertical-align: baseline;
}

.qd__table td {
  color: var(--color-fg);
}

.qd__hierarchy td {
  color: var(--color-dim);
  border-bottom-style: dashed;
}

.qd__expander {
  width: 1.5em;
}

.qd__kind {
  padding: 0 5px;
  border-radius: var(--radius-xs);
  border: 1px solid var(--color-divider);
}

.qd__kind--explicit {
  color: var(--color-accent);
  border-color: var(--color-accent);
}

.qd__kind--implicit {
  color: var(--color-warn);
  border-color: var(--color-warn);
}

.qd__kind--open {
  color: var(--color-dim);
}

.qd__where {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 2px 16px;
  margin: 0;
}

.qd__where dd {
  margin: 0;
  color: var(--color-fg);
  overflow-wrap: anywhere;
}

.qd__where dd[title] {
  text-decoration: underline dotted;
  cursor: help;
}

.qd__statement {
  margin: 0;
  max-height: 14em;
  overflow: auto;
  padding: 8px 10px;
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  color: var(--color-fg);
  white-space: pre-wrap;
  background-color: var(--color-sunken);
  border: 1px solid var(--color-divider);
  border-radius: var(--radius-xs);
}
</style>
