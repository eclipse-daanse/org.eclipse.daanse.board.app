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
export const BASE_URL = 'https://api.open-meteo.com/v1/'
export const PATH = 'forecast?latitude=50.93&longitude=11.59&current=temperature_2m'

/**
 * The last step of a tutorial that leaves the board for the next one: it
 * keeps the board, since every tutorial opens it again from the start page.
 * The button is looked up in the header: a settings panel open beside it
 * can have a button of the same name.
 */
export function saveStep(image, explanation) {
  return {
    image,
    alt: 'Das Board ist gespeichert',
    text: `Klicke oben links auf **Speichern** (das Symbol mit der Diskette).
${explanation}`,
    async run({ page, t }) {
      const save = page.getByRole('banner').getByRole('button', { name: t('common:Action.save'), exact: true })
      const pending = page.getByRole('banner').locator('button.icon-action--unsaved')
      await pending.waitFor()
      await save.click()
      await pending.waitFor({ state: 'detached' })
      return save
    },
    async check({ page, t, expect }) {
      await expect(page.getByRole('banner').getByRole('button', { name: t('common:Action.save'), exact: true })).not.toHaveClass(/icon-action--unsaved/)
    },
  }
}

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
Lass bei **Ablegen in** den vorgeschlagenen Ort **Dieser Browser** stehen:
Das Board liegt dann im Speicher dieses Browsers.`,
      async run({ page, t }) {
        const dialog = page.getByRole('dialog')
        const name = dialog.getByLabel(t('Boards.new.name'))
        await name.fill(BOARD)
        return [name, dialog.getByLabel(t('Boards.new.place'))]
      },
      async check({ page, t, expect }) {
        await expect(page.getByRole('dialog').getByLabel(t('Boards.new.name'))).toHaveValue(BOARD)
      },
    },
    {
      image: '03-erste-schritte',
      alt: 'Die Übersicht des neuen Boards mit „Erste Schritte“',
      text: `Klicke auf **Anlegen**.
Die App öffnet die **Übersicht** des Boards. Unter **Erste Schritte** steht,
was als Nächstes zu tun ist: eine Verbindung zu deinen Daten anlegen.`,
      async run({ page, t }) {
        await page.getByRole('dialog').getByRole('button', { name: t('common:Action.create'), exact: true }).click()
        const start = page.getByRole('button', { name: t('Tree.newConnection'), exact: true })
        await start.waitFor()
        return [page.getByText(t('Board.start.heading'), { exact: true }), start]
      },
      async check({ page, t, expect }) {
        await expect(page).toHaveURL(/\/board\/[^/]+$/)
        await expect(page.getByText(t('Board.start.heading'), { exact: true })).toBeVisible()
        await expect(page.getByText(BOARD, { exact: true }).first()).toBeVisible()
      },
    },
    {
      image: '04-verbindungstyp',
      alt: 'Verbindungstyp wählen',
      text: `Klicke auf **Verbindung anlegen**.
