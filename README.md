# 🎯 Darts Pro

Kaksikielinen (suomi/englanti) darts-pistelaskuri ja tilastosovellus selaimeen.

https://darts-sovellus.web.app

## Teknologiapino

| Osa | Teknologia |
|---|---|
| Käyttöliittymä | React 19, TypeScript |
| Tyylit | Tailwind CSS 4 |
| Kehitys ja build | Vite |
| Kirjautuminen | Firebase Authentication |
| Tietokanta | Cloud Firestore |
| CI | GitHub Actions |

## Asennus ja käynnistys

Vaatimukset: **Node.js** (CI käyttää versiota 24) ja **npm**.

```bash
git clone https://github.com/santerilamsa/Darts-Sovellus.git
cd Darts-Sovellus
npm install
npm run dev
```

Sovellus aukeaa osoitteessa <http://localhost:3000>.

### Firebase-asetukset

Firebasen web-avain ei ole salainen, vaan se vain tunnistaa projektin selaimessa ja näkyy kaikissa julkaistuissa Firebase-sovelluksissa. Tietoturva perustuu Firebase Authenticationiin ja Firestore-sääntöihin, jotka estävät oletuksena kaiken pääsyn.

Sovellus lukee Firebase-asetukset tiedostosta `firebase-applet-config.json` (projekti `darts-sovellus`), joten kehityskäyttöön ei tarvita erillisiä asetuksia. Omaa Firebase-projektia varten kopioi `firebase-applet-config.example.json` nimellä `firebase-applet-config.json` ja täytä arvot. Ota projektissa käyttöön Email/Password-kirjautuminen ja Firestore, ja julkaise säännöt tiedostosta `firestore.rules`. Ympäristömuuttujien malli on `.env.example`.

### Komennot

| Komento | Kuvaus |
|---|---|
| `npm run dev` | Käynnistää kehityspalvelimen |
| `npm run build` | Tekee tuotantobuildin (`dist/`) |
| `npm run lint` | Tyyppitarkistus |
| `npm test` | Ajaa yksikkötestit |
| `npm run test:e2e` | Ajaa Playwright-päästä päähän -testit selaimessa |
| `npm run test:rules:emulator` | Testaa Firestore-säännöt Firebase-emulaattorilla |

## Jatkokehitysehdotukset

- Harjoituspelit: 121 checkout, Around the World (= Around the Clock), Halve It
- Useampi suosikkitupla ja useampi reittivaihtoehto
- Ylläpitäjän näkymä ja järjestelmäasetukset
- Pistelaskennan tarkistus palvelimella (Cloud Functions) ja Firebase App Check
- Sähköpostivahvistus rekisteröitymisessä
- PWA
- Botti-vastustaja
- Checkout-harjoitus
- Vapaa aloituspistemäärä (esim. 701)
- Catch 40
