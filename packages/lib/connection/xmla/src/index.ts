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

import { XmlaConnection, type IXmlaConnectionConfiguration } from './classes'
import { DEFAULT_TIMEOUT_SECONDS, XMLAApi } from './classes/xml'
import { XmlaTimeoutError, XmlaTraffic, xmlaTraffic, faultOf, type XmlaExchange, type XmlaTrafficListener } from './client/transport'
import type { ActivationContext } from 'org.eclipse.daanse.board.app.lib.core'
import { serviceId } from 'org.eclipse.daanse.board.app.lib.core'

/** Typed service id - the name and the contract declared once, here. */
const XMLA_CONNECTION_FACTORY = serviceId<typeof createXmlaConnection>('XmlaConnectionFactory')

const factorySymbol = Symbol.for(XMLA_CONNECTION_FACTORY)

/** Every XMLA request of the page as it goes out and comes back - for a request log. */
const XMLA_TRAFFIC = serviceId<XmlaTraffic>('XmlaTraffic')

/**
 * Erzeugt eine Instanz aus einer Konfiguration.
 *
 * Wird ueber die Dienst-ID aufgeloest und mit der Konfiguration aufgerufen.
 * Jeder Aufruf liefert eine eigene Instanz - vorher ueber inTransientScope,
 * jetzt schlicht ueber `new`.
 */
function createXmlaConnection(config: IXmlaConnectionConfiguration) {
  const problems = XmlaConnection.configurationProblems(config)
  if (problems.length) {
    const which = config?.name || config?.uid
    throw new Error(
      `XMLA connection${which ? ` "${which}"` : ''} cannot open: ${problems.join(' and ')}.`,
    )
  }

  const connection = new XmlaConnection()
  connection.init(config)

  return connection
}

export function activate({ services }: ActivationContext) {
  services.register(XMLA_CONNECTION_FACTORY, createXmlaConnection)
  services.register(XMLA_TRAFFIC, xmlaTraffic)
}

export function deactivate({ services }: ActivationContext) {
  services.unregister(XMLA_CONNECTION_FACTORY)
  services.unregister(XMLA_TRAFFIC)
}

export {
  XmlaConnection,
  IXmlaConnectionConfiguration,
  factorySymbol,
  type XMLAApi,
  XMLA_CONNECTION_FACTORY,
  DEFAULT_TIMEOUT_SECONDS,
  XmlaTimeoutError,
  XmlaTraffic,
  XMLA_TRAFFIC,
  faultOf,
  type XmlaExchange,
  type XmlaTrafficListener,
}

/* An Office Data Connection file, for opening the cube in Excel. */
export { writeOdc, odcConnectionString, odcFileName, type OdcSource, type OdcOptions } from './classes/odc'
