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

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/*
 * Only needed when the finder's plugin is installed into a real app, which
 * the stand-in App here never does - and its CommonJS entry does not load
 * under Vitest at all.
 */
vi.mock('mount-vue-component', () => ({ mount: () => ({ vNode: {} }) }))
import { DefaultServiceRegistry } from '@eclipse-daanse/tsm'
import type { ActivationContext } from 'org.eclipse.daanse.board.app.lib.core'
import { WORKSPACE, type Workspace } from 'org.eclipse.daanse.board.app.lib.model.workspace'
import * as workspaceModule from 'org.eclipse.daanse.board.app.lib.model.workspace'
import * as connectionModule from 'org.eclipse.daanse.board.app.lib.repository.connection'
import * as datasourceModule from 'org.eclipse.daanse.board.app.lib.repository.datasource'
import * as endpointFinder from 'org.eclipse.daanse.board.app.ui.vue.plugins.endpointfinder'
import {
  CONNECTION_REPOSITORY,
  type ConnectionRepository,
} from 'org.eclipse.daanse.board.app.lib.api.connection'
import {
  DATASOURCE_REPOSITORY,
  type DatasourceRepository,
} from 'org.eclipse.daanse.board.app.lib.api.datasource'
import { addExampleData } from './exampleData'
import { guardBeforeUnload, startTracking, stopTracking } from './composables/unsavedChanges'

const quiet = { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} }

/**
 * The startup of a fresh origin, in the order the loader runs it.
 *
 * The workspace and the repositories first, then the shell: it starts
 * tracking the workspace, which it leaves empty (#1451). Everything that waits for the App
 * service - the endpoint finder among them - activates after that, so
 * whatever it does to the workspace happens while it is already tracked.
 */
async function startFresh() {
  const services = new DefaultServiceRegistry()
  const context = { services, log: quiet } as unknown as ActivationContext

  workspaceModule.activate(context)
  connectionModule.activate(context)
  datasourceModule.activate(context)

  /* What ui.vue.connection.rest registers; the live object is a stand-in. */
  services.register('RestConnectionFactory', (config: unknown) => ({ config }))
  const connections = services.getRequired<ConnectionRepository>(CONNECTION_REPOSITORY)
  connections.registerConnectionType('rest', {
    Connection: Symbol.for('RestConnectionFactory'),
    Settings: Symbol.for('RestConnectionSettings'),
  })
  const datasources = services.getRequired<DatasourceRepository>(DATASOURCE_REPOSITORY)

  /* The shell's part of it. */
  const changes = startTracking(services.getRequired<Workspace>(WORKSPACE))
  const target = new EventTarget()
  guardBeforeUnload(changes, target)
  services.register('App', { use: () => {} })

  /* What activates once the shell has published the App. */
  endpointFinder.activate(context)

  return { services, connections, datasources, changes, target }
}

function leaving(target: EventTarget): boolean {
  const event = new Event('beforeunload', { cancelable: true })
  target.dispatchEvent(event)
  return event.defaultPrevented
}

describe('a fresh start', () => {
  let started: Awaited<ReturnType<typeof startFresh>>

  beforeEach(async () => {
    started = await startFresh()
  })

  afterEach(() => stopTracking())

  it('lets the page go when nobody has changed anything', () => {
    expect(started.changes.dirty).toBe(false)
    expect(leaving(started.target)).toBe(false)
    /* Asked twice, the answer stays the same. */
    expect(leaving(started.target)).toBe(false)
  })

  /* It used to hold a test connection and source nobody had made (#1451). */
  it('holds no connection and no source', () => {
    expect(started.connections.getConnections()).toEqual([])
    expect(started.datasources.getDatasources()).toEqual([])
  })

  it('still gives the endpoint finder its live connection', () => {
    expect(
      started.connections.getConnection(endpointFinder.SPARQL_CONNECTION_ID),
    ).toBeDefined()
  })

  it('asks once something was changed, and not again once stored', () => {
    started.connections.createConnection('rest', { url: 'https://example.org/' })
    expect(leaving(started.target)).toBe(true)

    started.changes.markSaved()
    expect(leaving(started.target)).toBe(false)
  })
})

/*
 * The example is made when it is asked for, and named as one (#1451).
 */
describe('the example data', () => {
  let started: Awaited<ReturnType<typeof startFresh>>

  beforeEach(async () => {
    started = await startFresh()
  })

  afterEach(() => stopTracking())

  const names = { connection: 'Example: JSONPlaceholder', source: 'Example: posts' }

  it('is a connection and a source reading through it, under the names it is given', () => {
    const uid = addExampleData(started.connections, started.datasources, names)

    const [connection] = started.connections.getConnections()
    expect(started.connections.getConnections()).toHaveLength(1)
    expect(connection.name).toBe(names.connection)
    expect(connection.type).toBe('rest')

    const workspace = started.services.getRequired<Workspace>(WORKSPACE)
    const [source] = workspace.datasources.toArray()
    expect(workspace.datasources.toArray()).toHaveLength(1)
    expect(source.uid).toBe(uid)
    expect(source.name).toBe(names.source)
    expect(source.connection).toBe(connection)
  })

  /* Asked for, and therefore the person's work: leaving asks first. */
  it('counts as a change to keep', () => {
    addExampleData(started.connections, started.datasources, names)
    expect(leaving(started.target)).toBe(true)
  })
})
