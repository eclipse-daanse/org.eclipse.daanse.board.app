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
 * Tutorial 14: the MDX workbench at /workbench on the public eMondrian
 * FoodMart demo: connect, run an example, look at pivot and chart, read
 * the query as a tree. Needs a browser with AbortSignal.any (Chrome 116 or
 * newer); older ones fail every XMLA request (#1487). The step numbers
 * match README.md.
 */
export default async function ({ page, shot, beat }) {
  // 1: the workbench, a frame of its own
  await page.goto('/workbench')
  const demo = page.getByRole('button', { name: /eMondrian-Demo|eMondrian demo/ })
  await demo.waitFor({ timeout: 60_000 })
  await beat()
  await shot('01-workbench', { mark: demo })

  // 2: connect to the FoodMart demo; the cube appears on the left
  await demo.click()
  const tree = page.getByText('Measures', { exact: true }).first()
  await tree.waitFor({ timeout: 60_000 })
  await beat()
  await shot('02-verbunden', { mark: [page.locator('header select').first(), tree] })

  // 3: an example query
  const examples = page.locator('select').filter({ hasText: /Beispiele|Examples/ })
  await examples.selectOption({ index: 1 })
  await beat()
  await shot('03-beispiel', { mark: examples })

  // 4: run it - the result as a pivot table
  const run = page.getByTitle(/Abfrage ausführen|Run query/)
  await run.click()
  await page.getByText(/Fertig in|Done in|\d+ Zellen|\d+ cells/).first().waitFor({ timeout: 60_000 })
  await page.waitForTimeout(1500)
  await beat()
  await shot('04-ergebnis', { mark: run })

  // 5: the same answer as a chart
  const chart = page.locator('button, [role=tab]').filter({ hasText: /^\s*(Diagramm|Chart)\s*$/ }).first()
  await chart.click()
  await page.waitForTimeout(2000)
  await beat()
  await shot('05-diagramm', { mark: chart })

  // 6: the visual builder of the query
  const builder = page.locator('button, [role=tab]').filter({ hasText: /^\s*Builder\s*$/ }).first()
  await builder.click()
  await beat()
  await shot('06-builder', { mark: builder })
}
