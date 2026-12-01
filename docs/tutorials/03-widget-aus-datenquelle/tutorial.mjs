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
 * Tutorial 03, the one definition of its steps (see 01's tutorial.mjs for
 * the shape): a page, and on it a gauge made from the data source of
 * tutorial 02, showing the temperature now.
 */
import { SOURCE } from '../02-datenquelle-anlegen/tutorial.mjs'
import { saveStep } from '../01-verbindung-anlegen/tutorial.mjs'

export const PAGE = 'Seite 1'
export const VALUE = '$value.temperature_2m'

const overlay = (page) => page.locator('section.overlay')
const widgetDialog = (page, t) => page.getByRole('dialog', { name: t('NewWidget.title', { source: SOURCE }) })
const pageDialog = (page, t) => page.getByRole('dialog', { name: t('Board.start.page'), exact: true })
const gauge = (page) => page.locator('.dashboard-item').first()
const current = (page) => overlay(page).locator('.node__pick[title="current"]')

export default {
  id: '03-widget-aus-datenquelle',
  start: '02-datenquelle-anlegen',
  hosts: ['api.open-meteo.com'],
  steps: [
    {
      image: '01-board-oeffnen',
      alt: 'Die Startseite mit dem Board',
      text: `Öffne die Startseite der App und klicke beim Board „Wetter Jena“ auf
**Öffnen**.`,
      async run({ page, t }) {
        await page.goto('/')
        const open = page.getByRole('button', { name: t('Boards.open.action'), exact: true })
        await open.waitFor()
        return open
      },
      async then({ page, t }) {
        await page.getByRole('button', { name: t('Boards.open.action'), exact: true }).click()
        await page.waitForURL(/\/board\/[^/]+$/)
      },
      async check({ page, expect }) {
        await expect(page).toHaveURL(/\/board\/[^/]+$/)
      },
    },
    {
      image: '02-keine-seite',
      alt: 'Der Dialog: das Board hat noch keine Seite',
      text: `Klicke links in der Leiste auf **Verbindungen & Daten** und im Baum auf
**${SOURCE}**. Klicke oben rechts auf **Widget daraus anlegen**.
Ein Widget braucht eine Seite, auf der es steht. Das Board hat noch keine.
Der Dialog sagt das und bietet **Seite anlegen** an. Klicke darauf.`,
      async run({ page, t }) {
        await page.getByTitle(t('Rail.data'), { exact: true }).click()
        await page.locator('.tree').getByText(SOURCE, { exact: true }).click()
        await page.getByRole('button', { name: t('Data.addWidget'), exact: true }).click()
        const dialog = widgetDialog(page, t)
        const create = dialog.getByRole('button', { name: t('Board.start.page'), exact: true })
        await create.waitFor()
        return [dialog.getByText(t('NewWidget.noPages'), { exact: true }), create]
      },
      async then({ page, t }) {
        await widgetDialog(page, t).getByRole('button', { name: t('Board.start.page'), exact: true }).click()
      },
      async check({ page, t, expect }) {
        await expect(pageDialog(page, t)).toBeVisible()
      },
    },
    {
      image: '03-seite-benennen',
      alt: 'Der Dialog „Seite anlegen“ mit dem Namen „Seite 1“',
      text: `Ein kleiner Dialog fragt nach dem Namen der Seite. Er schlägt
„${PAGE}“ vor. Lass den Namen so und klicke auf **Anlegen**.`,
      async run({ page, t }) {
        const dialog = pageDialog(page, t)
        const name = dialog.getByLabel(t('Boards.new.name'), { exact: true })
        await name.waitFor()
        /* Checked here: check() runs after then(), when the dialog is gone. */
        const suggested = await name.inputValue()
        if (suggested !== PAGE) throw new Error(`page name suggested as "${suggested}", expected "${PAGE}"`)
        return [name, dialog.getByRole('button', { name: t('common:Action.create'), exact: true })]
      },
      async then({ page, t }) {
        await pageDialog(page, t).getByRole('button', { name: t('common:Action.create'), exact: true }).click()
      },
      async check({ page, t, expect }) {
        await expect(pageDialog(page, t)).toHaveCount(0)
        await expect(widgetDialog(page, t).getByRole('button', { name: t('gauge:Widget.name'), exact: true })).toBeVisible()
      },
    },
    {
      image: '04-rundanzeige-waehlen',
      alt: 'Rundanzeige und Seite gewählt',
      text: `Der Dialog zeigt jetzt die Widgets, die diese Daten lesen können.
Unter **Auf welche Seite** steht schon die neue Seite „${PAGE}“. Klicke auf
**Rundanzeige**.`,
      async run({ page, t }) {
        const dialog = widgetDialog(page, t)
        const tile = dialog.getByRole('button', { name: t('gauge:Widget.name'), exact: true })
        await tile.click()
        return [tile, dialog.getByLabel(t('NewWidget.page'))]
      },
      async check({ page, t, expect }) {
        await expect(widgetDialog(page, t).getByLabel(t('NewWidget.page')).locator('option:checked')).toHaveText(PAGE)
      },
    },
    {
      image: '05-widget-auf-der-seite',
      alt: 'Die Rundanzeige auf der Seite, noch ohne Wert',
      hover: true,
      text: `Klicke auf **Anlegen**.
Die App öffnet die Seite im Modus **Bearbeiten**. Die Rundanzeige steht oben
links und zeigt noch „–“: Sie weiß noch nicht, welchen Wert sie zeigen soll.
Fahre mit der Maus über das Widget. Das erste Symbol der Leiste (Zahnrad)
heißt **Einstellungen**.`,
      async run({ page, t }) {
        await widgetDialog(page, t).getByRole('button', { name: t('common:Action.create'), exact: true }).click()
        await page.waitForURL(/\/pages\/[^/]+\/edit$/)
        await gauge(page).waitFor()
        await gauge(page).hover()
        const settings = gauge(page).getByTitle(t('wrapper:Actions.settings'), { exact: true })
        await settings.waitFor()
        await settings.hover()
        return settings
      },
      async check({ page, expect }) {
        await expect(gauge(page)).toContainText('–')
      },
    },
    {
      image: '06-daten',
      alt: 'Der Reiter „Daten“ mit der Antwort der Datenquelle',
      text: `Klicke auf **Einstellungen** und rechts auf den Reiter **Daten**.
Unter **Datenquelle** steht schon „${SOURCE}“. Darunter steht die Antwort
der Datenquelle als Baum.`,
      async run({ page, t }) {
        await gauge(page).getByTitle(t('wrapper:Actions.settings'), { exact: true }).click({ force: true })
        await page.getByRole('tab', { name: new RegExp(`^${t('WidgetSettings.tabs.data')}`) }).click()
        await current(page).waitFor()
        return current(page)
      },
      async check({ page, t, expect }) {
        await expect(overlay(page).getByLabel(t('WidgetSettings.datasource'), { exact: true }).locator('option:checked')).toHaveText(SOURCE)
      },
    },
    {
      image: '07-auswahl',
      alt: '„current“ ist gewählt',
      text: `Klicke im Baum auf **current**.
Unter **Das erhält das Widget** stehen jetzt nur noch die Werte von
jetzt: die Uhrzeit (\`time\`), der Abstand der Messung (\`interval\`) und
die Temperatur (\`temperature_2m\`).`,
      async run({ page, t }) {
        await current(page).click()
        const result = overlay(page)
          .getByText(t('WidgetSettings.selection.resultHead'), { exact: true })
          .locator('xpath=ancestor-or-self::*[following-sibling::*][1]/following-sibling::*[1]')
        await result.waitFor()
        return [current(page), result]
      },
      async check({ page, t, expect }) {
        const result = overlay(page)
          .getByText(t('WidgetSettings.selection.resultHead'), { exact: true })
          .locator('xpath=ancestor-or-self::*[following-sibling::*][1]/following-sibling::*[1]')
        await expect(result).toContainText('temperature_2m')
        await expect(result).not.toContainText('hourly')
      },
    },
    {
      image: '08-wert',
      alt: 'Wert und Grenzen',
      text: `Klicke auf den Reiter **Darstellung**. Fülle aus:
- **Wert**: \`${VALUE}\`
- **Untere Grenze**: \`-20\`
- **Obere Grenze**: \`40\`

\`$value\` steht für das, was das Widget bekommt. \`.temperature_2m\` wählt
daraus das Feld mit der Temperatur. Links zeigt die Vorschau sofort die
Zahl.`,
      async run({ page, t }) {
        await page.getByRole('tab', { name: t('WidgetSettings.tabs.look'), exact: true }).click()
        const value = overlay(page).getByLabel(t('gauge:Form.value'), { exact: true })
        const min = overlay(page).getByLabel(t('gauge:Form.min'), { exact: true })
        const max = overlay(page).getByLabel(t('gauge:Form.max'), { exact: true })
        await value.fill(VALUE)
        await min.fill('-20')
        await max.fill('40')
        return [value, min, max]
      },
      async check({ page, t, expect }) {
        await expect(overlay(page).getByLabel(t('gauge:Form.value'), { exact: true })).toHaveValue(VALUE)
        await expect(overlay(page).getByLabel(t('gauge:Form.max'), { exact: true })).toHaveValue('40')
      },
    },
    {
      image: '09-beschriftung',
      alt: 'Nachkommastellen, Einheit, Bildunterschrift',
      text: `Scrolle nach unten zu **Beschriftung**. Fülle aus:
- **Nachkommastellen**: \`1\`
- **Einheit**: \`°C\`
- **Bildunterschrift**: \`Jena, jetzt\``,
      async run({ page, t }) {
        const decimals = overlay(page).getByLabel(t('gauge:Form.decimals'), { exact: true })
        const unit = overlay(page).getByLabel(t('gauge:Form.unit'), { exact: true })
        const label = overlay(page).getByLabel(t('gauge:Form.label'), { exact: true })
        await decimals.fill('1')
        await unit.fill('°C')
        await label.fill('Jena, jetzt')
        await label.blur()
        return [decimals, unit, label]
      },
    },
    {
      image: '10-fertig',
      alt: 'Die Rundanzeige auf der Seite',
      text: `Klicke unten auf **Fertig**.
Die Einstellungen schließen sich. Die Rundanzeige auf der Seite zeigt
jetzt die Temperatur.`,
      async run({ page, t }) {
        await page.getByRole('button', { name: t('WidgetSettings.done'), exact: true }).click()
        await overlay(page).waitFor({ state: 'detached' })
        return gauge(page)
      },
      async check({ page, expect }) {
        await expect(gauge(page)).toContainText(/-?\d+[.,]\d\s*°C/)
        await expect(gauge(page)).toContainText('Jena, jetzt')
      },
    },
    {
      image: '11-ansicht',
      alt: 'Die fertige Seite in der Ansicht',
      text: `Klicke oben rechts auf **Ansicht**.
So sieht die Seite für alle aus, die das Board nur ansehen.`,
      async run({ page, t }) {
        const view = page.getByRole('button', { name: t('Header.view'), exact: true })
        await view.click()
        await page.waitForURL((url) => !url.pathname.endsWith('/edit'))
        return view
      },
      async check({ page, expect }) {
        await expect(page).not.toHaveURL(/\/edit$/)
        await expect(gauge(page)).toContainText(/-?\d+[.,]\d\s*°C/)
      },
    },
    saveStep('12-speichern', `Der orange Punkt daran zeigt, dass die neue Seite und die Rundanzeige noch
nicht gespeichert sind. Nach dem Klick ist der Punkt weg. Öffnest du das
Board wieder von der Startseite, steht die Rundanzeige auf „Seite 1“.`),
  ],
}
