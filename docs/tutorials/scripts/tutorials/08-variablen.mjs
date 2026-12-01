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
 * Tutorial 08: a variable "Skala" holds the upper end of the gauge; a
 * choice on the page writes it, and the gauge follows. Computed variables
 * are left out: they cannot read other variables (#1475), and a value
 * edited in the variables area does not reach bound widgets (#1476). The
 * step numbers match README.md.
 */
import { openBoard } from './04-tabelle.mjs'
import { FIRST } from './06-seiten.mjs'

export const SCALE = 'Skala'

/** Turns a setting into a variable binding and picks the variable. */
async function bindTo(page, label, variable) {
  const field = page.getByLabel(label, { exact: true })
  const bind = field.locator('xpath=ancestor::*[.//button[contains(@class,"bind")]][1]').locator('button.bind')
  await bind.click()
  const choice = page.getByLabel(label, { exact: true })
  await choice.selectOption({ label: variable })
  return [bind, choice]
}

export default async function (ctx) {
  const { page, t, shot, beat, start } = ctx
  await start('07')
  await openBoard(ctx)

  // 1: the variables of the board
  await page.getByTitle(t('Nav.variables'), { exact: true }).click()
  const create = page.getByRole('button', { name: t('Variables.create'), exact: true }).first()
  await create.waitFor()
  await beat()
  await shot('01-variablen', { mark: create })

  // 2: a constant variable "Skala" = 40
  await create.click()
  const dialog = page.getByRole('dialog')
  const type = dialog.getByLabel(t('Editor.type'), { exact: true })
  await type.selectOption({ label: 'ConstantVariable' })
  const name = dialog.getByLabel(t('Editor.name'), { exact: true })
  const value = dialog.getByLabel(t('variableConstant:FormConstant.value'), { exact: true })
  await name.fill(SCALE)
  await value.fill('40')
  await beat()
  await shot('02-variable', { mark: [type, name, value] })

  // 3: in the list
  await dialog.getByRole('button', { name: t('Wizard.create'), exact: true }).click()
  const listed = page.getByText(SCALE, { exact: true })
  await listed.waitFor()
  await beat()
  await shot('03-liste', { mark: listed })

  // 4: the gauge's upper end reads the variable
  await page.getByTitle(t('Rail.pages'), { exact: true }).click()
  await page.getByRole('button', { name: t('Pages.edit', { name: FIRST }), exact: true }).click()
  await page.waitForURL(/\/edit$/)
  const gauge = page.locator('.dashboard-item').first()
  await gauge.waitFor()
  await gauge.hover()
  await gauge.getByTitle(t('wrapper:Actions.settings'), { exact: true }).click({ force: true })
  await page.getByRole('tab', { name: t('WidgetSettings.tabs.look'), exact: true }).click()
  const maxBinding = await bindTo(page, t('gauge:Form.max'), SCALE)
  await beat()
  await shot('04-binden', { mark: maxBinding })
  await page.getByRole('button', { name: t('WidgetSettings.done'), exact: true }).click()

  // 5: a choice next to the gauge
  const item = page.locator('.widgets_grid-item').filter({ hasText: t('control:Widget.choice') })
  await item.dragTo(page.locator('.widget-board'), { targetPosition: { x: 760, y: 80 } })
  const choice = page.locator('.dashboard-item').last()
  await choice.waitFor()
  await beat()
  await shot('05-auswahlliste', { mark: [item, choice] })

  // 6: two fixed options
  await choice.hover()
  await choice.getByTitle(t('wrapper:Actions.settings'), { exact: true }).click({ force: true })
  await page.getByRole('tab', { name: t('WidgetSettings.tabs.look'), exact: true }).click()
  const add = page.getByRole('button', { name: t('uimodel:List.add'), exact: true }).first()
  const options = []
  for (const [text, number] of [['bis 20 °C', '20'], ['bis 40 °C', '40']]) {
    await add.click()
    const entry = page.locator('.list .entry').last()
    await entry.getByLabel(t('control:FormOption.label'), { exact: true }).fill(text)
    await entry.getByLabel(t('control:FormOption.value'), { exact: true }).fill(number)
    options.push(entry)
  }
  await beat()
  await shot('06-optionen', { mark: options.at(-1) })

  // 7: it writes into "Skala"
  const writeBinding = await bindTo(page, t('control:Form.target'), SCALE)
  await beat()
  await shot('07-schreibt-in', { mark: writeBinding })
  await page.getByRole('button', { name: t('WidgetSettings.done'), exact: true }).click()

  // 8: view mode: choose 20 - the gauge changes its scale
  await page.getByRole('button', { name: t('Header.view'), exact: true }).click()
  await page.waitForURL(/\/pages\/[^/]+$/)
  const select = page.locator('.dashboard-item').last().locator('select')
  await select.selectOption({ label: 'bis 20 °C' })
  await beat()
  await shot('08-ansicht', { mark: [page.locator('.dashboard-item').first(), select] })
}
