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

export async function runSteps(definition, ctx, options = {}) {
  const { step = (_title, body) => body(), expect, images, captions = false, pace = 0, annotate = () => {} } = options
  const { page, width = 1440, height = 900 } = ctx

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
