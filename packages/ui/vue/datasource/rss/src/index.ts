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
import MODEL_ECORE from 'org.eclipse.daanse.board.app.lib.datasource.rss/model/RssDataSourceModel.ecore?raw'
import {
  type DatasourceRepository,
  DATASOURCE_REPOSITORY,
} from 'org.eclipse.daanse.board.app.lib.api.datasource'
import type { ActivationContext } from 'org.eclipse.daanse.board.app.lib.core'
// Service id of lib.datasource.rss; Symbol.for is global, so this literal
// denotes the same symbol the factory package exports.
const RssDatasourceIdentifier = Symbol.for('RssStoreFactory')
import Preview from './Preview.vue'
import Settings from './Settings.vue'
import { NAMESPACE } from './i18n'
import { recogniseRss } from './recognise'

const previewSymbol = Symbol.for('RssPreview')
const settingsSymbol = Symbol.for('RssSettings')
const recogniseSymbol = Symbol.for('RssRecognise')

/*
 * What the type is called, what it is for, and what each field the
 * create wizard asks for means - read by the shell under the namespace the
 * type registers with (#1448).
 * i18n-keys: datasourceRss:Type.*, i18n-keys: datasourceRss:Fields.*, i18n-keys: datasourceRss:Hints.*
 */
export function activate({ services }: ActivationContext) {
  services.register('RssPreview', Preview)
  services.register('RssSettings', Settings)
  /* Whether a pasted address is a feed (#1512). */
  services.register('RssRecognise', recogniseRss)

  services
    .getRequired<DatasourceRepository>(DATASOURCE_REPOSITORY)
    .registerDatasourceType('rss', {
      namespace: NAMESPACE,
      answers: ['DataTable', 'object', 'string'],
      icon: 'rss_feed',
      connections: ['rss'],
      Model: MODEL_ECORE,
      Store: RssDatasourceIdentifier,
      Preview: previewSymbol,
      Settings: settingsSymbol,
      Recognise: recogniseSymbol,
    })
}

export function deactivate({ services }: ActivationContext) {
  services
    .getRequired<DatasourceRepository>(DATASOURCE_REPOSITORY)
    .unregisterDatasourceType('rss')
  services.unregister('RssPreview')
  services.unregister('RssSettings')
  services.unregister('RssRecognise')
}

/* Its texts - collected by lib.i18next, see src/i18n. */
export { DatasourceRssTranslations } from './i18n'
export { recogniseRss } from './recognise'
