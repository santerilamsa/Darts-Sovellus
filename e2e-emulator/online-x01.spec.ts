/** @file x01-verkkopeli kahdella tilillä emulaattoria vasten: luovutus, voitto, uusinta, katsoja, aulasta
 * poistuminen, isännän sulkema huone, aikakatkaisu ja kutsulinkki. */

import { test, expect } from '@playwright/test';
import {
  createAccount,
  createX01Room,
  expectPlayerCount,
  joinRoom,
  login,
  openAs,
  setRoomTimestamp,
  spectateRoom,
  startMatch,
  throwDart
} from './helpers';

test('luovutus kesken ottelun: vastustaja voittaa ja luovuttaja palaa aulaan', async ({ browser }) => {
  const [a, b] = await Promise.all([createAccount('isanta'), createAccount('vieras')]);
  const host = await openAs(browser, a);
  const guest = await openAs(browser, b);

  const code = await createX01Room(host.page);
  await joinRoom(guest.page, code);
  await startMatch(host.page, guest.page);
  await expect(guest.page.getByText(`Odotetaan pelaajan ${a.nickname} heittoa...`)).toBeVisible();

  await guest.page.getByRole('button', { name: 'Poistu huoneesta' }).click();
  await guest.page.getByRole('button', { name: 'Luovuta ja poistu' }).click();
  await expect(guest.page.getByText('Luo uusi huone')).toBeVisible();

  await expect(host.page.getByText(`${a.nickname} voitti ottelun!`)).toBeVisible();
  await expect(host.page.getByTestId('forfeit-bar')).toContainText(`${b.nickname} luovutti.`);
});

test('voitto, uusintaottelu ja katsoja näkevät saman tilanteen', async ({ browser }) => {
  const [a, b, c] = await Promise.all([createAccount('isanta'), createAccount('vieras'), createAccount('katsoja')]);
  const host = await openAs(browser, a);
  const guest = await openAs(browser, b);
  const watcher = await openAs(browser, c);

  const code = await createX01Room(host.page);
  await joinRoom(guest.page, code);
  // Katsoja näkee odotustilan mutta ei liity pelaajaksi.
  await spectateRoom(watcher.page, code);
  await expect(watcher.page.getByTestId('spectator-waiting')).toBeVisible();
  await startMatch(host.page, guest.page);

  await expect(watcher.page.getByTestId('spectator-notice')).toContainText(a.nickname);
  await expect(watcher.page.getByRole('button', { name: 'T20', exact: true })).toHaveCount(0);

  // Isäntä heittää 101 yhdellä vuorolla: T20, 1, D20.
  await throwDart(host.page, 'T20');
  await expect(guest.page.getByText('41', { exact: true }).first()).toBeVisible();
  await expect(watcher.page.getByText('41', { exact: true }).first()).toBeVisible();
  await throwDart(host.page, '1');
  await throwDart(host.page, 'D20');

  for (const p of [host.page, guest.page, watcher.page]) {
    await expect(p.getByText(`${a.nickname} voitti ottelun!`)).toBeVisible();
  }
  // Uusinta: isäntä palauttaa huoneen aulaan, vieras liittyy automaattisesti ja katsoja jää katsojaksi.
  await host.page.getByTestId('rematch-button').click();
  await expectPlayerCount(host.page, 2);
  await expectPlayerCount(guest.page, 2);
  await expect(watcher.page.getByTestId('spectator-waiting')).toBeVisible();
  await expectPlayerCount(watcher.page, 2);
});

test('aulasta poistuminen ja välilehden sulkeminen poistavat pelaajan, isännän poistuminen sulkee huoneen', async ({ browser }) => {
  const [a, b, c] = await Promise.all([createAccount('isanta'), createAccount('vieras'), createAccount('toinen')]);
  const host = await openAs(browser, a);
  const guest = await openAs(browser, b);
  const third = await openAs(browser, c);

  const code = await createX01Room(host.page);
  await joinRoom(guest.page, code);
  await expectPlayerCount(host.page, 2);
  await guest.page.getByRole('button', { name: 'Poistu', exact: true }).click();
  await expect(guest.page.getByText('Luo uusi huone')).toBeVisible();
  await expectPlayerCount(host.page, 1);

  // Välilehden sulkeminen aulassa (pagehide + keepalive-pyyntö).
  await joinRoom(third.page, code);
  await expectPlayerCount(host.page, 2);
  await third.page.close({ runBeforeUnload: true });
  await expectPlayerCount(host.page, 1);

  await joinRoom(guest.page, code);
  await expectPlayerCount(guest.page, 2);
  await host.page.getByRole('button', { name: 'Poistu', exact: true }).click();
  await expect(guest.page.getByText('Isäntä sulki huoneen.')).toBeVisible();
});

test('aikakatkaisu: 5 minuuttia hiljaa ollut vuorossa oleva pelaaja merkitään luovuttaneeksi', async ({ browser }) => {
  const [a, b] = await Promise.all([createAccount('isanta'), createAccount('vieras')]);
  const host = await openAs(browser, a);
  const guest = await openAs(browser, b);

  const code = await createX01Room(host.page);
  await joinRoom(guest.page, code);
  await startMatch(host.page, guest.page);
  await expect(guest.page.getByText(`Odotetaan pelaajan ${a.nickname} heittoa...`)).toBeVisible();
  // Vuorossa oleva isäntä ei ole oma eikä vielä aikakatkaistu, joten painiketta ei ole.
  await expect(guest.page.getByRole('button', { name: 'Merkitse luovuttaneeksi' })).toHaveCount(0);

  await setRoomTimestamp('onlineRooms', code, 'lastActionAt', new Date(Date.now() - 6 * 60 * 1000));
  await guest.page.getByRole('button', { name: 'Merkitse luovuttaneeksi' }).click();
  await expect(guest.page.getByText(`${b.nickname} voitti ottelun!`)).toBeVisible();
  await expect(host.page.getByText(`${b.nickname} voitti ottelun!`)).toBeVisible();
  await expect(host.page.getByTestId('forfeit-bar')).toContainText('Sinut on merkitty luovuttaneeksi.');
});

test('kutsulinkki: kirjautumaton avaa linkin ja liittyy huoneeseen kirjautumisen jälkeen', async ({ browser }) => {
  const [a, b] = await Promise.all([createAccount('isanta'), createAccount('kutsuttu')]);
  const host = await openAs(browser, a);
  const code = await createX01Room(host.page);

  const context = await browser.newContext();
  const page = await context.newPage();
  await login(page, b, `/?huone=${code}`);
  await expect(page.getByText(code, { exact: true })).toBeVisible();
  await expectPlayerCount(page, 2);
  await expectPlayerCount(host.page, 2);
});
