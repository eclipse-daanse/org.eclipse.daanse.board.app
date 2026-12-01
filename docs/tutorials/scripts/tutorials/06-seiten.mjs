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
 * Tutorial 06: a second page, named and coloured in its settings; the
 * first page renamed; switching between them. The step numbers match
 * README.md.
 */
import { openBoard } from './04-tabelle.mjs'

export const FIRST = 'Jetzt'
export const SECOND = 'Verlauf'
export const BACKGROUND = '#1b3550'

/** Opens the page settings panel of the page in edit mode. */
async function pageSettings(page, t) {
  await page.getByTitle(t('Header.pageSettings'), { exact: true }).click()
  const panel = page.locator('aside.page-settings')
  await panel.waitFor()
  return panel
}

export default async function (ctx) {
  const { page, t, shot, beat, start } = ctx
  await start('05')
  await openBoard(ctx)

  // 1: the pages of the board
  await page.getByTitle(t('Rail.pages'), { exact: true }).click()
  await page.waitForURL(/\/pages$/)
  const empty = page.locator('button.page--new')
  await empty.waitFor()
  await beat()
  await shot('01-seiten', { mark: empty })

  // 2: a new, empty page - it opens in edit mode
  await empty.click()
  await page.waitForURL(/\/pages\/[^/]+\/edit/)
  const settingsButton = page.getByTitle(t('Header.pageSettings'), { exact: true })
  await settingsButton.waitFor()
  await beat()
  await shot('02-neue-seite', { mark: settingsButton })

  // 3: name, description, symbol
  let panel = await pageSettings(page, t)
  const name = panel.getByLabel(t('Editor.name'), { exact: true })
  const description = panel.getByLabel(t('PageSettings.description'), { exact: true })
  const icon = panel.getByLabel(t('Editor.icon'), { exact: true })
  await name.fill(SECOND)
  await description.fill('Temperatur und Messwerte vom 1. Juli 2026')
  await icon.fill('show_chart')
  await beat()
  await shot('03-name', { mark: [name, description, icon] })

  // 4: layout stays free; a background colour
  const layout = panel.getByLabel(t('PageSettings.layout'), { exact: true })
  const colour = panel
    .locator('input[type=color]')
    .first()
    .locator('xpath=following::input[@type="text"][1]')
  await colour.fill(BACKGROUND)
  await colour.press('Tab')
  await beat()
  await shot('04-layout-hintergrund', { mark: [layout, colour] })

  // 5: done; hide the palette - the page list opens behind it (#1469) -
  // and open the page switcher
  await panel.getByRole('button', { name: t('WidgetSettings.done'), exact: true }).click()
  await panel.waitFor({ state: 'detached' })
  const palette = page.getByTitle(t('Header.palette'), { exact: true })
  await palette.click()
  await page.locator('.fw__title').first().waitFor({ state: 'detached' }).catch(() => {})
  const switcher = page.getByTitle(t('Header.page.switch'), { exact: true })
  const firstEntry = page.getByRole('menuitem', { name: 'Neue Seite', exact: true })
  await switcher.click()
  if (!(await firstEntry.isVisible())) await switcher.click()
  await firstEntry.waitFor()
  await beat()
  await shot('05-seite-wechseln', { mark: [palette, switcher, firstEntry] })

  // 6: to the first page, and rename it
  await firstEntry.click()
  panel = await pageSettings(page, t)
  const firstName = panel.getByLabel(t('Editor.name'), { exact: true })
  await firstName.fill(FIRST)
  await beat()
  await shot('06-umbenennen', { mark: firstName })
  await panel.getByRole('button', { name: t('WidgetSettings.done'), exact: true }).click()

  // 7: the pages again
  await page.getByTitle(t('Rail.pages'), { exact: true }).click()
  await page.waitForURL(/\/pages$/)
  const first = page.getByRole('button', { name: t('Pages.open', { name: FIRST }), exact: true })
  const second = page.getByRole('button', { name: t('Pages.open', { name: SECOND }), exact: true })
  await second.waitFor()
  await beat()
  await shot('07-zwei-seiten', { mark: [first, second] })

  // 8: open "Verlauf", in view mode: the background shows
  await second.click()
  await page.waitForURL(/\/pages\/[^/]+/)
  const view = page.getByRole('button', { name: t('Header.view'), exact: true })
  await view.click()
  await page.waitForURL(/\/pages\/[^/]+$/)
  await beat()
  await shot('08-verlauf-ansicht', { mark: page.getByTitle(t('Header.page.switch'), { exact: true }) })
}
