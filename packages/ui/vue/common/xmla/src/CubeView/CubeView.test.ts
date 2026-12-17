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
import { mount } from '@vue/test-utils'
import CubeView from './CubeView.vue'
import { textbook } from './testing'
import english from '../i18n/en.json'

const i18n = {
  language: 'en',
  t(key: string) {
    const path = key.includes(':') ? key.split(':', 2)[1]! : key
    const text = path.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], english)
    return typeof text === 'string' ? text : key
  },
}

function mountCube(props: Record<string, unknown> = {}) {
  return mount(CubeView, { props: { cellset: textbook, ...props }, global: { provide: { i18n } } })
}

/* The texts of the front face's cells, row by row. */
const front = (wrapper: ReturnType<typeof mountCube>) =>
  wrapper.findAll('.cube__cell').map(cell => cell.findAll('text').map(t => t.text()))

const captions = (wrapper: ReturnType<typeof mountCube>, selector: string) =>
  wrapper.findAll(selector).map(c => c.find('title').text())

describe('the cube view', () => {
  it('shows every measure in every cell of the front face', () => {
    const wrapper = mountCube()
    // Q1 · Eastern · rail, then Q2 · Eastern · rail
    expect(front(wrapper).slice(0, 2)).toEqual([
      ['#0', '#1'],
      ['#10', '#11'],
    ])
  })

  it('lays the edges out as the query had them, and titles them', () => {
    const wrapper = mountCube()
    const titles = wrapper.findAll('.cube__title').map(t => t.text())
    expect(titles).toEqual(['Source', 'Time', 'Route'])
    expect(captions(wrapper, '.cube__caption--layer')).toEqual(['rail', 'air'])
  })

  it('hides a measure from the cells when its legend entry is pressed', async () => {
    const wrapper = mountCube()
    await wrapper.findAll('.cube__measure')[1]!.trigger('click')
    expect(front(wrapper)[0]).toEqual(['#0'])
    expect(wrapper.emitted('update:hiddenMeasures')?.[0]).toEqual([['[Measures].[Last]']])
  })

  it('brings a layer to the front when its caption is clicked', async () => {
    const wrapper = mountCube()
    await wrapper.findAll('.cube__caption--layer')[1]!.trigger('click')
    expect(front(wrapper)[0]).toEqual(['#1000', '#1001'])
    // Peeled: only the layers from it on are drawn.
    expect(captions(wrapper, '.cube__caption--layer')).toEqual(['air'])
  })

  it('says which members and values a clicked cell stands for', async () => {
    const wrapper = mountCube()
    await wrapper.findAll('.cube__cell')[5]!.trigger('click') // Q2 · Asia
    const [event] = wrapper.emitted('cell')![0] as any[]
    expect(event.members).toEqual({ '[Time]': '[Time].[Q2]', '[Source]': '[Source].[Asia]', '[Route]': '[Route].[rail]' })
    expect(event.values['[Measures].[Packages]']).toEqual({ value: 210, formatted: '#210' })
    expect(event.values['[Measures].[Last]']).toEqual({ value: 211, formatted: '#211' })
  })

  it('picks out a row across the faces it runs over', async () => {
    const wrapper = mountCube()
    const rows = wrapper.findAll('.cube__caption:not(.cube__caption--layer)')
    await rows[1]!.trigger('click') // Africa
    expect(wrapper.find('.cube__caption--on').find('title').text()).toBe('Africa')
  })

  it('turns, and hands the new layout to whoever keeps it', async () => {
    const wrapper = mountCube()
    const turn = wrapper.findAll('button').find(b => b.text().includes('Turn'))!
    await turn.trigger('click')
    expect(wrapper.emitted('update:layout')?.[0]?.[0]).toMatchObject({ x: '[Route]', y: '[Time]', z: '[Source]' })
  })

  it('starts from a stored layout', () => {
    const wrapper = mountCube({ layout: { x: '[Source]', y: '[Time]', z: '[Route]' } })
    expect(wrapper.findAll('.cube__title').map(t => t.text())).toEqual(['Time', 'Source', 'Route'])
  })

  it('says so when there is nothing to draw', () => {
    expect(mountCube({ cellset: null }).text()).toContain('There is no answer to draw.')
  })
})
