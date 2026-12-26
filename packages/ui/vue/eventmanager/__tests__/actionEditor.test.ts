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
 * An action provider that brings its own editor (#1617).
 *
 * Built on the real registry and manager: the editor only fills in what a
 * rule stores, so what counts is the rule the manager holds and runs.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineAsyncComponent, defineComponent, h, type Component } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { EVENT_MANAGER, EVENT_REGISTRY, EVENT_ACTIONS_REGISTRY, type ActionCall } from 'org.eclipse.daanse.board.app.lib.api.events'
import { EventActionsRegistry, EventManager, type EventActionMapping } from 'org.eclipse.daanse.board.app.lib.events'
import { identifier as PAGE_REGISTRY } from 'org.eclipse.daanse.board.app.lib.api.page'
import EventManagerUI from '../src/components/EventManagerUI.vue'
import { ActionArgument } from '../src/index'

vi.mock('org.eclipse.daanse.board.app.ui.vue.composables', async (importOriginal) => {
  const actual = (await importOriginal()) as any
  return { ...actual, useTranslation: () => ({ t: (key: string) => key }) }
})

const EDITOR = 'TestActionEditor'
const PAYLOAD = [{ name: 'region', type: 'string', optional: false }]

/** Chooses the operation in steps, and leaves one argument to the shared control. */
const Editor = defineComponent({
  props: ['targetId', 'payloadProperties', 'modelValue'],
  emits: ['update:modelValue', 'update:complete'],
  setup(props, { emit }) {
    if (!props.modelValue.actionName) emit('update:complete', false)
    const choose = (call: ActionCall) => {
      emit('update:modelValue', call)
      emit('update:complete', true)
    }
    return () =>
      h('div', { class: 'own-editor' }, [
        h('span', { class: 'own-editor__call' }, JSON.stringify(props.modelValue.actionArgs)),
        h('button', {
          class: 'own-editor__off',
          onClick: () => choose({ actionName: 'switch/off', actionArgs: ['lamp-*'], payloadMapping: [] }),
        }),
        h('button', { class: 'own-editor__throw', onClick: () => { throw new Error('in a handler') } }),
        h(ActionArgument, {
          modelValue: props.modelValue,
          parameter: { name: 'zone', type: 'string' },
          index: 1,
          'onUpdate:modelValue': (call: ActionCall) => emit('update:modelValue', call),
        }),
      ])
  },
})

const stored = (): EventActionMapping => ({
  id: 'rule-1',
  context: 'widget',
  eventType: 'DataTableWidget:row_click',
  conditions: [],
  actions: [{
    targetContext: 'datasource',
    targetContextId: 'ds-1',
    actionName: 'switch/off',
    actionArgs: ['lamp-7'],
    payloadMapping: [{ payloadPath: 'region', argIndex: 1 }],
  }],
})

