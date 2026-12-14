/** @file Kahden tilin testien apufunktiot: testitilit Auth-emulaattoriin, kirjautuminen, huoneen luonti ja liittyminen. */

import { Browser, BrowserContext, Page, expect } from '@playwright/test';

const AUTH_PORT = process.env.EMU_AUTH_PORT || '9099';
const FIRESTORE_PORT = process.env.EMU_FIRESTORE_PORT || '8080';
const PROJECT_ID = 'darts-sovellus';

export interface TestAccount {
  email: string;
  password: string;
  // Nimimerkki, joka valitaan ensimmäisellä kirjautumisella.
  nickname: string;
  uid: string;
}

/** Luo uuden tilin Auth-emulaattoriin. Jokainen testi käyttää omia tilejään, joten testit eivät häiritse toisiaan. */
export async function createAccount(prefix: string): Promise<TestAccount> {
  const nickname = `${prefix}${Math.random().toString(36).slice(2, 7)}`;
  const email = `${nickname}@example.test`;
  const password = 'salasana123';
  const res = await fetch(
    `http://127.0.0.1:${AUTH_PORT}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=emulator`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true })
    }
  );
  if (!res.ok) throw new Error(`Testitilin luonti epäonnistui: ${res.status} ${await res.text()}`);
  const { localId } = (await res.json()) as { localId: string };
  return { email, password, nickname, uid: localId };
}

/**
 * Muuttaa huoneen kenttää suoraan emulaattorissa sääntöjen ohi ("Bearer owner"). Käytetään vain tilanteisiin,
 * joita ei voi odottaa testissä, kuten 5 minuutin hiljaisuuteen.
 */
export async function setRoomTimestamp(collection: string, roomCode: string, field: string, date: Date): Promise<void> {
  const url =
    `http://127.0.0.1:${FIRESTORE_PORT}/v1/projects/${PROJECT_ID}/databases/(default)/documents/` +
    `${collection}/${encodeURIComponent(roomCode)}?updateMask.fieldPaths=${field}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ fields: { [field]: { timestampValue: date.toISOString() } } })
  });
  if (!res.ok) throw new Error(`Huoneen päivitys epäonnistui: ${res.status} ${await res.text()}`);
}

/** Lukee dokumentin kentät emulaattorista sääntöjen ohi (Firestoren REST-muoto). Palauttaa null, jos dokumenttia ei ole. */
export async function readDocFields(path: string): Promise<Record<string, any> | null> {
  const res = await fetch(
    `http://127.0.0.1:${FIRESTORE_PORT}/v1/projects/${PROJECT_ID}/databases/(default)/documents/${path}`,
    { headers: { Authorization: 'Bearer owner' } }
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Dokumentin luku epäonnistui: ${res.status} ${await res.text()}`);
  return ((await res.json()) as { fields?: Record<string, any> }).fields ?? {};
}

/** Kirjautuu sähköpostilla etusivun lomakkeella ja odottaa, että sovellus on auki. */
export async function login(page: Page, account: TestAccount, path = '/'): Promise<void> {
  await page.goto(path);
  await page.locator('#email').fill(account.email);
  await page.locator('#password').fill(account.password);
  await page.getByRole('button', { name: 'Kirjaudu', exact: true }).click();
  // Ensimmäisellä kirjautumisella uusi tili valitsee nimimerkin; myöhemmin sovellus aukeaa suoraan.
  const menu = page.getByRole('button', { name: 'Verkkomoninpeli' }).first();
  const nickname = page.getByLabel('Nimimerkki');
  await expect(menu.or(nickname)).toBeVisible();
  if (await nickname.isVisible()) {
    await nickname.fill(account.nickname);
    await page.getByRole('button', { name: 'Jatka' }).click();
  }
  await expect(menu).toBeVisible();
}

/** Uusi selainkonteksti (oma selainistunto ja muisti) kirjautuneena annetulla tilillä. */
export async function openAs(browser: Browser, account: TestAccount): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await login(page, account);
  return { context, page };
}

export async function openMultiplayer(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Verkkomoninpeli' }).first().click();
  await expect(page.getByText('Luo uusi huone')).toBeVisible();
}

/** Luo 101-harjoitusottelun (yksi legi, Double Out) ja palauttaa huonekoodin. */
export async function createX01Room(page: Page): Promise<string> {
  await openMultiplayer(page);
  await page.locator('#mp-practice').selectOption('101');
  await page.locator('#mp-legs').selectOption('1');
  await page.getByRole('button', { name: 'Luo pelihuone' }).click();
  return readRoomCode(page);
}

/** Luo Cricket-huoneen ja palauttaa huonekoodin. */
export async function createCricketRoom(page: Page): Promise<string> {
  await openMultiplayer(page);
  await page.getByRole('button', { name: 'Cricket', exact: true }).click();
  await page.getByRole('button', { name: 'Luo pelihuone' }).click();
  return readRoomCode(page);
}

/** Luo verkkoharjoitushuoneen (esim. 'atc') ja palauttaa huonekoodin. */
export async function createPracticeRoom(page: Page, game: string): Promise<string> {
  await openMultiplayer(page);
  await page.locator('#mp-practice').selectOption(game);
  await page.getByRole('button', { name: 'Luo pelihuone' }).click();
  return readRoomCode(page);
}

async function readRoomCode(page: Page): Promise<string> {
  const code = page.getByText(/^DART-[A-Z0-9]{6}$/).first();
  await expect(code).toBeVisible();
  return (await code.textContent())!.trim();
}

export async function joinRoom(page: Page, code: string): Promise<void> {
  await openMultiplayer(page);
  await page.getByPlaceholder('esim. DART-K7M2QX').fill(code);
  await page.getByRole('button', { name: 'Liity otteluun' }).click();
}

export async function spectateRoom(page: Page, code: string): Promise<void> {
  await openMultiplayer(page);
  await page.getByPlaceholder('esim. DART-K7M2QX').fill(code);
  await page.getByTestId('spectate-button').click();
}

/** Odottaa, että aulassa on annettu määrä pelaajia. */
export async function expectPlayerCount(page: Page, count: number): Promise<void> {
  await expect(page.getByText(new RegExp(`^(Liittyneet pelaajat|Pelaajat) \\(${count}\\)$`))).toBeVisible();
}

export async function startMatch(host: Page, ...others: Page[]): Promise<void> {
  for (const p of [host, ...others]) await expectPlayerCount(p, others.length + 1);
  await host.getByRole('button', { name: 'Aloita peli' }).click();
}

/** Heittää tikan x01-näppäimistöllä (esim. 'T20', 'D20' tai '1'). */
export async function throwDart(page: Page, label: string): Promise<void> {
  await page.getByRole('button', { name: label, exact: true }).click();
}
