/** @file Kahden tilin verkkopelitestit Firebase-emulaattoreita vasten (npm run test:e2e:emulator).
 * Emulaattorit käynnistää firebase emulators:exec; tämä käynnistää sovelluksen emulaattoritilassa omaan porttiinsa. */

import { defineConfig, devices } from '@playwright/test';

// Eri portti kuin tavallisissa e2e-testeissä, jottei ilman emulaattoreita käynnissä olevaa palvelinta käytetä vahingossa.
const PORT = 3101;
const AUTH_PORT = process.env.EMU_AUTH_PORT || '9099';
const FIRESTORE_PORT = process.env.EMU_FIRESTORE_PORT || '8080';

export default defineConfig({
  testDir: './e2e-emulator',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  // Testit käyttävät omia tilejään ja huoneitaan, mutta jokainen avaa 2–3 selainta, joten rinnakkaisuutta rajoitetaan.
  workers: 2,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report-emulator' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1280, height: 900 },
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } }],
  webServer: {
    command: `npx vite --port=${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      VITE_USE_FIREBASE_EMULATORS: 'true',
      VITE_AUTH_EMULATOR_PORT: AUTH_PORT,
      VITE_FIRESTORE_EMULATOR_PORT: FIRESTORE_PORT,
    },
  },
});