const mounted: Array<{ unmount(): void }> = []
afterEach(() => {
  mounted.splice(0).forEach((each) => each.unmount())
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

async function dialog({ editor, component, rule }: { editor?: string; component?: Component; rule?: EventActionMapping }) {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  const actions = new EventActionsRegistry()
  const execute = vi.fn()
  actions.registerActionProvider('datasource', {
    targets: () => [{ id: 'ds-1', label: 'Lamps' }, { id: 'ds-2', label: 'Blinds' }],
    actions: () => [{ name: 'switch/off', parameters: [{ name: 'instances', type: 'string' }, { name: 'zone', type: 'string' }] }],
    execute,
    ...(editor ? { editor } : {}),
  })
  actions.registerActionProvider('datasource', {
    targets: () => [{ id: 'plain', label: 'Plain' }],
    actions: () => [{ name: 'refresh', parameters: [] }],
    execute,
  })
  const manager = new EventManager(actions)
  if (rule) manager.registerMapping(rule)

  const wrapper = mount(EventManagerUI, {
    attachTo: document.body,
    global: {
      provide: {
        [EVENT_MANAGER as unknown as symbol]: manager,
        [EVENT_REGISTRY as unknown as symbol]: {
          getAllEvents: () => [{ name: 'Row Clicked', type: 'DataTableWidget:row_click', description: '' }],
          extractPayloadPropertiesForEvent: () => PAYLOAD,
        },
        [EVENT_ACTIONS_REGISTRY as unknown as symbol]: actions,
        [PAGE_REGISTRY as unknown as symbol]: { getAllPageIds: () => ['p1'], getPages: () => [] },
        /* As the shell hands a service to the app: under its id. */
        ...(component ? { [EDITOR]: component } : {}),
      },
    },
  })
  mounted.push(wrapper)
  await flushPromises()
  const vm = wrapper.vm as any
  if (rule) {
    vm.editMapping(vm.mappings[0])
  } else {
    vm.newMapping.eventType = 'DataTableWidget:row_click'
    vm.newMapping.actions[0].targetContext = 'datasource'
    vm.newMapping.actions[0].targetContextId = 'ds-1'
    vm.showAddDialog = true
  }
  await flushPromises()
  return { wrapper, vm, manager, execute }
}

const own = () => document.querySelector('.own-editor')
const params = () => document.querySelectorAll('.params .param').length
const actionSelect = (wrapper: any) =>
  wrapper.findAllComponents({ name: 'DSelect' }).some((each: any) => each.props('label') === 'Rule.action')
const save = () =>
  [...document.querySelectorAll('button')].find((each) =>
    ['common:Action.save', 'common:Action.create'].includes(each.textContent?.trim() ?? ''))!
const click = async (selector: string) => {
  document.querySelector<HTMLElement>(selector)!.click()
  await flushPromises()
}

describe('a provider with an editor of its own', () => {
  it('has it rendered in place of the list, and the rule stores what it emits', async () => {
    const { wrapper, manager, execute } = await dialog({ editor: EDITOR, component: Editor })
    expect(own()).not.toBeNull()
    expect(actionSelect(wrapper)).toBe(false)
    expect(params()).toBe(0)
    const given = wrapper.findComponent(Editor).props()
    expect(given.targetId).toBe('ds-1')
    expect(given.payloadProperties).toEqual(PAYLOAD)

    await click('.own-editor__off')
    ;(wrapper.findComponent(ActionArgument).vm as any).setPath('region')
    await flushPromises()
    save().click()

    expect(manager.getAllMappings()[0].actions).toEqual([{
      targetContext: 'datasource',
      targetContextId: 'ds-1',
      actionName: 'switch/off',
      actionArgs: ['lamp-*'],
      payloadMapping: [{ payloadPath: 'region', argIndex: 1 }],
    }])
    await manager.handleEvent('widget', 'DataTableWidget:row_click', { region: 'north' })
    expect(execute).toHaveBeenCalledWith('ds-1', 'switch/off', ['lamp-*', 'north'])
  })

  it('opens an existing rule with its values', async () => {
    const { wrapper } = await dialog({ editor: EDITOR, component: Editor, rule: stored() })
    expect(wrapper.findComponent(Editor).props('modelValue')).toMatchObject({
      actionName: 'switch/off',
      actionArgs: ['lamp-7'],
      payloadMapping: [{ payloadPath: 'region', argIndex: 1 }],
    })
  })

  it('gives the shared argument control the fields of the event', async () => {
    const { wrapper } = await dialog({ editor: EDITOR, component: Editor, rule: stored() })
    const select = wrapper.findComponent(ActionArgument).findComponent({ name: 'DSelect' })
    expect(select.props('options')).toEqual([{ text: 'region: string', value: 'region' }])
    expect(document.querySelector('.own-editor .param__result')?.textContent).toContain('Rule.resultSample')
  })

  it('holds back saving while its input is incomplete', async () => {
    const { vm } = await dialog({ editor: EDITOR, component: Editor })
    expect(save().disabled).toBe(true)

    /* What it said is about its own target. */
    vm.newMapping.actions[0].targetContextId = 'plain'
    await flushPromises()
    expect(save().disabled).toBe(false)

    vm.newMapping.actions[0].targetContextId = 'ds-1'
    await flushPromises()
    expect(save().disabled).toBe(true)
    await click('.own-editor__off')
    expect(save().disabled).toBe(false)
  })

  it('still holds it back when another action is the open one', async () => {
    const { vm } = await dialog({ editor: EDITOR, component: Editor })
    vm.addAction()
    await flushPromises()
    expect(own()).toBeNull()
    expect(save().disabled).toBe(true)

    vm.removeAction(0)
    await flushPromises()
    expect(save().disabled).toBe(false)
  })

  it('counts as complete again when it is opened anew and says nothing', async () => {
    const { wrapper, vm } = await dialog({ editor: EDITOR, component: Editor, rule: stored() })
    wrapper.findComponent(Editor).vm.$emit('update:complete', false)
    vm.addAction()
    await flushPromises()
    expect(save().disabled).toBe(true)

    vm.selectAction(0)
    await flushPromises()
    expect(own()).not.toBeNull()
    expect(save().disabled).toBe(false)
  })

  it('stays when one of its event handlers throws', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { wrapper } = await dialog({ editor: EDITOR, component: Editor, rule: stored() })
    const seen = vi.fn()
    wrapper.vm.$.appContext.config.errorHandler = seen
    await click('.own-editor__throw')
    expect(seen).toHaveBeenCalled()
    expect(own()).not.toBeNull()
    warned.mockRestore()
  })
})

describe('the list', () => {
  const failing = {
    'fails in setup': defineComponent({ setup() { throw new Error('setup') } }),
    'fails while rendering': defineComponent({ render() { throw new Error('render') } }),
    'cannot be loaded': defineAsyncComponent(() => Promise.reject(new Error('load'))),
    'is not there': undefined,
  }
  it.each(Object.entries(failing))('appears when the editor %s, and the rule can still be edited', async (_, component) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { wrapper, manager } = await dialog({ editor: EDITOR, component, rule: stored() })
    expect(actionSelect(wrapper)).toBe(true)
    expect(params()).toBe(2)

    ;(wrapper.findComponent(ActionArgument).vm as any).setManual('lamp-8')
    await flushPromises()
    expect(save().disabled).toBe(false)
    save().click()
    expect(manager.getAllMappings()[0].actions![0]).toMatchObject({ actionName: 'switch/off', actionArgs: ['lamp-8'] })
  })

  it('is what a provider without an editor gets', async () => {
    const { wrapper } = await dialog({ component: Editor, rule: stored() })
    expect(own()).toBeNull()
    expect(actionSelect(wrapper)).toBe(true)
    expect(params()).toBe(2)
  })
})

