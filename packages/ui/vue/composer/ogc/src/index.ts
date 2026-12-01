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

import Preview from './Preview.vue'
import Settings from './Settings.vue'
import type { ActivationContext } from 'org.eclipse.daanse.board.app.lib.core'
import { NAMESPACE } from './i18n'
import {
  type DatasourceRepository,
  DATASOURCE_REPOSITORY,
} from 'org.eclipse.daanse.board.app.lib.api.datasource'
// Service id of lib.composer.ogc; Symbol.for is global, so this literal
// denotes the same symbol the factory package exports.
const OgcComposerIdentifier = Symbol.for('OgcFeatureComposer')
const previewSymbol = Symbol.for('OgcComposerPreview')
const settingsSymbol = Symbol.for('OgcComposerSettings')

/*
 * What the type is called, what it is for, and what each field the
 * create wizard asks for means - read by the shell under the namespace the
 * type registers with (#1448).
 * i18n-keys: composerOgc:Type.*, i18n-keys: composerOgc:Fields.*, i18n-keys: composerOgc:Hints.*
 */
export function activate({ services }: ActivationContext) {
  services.register('OgcComposerPreview', Preview)
  services.register('OgcComposerSettings', Settings)

  services
    .getRequired<DatasourceRepository>(DATASOURCE_REPOSITORY)
    .registerDatasourceType('OGC Composer', {
      namespace: NAMESPACE,
      answers: ['OGCSTAData'],
      icon: 'sensors',
      kind: 'composer',
      Store: OgcComposerIdentifier,
      Preview: previewSymbol,
      Settings: settingsSymbol,
    })
}

export function deactivate({ services }: ActivationContext) {
  services
    .getRequired<DatasourceRepository>(DATASOURCE_REPOSITORY)
    .unregisterDatasourceType('OGC Composer')
  services.unregister('OgcComposerPreview')
  services.unregister('OgcComposerSettings')
}

/* Its texts - collected by lib.i18next, see src/i18n. */
export { ComposerOgcTranslations } from './i18n'
