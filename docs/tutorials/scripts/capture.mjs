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
 * Takes the screenshots of the tutorials under docs/tutorials/ by driving
 * a running board app through the steps each tutorial describes.
 *
 * Every tutorial starts from a clean workspace: a fresh browser context has
 * no localStorage, so the app comes up exactly as on a first visit. A
 * tutorial that builds on an earlier one says so with `start(id)`: the
 * workspace that tutorial left behind is loaded from fixtures/<id>.json, or,
 * without that file (or with --replay), its steps are replayed without
 * screenshots. Each complete run of a tutorial writes its fixture, so a run
 * of all tutorials in order refreshes every one.
 *
 * Usage:
 *   node docs/tutorials/scripts/capture.mjs [filter...] [options]
 *
 *   filter          part of a tutorial folder name, e.g. 01 or verbindung;
 *                   without one, every tutorial is captured
 *   --base-url u    where the app runs (default http://localhost:5175)
 *   --lang de|en    UI language of the app (default de)
 *   --width n       viewport width  (default 1440)
 *   --height n      viewport height (default 900)
 *   --scale n       device scale factor (default 1)
 *   --video         also record a video of each tutorial (webm, for later
 *                   video tutorials), next to the images
 *   --slow n        wait n ms after every action (useful with --video)
 *   --headed        show the browser
 *   --replay        build the starting state of a tutorial by replaying
 *                   the earlier tutorials, not from their stored fixtures
 *
 * Environment:
 *   CHROME_PATH     browser executable; without it Playwright's own
 *                   Chromium is used (npx playwright install chromium)
 *
 * Images land in docs/tutorials/<tutorial>/images/ for German and in
 * docs/tutorials/<tutorial>/images/<lang>/ for any other language, so a
 * rerun in English does not overwrite the images the German text shows.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from '@playwright/test'

const HERE = dirname(fileURLToPath(import.meta.url))
const TUTORIALS = join(HERE, '..')
const ROOT = join(HERE, '..', '..', '..')

function parse(argv) {
  const options = {
    baseUrl: 'http://localhost:5175',
    lang: 'de',
    width: 1440,
    height: 900,
    scale: 1,
    video: false,
    slow: 0,
    headed: false,
    replay: false,
    filters: [],
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const next = () => argv[++i]
    if (arg === '--base-url') options.baseUrl = next()
    else if (arg === '--lang') options.lang = next()
    else if (arg === '--width') options.width = Number(next())
    else if (arg === '--height') options.height = Number(next())
    else if (arg === '--scale') options.scale = Number(next())
    else if (arg === '--video') options.video = true
    else if (arg === '--slow') options.slow = Number(next())
    else if (arg === '--headed') options.headed = true
    else if (arg === '--replay') options.replay = true
    else options.filters.push(arg)
  }
  return options
}

/** The step scripts, one per tutorial folder, in folder order. */
function tutorials(filters) {
  const scripts = join(HERE, 'tutorials')
  return readdirSync(scripts)
    .filter((file) => file.endsWith('.mjs'))
    .sort()
    .map((file) => ({ id: file.replace(/\.mjs$/, ''), file: join(scripts, file) }))
    .filter(({ id }) => !filters.length || filters.some((filter) => id.includes(filter)))
}

/*
 * The app's own texts, so the steps find buttons by what they say in the
 * language being captured. Each package keeps its texts in src/i18n/ and
 * names its namespace in src/i18n/index.ts; the same table is built here.
 */
const translated = new Map()

function translations(lang) {
  if (translated.has(lang)) return translated.get(lang)
  const table = new Map()
  const visit = (dir, depth) => {
    if (depth > 6) return
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory() || ['node_modules', 'dist', 'dist-bundle'].includes(entry.name)) continue
      const path = join(dir, entry.name)
      const index = join(path, 'src', 'i18n', 'index.ts')
      const texts = join(path, 'src', 'i18n', `${lang}.json`)
      if (existsSync(index) && existsSync(texts)) {
        const namespace = /NAMESPACE = '([^']+)'/.exec(readFileSync(index, 'utf8'))?.[1]
        if (namespace && !table.has(namespace)) table.set(namespace, JSON.parse(readFileSync(texts, 'utf8')))
      }
      visit(path, depth + 1)
    }
  }
  visit(join(ROOT, 'packages'), 0)
  const t = (key, values = {}) => {
    const [namespace, path] = key.includes(':') ? key.split(':') : ['shell', key]
    const text = path.split('.').reduce((at, part) => at?.[part], table.get(namespace))
    if (typeof text !== 'string') throw new Error(`no text ${key} in ${lang}`)
    return text.replace(/{{\s*(\w+)\s*}}/g, (_, name) => String(values[name] ?? ''))
  }
  translated.set(lang, t)
  return t
}

const FIXTURES = join(HERE, 'fixtures')
/* What the app keeps in localStorage that is not the workspace. */
const NOT_WORKSPACE = /^(__vue-devtools|daanse\.board\.language$)/

/** The workspace the page holds now, as localStorage entries. */
async function snapshot(page) {
  const entries = await page.evaluate(() => Object.entries(localStorage))
  return Object.fromEntries(entries.filter(([key]) => !NOT_WORKSPACE.test(key)))
}

