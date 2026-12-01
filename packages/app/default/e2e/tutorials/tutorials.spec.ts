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
 * Every tutorial in docs/tutorials that has a tutorial.mjs, run as a test.
 *
 * The steps, their README text, their screenshots and their checks come
 * from that one file (see docs/tutorials/scripts/steps.mjs); this file only
 * prepares the browser: language, the workspace to start from, and the
 * external services, which answer from the tutorial's network.har so the
 * run is offline and the same every time (TUTORIAL_NET=live|record to
 * change that).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test } from '@playwright/test'

const TUTORIALS = join(import.meta.dirname, '..', '..', '..', '..', '..', 'docs', 'tutorials')
const lib = await import(pathToFileURL(join(TUTORIALS, 'scripts', 'lib.mjs')).href)
const { runSteps } = await import(pathToFileURL(join(TUTORIALS, 'scripts', 'steps.mjs')).href)

const lang = process.env.TUTORIAL_LANG ?? 'de'
const net = process.env.TUTORIAL_NET ?? 'replay'
const pace = Number(process.env.TUTORIAL_PACE ?? 0)
/* Paced runs hold after every input and type visibly; plain test runs do neither */
const inputPause = Number(process.env.TUTORIAL_INPUT_PAUSE ?? (pace > 0 ? 3000 : 0))
const typeDelay = Number(process.env.TUTORIAL_TYPE_DELAY ?? (pace > 0 ? 60 : 0))
const shots = process.env.TUTORIAL_SHOTS === '1'
/* 1: store the workspace a tutorial leaves as the fixture the next one starts from */
const fixtures = process.env.TUTORIAL_FIXTURES === '1'

/** A host name as a literal inside a regular expression: every metacharacter escaped */
function escapeRegExp(text: string): string {
  return text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')
}

const ids = readdirSync(TUTORIALS)
  .filter((id) => existsSync(join(TUTORIALS, id, 'tutorial.mjs')))
  .sort()

for (const id of ids) {
  test(id, async ({ page, context }, testInfo) => {
    const definitionUrl = pathToFileURL(join(TUTORIALS, id, 'tutorial.mjs')).href
    const definition = (await import(definitionUrl)).default
    const viewport = page.viewportSize() ?? { width: 1440, height: 900 }

    await lib.prepareContext(context, lang)

    /* External services: recorded answers, unless asked to go live */
    const har = join(TUTORIALS, id, 'network.har')
    if (net !== 'live' && definition.hosts?.length) {
      const hosts = new RegExp(`^https?://(${definition.hosts.map(escapeRegExp).join('|')})/`)
      if (net === 'replay' && !existsSync(har)) {
        throw new Error(`${id}/network.har is missing - run once with TUTORIAL_NET=record`)
      }
      await context.routeFromHAR(har, {
        url: hosts,
        update: net === 'record',
        updateContent: 'embed',
        updateMode: 'minimal',
        notFound: 'abort',
      })
    }

    /* The workspace an earlier tutorial left behind */
    if (definition.start) {
      const fixture = join(lib.FIXTURES, `${definition.start}.json`)
      const entries = JSON.parse(readFileSync(fixture, 'utf8'))
      await context.addInitScript((entries: Record<string, string>) => {
        if (sessionStorage.getItem('tutorial.seeded')) return
        sessionStorage.setItem('tutorial.seeded', '1')
        for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value)
      }, entries)
    }

    const images = shots ? join(TUTORIALS, id, 'images', ...(lang === 'de' ? [] : [lang])) : null
    if (images) mkdirSync(images, { recursive: true })

    await runSteps(
      definition,
      {
        page,
        t: lib.translations(lang),
        width: viewport.width,
        height: viewport.height,
      },
      {
        step: (title: string, body: () => Promise<void>) => test.step(title, body),
        expect,
        images,
        captions: true,
        pace,
        inputPause,
        typeDelay,
        annotate: (issue: string) =>
          testInfo.annotations.push({ type: 'known defect', description: issue }),
      },
    )

    if (fixtures) {
      await page.waitForTimeout(1000)
      mkdirSync(lib.FIXTURES, { recursive: true })
      const snapshot = JSON.stringify(await lib.snapshot(page), null, 2)
      writeFileSync(join(lib.FIXTURES, `${id}.json`), `${snapshot}\n`)
    }
  })
}
