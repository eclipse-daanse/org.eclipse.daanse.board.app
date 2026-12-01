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

// Service id of lib.composer.weather; Symbol.for is global, so this literal
// denotes the same symbol the factory package exports.
const WeatherComposerIdentifier = Symbol.for('WeatherComposer')
import Preview from './Preview.vue'
import Settings from './Settings.vue'
import { NAMESPACE } from './i18n'

const previewSymbol = Symbol.for('WeatherComposerPreview')
const settingsSymbol = Symbol.for('WeatherComposerSettings')

// Create factory function for WeatherComposer

/*
 * What the type is called, what it is for, and what each field the
 * create wizard asks for means - read by the shell under the namespace the
 * type registers with (#1448).
 * i18n-keys: composerWeather:Type.*, i18n-keys: composerWeather:Fields.*, i18n-keys: composerWeather:Hints.*
 */
export function activate({ services }: ActivationContext) {
  services.register('WeatherComposerPreview', Preview)
  services.register('WeatherComposerSettings', Settings)

  services
    .getRequired<DatasourceRepository>(DATASOURCE_REPOSITORY)
    .registerDatasourceType('weather', {
      namespace: NAMESPACE,
      answers: ['WeatherData'],
      icon: 'cloud',
      kind: 'composer',
      Store: WeatherComposerIdentifier,
      Preview: previewSymbol,
      Settings: settingsSymbol,
    })
}

export function deactivate({ services }: ActivationContext) {
  services
    .getRequired<DatasourceRepository>(DATASOURCE_REPOSITORY)
    .unregisterDatasourceType('weather')
  services.unregister('WeatherComposerPreview')
  services.unregister('WeatherComposerSettings')
}

/* Its texts - collected by lib.i18next, see src/i18n. */
export { ComposerWeatherTranslations } from './i18n'
