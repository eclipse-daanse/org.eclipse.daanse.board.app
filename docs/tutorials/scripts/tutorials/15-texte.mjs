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
 * Tutorial 15: a page "Start" with a Markdown text that explains the board.
 * The page widget (a page inside a page) is left out: it shows an empty
 * frame (#1232). The step numbers match README.md.
 */
import { openBoard, resize } from './04-tabelle.mjs'

export const PAGE = 'Start'
export const TEXT = [
  '# Wetter in Jena',
  '',
  'Dieses Board zeigt das Wetter in Jena:',
  '',
  '- **Jetzt**: die aktuelle Temperatur von Open-Meteo',
  '- **Verlauf**: Messwerte des DWD vom 1. Juli 2026 über Bright Sky',
].join('\n')

export default async function (ctx) {
  const { page, t, shot, beat, start } = ctx
  await start('13')
  await openBoard(ctx)

  // 1: a new page, named "Start"
  await page.getByTitle(t('Rail.pages'), { exact: true }).click()
  await page.locator('button.page--new').click()
  await page.waitForURL(/\/edit$/)
  await page.getByTitle(t('Header.pageSettings'), { exact: true }).click()
  const panel = page.locator('aside.page-settings')
  const name = panel.getByLabel(t('Editor.name'), { exact: true })
  await name.fill(PAGE)
  await beat()
  await shot('01-seite-start', { mark: name })
  await panel.getByRole('button', { name: t('WidgetSettings.done'), exact: true }).click()

  // 2: a Markdown widget from the palette
  const item = page.locator('.widgets_grid-item').filter({ hasText: /^\s*drag_indicator\s*Markdown\s*$/ })
  await item.dragTo(page.locator('.widget-board'), { targetPosition: { x: 560, y: 120 } })
  const widget = page.locator('.dashboard-item').last()
  await widget.waitFor()
  await beat()
  await shot('02-markdown', { mark: [item, widget] })

  // 3: the text, in the editor of its settings
  await widget.hover()
  await widget.getByTitle(t('wrapper:Actions.settings'), { exact: true }).click({ force: true })
  /* Two editors sit in the overlay (#1490); the one on the right is it */
  const editors = page.locator('section.overlay .CodeMirror')
  await editors.first().waitFor()
  let target
  for (let i = 0; i < (await editors.count()); i++) {
    const box = await editors.nth(i).boundingBox()
    if (box && box.x > options(page).width / 2) target = editors.nth(i)
  }
  await target.click()
  /* The editor continues a list by itself: after Enter in a list line it
    writes "- " for the next item, so that line is typed without it */
  await page.keyboard.type(TEXT.replace('\n- **Verlauf**', '\n**Verlauf**'))
  await beat()
  await shot('03-text', { mark: target })
  await page.getByRole('button', { name: t('WidgetSettings.done'), exact: true }).click()

  // 4: larger
  await resize(page, widget, 200, 120)
  await beat()

  // 5: view mode - only here does the text show (#1490)
  await page.getByRole('button', { name: t('Header.view'), exact: true }).click()
  await page.waitForURL(/\/pages\/[^/]+$/)
  await beat()
  await shot('04-ansicht', { mark: widget })
}

/** The viewport of the page. */
function options(page) {
  return page.viewportSize()
}
