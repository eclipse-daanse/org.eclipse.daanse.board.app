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

import { describe, expect, it } from 'vitest'
import { activate } from '../index'

/*
 * "Create from URL" offers a type for an address cut into base and path
 * only where the type says it reads a path (#1515). CSV does, through a
 * REST connection - and a type with a recogniser registers it as well.
 */
describe('the csv source type', () => {
  it('says it reads a path below a REST connection, and brings its recogniser', () => {
    const registered = new Map<string, unknown>()
    const types = new Map<string, any>()
    const services = {
      register: (id: string, value: unknown) => registered.set(id, value),
      unregister: (id: string) => registered.delete(id),
      getRequired: () => ({ registerDatasourceType: (name: string, identifiers: any) => types.set(name, identifiers) }),
    }

    activate({ services } as never)

    const csv = types.get('csv')
    expect(csv).toMatchObject({ readsPath: true, connections: ['rest'] })
    expect(registered.get(csv.Recognise.description)).toBeTypeOf('function')
  })
})
