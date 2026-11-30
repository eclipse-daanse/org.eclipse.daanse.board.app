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
 * Tutorial 03: a gauge made from the data source of tutorial 02, showing
 * the temperature now. The step numbers match README.md.
 */
import { SOURCE } from './02-datenquelle-anlegen.mjs'

export const VALUE = '$value.temperature_2m'

export default async function ({ page, t, shot, beat, replay }) {
  await replay('02')

  // 1: from the selected source, make a widget
  await page.locator('.tree').getByText(SOURCE, { exact: true }).click()
  const make = page.getByRole('button', { name: t('Data.addWidget'), exact: true })
  await make.click()
  const dialog = page.getByRole('dialog')
  const gauge = dialog.getByRole('button', { name: t('gauge:Widget.name'), exact: true })
  await gauge.waitFor()
  await shot('01-widget-waehlen', { mark: gauge })

  // 2: a gauge, on the board's only page
  await gauge.click()
  const where = dialog.getByLabel(t('NewWidget.page'))
  await beat()
  await shot('02-seite-waehlen', { mark: [gauge, where] })

  // 3: created - the page opens in edit mode, the gauge has no value yet
  await dialog.getByRole('button', { name: t('common:Action.create'), exact: true }).click()
  await page.waitForURL(/\/pages\/[^/]+\/edit/)
  const widget = page.locator('.dashboard-item').first()
  await widget.waitFor()
  await widget.hover()
  const settings = widget.getByTitle(t('wrapper:Actions.settings'), { exact: true })
  await settings.waitFor()
  await settings.hover()
  await beat()
  await shot('03-widget-auf-der-seite', { mark: settings, hover: true })

  // 4: its settings, tab Data: the answer of the source
  await settings.click()
  const dataTab = page.getByRole('tab', { name: new RegExp(`^${t('WidgetSettings.tabs.data')}`) })
  await dataTab.click()
  const current = page.locator('.node__pick[title="current"]')
  await current.waitFor()
  await beat()
  await shot('04-daten', { mark: current })

  // 5: pick "current" - the widget gets the values of now
  await current.click()
  const result = page
    .locator('.selection')
    .getByText(t('WidgetSettings.selection.resultHead'), { exact: true })
    .locator('xpath=ancestor-or-self::*[following-sibling::*][1]/following-sibling::*[1]')
  await beat()
  await shot('05-auswahl', { mark: [current, result] })

  // 6: tab Look: which value, and the range of the arc
  await page.getByRole('tab', { name: t('WidgetSettings.tabs.look'), exact: true }).click()
  const value = page.getByLabel(t('gauge:Form.value'), { exact: true })
  const min = page.getByLabel(t('gauge:Form.min'), { exact: true })
  const max = page.getByLabel(t('gauge:Form.max'), { exact: true })
  await value.fill(VALUE)
  await min.fill('-20')
  await max.fill('40')
  await beat()
  await shot('06-wert', { mark: [value, min, max] })

  // 7: the caption
  const decimals = page.getByLabel(t('gauge:Form.decimals'), { exact: true })
  const unit = page.getByLabel(t('gauge:Form.unit'), { exact: true })
  const label = page.getByLabel(t('gauge:Form.label'), { exact: true })
  await decimals.fill('1')
  await unit.fill('°C')
  await label.fill('Jena, jetzt')
  await label.blur()
  await beat()
  await shot('07-beschriftung', { mark: [decimals, unit, label] })

  // 8: done - back on the page
  await page.getByRole('button', { name: t('WidgetSettings.done'), exact: true }).click()
  await beat()
  await shot('08-fertig', { mark: widget })

  // 9: view mode
  const view = page.getByRole('button', { name: t('Header.view'), exact: true })
  await view.click()
  await page.waitForURL((url) => !url.pathname.endsWith('/edit'))
  await beat()
  await shot('09-ansicht', { mark: view })
}
