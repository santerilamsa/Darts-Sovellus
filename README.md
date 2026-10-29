# 🎯 Darts Pro

Ammattilaistason darts-tulostaulu, automaattinen checkout-avustaja, heitto- ja sektorianalyysit sekä reaaliaikainen verkkomoninpeli.

Kehitetty modernilla teknologiapinolla: **React 19, TypeScript, Tailwind CSS, Vite ja Google Firebase (Firestore & Auth)**.

---

## 📋 Sisällysluettelo

1. [Ominaisuudet](#-pääominaisuudet)
2. [Teknologia ja arkkitehtuuri](#-teknologia-ja-arkkitehtuuri)
3. [Firebase-konfiguraatio ja tietokanta](#-firebase-konfiguraatio-ja-tietokanta)
4. [Asennus ja paikallinen kehitys (VS Code)](#-asennus-ja-paikallinen-kehitys-vs-code)
5. [Skriptit ja testaus](#-skriptit-ja-testaus)
6. [Tietoturva ja tietokantasäännöt](#-tietoturva-ja-tietokantasäännöt)
7. [Siirto GitHubiin (GitHub Migration Guide)](#-siirto-githubiin-github-migration-guide)
8. [Lisenssi](#-lisenssi)

---

## 🎯 Pääominaisuudet

- **Virallinen pistelaskumoottori:**
  - Pelimuodot: **501**, **301** ja **101**.
  - Lopetussäännöt: Virallinen **Double Out** (sekä Straight Out).
  - Täydelliset **Bust-säännöt**: Yliheitot, 1 pisteen jättö ja nollan saavuttaminen ilman tuplaa palauttavat vuoron aloituspisteet.
  - Kaikki tikkakohteet: Singlet (1–20), tuplat (1–20), triplat (1–20), 25 Outer Bull, 50 Bullseye (tupla) ja huti (0).
  - Rajoittamaton **Kumoa (Undo)** -toiminto.
- **Deterministinen Checkout-avustaja:**
  - Tunnistaa automaattisesti kaikki lopetukset 170 pisteestä alaspäin (T20, T20, Bull jne.).
  - Tunnistaa ja ilmoittaa ns. *bogey-luvut* (169, 168, 166, 165, 163, 162, 159), joita ei voi lopettaa kolmella tikalla, ja antaa setup-ohjeen tuplan petaamiseksi.
- **Yhden käden pistesyöttö:**
  - Optimoitu mobiilikäyttöön: isot kosketuspainikkeet kertoimilla (Single, Tupla, Tripla).
  - Pikanäppäimet yleisimmille heitoille (T20, T19, BULL, D20, 25).
- **Interaktiivinen SVG-tikkataulu & Lämpökartta:**
  - Matemaattisesti mitoitetut sektorit ja langat.
  - Mahdollisuus syöttää heittoja suoraan taulua napauttamalla.
  - Reaaliaikaisten heittojen osumatiheyttä visualisoiva lämpökartta ja sektorianalyysi.
- **Pelaajatilastot ja kehityskäyrät:**
  - 3 tikan keskiarvo, ensimmäisen 9 tikan keskiarvo, checkout-prosentti, 180-heitot, 140+ ja 100+ vuorot.
  - Pelaajan taitotasoluokitus (*Aloittelija* -> *Mestari (Pro)*).
- **Reaaliaikainen verkkomoninpeli (Firebase Firestore):**
  - Huonekoodipohjainen moninpeli (esim. `DART-4821`).
  - Google Sign-In -kirjautuminen.
  - Transaktiopohjainen heittolukitus: luvattomat heittäjät ja kilpailevat heitot estetään automaattisesti.
- **Kaksikielisyys:**
  - Täysi suomi (FI) oletuksena ja englanti (EN) valittavissa yhdellä klikkauksella.
- **Äänitehosteet:**
  - Viiveettömät Web Audio API -syntetisoidut tikan osumaäänet, tuplaklikkaukset, bust-summerit ja voittofanfaarit.

---

## 🛠 Teknologia ja arkkitehtuuri

| Komponentti | Teknologia |
|---|---|
| **Käyttöliittymä** | React 19, TypeScript, Tailwind CSS v4 |
| **Kuvakkeet & Animaatiot** | Lucide React, Motion, Canvas-Confetti |
| **Pistelaskumoottori** | Puhdas TypeScript ilman ulkoisia riippuvuuksia (`src/engine/scoring.ts`) |
| **Checkout-logiikka** | Deterministinen taulukko ja reittigeneraattori (`src/engine/checkouts.ts`) |
| **Tietokanta & Auth** | Google Cloud Firestore & Firebase Authentication |
| **Koonti & Dev-palvelin** | Vite 8 |

---

## ☁️ Firebase-konfiguraatio ja tietokanta

Projekti on kytketty viralliseen Google Cloud / Firebase -projektiin:

- **Firebase Project ID:** `old-ai-project`
- **Firestore Database ID:** `ai-studio-dartspro-3668fade-78c7-4e9f-802b-e367ba198f82`
- **Auth Provider:** Google Sign-In (`signInWithPopup`)
- **Pääkäyttäjä (Admin):** Testaaja (`admin@example.com`)

### Konfiguraation latausjärjestys
Sovellus lukee oletuksena projektin juuresta tiedoston `firebase-applet-config.json`.
Paikallisessa kehityksessä tai tuotannossa asetukset voidaan myös ylikirjoittaa `.env`-tiedostosta ympäristömuuttujilla:
```env
VITE_FIREBASE_PROJECT_ID="old-ai-project"
VITE_FIREBASE_FIRESTORE_DATABASE_ID="ai-studio-dartspro-3668fade-78c7-4e9f-802b-e367ba198f82"
VITE_FIREBASE_API_KEY="OMAHAKUAVAIN"
```

---

## 💻 Asennus ja paikallinen kehitys (VS Code)

### 1. Esivaatimukset
- **Node.js** v20 tai uudempi (suositus: LTS v22)
- **npm** v10 tai uudempi
- **Git**
- **Visual Studio Code**

### 2. Kloonaus ja riippuvuuksien asennus
```bash
# Kloonaa repositorio
git clone https://github.com/<sinun-kayttajatunnus>/darts-pro.git
cd darts-pro

# Asenna npm-paketit
npm install
```

### 3. Ympäristömuuttujat
Kopioi mallitiedosto paikalliseksi konfiguraatioksi:
```bash
cp .env.example .env
```
*(Huom. `firebase-applet-config.json` on jo valmiiksi määritetty, joten sovellus toimii heti ilman lisäkonfiguraatiota!)*

### 4. Käynnistä kehityspalvelin
```bash
npm run dev
```
Avaa selain osoitteessa **`http://localhost:3000`**.

---

## 🧪 Skriptit ja testaus

Projektissa on sisäänrakennettu kattava automaattitestisarja:

```bash
# Aja kaikki testit (pistelaskenta + Firebase-integraatio)
npm test

# Aja vain darts-sääntöjen ja heittojen yksikkötestit (21 testiä)
npm run test:scoring

# Aja vain Firebase-tallennuksen ja moninpelitransaktioiden testit (12 testiä)
npm run test:firebase

# Suorita TypeScript-tyyppitarkastus
npm run lint

# Rakenna optimoitu tuotantoversio (dist/)
npm run build

# Esikatsele tuotantoversiota paikallisesti
npm run preview
```

---

## 🔒 Tietoturva ja tietokantasäännöt

Projektin tietoturvasäännöt on määritelty tiedostossa `firestore.rules`:
1. **Default-deny:** Kaikki tietokantapyynnöt on oletuksena estetty, ellei niitä ole erikseen sallittu.
2. **Yksityisyyden suoja (PII):** Käyttäjien sähköpostiosoitteiden massalataus (`list`) on estetty tavallisilta käyttäjiltä tietojen kalastelun estämiseksi.
3. **Multiplayer Turn Gating:** Verkkohuoneen ottelutilaa voivat muokata vain huoneen isäntä tai pelaaja, jonka vuoro on kyseisellä hetkellä heittää.
4. **Atomiset transaktiot:** Heitot päivitetään Firestore-transaktion kautta, mikä eliminoi päällekkäiset heitot ja kilpailevat tilamuutokset.
5. **Roolipohjainen hallinta (RBAC):** Järjestelmänvalvojan oikeudet todennetaan tietokannan `/admins/{uid}` -dokumenteilla ja varmennetuilla tunnuksilla.

---

## 🚀 Siirto GitHubiin (GitHub Migration Guide)

Voit siirtää nykyisen koodikannan omaan GitHub-varastoosi seuraavasti:

### Vaihe 1: Luo uusi repositorio GitHubissa
1. Kirjaudu [GitHubiin](https://github.com/).
2. Luo uusi repositorio nimellä **`darts-pro`**.
3. **Älä** valitse automaattista README-, `.gitignore`- tai lisenssiluontia (ne ovat jo valmiina tässä projektissa).

### Vaihe 2: Alusta ja lähetä paikallisesti (VS Code Terminalissa)
```bash
# Varmista, että olet projektin juurikansiossa
cd darts-pro

# Alusta git-varasto (jos ei vielä alustettu)
git init

# Lisää kaikki tiedostot (.gitignore jättää automaattisesti salaisuudet ja node_modulesit pois)
git add .

# Tee ensitalletus
git commit -m "feat: Darts Pro initial release with Firebase integration and tournament scoring"

# Aseta päähaaran nimi
git branch -M main

# Yhdistä GitHub-repositorioosi (korvaa omalla osoitteellasi)
git remote add origin https://github.com/<sinun-kayttajatunnus>/darts-pro.git

# Lähetä koodi GitHubiin
git push -u origin main
```

### Vaihe 3: Työskentelyn jatkaminen VS Codessa
1. Avaa projektikansio VS Codessa (`code .`).
2. Suositellut VS Code -laajennukset:
   - **Tailwind CSS IntelliSense**
   - **ESLint**
   - **Pretty TypeScript Errors**
3. Voit tehdä muutoksia, ajaa testejä komennolla `npm test` ja käynnistää palvelimen komennolla `npm run dev`.

---

## 📄 Lisenssi

Apache-2.0. Copyright (c) 2026 Rakennuttaja Kompetenssi Oy / Testaaja.
