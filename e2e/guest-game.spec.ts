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
    await expect(page.getByText(/BUST! (Pisteet palautettu|Score restored)/)).toBeVisible();
    // [AI] Bust näkyy myös edellisen vuoron rivillä, ja pisteet palautuvat vuoron alkuun.
    await expect(page.getByTestId('turn-history')).toContainText('BUST');
    await expect(page.getByTestId('turn-history')).toContainText('101 → 101');
  });

  test('vuoron jälkeen heitetty tulos jää näkyviin tarkistusta varten', async ({ page }) => {
    await startGuestGame(page);
    await page.getByRole('button', { name: 'T20', exact: true }).click(); // 101 -> 41
    await page.getByRole('button', { name: '5', exact: true }).click(); // 41 -> 36
    await expect(page.getByTestId('turn-history')).toHaveCount(0); // vuoro kesken
    await page.getByRole('button', { name: '1', exact: true }).click(); // 36 -> 35, vuoro päättyy
    const last = page.getByTestId('turn-history');
    await expect(last).toContainText('T20 · S5 · S1');
    await expect(last).toContainText('66');
    await expect(last).toContainText('101 → 35');
    await page.getByRole('button', { name: '1', exact: true }).click(); // seuraava vuoro alkaa
    // [AI] Edellinen vuoro pysyy näkyvissä seuraavan vuoron ajan.
    await expect(page.getByTestId('turn-history')).toContainText('T20 · S5 · S1');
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

  test('vuoron summa: kirjaus, mahdoton summa, kumoaminen ja lopetus tikkamäärällä', async ({ page }) => {
    await startGuestGame(page);
    await page.getByTestId('turn-total-mode').click();
    const digit = (d: string) => page.getByRole('button', { name: d, exact: true }).click();
    const submit = page.getByTestId('turn-total-submit');

    // Mahdoton summa jää korjattavaksi
    await digit('1'); await digit('7'); await digit('9');
    await submit.click();
    await expect(page.getByTestId('turn-total-message')).toContainText('179');
    await page.getByRole('button', { name: /Poista numero|Delete digit/ }).click();
    await page.getByRole('button', { name: /Poista numero|Delete digit/ }).click();
    await page.getByRole('button', { name: /Poista numero|Delete digit/ }).click();

    // 60 -> 41, edellinen vuoro näyttää summan
    await digit('6'); await digit('0');
    await submit.click();
    await expect(page.getByText('41', { exact: true }).first()).toBeVisible();
    await expect(page.getByTestId('turn-history')).toContainText('101 → 41');

    // Kumoaminen palauttaa koko vuoron
    await page.getByRole('button', { name: /Kumoa viimeisin tikka|Undo last dart/ }).click();
    await expect(page.getByText('101', { exact: true }).first()).toBeVisible();
    await digit('6'); await digit('0');
    await submit.click();

    // Lopetus 41: kysytään tikkamäärä, yksi tikka ei ole mahdollinen
    await digit('4'); await digit('1');
    await submit.click();
    await expect(page.getByTestId('checkout-darts-1')).toBeDisabled();
    await page.getByTestId('checkout-darts-2').click();
    await expect(page.getByText(/Ottelu päättynyt|Match Finished/)).toBeVisible();
  });

  test('vuoron summa: näppäimistö ei kirjaa lopetusikkunan läpi', async ({ page }) => {
    await startGuestGame(page);
    await page.getByTestId('turn-total-mode').click();
    await page.keyboard.type('60'); // 101 -> 41
    await page.keyboard.press('Enter');
    await page.keyboard.type('41');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('checkout-darts-2')).toBeVisible();
    await page.keyboard.type('2');
    await page.keyboard.press('Enter'); // kohdistus on Peruuta-napissa: ikkuna sulkeutuu
    await expect(page.getByTestId('checkout-darts-2')).toBeHidden();
    await expect(page.getByTestId('turn-history')).toContainText('101 → 41');
  });

  test('vuoron summa: BUST-nappi palauttaa pisteet ja summa estyy kesken vuoron', async ({ page }) => {
    await startGuestGame(page);
    await page.getByRole('button', { name: 'T20', exact: true }).click(); // 101 -> 41, vuoro kesken
    await page.getByTestId('turn-total-mode').click();
    await expect(page.getByTestId('turn-total-message')).toContainText(/vuoron alussa|start of a visit/);
    await expect(page.getByTestId('turn-total-bust')).toBeDisabled();
    await page.getByRole('button', { name: /Kumoa viimeisin tikka|Undo last dart/ }).click(); // takaisin 101
    await expect(page.getByTestId('turn-total-bust')).toBeEnabled(); // 101:stä voi bustata
    await page.getByTestId('turn-total-bust').click();
    await expect(page.getByTestId('turn-history')).toContainText('BUST');
    await expect(page.getByTestId('turn-history')).toContainText('101 → 101');
  });

  test('pelihistoriassa näkyy ottelun infolaatikko ja ottelukohtaiset tilastot', async ({ page }) => {
    await startGuestGame(page);
    await page.getByRole('button', { name: 'T20', exact: true }).click(); // 101 -> 41
    await page.getByRole('button', { name: '1', exact: true }).click(); // 41 -> 40
    await page.getByRole('button', { name: 'D20', exact: true }).click(); // 40 -> 0
    await expect(page.getByText(/Ottelu päättynyt|Match Finished/)).toBeVisible();
    await page.getByRole('button', { name: /Palaa etusivulle|Return to Dashboard/ }).click();
    await page.getByRole('button', { name: /^(Pelihistoria|Match History)$/ }).first().click();
    await page.getByRole('button', { name: /Expand match details/ }).first().click();
    const info = page.getByTestId('match-info');
    await expect(info).toContainText(/Formaatti|Format/);
    await expect(info).toContainText(/harjoitus|practice/);
    const stats = page.getByTestId('match-player-stats-0');
    await expect(stats).toContainText(/Ensimmäiset 9|First 9/);
    await expect(stats).toContainText('100% (1/1)');
    await expect(stats).toContainText(/3 (tikkaa|darts)/);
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

  test('JDC Challenge: Shanghai-bonus, tuplat ja Bull sekä lopputulos 57 tikan jälkeen', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Pelaa vieraana|Play as guest/ }).click();
    await page.getByRole('button', { name: /^(Harjoittelu|Training)$/ }).first().click();
    await page.getByRole('button', { name: /^(Aloita JDC Challenge|Start JDC Challenge)$/ }).click();
    await expect(page.getByTestId('jdc-target')).toHaveText('10');

    // Shanghai 10: single, double, triple -> 60 + 100.
    await page.getByTestId('jdc-single').click();
    await page.getByTestId('jdc-double').click();
    await page.getByTestId('jdc-triple').click();
    await expect(page.getByTestId('jdc-score')).toHaveText('160');
    await expect(page.getByTestId('jdc-target')).toHaveText('11');

    // Loput Shanghai 11–15 ohi (näppäimistöllä), sitten tuplat.
    for (let i = 0; i < 15; i++) await page.keyboard.press('0');
    await expect(page.getByTestId('jdc-target')).toHaveText('D1');
    await page.getByTestId('jdc-hit').click();
    await expect(page.getByTestId('jdc-score')).toHaveText('210');
    for (let i = 0; i < 19; i++) await page.getByTestId('jdc-miss').click();
    await expect(page.getByTestId('jdc-target')).toHaveText('Bull');
    await page.getByTestId('jdc-hit').click();
    await expect(page.getByTestId('jdc-score')).toHaveText('310');

    // Kumoa ja heitä uudelleen.
    await page.keyboard.press('Backspace');
    await expect(page.getByTestId('jdc-score')).toHaveText('210');
    await page.keyboard.press('1');
    await expect(page.getByTestId('jdc-target')).toHaveText('15');

    for (let i = 0; i < 18; i++) await page.getByTestId('jdc-miss').click();
    await expect(page.getByTestId('jdc-final')).toHaveText('310');
  });

  test('Shanghai-harjoitus: osumat kertoimen mukaan ja kumoaminen', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Pelaa vieraana|Play as guest/ }).click();
    await page.getByRole('button', { name: /^(Harjoittelu|Training)$/ }).first().click();
    await page.getByRole('button', { name: /^(Aloita Shanghai|Start Shanghai)$/ }).click();
    await expect(page.getByTestId('shanghai-practice-target')).toHaveText('1');
    await page.getByTestId('shanghai-practice-triple').click();
    await page.getByTestId('shanghai-practice-miss').click();
    await page.getByTestId('shanghai-practice-miss').click();
    await expect(page.getByTestId('shanghai-practice-score')).toHaveText('3');
    await expect(page.getByTestId('shanghai-practice-target')).toHaveText('2');
    await page.getByTestId('shanghai-practice-double').click();
    await expect(page.getByTestId('shanghai-practice-score')).toHaveText('7');
    await page.getByRole('button', { name: /^(Kumoa|Undo)$/ }).click();
    await expect(page.getByTestId('shanghai-practice-score')).toHaveText('3');
  });

  test('Harjoittelu kaverin kanssa: vuoro vaihtuu kolmen tikan jälkeen ja kumoaminen palaa edelliselle', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Pelaa vieraana|Play as guest/ }).click();
    await page.getByRole('button', { name: /^(Harjoittelu|Training)$/ }).first().click();
    await page.getByRole('textbox', { name: /Kaverin nimi|Friend's name/ }).fill('Kaveri');
    await page.getByRole('button', { name: /^(Lisää|Add)$/ }).click();
    await page.getByRole('button', { name: /^(Aloita Around the Clock|Start Around the Clock)$/ }).click();

    await expect(page.getByTestId('duel-player-0')).toHaveAttribute('aria-current', 'true');
    for (let i = 0; i < 3; i++) await page.keyboard.press('1');
    await expect(page.getByTestId('duel-turn')).toContainText('Kaveri');
    await expect(page.getByTestId('atc-target')).toHaveText('1');
    await expect(page.getByTestId('duel-player-0')).toContainText('3 / 20');

    // Kaverin vuoron alussa kumoaminen palaa ensimmäisen pelaajan viimeiseen tikkaan.
    await page.getByRole('button', { name: /Kumoa edellinen tikka|Undo last dart/ }).click();
    await expect(page.getByTestId('duel-player-0')).toHaveAttribute('aria-current', 'true');
    await expect(page.getByTestId('duel-player-0')).toContainText('2 / 20');
    await page.keyboard.press('0');
    await expect(page.getByTestId('duel-player-1')).toHaveAttribute('aria-current', 'true');
  });

  test('Halve-It: osuma lisää pisteet, kolme huti-tikkaa puolittaa ja peli päättyy yhdeksän kierroksen jälkeen', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Pelaa vieraana|Play as guest/ }).click();
    await page.getByRole('button', { name: /^(Harjoittelu|Training)$/ }).first().click();
    await page.getByRole('button', { name: /^(Aloita Halve-It|Start Halve-It)$/ }).click();
    await expect(page.getByTestId('halveit-score')).toHaveText('40');

    // Kierros 15: yksi triple (45) + kaksi ohi -> 85.
    await page.getByTestId('halveit-triple').click();
    await page.getByTestId('halveit-miss').click();
    await page.getByTestId('halveit-miss').click();
    await expect(page.getByTestId('halveit-score')).toHaveText('85');

    // Kierros 16: kolme ohi -> puolitus 42.
    for (let i = 0; i < 3; i++) await page.getByTestId('halveit-miss').click();
    await expect(page.getByTestId('halveit-score')).toHaveText('42');

    // Kierrokset 17-20: kolme ohi kullakin (puolitukset 21, 10, 5, 2).
    for (let i = 0; i < 12; i++) await page.getByTestId('halveit-miss').click();
    await expect(page.getByTestId('halveit-score')).toHaveText('2');

    // Tupla-kierros: D20 (40) + kaksi ohi -> 42.
    await page.getByTestId('halveit-D20').click();
    await page.getByTestId('halveit-miss').click();
    await page.getByTestId('halveit-miss').click();
    await expect(page.getByTestId('halveit-score')).toHaveText('42');

    // Tripla-kierros: T20 (60) + kaksi ohi -> 102.
    await page.getByTestId('halveit-T20').click();
    await page.getByTestId('halveit-miss').click();
    await page.getByTestId('halveit-miss').click();
    await expect(page.getByTestId('halveit-score')).toHaveText('102');

    // Bull-kierros: Bull (50) + kaksi ohi -> 152, peli päättyy.
    await page.getByTestId('halveit-bull').click();
    await page.getByTestId('halveit-miss').click();
    await page.getByTestId('halveit-miss').click();
    await expect(page.getByTestId('halveit-final')).toHaveText('152');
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

