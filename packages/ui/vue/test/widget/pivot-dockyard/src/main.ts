/*
  Copyright (c) 2026 Contributors to the  Eclipse Foundation.
  This program and the accompanying materials are made
  available under the terms of the Eclipse Public License 2.0
  which is available at https://www.eclipse.org/legal/epl-2.0/
  SPDX-License-Identifier: EPL-2.0

  Contributors: Smart City Jena
*/

import { createApp } from 'vue'
import { loadKind } from 'org.eclipse.daanse.board.app.ui.vue.embed'
import App from './App.vue'
import { SyntheticDatasource } from './syntheticDatasource'
import { scenarios } from './scenarios'
// The tokens a widget needs, and nothing else of the board's look: the table
// is drawn as a page outside the board would draw it.
import 'org.eclipse.daanse.board.app.ui.vue.controls/src/widget-tokens.css'

// ?scenario=<name>, or ?rows=<n>&columns=<n> for a plain table of that size
const params = new URLSearchParams(location.search)
const scenarioName = params.get('scenario') ?? 'tall'
const scenario =
  params.has('rows') && params.has('columns')
    ? {
        spec: {
          rows: { hierarchies: [{ name: 'Row', fanout: [Number(params.get('rows'))] }] },
          columns: { hierarchies: [{ name: 'Column', fanout: [Number(params.get('columns'))] }] },
        },
      }
    : scenarios[scenarioName]
if (!scenario) throw new Error(`Unknown scenario ${scenarioName}`)

const datasource = new SyntheticDatasource(scenario)

// The widget's package is loaded before the page is timed, as a page that
// knows it shows a pivot table would; DaanseWidget does everything else the
// board used to provide here by hand.
loadKind('pivot').then(() => createApp(App, { scenario, datasource }).mount('#app'))
