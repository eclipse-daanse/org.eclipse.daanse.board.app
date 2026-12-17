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
import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { PALETTES, formatPalette, parsePalette, reloadOwnColors, useOwnColors } from './colors'
import DColorInput from './DColorInput.vue'
import DPaletteInput from './DPaletteInput.vue'

beforeEach(() => {
  localStorage.clear()
  reloadOwnColors()
})

describe('parsePalette', () => {
  it('splits on commas, semicolons and spaces, but not inside parentheses', () => {
    expect(parsePalette('#111, #222;#333 red')).toEqual(['#111', '#222', '#333', 'red'])
    expect(parsePalette('rgba(0, 0, 0, 0.5), hsl(10 20% 30%)')).toEqual(['rgba(0, 0, 0, 0.5)', 'hsl(10 20% 30%)'])
    expect(parsePalette('')).toEqual([])
    expect(parsePalette(undefined)).toEqual([])
    expect(parsePalette(formatPalette(PALETTES[0]!.colors))).toEqual([...PALETTES[0]!.colors])
  })
})

describe('the own colours', () => {
  it('are one list for every field, kept in the browser', () => {
    const one = useOwnColors()
    one.add('#ABCDEF')
    one.add('#abcdef')
    expect(useOwnColors().colors.value).toEqual(['#ABCDEF'])

    reloadOwnColors()
    expect(useOwnColors().colors.value).toEqual(['#ABCDEF'])

    one.remove('#abcdef')
    reloadOwnColors()
    expect(useOwnColors().colors.value).toEqual([])
  })
})

describe('DColorInput', () => {
  it('saves the colour it holds to the own colours, and picks one from a list', async () => {
    const wrapper: any = mount(DColorInput, { props: { modelValue: '#123456', 'onUpdate:modelValue': (v: string | undefined): any => wrapper.setProps({ modelValue: v }) } })
    expect(wrapper.find('.swatches').exists()).toBe(false)

    await wrapper.find('.toggle').trigger('click')
    await wrapper.find('.swatch--add').trigger('click')
    expect(useOwnColors().colors.value).toEqual(['#123456'])

    const firstPreset = wrapper.findAll('.swatches__row')[1]!.find('.swatch')
    await firstPreset.trigger('click')
    expect(wrapper.props('modelValue')).toBe(PALETTES[0]!.colors[0])
  })

  it('shows no list when asked not to', () => {
    const wrapper = mount(DColorInput, { props: { modelValue: '#123456', swatches: false } })
    expect(wrapper.find('.toggle').exists()).toBe(false)
  })
})

describe('DPaletteInput', () => {
  it('starts from a ready palette and edits the list as text', async () => {
    const wrapper: any = mount(DPaletteInput, { props: { modelValue: '', 'onUpdate:modelValue': (v: string | undefined): any => wrapper.setProps({ modelValue: v }) } })
    await wrapper.find('select').setValue('okabeIto')
    expect(parsePalette(wrapper.props('modelValue'))).toEqual([...PALETTES.find(p => p.id === 'okabeIto')!.colors])

    await wrapper.findAll('.chip')[0]!.findAll('.chip__button')[1]!.trigger('click')
    expect(parsePalette(wrapper.props('modelValue'))[0]).toBe('#e69f00')

    await wrapper.find('.add').trigger('click')
    expect(parsePalette(wrapper.props('modelValue')).at(-1)).toBe('#888888')
  })
})
