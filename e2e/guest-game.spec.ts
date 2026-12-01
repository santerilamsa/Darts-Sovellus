/** @file E2E-testit vierasvuorolle: pelin aloitus, pisteiden syöttö, bust, kumoa, voitto ja pelin lopetus. Ei vaadi Firebase-kirjautumista. */

import { test, expect, Page } from '@playwright/test';

/** Avaa sovelluksen vieraana ja käynnistää yksin pelattavan 101-harjoitusottelun (yksi legi) Harjoittelu-näkymästä. */
async function startGuestGame(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /Pelaa vieraana|Play as guest/ }).click();
  await page.getByRole('button', { name: /^(Harjoittelu|Training)$/ }).first().click();
  await page.getByRole('button', { name: /^(Aloita 101|Start 101)$/ }).click();
  await expect(page.getByRole('button', { name: /Kumoa viimeisin tikka|Undo last dart/ })).toBeVisible();
}

test.describe('Vierasvuoro', () => {
  test('etusivulta pääsee pelaamaan vieraana ja uusi peli käynnistyy', async ({ page }) => {
    await startGuestGame(page);
    await expect(page.getByText('101').first()).toBeVisible();
  });

  test('tikan syöttö vähentää pisteitä', async ({ page }) => {
    await startGuestGame(page);
    await page.getByRole('button', { name: 'T20', exact: true }).click();
    await expect(page.getByText('41', { exact: true }).first()).toBeVisible();
  });

  test('bust palauttaa pisteet ja näyttää ilmoituksen', async ({ page }) => {
    await startGuestGame(page);
    await page.getByRole('button', { name: 'T20', exact: true }).click(); // 101 -> 41
    await page.getByRole('button', { name: 'T20', exact: true }).click(); // 41 - 60 = bust
    await expect(page.getByText(/BUST/)).toBeVisible();
  });

  test('kumoa-nappi on pois käytöstä ennen ensimmäistä tikkaa ja kumoaa viimeisen tikan', async ({ page }) => {
    await startGuestGame(page);
    const undo = page.getByRole('button', { name: /Kumoa viimeisin tikka|Undo last dart/ });
    await expect(undo).toBeDisabled();
    await page.getByRole('button', { name: 'T20', exact: true }).click();
    await expect(undo).toBeEnabled();
    await undo.click();
    await expect(undo).toBeDisabled();
  });

  test('lopetus tuplalla päättää ottelun ja kumoaminen estyy voiton jälkeen', async ({ page }) => {
    await startGuestGame(page);
    await page.getByRole('button', { name: 'T20', exact: true }).click(); // 101 -> 41
    await page.getByRole('button', { name: '1', exact: true }).click(); // 41 -> 40
    await page.getByRole('button', { name: 'D20', exact: true }).click(); // 40 -> 0, tupla
    await expect(page.getByText(/Ottelu päättynyt|Match Finished/)).toBeVisible();
    await expect(page.getByRole('button', { name: /Kumoa viimeisin tikka|Undo last dart/ })).toBeDisabled();
  });

  test('Uusi ottelu -ikkunassa ei ole 101:tä ja Cricket käynnistyy', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Pelaa vieraana|Play as guest/ }).click();
    await page.getByRole('button', { name: /Uusi ottelu|New Match/ }).first().click();
    await expect(page.getByRole('button', { name: '101', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Cricket', exact: true }).click();
    await page.getByRole('button', { name: /^(Aloita peli|Start Match)$/ }).click();
    await page.getByRole('button', { name: /^(Kolmoinen|Triple) 20$/ }).click();
    await expect(page.getByRole('button', { name: /^(Kumoa|Undo)$/ })).toBeEnabled();
  });

  test('Lopeta peli -painike kysyy vahvistuksen ja palauttaa valikkoon', async ({ page }) => {
    await startGuestGame(page);
    await page.getByRole('button', { name: /Lopeta peli|End game/ }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    // Peruuta sulkee ikkunan ja peli jatkuu.
    await dialog.getByRole('button', { name: /Peruuta|Cancel/ }).click();
    await expect(dialog).toBeHidden();
    // Vahvistus lopettaa pelin.
    await page.getByRole('button', { name: /Lopeta peli|End game/ }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: /Lopeta peli|End game/ }).click();
    await expect(page.getByRole('button', { name: /Uusi ottelu|New Match/ }).first()).toBeVisible();
  });
});
