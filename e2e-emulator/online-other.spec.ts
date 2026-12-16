/** @file Verkko-Cricket ja verkkoharjoitus kahdella tilillä sekä asetusten siirtyminen laitteelta toiselle (emulaattori). */

import { test, expect } from '@playwright/test';
import {
  createAccount,
  createCricketRoom,
  createPracticeRoom,
  expectPlayerCount,
  joinRoom,
  login,
  openAs,
  readDocFields,
  setRoomTimestamp,
  spectateRoom,
  startMatch
} from './helpers';

test('Cricket: tikka näkyy vastustajalle ja katsojalle, luovutus antaa voiton vastustajalle', async ({ browser }) => {
  const [a, b, c] = await Promise.all([createAccount('isanta'), createAccount('vieras'), createAccount('katsoja')]);
  const host = await openAs(browser, a);
  const guest = await openAs(browser, b);
  const watcher = await openAs(browser, c);

  const code = await createCricketRoom(host.page);
  await joinRoom(guest.page, code);
  await startMatch(host.page, guest.page);
  await spectateRoom(watcher.page, code);

  // Isäntä heittää T20 kahdesti: numero sulkeutuu ja ylimääräiset osumat antavat 60 pistettä.
  await host.page.getByRole('button', { name: 'Kolmoinen 20' }).click();
  await host.page.getByRole('button', { name: 'Kolmoinen 20' }).click();
  for (const p of [guest.page, watcher.page]) await expect(p.getByTestId('cricket-points-0')).toHaveText('60');
  // Vieras ja katsoja eivät voi syöttää tikkoja (katsojalla syöttöä ei ole lainkaan).
  await expect(guest.page.getByText(`Odotetaan pelaajaa ${a.nickname}...`)).toBeVisible();
  await expect(watcher.page.getByRole('button', { name: 'Kolmoinen 20' })).toHaveCount(0);

  await guest.page.getByRole('button', { name: 'Poistu', exact: true }).click();
  await guest.page.getByRole('button', { name: 'Luovuta ja poistu' }).click();
  await expect(guest.page.getByText('Luo uusi huone')).toBeVisible();
  await expect(host.page.getByTestId('cricket-winner')).toHaveText(`${a.nickname} voitti!`);
  await expect(watcher.page.getByTestId('cricket-winner')).toHaveText(`${a.nickname} voitti!`);
});

test('verkkoharjoitus: hiljainen pelaaja poistetaan 5 minuutin jälkeen ja hän saa ilmoituksen', async ({ browser }) => {
  const [a, b] = await Promise.all([createAccount('isanta'), createAccount('vieras')]);
  const host = await openAs(browser, a);
  const guest = await openAs(browser, b);

  const code = await createPracticeRoom(host.page, 'atc');
  await joinRoom(guest.page, code);
  await startMatch(host.page, guest.page);

  await host.page.getByRole('button', { name: 'Osuma', exact: true }).click();
  await expect(guest.page.getByTestId('practice-standings')).toContainText('1/');
  await expect(host.page.getByTestId('practice-idle-bar')).toHaveCount(0);

  await setRoomTimestamp('onlinePracticeRooms', code, 'lastActionAt', new Date(Date.now() - 6 * 60 * 1000));
  await host.page.getByTestId('practice-idle-bar').getByRole('button', { name: 'Poista huoneesta' }).click();
  await expect(guest.page.getByText('Sinut poistettiin huoneesta, koska et heittänyt 5 minuuttiin.')).toBeVisible();
  await expect(host.page.getByTestId('practice-standings')).not.toContainText(b.nickname);
});

test('verkkoharjoitus: kesken pelin poistuva pelaaja katoaa muiden tilanteesta', async ({ browser }) => {
  const [a, b] = await Promise.all([createAccount('isanta'), createAccount('vieras')]);
  const host = await openAs(browser, a);
  const guest = await openAs(browser, b);

  const code = await createPracticeRoom(host.page, 'atc');
  await joinRoom(guest.page, code);
  await startMatch(host.page, guest.page);
  await expect(host.page.getByTestId('practice-standings')).toContainText(b.nickname);

  await guest.page.getByRole('button', { name: 'Poistu huoneesta' }).click();
  await expect(guest.page.getByText('Luo uusi huone')).toBeVisible();
  await expect(host.page.getByTestId('practice-standings')).not.toContainText(b.nickname);
});

test('verkkoharjoitus: sivunvaihto poistaa aulasta, ja isännän sivunvaihto sulkee huoneen', async ({ browser }) => {
  const [a, b] = await Promise.all([createAccount('isanta'), createAccount('vieras')]);
  const host = await openAs(browser, a);
  const guest = await openAs(browser, b);

  const code = await createPracticeRoom(host.page, 'atc');
  await joinRoom(guest.page, code);
  await expectPlayerCount(host.page, 2);
  await guest.page.getByRole('button', { name: 'Asetukset' }).click();
  await expectPlayerCount(host.page, 1);

  await joinRoom(guest.page, code);
  await expectPlayerCount(guest.page, 2);
  await host.page.getByRole('button', { name: 'Asetukset' }).click();
  await expect(guest.page.getByText('Isäntä sulki huoneen.')).toBeVisible();
});

test('asetukset seuraavat tiliä toiselle laitteelle', async ({ browser }) => {
  const a = await createAccount('asetus');
  const first = await openAs(browser, a);
  await first.page.getByRole('button', { name: 'Asetukset' }).click();
  const modeSelect = (page: typeof first.page) => page.locator('select').filter({ has: page.locator('option[value="701"]') });
  await modeSelect(first.page).selectOption('701');

  // Odotetaan, että muutos on tallentunut pilveen, ennen kuin toinen laite kirjautuu.
  await expect
    .poll(async () => (await readDocFields(`users/${a.uid}`))?.settings?.mapValue?.fields?.defaultMode?.integerValue)
    .toBe('701');

  const context = await browser.newContext();
  const page = await context.newPage();
  await login(page, a);
  await page.getByRole('button', { name: 'Asetukset' }).click();
  await expect(modeSelect(page)).toHaveValue('701');
});