test('kaksi suosikkituplaa: lyhin reitti suositellaan ja toinen suosikki näkyy vaihtoehtona', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Pelaa vieraana|Play as guest/ }).click();
  await page.getByRole('button', { name: /^(Asetukset|Settings)$/ }).first().click();
  await page.getByRole('button', { name: 'D16', exact: true }).click();
  await page.getByRole('button', { name: 'D20', exact: true }).click();
  await expect(page.getByText(/(Järjestys|Order): D16, D20/)).toBeVisible();

  await page.getByRole('button', { name: /^(Harjoittelu|Training)$/ }).first().click();
  await page.getByTestId('practice-start-score').fill('40');
  await page.getByRole('button', { name: /^(Aloita 40|Start 40)$/ }).click();
  await expect(page.getByTestId('checkout-alternative')).toHaveText(/S8 - D16/);
});

test('Double In: tikka ennen tuplaa ei vähennä pisteitä ja tupla avaa legin', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Pelaa vieraana|Play as guest/ }).click();
  await page.getByRole('button', { name: /Uusi ottelu|New Match/ }).first().click();
  await page.getByRole('button', { name: 'X01', exact: true }).click();
  await page.getByRole('button', { name: '301', exact: true }).click();
  await page.getByRole('button', { name: /Double In/ }).click();
  await page.getByRole('button', { name: /Master Out/ }).click();
  await page.getByRole('button', { name: /^(Aloita peli|Start Match)$/ }).click();

  await expect(page.getByTestId('double-in-hint')).toBeVisible();
  await page.getByRole('button', { name: 'T20', exact: true }).click(); // ei avausta: 301
  await expect(page.getByText('301', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'D20', exact: true }).click(); // avaus: 261
  await expect(page.getByTestId('double-in-hint')).toHaveCount(0);
  await expect(page.getByText('261', { exact: true }).first()).toBeVisible();
});

