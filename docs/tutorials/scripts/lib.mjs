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
 * What the screenshot script (capture.mjs) and the tutorial tests
 * (packages/app/default/e2e/tutorials) share: the app's texts, the
 * preparation of a browser context, the orange frame, the caption.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const SCRIPTS = dirname(fileURLToPath(import.meta.url))
export const TUTORIALS = join(SCRIPTS, '..')
export const ROOT = join(TUTORIALS, '..', '..')
export const FIXTURES = join(SCRIPTS, 'fixtures')

/*
 * The app's own texts, so the steps find buttons by what they say in the
 * language being captured. Each package keeps its texts in src/i18n/ and
 * names its namespace in src/i18n/index.ts; the same table is built here.
 */
const translated = new Map()

export function translations(lang) {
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

/** Language and clean pictures, set before any script of the app runs. */
export async function prepareContext(context, lang) {
  /* The app remembers the language here (useLanguage.ts) */
  await context.addInitScript((lang) => {
    try {
      localStorage.setItem('daanse.board.language', lang)
    } catch {
      // storage turned off: the app falls back to the browser locale
    }
  }, lang)
  /* The dev server adds the Vue devtools button and inspector; they are not
    part of the app and stay out of the pictures. */
  await context.addInitScript(() => {
    const style = document.createElement('style')
    style.textContent =
      '#__vue-devtools-container__, #vue-inspector-container { display: none !important; }'
    document.addEventListener('DOMContentLoaded', () => document.head.append(style))
  })
}

/* What the app keeps in localStorage that is not the workspace. */
const NOT_WORKSPACE = /^(__vue-devtools|daanse\.board\.language$)/

/** The workspace the page holds now, as localStorage entries. */
export async function snapshot(page) {
  const entries = await page.evaluate(() => Object.entries(localStorage))
  return Object.fromEntries(entries.filter(([key]) => !NOT_WORKSPACE.test(key)))
}

/** Waits until the network is quiet and fonts are in, then one more frame. */
export async function settle(page) {
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.evaluate(() => document.fonts?.ready).catch(() => {})
  await page.waitForTimeout(300)
}

/** Draws a frame around each locator; returns a handle to remove them. */
export async function frame(page, locators) {
  const boxes = []
  for (const locator of [locators].flat()) {
    const box = await locator.boundingBox().catch(() => null)
    if (box) boxes.push(box)
  }
  return page.evaluateHandle((boxes) => {
    const PAD = 4
    return boxes.map((box) => {
      const mark = document.createElement('div')
      mark.dataset.tutorialMark = ''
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

/** Removes frames drawn by frame(). */
export async function unframe(handle) {
  await handle?.evaluate((all) => all.forEach((each) => each.remove())).catch(() => {})
}

/**
 * A caption at the bottom of the window: the number and the first sentence
 * of the tutorial step, for the video. Removed with an empty text.
 */
export async function caption(page, text) {
  await page
    .evaluate((text) => {
      let box = document.getElementById('tutorial-caption')
      if (!text) {
        box?.remove()
        return
      }
      if (!box) {
        box = document.createElement('div')
        box.id = 'tutorial-caption'
        Object.assign(box.style, {
          position: 'fixed',
          left: '50%',
          bottom: '24px',
          transform: 'translateX(-50%)',
          maxWidth: '80%',
          padding: '10px 18px',
          background: 'rgba(10, 14, 20, 0.88)',
          color: '#fff',
          font: '600 18px/1.4 system-ui, sans-serif',
          borderRadius: '8px',
          borderLeft: '4px solid #ff8c1a',
          boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
          pointerEvents: 'none',
          zIndex: '2147483647',
        })
        document.body.append(box)
      }
      box.textContent = text
    }, text)
    .catch(() => {})
}

/**
 * The first sentence of a step's text, without Markdown: what the caption
 * shows and what the test step is called.
 */
export function firstSentence(markdown) {
  const plain = markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  const end = plain.search(/[.:!?](\s|$)/)
  return end < 0 ? plain : plain.slice(0, end + 1)
}
