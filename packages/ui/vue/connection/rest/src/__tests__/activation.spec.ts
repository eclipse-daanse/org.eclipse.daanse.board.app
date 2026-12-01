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

import { describe, it, expect, beforeEach } from 'vitest'
import { activate, deactivate } from '../index'

/*
 * What the bundle puts into the registry, and takes out again. An
 * identifier the type declares without a component behind it resolves to
 * nothing, and nothing says so - the dialog or the tab is simply empty.
 */
function registry() {
  const registered = new Map<string, unknown>()
  const types = new Map<string, any>()

  const repository = {
    registerConnectionType: (name: string, identifiers: any) => types.set(name, identifiers),
    unregisterConnectionType: (name: string) => types.delete(name),
  }

  const services = {
    register: (id: string, value: unknown) => registered.set(id, value),
    unregister: (id: string) => registered.delete(id),
    getRequired: () => repository,
  }

  return { services, registered, types }
}

describe('the rest connection type', () => {
  let held: ReturnType<typeof registry>

  beforeEach(() => {
    held = registry()
  })

  it('brings its own create form, which checks the address (#1447)', () => {
    activate({ services: held.services } as never)

    const create = held.types.get('rest')?.Create as symbol | undefined
    expect(create).toBeDefined()
    expect(held.registered.get(create!.description!)).toBeTruthy()
  })

  it('offers a preview, so a rest connection opens on what it answers (#1161)', () => {
    activate({ services: held.services } as never)

    const preview = held.types.get('rest')?.Preview as symbol | undefined
    expect(preview).toBeDefined()
    expect(held.registered.get(preview!.description!)).toBeTruthy()
  })

  it('registers a component for every identifier it declares', () => {
    activate({ services: held.services } as never)

    const identifiers = held.types.get('rest')
    for (const key of ['Settings', 'Create', 'Preview', 'FromUrl']) {
      const symbol = identifiers[key] as symbol | undefined
      if (!symbol) continue
      expect(held.registered.get(symbol.description!), key).toBeTruthy()
    }
  })

  it('takes every one of them out again', () => {
    activate({ services: held.services } as never)
    deactivate({ services: held.services } as never)

    expect(held.registered.size).toBe(0)
    expect(held.types.has('rest')).toBe(false)
  })
})
