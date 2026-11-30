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
import ReachLine from '../ReachLine.vue'

/* A translator that shows the key and what was handed to it, so it can be
  seen which line carries the status. */
const i18n = {
  t: (key: string, options?: Record<string, unknown>) =>
    options && 'status' in options ? `${key}[${options.status}]` : key,
}

function lineOf(reach: any, subject?: 'address' | 'path') {
  const wrapper = mount(ReachLine, { props: { reach, subject }, global: { provide: { i18n } } })
  return {
    head: wrapper.find('.reach__line').text(),
    why: wrapper.find('.reach__why').exists() ? wrapper.find('.reach__why').text() : undefined,
    tone: wrapper.find('.reach__dot').attributes('style'),
  }
}

describe('what a check on the base address says', () => {
  it('leads with "reachable" where the base answers 404, and puts the status in the explanation', () => {
    const { head, why, tone } = lineOf({ kind: 'answers', status: 404 })

    expect(head).toBe('connectionRest:Reach.answers')
    expect(head).not.toContain('404')
    expect(why).toBe('connectionRest:Reach.answersWhy[404]')
    /* Neutral, not the colour of an error. */
    expect(tone).toContain('--color-info')
  })

  it('keeps "reachable (200)" for a base that answers with data', () => {
    const { head, why, tone } = lineOf({ kind: 'ok', status: 200 })

    expect(head).toBe('connectionRest:Reach.ok[200]')
    expect(why).toBeUndefined()
    expect(tone).toContain('--color-ok')
  })

  it('leads with the status where a path, not the base, answered 404', () => {
    const { head, why, tone } = lineOf({ kind: 'answers', status: 404 }, 'path')

    /* Below the base a 404 is what the path answered - the news, not a footnote. */
    expect(head).toBe('connectionRest:Reach.pathAnswers[404]')
    expect(why).toBe('connectionRest:Reach.pathAnswersWhy')
    expect(tone).toContain('--color-info')
  })
})
