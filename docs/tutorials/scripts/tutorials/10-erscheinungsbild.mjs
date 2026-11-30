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
 * Tutorial 10: themes, a single token, the controls preview, and the
 * language. Theme and language belong to the browser, not to the board.
 * The step numbers match README.md.
 */
import { openBoard } from './04-tabelle.mjs'
import { FIRST } from './06-seiten.mjs'

const ACCENT = '#2e7d32'

export default async function (ctx) {
  const { page, t, shot, beat, start } = ctx
  await start('09')
  await openBoard(ctx)

  // 1: the appearance screen, from the top bar
  const appearance = page.getByTitle(t('Header.appearance'), { exact: true })
  await appearance.click()
  await page.waitForURL(/\/appearance$/)
  const themes = page.locator('aside.themes')
  await themes.waitFor()
  await beat()
  await shot('01-erscheinungsbild', { mark: [appearance, themes] })

  // 2: the light theme
  const light = themes.getByRole('button', { name: new RegExp(`^${t('Themes.messwarteHell.name')}`) })
  await light.click()
  await beat()
  await shot('02-hell', { mark: light })

  // 3: one token: the accent colour
  const group = page.getByRole('button', { name: new RegExp(t('Tokens.group.text.label')) })
  await group.click()
  const accent = page.getByLabel(t('Appearance.valueOf', { name: 'color-accent' }), { exact: true })
  await accent.fill(ACCENT)
  await accent.press('Enter')
  await beat()
  await shot('03-akzent', { mark: [accent, light] })

  // 4: the elements, in the new look
  await page.getByText(t('Appearance.controls'), { exact: true }).first().click()
  await beat()
  await shot('04-elemente')

  // 5: the board in the light theme
  await page.getByTitle(t('Rail.pages'), { exact: true }).click()
  await page.getByRole('button', { name: t('Pages.open', { name: FIRST }), exact: true }).click()
  const view = page.getByRole('button', { name: t('Header.view'), exact: true })
  await view.click()
  await page.waitForURL(/\/pages\/[^/]+$/)
  await beat()
  await shot('05-board-hell')

  // 6: the language menu
  const language = page.getByTitle(t('Header.language'), { exact: true })
  await language.click()
  const english = page.getByRole('menuitem', { name: 'English', exact: true })
  await english.waitFor()
  await beat()
  await shot('06-sprache', { mark: [language, english] })
  await page.keyboard.press('Escape')
  await language.click().catch(() => {})

  // back to the defaults, so the next tutorials look as before
  await appearance.click()
  await page.getByRole('button', { name: t('Appearance.resetAll'), exact: true }).click().catch(() => {})
  await page.locator('aside.themes').getByRole('button', { name: new RegExp(`^${t('Themes.messwarte.name')}\\b(?! hell)`) }).click()
  await beat()
}
