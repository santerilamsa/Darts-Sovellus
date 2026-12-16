/** @file Verkkoseurapelin (Killer ja Shanghai) pelitaulu: aloitus, tikka ja luovutus.
 * Pelin kulku on sama kuin paikallisessa pelissä (killerStep, shanghaiStep). Koko taulu tallennetaan huoneeseen,
 * koska Firestore-säännöt eivät voi laskea tilaa tikkalistasta: ne tarkistavat jokaisen muutoksen erikseen. */

import { KILLER_LIVES, KillerTable, killerStart, killerStep } from './killer';
import { SHANGHAI_ROUNDS, ShanghaiHit, ShanghaiTable, shanghaiNextTurn, shanghaiStart, shanghaiStep } from './shanghai';
import { nextActiveIndex } from './forfeit';
import type { Player } from '../types/darts';

export type PartyKind = 'killer' | 'shanghai';

interface OnlinePartyCommon {
  // Pelaajat vuorojärjestyksessä.
  order: string[];
  forfeitedPlayerIds: string[];
}

export type OnlineKiller = KillerTable & OnlinePartyCommon & { game: 'killer'; lives: number; lastDart: string };
export type OnlineShanghai = ShanghaiTable & OnlinePartyCommon & { game: 'shanghai'; rounds: number; lastDart: ShanghaiHit };
export type OnlinePartyState = OnlineKiller | OnlineShanghai;

/** Uuden pelin taulu. Elämät ja kierrokset ovat vakioita (samat arvot säännöissä). */
export function createOnlineParty(game: PartyKind, order: string[]): OnlinePartyState {
  return game === 'killer'
    ? { ...killerStart(order), game, order, forfeitedPlayerIds: [], lives: KILLER_LIVES, lastDart: '' }
    : { ...shanghaiStart(order), game, order, forfeitedPlayerIds: [], rounds: SHANGHAI_ROUNDS, lastDart: 0 };
}

export const isPartyFinished = (state: OnlinePartyState): boolean => state.winnerIds.length > 0;

/** Vuorossa olevan pelaajan tunnus. */
export const partyActiveId = (state: OnlinePartyState): string | undefined => state.order[state.activePlayerIndex];

/** Kirjaa Killer-tikan (pelaajan tunnus, jonka tuplaan osui, tai '' = ohi). Pudonneen tuplaa ei voi valita. */
export function onlineKillerThrow(state: OnlineKiller, target: string): OnlineKiller {
  if (isPartyFinished(state) || (target !== '' && !(state.livesLeft[target] > 0))) return state;
  return { ...state, ...killerStep(state, state.order, target), lastDart: target };
}

/** Kirjaa Shanghai-tikan. */
export function onlineShanghaiThrow(state: OnlineShanghai, hit: ShanghaiHit): OnlineShanghai {
  if (isPartyFinished(state)) return state;
  return { ...state, ...shanghaiStep(state, state.order, state.rounds, hit), lastDart: hit };
}

/**
 * Pelaaja luovuttaa. Jos jäljelle jää yksi pelaaja, hän voittaa. Muuten peli jatkuu ilman luovuttajaa; jos
 * luovuttaja oli vuorossa, hänen kesken jäänyt vuoronsa päättyy (jo heitetyt tikat jäävät voimaan).
 * Jo pudonnutta Killer-pelaajaa ei voi merkitä luovuttaneeksi.
 */
export function forfeitParty(state: OnlinePartyState, playerId: string): OnlinePartyState {
  if (isPartyFinished(state) || !state.order.includes(playerId) || state.out.includes(playerId)) return state;
  const out = [...state.out, playerId];
  const forfeitedPlayerIds = [...state.forfeitedPlayerIds, playerId];
  const base = { ...state, out, forfeitedPlayerIds };
  if (base.game === 'killer') base.livesLeft = { ...base.livesLeft, [playerId]: 0 };

  const remaining = state.order.filter((id) => !out.includes(id));
  if (remaining.length === 1) return { ...base, winnerIds: remaining };
  if (partyActiveId(state) !== playerId) return base;
  if (base.game === 'shanghai') return { ...base, ...shanghaiNextTurn(base, state.order, base.rounds) };
  const players = state.order.map((id) => ({ id }) as Player);
  return { ...base, turnDarts: [], activePlayerIndex: nextActiveIndex(players, out, state.activePlayerIndex) };
}

/**
 * Killerin numerot (1–20, jokaisella eri) huoneen palvelinaikaleimasta. Kaikki laitteet saavat samat numerot,
 * eikä isäntä voi valita niitä: aloitushetkeä millisekunnin tarkkuudella ei voi päättää itse.
 */
export function killerNumbers(order: string[], seed: number): Record<string, number> {
  // mulberry32: pieni siemennettävä satunnaislukugeneraattori.
  let a = seed >>> 0;
  const random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pool = Array.from({ length: 20 }, (_, i) => i + 1);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return Object.fromEntries(order.map((id, i) => [id, pool[i]]));
}
