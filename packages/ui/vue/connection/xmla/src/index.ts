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
  type ConnectionRepository,
  CONNECTION_REPOSITORY,
} from 'org.eclipse.daanse.board.app.lib.api.connection'

import { factorySymbol as XmlaConnectionIdentifier } from 'org.eclipse.daanse.board.app.lib.connection.xmla'
/*
 * The model file itself, not the package around it: a value import from
 * the library would pull its runtime - and lib.core with it - into this
 * bundle, which has to share that, not carry a copy.
 */
import MODEL_ECORE from 'org.eclipse.daanse.board.app.lib.connection.xmla/model/xmlaConnectionModel.ecore?raw'

import Settings from './Settings.vue'
import { NAMESPACE } from './i18n'

/* Looked up by the create form by field name.
  i18n-keys: connectionXmla:Fields.*, i18n-keys: connectionXmla:Hints.* */

const settingsSymbol = Symbol.for('XmlaConnectionSettings')

/*
 * What the type is called, what it is for, and what each field the
 * create wizard asks for means - read by the shell under the namespace the
 * type registers with (#1448).
 * i18n-keys: connectionXmla:Type.*
 */
export function activate({ services }: ActivationContext) {
  services.register('XmlaConnectionSettings', Settings)

  services
    .getRequired<ConnectionRepository>(CONNECTION_REPOSITORY)
    .registerConnectionType('xmla', {
      icon: 'dataset',
      namespace: NAMESPACE,
      Model: MODEL_ECORE,
      Connection: XmlaConnectionIdentifier,
      Settings: settingsSymbol,
      /* The same form: it already offers the server's catalogues and cubes. */
      Create: settingsSymbol,
    })
}

export function deactivate({ services }: ActivationContext) {
  services
    .getRequired<ConnectionRepository>(CONNECTION_REPOSITORY)
    .unregisterConnectionType('xmla')
  services.unregister('XmlaConnectionSettings')
}

/* Its texts - collected by lib.i18next, see src/i18n. */
export { ConnectionXmlaTranslations } from './i18n'
