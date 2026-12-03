# 🎯 Darts Pro

Kaksikielinen (suomi/englanti) darts-pistelaskuri ja tilastosovellus selaimeen.

**Kokeile selaimessa:** <https://darts-sovellus.web.app>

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

### Tietokone (Chrome tai Edge)

Avaa osoite ja paina osoiterivin oikeassa reunassa näkyvää asennuskuvaketta.

### Hyvä tietää

- Avaa asennettu sovellus verkossa ennen offline-käyttöä. Sen jälkeen vieraspelit toimivat myös ilman verkkoa. Fontti tallentuu vasta toisella avauskerralla.
- Kirjautuminen ja verkkopeli vaativat yhteyden. Kirjautuneena ilman verkkoa pelattu ottelu tallentuu laitteelle ja lähetetään pilveen, kun sovellus on taas käytössä verkossa. Uloskirjautuminen ennen sitä poistaa lähettämättömän ottelun.
- Uusi versio latautuu, kun sovellus avataan tai päivitetään verkossa.
- iPhonessa asennetun sovelluksen tallennustila on erillään Safarista, joten Safarissa vieraana pelatut pelit eivät näy siinä.
- Puhelimessa sovelluksen saa pois painamalla kuvaketta pitkään. Tietokoneella se poistetaan sovellusikkunan valikosta.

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


- Catch 40