Die App wechselt zu **Verbindungen & Daten** und öffnet den Dialog
**Verbindung anlegen**. Er zeigt alle Verbindungstypen. Klicke auf **REST**.`,
      async run({ page, t }) {
        await page.getByRole('button', { name: t('Tree.newConnection'), exact: true }).click()
        const rest = page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${t('connectionRest:Type.name')}\\b`) })
        await rest.waitFor()
        return rest
      },
      async then({ page, t }) {
        await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${t('connectionRest:Type.name')}\\b`) }).click()
      },
      async check({ page, t, expect }) {
        await expect(page).toHaveURL(/\/board\/[^/]+\/data/)
        await expect(page.getByRole('dialog').getByLabel(t('connectionRest:Fields.url'))).toBeVisible()
      },
    },
    {
      image: '05-basisadresse',
      alt: 'Name und Basisadresse, darunter die Prüfung',
      text: `Fülle das Formular aus:
- **Name**: \`${CONNECTION}\`
- **Basisadresse**: \`${BASE_URL}\`

Die App prüft die Adresse, sobald du sie eingegeben hast. Sie meldet
**Server erreichbar**. Darunter steht, dass die Basisadresse selbst keine
Daten liefert (HTTP 404). Das ist bei vielen Diensten so; die Daten liegen
auf Pfaden darunter.`,
      async run({ page, t }) {
        const dialog = page.getByRole('dialog')
        const name = dialog.getByLabel(t('Editor.name'))
        const address = dialog.getByLabel(t('connectionRest:Fields.url'))
        await name.fill(CONNECTION)
        await address.fill(BASE_URL)
        const reach = dialog.getByText(t('connectionRest:Reach.answers'), { exact: true })
        await reach.waitFor()
        return [name, address, reach]
      },
      async check({ page, t, expect }) {
        const dialog = page.getByRole('dialog')
        await expect(dialog.getByLabel(t('Editor.name'))).toHaveValue(CONNECTION)
        await expect(dialog.getByLabel(t('connectionRest:Fields.url'))).toHaveValue(BASE_URL)
        await expect(dialog.getByText(t('connectionRest:Reach.answersWhy', { status: 404 }), { exact: true })).toBeVisible()
      },
    },
    {
      image: '06-vorschau',
      alt: 'Die neue Verbindung öffnet sich auf ihrer Vorschau',
      text: `Klicke auf **Anlegen**.
Die Verbindung steht jetzt links im Baum. Rechts öffnet sie sich auf der
**Vorschau**: Hier fragst du einen Pfad unter der Basisadresse ab. Noch
fragt sie nichts ab. Sie sagt, was zu tun ist, und erklärt an einem
Beispiel, wie Basisadresse und Pfad zusammen die Adresse ergeben.
**Datenquelle daraus anlegen** ist noch grau: Es gibt noch keine Antwort.`,
      async run({ page, t }) {
        await page.getByRole('dialog').getByRole('button', { name: t('Wizard.create'), exact: true }).click()
        const path = page.locator('.data-page__detail').getByLabel(t('connectionRest:Preview.path'), { exact: true })
        await path.waitFor()
        return [page.locator('.tree').getByText(CONNECTION, { exact: true }), path, page.locator('.data-page__detail [data-empty]')]
      },
      async check({ page, t, expect }) {
        const detail = page.locator('.data-page__detail')
        await expect(page.getByRole('dialog')).toHaveCount(0)
        await expect(detail.getByText(t('connectionRest:Preview.start', { action: t('connectionRest:Preview.read') }), { exact: true })).toBeVisible()
        await expect(detail.getByText(t('connectionRest:Reach.answers'), { exact: true })).toHaveCount(0)
        await expect(detail.locator('.vjs-tree, pre')).toHaveCount(0)
        await expect(detail.getByLabel(t('connectionRest:Preview.path'), { exact: true })).toHaveValue('')
        await expect(detail.getByText(t('connectionRest:Preview.example'), { exact: true })).toBeVisible()
        await expect(detail.locator('[data-known]')).toHaveCount(0)
        await expect(detail.getByRole('button', { name: t('connectionRest:Preview.createDatasource'), exact: true })).toBeDisabled()
        await expect(page.locator('.tree').getByText(CONNECTION, { exact: true })).toBeVisible()
        await expect(page.getByRole('tab', { name: t('Data.preview'), exact: true })).toHaveAttribute('aria-selected', 'true')
      },
    },
    {
      image: '07-antwort',
      alt: 'Die Antwort des Dienstes als Baum',
      text: `Gib als **Pfad** \`${PATH}\` ein und klicke auf **Abrufen**.
Die App meldet **Antwort erhalten (200)** und zeigt die Antwort als Baum:
den Ort, die Zeitzone und unter \`current\` die Temperatur von jetzt.
**Datenquelle daraus anlegen** ist jetzt blau: Dieser Pfad liefert Daten.
Die App merkt sich den Pfad in diesem Browser.`,
      async run({ page, t }) {
        const detail = page.locator('.data-page__detail')
        await detail.getByLabel(t('connectionRest:Preview.path'), { exact: true }).fill(PATH)
        await detail.getByRole('button', { name: t('connectionRest:Preview.read'), exact: true }).click()
        const ok = detail.getByText(t('connectionRest:Reach.pathOk', { status: 200 }), { exact: true })
        await ok.waitFor()
        return [ok, detail.locator('.preview__answer'), detail.getByRole('button', { name: t('connectionRest:Preview.createDatasource'), exact: true })]
      },
      async check({ page, t, expect }) {
        const detail = page.locator('.data-page__detail')
        await expect(detail.locator('.preview__answer')).toContainText('temperature_2m')
        await expect(detail.getByRole('button', { name: t('connectionRest:Preview.createDatasource'), exact: true })).toBeEnabled()
        const kept = await page.evaluate(() => localStorage.getItem('daanse.board.restPreviewPaths'))
        expect(Object.values(JSON.parse(kept ?? '{}'))).toEqual([PATH])
      },
    },
    saveStep('08-speichern', `Der orange Punkt daran zeigt: Das Board hat Änderungen, die noch nicht
gespeichert sind. Nach dem Klick zeigt das Symbol kurz einen Haken, und der
Punkt ist weg. Das Board mit der Verbindung liegt jetzt in „Dieser
Browser“. Tutorial 02 öffnet es von dort.`),
  ],
}
