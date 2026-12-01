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
import MODEL_ECORE from 'org.eclipse.daanse.board.app.lib.datasource.sql_xmla/model/SqlXmlaDataSourceModel.ecore?raw'
import {
  type DatasourceRepository,
  DATASOURCE_REPOSITORY,
} from 'org.eclipse.daanse.board.app.lib.api.datasource'
import type { ActivationContext } from 'org.eclipse.daanse.board.app.lib.core'
// Service id of lib.datasource.sql_xmla; Symbol.for is global, so this literal
// denotes the same symbol the factory package exports.
const SqlXmlaDatasourceIdentifier = Symbol.for('SqlXmlaStoreFactory')
import Preview from './Preview.vue'
import Settings from './Settings.vue'
import { NAMESPACE } from './i18n'

const previewSymbol = Symbol.for('SqlXmlaPreview')
const settingsSymbol = Symbol.for('SqlXmlaSettings')

/*
 * What the type is called, what it is for, and what each field the
 * create wizard asks for means - read by the shell under the namespace the
 * type registers with (#1448).
 * i18n-keys: datasourceSqlXmla:Type.*, i18n-keys: datasourceSqlXmla:Fields.*, i18n-keys: datasourceSqlXmla:Hints.*
 */
export function activate({ services }: ActivationContext) {
  services.register('SqlXmlaPreview', Preview)
  services.register('SqlXmlaSettings', Settings)

  services
    .getRequired<DatasourceRepository>(DATASOURCE_REPOSITORY)
    .registerDatasourceType('sql_xmla', {
      namespace: NAMESPACE,
      answers: ['DataTable', 'object', 'string'],
      icon: 'storage',
      connections: ['xmla'],
      Model: MODEL_ECORE,
      Store: SqlXmlaDatasourceIdentifier,
      Preview: previewSymbol,
      Settings: settingsSymbol,
    })
}

export function deactivate({ services }: ActivationContext) {
  services
    .getRequired<DatasourceRepository>(DATASOURCE_REPOSITORY)
    .unregisterDatasourceType('sql_xmla')
  services.unregister('SqlXmlaPreview')
  services.unregister('SqlXmlaSettings')
}

/* Its texts - collected by lib.i18next, see src/i18n. */
export { DatasourceSqlXmlaTranslations } from './i18n'
