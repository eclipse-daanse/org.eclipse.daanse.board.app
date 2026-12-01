/*********************************************************************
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
 **********************************************************************/

/*
 * The OData data source in the board (#1442): its settings, its preview,
 * and its registration as a type. The model file is read as text; the
 * helpers come from lib.datasource.odata, a shared library.
 */
import MODEL_ECORE from 'org.eclipse.daanse.board.app.lib.datasource.odata/model/ODataDataSourceModel.ecore?raw'
import { type DatasourceRepository, DATASOURCE_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.datasource'
import type { ActivationContext } from 'org.eclipse.daanse.board.app.lib.core'
import Preview from './Preview.vue'
import Settings from './Settings.vue'
import { NAMESPACE } from './i18n'
import { recogniseOData } from './recognise'

/* Symbol.for is global: the same symbol lib.datasource.odata registers its factory under. */
const ODataDatasourceIdentifier = Symbol.for('ODataStoreFactory')
const previewSymbol = Symbol.for('ODataPreview')
const settingsSymbol = Symbol.for('ODataSettings')
const recogniseSymbol = Symbol.for('ODataRecognise')

/*
 * The shell names the type and the create wizard explains its fields from
 * this package's pack, under the namespace registered below:
 * i18n-keys: datasourceOdata:Type.*, i18n-keys: datasourceOdata:Hints.*
 */
export function activate({ services }: ActivationContext) {
  services.register('ODataPreview', Preview)
  services.register('ODataSettings', Settings)
  /* Whether a pasted address is an OData service (#1512). */
  services.register('ODataRecognise', recogniseOData)
  services.getRequired<DatasourceRepository>(DATASOURCE_REPOSITORY).registerDatasourceType('odata', {
    answers: ['object', 'DataTable', 'string'],
    icon: 'table_view',
    namespace: NAMESPACE,
    connections: ['rest'],
    Model: MODEL_ECORE,
    Store: ODataDatasourceIdentifier,
    Preview: previewSymbol,
    Settings: settingsSymbol,
    Recognise: recogniseSymbol,
  })
}

export function deactivate({ services }: ActivationContext) {
  services.getRequired<DatasourceRepository>(DATASOURCE_REPOSITORY).unregisterDatasourceType('odata')
  services.unregister('ODataPreview')
  services.unregister('ODataSettings')
  services.unregister('ODataRecognise')
}

/* Its texts - collected by lib.i18next, see src/i18n. */
export { DatasourceOdataTranslations } from './i18n'
export { recogniseOData } from './recognise'
