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
import MODEL_ECORE from 'org.eclipse.daanse.board.app.lib.datasource.csv/model/CsvDataSourceModel.ecore?raw'
import {
  type DatasourceRepository,
  DATASOURCE_REPOSITORY,
} from 'org.eclipse.daanse.board.app.lib.api.datasource'
import type { ActivationContext } from 'org.eclipse.daanse.board.app.lib.core'
// Service id of lib.datasource.csv; Symbol.for is global, so this literal
// denotes the same symbol the factory package exports.
const CSVDatasourceIdentifier = Symbol.for('CsvStoreFactory')
import Preview from './Preview.vue'
import Settings from './Settings.vue'
import { NAMESPACE } from './i18n'
import { recogniseCsv } from './recognise'

/* Looked up by the create form by field name.
  i18n-keys: datasourceCsv:Fields.*, i18n-keys: datasourceCsv:Hints.* */

const previewSymbol = Symbol.for('CsvPreview')
const settingsSymbol = Symbol.for('CsvSettings')
const recogniseSymbol = Symbol.for('CsvRecognise')

/*
 * What the type is called, what it is for, and what each field the
 * create wizard asks for means - read by the shell under the namespace the
 * type registers with (#1448).
 * i18n-keys: datasourceCsv:Type.*
 */
export function activate({ services }: ActivationContext) {
  services.register('CsvPreview', Preview)
  services.register('CsvSettings', Settings)
  /* Whether a pasted address answers CSV (#1512). */
  services.register('CsvRecognise', recogniseCsv)

  services
    .getRequired<DatasourceRepository>(DATASOURCE_REPOSITORY)
    .registerDatasourceType('csv', {
      answers: ['DataTable', 'object', 'string'],
      icon: 'grid_on',
      namespace: NAMESPACE,
      connections: ['rest'],
      /* Reads a path below that connection (#1515). */
      readsPath: true,
      Model: MODEL_ECORE,
      Store: CSVDatasourceIdentifier,
      Preview: previewSymbol,
      Settings: settingsSymbol,
      Recognise: recogniseSymbol,
    })
}

export function deactivate({ services }: ActivationContext) {
  services
    .getRequired<DatasourceRepository>(DATASOURCE_REPOSITORY)
    .unregisterDatasourceType('csv')
  services.unregister('CsvPreview')
  services.unregister('CsvSettings')
  services.unregister('CsvRecognise')
}

/* Its texts - collected by lib.i18next, see src/i18n. */
export { DatasourceCsvTranslations } from './i18n'
export { recogniseCsv } from './recognise'
