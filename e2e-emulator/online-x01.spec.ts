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

test('uusinta: päättymisen päivityksen ohittanut pelaaja liittyy mukaan ja saa ottelun historiaansa', async ({ browser }) => {
  const [a, b] = await Promise.all([createAccount('isanta'), createAccount('vieras')]);
  const host = await openAs(browser, a);
  const guest = await openAs(browser, b);

  const code = await createX01Room(host.page);
  await joinRoom(guest.page, code);
  await startMatch(host.page, guest.page);
  await expect(guest.page.getByText(`Odotetaan pelaajan ${a.nickname} heittoa...`)).toBeVisible();

  // Vieraan yhteys katkeaa (kuten lukitulla puhelimella), ja ottelu päättyy sekä uusinta alkaa sillä välin.
  await guest.context.setOffline(true);
  await throwDart(host.page, 'T20');
  await throwDart(host.page, '1');
  await throwDart(host.page, 'D20');
  await host.page.getByTestId('rematch-button').click();
  await expectPlayerCount(host.page, 1);
  await guest.context.setOffline(false);

  await expectPlayerCount(host.page, 2);
  await expectPlayerCount(guest.page, 2);
  await expect
    .poll(() =>
      guest.page.evaluate((winner) => {
        const history = Object.keys(localStorage)
          .map((key) => localStorage.getItem(key) ?? '')
          .filter((value) => value.includes('"winnerPlayerId"'));
        return history.some((value) => value.includes(`"winnerPlayerId":"${winner}"`));
      }, a.uid)
    )
    .toBe(true);
});

test('isännän sivunvaihto poistaa aulan', async ({ browser }) => {
  const [a, b] = await Promise.all([createAccount('isanta'), createAccount('vieras')]);
  const host = await openAs(browser, a);
  const guest = await openAs(browser, b);

  const code = await createX01Room(host.page);
  await joinRoom(guest.page, code);
  await expectPlayerCount(guest.page, 2);
  await host.page.getByRole('button', { name: 'Asetukset' }).click();
  await expect(guest.page.getByText('Isäntä sulki huoneen.')).toBeVisible();
});

test('kutsulinkki: vierastilasta kirjautuva liittyy omalla nimimerkillään', async ({ browser }) => {
  const [a, b] = await Promise.all([createAccount('isanta'), createAccount('kutsuttu')]);
  const host = await openAs(browser, a);
  const code = await createX01Room(host.page);

  // Kirjaudutaan kerran, jotta nimimerkki on jo valittu (muuten näkymä vaihtuisi nimimerkin valintaan).
  const first = await openAs(browser, b);
  await first.context.close();

  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`/?huone=${code}`);
  await page.getByRole('button', { name: /vieraana/i }).click();
  await page.getByRole('button', { name: 'Kirjaudu sisään' }).first().click();
  await page.locator('#email').fill(b.email);
  await page.locator('#password').fill(b.password);
  await page.getByRole('button', { name: 'Kirjaudu', exact: true }).click();
  await expectPlayerCount(host.page, 2);
  await expect(host.page.getByText(b.nickname, { exact: true })).toBeVisible();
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
