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
 * Tutorial 09: a rule on the temperature table of "Verlauf": a click on a
 * row highlights the same hour in the wind table. The step numbers match
 * README.md.
 */
import { openBoard } from './04-tabelle.mjs'
import { SECOND } from './06-seiten.mjs'

/** The technical id the settings overlay shows next to the widget type. */
async function uidOfOpenWidget(page) {
  const text = await page.locator('section.overlay').first().innerText()
  return /li_[0-9a-f-]+/.exec(text)[0]
}

export default async function (ctx) {
  const { page, t, shot, beat, start } = ctx
  await start('08')
  await openBoard(ctx)

  // 1: the temperature table on "Verlauf", tab Events
  await page.getByTitle(t('Rail.pages'), { exact: true }).click()
  await page.getByRole('button', { name: t('Pages.edit', { name: SECOND }), exact: true }).click()
  await page.waitForURL(/\/edit$/)
  const temperature = page.locator('.dashboard-item').first()
  await temperature.waitFor()
  await temperature.hover()
  await temperature.getByTitle(t('wrapper:Actions.settings'), { exact: true }).click({ force: true })
  const own = await uidOfOpenWidget(page)
  await page.getByRole('tab', { name: t('eventmanager:Title'), exact: true }).click()
  const create = page.getByRole('button', { name: t('eventmanager:Rule.create'), exact: true }).last()
  await create.waitFor()
  await beat()
  await shot('01-reiter-ereignisse', { mark: create })

  // 2: when: a click on a row
  await create.click()
  const dialog = page.getByRole('dialog', { name: t('eventmanager:Rule.create') })
  const event = dialog.getByLabel(t('eventmanager:Rule.event'), { exact: true })
  await event.selectOption({ label: 'row_click' })
  await beat()
  await shot('02-wenn', { mark: event })

  // 3: then: highlight that row in the other table
  const targetContext = dialog.getByLabel(t('eventmanager:Rule.targetContext'), { exact: true })
  await targetContext.selectOption({ label: t('eventmanager:Context.widget') })
  const action = dialog.getByLabel(t('eventmanager:Rule.action'), { exact: true })
  await action.selectOption({ label: 'highlightRow' })
  const target = dialog.getByLabel(t('eventmanager:Rule.target'), { exact: true })
  const other = (await target.evaluate((select) => [...select.options].map((option) => option.text)))
    .find((text) => text.startsWith('li_') && !text.startsWith(own))
  await target.selectOption({ label: other })
  const property = dialog.locator('select').filter({ hasText: t('eventmanager:Rule.chooseProperty') }).first()
  await property.selectOption({ label: 'rowIndex: number?' })
  await beat()
  await shot('03-dann', { mark: [targetContext, target, action, property] })

  // 4: the rule, listed in the tab
  await dialog.getByRole('button', { name: t('Wizard.create'), exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  await beat()
  await shot('04-regel', { mark: page.locator('section.overlay [role=tabpanel], section.overlay .rules, section.overlay ul').last() })
  await page.getByRole('button', { name: t('WidgetSettings.done'), exact: true }).click()

  // 5: view mode: a click on 14:00 marks 14:00 in the wind table
  await page.getByRole('button', { name: t('Header.view'), exact: true }).click()
  await page.waitForURL(/\/pages\/[^/]+$/)
  const row = page.locator('.dashboard-item').first().locator('tbody tr').nth(14)
  await row.click()
  await beat()
  await shot('05-ansicht', {
    mark: [row, page.locator('.dashboard-item').nth(1).locator('tbody tr').nth(14)],
  })

  // 6: all rules of the board
  await page.getByTitle(t('eventmanager:Nav.label'), { exact: true }).click()
  await page.waitForURL(/\/events$/)
  await beat()
  await shot('06-alle-regeln')
}
