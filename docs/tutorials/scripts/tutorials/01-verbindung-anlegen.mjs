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
 * Tutorial 01: create a board, then a REST connection to Open-Meteo, and
 * see that it is reachable. The step numbers match README.md.
 */
export const BOARD = 'Wetter Jena'
export const CONNECTION = 'Open-Meteo'
export const BASE_URL = 'https://api.open-meteo.com/'

export default async function ({ page, t, shot, beat }) {
  // 1: the launcher of an empty workspace
  await page.goto('/')
  const create = page.getByRole('button', { name: t('Boards.empty.create'), exact: true })
  await create.waitFor()
  await shot('01-start', { mark: create })

  // 2: name the board
  await create.click()
  const naming = page.getByRole('dialog')
  const name = naming.getByLabel(t('Boards.new.name'))
  await name.fill(BOARD)
  await beat()
  await shot('02-neues-board', { mark: name })

  // 3: the board opens on its first page, in edit mode
  await naming.getByRole('button', { name: t('common:Action.create'), exact: true }).click()
  await page.waitForURL(/\/board\/[^/]+\/pages\/[^/]+\/edit/)
  const dataArea = page.getByTitle(t('Rail.data'), { exact: true })
  await dataArea.waitFor()
  await shot('03-board-offen', { mark: dataArea })

  // 4: Connections & data
  await dataArea.click()
  await page.waitForURL(/\/data/)
  const newConnection = page.getByTitle(t('Tree.newConnection'), { exact: true })
  await beat()
  await shot('04-verbindungen-und-daten', { mark: newConnection })

  // 5: what kind of connection
  await newConnection.click()
  const wizard = page.getByRole('dialog')
  const rest = wizard.getByRole('button', { name: /^rest\b/ })
  await rest.waitFor()
  await shot('05-verbindungstyp', { mark: rest })

  // 6: name and address
  await rest.click()
  const connectionName = wizard.getByLabel(t('Editor.name'))
  const address = wizard.getByLabel(t('connectionRest:Fields.url'))
  await connectionName.fill(CONNECTION)
  await address.fill(BASE_URL)
  await beat()
  await shot('06-rest-formular', { mark: [connectionName, address] })

  // 7: created - the editor checks the address
  await wizard.getByRole('button', { name: t('Wizard.create'), exact: true }).click()
  const reachable = page.getByText(t('connectionRest:Rest.reachable', { status: 200 }), { exact: true })
  await reachable.waitFor()
  const inTree = page.locator('.tree').getByText(CONNECTION, { exact: true })
  await beat()
  await shot('07-verbindung-erreichbar', { mark: [reachable, inTree] })
}
