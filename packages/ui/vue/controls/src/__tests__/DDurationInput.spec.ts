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
import DDurationInput from '../DDurationInput.vue'

/*
 * Milliseconds in the model, a number and a unit on the screen (#1456).
 * An interval of a quarter of an hour used to be typed as 900000.
 */
function durationOf(modelValue: number | undefined, props: Record<string, unknown> = {}) {
  const emitted: Array<number | undefined | null> = []
  const wrapper = mount(DDurationInput, {
    props: {
      modelValue,
      label: 'Interval',
      'onUpdate:modelValue': (value: number | undefined | null) => {
        emitted.push(value)
        wrapper.setProps({ modelValue: value })
      },
      ...props,
    },
  })
  return { wrapper, emitted }
}

describe('DDurationInput', () => {
  it.each([
    [5000, '5', 's'],
    [90_000, '90', 's'],
    [300_000, '5', 'min'],
    [7_200_000, '2', 'h'],
    [1500, '1.5', 's'],
  ])('shows %i ms as %s %s', (stored, amount, unit) => {
    const { wrapper } = durationOf(stored)
    expect((wrapper.find('input').element as HTMLInputElement).value).toBe(amount)
    expect((wrapper.find('select').element as HTMLSelectElement).value).toBe(unit)
  })

  it('hands on milliseconds for what is typed', async () => {
    const { wrapper, emitted } = durationOf(5000)
    await wrapper.find('input').setValue('15')
    expect(emitted.at(-1)).toBe(15_000)

    await wrapper.find('select').setValue('min')
    expect(emitted.at(-1)).toBe(900_000)
  })

  it('keeps what is being typed rather than rewriting it', async () => {
    const { wrapper } = durationOf(5000)
    await wrapper.find('input').setValue('1.50')
    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('1.50')
  })

  it('stores no less than its minimum, once the field is left, and nothing for an empty field', async () => {
    const { wrapper, emitted } = durationOf(5000, { min: 1000 })
    await wrapper.find('input').setValue('0.1')
    expect(emitted).toEqual([])

    await wrapper.find('input').trigger('blur')
    expect(emitted.at(-1)).toBe(1000)
    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('1')

    await wrapper.find('input').setValue('')
    expect(emitted.at(-1)).toBeUndefined()
  })

  /* "0.5 min" begins as "0": that must not be stored and shown as 1 s. */
  it('lets a fraction be typed that starts below the minimum', async () => {
    const { wrapper, emitted } = durationOf(120_000, { min: 1000 })
    await wrapper.find('input').setValue('0')
    await wrapper.find('input').setValue('0.5')

    expect(emitted.at(-1)).toBe(30_000)
    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('0.5')
    expect((wrapper.find('select').element as HTMLSelectElement).value).toBe('min')
  })

  it('names its field, so the label points at the number', () => {
    const { wrapper } = durationOf(5000)
    expect(wrapper.find('label').attributes('for')).toBe(wrapper.find('input').attributes('id'))
  })
})
