/** @file Playwrightin E2E-testien asetukset: käynnistää kehityspalvelimen ja ajaa testit Chromiumilla. */

import { defineConfig, devices } from '@playwright/test';

// Oma portti: 3000:ssa voi pyöriä toinen projekti, jota testit muuten testaisivat tämän sovelluksen sijaan.
const PORT = 3100;

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Leveä ikkuna: pikanäppäimet (T20, D20) näkyvät vain suurella näytöllä.
    viewport: { width: 1280, height: 900 },
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } }],
  webServer: {
    command: `npx vite --port=${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
