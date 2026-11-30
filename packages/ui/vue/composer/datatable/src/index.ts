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
import type { ActivationContext } from 'org.eclipse.daanse.board.app.lib.core'
import {
  type DatasourceRepository,
  DATASOURCE_REPOSITORY,
} from 'org.eclipse.daanse.board.app.lib.api.datasource'

// Service id of lib.composer.datatable; Symbol.for is global, so this literal
// denotes the same symbol the factory package exports.
const DatatableComposerIdentifier = Symbol.for('DataTableComposer')
import Preview from './Preview.vue'
import Settings from './Settings.vue'
import { NAMESPACE } from './i18n'

const previewSymbol = Symbol.for('DatatablePreview')
const settingsSymbol = Symbol.for('DatatableSettings')

/*
 * What the type is called, what it is for, and what each field the
 * create wizard asks for means - read by the shell under the namespace the
 * type registers with (#1448).
 * i18n-keys: composerDatatable:Type.*, i18n-keys: composerDatatable:Fields.*, i18n-keys: composerDatatable:Hints.*
 */
export function activate({ services }: ActivationContext) {
  services.register('DatatablePreview', Preview)
  services.register('DatatableSettings', Settings)

  services
    .getRequired<DatasourceRepository>(DATASOURCE_REPOSITORY)
    .registerDatasourceType('datatable', {
      namespace: NAMESPACE,
      answers: ['DataTable'],
      icon: 'table_chart',
      kind: 'composer',
      Store: DatatableComposerIdentifier,
      Preview: previewSymbol,
      Settings: settingsSymbol,
    })
}

export function deactivate({ services }: ActivationContext) {
  services
    .getRequired<DatasourceRepository>(DATASOURCE_REPOSITORY)
    .unregisterDatasourceType('datatable')
  services.unregister('DatatablePreview')
  services.unregister('DatatableSettings')
}

/* Its texts - collected by lib.i18next, see src/i18n. */
export { ComposerDatatableTranslations } from './i18n'
