/*********************************************************************
 * Copyright (c) 2025 Contributors to the Eclipse Foundation.
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 *
 * Contributors:
 *   Smart City Jena
 **********************************************************************/
/*
 * The model file itself, not the package around it: a value import from
 * the library would pull its runtime - and lib.core with it - into this
 * bundle, which has to share that, not carry a copy.
 */
import MODEL_ECORE from 'org.eclipse.daanse.board.app.lib.datasource.rest/model/RestDataSourceModel.ecore?raw'
import {
  type DatasourceRepository,
  DATASOURCE_REPOSITORY,
} from 'org.eclipse.daanse.board.app.lib.api.datasource'
import type { ActivationContext } from 'org.eclipse.daanse.board.app.lib.core'
// Service id of lib.datasource.rest; Symbol.for is global, so this literal
// denotes the same symbol the factory package exports.
const RestDatasourceIdentifier = Symbol.for('RestStoreFactory')
import Preview from './Preview.vue'
import MapView from './MapView.vue'
import Settings from './Settings.vue'
import { NAMESPACE } from './i18n'

const previewSymbol = Symbol.for('RestPreview')
const mapSymbol = Symbol.for('RestMapView')
const settingsSymbol = Symbol.for('RestSettings')

/*
 * What the type is called, what it is for, and what each field the
 * create wizard asks for means - read by the shell under the namespace the
 * type registers with (#1448).
 * i18n-keys: datasourceRest:Type.*, i18n-keys: datasourceRest:Fields.*, i18n-keys: datasourceRest:Hints.*
 */
export function activate({ services }: ActivationContext) {
  services.register('RestPreview', Preview)
  services.register('RestMapView', MapView)
  services.register('RestSettings', Settings)

  services
    .getRequired<DatasourceRepository>(DATASOURCE_REPOSITORY)
    .registerDatasourceType('rest', {
      namespace: NAMESPACE,
      answers: ['DataTable', 'object', 'string'],
      icon: 'api',
      connections: ['rest'],
      /* Reads a path below that connection (#1515). */
      readsPath: true,
      Model: MODEL_ECORE,
      Store: RestDatasourceIdentifier,
      Preview: previewSymbol,
      /*
       * Two ways to look at one answer: the tree, and - where the answer
       * carries geometry - a map. A GeoJSON distribution read through this
       * type had only the tree, which shows coordinate pairs and no shape
       * (#1187).
       */
      Views: [
        { id: 'preview', label: 'datasourceRest:View.tree', component: previewSymbol },
        { id: 'map', label: 'datasourceRest:View.map', component: mapSymbol },
      ],
      Settings: settingsSymbol,
    })
}

export function deactivate({ services }: ActivationContext) {
  services
    .getRequired<DatasourceRepository>(DATASOURCE_REPOSITORY)
    .unregisterDatasourceType('rest')
  services.unregister('RestPreview')
  services.unregister('RestMapView')
  services.unregister('RestSettings')
}

/* Its texts - collected by lib.i18next, see src/i18n. */
export { DatasourceRestTranslations } from './i18n'
