# org.eclipse.daanse.board.app.ui.vue.embed

The board's chart, Vega and pivot widgets on a page of your own. The page
runs its statements itself and hands a widget the answer, in the shape the
widget reads, with its settings as plain JSON. Nothing of the board - shell,
boards, pages, variables, editor - is needed.

## Vue

```vue
<script setup lang="ts">
import { DaanseWidget } from 'org.eclipse.daanse.board.app.ui.vue.embed'
import 'org.eclipse.daanse.board.app.ui.vue.controls/src/widget-tokens.css'
</script>

<template>
  <DaanseWidget
    kind="pivot"
    :data="pivotTable"
    :settings="{ mode: 'cascade' }"
    locale="de"
    cube="Sales"
    @expand="member => runAgainWith(member)"
  />
</template>
```

| prop | |
| --- | --- |
| `kind` | `'chart'`, `'vega'` or `'pivot'` |
| `data` | `ChartData`, `DataTable` or `PivotTable` - `toChartData`, `toDataTable` and `toPivotTable` of `lib.xmla.answer` make them from an XMLA answer |
| `settings` | the fields of the widget's settings class, plain; unknown fields are left out |
| `locale` | `de` or `en` (default) |
| `cube` | the cube a pivot table writes back to |
| `query` | where the data came from - `xmlaQueryDetails` of `lib.xmla.answer` makes it from the statement and its answer |
| `showQueryDetails` | shows `query` under the widget, folded at first (default `false`) |

A widget runs nothing. What needs a new answer leaves as an event -
`expand`, `collapse`, `drilldown`, `drillup`, any other as `request` - and the
page answers it by setting new `data`. What a widget announces on its event
bus (a cell clicked, a row expanded) arrives as `event(name, payload)`.

Changing `data`, `settings` or `locale` updates the widget in place. Two
widgets on a page share nothing: each has its own source, bus and texts.

## Where the numbers come from

Under the widget, the statement behind its data: the server, the catalog,
the hierarchies the statement placed, and those it left to the server, with
the default member the server filled in. A default that is not the All
member - the latest year, the current publication - filters the numbers as
much as a WHERE clause does, and is listed first.

```ts
import { xmlaQueryDetails, toChartData } from 'org.eclipse.daanse.board.app.lib.xmla.answer'

const answer = await execute(statement)
const query = xmlaQueryDetails(answer, {
  statement,
  server,
  catalog,
  cube,
  // Optional: asked when the details are opened, once.
  source: { context: () => describeCube(cube), execute },
})
```

`context()` hands back what the cube says of itself: the rows of
`MDSCHEMA_HIERARCHIES` and `MDSCHEMA_DIMENSIONS`, and, where the page has
them, `MDSCHEMA_MEASURES` and `MDSCHEMA_MEASUREGROUP_DIMENSIONS` - those
name the measures a WHERE member was not applied to. A subselect is read
off the statement and listed whether or not there is a `source`.

```vue
<DaanseWidget kind="chart" :data="toChartData(answer)" :query="query" show-query-details />
```

Without a `source`, the details hold what the answer says: its axes, and
what the server listed in its slicer - every hierarchy off the axes on
Analysis Services, only the WHERE clause on eMondrian.

## Without Vue

```ts
import { mountWidget } from 'org.eclipse.daanse.board.app.ui.vue.embed'

const handle = mountWidget(element, { kind: 'chart', data, settings: { chartType: 'line' }, onExpand })
handle.update({ data: next })
handle.unmount()
```

## Look

Colours and fonts are CSS custom properties, defined with defaults by
`widget-tokens.css` on `.daanse-widget` - set your own there. Menus and
popovers open inside the widget, so they follow them too.

## Server-side rendering

The packages import without `window` or `document`. A widget loads its
package when first shown, so render it client-side (`<ClientOnly>` in
VitePress).
