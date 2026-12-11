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
import { ref, shallowRef } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import workbenchEnglish from '../i18n/en.json'
import PerspectiveBar from './PerspectiveBar.vue'
import { WORKBENCH } from '../state/workbench'
import { cubeOptions, perspectiveContext } from '../state/perspectives'

const CUBES = [
  { CUBE_NAME: 'Adventure Works', CUBE_CAPTION: 'Adventure Works', BASE_CUBE_NAME: '' },
  { CUBE_NAME: 'Channel Sales', CUBE_CAPTION: 'Channel Sales', BASE_CUBE_NAME: 'Adventure Works' },
  { CUBE_NAME: 'Finance', CUBE_CAPTION: 'Finance', BASE_CUBE_NAME: 'Adventure Works' },
  { CUBE_NAME: 'Mined Customers', CUBE_CAPTION: 'Mined Customers', BASE_CUBE_NAME: '' },
]

/* The texts, without i18next: a key in, the English text out. */
const i18n = {
  language: 'en',
  t(key: string, options: Record<string, unknown> = {}) {
    const path = key.replace(/^workbench:/, '')
    const find = (p: string) => p.split('.').reduce<any>((node, part) => node?.[part], workbenchEnglish)
    const plural = options.count === undefined ? path : `${path}_${options.count === 1 ? 'one' : 'other'}`
    const text = find(plural) ?? find(path)
    return typeof text === 'string' ? text.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(options[n] ?? '')) : key
  },
}

function mountBar(cube: string) {
  const workbench = {
    cubes: shallowRef(CUBES),
    cube: ref(cube),
    catalog: ref('Adventure Works DW'),
    useCube: async (name: string) => void (workbench.cube.value = name),
  }
  const bar = mount(PerspectiveBar, { global: { provide: { i18n, [WORKBENCH as symbol]: workbench } } })
  return { bar, workbench }
}

describe('perspectives', () => {
  it('knows a perspective, its cube and its siblings', () => {
    const context = perspectiveContext(CUBES, 'Finance')
    expect(context.base?.name).toBe('Adventure Works')
    expect(context.perspectives.map(p => p.name)).toEqual(['Channel Sales', 'Finance'])
    const plain = perspectiveContext(CUBES, 'Mined Customers')
    expect(plain.base).toBeUndefined()
    expect(plain.perspectives).toEqual([])
  })

  it('offers cubes first and perspectives under the name of their cube', () => {
    const options = cubeOptions(CUBES, 'Cubes', cube => `Perspectives of ${cube}`)
    expect(options.map(o => `${o.group} / ${o.name}`)).toEqual([
      'Cubes / Adventure Works',
      'Cubes / Mined Customers',
      'Perspectives of Adventure Works / Channel Sales',
      'Perspectives of Adventure Works / Finance',
    ])
  })

  it('goes from a perspective to its cube and back', async () => {
    const { bar, workbench } = mountBar('Finance')
    expect(bar.text()).toContain('A perspective of')

    await bar.find('button').trigger('click')
    await flushPromises()
    expect(workbench.cube.value).toBe('Adventure Works')
    expect(bar.text()).toContain('2 perspectives:')

    const back = bar.find('button')
    expect(back.text()).toContain('Finance')
    await back.trigger('click')
    await flushPromises()
    expect(workbench.cube.value).toBe('Finance')
  })

  it('opens a perspective of the cube in use', async () => {
    const { bar, workbench } = mountBar('Adventure Works')
    await bar.find('select').setValue('Channel Sales')
    await flushPromises()
    expect(workbench.cube.value).toBe('Channel Sales')
  })

  it('shows nothing for a cube without perspectives', () => {
    expect(mountBar('Mined Customers').bar.html()).not.toContain('perspectives')
  })
})
