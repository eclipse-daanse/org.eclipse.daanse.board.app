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
 * Tutorial 13: the districts of Thuringia from the WFS of the federal
 * agency for cartography (BKG), as a WFS data source with its map
 * preview. A map widget cannot draw a WFS data source yet (#1486), so the
 * tutorial stops at the source. The step numbers match README.md.
 */
import { openBoard } from './04-tabelle.mjs'

export const CONNECTION = 'BKG Verwaltungsgebiete'
export const SOURCE = 'Landkreise Thüringen'

export default async function (ctx) {
  const { page, t, shot, beat, start } = ctx
  await start('12')
  await openBoard(ctx)

  // 1: a REST connection to the BKG geodata server
  await page.getByTitle(t('Rail.data'), { exact: true }).click()
  await page.getByTitle(t('Tree.newConnection'), { exact: true }).click()
  const wizard = page.getByRole('dialog')
  await wizard.getByRole('button', { name: /^rest\b/ }).click()
  const name = wizard.getByLabel(t('Editor.name'))
  const address = wizard.getByLabel(t('connectionRest:Fields.url'))
  await name.fill(CONNECTION)
  await address.fill('https://sgx.geodatenzentrum.de/')
  await beat()
  await shot('01-verbindung', { mark: [name, address] })
  await wizard.getByRole('button', { name: t('Wizard.create'), exact: true }).click()

  // 2: a WFS data source: which service, which feature type
  await page.getByTitle(t('Tree.newSource'), { exact: true }).click()
  const wfs = wizard.getByRole('button', { name: /^wfs\b/ })
  await wfs.click()
  const sourceName = wizard.getByLabel(t('Editor.name'))
  const connection = wizard.locator('select').filter({ hasText: CONNECTION }).first()
  await sourceName.fill(SOURCE)
  await connection.selectOption({ label: CONNECTION })
  const fields = {
    'Pfad nach der Adresse der Verbindung': 'wfs_vg250',
    'Feature-Typ': 'vg250:vg250_krs',
    'WFS-Version': '2.0.0',
    Ausgabeformat: 'application/json',
  }
  const filled = []
  for (const [label, value] of Object.entries(fields)) {
    const field = wizard.getByLabel(label, { exact: true })
    await field.fill(value)
    filled.push(field)
  }
  await beat()
  await shot('02-wfs-dienst', { mark: [sourceName, connection, ...filled] })

  // 3: coordinates in degrees, and only Thuringia (state key 16)
  const crs = wizard.getByLabel('Koordinatensystem', { exact: true })
  const cql = wizard.getByLabel('CQL-Filter', { exact: true })
  await crs.fill('EPSG:4326')
  await cql.fill("sn_l='16'")
  await crs.scrollIntoViewIfNeeded()
  await beat()
  await shot('03-filter', { mark: [crs, cql] })

  // 4: created - the preview draws the districts on a map
  await wizard.getByRole('button', { name: t('Wizard.create'), exact: true }).click()
  const count = page.getByText(/^\s*22 Features\s*$/)
  await count.waitFor({ timeout: 60_000 })
  await page.waitForTimeout(2000)
  await beat()
  await shot('04-kartenvorschau', { mark: count })

  // 5: the answer as data: tab "Einstellungen" keeps the settings
  await page.getByRole('tab', { name: t('WidgetSettings.settings'), exact: true }).click()
  await beat()
  await shot('05-einstellungen')
}