async function capture(browser, tutorial, options) {
  const images = join(TUTORIALS, tutorial.id, 'images', ...(options.lang === 'de' ? [] : [options.lang]))
  mkdirSync(images, { recursive: true })

  const context = await browser.newContext({
    baseURL: options.baseUrl,
    viewport: { width: options.width, height: options.height },
    deviceScaleFactor: options.scale,
    locale: options.lang === 'de' ? 'de-DE' : 'en-US',
    ...(options.video
      ? { recordVideo: { dir: images, size: { width: options.width, height: options.height } } }
      : {}),
  })
  /* The app remembers the language here (useLanguage.ts); set before any
    script of the page runs, so the first render is already in it. */
  await context.addInitScript((lang) => {
    try {
      localStorage.setItem('daanse.board.language', lang)
    } catch {
      // storage turned off: the app falls back to the browser locale
    }
  }, options.lang)
  /* The dev server adds the Vue devtools button and inspector; they are not
    part of the app and stay out of the pictures. */
  await context.addInitScript(() => {
    const style = document.createElement('style')
    style.textContent =
      '#__vue-devtools-container__, #vue-inspector-container { display: none !important; }'
    document.addEventListener('DOMContentLoaded', () => document.head.append(style))
  })

  const page = await context.newPage()
  page.setDefaultTimeout(20_000)
  const problems = []
  page.on('pageerror', (error) => problems.push(error.message))

  let shooting = true
  const ctx = {
    page,
    options,
    /** A text of the app, 'namespace:Key.path' ('shell' when left out). */
    t: translations(options.lang),
    /**
     * Saves a screenshot under images/<name>.png, unless replaying.
     *
     * `mark` takes one locator or several: each gets a frame drawn around
     * it for this picture only, to show where the step acts. `clip` takes
     * a locator and limits the picture to it. `hover` keeps the mouse where
     * the step left it, for controls that only show while hovered.
     */
    async shot(name, { mark = [], clip, fullPage = false, hover = false } = {}) {
      if (!shooting) return
      // Off every control, so no hover state ends up in the picture
      if (!hover) await page.mouse.move(options.width - 1, options.height - 1)
      await settle(page)
      const marks = await frame(page, [mark].flat())
      const path = join(images, `${name}.png`)
      try {
        if (clip) await clip.screenshot({ path, animations: 'disabled' })
        else await page.screenshot({ path, fullPage, animations: 'disabled' })
      } finally {
        await marks.evaluate((all) => all.forEach((each) => each.remove())).catch(() => {})
      }
      console.log(`  ${tutorial.id}/${name}.png`)
    },
    /** Pauses between actions when --slow is set, for a watchable video. */
    async beat() {
      await settle(page)
      if (options.slow) await page.waitForTimeout(options.slow)
    },
    /**
     * Starts from the workspace tutorial `id` left behind: from its
     * fixture, or by replaying it. Ends on the start page of the app.
     */
    async start(id) {
      const other = tutorials([id])[0]
      if (!other) throw new Error(`no tutorial matches ${id}`)
      const fixture = join(FIXTURES, `${other.id}.json`)
      if (options.replay || !existsSync(fixture)) {
        await ctx.replay(id)
        await page.goto('/')
        return
      }
      const entries = JSON.parse(readFileSync(fixture, 'utf8'))
      /* Once per tab: an init script runs on every navigation, and a
        reload must not put the fixture back over what the steps did. */
      await page.addInitScript((entries) => {
        if (sessionStorage.getItem('tutorial.seeded')) return
        sessionStorage.setItem('tutorial.seeded', '1')
        for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value)
      }, entries)
      await page.goto('/')
    },
    /** Runs another tutorial's steps without taking its screenshots. */
    async replay(id) {
      const other = tutorials([id])[0]
      if (!other) throw new Error(`no tutorial matches ${id}`)
      const module = await import(pathToFileURL(other.file).href)
      const was = shooting
      shooting = false
      try {
        await module.default(ctx)
      } finally {
        shooting = was
      }
    },
  }

  console.log(tutorial.id)
  const module = await import(pathToFileURL(tutorial.file).href)
  try {
    await module.default(ctx)
    await page.waitForTimeout(1000)
    mkdirSync(FIXTURES, { recursive: true })
    writeFileSync(join(FIXTURES, `${tutorial.id}.json`), `${JSON.stringify(await snapshot(page), null, 2)}\n`)
  } finally {
    const video = page.video()
    await context.close()
    if (video) renameSync(await video.path(), join(images, `${tutorial.id}.webm`))
  }
  for (const problem of problems) console.warn(`  page error: ${problem}`)
}

/** Draws a frame around each locator; returns a handle to remove them. */
async function frame(page, locators) {
  const boxes = []
  for (const locator of locators) {
    const box = await locator.boundingBox()
    if (box) boxes.push(box)
  }
  return page.evaluateHandle((boxes) => {
    const PAD = 4
    return boxes.map((box) => {
      const mark = document.createElement('div')
      Object.assign(mark.style, {
        position: 'fixed',
        left: `${box.x - PAD}px`,
        top: `${box.y - PAD}px`,
        width: `${box.width + 2 * PAD}px`,
        height: `${box.height + 2 * PAD}px`,
        border: '3px solid #ff8c1a',
        borderRadius: '6px',
        boxSizing: 'border-box',
        pointerEvents: 'none',
        zIndex: '2147483647',
      })
      document.body.append(mark)
      return mark
    })
  }, boxes)
}

/** Waits until the network is quiet and fonts are in, then one more frame. */
async function settle(page) {
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.evaluate(() => document.fonts?.ready).catch(() => {})
  await page.waitForTimeout(300)
}

const options = parse(process.argv.slice(2))
const selected = tutorials(options.filters)
if (!selected.length) {
  console.error('no tutorial matches the filter')
  process.exit(1)
}

const browser = await chromium.launch({
  headless: !options.headed,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
})
let failed = false
try {
  for (const tutorial of selected) {
    try {
      await capture(browser, tutorial, options)
    } catch (error) {
      failed = true
      console.error(`  failed: ${error.message}`)
    }
  }
} finally {
  await browser.close()
}
process.exit(failed ? 1 : 0)
