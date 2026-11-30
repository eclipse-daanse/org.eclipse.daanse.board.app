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
 * Tutorial 01, the one definition of its steps.
 *
 * Each step holds the text the README shows (German Markdown), the image
 * it shows, and what a browser does for it:
 *
 *   run(ctx)    brings the screen to what the image shows; returns the
 *               locators the orange frame goes around
 *   then(ctx)   optional: what the text asks after the image (a click)
 *   check(ctx)  what must hold afterwards - the test's assertions
 *
 * The README's step list (scripts/readme.mjs), its screenshots, the test
 * (packages/app/default/e2e/tutorials) and the video captions are all made
 * from this list, so text and test cannot drift apart.
 */
export const BOARD = 'Wetter Jena'
export const CONNECTION = 'Open-Meteo'
export const BASE_URL = 'https://api.open-meteo.com/'

export default {
  id: '01-verbindung-anlegen',
  /* An empty workspace: no earlier tutorial to start from */
  start: null,
  /* The hosts this tutorial talks to; replayed from network.har in tests */
  hosts: ['api.open-meteo.com'],
  steps: [
    {
      image: '01-start',
      alt: 'Startseite ohne Board',
      text: `Öffne die Startseite der App. Ohne Board zeigt sie „Noch kein Board“.
Klicke auf **Board anlegen**.`,
      async run({ page, t }) {
        await page.goto('/')
        const create = page.getByRole('button', { name: t('Boards.empty.create'), exact: true })
        await create.waitFor()
        return create
      },
      async then({ page, t }) {
        await page.getByRole('button', { name: t('Boards.empty.create'), exact: true }).click()
      },
      async check({ page, t, expect }) {
        await expect(page.getByRole('dialog')).toContainText(t('Boards.new.title'))
      },
    },
    {
      image: '02-neues-board',
      alt: 'Dialog „Neues Board“',
      text: `Gib als Name \`${BOARD}\` ein.
Lass bei „Ablegen in“ den vorgeschlagenen Ort stehen. Der Ort
\`BrowserFileRepo\` ist der Speicher deines Browsers.`,
      async run({ page, t }) {
        const name = page.getByRole('dialog').getByLabel(t('Boards.new.name'))
        await name.fill(BOARD)
        return name
      },
      async check({ page, t, expect }) {
        await expect(page.getByRole('dialog').getByLabel(t('Boards.new.name'))).toHaveValue(BOARD)
      },
    },
    {
      image: '03-board-offen',
      alt: 'Das neue Board im Bearbeitungsmodus',
      text: `Klicke auf **Anlegen**.
Die App öffnet die erste Seite des Boards im Modus **Bearbeiten**. Links
steht die Widget-Palette. Ganz links steht die Leiste mit den Bereichen
des Boards.`,
      async run({ page, t }) {
        await page.getByRole('dialog').getByRole('button', { name: t('common:Action.create'), exact: true }).click()
        await page.waitForURL(/\/board\/[^/]+\/pages\/[^/]+\/edit/)
        const dataArea = page.getByTitle(t('Rail.data'), { exact: true })
        await dataArea.waitFor()
        return dataArea
      },
      async check({ page, expect }) {
        await expect(page).toHaveURL(/\/board\/[^/]+\/pages\/[^/]+\/edit$/)
        await expect(page.getByText(BOARD, { exact: true }).first()).toBeVisible()
      },
    },
    {
      image: '04-verbindungen-und-daten',
      alt: 'Bereich „Verbindungen & Daten“',
      text: `Klicke in der Leiste links auf **Verbindungen & Daten** (das markierte
Symbol).
Der Bereich zeigt links einen Baum mit Verbindungen und Datenquellen.
Ein neues Board enthält schon eine Beispielverbindung
„Test Connection 01“. Du brauchst sie für die Tutorials nicht.`,
      async run({ page, t }) {
        await page.getByTitle(t('Rail.data'), { exact: true }).click()
        await page.waitForURL(/\/data/)
        return page.getByTitle(t('Tree.newConnection'), { exact: true })
      },
      async check({ page, expect }) {
        await expect(page).toHaveURL(/\/board\/[^/]+\/data/)
        await expect(page.locator('.tree')).toContainText('Test Connection 01')
      },
    },
    {
      image: '05-verbindungstyp',
      alt: 'Verbindungstyp wählen',
      text: `Klicke über dem Baum auf **Verbindung anlegen** (das Symbol mit dem
Kettenglied).
Der Dialog zeigt alle Verbindungstypen. Klicke auf **rest**.`,
      async run({ page, t }) {
        await page.getByTitle(t('Tree.newConnection'), { exact: true }).click()
        const rest = page.getByRole('dialog').getByRole('button', { name: /^rest\b/ })
        await rest.waitFor()
        return rest
      },
      async then({ page }) {
        await page.getByRole('dialog').getByRole('button', { name: /^rest\b/ }).click()
      },
      async check({ page, t, expect }) {
        await expect(page.getByRole('dialog').getByLabel(t('connectionRest:Fields.url'))).toBeVisible()
      },
    },
    {
      image: '06-rest-formular',
      alt: 'Formular der REST-Verbindung',
      text: `Fülle das Formular aus:
- **Name**: \`${CONNECTION}\`
- **Adresse**: \`${BASE_URL}\`

Die Adresse ist die Basisadresse des Dienstes. Den Pfad zu den Daten gibt
später die Datenquelle an.`,
      async run({ page, t }) {
        const dialog = page.getByRole('dialog')
        const name = dialog.getByLabel(t('Editor.name'))
        const address = dialog.getByLabel(t('connectionRest:Fields.url'))
        await name.fill(CONNECTION)
        await address.fill(BASE_URL)
        return [name, address]
      },
      async check({ page, t, expect }) {
        const dialog = page.getByRole('dialog')
        await expect(dialog.getByLabel(t('Editor.name'))).toHaveValue(CONNECTION)
        await expect(dialog.getByLabel(t('connectionRest:Fields.url'))).toHaveValue(BASE_URL)
      },
    },
    {
      image: '07-verbindung-erreichbar',
      alt: 'Die Verbindung ist angelegt und erreichbar',
      text: `Klicke auf **Anlegen**.
Die Verbindung steht jetzt im Baum. Rechts öffnen sich ihre
Einstellungen. Unter dem Feld **URL** prüft die App die Adresse. Warte, bis
dort **Erreichbar (200)** steht.`,
      async run({ page, t }) {
        await page.getByRole('dialog').getByRole('button', { name: t('Wizard.create'), exact: true }).click()
        const reachable = page.getByText(t('connectionRest:Rest.reachable', { status: 200 }), { exact: true })
        await reachable.waitFor()
        return [reachable, page.locator('.tree').getByText(CONNECTION, { exact: true })]
      },
      async check({ page, t, expect }) {
        await expect(page.getByRole('dialog')).toHaveCount(0)
        await expect(page.locator('.tree').getByText(CONNECTION, { exact: true })).toBeVisible()
        await expect(page.getByText(t('connectionRest:Rest.reachable', { status: 200 }), { exact: true })).toBeVisible()
      },
    },
  ],
}
