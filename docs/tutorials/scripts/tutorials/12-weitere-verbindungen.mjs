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
 * Tutorial 12: a GraphQL connection and data source with its GraphiQL
 * preview, and a search in the endpoint finder (GovData). RSS is left out:
 * its connection goes through a demo proxy that refuses requests (#1481).
 * The step numbers match README.md.
 */
import { openBoard } from './04-tabelle.mjs'

export const CONNECTION = 'Countries API'
export const SOURCE = 'Länder Europas'
export const QUERY = '{ countries(filter: { continent: { eq: "EU" } }) { name capital currency } }'

export default async function (ctx) {
  const { page, t, shot, beat, start } = ctx
  await start('11')
  await openBoard(ctx)

  // 1: a GraphQL connection
  await page.getByTitle(t('Rail.data'), { exact: true }).click()
  await page.getByTitle(t('Tree.newConnection'), { exact: true }).click()
  const wizard = page.getByRole('dialog')
  const graphql = wizard.getByRole('button', { name: /^graphql\b/ })
  await graphql.click()
  const name = wizard.getByLabel(t('Editor.name'))
  const url = wizard.getByLabel('Url', { exact: true })
  await name.fill(CONNECTION)
  await url.fill('https://countries.trevorblades.com/')
  await beat()
  await shot('01-graphql-verbindung', { mark: [name, url] })
  await wizard.getByRole('button', { name: t('Wizard.create'), exact: true }).click()

  // 2: a data source with a query
  await page.getByTitle(t('Tree.newSource'), { exact: true }).click()
  await wizard.getByRole('button', { name: /^graphql\b/ }).first().click()
  const sourceName = wizard.getByLabel(t('Editor.name'))
  const connection = wizard.getByLabel(t('Datasource.connection'))
  const query = wizard.getByLabel('Query', { exact: true })
  await sourceName.fill(SOURCE)
  await connection.selectOption({ label: CONNECTION })
  await query.fill(QUERY)
  await beat()
  await shot('02-graphql-datenquelle', { mark: [sourceName, connection, query] })

  // 3: the preview is GraphiQL - run the query
  await wizard.getByRole('button', { name: t('Wizard.create'), exact: true }).click()
  const run = page.locator('.graphiql-execute-button').first()
  await run.waitFor()
  /* GraphiQL loads its editor after the button shows */
  await page.waitForTimeout(3000)
  await run.click()
  await page.waitForFunction(() => document.body.innerText.includes('Andorra'), null, { timeout: 30_000 })
  await beat()
  await shot('03-graphiql', { mark: run })

  // 4: the endpoint finder: search the GovData catalogue
  await page.getByTitle(t('Tree.findEndpoints'), { exact: true }).first().click()
  const search = page.getByPlaceholder(/Wonach suchst du|What are you looking for/)
  await search.fill('Wetter')
  await search.press('Enter')
  await page.locator('.dialog').getByText(/Wetter/).nth(1).waitFor({ timeout: 30_000 })
  await beat()
  await shot('04-endpunkte-suchen', { mark: search })
}
