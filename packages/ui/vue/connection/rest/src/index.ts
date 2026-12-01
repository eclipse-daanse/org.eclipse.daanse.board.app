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
import { REST_CONNECTION_FACTORY } from 'org.eclipse.daanse.board.app.lib.connection.rest'
/*
 * The model file itself, not the package around it: a value import from
 * the library would pull its runtime - and lib.core with it - into this
 * bundle, which has to share that, not carry a copy.
 */
import MODEL_ECORE from 'org.eclipse.daanse.board.app.lib.connection.rest/model/model.ecore?raw'
import {
  type ConnectionRepository,
  CONNECTION_REPOSITORY,
} from 'org.eclipse.daanse.board.app.lib.api.connection'
import type { ActivationContext } from 'org.eclipse.daanse.board.app.lib.core'

// Service id of lib.connection.rest; Symbol.for is global, so this literal
// denotes the same symbol the factory package exports.
const RestConnectionIdentifier = Symbol.for(REST_CONNECTION_FACTORY)
import Settings from './Settings.vue'
import Create from './Create.vue'
import Preview from './Preview.vue'
import FromUrl from './FromUrl.vue'
import { NAMESPACE } from './i18n'

/* Looked up by the create form by field name.
  i18n-keys: connectionRest:Fields.*, i18n-keys: connectionRest:Hints.* */

const settingsSymbol = Symbol.for('RestConnectionSettings')
const createSymbol = Symbol.for('RestConnectionCreate')
const previewSymbol = Symbol.for('RestConnectionPreview')
const fromUrlSymbol = Symbol.for('RestConnectionFromUrl')

/*
 * What the type is called, what it is for, and what each field the
 * create wizard asks for means - read by the shell under the namespace the
 * type registers with (#1448).
 * i18n-keys: connectionRest:Type.*
 */
export function activate({ services }: ActivationContext) {
  services.register('RestConnectionSettings', Settings)
  /* The address, and whether anything answers there, before "Create" (#1447). */
  services.register('RestConnectionCreate', Create)
  /* What the address answers, and a data source made of it (#1161). */
  services.register('RestConnectionPreview', Preview)
  /* One pasted address, made into a connection and a source (#1502). */
  services.register('RestConnectionFromUrl', FromUrl)

  services
    .getRequired<ConnectionRepository>(CONNECTION_REPOSITORY)
    .registerConnectionType('rest', {
      icon: 'api',
      namespace: NAMESPACE,
      Model: MODEL_ECORE,
      Connection: RestConnectionIdentifier,
      Settings: settingsSymbol,
      Create: createSymbol,
      Preview: previewSymbol,
      FromUrl: fromUrlSymbol,
    })
}

export function deactivate({ services }: ActivationContext) {
  services
    .getRequired<ConnectionRepository>(CONNECTION_REPOSITORY)
    .unregisterConnectionType('rest')
  services.unregister('RestConnectionSettings')
  services.unregister('RestConnectionCreate')
  services.unregister('RestConnectionPreview')
  services.unregister('RestConnectionFromUrl')
}

/* Its texts - collected by lib.i18next, see src/i18n. */
export { ConnectionRestTranslations } from './i18n'
