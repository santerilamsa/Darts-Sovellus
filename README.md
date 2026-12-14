# 🎯 Darts Sovellus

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

## Teknologiapino

| Osa | Teknologia |
|---|---|
| Käyttöliittymä | React 19, TypeScript |
| Tyylit | Tailwind CSS 4 |
| Kehitys ja build | Vite |
| Kirjautuminen | Firebase Authentication |
| Tietokanta | Cloud Firestore |
| CI | GitHub Actions |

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
