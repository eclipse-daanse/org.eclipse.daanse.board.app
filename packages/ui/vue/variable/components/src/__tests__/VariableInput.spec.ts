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
import { describe, it, expect } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { h, markRaw } from 'vue'
import { TinyEmitter } from 'tiny-emitter'
import { identifier as VARIABLE_REPOSITORY } from 'org.eclipse.daanse.board.app.lib.api.variable'
import {
  CONSTANT_VARIABLE,
  ConstantVariable,
  ConstantVariableSymbol,
  VariableWrapper,
} from 'org.eclipse.daanse.board.app.lib.variables'
import { identifier as WORKSPACE_KEY, WORKSPACE, WorkspaceImpl } from 'org.eclipse.daanse.board.app.lib.model.workspace'
import { VariableRepository } from 'org.eclipse.daanse.board.app.lib.repository.variable'
import VariableInput from '../VariableInput.vue'

/*
 * VariableInput is the VariableWrapper's adapter onto VariableBinding
 * (#1508): what is chosen in the list is set on the wrapper, what is typed
 * is written into it. Against the real repository and wrapper.
 */
function repository(existing: Record<string, string>) {
  const bus = new TinyEmitter()
  const workspace = new WorkspaceImpl()
  const services = new Map<string, unknown>([
    ['TINY_EMITTER', bus],
    [WORKSPACE, workspace],
    [
      CONSTANT_VARIABLE,
      (name: string, config: any) => {
        const variable = new ConstantVariable()
        variable.eventBus = bus
        variable.init(name, config)
        return variable
      },
    ],
  ])
  const variables = new VariableRepository({ getRequired: <T,>(id: string) => services.get(id) as T } as any)
  variables.registerVariableType(CONSTANT_VARIABLE, { Variable: ConstantVariableSymbol, Settings: undefined })
  for (const [name, value] of Object.entries(existing)) {
    variables.registerVariable(name, CONSTANT_VARIABLE, { value, scope: 'global' })
  }
  board.set(variables, { bus, workspace })
  return variables
}
const board = new WeakMap<object, { bus: TinyEmitter; workspace: WorkspaceImpl }>()

function inputFor(wrapper: VariableWrapper<string>, variables: VariableRepository) {
  /*
   * Raw: mount() makes its props reactive, and an EObject in reactive()
   * loses its identity (CLAUDE.md).
   */
  return mount(VariableInput, {
    props: { modelValue: markRaw(wrapper) },
    slots: {
      default: ({ value, change }: { value: string; change: (given: unknown) => void }) =>
        h('input', { class: 'own', value, onInput: change }),
    },
    global: {
      provide: {
        [VARIABLE_REPOSITORY as symbol]: variables,
        [WORKSPACE_KEY as symbol]: board.get(variables)!.workspace,
        [Symbol.for('TINY_EMITTER') as symbol]: board.get(variables)!.bus,
      },
    },
  })
}

describe('VariableInput', () => {
  it('sets a chosen variable on the wrapper, listing each with its value', async () => {
    const variables = repository({ city: 'Jena', count: '3' })
    const held = new VariableWrapper<string>('typed')
    const input = inputFor(held, variables)

    await input.find('.toggle').trigger('click')
    await flushPromises()
    const select = input.find('select')
    const options = select.findAll('option').map((each) => each.text())
    expect(options).toContain('city (Jena)')
    expect(options).toContain('count (3)')
    /* Offered only where the caller can make one - not here. */
    expect(options).not.toContain('Input.fromValue')

    const city = select.findAll('option').find((each) => each.text() === 'city (Jena)')!
    await select.setValue((city.element as HTMLOptionElement).value)
    await flushPromises()

    expect(held.isSet).toBe(true)
    expect(held.variable).toBe('city')
    expect(held.value).toBe('Jena')
  })

  it('opens on the list where the wrapper is bound', async () => {
    const variables = repository({ city: 'Jena' })
    const held = new VariableWrapper<string>()
    held.setTo(variables.getVariable('city'))
    const input = inputFor(held, variables)
    await flushPromises()

    const select = input.find('select').element as HTMLSelectElement
    expect(select.selectedOptions[0]?.text).toBe('city (Jena)')
    expect(input.find('.toggle').attributes('aria-pressed')).toBe('true')
  })

  it('writes a typed value into the wrapper', async () => {
    const variables = repository({})
    const held = new VariableWrapper<string>('old')
    const input = inputFor(held, variables)

    await input.find('input.own').setValue('new')

    expect(held.value).toBe('new')
    expect(held.isSet).toBe(false)
  })

  it('says "choose variable" while none is chosen', async () => {
    const variables = repository({ city: 'Jena' })
    const input = inputFor(new VariableWrapper<string>('typed'), variables)

    await input.find('.toggle').trigger('click')
    await flushPromises()

    const select = input.find('select').element as HTMLSelectElement
    expect(select.selectedOptions[0]?.text).toBe('Input.choose')
  })

  it('follows a value written to a variable, and a variable renamed, without being looked at', async () => {
    const variables = repository({ city: 'Jena' })
    const held = new VariableWrapper<string>()
    held.setTo(variables.getVariable('city'))
    const input = inputFor(held, variables)
    await flushPromises()
    const shown = () => input.findAll('option').map((each) => each.text())

    variables.getVariable('city').value = 'Weimar'
    await flushPromises()
    expect(shown()).toContain('city (Weimar)')

    variables.renameVariable('town', 'city')
    await flushPromises()
    expect(shown()).toContain('town (Weimar)')
    expect(shown()).not.toContain('city (Weimar)')
  })
})
