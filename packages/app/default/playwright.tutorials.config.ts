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
 * The tutorials under docs/tutorials as tests: one test per tutorial, one
 * test.step per numbered step of its README, a video of every run with
 * the step as caption. See e2e/tutorials/tutorials.spec.ts.
 *
 *   npx playwright test -c playwright.tutorials.config.ts [01]
 *
 * Environment:
 *   TUTORIAL_BASE_URL   the running app (default http://localhost:5175);
 *                       without a server there, one is started on that port
 *   TUTORIAL_LANG       UI language (default de)
 *   TUTORIAL_NET        replay (default): external services answer from the
 *                       tutorial's network.har; record: ask them and write
 *                       network.har; live: ask them, write nothing
 *   TUTORIAL_PACE       ms to hold each caption and frame (default 0; ~1500
 *                       for a video one can follow)
 *   TUTORIAL_INPUT_PAUSE ms to hold after every input - a filled field, a
 *                       chosen option (default 3000 when TUTORIAL_PACE > 0,
 *                       else 0)
 *   TUTORIAL_TYPE_DELAY ms per key, fields typed visibly (default 60 when
 *                       TUTORIAL_PACE > 0, else 0: filled at once)
 *   TUTORIAL_SLOWMO     ms between browser actions (default 0)
 *   TUTORIAL_SHOTS      1: write the README screenshots of the run
 *   TUTORIAL_FIXTURES   1: store the workspace each tutorial leaves in
 *                       docs/tutorials/scripts/fixtures/<tutorial>.json, the
 *                       start of the tutorial after it
 *   CHROME_PATH         a browser to use instead of Playwright's Chromium
 */
import process from 'node:process'
import { defineConfig, devices } from '@playwright/test'

const baseURL = process.env.TUTORIAL_BASE_URL ?? 'http://localhost:5175'
const port = Number(new URL(baseURL).port || 80)
const viewport = { width: 1440, height: 900 }

export default defineConfig({
  testDir: './e2e/tutorials',
  testMatch: /.*\.spec\.ts/,
  outputDir: '../../../test-results/tutorials',
  /* One app, one workspace per test - but one dev server for all */
  workers: 1,
  fullyParallel: false,
  timeout: 5 * 60 * 1000,
  expect: { timeout: 20_000 },
  retries: 0,
  reporter: [
    ['list'],
    ['html', { outputFolder: '../../../playwright-report/tutorials', open: 'never' }],
  ],
  use: {
    ...devices['Desktop Chrome'],
    baseURL,
    viewport,
    deviceScaleFactor: 1,
    locale: (process.env.TUTORIAL_LANG ?? 'de') === 'de' ? 'de-DE' : 'en-US',
    headless: true,
    video: { mode: 'on', size: viewport },
    trace: 'retain-on-failure',
    actionTimeout: 20_000,
    launchOptions: {
      ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
      slowMo: Number(process.env.TUTORIAL_SLOWMO ?? 0),
    },
  },
  projects: [{ name: 'chromium' }],
  webServer: {
    command: `npm run dev -- --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