test('Cut-Throat: ylimääräinen osuma antaa pisteet vastustajalle', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Pelaa vieraana|Play as guest/ }).click();
  await page.getByRole('button', { name: /Uusi ottelu|New Match/ }).first().click();
  await page.getByRole('button', { name: 'Cricket', exact: true }).click();
  await page.getByRole('button', { name: /Cut-Throat/ }).click();
  await page.getByPlaceholder(/Lisää vieraspelaaja|Add guest player/).fill('Toinen');
  await page.getByRole('button', { name: /^(Lisää|Add)$/ }).click();
  await page.getByRole('button', { name: /^(Aloita peli|Start Match)$/ }).click();

  await expect(page.getByText('Cut-Throat', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^(Kolmoinen|Triple) 20$/ }).click();
  await page.getByRole('button', { name: /^(Tupla|Double) 20$/ }).click();
  await expect(page.getByTestId('cricket-points-0')).toHaveText('0');
  await expect(page.getByTestId('cricket-points-1')).toHaveText('40');
});

test('Shanghai-seurapeli: osumat kerrotaan kohteella ja vuoro vaihtuu', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Pelaa vieraana|Play as guest/ }).click();
  await page.getByRole('button', { name: /Uusi ottelu|New Match/ }).first().click();
  await page.getByRole('button', { name: 'Shanghai', exact: true }).click();
  await expect(page.getByRole('button', { name: /^(Aloita peli|Start Match)$/ })).toBeDisabled();
  await page.getByPlaceholder(/Lisää vieraspelaaja|Add guest player/).fill('Toinen');
  await page.getByRole('button', { name: /^(Lisää|Add)$/ }).click();
  await page.getByRole('button', { name: /^(Aloita peli|Start Match)$/ }).click();

  await expect(page.getByTestId('shanghai-target')).toHaveText('1');
  await page.getByRole('button', { name: /^(Kolmoinen|Triple)$/ }).click();
  await page.getByRole('button', { name: /^(Huti|Miss)$/ }).click();
  await page.getByRole('button', { name: /^(Huti|Miss)$/ }).click();
  await expect(page.getByTestId('shanghai-score-0')).toHaveText('3');
  await expect(page.getByTestId('party-active-player')).toHaveText('Toinen');
});

