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

- Avaa asennettu sovellus verkossa ennen offline-käyttöä. Sen jälkeen vieraspelit toimivat myös ilman verkkoa.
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

Firebase-emulaattori vaatii Javan version 21 tai uudemman.

### Julkaisu

Kun koodi viedään `main`-haaraan, GitHub Actions ajaa tyyppitarkistuksen, testit ja buildin, julkaisee sivuston Firebase Hostingiin ja julkaisee Firestore-säännöt tiedostosta `firestore.rules`. Sääntöjen julkaisu vaatii, että palvelutilillä (`FIREBASE_SERVICE_ACCOUNT_DARTS_SOVELLUS`) on rooli **Firebase Rules Admin**. Jos oikeutta ei ole, vaihe epäonnistuu kaatamatta sivuston julkaisua, ja säännöt voi julkaista käsin:

```bash
firebase deploy --only firestore:rules
```

CI:n ja julkaisun voi käynnistää myös käsin Actions-välilehdeltä (**Run workflow**).

## Ominaisuudet

- Viralliset x01-ottelut 301/501/701/1001: Straight In tai Double In, Double Out, Master Out tai Straight Out, erät ja legit (best of)
- Cricket (Standard ja Cut-Throat) ja harjoituksena x01 vapaalla aloituspistemäärällä
- Botti-vastustaja x01- ja Cricket-otteluihin neljällä taitotasolla; bottiottelu on harjoitusottelu
- Seurapelit Killer ja Shanghai 2–6 pelaajalle samalla laitteella (eivät vaikuta tilastoihin)
- Harjoituspelit: 121 checkout, Bob's 27, Catch 40, Around the Clock, Halve-It, Shanghai ja JDC Challenge (maksimi 3380)
- Harjoittelu kaverin kanssa samalla laitteella (2–4 pelaajaa) kaikissa harjoituspeleissä, kumoaminen mukana
- Tilastot: 3 tikan keskiarvo, ensimmäiset 9 tikkaa ja checkout-% otteluittain, kehityskaavio trendiviivalla, ottelun tietoruutu, tuplatilastot ja suosikkituplien vertailu, lämpökartta
- Checkout-ehdotukset: enintään kolme suosikkituplaa ja 0–3 vaihtoehtoista reittiä
- Verkkomoninpeli huonekoodilla: x01 (kaikki aloitus- ja lopetussäännöt sekä best of), Cricket sekä Halve-It ja Around the Clock kaksintaisteluna
- Julkinen tulostaulu: kirjautuneet pelaajat näkevät toistensa 301/501-yhteenvedot
- Vierastila ilman kirjautumista; vieraana pelatut pelit siirtyvät tilille kirjautuessa
- Asennettava PWA, joka toimii vieraspeleissä myös ilman verkkoa
- Harjoitusottelut eivät vaikuta tilastoihin eikä tulostauluun

## Jatkokehitysehdotukset

- Harjoituspelien pilvitallennus ja kehityskäyrät
- Pistelaskennan tarkistus palvelimella (Cloud Functions) ja Firebase App Check
- Verkkopelin luovutus ja keskeytyneiden huoneiden siivous
- Sähköpostivahvistus rekisteröitymisessä
