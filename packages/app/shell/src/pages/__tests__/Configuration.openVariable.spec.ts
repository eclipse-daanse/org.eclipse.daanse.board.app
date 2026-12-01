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

// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { TinyEmitter } from 'tiny-emitter'
import { routeLocationKey } from 'vue-router'
import { identifier as VARIABLE_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.variable'
import { CONSTANT_VARIABLE, ConstantVariable, ConstantVariableSymbol } from 'org.eclipse.daanse.board.app.lib.variables'
import { identifier as WORKSPACE_KEY, WORKSPACE, WorkspaceImpl } from 'org.eclipse.daanse.board.app.lib.model.workspace'
import { VariableRepository } from 'org.eclipse.daanse.board.app.lib.repository.variable'
import Configuration from '../Configuration.vue'

/*
 * A data source's parameter that is a variable links to that variable
 * (#1501): the variables screen opens with it in the editor.
 */
function variablesScreen(query: Record<string, string>, route = reactive({ query: {} as Record<string, string> })) {
  const bus = new TinyEmitter()
  const workspace = new WorkspaceImpl()
  const services = new Map<string, unknown>([
    ['TINY_EMITTER', bus],
    [WORKSPACE, workspace],
    [
      CONSTANT_VARIABLE,
      (name: string, config: any) => {
        const variable = new ConstantVariable()
        variable.init(name, config)
        return variable
      },
    ],
  ])
  const variables = new VariableRepository({
    getRequired: <T,>(id: string) => services.get(id) as T,
  } as any)
  variables.registerVariableType(CONSTANT_VARIABLE, { Variable: ConstantVariableSymbol, Settings: undefined })
  variables.registerVariable('station', CONSTANT_VARIABLE, { value: 'Jena', scope: 'global' })
  variables.registerVariable('latitude', CONSTANT_VARIABLE, { value: '50.93', scope: 'global' })
  const uid = workspace.variables.toArray()[1].uid as string

  route.query = query.variable === 'uid' ? { variable: uid } : query
  const wrapper = mount(Configuration, {
    attachTo: document.body,
    global: {
      provide: {
        [VARIABLE_REPOSITORY as symbol]: variables,
        [WORKSPACE_KEY as symbol]: workspace,
        [Symbol.for('TINY_EMITTER') as symbol]: bus,
        [routeLocationKey as symbol]: route,
      },
    },
  })
  return { wrapper, route, uid }
}

const nameField = () =>
  Array.from(document.querySelectorAll<HTMLInputElement>('input')).map((each) => each.value)

describe('the variables screen, opened on one variable', () => {
  it('opens the editor on the variable the address names', async () => {
    const { wrapper } = variablesScreen({ variable: 'uid' })
    await flushPromises()

    expect(nameField()).toContain('latitude')
    wrapper.unmount()
  })

  it('opens the editor when a link names a variable while the screen is open', async () => {
    const { wrapper, route, uid } = variablesScreen({})
    await flushPromises()
    expect(nameField()).not.toContain('latitude')

    route.query = { variable: uid }
    await flushPromises()

    expect(nameField()).toContain('latitude')
    wrapper.unmount()
  })

  it('opens no editor for a variable that is not there', async () => {
    const { wrapper } = variablesScreen({ variable: 'gone' })
    await flushPromises()

    expect(nameField()).not.toContain('latitude')
    wrapper.unmount()
  })
})