test('Killer-seurapeli: tappajan osuma vie vastustajan elämän', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Pelaa vieraana|Play as guest/ }).click();
  await page.getByRole('button', { name: /Uusi ottelu|New Match/ }).first().click();
  await page.getByRole('button', { name: 'Killer', exact: true }).click();
  await page.getByPlaceholder(/Lisää vieraspelaaja|Add guest player/).fill('Toinen');
  await page.getByRole('button', { name: /^(Lisää|Add)$/ }).click();
  await page.getByRole('button', { name: /^(Aloita peli|Start Match)$/ }).click();

  // Ensimmäinen pelaaja osuu ensin omaan tuplaansa ja sitten toisen pelaajan tuplaan.
  const own = page.getByRole('button', { name: /^D\d+ (?!Toinen)/ });
  await own.click();
  await page.getByRole('button', { name: /^D\d+ Toinen$/ }).click();
  await expect(page.getByTestId('killer-lives-1')).toHaveAttribute('aria-label', /^2 /);
});

test('Botti: heittää vuoronsa x01:ssä automaattisesti ja kumoaminen palaa omaan tikkaan', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Pelaa vieraana|Play as guest/ }).click();
  await page.getByRole('button', { name: /Uusi ottelu|New Match/ }).first().click();
  await page.getByRole('button', { name: /^(Lisää botti|Add bot)$/ }).click();
  await expect(page.getByTestId('bot-practice-note')).toBeVisible();
  await page.getByRole('button', { name: /^(Aloita peli|Start Match)$/ }).click();

  const miss = page.getByRole('button', { name: /HUTI \(0\)|MISS \(0\)/ });
  await miss.click();
  await miss.click();
  await miss.click();
  await expect(page.getByTestId('bot-throwing')).toBeVisible();
  await expect(miss).toBeDisabled();
  // Botti heittää kolme tikkaa, minkä jälkeen vuoro palaa.
  await expect(page.getByTestId('bot-throwing')).toBeHidden({ timeout: 10000 });
  await expect(miss).toBeEnabled();

  // Kumoaminen ohittaa botin tikat ja palauttaa oman viimeisen tikan vuoron.
  await page.getByRole('button', { name: /Kumoa viimeisin tikka|Undo last dart/ }).click();
  await expect(page.getByTestId('bot-throwing')).toBeHidden();
  await expect(miss).toBeEnabled();
});

