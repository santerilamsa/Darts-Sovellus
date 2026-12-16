/** @file Defines the shared player, match, statistics and settings types. Code provenance requires author verification. */

export type GameMode = 101 | 301 | 501 | 701 | 1001;

// Master Out: lopetus tuplalla, triplalla tai Bullilla.
export type FinishRule = 'double_out' | 'master_out' | 'straight_out';

// Double In: pisteet alkavat laskea vasta ensimmäisestä tuplasta tai Bullista.
export type StartRule = 'straight_in' | 'double_in' | 'master_in';

export type GameType = 'solo' | 'local' | 'online';

export type Multiplier = 0 | 1 | 2 | 3;

export interface DartThrow {
  id: string;
  sector: number; // 0 (miss), 1-20, 25 (bull)
  multiplier: Multiplier; // 0 = miss, 1 = single, 2 = double (25x2=50 bullseye), 3 = triple
  score: number; // computed points: sector * multiplier
  isDouble: boolean;
  isTriple: boolean;
  isBullseye: boolean; // 50 pts
  isOuterBull: boolean; // 25 pts
  isBust: boolean;
  // Double In: tikka heitettiin ennen avaavaa tuplaa, joten sen pisteet (score) ovat 0.
  notCounted?: boolean;
  // Vuoro kirjattiin summana: tikka on arvioitu, joten heat map, tuplatilasto ja ensimmäisen tikan ka ohittavat sen.
  estimated?: boolean;
  timestamp: number;
}

/** Bottivastustajan taitotaso. */
export type BotLevel = 'beginner' | 'casual' | 'club' | 'pro';

export interface Player {
  id: string;
  name: string;
  nickname?: string;
  isGuest: boolean;
  avatarColor: string;
  // Botti heittää itse; ottelu, jossa on botti, on harjoitusottelu.
  bot?: BotLevel;
}

export interface PlayerLegStats {
  playerId: string;
  startingScore: number;
  currentScore: number;
  dartsThrown: number;
  totalScoreScored: number;
  turns: TurnRecord[];
  isWinner: boolean;
  checkoutDart?: DartThrow;
}

export interface TurnRecord {
  turnIndex: number;
  playerId: string;
  startScore: number;
  endScore: number;
  darts: DartThrow[];
  turnScore: number;
  isBust: boolean;
  checkoutOpportunity: boolean;
  checkoutHit: boolean;
}

export interface LegRecord {
  legIndex: number;
  setIndex: number;
  startingScore: number;
  winnerPlayerId?: string;
  turns: TurnRecord[];
  completedAt?: number;
  dartsCount: Record<string, number>;
}

export interface SetRecord {
  setIndex: number;
  winnerPlayerId?: string;
  legsWon: Record<string, number>;
  completedAt?: number;
}

export interface MatchState {
  id: string;
  type: GameType;
  // [AI] Viralliset 301/501; harjoitusotteluissa mikä tahansa aloituspistemäärä (esim. 101, 170).
  mode: number;
  // [AI] Harjoitusottelu (Harjoittelu-sivun X01-harjoitus): ei kuulu tilastoihin, tulostauluun eikä pilveen, vaikka pistemäärä olisi 301 tai 501.
  practice?: boolean;
  finishRule: FinishRule;
  setsToWin: number;
  legsToWin: number;
  players: Player[];
  activePlayerIndex: number;
  // Nykyisen legin ja erän aloittaja (players-indeksi); puuttuu ottelun ensimmäisessä legissä.
  legStarterIndex?: number;
  setStarterIndex?: number;
  
  // Game scores
  playerScores: Record<string, number>; // current leg remaining score
  legsWon: Record<string, number>; // current set legs won
  setsWon: Record<string, number>; // match sets won
  
  // Turn state
  currentTurnDarts: DartThrow[];
  turnStartScore: Record<string, number>; // score at start of current turn
  
  // History
  allTurns: TurnRecord[];
  completedLegs: LegRecord[];
  completedSets: SetRecord[];
  
