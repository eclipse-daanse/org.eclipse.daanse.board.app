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

/**
 * Runs the steps of a tutorial definition (<tutorial>/tutorial.mjs) in a
 * page. Used by the Playwright tests, by capture.mjs and by the replay of
 * an earlier tutorial; what differs is passed in:
 *
 *   step(title, body)   wraps each step - test.step in a test, a plain
 *                       call elsewhere
 *   expect              Playwright's expect; without it no checks run
 *   images              directory for the README screenshots, or nothing
 *   captions            show the step caption in the page (for the video)
 *   pace                milliseconds to hold caption and frame
 *   inputPause          milliseconds to hold after every input (a filled
 *                       field, a chosen option, a ticked box), so a video
 *                       shows what was entered
 *   typeDelay           milliseconds per key: fields are typed visibly
 *                       instead of filled at once (0: filled)
 *   annotate(issue)     called when a step marked with `fails: '#123'`
 *                       fails as its issue says it does
 *
 * A step with `fails: '#1467'` names a known defect: its check is expected
 * to fail. When it fails, the run goes on and the issue is annotated; when
 * it passes, the run stops - the defect is gone and the marker must go too.
 * A check is never weakened to pass around a defect.
 */
import { join } from 'node:path'
import { caption, firstSentence, frame, settle, unframe } from './lib.mjs'

/** The caption of a step: its number and the first sentence of its text. */
export function stepTitle(index, step) {
  return `${index + 1}. ${firstSentence(step.text)}`
}

/*
 * Inputs made visible: the steps call fill(), selectOption() and check()
 * on Playwright locators; while a paced run lasts, those are wrapped on the
 * Locator prototype, so no tutorial has to know about pacing.
 */
async function paceInputs(page, { inputPause, typeDelay }) {
  if (!inputPause && !typeDelay) return () => {}
  const proto = Object.getPrototypeOf(page.locator('body'))
  const original = { fill: proto.fill, selectOption: proto.selectOption, check: proto.check, uncheck: proto.uncheck }
  const hold = () => (inputPause ? page.waitForTimeout(inputPause) : undefined)
  proto.fill = async function (value, options) {
    if (typeDelay && typeof value === 'string' && value) {
      await original.fill.call(this, '', options)
      await this.pressSequentially(value, { ...options, delay: typeDelay })
    } else await original.fill.call(this, value, options)
    await hold()
  }
  for (const name of ['selectOption', 'check', 'uncheck']) {
    proto[name] = async function (...args) {
      const result = await original[name].apply(this, args)
      await hold()
      return result
    }
  }
  return () => Object.assign(proto, original)
}

export async function runSteps(definition, ctx, options = {}) {
  const { step = (_title, body) => body(), expect, images, captions = false, pace = 0, annotate = () => {} } = options
  const { page, width = 1440, height = 900 } = ctx
  const unpace = await paceInputs(page, options)
  try {
    await runEach(definition, ctx, { step, expect, images, captions, pace, annotate, page, width, height })
  } finally {
    unpace()
  }
}

async function runEach(definition, ctx, { step, expect, images, captions, pace, annotate, page, width, height }) {
  for (const [index, each] of definition.steps.entries()) {
    const title = stepTitle(index, each)
    await step(title, async () => {
      if (captions) {
        await caption(page, title)
        if (pace) await page.waitForTimeout(pace)
      }

      const marks = (await each.run(ctx)) ?? []
      /* A navigation in run() takes the caption with the old document */
      if (captions) await caption(page, title)
      // Off every control, so no hover state ends up in the picture
      if (!each.hover) await page.mouse.move(width - 1, height - 1)
      await settle(page)
      const framed = await frame(page, marks)

      if (images && each.image) {
        await caption(page, '')
        await page.screenshot({ path: join(images, `${each.image}.png`), animations: 'disabled' })
        if (captions) await caption(page, title)
      }
      if (pace) await page.waitForTimeout(pace)
      await unframe(framed)

      if (each.then) await each.then(ctx)
      if (expect && each.check) {
        if (!each.fails) await each.check({ ...ctx, expect })
        else {
          let passed = false
          try {
            await each.check({ ...ctx, expect })
            passed = true
          } catch {
            annotate(each.fails)
          }
          if (passed) throw new Error(`step ${index + 1} passes although ${each.fails} says it fails - is it fixed?`)
        }
      }
    })
  }
  await caption(page, '')
}
