/** @file Verkkoseurapelit (Killer ja Shanghai) kahdella tilillä: peli, katsoja, uusinta, luovutus, aikakatkaisu,
 * kutsulinkki ja huoneesta poistuminen (emulaattori). */

import { test, expect, Page } from '@playwright/test';
import {
  createAccount,
  expectPlayerCount,
  joinRoom,
  login,
  openAs,
  openMultiplayer,
  readDocFields,
  setRoomTimestamp,
  spectateRoom,
  startMatch,
  TestAccount
} from './helpers';

async function createPartyRoom(page: Page, game: 'killer' | 'shanghai'): Promise<string> {
  await openMultiplayer(page);
  await page.locator('#mp-party').selectOption(game);
  await page.getByRole('button', { name: 'Luo pelihuone' }).click();
  const code = page.getByText(/^DART-[A-Z0-9]{6}$/).first();
  await expect(code).toBeVisible();
  return (await code.textContent())!.trim();
}

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

/** Pelaajan tuplan painike Killerissä (numero arvotaan, joten se luetaan painikkeesta). */
const double = (page: Page, account: TestAccount) =>
  page.getByRole('button', { name: new RegExp(`^D\\d+ ${account.nickname}$`) });

test('Killer: koko peli, katsoja, uusinta ja luovutus', async ({ browser }) => {
  const [a, b, c] = await Promise.all([createAccount('isanta'), createAccount('vieras'), createAccount('katsoja')]);
  const host = await openAs(browser, a);
  const guest = await openAs(browser, b);
  const watcher = await openAs(browser, c);

  const code = await createPartyRoom(host.page, 'killer');
  await joinRoom(guest.page, code);
  await startMatch(host.page, guest.page);
  await spectateRoom(watcher.page, code);

  // Numerot ovat samat kaikilla.
  for (const i of [0, 1]) {
    const number = await host.page.getByTestId(`killer-number-${i}`).textContent();
    for (const p of [guest.page, watcher.page]) await expect(p.getByTestId(`killer-number-${i}`)).toHaveText(number!);
  }
  await expect(watcher.page.getByText('Seuraat peliä katsojana.')).toBeVisible();
  await expect(double(watcher.page, a)).toHaveCount(0);
  await expect(guest.page.getByText(`Odotetaan pelaajaa ${a.nickname}...`)).toBeVisible();
  await expect(double(guest.page, a)).toHaveCount(0);

  // Isäntä: oma tupla (tappajaksi) ja kaksi elämää vieraalta. Vieras heittää ohi, ja isäntä vie viimeisen.
  await double(host.page, a).click();
  await double(host.page, b).click();
  await double(host.page, b).click();
  for (const p of [guest.page, watcher.page]) await expect(p.getByTestId('killer-lives-1')).toHaveAttribute('aria-label', '1 elämää');
  for (let i = 0; i < 3; i++) await press(guest.page, 'Huti');
  await double(host.page, b).click();
  for (const p of [host.page, guest.page, watcher.page]) {
    await expect(p.getByTestId('party-winner')).toHaveText(`${a.nickname} voitti!`);
  }

  // Uusinta: vieras palaa samaan huoneeseen ilman toimia.
  await host.page.getByTestId('rematch-button').click();
  await startMatch(host.page, guest.page);
  await expect(guest.page.getByTestId('killer-lives-1')).toHaveAttribute('aria-label', '3 elämää');

  // Kesken pelin poistuminen on luovutus.
  await press(guest.page, 'Poistu');
  await press(guest.page, 'Luovuta ja poistu');
  await expect(guest.page.getByText('Luo uusi huone')).toBeVisible();
  await expect(host.page.getByTestId('party-winner')).toHaveText(`${a.nickname} voitti!`);
  await expect(watcher.page.getByTestId('party-winner')).toHaveText(`${a.nickname} voitti!`);

  // Isäntä poistuu päättyneestä huoneesta: huone poistetaan.
  await press(host.page, 'Poistu');
  await expect.poll(() => readDocFields(`onlinePartyRooms/${code}`)).toBeNull();
});

test('Shanghai: kutsulinkki, Shanghai-voitto, uusinta ja aikakatkaisu', async ({ browser }) => {
  const [a, b] = await Promise.all([createAccount('isanta'), createAccount('vieras')]);
  const host = await openAs(browser, a);
  const code = await createPartyRoom(host.page, 'shanghai');

  const context = await browser.newContext();
  const guest = await context.newPage();
  await login(guest, b, `/?huone=${code}`);
  await startMatch(host.page, guest);

  await press(host.page, 'Kolmoinen');
  await expect(guest.getByTestId('shanghai-score-0')).toHaveText('3');
  for (let i = 0; i < 2; i++) await press(host.page, 'Huti');
  // Vieras: yksi, tupla ja kolmoinen samalla vuorolla.
  await press(guest, 'Yksi');
  await press(guest, 'Tupla');
  await press(guest, 'Kolmoinen');
  for (const p of [host.page, guest]) await expect(p.getByTestId('party-winner')).toHaveText(`Shanghai! ${b.nickname} voitti!`);

  await host.page.getByTestId('rematch-button').click();
  await startMatch(host.page, guest);
  for (let i = 0; i < 3; i++) await press(host.page, 'Huti');
  await expect(guest.getByTestId('party-active-player')).toHaveText(b.nickname);

  // Vieras ei heitä 5 minuuttiin: isäntä merkitsee luovutuksen ja voittaa.
  await expect(host.page.getByTestId('forfeit-bar')).toHaveCount(0);
  await setRoomTimestamp('onlinePartyRooms', code, 'lastActionAt', new Date(Date.now() - 6 * 60 * 1000));
  await host.page.getByRole('button', { name: 'Merkitse luovuttaneeksi' }).click();
  for (const p of [host.page, guest]) await expect(p.getByTestId('party-winner')).toHaveText(`${a.nickname} voitti!`);
});

test('seurapeli: aulasta poistuminen ja isännän sivunvaihto', async ({ browser }) => {
  const [a, b] = await Promise.all([createAccount('isanta'), createAccount('vieras')]);
  const host = await openAs(browser, a);
  const guest = await openAs(browser, b);

  const code = await createPartyRoom(host.page, 'killer');
  await joinRoom(guest.page, code);
  await expectPlayerCount(host.page, 2);
  await press(guest.page, 'Poistu');
  await expectPlayerCount(host.page, 1);

  await joinRoom(guest.page, code);
  await expectPlayerCount(host.page, 2);
  await guest.page.getByRole('button', { name: 'Asetukset' }).click();
  await expectPlayerCount(host.page, 1);

  await joinRoom(guest.page, code);
  await expectPlayerCount(guest.page, 2);
  await host.page.getByRole('button', { name: 'Asetukset' }).click();
  await expect(guest.page.getByText('Isäntä sulki huoneen.')).toBeVisible();
});