  isFinished: boolean;
  winnerPlayerId?: string;
  // Verkko-ottelussa luovuttaneet pelaajat: heidän vuoronsa ohitetaan, viimeinen jäljelle jäänyt voittaa.
  forfeitedPlayerIds?: string[];
  // Aloitussääntö; puuttuu vanhoista otteluista (= Straight In).
  startRule?: StartRule;
  // Ennen peliä valitut suosikkituplat (1-20) tärkeysjärjestyksessä. Puuttuu = käytetään asetusten oletusta.
  preferredDoubles?: number[];
  // Vanhoissa otteluissa tallennettu yksittäinen suosikkitupla. Uusiin otteluihin ei kirjoiteta.
  preferredDouble?: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface CheckoutSuggestion {
  score: number;
  darts: string[];
  descriptionFi: string;
  descriptionEn: string;
  isPossibleWithDartsCount: (dartsLeft: number) => boolean;
}

export interface PlayerStats {
  playerId: string;
  playerName: string;
  matchesPlayed: number;
  matchesWon: number;
  competitiveMatchesPlayed: number;
  winPercentage: number;
  legsWon: number;
  totalDarts: number;
  totalScored: number;
  threeDartAvg: number;
  first9Avg: number;
  firstDartAvg: number;
  firstThreeDartsAvg: number;
  checkoutVisits: number;
  highestTurn: number;
  count180: number;
  count140Plus: number;
  count100Plus: number;
  checkoutAttempts: number;
  checkoutSuccesses: number;
  checkoutPercentage: number;
  bestCheckout: number;
  averageDartsPerLeg: number;
  sectorHits: Record<string, number>; // key: e.g. "T20", "S20", "D16", "BULL", "MISS"
}

export type SkillLevel = 'Aloittelija' | 'Harrastaja' | 'Klubipelaaja' | 'Edistynyt' | 'Kilpapelaaja' | 'Mestari';

export interface AppSettings {
  // Suosikkituplat (1-20) tärkeysjärjestyksessä; tyhjä lista = ei suosikkia.
  preferredDoubles: number[];
  language: 'fi' | 'en';
  soundEnabled: boolean;
  defaultMode: GameMode;
  defaultFinishRule: FinishRule;
  defaultSetsToWin: number;
  defaultLegsToWin: number;
  hapticsEnabled: boolean;
  celebrationsEnabled?: boolean;
  // [A] Ulkoasu: tumma tai vaalea teema.
  theme: ThemeMode;
  // [A] Montako vaihtoehtoista checkout-reittiä näytetään optimaalisen reitin lisäksi.
  checkoutAlternatives: number;
  // [A] Montako pelaajaa tulostaulussa näytetään.
  leaderboardSize: number;
  // [A] Montako viimeisintä tulosta kukin kehitysgraafi näyttää.
  chartLengths: ChartLengths;
}

// [A] Teema-asetuksen arvot.
export type ThemeMode = 'dark' | 'light';

// [A] Kehitysgraafit, joiden pituuden käyttäjä voi säätää.
export interface ChartLengths {
  firstDart: number; // legin ensimmäisen tikan pisteet
  firstThreeDarts: number; // legin kolmen ensimmäisen tikan keskiarvo
  legAverage: number; // legin kaikkien tikkojen keskiarvo
  checkoutDarts: number; // legin katkaisuun tarvitut tikat
  checkoutRate: number; // ottelun katkaisuprosentti
  training: number; // harjoituspelien tulokset (sama pituus kaikille harjoituspeleille)
}

// [AI] Harjoituspelit tallennetaan erillään otteluhistoriasta, jotta ottelutilastot eivät sotkeudu.
// Uusi harjoituspeli lisätään tähän unioniin omalla game-tunnisteellaan.
export type TrainingGameId = 'bobs27' | 'checkout121' | 'atc' | 'catch40' | 'halveit' | 'shanghai_practice' | 'jdc' | 'doubles';

/** Yksi Bob's 27 -kierros (kolme tikkaa yhteen tuplaan). */
export interface Bobs27Round {
  target: number; // 1-20 tai 25 (Bull)
  darts: boolean[]; // osuma/huti per tikka
  hits: number;
  delta: number; // pistemuutos
  scoreAfter: number;
}

/** Bob's 27 -pelin tila; päättynyt peli tallennetaan sellaisenaan harjoitushistoriaan. */
export interface Bobs27State {
  id: string;
  game: 'bobs27';
  playerId: string;
  playerName: string;
  includeBull: boolean;
  score: number;
  rounds: Bobs27Round[];
  currentDarts: boolean[]; // keskeneräisen kierroksen tikat
  isFinished: boolean;
  completedAllDoubles?: boolean; // true = kaikki tuplat heitetty, false = pisteet loppuivat
  createdAt: number;
  updatedAt: number;
  finishedAt?: number;
}

/** Yksi 121-harjoituksen yritys: kohdeluku ja onnistuiko lopetus kolmella tikalla. */
export interface Checkout121Attempt {
  target: number;
  success: boolean;
  darts: number; // käytetyt tikat (1-3); epäonnistuneessa yrityksessä 3
}

/** 121-lopetusharjoituksen tila; päättynyt peli tallennetaan sellaisenaan harjoitushistoriaan. */
export interface Checkout121State {
  id: string;
  game: 'checkout121';
  playerId: string;
  playerName: string;
  target: number; // nykyinen kohdeluku (121 + onnistuneet yritykset)
  attempts: Checkout121Attempt[];
  isFinished: boolean;
  createdAt: number;
  updatedAt: number;
  finishedAt?: number;
}

/** Around the Clock -pelin tila: tikat tallennetaan osuma/huti-listana, ja eteneminen lasketaan osumista. */
export interface AtcState {
  id: string;
  game: 'atc';
  playerId: string;
  playerName: string;
  includeBull: boolean; // Bull lopuksi 20:n jälkeen
  darts: boolean[]; // kaikki heitetyt tikat järjestyksessä (true = osuma nykyiseen kohteeseen)
  hits?: number; // vain verkkopelissä: osumien määrä (Firestore-säännöt tarkistavat sen jokaisen tikan yhteydessä)
  isFinished: boolean;
  completed?: boolean; // true = kaikki kohteet osuttu, false = peli lopetettu kesken
  createdAt: number;
  updatedAt: number;
  finishedAt?: number;
  online?: boolean; // pelattu verkkoharjoitushuoneessa (merkitään vasta historiaan tallennettaessa)
}

/** Catch 40 -pelin tila: 40 kohdetta (61–100), kullekin kolme tikkaa. Yritys käyttää samaa rakennetta kuin 121. */
export interface Catch40State {
  id: string;
  game: 'catch40';
  playerId: string;
  playerName: string;
  attempts: Checkout121Attempt[];
  isFinished: boolean;
  createdAt: number;
  updatedAt: number;
  finishedAt?: number;
}

/** Yksi Halve-It-kierros: kolme tikkaa kohteeseen. Jos mikään tikka ei osu, pisteet puolitetaan. */
export interface HalveItRound {
  target: string; // '15'–'20', 'D' (mikä tahansa tupla), 'T' (mikä tahansa tripla) tai 'B' (Bull)
  darts: number[]; // jokaisen tikan pisteet (0 = ohi)
  gained: number; // kierroksen pisteet
  halved: boolean; // true = kaikki ohi, pisteet puolitettiin
  scoreAfter: number;
}

/** Halve-It-pelin tila; päättynyt peli tallennetaan sellaisenaan harjoitushistoriaan. */
export interface HalveItState {
  id: string;
  game: 'halveit';
  playerId: string;
  playerName: string;
  score: number;
  rounds: HalveItRound[];
  currentDarts: number[]; // keskeneräisen kierroksen tikat
  isFinished: boolean;
  completed?: boolean; // true = kaikki kohteet pelattu, false = peli lopetettu kesken
  createdAt: number;
  updatedAt: number;
  finishedAt?: number;
  online?: boolean; // pelattu verkkoharjoitushuoneessa (merkitään vasta historiaan tallennettaessa)
}

/**
 * Shanghai-harjoituksen (numerot 1–20) ja JDC Challengen tila. Tikat tallennetaan listana, ja pisteet lasketaan niistä:
 * Shanghai-kierroksella arvo on osuman kerroin (0 = ohi, 1–3), tuplakohteessa 1 = osuma ja 0 = ohi.
 */
export interface ShanghaiPracticeState {
  id: string;
  game: 'shanghai_practice';
  playerId: string;
  playerName: string;
  darts: number[];
  score?: number; // vain verkkopelissä: pisteet (Firestore-säännöt tarkistavat ne jokaisen tikan yhteydessä)
  isFinished: boolean;
  completed?: boolean; // true = kaikki kohteet heitetty, false = peli lopetettu kesken
  createdAt: number;
  updatedAt: number;
  finishedAt?: number;
  online?: boolean; // pelattu verkkoharjoitushuoneessa (merkitään vasta historiaan tallennettaessa)
}

/** JDC Challenge: Shanghai 10–15, tuplat D1–D20 ja Bull, Shanghai 15–20. Tikkojen merkitys kuten Shanghai-harjoituksessa. */
export interface JdcState {
  id: string;
  game: 'jdc';
  playerId: string;
  playerName: string;
  darts: number[];
  score?: number; // vain verkkopelissä, kuten Shanghai-harjoituksessa
  isFinished: boolean;
  completed?: boolean;
  createdAt: number;
  updatedAt: number;
  finishedAt?: number;
  online?: boolean; // pelattu verkkoharjoitushuoneessa (merkitään vasta historiaan tallennettaessa)
}

/** Tuplatreeni: valitut tuplat vuorotellen kolme tikkaa kerrallaan (järjestys targets-listasta). */
export interface DoublesDrillState {
  id: string;
  game: 'doubles';
  playerId: string;
  playerName: string;
  targets: number[]; // 1-20 tai 25 (Bull)
  darts: boolean[]; // kaikki tikat järjestyksessä (true = osuma tuplaan)
  isFinished: boolean;
  completed?: boolean; // true = kaikki vuorot heitetty, false = lopetettu kesken
  createdAt: number;
  updatedAt: number;
  finishedAt?: number;
}

/** Kaikkien harjoituspelien tila (laajenee uusilla peleillä). */
export type TrainingSession =
  | Bobs27State
  | Checkout121State
  | AtcState
  | Catch40State
  | HalveItState
  | ShanghaiPracticeState
  | JdcState
  | DoublesDrillState;

/** Pelit, joita voi pelata myös kaverin kanssa (tuplatreeni on vain yksin, koska tuplat valitaan itselle). */
export type SharedTrainingSession = Exclude<TrainingSession, DoublesDrillState>;

// [AI] Cricket on oma ottelumuotonsa: pelilogiikka ja historia ovat erillään x01-otteluista (MatchState).
/** Cricket-muunnelma. Cut-Throat: ylimääräiset osumat antavat pisteitä vastustajille, ja vähiten pisteitä voittaa. */
export type CricketVariant = 'standard' | 'cut_throat';

/** Yksi tikka Cricket-pelissä. sector 0 = huti, 25 = Bull. */
export interface CricketDart {
  sector: number;
  multiplier: 1 | 2 | 3;
}

/** Cricket-tapahtuma: tikka tai vuoron päättäminen (peli toistetaan tapahtumista kumoamista varten). */
export type CricketEvent = { type: 'dart'; dart: CricketDart } | { type: 'end_turn' };

/** Yksi päättynyt Cricket-vuoro tilastoja varten. */
export interface CricketTurnRecord {
  playerId: string;
  darts: CricketDart[];
  marks: number; // numeroihin 15-20/Bull kirjatut merkinnät (myös ylimääräiset)
  points: number; // vuorolla tehdyt pisteet (Cut-Throat: vastustajille annetut pisteet)
}

export interface CricketState {
  id: string;
  game: 'cricket';
  // Puuttuu tavallisesta Cricketistä (myös vanhoista peleistä ja verkkopeleistä).
  variant?: CricketVariant;
  // Harjoituspeli (esim. bottia vastaan): ei Cricket-tilastoihin.
  practice?: boolean;
  players: Player[];
  activePlayerIndex: number;
  marks: Record<string, Record<number, number>>; // pelaaja -> numero -> merkinnät (0-3)
  points: Record<string, number>;
  currentTurnDarts: CricketDart[];
  turns: CricketTurnRecord[];
  events: CricketEvent[];
  isFinished: boolean;
  winnerPlayerId?: string;
  // Verkkopelissä luovuttaneet pelaajat: heidän vuoronsa ohitetaan, viimeinen jäljelle jäänyt voittaa.
  forfeitedPlayerIds?: string[];
  createdAt: number;
  updatedAt: number;
  finishedAt?: number;
}

export interface UserProfile {
  id: string;
  firstName: string;
  lastName: string;
  nickname: string;
  email: string;
  avatarColor: string;
  joinedAt: number;
  /** Google-tilillä luotu profiili, jolle ei ole vielä valittu nimimerkkiä. Sovellus kysyy sen ennen käyttöä. */
  needsNickname?: boolean;
}
