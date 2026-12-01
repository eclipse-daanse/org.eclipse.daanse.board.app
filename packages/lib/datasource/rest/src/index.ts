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
import { serviceId } from 'org.eclipse.daanse.board.app.lib.core'
import { RestStore, type IRestStoreConfiguration, type ReadReport } from './classes'
import { ReststorePackage } from './gen/ReststorePackage'
import { ReststoreFactory } from './gen/ReststoreFactory'
import { IRestStoreConfigurationImpl } from './gen/IRestStoreConfigurationImpl'

/*
 * Building the EPackage on load: until it exists the class literals are
 * null, an instance cannot say what it is, and nothing can render a form
 * from the model.
 */
void ReststorePackage.eINSTANCE

/** Typed service id - the name and the contract declared once, here. */
const REST_STORE_FACTORY = serviceId<(config: any) => RestStore>('RestStoreFactory')

const factorySymbol = Symbol.for(REST_STORE_FACTORY)

/**
 * Erzeugt einen Store aus einer Konfiguration.
 *
 * Die Instanz kommt ueber `construct`, nicht ueber `new`: die Klasse loest
 * ihre Dienste ueber `@inject` auf, und `construct` traegt sie ein. Jeder
 * Aufruf liefert eine eigene Instanz - vorher ueber `inTransientScope`.
 */
export function activate({ services }: ActivationContext) {
  services.register(REST_STORE_FACTORY, (config: any) => {
    if (!RestStore.validateConfiguration(config)) {
      throw new Error(
        'Invalid RestStore configuration. Please provide a valid configuration.',
      )
    }

    const store = services.construct(RestStore)
    store.init(config)

    return store
  })
}

export function deactivate({ services }: ActivationContext) {
  services.unregister(REST_STORE_FACTORY)
}

// const symbol = Symbol.for('RestStore')

// const init = (container: Container) => {
//   container.bind(symbol).toConstantValue(RestStore);
// }

export { type RestStore, IRestStoreConfiguration, type ReadReport, REST_STORE_FACTORY, factorySymbol }
export { ReststorePackage, ReststoreFactory, IRestStoreConfigurationImpl }

/* The rule the store fills an address's variables in by - see the file. */
export { resolveResourceUrl } from './resolveResourceUrl'

/*
 * How a path with its parameters is read and written - the form of the
 * REST source and the REST connection's create-from-URL form both show an
 * address this way (#1456, #1502), so there is one reading of it.
 */
export { splitResourceUrl, joinResourceUrl } from './resourceUrl'
export type { UrlParameter, ResourceAddress } from './resourceUrl'
