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
 * Tutorial 02, the one definition of its steps (see 01's tutorial.mjs for
 * the shape). It starts from the workspace tutorial 01 leaves, opens the
 * preview of the connection there, and makes a data source from a path
 * read in it.
 */
import { CONNECTION } from '../01-verbindung-anlegen/tutorial.mjs'

export const SOURCE = 'Temperatur Jena'
/* Jena: the temperature now, and hourly for the next days, in local time. */
export const PATH = 'forecast?latitude=50.93&longitude=11.59&hourly=temperature_2m&current=temperature_2m&timezone=Europe%2FBerlin'

const detail = (page) => page.locator('.data-page__detail')
const panes = (page) => detail(page).locator('.vjs-tree')
const hourlyNode = (page) =>
  panes(page)
    .first()
    .locator('.vjs-tree-node')
    .filter({ has: page.locator('.vjs-key', { hasText: /^"hourly"/ }) })
    .first()

export default {
  id: '02-datenquelle-anlegen',
  start: '01-verbindung-anlegen',
  hosts: ['api.open-meteo.com'],
  steps: [
    {
      image: '01-board-oeffnen',
      alt: 'Die Startseite mit dem Board',
      text: `Öffne die Startseite der App. Sie zeigt das Board „Wetter Jena“ aus
Tutorial 01. Klicke auf **Öffnen**.`,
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
      image: '02-verbindung-vorschau',
      alt: 'Die Vorschau der Verbindung Open-Meteo',
      text: `Klicke links in der Leiste auf **Verbindungen & Daten** und im Baum auf
**${CONNECTION}**. Die Verbindung öffnet sich auf ihrer **Vorschau**, wie am
Ende von Tutorial 01. Das Feld **Pfad** ist leer: Die App merkt sich einen
Pfad nur bis zum Neuladen der Seite.`,
      async run({ page, t }) {
        await page.getByTitle(t('Rail.data'), { exact: true }).click()
        await page.locator('.tree').getByText(CONNECTION, { exact: true }).click()
        const path = detail(page).getByLabel(t('connectionRest:Preview.path'), { exact: true })
        await path.waitFor()
        return [page.locator('.tree').getByText(CONNECTION, { exact: true }), path]
      },
      async check({ page, t, expect }) {
        await expect(page.getByRole('tab', { name: t('Data.preview'), exact: true })).toHaveAttribute('aria-selected', 'true')
        await expect(detail(page).getByLabel(t('connectionRest:Preview.path'), { exact: true })).toHaveValue('')
        await expect(detail(page).locator('[data-empty]')).toBeVisible()
      },
    },
    {
      image: '03-pfad-abrufen',
      alt: 'Die Antwort auf den Pfad mit current und hourly',
      text: `Gib als **Pfad** \`${PATH}\` ein und klicke auf **Abrufen**.
Die Antwort enthält jetzt zwei Teile: \`current\` mit der Temperatur von
jetzt und \`hourly\` mit einer Liste von Stunden und einer Liste von
Temperaturen. \`timezone=Europe%2FBerlin\` liefert alle Zeiten in
deutscher Ortszeit. Klicke auf **Datenquelle daraus anlegen**.`,
      async run({ page, t }) {
        await detail(page).getByLabel(t('connectionRest:Preview.path'), { exact: true }).fill(PATH)
        await detail(page).getByRole('button', { name: t('connectionRest:Preview.read'), exact: true }).click()
        await detail(page).getByText(t('connectionRest:Reach.pathOk', { status: 200 }), { exact: true }).waitFor()
        return detail(page).getByRole('button', { name: t('connectionRest:Preview.createDatasource'), exact: true })
      },
      async then({ page, t }) {
        await detail(page).getByRole('button', { name: t('connectionRest:Preview.createDatasource'), exact: true }).click()
      },
      async check({ page, t, expect }) {
        await expect(page.getByRole('dialog')).toContainText(t('datasourceRest:Type.name'))
      },
    },
    {
      image: '04-datenquelle-dialog',
      alt: 'Der Dialog „Datenquelle anlegen“, schon ausgefüllt',
      text: `Der Dialog **Datenquelle anlegen** ist schon ausgefüllt: Typ **REST
(JSON)**, Verbindung **${CONNECTION}**, und als **Pfad** der Pfad, den du
eben abgerufen hast. Ersetze den vorgeschlagenen Namen \`forecast\` durch
\`${SOURCE}\`.`,
      async run({ page, t }) {
        const dialog = page.getByRole('dialog')
        const name = dialog.getByLabel(t('Editor.name'))
        await name.fill(SOURCE)
        return [name, dialog.getByLabel(t('Datasource.connection')), dialog.getByLabel(t('datasourceRest:Fields.resourceUrl'), { exact: true })]
      },
      async check({ page, t, expect }) {
        const dialog = page.getByRole('dialog')
        await expect(dialog.getByLabel(t('datasourceRest:Fields.resourceUrl'), { exact: true })).toHaveValue(PATH)
        await expect(dialog.getByLabel(t('Datasource.connection')).locator('option:checked')).toHaveText(CONNECTION)
      },
    },
    {
      image: '05-vorschau',
      alt: 'Die Vorschau der Datenquelle: links die ganze Antwort, rechts was weitergeht',
      text: `Klicke auf **Anlegen**.
Die Datenquelle steht im Baum unter „${CONNECTION}“. Rechts öffnet sich die
Ansicht **Baum**. Sie zeigt die Antwort zweimal:
- links die ganze Antwort,
- rechts den Teil, den die Datenquelle weitergibt.

Noch ist nichts gewählt. Darum sind beide Seiten gleich.`,
      async run({ page, t }) {
        await page.getByRole('dialog').getByRole('button', { name: t('Wizard.create'), exact: true }).click()
        await panes(page).nth(1).waitFor()
        return detail(page).getByRole('tab', { name: t('datasourceRest:View.tree'), exact: true })
      },
      async check({ page, expect }) {
        await expect(page.locator('.tree').getByText(SOURCE, { exact: true })).toBeVisible()
        await expect(panes(page).nth(1)).toContainText('"current"')
      },
    },
    {
      image: '06-auswahl',
      alt: '„hourly“ ist gewählt',
      text: `Klicke links auf den runden Knopf vor \`"hourly"\`.
Rechts steht jetzt nur noch dieser Teil: die Liste \`time\` mit den
Stunden und die Liste \`temperature_2m\` mit den Werten. Oben erscheint
der Hinweis, dass die Änderung noch nicht gespeichert ist.`,
      async run({ page, t }) {
        await hourlyNode(page).locator('.vjs-check-controller').click()
        const unsaved = detail(page).getByText(t('Editor.unsaved'), { exact: true })
        await unsaved.waitFor()
        return [hourlyNode(page).locator('.vjs-check-controller'), panes(page).nth(1), unsaved]
      },
      async check({ page, expect }) {
        await expect(panes(page).nth(1)).not.toContainText('"current"')
        await expect(panes(page).nth(1)).toContainText('"time"')
      },
    },
    {
      image: '07-verworfen',
      alt: 'Die Auswahl ist verworfen',
      text: `Klicke im Hinweis auf **Verwerfen**.
Rechts steht wieder die ganze Antwort. Für dieses Board soll die
Datenquelle alles weitergeben: Jedes Widget wählt später selbst seinen
Teil. Die Rundanzeige in Tutorial 03 nimmt \`current\`, ein Diagramm nimmt
\`hourly\`.`,
      async run({ page, t }) {
        await detail(page).getByRole('button', { name: t('Editor.discard'), exact: true }).click()
        await detail(page).getByText(t('Editor.unsaved'), { exact: true }).waitFor({ state: 'detached' })
        return panes(page).nth(1)
      },
      async check({ page, expect }) {
        await expect(panes(page).nth(1)).toContainText('"current"')
      },
    },
    {
      image: '08-einstellungen',
      alt: 'Die Einstellungen der Datenquelle',
      text: `Klicke auf den Reiter **Einstellungen**.
Dort steht der Pfad aus Schritt 3. Das Feld **Ausgewählter Wert** ist leer:
Die Datenquelle gibt die ganze Antwort weiter. Hättest du in Schritt 7 auf
**Speichern** geklickt, stünde hier \`root.hourly\`.`,
      async run({ page, t }) {
        await detail(page).getByRole('tab', { name: t('WidgetSettings.settings'), exact: true }).click()
        const path = detail(page).getByLabel(t('datasourceRest:Fields.resourceUrl'), { exact: true })
        const selected = detail(page).getByLabel(t('datasourceRest:Fields.selectedJSONValue'), { exact: true })
        await selected.waitFor()
        return [path, selected]
      },
      async check({ page, t, expect }) {
        await expect(detail(page).getByLabel(t('datasourceRest:Fields.resourceUrl'), { exact: true })).toHaveValue(PATH)
        await expect(detail(page).getByLabel(t('datasourceRest:Fields.selectedJSONValue'), { exact: true })).toHaveValue('')
      },
    },
  ],
}