test('Botti: pelaa Cricketin vuoronsa automaattisesti', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Pelaa vieraana|Play as guest/ }).click();
  await page.getByRole('button', { name: /Uusi ottelu|New Match/ }).first().click();
  await page.getByRole('button', { name: 'Cricket', exact: true }).click();
  await page.getByRole('button', { name: /^(Lisää botti|Add bot)$/ }).click();
  await page.getByRole('button', { name: /^(Aloita peli|Start Match)$/ }).click();

  await page.getByRole('button', { name: /^(Päätä vuoro|End turn)$/ }).click();
  await expect(page.getByTestId('bot-throwing')).toBeVisible();
  await expect(page.getByTestId('bot-throwing')).toBeHidden({ timeout: 10000 });
  await expect(page.getByRole('button', { name: /^(Kolmoinen|Triple) 20$/ })).toBeVisible();
  await page.getByRole('button', { name: /^(Kumoa|Undo)$/ }).click();
  await expect(page.getByTestId('bot-throwing')).toBeHidden();
});

test('121: onnistuminen yhdellä napilla kirjataan kolmella tikalla', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Pelaa vieraana|Play as guest/ }).click();
  await page.getByRole('button', { name: /^(Harjoittelu|Training)$/ }).first().click();
  await page.getByRole('button', { name: /^(Aloita 121|Start 121)$/ }).click();
  await expect(page.getByRole('button', { name: /^(1 tikka|1 dart)$/ })).toHaveCount(0);
  await page.getByTestId('checkout121-success').click();
  await expect(page.getByText(/^3 (tikkaa|darts)$/).first()).toBeVisible();
});

test('Uusi ottelu: heittojärjestystä voi vaihtaa nuolilla', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Pelaa vieraana|Play as guest/ }).click();
  await page.getByRole('button', { name: /Uusi ottelu|New Match/ }).first().click();
  await page.getByPlaceholder(/Lisää vieraspelaaja|Add guest player/).fill('Toinen');
  await page.getByRole('button', { name: /^(Lisää|Add)$/ }).click();
  await page.getByTestId('player-up-1').click();
  await expect(page.getByRole('button', { name: /^(Siirrä Toinen ylemmäs|Move Toinen up)$/ })).toBeDisabled();
  await page.getByRole('button', { name: /^(Aloita peli|Start Match)$/ }).click();
  // Toinen heittää ensin: hänen nimensä on vuorossa olevan pelaajan kohdalla.
  await expect(page.getByText('Toinen').first()).toBeVisible();
});

test('Kirjautumisnäkymässä on Google-kirjautuminen sekä kirjautumisessa että rekisteröitymisessä', async ({ page }) => {
  await page.goto('/');
  const google = page.getByRole('button', { name: /Jatka Google-tilillä|Continue with Google/ });
  await expect(google).toBeVisible();
  await page.getByRole('button', { name: /^(Rekisteröidy|Register)$/ }).click();
  await expect(google).toBeVisible();
});
