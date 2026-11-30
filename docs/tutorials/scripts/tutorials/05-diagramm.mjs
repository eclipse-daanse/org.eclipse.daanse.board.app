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
 * Tutorial 05: a line chart of the temperature of 1 July 2026. A chart
 * reads a chart composer, a data source made from other data sources, so
 * that comes first. The step numbers match README.md.
 */
import { SOURCE as MEASUREMENTS, openBoard, resize } from './04-tabelle.mjs'

export const COMPOSED = 'Temperaturverlauf 1. Juli'

export default async function (ctx) {
  const { page, t, shot, beat, start } = ctx
  await start('04')
  await openBoard(ctx)

  // 1: a composed data source of type chart
  await page.getByTitle(t('Rail.data'), { exact: true }).click()
  await page.getByTitle(t('Tree.newSource'), { exact: true }).click()
  const wizard = page.getByRole('dialog')
  const chart = wizard.getByRole('button', { name: /^chart$/ })
  await chart.waitFor()
  await shot('01-typ-chart', { mark: [wizard.getByText(t('Datasource.groups.composed'), { exact: true }), chart] })

  // 2: only a name here
  await chart.click()
  const name = wizard.getByLabel(t('Editor.name'))
  await name.fill(COMPOSED)
  await beat()
  await shot('02-name', { mark: name })

  // 3: created - the settings say what is missing
  await wizard.getByRole('button', { name: t('Wizard.create'), exact: true }).click()
  const detail = page.locator('.data-page__detail')
  await detail.getByRole('tab', { name: t('WidgetSettings.settings'), exact: true }).click()
  const sources = detail.getByLabel(new RegExp(`^${t('composerChart:Settings.sources')}`))
  await sources.waitFor()
  await beat()
  await shot('03-einstellungen-leer', { mark: sources })

  // 4: which source, joined by what, which series, labelled by what
  await sources.selectOption({ label: MEASUREMENTS })
  const composeBy = detail.getByLabel(new RegExp(`^${t('composerChart:Settings.composeBy')}`))
  const series = detail.getByLabel(new RegExp(`^${t('composerChart:Chart.series')}`))
  const label = detail.getByLabel(new RegExp(`^${t('composerChart:Chart.labelColumn')}`))
  await composeBy.locator('option', { hasText: 'timestamp' }).waitFor({ state: 'attached' })
  await composeBy.selectOption({ label: 'timestamp' })
  await series.selectOption([{ label: 'temperature' }])
  await label.selectOption({ label: 'timestamp' })
  await beat()
  await shot('04-einstellungen', { mark: [sources, composeBy, series, label] })

  // 5: save - the pane closes (#1463); open the source again
  await detail.getByRole('button', { name: t('common:Action.save'), exact: true }).click()
  const inTree = page.locator('.tree').getByText(COMPOSED, { exact: true })
  await inTree.click()
  const make = page.getByRole('button', { name: t('Data.addWidget'), exact: true })
  await make.waitFor()
  await beat()
  await shot('05-vorschau', { mark: [inTree, make] })

  // 6: now a chart is offered
  await make.click()
  const dialog = page.getByRole('dialog')
  const tile = dialog.getByRole('button', { name: t('chart:Widget.name'), exact: true })
  await tile.click()
  await beat()
  await shot('06-diagramm-waehlen', { mark: tile })

  // 7: on the page, below the table
  await dialog.getByRole('button', { name: t('common:Action.create'), exact: true }).click()
  await page.waitForURL(/\/pages\/[^/]+\/edit/)
  const widget = page.locator('.dashboard-item').last()
  await widget.waitFor()
  await beat()
  await shot('07-diagramm-neu', { mark: widget })

  // 8: a smooth line instead of bars
  await widget.hover()
  await widget.getByTitle(t('wrapper:Actions.settings'), { exact: true }).click()
  await page.getByRole('tab', { name: t('WidgetSettings.tabs.look'), exact: true }).click()
  const type = page.getByLabel(t('chart:Form.chartType'), { exact: true })
  const tension = page.getByLabel(t('chart:Form.lineTension'), { exact: true })
  await type.selectOption({ label: 'line' })
  await tension.fill('0.35')
  await beat()
  await shot('08-linie', { mark: [type, tension] })

  // 9: axis title and date format
  const yTitle = page.getByLabel(t('chart:Form.yAxisTitle'), { exact: true })
  const format = page.getByLabel(t('chart:Form.dateDisplayFormat'), { exact: true })
  const level = page.getByLabel(t('chart:Form.xTicksHorizontal'), { exact: false })
  await yTitle.fill('Temperatur (°C)')
  await format.selectOption({ label: 'dd.MM. HH:mm' })
  await level.check()
  await yTitle.blur()
  await beat()
  await shot('09-achsen', { mark: [yTitle, level, format] })

  // 10: done, and wider
  await page.getByRole('button', { name: t('WidgetSettings.done'), exact: true }).click()
  await beat()
  await resize(page, widget, 570, 40)
  await beat()
  await shot('10-groesse', { mark: widget })

  // 11: view mode
  const view = page.getByRole('button', { name: t('Header.view'), exact: true })
  await view.click()
  await page.waitForURL((url) => !url.pathname.endsWith('/edit'))
  await beat()
  await shot('11-ansicht', { mark: widget })
}
