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
import {
  type DatasourceRepository,
  DATASOURCE_REPOSITORY,
} from 'org.eclipse.daanse.board.app.lib.api.datasource'
import type { ActivationContext } from 'org.eclipse.daanse.board.app.lib.core'
// Service id of lib.datasource.kpi_tmp; Symbol.for is global, so this literal
// denotes the same symbol the factory package exports.
const KpiTmpDatasourceIdentifier = Symbol.for('KpiStoreFactory')
import Preview from './Preview.vue'
import Settings from './Settings.vue'
import { NAMESPACE } from './i18n'

const previewSymbol = Symbol.for('KpiPreview')
const settingsSymbol = Symbol.for('KpiSettings')

/*
 * What the type is called, what it is for, and what each field the
 * create wizard asks for means - read by the shell under the namespace the
 * type registers with (#1448).
 * i18n-keys: datasourceKpi:Type.*, i18n-keys: datasourceKpi:Fields.*, i18n-keys: datasourceKpi:Hints.*
 */
export function activate({ services }: ActivationContext) {
  services.register('KpiPreview', Preview)
  services.register('KpiSettings', Settings)

  services
    .getRequired<DatasourceRepository>(DATASOURCE_REPOSITORY)
    .registerDatasourceType('KPI', {
      namespace: NAMESPACE,
      answers: ['KPI'],
      icon: 'speed',
      Store: KpiTmpDatasourceIdentifier,
      Preview: previewSymbol,
      Settings: settingsSymbol,
    })
}

export function deactivate({ services }: ActivationContext) {
  services
    .getRequired<DatasourceRepository>(DATASOURCE_REPOSITORY)
    .unregisterDatasourceType('KPI')
  services.unregister('KpiPreview')
  services.unregister('KpiSettings')
}

/* Its texts - collected by lib.i18next, see src/i18n. */
export { DatasourceKpiTranslations } from './i18n'
