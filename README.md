# 🎯 Darts Pro

Darts-pistelaskuri ja tilastosovellus selaimeen. Sovelluksessa voi pelata virallisia x01- ja Cricket-otteluita, harjoitella yksin tai kaverin kanssa ja pelata verkossa huonekoodilla. Se seuraa kehitystä tilastojen ja lämpökartan avulla. Käyttöliittymä on suomeksi ja englanniksi, ja sovelluksen voi asentaa puhelimeen PWA:na.

**Live-demo:** <https://darts-sovellus.web.app>. Kokeile ilman tunnuksia valitsemalla **Pelaa vieraana**.

## Kuvakaappaukset

![Etusivu: avaintilastot, osumat ja viimeisimmät ottelut](docs/kuvat/etusivu.webp)

| Pelaajatilastot ja kehityskaavio | Heittojen lämpökartta |
|---|---|
| ![Pelaajatilastot, vuoropisteiden jakauma ja kehitys otteluittain](docs/kuvat/tilastot.webp) | ![Lämpökartta ja osumatilasto sektoreittain](docs/kuvat/lampokartta.webp) |

<p align="center"><img src="docs/kuvat/uusi-ottelu.png" alt="Uuden ottelun asetukset: pelimuoto, lopetussääntö ja suosikkituplat" width="420"></p>

## Pähkinänkuoressa

- **Pelilogiikka erillään käyttöliittymästä:** säännöt, pisteenlasku, lopetusreitit ja botti ovat puhtaita TypeScript-moduuleja (`src/engine`). Niille on kirjoitettu yksikkötestit.
- **Reaaliaikainen moninpeli Firestorella:** pelaajat liittyvät huoneeseen koodilla tai kutsulinkillä. Peli hoitaa luovutukset, aikakatkaisut ja uusintaottelut, ja sitä voi seurata katsojana.
- **Tietoturva Firestore-säännöillä:** säännöt määräävät, kuka saa kirjoittaa mitäkin. Ne vaativat palvelimen aikaleiman, estävät tuplaliittymisen ja suojaavat vuorohistorian. Sääntöjä testataan emulaattorissa.
- **Testit ja CI:** yksikkötestit, Playwright-selaintestit ja emulaattoritestit. Jokainen PR ajetaan GitHub Actionsissa ja saa oman esikatseluosoitteen. Main-haara julkaistaan automaattisesti Firebase Hostingiin.
- **Toimii myös ilman verkkoa:** vierastila tallentaa pelit laitteelle. Kun pelaaja kirjautuu sisään, vieraana pelatut pelit siirtyvät hänen tililleen.

## Teknologiat

| Osa | Teknologia |
|---|---|
| Käyttöliittymä | React 19, TypeScript |
| Tyylit | Tailwind CSS 4, Motion |
| Kehitys ja build | Vite |
| Kirjautuminen | Firebase Authentication (sähköposti ja Google) |
| Tietokanta | Cloud Firestore ja Firestore Security Rules |
| Julkaisu | Firebase Hosting, PWA (service worker ja manifest) |
| Testaus | omat yksikkötestit (tsx), Playwright, Firebase Emulator Suite |
| CI/CD | GitHub Actions |

## Ominaisuudet

