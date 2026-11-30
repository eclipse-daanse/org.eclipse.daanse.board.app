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
 * Tutorial 02: a REST data source on the Open-Meteo connection of
 * tutorial 01, its preview, and how a source can narrow its answer - tried
 * and discarded, because the board's widgets each pick their own part
 * (tutorial 03). The step numbers match README.md.
 */
import { CONNECTION } from './01-verbindung-anlegen.mjs'

export const SOURCE = 'Temperatur Jena'
/* Jena: the temperature now, and hourly for today and tomorrow, in local time. */
export const RESOURCE =
  'v1/forecast?latitude=50.93&longitude=11.59&current=temperature_2m&hourly=temperature_2m&forecast_days=2&timezone=Europe%2FBerlin'

export default async function ({ page, t, shot, beat, replay }) {
  await replay('01')

  // 1: what kind of data source
  const newSource = page.getByTitle(t('Tree.newSource'), { exact: true })
  await newSource.click()
  const wizard = page.getByRole('dialog')
  const rest = wizard.getByRole('button', { name: /^rest\b/ })
  await rest.waitFor()
  await shot('01-datenquellentyp', { mark: rest })

  // 2: name, connection, path
  await rest.click()
  const name = wizard.getByLabel(t('Editor.name'))
  const connection = wizard.getByLabel(t('Datasource.connection'))
  /* The model's own label: the settings of a type come from its .ecore,
    which has no translations (yet). */
  const path = wizard.getByLabel('Resource Url')
  await name.fill(SOURCE)
  await connection.selectOption({ label: CONNECTION })
  await path.fill(RESOURCE)
  await beat()
  await shot('02-rest-formular', { mark: [name, connection, path] })

  // 3: created - the preview shows the whole answer
  await wizard.getByRole('button', { name: t('Wizard.create'), exact: true }).click()
  const detail = page.locator('.data-page__detail')
  const panes = detail.locator('.vjs-tree')
  await panes.first().waitFor()
  await beat()
  await shot('03-vorschau', {
    mark: [detail.getByRole('tab', { name: t('datasourceRest:View.tree'), exact: true })],
  })

  // 4: pick "hourly" - the right pane narrows to it
  const hourly = panes
    .first()
    .locator('.vjs-tree-node')
    .filter({ has: page.locator('.vjs-key', { hasText: /^"hourly"/ }) })
    .first()
  await hourly.locator('.vjs-check-controller').click()
  const unsaved = detail.getByText(t('Editor.unsaved'), { exact: true })
  await unsaved.waitFor()
  await beat()
  await shot('04-auswahl', { mark: [hourly.locator('.vjs-check-controller'), panes.nth(1), unsaved] })

  // 5: discard it - the source hands on the whole answer
  await detail.getByRole('button', { name: t('Editor.discard'), exact: true }).click()
  await unsaved.waitFor({ state: 'detached' })
  await beat()
  await shot('05-verworfen', { mark: panes.nth(1) })

  // 6: the settings: the path, and no selected value
  await detail.getByRole('tab', { name: t('WidgetSettings.settings'), exact: true }).click()
  const selected = detail.getByLabel(t('datasourceRest:Rest.selectedValue'))
  await selected.waitFor()
  await beat()
  await shot('06-einstellungen', { mark: [detail.getByLabel(t('datasourceRest:Settings.path')), selected] })
}
