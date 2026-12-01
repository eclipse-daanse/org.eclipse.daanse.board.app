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
 * Tutorial 04: hourly measurements of the DWD station Jena (Sternwarte)
 * for one fixed past day, through Bright Sky, as a data table. A fixed day
 * keeps the pictures the same on every run. The step numbers match
 * README.md.
 */
export const CONNECTION = 'Bright Sky (DWD)'
export const BASE_URL = 'https://api.brightsky.dev/'
export const SOURCE = 'Messwerte Jena 1. Juli 2026'
export const RESOURCE = 'weather?lat=50.93&lon=11.59&date=2026-07-01&tz=Europe%2FBerlin'
export const FIELDS = ['timestamp', 'temperature', 'precipitation', 'wind_speed', 'relative_humidity']

/** Opens the board of the workspace from the start page. */
export async function openBoard({ page, t }) {
  const open = page.getByRole('button', { name: t('Boards.open.action'), exact: true })
  await open.click()
  await page.waitForURL(/\/board\/[^/]+$/)
  return open
}

/** Drags the lower right corner of a selected widget by dx, dy. */
export async function resize(page, widget, dx, dy) {
  await widget.click({ position: { x: 8, y: 8 } })
  const box = await widget.boundingBox()
  const x = box.x + box.width
  const y = box.y + box.height
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 12 })
  await page.mouse.up()
}

export default async function (ctx) {
  const { page, t, shot, beat, start } = ctx
  await start('03')

  // 1: open the board
  const open = page.getByRole('button', { name: t('Boards.open.action'), exact: true })
  await open.waitFor()
  await shot('01-board-oeffnen', { mark: open })
  await openBoard(ctx)

  // 2: a second REST connection, to Bright Sky
  await page.getByTitle(t('Rail.data'), { exact: true }).click()
  await page.getByTitle(t('Tree.newConnection'), { exact: true }).click()
  const wizard = page.getByRole('dialog')
  await wizard.getByRole('button', { name: /^rest\b/ }).click()
  const name = wizard.getByLabel(t('Editor.name'))
  const address = wizard.getByLabel(t('connectionRest:Fields.url'))
  await name.fill(CONNECTION)
  await address.fill(BASE_URL)
  await beat()
  await shot('02-verbindung', { mark: [name, address] })

  // 3: created - and called unreachable, which it is not (#1447)
  await wizard.getByRole('button', { name: t('Wizard.create'), exact: true }).click()
  const status = page.getByText(t('connectionRest:Rest.unreachable', { status: 405 }), { exact: true })
  await status.waitFor()
  await beat()
  await shot('03-nicht-erreichbar', { mark: status })

  // 4: a data source for one day
  await page.getByTitle(t('Tree.newSource'), { exact: true }).click()
  await wizard.getByRole('button', { name: /^rest\b/ }).click()
  const sourceName = wizard.getByLabel(t('Editor.name'))
  const connection = wizard.getByLabel(t('Datasource.connection'))
  const path = wizard.getByLabel('Resource Url')
  await sourceName.fill(SOURCE)
  await connection.selectOption({ label: CONNECTION })
  await path.fill(RESOURCE)
  await beat()
  await shot('04-datenquelle', { mark: [sourceName, connection, path] })

  // 5: the answer holds a list "weather" - pick it
  await wizard.getByRole('button', { name: t('Wizard.create'), exact: true }).click()
  const detail = page.locator('.data-page__detail')
  const panes = detail.locator('.vjs-tree')
  await panes.first().waitFor()
  const weather = panes
    .first()
    .locator('.vjs-tree-node')
    .filter({ has: page.locator('.vjs-key', { hasText: /^"weather"/ }) })
    .first()
  await weather.locator('.vjs-check-controller').click()
  const unsaved = detail.getByText(t('Editor.unsaved'), { exact: true })
  await unsaved.waitFor()
  await beat()
  await shot('05-weather-waehlen', { mark: [weather.locator('.vjs-check-controller'), panes.nth(1)] })

  // 6: keep it
  await detail.getByRole('button', { name: t('common:Action.save'), exact: true }).first().click()
  await unsaved.waitFor({ state: 'detached' })

  // 7: a data table from it
  await page.getByRole('button', { name: t('Data.addWidget'), exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: t('tableData:Widget.name'), exact: true }).click()
  await dialog.getByRole('button', { name: t('common:Action.create'), exact: true }).click()
  await page.waitForURL(/\/pages\/[^/]+\/edit/)
  const table = page.locator('.dashboard-item').last()
  await table.waitFor()
  await beat()
  await shot('06-tabelle-neu', { mark: table })

  // 8: settings, tab Data: only five fields
  await table.hover()
  await table.getByTitle(t('wrapper:Actions.settings'), { exact: true }).click()
  await page.getByRole('tab', { name: new RegExp(`^${t('WidgetSettings.tabs.data')}`) }).click()
  const selection = page.locator('.selection')
  const boxes = FIELDS.map((field) => selection.getByLabel(field, { exact: true }))
  for (const box of boxes) await box.check()
  await beat()
  await shot('07-felder', { mark: boxes })

  // 9: done, then make it larger by its lower right corner
  await page.getByRole('button', { name: t('WidgetSettings.done'), exact: true }).click()
  await beat()
  await resize(page, table, 470, 230)
  await beat()
  await shot('08-groesse', { mark: table })

  // 10: view mode
  const view = page.getByRole('button', { name: t('Header.view'), exact: true })
  await view.click()
  await page.waitForURL((url) => !url.pathname.endsWith('/edit'))
  await beat()
  await shot('09-ansicht', { mark: view })
}
