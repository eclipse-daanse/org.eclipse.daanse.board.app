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
 * Tutorial 07: two tables on the page "Verlauf", made from the palette,
 * titled in their frame, copied, moved, aligned; undo and redo. The step
 * numbers match README.md.
 */
import { openBoard, resize, SOURCE } from './04-tabelle.mjs'
import { SECOND } from './06-seiten.mjs'

/** Picks the given fields in the data tab of the open widget settings. */
async function fields(page, t, names) {
  await page.getByRole('tab', { name: new RegExp(`^${t('WidgetSettings.tabs.data')}`) }).click()
  const selection = page.locator('.selection')
  const boxes = names.map((name) => selection.getByLabel(name, { exact: true }))
  for (const box of boxes) await box.check()
  return boxes
}

/** Sets the frame title in the open widget settings. */
async function title(page, t, text) {
  await page.getByRole('tab', { name: new RegExp(`^${t('WidgetSettings.tabs.frame')}`) }).click()
  const field = page.getByLabel(t('wrapper:Form.title'), { exact: true })
  await field.fill(text)
  return field
}

export default async function (ctx) {
  const { page, t, shot, beat, start } = ctx
  await start('06')
  await openBoard(ctx)

  // 1: the page "Verlauf" in edit mode; the palette, narrowed to one source
  await page.getByTitle(t('Rail.pages'), { exact: true }).click()
  await page.getByRole('button', { name: t('Pages.edit', { name: SECOND }), exact: true }).click()
  await page.waitForURL(/\/edit$/)
  const forSource = page.getByLabel(t('Palette.forSource'), { exact: true })
  await forSource.selectOption({ label: SOURCE })
  const tableItem = page.locator('.widgets_grid-item').filter({ hasText: t('tableData:Widget.name') })
  await beat()
  await shot('01-palette', { mark: [forSource, tableItem] })

  // 2: drag the data table onto the page
  const board = page.locator('.widget-board')
  await tableItem.dragTo(board, { targetPosition: { x: 520, y: 110 } })
  const first = page.locator('.dashboard-item').first()
  await first.waitFor()
  await beat()
  await shot('02-gezogen', { mark: first })

  // 3: its settings: the palette did not set the source - set it here
  await first.hover()
  await first.getByTitle(t('wrapper:Actions.settings'), { exact: true }).click()
  await page.getByRole('tab', { name: new RegExp(`^${t('WidgetSettings.tabs.data')}`) }).click()
  const source = page.getByLabel(t('WidgetSettings.datasource'), { exact: true })
  await source.selectOption({ label: SOURCE })
  const boxes = await fields(page, t, ['timestamp', 'temperature'])
  await beat()
  await shot('03-datenquelle', { mark: [source, ...boxes] })

  // 4: a title in the frame
  const firstTitle = await title(page, t, 'Temperatur (°C)')
  await beat()
  await shot('04-rahmen-titel', { mark: firstTitle })
  await page.getByRole('button', { name: t('WidgetSettings.done'), exact: true }).click()

  // 5: taller, so all hours fit
  await resize(page, first, 0, 520)
  await beat()
  await shot('05-groesse', { mark: first })

  // 6: copy it - the action bar, then Ctrl+V
  await first.hover()
  await first.getByTitle(t('layoutsBase:Menu.copy'), { exact: true }).click()
  await page.mouse.move(900, 500)
  await page.keyboard.press('Control+v')
  const second = page.locator('.dashboard-item').nth(1)
  await second.waitFor()
  await beat()
  await shot('06-kopie', { mark: second })

  // 7: move the copy to the right of the original
  const from = await second.boundingBox()
  const to = await first.boundingBox()
  await page.mouse.move(from.x + from.width / 2, from.y + 20)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width + 24 + from.width / 2, from.y + 60, { steps: 20 })
  await page.mouse.up()
  await beat()
  await shot('07-verschoben', { mark: [first, second] })

  // 8: the copy shows the wind - after a reload, see README (#1473)
  await page.reload()
  await second.waitFor()
  await second.hover()
  await second.getByTitle(t('wrapper:Actions.settings'), { exact: true }).click()
  /* The copy comes without its data source (see README) - set it again */
  await page.getByRole('tab', { name: new RegExp(`^${t('WidgetSettings.tabs.data')}`) }).click()
  await page.getByLabel(t('WidgetSettings.datasource'), { exact: true }).selectOption({ label: SOURCE })
  await fields(page, t, ['timestamp', 'wind_speed'])
  await page.locator('.selection').getByLabel('temperature', { exact: true }).uncheck()
  await title(page, t, 'Wind (km/h)')
  await beat()
  await page.getByRole('button', { name: t('WidgetSettings.done'), exact: true }).click()

  // 9: both selected (Ctrl+click), aligned at the top
  await first.click({ position: { x: 10, y: 10 } })
  await second.click({ position: { x: 10, y: 10 }, modifiers: ['Control'] })
  const top = page.getByTitle(t('layoutsBase:Align.top'), { exact: true })
  await top.waitFor()
  await top.click()
  await beat()
  await shot('08-ausrichten', { mark: [page.locator('.align-bar'), first, second] })

  // 10: undo - and redo
  const undo = page.getByRole('button', { name: t('Header.undoLabel'), exact: true })
  await undo.click()
  await beat()
  await shot('09-rueckgaengig', { mark: undo })
  await page.getByRole('button', { name: t('Header.redoLabel'), exact: true }).click()

  // 11: view mode
  const view = page.getByRole('button', { name: t('Header.view'), exact: true })
  await view.click()
  await page.waitForURL((url) => !url.pathname.endsWith('/edit'))
  await beat()
  await shot('10-ansicht', { mark: view })
}