describe('the shared argument control', () => {
  async function control(modelValue: ActionCall, type = 'number') {
    const wrapper = mount(ActionArgument, {
      props: {
        modelValue,
        parameter: { name: 'level', type },
        index: 1,
        'onUpdate:modelValue': (call: ActionCall) => wrapper.setProps({ modelValue: call }),
      },
    })
    mounted.push(wrapper)
    await flushPromises()
    return { wrapper, vm: wrapper.vm as any, call: () => wrapper.props('modelValue') as ActionCall }
  }

  it('changes its own argument and leaves the others', async () => {
    const mapping = { payloadPath: 'a', argIndex: 0 }
    const { vm, call } = await control({ actionName: 'dim', actionArgs: [undefined, 3, 'x'], payloadMapping: [mapping] })
    expect(vm.source).toBe('manual')
    vm.setSource('payload')
    await flushPromises()
    vm.setPath('b')
    await flushPromises()
    expect(call()).toEqual({ actionName: 'dim', actionArgs: [undefined, undefined, 'x'], payloadMapping: [mapping, { payloadPath: 'b', argIndex: 1 }] })
  })

  it('keeps a number as it is being typed', async () => {
    const { vm, call } = await control({ actionName: 'dim' })
    vm.setManual('1.')
    await flushPromises()
    expect(call().actionArgs).toEqual([undefined, 1])
    expect(vm.manualValue).toBe('1.')
  })

  it.each([[0, 'number', '0'], [false, 'boolean', 'false']])('shows a stored %s', async (value, type, shown) => {
    const { vm } = await control({ actionName: 'dim', actionArgs: [undefined, value] }, type)
    expect(vm.source).toBe('manual')
    expect(vm.manualValue).toBe(shown)
  })

  it('takes an argument stored as null for one that is not set', async () => {
    const { vm } = await control({ actionName: 'dim', actionArgs: [null, null] })
    expect(vm.source).toBe('payload')
  })
})
