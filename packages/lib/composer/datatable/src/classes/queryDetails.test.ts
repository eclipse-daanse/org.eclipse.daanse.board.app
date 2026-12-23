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

import { describe, expect, it, vi } from 'vitest'
import { DataTableComposer } from './index'

/* The statements behind a composed result are those of the sources it reads from. */

function describing(statement: string) {
  let current = [{ language: 'MDX', statement, explicit: [] }]
  const listeners = new Set<() => void>()
  return {
    getData: async () => null,
    subscribe() {},
    queryLanguages: () => ['MDX'],
    queryDetails: () => current,
    onQueryDetails: (listener: () => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    ran(next: string) {
      current = [{ language: 'MDX', statement: next, explicit: [] }]
      listeners.forEach(listener => listener())
    },
  }
}

function composed(sources: Record<string, unknown>) {
  const composer = new DataTableComposer({ getDatasource: (id: string) => sources[id] } as any)
  composer.init({ uid: 'c', name: 'c', type: 'composer', connectedDatasources: Object.keys(sources) } as any)
  return composer
}

describe('DataTableComposer query details', () => {
  it('are those of the sources it reads from', () => {
    const plain = { getData: async () => null, subscribe() {} }
    const composer = composed({ a: describing('SELECT 1'), b: plain })
    expect(composer.queryDetails().map(d => d.statement)).toEqual(['SELECT 1'])
    expect(composer.queryLanguages()).toEqual(['MDX'])
    expect(composed({ b: plain }).queryLanguages()).toEqual([])
  })

  it('change when a source runs again, until the listener stops', () => {
    const source = describing('SELECT 1')
    const composer = composed({ a: source })
    const listener = vi.fn()
    const stop = composer.onQueryDetails(listener)
    source.ran('SELECT 2')
    expect(composer.queryDetails()[0]!.statement).toBe('SELECT 2')
    stop()
    source.ran('SELECT 3')
    expect(listener).toHaveBeenCalledTimes(1)
  })
})
