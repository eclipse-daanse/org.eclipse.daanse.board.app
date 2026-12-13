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

import { ODataStore } from './classes/ODataStore'
import type { ActivationContext } from 'org.eclipse.daanse.board.app.lib.core'
import { serviceId } from 'org.eclipse.daanse.board.app.lib.core'
import { OdatastorePackage } from './gen/OdatastorePackage'
import { OdatastoreFactory } from './gen/OdatastoreFactory'
import { IODataStoreConfigurationImpl } from './gen/IODataStoreConfigurationImpl'
import type { IODataStoreConfiguration } from './gen/IODataStoreConfiguration'

/* Building the EPackage on load: until it exists nothing can render a form from the model. */
void OdatastorePackage.eINSTANCE

/** Typed service id - the name and the contract declared once, here. */
const ODATA_STORE_FACTORY = serviceId<(config: unknown) => ODataStore>('ODataStoreFactory')
const factorySymbol = Symbol.for(ODATA_STORE_FACTORY)

/** Makes a store from a configuration; each call its own instance, built by the container. */
export function activate({ services }: ActivationContext) {
  services.register(ODATA_STORE_FACTORY, (config: any) => {
    if (!ODataStore.validateConfiguration(config)) {
      throw new Error('Invalid ODataStore configuration: a connection and an entity set are needed.')
    }
    const store = services.construct(ODataStore)
    store.init(config)
    return store
  })
}

export function deactivate({ services }: ActivationContext) {
  services.unregister(ODATA_STORE_FACTORY)
}

export { type ODataStore, type IODataStoreConfiguration, ODATA_STORE_FACTORY, factorySymbol }
export { OdatastorePackage, OdatastoreFactory, IODataStoreConfigurationImpl }
export { DEFAULT_SKIP, DEFAULT_TOP } from './defaults'
export { parseMetadata } from './metadata'
export type { ODataEntitySet, ODataEntityType, ODataNavigation, ODataProperty, ODataServiceModel } from './metadata'
export { METADATA_PATH, MAX_PAGES, errorMessageOf, flatRowOf, nextPathOf, pageOf, queryPath, serviceRootOf, tableOf } from './query'
export type { ODataPage, ODataQuery, ODataRow } from './query'
export type { ODataFailure } from './classes/ODataStore'
