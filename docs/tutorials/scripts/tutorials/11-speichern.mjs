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
 * Tutorial 11: storing the workspace: the stored entry as it was made,
 * overwritten with the current work, downloaded, and a second entry put
 * beside it; the stored entries on the start page. The step numbers match
 * README.md.
 */
import { openBoard } from './04-tabelle.mjs'

export const BACKUP = 'wetter-jena-sicherung'

export default async function (ctx) {
  const { page, t, shot, beat, start } = ctx
  await start('10')
  await openBoard(ctx)

  // 1: the save button - "nowhere stored yet" - opens the storage dialog
  const save = page.getByRole('button', { name: t('common:Action.save'), exact: true }).first()
  await save.click()
  const dialog = page.getByRole('dialog')
  const entry = dialog.locator('button, li, [role=button]').filter({ hasText: 'Wetter' }).first()
  await entry.waitFor()
  await beat()
  await shot('01-speicher', { mark: entry })

  // 2: the stored entry holds the board as it was created
  await entry.click()
  const overwrite = dialog.getByRole('button', { name: t('Storage.overwrite'), exact: true })
  await overwrite.waitFor()
  await beat()
  await shot('02-alter-stand', { mark: dialog.locator('.figure, .figures, dl').first() })

  // 3: overwrite it with the current work
  await overwrite.click()
  await dialog.getByText(t('Storage.loaded'), { exact: true }).waitFor()
  await beat()
  await shot('03-ueberschrieben', { mark: overwrite })

  // 4: download it as a file
  const download = dialog.getByRole('button', { name: t('Storage.download'), exact: true })
  const [file] = await Promise.all([page.waitForEvent('download'), download.click()])
  await file.cancel()
  await beat()
  await shot('04-herunterladen', { mark: download })

  // 5: a second entry beside it
  await dialog.getByTitle(t('Storage.backTo', { place: 'BrowserFileRepo' }), { exact: true }).click()
  const name = dialog.getByLabel(t('Storage.create.name'), { exact: true })
  await name.fill(BACKUP)
  await dialog.getByRole('button', { name: t('Storage.create.submit'), exact: true }).click()
  /* The new entry opens, marked as loaded: Save now writes there */
  await dialog.getByRole('heading', { name: BACKUP }).waitFor()
  await dialog.getByTitle(t('Storage.backTo', { place: 'BrowserFileRepo' }), { exact: true }).click()
  const second = dialog.getByText(BACKUP, { exact: true }).first()
  await second.waitFor()
  await beat()
  await shot('05-zweiter-stand', { mark: [entry, second] })

  // 6: back on the board, the save button now names its place
  await dialog.getByRole('button', { name: t('Storage.back'), exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  await save.hover()
  await beat()
  await shot('06-speichern-knopf', { mark: save, hover: true })

  // 7: the stored entries, from the start page
  await page.goto('/')
  const storageTab = page.getByRole('tab', { name: t('Boards.storage'), exact: true })
  await storageTab.click()
  await beat()
  await shot('07-startseite-speicher', { mark: storageTab })
}
