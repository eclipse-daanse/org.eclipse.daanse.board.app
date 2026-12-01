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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import DTimeline from '../DTimeline.vue'

const LABELS = ['Q1', 'Q2', 'Q3']

function timeline(props: Record<string, unknown> = {}) {
  const wrapper = mount(DTimeline, {
    props: {
      labels: LABELS,
      modelValue: 0,
      'onUpdate:modelValue': (value: number) => wrapper.setProps({ modelValue: value }),
      playing: false,
      'onUpdate:playing': (value: boolean) => wrapper.setProps({ playing: value }),
      ...props,
    },
  })
  return wrapper
}

const [BACK, PLAY, FORWARD] = [0, 1, 2]
const slider = (wrapper: ReturnType<typeof timeline>) => wrapper.find('[role="slider"]')

describe('DTimeline', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('names the period it stands on', () => {
    const wrapper = timeline()
    expect(wrapper.find('.timeline__label').text()).toBe('Q1')
    expect(slider(wrapper).attributes('aria-valuetext')).toBe('Q1')
    expect(wrapper.findAll('.timeline__tick')).toHaveLength(3)
  })

  it('steps forward and back, round from the last to the first', async () => {
    const wrapper = timeline()
    const buttons = wrapper.findAll('button')
    await buttons[BACK].trigger('click')
    expect(wrapper.props('modelValue')).toBe(2)
    await buttons[FORWARD].trigger('click')
    expect(wrapper.props('modelValue')).toBe(0)
    await buttons[FORWARD].trigger('click')
    expect(wrapper.props('modelValue')).toBe(1)
  })

  it('plays one period per interval and stops when paused', async () => {
    const wrapper = timeline({ interval: 500 })
    await wrapper.findAll('button')[PLAY].trigger('click')
    expect(wrapper.props('playing')).toBe(true)
    await vi.advanceTimersByTimeAsync(1000)
    await nextTick()
    expect(wrapper.props('modelValue')).toBe(2)
    await wrapper.findAll('button')[PLAY].trigger('click')
    await vi.advanceTimersByTimeAsync(1000)
    await nextTick()
    expect(wrapper.props('modelValue')).toBe(2)
  })

  it('stops at the last period when it does not loop, and starts over when played again', async () => {
    const wrapper = timeline({ interval: 100, loop: false, modelValue: 1, playing: true })
    await vi.advanceTimersByTimeAsync(500)
    await nextTick()
    expect(wrapper.props('modelValue')).toBe(2)
    expect(wrapper.props('playing')).toBe(false)
    await wrapper.findAll('button')[PLAY].trigger('click')
    expect(wrapper.props('modelValue')).toBe(0)
  })

  it('is stepped with the arrow keys, which stop the play', async () => {
    const wrapper = timeline({ playing: true })
    await slider(wrapper).trigger('keydown', { key: 'End' })
    expect(wrapper.props('modelValue')).toBe(2)
    expect(wrapper.props('playing')).toBe(false)
    await slider(wrapper).trigger('keydown', { key: 'ArrowLeft' })
    expect(wrapper.props('modelValue')).toBe(1)
  })

  it('says only the buttons and the track when compact', () => {
    expect(timeline({ compact: true }).find('.timeline__label').exists()).toBe(false)
  })
})
