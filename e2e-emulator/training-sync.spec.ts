/** @file Harjoitushistorian pilvisynkronointi: peli seuraa tiliä laitteelta toiselle, vierailijan peli siirtyy tilille,
 * ja historian tyhjennys poistaa pelit pilvestä (emulaattori). */

import { test, expect, type Page } from '@playwright/test';
import { createAccount, login, openAs, type TestAccount } from './helpers';

const FIRESTORE_PORT = process.env.EMU_FIRESTORE_PORT || '8080';
const HISTORY_KEY = 'darts_pro_training_history_v1';

/** Pilven harjoitukset sääntöjen ohi (Firestoren REST-lista). */
async function cloudTraining(uid: string): Promise<string[]> {
  const res = await fetch(
    `http://127.0.0.1:${FIRESTORE_PORT}/v1/projects/darts-sovellus/databases/(default)/documents/users/${uid}/trainingSessions`,
    { headers: { Authorization: 'Bearer owner' } }
  );
  if (!res.ok) throw new Error(`Listaus epäonnistui: ${res.status}`);
  const body = (await res.json()) as { documents?: { name: string }[] };
  return (body.documents ?? []).map((d) => d.name.split('/').pop()!);
}

/** Pelaa Halve-It-pelin loppuun pelkillä huti-tikoilla. */
async function playHalveIt(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^(Harjoittelu|Training)$/ }).first().click();
  await page.getByRole('button', { name: /^(Aloita Halve-It|Start Halve-It)$/ }).click();
  await expect(page.getByTestId('halveit-score')).toHaveText('40');
  for (let i = 0; i < 27 && !(await page.getByTestId('halveit-final').isVisible()); i++) {
    await page.getByTestId('halveit-miss').click();
  }
  await expect(page.getByTestId('halveit-final')).toBeVisible();
}

const localIds = (page: Page) =>
  page.evaluate((key) => (JSON.parse(localStorage.getItem(key) || '[]') as { id: string; game: string }[]).map((s) => s.id), HISTORY_KEY);

test('harjoitus tallentuu tilille, seuraa toiselle laitteelle ja tyhjennys poistaa sen pilvestä', async ({ browser }) => {
  const account: TestAccount = await createAccount('treeni');
  const first = await openAs(browser, account);
  await playHalveIt(first.page);

  await expect.poll(() => cloudTraining(account.uid)).toHaveLength(1);
  const [id] = await cloudTraining(account.uid);
  expect(await localIds(first.page)).toEqual([id]);

  // Toinen laite: tyhjä selain saa pelin pilvestä kirjautuessa.
  const second = await openAs(browser, account);
  await expect.poll(() => localIds(second.page)).toEqual([id]);

  // Tyhjennys toisella laitteella poistaa pelin pilvestä.
  await second.page.getByRole('button', { name: /^(Asetukset|Settings)$/ }).first().click();
  await second.page.getByRole('button', { name: /Tyhjennä otteluhistoria|Clear match history/ }).click();
  await second.page.getByRole('button', { name: /Kyllä, poista kaikki|Yes, delete all/ }).click();
  await expect.poll(() => cloudTraining(account.uid)).toHaveLength(0);
  expect(await localIds(second.page)).toEqual([]);

  await first.context.close();
  await second.context.close();
});

test('vierailijana pelattu harjoitus siirtyy tilille kirjautuessa', async ({ browser }) => {
  const account = await createAccount('vieras');
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/');
  await page.getByRole('button', { name: /Pelaa vieraana|Play as guest/ }).click();
  await playHalveIt(page);
  expect(await localIds(page)).toHaveLength(1);

  await page.getByRole('button', { name: /^(Kirjaudu sisään|Sign in)$/ }).first().click();
  await login(page, account, '/');
  await expect.poll(() => cloudTraining(account.uid)).toHaveLength(1);
  await context.close();
});
