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

import { OdatastoreFactory } from './gen/OdatastoreFactory'

/*
 * The defaults of a configuration, as the model declares them. A stored
 * board may lack a key; what stands in for it is read from a fresh
 * instance, not written down a second time.
 */
const fresh = OdatastoreFactory.eINSTANCE.createIODataStoreConfiguration()

export const DEFAULT_TOP: number = fresh.top ?? 0
export const DEFAULT_SKIP: number = fresh.skip ?? 0
