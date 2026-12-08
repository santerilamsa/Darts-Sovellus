# Testausraportti 8.12.2026

Testattu versio: `main`, commit `1c2308b` (PR #27 mukana).

## Yhteenveto

Automaattiset testit menevät läpi, mutta tekoälyavusteisessa koodikatselmoinnissa löytyi 16 vikaa, joita testit eivät kata: 1 vakava, 7 keskitason ja 8 pientä.

| Testi | Komento | Tulos |
|---|---|---|
| Tyyppitarkistus | `npm run lint` | läpi |
| Yksikkötestit | `npm test` | läpi |
| Selaintestit (vierastila) | `npm run test:e2e` (`--workers=2`) | 24/24 läpi |
| Firestore-säännöt emulaattorissa | `npm run test:rules:emulator` (JDK 21) | läpi |

**Ei testattu:** kirjautuneen käyttäjän polut oikeassa käyttöliittymässä, verkkopeli kahdella tilillä, puhelinlaitteet ja asennettu PWA.

**Varmistus-sarakkeen merkinnät:**

- **ajettu** = vika toistettiin ajamalla koodia
- **koodista** = suorituspolku jäljitettiin ja tarkistettiin toiseen kertaan
- **kertaalleen** = jäljitetty koodista vain kerran, varmista ennen korjausta

## Vakava

| # | Vika | Missä | Varmistus |
|---|---|---|---|
| V1 | Uloskirjautuminen tai tilin vaihto hävittää pysyvästi ottelut, joita ei ole vielä saatu pilveen. `clearUserData` poistaa historian ja lähetysjonon, eikä käyttäjää varoiteta. | `src/engine/storage.ts` (`clearUserData`), `src/App.tsx` | ajettu |

**Korjausehdotus:** yritä lähettää jono ennen uloskirjautumista ja kysy vahvistus, jos otteluita jää lähettämättä. Tilin vaihtuessa säilytä jonossa olevat ottelut käyttäjäkohtaisesti.

## Keskitaso

| # | Vika | Missä | Varmistus |
|---|---|---|---|
| K1 | 701- ja 1001-ottelut eivät mene pilveen, vaikka säännöt sallivat ne ja ne lasketaan tilastoihin. Ne katoavat uloskirjautuessa. | `src/engine/cloudSync.ts` (`isCloudMatch`) | ajettu |
| K2 | Summa-tilassa näppäimistö toimii lopetuksen tikkamäärä-ikkunan läpi: "2 + Enter" kirjaa 2 pisteen vuoron, ja ikkunan valinta voi sen jälkeen kirjata lopetussumman vastustajalle. | `ScoringKeypad.tsx`, `ActiveGameView.tsx` (`confirmCheckout`) | koodista |
| K3 | Aloittaja lasketaan koko ottelun legimäärästä. Kun erät päättyvät 2–0, sama pelaaja aloittaa joka erän. Luovutuksen jälkeen sama pelaaja voi aloittaa kaksi legiä peräkkäin (`A,C,C,A`). | `src/engine/scoring.ts`, `firestore.rules` (sama kaava) | ajettu |
| K4 | Cricketin kumoaminen poistaa `practice`-lipun, joten bottipeli päätyy Cricket-tilastoihin. | `src/engine/cricket.ts` (`cricketUndo`) | ajettu |
| K5 | Halve-It kaverin kanssa jumiutuu, jos tulos tallennetaan kesken kierroksen: vuoro ei siirry toiselle. | `src/engine/halveit.ts`, `src/engine/trainingDuel.ts` | koodista |
| K6 | Verkkopelin isäntä voi poistaa käynnissä olevan huoneen suoraan tietokannasta ja välttää tappion. | `firestore.rules` (huoneiden `allow delete`) | koodista |
| K7 | x01- ja Cricket-aulasta poistunut pelaaja jää huoneeseen. Ottelun voi aloittaa häntä vastaan, ja 5 minuutin jälkeen isäntä saa voiton, jota ei pelattu. | `MultiplayerView.tsx`, `OnlineCricketRoom.tsx` | koodista |

## Pienet

| # | Vika | Missä | Varmistus |
|---|---|---|---|
| P1 | Uuden tilin ensimmäisellä kirjautumisella pilveen tallentuvat edellisen käyttäjän asetukset. | `src/App.tsx` | kertaalleen |
| P2 | Tilin poisto jättää laitteelle tilin Cricket- ja harjoitushistorian. | `storage.ts`, `ProfileView.tsx` | kertaalleen |
| P3 | Catch 40 antaa kirjata kahden tikan lopetuksen luvusta 99, joka ei ole mahdollinen. | `AtcCatch40Views.tsx` | kertaalleen |
| P4 | Verkkoharjoitushuone jää tietokantaan, jos isäntä poistuu ennen kuin muut ovat valmiita. | `OnlinePracticeRoom.tsx` | koodista |
| P5 | Verkkoharjoituksessa ei ole aikakatkaisua, joten katkennut yhteys jumittaa tuloksen. | `OnlinePracticeRoom.tsx`, `practiceDuel.ts` | kertaalleen |
| P6 | Huonekuuntelijan virhe heittää poikkeuksen, ja näkymä jäätyy ilman ilmoitusta. | `src/firebase/service.ts` | koodista |
| P7 | BUST-napin tarkistus käy turhaan läpi kaikki tikkayhdistelmät joka piirrolla (noin 11–13 ms pöytäkoneella). | `turnTotal.ts` (`bustTurnDarts`) | ajettu |
| P8 | Summana syötetty 180-lopetus ei näytä 180-juhlintaa. | `ActiveGameView.tsx` (`confirmCheckout`) | koodista |

## Epävarmat ja päätettävät

- Yhdeksän tikan legiä ei juhlita bottiottelussa, koska se on harjoitusottelu. Onko tarkoitus?
- Aikakatkaisunapin näkyminen riippuu laitteen kellosta, joten väärä kellonaika näyttää napin liian aikaisin tai myöhään.
- Aikakatkaisulla luovuttaneeksi merkitty 3+ pelaajan pelaaja ei saa tappiota tilastoihinsa.
- Heti kirjautumisen jälkeen muutettu asetus voi korvautua pilven asetuksilla.
- Uudelleen avattu ja sitten hylätty kaveriharjoitus jättää vanhan tuloksen historiaan.

## Ehdotettu korjausjärjestys

Yksi haara per kohta.

1. `fix/lahettamattomat-ottelut`: V1 ja K1
2. `fix/summasyotto-nappaimisto`: K2, P7 ja P8
3. `fix/aloittajan-kierto`: K3 (sääntömuutos ja emulaattoritesti mukaan)
4. `fix/harjoitus-kumoaminen`: K4 ja K5
5. `fix/verkkohuoneen-poistuminen`: K6, K7 ja P4
6. Muut pienet: P1–P3, P5 ja P6

## Mitä todettiin toimivaksi

- Vuoron summan jako tikoiksi: kaikki aloituspisteet 1–501, summat 0–180 ja kolme lopetussääntöä käytiin läpi ilman virheitä.
- Luovutuksen logiikka x01- ja Cricket-huoneissa vastaa Firestore-sääntöjä.
- Tulostaulun suojaus vajaan historian varalta (PR #27).
- Double In -laskenta, botin kanssa kumoaminen ja edellisen vuoron näyttö.