- Viralliset x01-ottelut 301/501/701/1001: Straight In tai Double In, Double Out, Master Out tai Straight Out, erät ja legit (best of)
- Cricket (Standard ja Cut-Throat) ja harjoituksena x01 vapaalla aloituspistemäärällä
- Botti-vastustaja x01- ja Cricket-otteluihin neljällä taitotasolla; bottiottelu on harjoitusottelu
- Seurapelit Killer ja Shanghai 2–6 pelaajalle samalla laitteella (eivät vaikuta tilastoihin)
- Harjoituspelit: 121 checkout, Bob's 27, Catch 40, Around the Clock, Halve-It, Shanghai ja JDC Challenge (maksimi 3380)
- Harjoittelu kaverin kanssa samalla laitteella (2–4 pelaajaa) kaikissa harjoituspeleissä, kumoaminen mukana
- Tilastot: 3 tikan keskiarvo, ensimmäiset 9 tikkaa ja checkout-% otteluittain, kehityskaavio trendiviivalla, ottelun tietoruutu, tuplatilastot ja suosikkituplien vertailu, lämpökartta
- Checkout-ehdotukset: enintään kolme suosikkituplaa ja 0–3 vaihtoehtoista reittiä
- Verkkomoninpeli huonekoodilla: x01 (kaikki aloitus- ja lopetussäännöt sekä best of), Cricket sekä Halve-It, Around the Clock, Shanghai ja JDC Challenge kaksintaisteluna
- Ääniohjaus x01-peliin (esim. "heitin 85", "tupla 20", "peru") ja MCP-palvelin, jonka kautta tekoälyagentti voi kirjata heittoja (`mcp/`)
- Julkinen tulostaulu: kirjautuneet pelaajat näkevät toistensa 301/501-yhteenvedot
- Vierastila ilman kirjautumista; vieraana pelatut pelit siirtyvät tilille kirjautuessa
- Asennettava PWA, joka toimii vieraspeleissä myös ilman verkkoa
- Harjoitusottelut eivät vaikuta tilastoihin eikä tulostauluun

## Testit

- `npm run lint` ja `npm test`: tyyppitarkistus ja yksikkötestit
- `npm run test:e2e`: selaintestit vierastilassa (ei Firebasea)
- `npm run test:rules:emulator`: Firestore-säännöt emulaattorissa
- `npm run test:e2e:emulator`: verkkopeli kahdella tai kolmella tilillä Auth- ja Firestore-emulaattoria vasten (luovutus, aikakatkaisu, aulasta poistuminen, uusinta, katsoja, kutsulinkki, Cricket, verkkoharjoitus, asetusten synkronointi). Testitilit luodaan emulaattoriin, joten oikeaan tietokantaan ei kirjoiteta mitään.

Emulaattorit vaativat Javan (JDK 21). Jos oletusportit (8080, 9099) ovat varattuja, aja emulaattorit omalla asetustiedostolla ja kerro portit testeille muuttujilla `EMU_FIRESTORE_PORT` ja `EMU_AUTH_PORT`.

## CI ja julkaisu

| Työnkulku | Milloin | Mitä tekee |
|---|---|---|
| `ci.yml` | jokainen PR ja push mainiin | tyyppitarkistus, yksikkötestit, tuotantobuild, Playwright-testit ja Firestore-sääntötestit emulaattorissa |
| `firebase-hosting-pull-request.yml` | PR | julkaisee PR:n omaan esikatselukanavaan, jotta muutosta voi kokeilla ennen yhdistämistä |
| `firebase-hosting-merge.yml` | push mainiin | ajaa tarkistukset ja julkaisee sivuston sekä Firestore-säännöt tuotantoon |

Kaikki muutokset tehdään omissa haaroissaan, ja ne yhdistetään mainiin pull requestin kautta.

## Paikallinen kehitys

```powershell
npm install
npm run dev
```

Sovellus käynnistyy osoitteeseen <http://localhost:3000>.

## Asennus puhelimeen tai tabletille

Sovellus on PWA, eli sen voi asentaa suoraan selaimesta ilman sovelluskauppaa. Osoite on <https://darts-sovellus.web.app>.

### Android (Chrome)

1. Avaa osoite Chromessa.
2. Avaa valikko (⋮) oikeasta yläkulmasta.
3. Valitse **Asenna sovellus** (joissain puhelimissa **Lisää aloitusnäytölle**) ja vahvista.

### iPhone ja iPad (Safari)

1. Avaa osoite Safarissa.
2. Paina **Jaa**-painiketta (neliö, josta lähtee nuoli ylös).
3. Valitse **Lisää Koti-valikkoon** ja paina **Lisää**.
