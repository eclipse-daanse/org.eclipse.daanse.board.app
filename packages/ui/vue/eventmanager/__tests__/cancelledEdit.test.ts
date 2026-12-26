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
 * ********************************************************************/

// @vitest-environment jsdom

/**
 * A rule is changed by saving it, not by typing into the dialog (#1618).
 *
 * The manager hands out the rules it runs. Built on the real manager, so a
 * dialog that wrote into one of them would show in what the rule does.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { EVENT_MANAGER, EVENT_REGISTRY, EVENT_ACTIONS_REGISTRY } from 'org.eclipse.daanse.board.app.lib.api.events'
import { Comperator, Condition, EventActionsRegistry, EventManager, type EventActionMapping } from 'org.eclipse.daanse.board.app.lib.events'
import { identifier as PAGE_REGISTRY } from 'org.eclipse.daanse.board.app.lib.api.page'
import EventManagerUI from '../src/components/EventManagerUI.vue'

vi.mock('org.eclipse.daanse.board.app.ui.vue.composables', async (importOriginal) => {
  const actual = (await importOriginal()) as any
  return { ...actual, useTranslation: () => ({ t: (key: string) => key }) }
})

const rule = (): EventActionMapping => ({
  id: 'rule-1',
  context: 'widget',
  eventType: 'DataTableWidget:row_click',
  conditions: [Object.assign(new Condition(), { prop: 'region', comperator: Comperator.eq, value: 'north' })],
  actions: [{
    targetContext: 'datasource',
    targetContextId: 'ds-1',
    actionName: 'filterBy',
    actionArgs: ['region'],
    payloadMapping: [{ payloadPath: 'region', argIndex: 1 }],
  }],
})

const mounted: Array<{ unmount(): void }> = []
afterEach(() => {
  mounted.splice(0).forEach((each) => each.unmount())
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

async function editing() {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  const actions = new EventActionsRegistry()
  const execute = vi.fn()
  actions.registerActionProvider('datasource', {
    targets: () => [{ id: 'ds-1' }, { id: 'ds-2' }],
    actions: () => ['filterBy', 'sortBy'].map((name) => ({
      name,
      parameters: [{ name: 'column', type: 'string' }, { name: 'value', type: 'any' }],
    })),
    execute,
  })
  const manager = new EventManager(actions)
  manager.registerMapping(rule())
  const wrapper = mount(EventManagerUI, {
    attachTo: document.body,
    global: {
      provide: {
        [EVENT_MANAGER as unknown as symbol]: manager,
        [EVENT_REGISTRY as unknown as symbol]: {
          getAllEvents: () => [{ name: 'Row Clicked', type: 'DataTableWidget:row_click', description: '' }],
          extractPayloadPropertiesForEvent: () => [{ name: 'region', type: 'string', optional: false }],
        },
        [EVENT_ACTIONS_REGISTRY as unknown as symbol]: actions,
        [PAGE_REGISTRY as unknown as symbol]: { getAllPageIds: () => ['p1'], getPages: () => [] },
      },
    },
  })
  mounted.push(wrapper)
  await flushPromises()
  const vm = wrapper.vm as any
  vm.editMapping(vm.mappings[0])
  await flushPromises()

  const [action] = vm.newMapping.actions
  action.targetContextId = 'ds-2'
  action.actionName = 'sortBy'
  action.actionArgs[0] = 'name'
  action.payloadMapping[0].expression = 'value.toUpperCase()'
  vm.newMapping.conditions[0].value = 'south'
  vm.addCondition()
  await flushPromises()

  const button = (label: string) =>
    [...document.querySelectorAll('button')].find((each) => each.textContent?.trim() === label)!
  return { manager, execute, button }
}

const fire = (manager: EventManager, region: string) =>
  manager.handleEvent('widget', 'DataTableWidget:row_click', { region })

describe('a rule opened in the dialog', () => {
  const waysOut: [string, (button: (label: string) => HTMLElement) => void][] = [
    ['the button', (button) => button('common:Action.cancel').click()],
    ['Escape', () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))],
    ['a click on the scrim', () => document.querySelector<HTMLElement>('.scrim')!.click()],
  ]
  it.each(waysOut)('runs as before once the edit is cancelled by %s', async (_, leave) => {
    const { manager, execute, button } = await editing()
    leave(button)
    await flushPromises()

    expect(document.querySelector('.scrim')).toBeNull()
    expect(manager.getAllMappings()).toEqual([rule()])
    await fire(manager, 'north')
    expect(execute).toHaveBeenCalledWith('ds-1', 'filterBy', ['region', 'north'])
  })

  it('runs as edited once it is saved', async () => {
    const { manager, execute, button } = await editing()
    button('common:Action.save').click()
    await flushPromises()

    const [saved] = manager.getAllMappings()
    expect(saved.id).toBe('rule-1')
    expect(saved.conditions).toHaveLength(2)
    saved.conditions!.pop()
    await fire(manager, 'south')
    expect(execute).toHaveBeenCalledWith('ds-2', 'sortBy', ['name', 'SOUTH'])
  })
})
