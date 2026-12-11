/** @file Tests provides standard checkout routes and routes to a preferred finishing double. Code provenance requires author verification. */

// [A] Yksikkötestit suosikkitupla-reiteille (ajetaan npm test -komennolla).
import { getRoutesToDouble, getCheckoutRoute, getCheckoutAlternatives, getSetupRoute, BOGEY_NUMBERS, CHECKOUT_MAP } from './checkouts'; 
 
export interface CheckoutTestResult { 
  name: string; 
  passed: boolean; 
} 
 
/** Runs the test cases and returns individual results and overall status.  @remarks Code provenance requires author verification. */
export function runCheckoutTests(): { allPassed: boolean; results: CheckoutTestResult[] } { 
  const results: CheckoutTestResult[] = []; 
  /** Records whether the named test condition passed.  @remarks Code provenance requires author verification. */
  const check = (name: string, passed: boolean) => results.push({ name, passed }); 
  /** Compares serialized test values for structural equality.  @remarks Code provenance requires author verification. */
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b); 
 
  check('32 tuplaan 16: yksi tikka D16', same(getRoutesToDouble(32, 16), [['D16']])); 
  check('40 tuplaan 16: S8 + D16 ensin', same(getRoutesToDouble(40, 16)[0], ['S8', 'D16'])); 
  check('100 tuplaan 16: T20 + S8 + D16 ensin', same(getRoutesToDouble(100, 16)[0], ['T20', 'S8', 'D16'])); 
  check('100 tuplaan 10: T20 + S20 + D10 ensin', same(getRoutesToDouble(100, 10)[0], ['T20', 'S20', 'D10'])); 
  check('Bull tuplana (25): 50 = yksi tikka', same(getRoutesToDouble(50, 25), [['Bull']])); 
  check('Liian suuri pistemäärä (170 tuplaan 20) ei anna reittiä', getRoutesToDouble(170, 20).length === 0); 
  check('Pistemäärä alle tuplan ei anna reittiä', getRoutesToDouble(3, 16).length === 0); 
  check('Virheellinen tupla (21) ei anna reittiä', getRoutesToDouble(40, 21).length === 0); 
  check('Vain kaksi tikkaa jäljellä: ei kolmen tikan reittejä', getRoutesToDouble(100, 16, 2).length === 0); 
  check('Raja (limit) rajaa reittien määrän', getRoutesToDouble(100, 16, 3, 1).length === 1); 
 
  // [AI] Petaus: tikkakoodin pisteet ja kelvollisuus (vain taulun oikeat sektorit).
  const dartValue = (code: string): number | null => {
    if (code === 'Bull') return 50;
    if (code === '25') return 25;
    const m = /^([SDT])(\d+)$/.exec(code);
    if (!m) return null;
    const n = Number(m[2]);
    if (n < 1 || n > 20) return null;
    return n * (m[1] === 'S' ? 1 : m[1] === 'D' ? 2 : 3);
  };
  const sum = (darts: string[]) => darts.reduce((acc, d) => acc + (dartValue(d) ?? NaN), 0);
  const isFinishingDouble = (n: number) => n === 50 || (n >= 2 && n <= 40 && n % 2 === 0);

  check('Bogey-luvut: petaus ei mene yli ja jättää tuplan', BOGEY_NUMBERS.every((n) => {
    const r = getCheckoutRoute(n, 3, 'double_out');
    return !!r && r.leave !== undefined && isFinishingDouble(r.leave) && r.darts.length <= 3 && sum(r.darts) + r.leave === n;
  }));
  check('169: T20 + T20 + S17 jättää 32 (D16)', same(getCheckoutRoute(169, 3, 'double_out')?.darts, ['T20', 'T20', 'S17']) &&
    getCheckoutRoute(169, 3, 'double_out')?.leave === 32);
  check('Yli 170 (176) petataan suosikkituplaan D10', getCheckoutRoute(176, 3, 'double_out', [10])?.leave === 20);
  check('Yksi tikka 100:sta: T20 jättää 40 (D20)', same(getSetupRoute(100, 1)?.darts, ['T20']) && getSetupRoute(100, 1)?.leave === 40);
  check('Straight out 100: oikeat sektorit (T20 + D20)', same(getCheckoutRoute(100, 3, 'straight_out')?.darts, ['T20', 'D20']));
  check('Straight out 21-60: kaikki tikat ovat taulun sektoreita', Array.from({ length: 40 }, (_, i) => i + 21).every((n) => {
    const r = getCheckoutRoute(n, 3, 'straight_out');
    return !!r && sum(r.darts) === n;
  }));

  // [AI] Koko CHECKOUT_MAP: jokainen reitti ja vaihtoehto käyttää oikeita sektoreita (1-20, 25, Bull),
  // summa täsmää pistemäärään ja viimeinen tikka on tupla tai Bull.
  const validSectors = (darts: string[]) => darts.every((d) => {
    if (d === 'Bull' || d === '25') return true;
    const m = /^([SDT])(\d+)$/.exec(d);
    return !!m && Number(m[2]) >= 1 && Number(m[2]) <= 20;
  });
  const routeIsValid = (score: number, darts: string[]) =>
    validSectors(darts) && sum(darts) === score && (darts[darts.length - 1] === 'Bull' || /^D\d+$/.test(darts[darts.length - 1]));
  const invalid: string[] = [];
  for (const [key, route] of Object.entries(CHECKOUT_MAP)) {
    const n = Number(key);
    if (route.score !== n) invalid.push(`${n}: score-kenttä ${route.score}`);
    if (!routeIsValid(n, route.darts)) invalid.push(`${n}: reitti ${route.darts.join('-')}`);
    if (route.alternate && !routeIsValid(n, route.alternate)) invalid.push(`${n}: vaihtoehto ${route.alternate.join('-')}`);
  }
  if (invalid.length > 0) console.log('CHECKOUT_MAP virheet:', invalid.join('; '));
  check('CHECKOUT_MAP: kaikki reitit ja vaihtoehdot ovat kelvollisia', invalid.length === 0);
  check('99: reitti T19 + S10 + D16', same(getCheckoutRoute(99, 3, 'double_out')?.darts, ['T19', 'S10', 'D16']));

  // [AI] Kahden tikan lopetukset: jokainen 2 tikalla lopetettava luku 2..110 saa kelvollisen kahden tikan reitin.
  const twoDartBad: string[] = [];
  for (let n = 2; n <= 110; n++) {
    const r2 = getCheckoutRoute(n, 2, 'double_out');
    const reachable = r2 && r2.darts.length <= 2 && routeIsValid(n, r2.darts);
    // Mahdollinen, jos jokin ensimmäinen tikka (S/D/T 1-20, 25, Bull) jättää loppuun tuplan tai Bullin
    const firsts = [25, 50];
    for (let k = 1; k <= 20; k++) firsts.push(k, k * 2, k * 3);
    const possible = firsts.some((f) => {
      const rest = n - f;
      return rest === 50 || (rest >= 2 && rest <= 40 && rest % 2 === 0);
    });
    if (possible && !reachable) twoDartBad.push(String(n));
  }
  if (twoDartBad.length > 0) console.log('Puuttuvat 2 tikan lopetukset:', twoDartBad.join(', '));
  check('2 tikkaa: kaikki kahdella tikalla lopetettavat luvut saavat reitin', twoDartBad.length === 0);
  check('101 kahdella tikalla: T17 + Bull', same(getCheckoutRoute(101, 2, 'double_out')?.darts, ['T17', 'Bull']));
  check('104 kahdella tikalla: T18 + Bull', same(getCheckoutRoute(104, 2, 'double_out')?.darts, ['T18', 'Bull']));
  check('107 kahdella tikalla: T19 + Bull', same(getCheckoutRoute(107, 2, 'double_out')?.darts, ['T19', 'Bull']));

  // Master Out
  const master = (score: number, darts = 3, favs: number[] = []) => getCheckoutRoute(score, darts, 'master_out', favs)?.darts;
  check('Master Out 60: T20 yhdellä tikalla', same(master(60), ['T20']));
  check('Master Out 180: T20 T20 T20', same(master(180), ['T20', 'T20', 'T20']));
  check('Master Out 40: tavallinen D20', same(master(40), ['D20']));
  check('Master Out käyttää suosikkituplaa, jos reitti ei pitene', same(master(56, 3, [16]), ['T8', 'D16']));
  check('Master Out: lyhyempi tavallinen lopetus voittaa suosikin', same(master(40, 3, [16]), ['D20']));
  check('Master Out: Double Outin bogey 162 lopetetaan triplalla', !!master(162) &&
    master(162)!.length === 3 && sum(master(162)!) === 162 && master(162)!.at(-1)!.startsWith('T'));
  check('Master Out 1 ja yli 180: ei reittiä', master(1) === undefined && master(181) === undefined);
  const badMaster: string[] = [];
  for (let n = 2; n <= 180; n++) {
    for (const darts of [1, 2, 3]) {
      const r = getCheckoutRoute(n, darts, 'master_out');
      if (!r) continue;
      const last = r.darts.at(-1)!;
      // Lopettava reitti päättyy tuplaan, triplaan tai Bulliin; petaus ei koskaan mene yli.
      const finishes = sum(r.darts) === n;
      if (r.darts.length > darts || !validSectors(r.darts) || (finishes && !/^(D|T)\d+$|^Bull$/.test(last)) ||
        (!finishes && (sum(r.darts) > n - 2 || (r.leave !== undefined && sum(r.darts) + r.leave !== n)))) badMaster.push(`${n}/${darts}`);
    }
  }
  if (badMaster.length > 0) console.log('Virheelliset Master Out -reitit:', badMaster.slice(0, 20).join('; '));
  check('Master Out: kaikki reitit ovat kelvollisia ja mahtuvat tikkoihin', badMaster.length === 0);
  check('Master Out 60: tuplareitti S20 D20 näkyy vaihtoehtona',
    same(getCheckoutAlternatives(getCheckoutRoute(60, 3, 'master_out'), 3, 'master_out', [], 2)[0], ['S20', 'D20']));

  // Useampi suosikkitupla
  const route = (score: number, favs: number[], darts = 3) => getCheckoutRoute(score, darts, 'double_out', favs);
  const alts = (score: number, favs: number[], limit = 2, darts = 3) =>
    getCheckoutAlternatives(route(score, favs, darts), darts, 'double_out', favs, limit);
  check('Suosikit 16 ja 20, 40: lyhyin reitti D20 voittaa', same(route(40, [16, 20])?.darts, ['D20']));
  check('Suosikit 16 ja 20, 40: toinen suosikki on ensimmäinen vaihtoehto', same(alts(40, [16, 20])[0], ['S8', 'D16']));
  check('Yhtä pitkät reitit: ensimmäinen suosikki ratkaisee', same(route(56, [10, 16])?.darts, ['T12', 'D10']) &&
    same(route(56, [16, 10])?.darts, ['T8', 'D16']));
  check('Ensimmäinen suosikki ei onnistu: käytetään seuraavaa', same(route(12, [16, 6])?.darts, ['D6']));
  check('Suosikkireitin vaihtoehtona näkyy vakioreitti', alts(56, [10]).some((r) => same(r, ['S16', 'D20'])));
  // [AI] Lyhyempi tavallinen lopetus ennen suosikkia: 20 = D10, suosikkireitti S18 + D1 ensimmäisenä vaihtoehtona.
  check('Lyhyempi tavallinen lopetus voittaa suosikkituplan', same(route(20, [1])?.darts, ['D10']) &&
    same(alts(20, [1])[0], ['S18', 'D1']));
  check('Straight Out: 1 lopetetaan S1:llä, tuplalopetuksessa ei reittiä', same(getCheckoutRoute(1, 3, 'straight_out')?.darts, ['S1']) &&
    getCheckoutRoute(1, 3, 'double_out') === null);
  check('Ilman suosikkeja saadaan kaksi vaihtoehtoa (61)', alts(61, []).length === 2);
  check('Vaihtoehtojen raja 0, 1 ja 3', alts(61, [], 0).length === 0 && alts(61, [], 1).length === 1 && alts(61, [], 3).length === 3);
  check('121: kolme eri vaihtoehtoa', alts(121, [], 3).length === 3);
  check('Yhden tikan suositukselle ei keksitä pidempiä yleisiä reittejä', alts(32, []).length === 0);
  check('Petausehdotuksella ei ole vaihtoehtoja', alts(169, [16]).length === 0);
  check('Straight Out: ei vaihtoehtoja',
    getCheckoutAlternatives(getCheckoutRoute(40, 3, 'straight_out'), 3, 'straight_out', [16], 2).length === 0);
  check('Bull suosikkina: 100 = Bull + Bull', same(route(100, [25])?.darts, ['Bull', 'Bull']));
  check('Bull suosikkina: 92 = T14 + Bull', same(route(92, [25])?.darts, ['T14', 'Bull']));
  check('Petaus käyttää suosikkeja tärkeysjärjestyksessä', getSetupRoute(100, 1, [20, 16])?.leave === 40);
  const badAlternatives: string[] = [];
  for (let n = 2; n <= 170; n++) {
    for (const darts of [1, 2, 3]) {
      for (const favs of [[], [16], [20, 16, 8]]) {
        const primary = route(n, favs, darts);
        const list = alts(n, favs, 3, darts);
        const keys = [primary?.darts, ...list].map((r) => r?.join('-'));
        if (list.length > 3 || new Set(keys).size !== keys.length ||
          !list.every((r) => r.length <= darts && routeIsValid(n, r))) badAlternatives.push(`${n}/${darts}/${favs.join(',')}`);
      }
    }
  }
  if (badAlternatives.length > 0) console.log('Virheelliset vaihtoehdot:', badAlternatives.slice(0, 20).join('; '));
  check('Kaikki vaihtoehdot ovat kelvollisia, uniikkeja ja mahtuvat tikkoihin', badAlternatives.length === 0);

  // [AI] Suositus ilman leave-kenttää näytetään lopetuksena, joten sen pitää oikeasti lopettaa säännön mukaan.
  // Petauksen (leave) pitää jättää vähintään lopetettava pistemäärä. Kaikki säännöt, pisteet ja tikkamäärät.
  const routeDartValue = (code: string) =>
    code === 'Bull' ? 50 : code === '25' ? 25 : Number(code.slice(1)) * ({ S: 1, D: 2, T: 3 } as Record<string, number>)[code[0]];
  const finishes = (code: string, rule: string) =>
    rule === 'straight_out' || code === 'Bull' || code.startsWith('D') || (rule === 'master_out' && code.startsWith('T'));
  const badRoutes: string[] = [];
  for (const rule of ['double_out', 'master_out', 'straight_out'] as const) {
    for (let score = 1; score <= 200; score++) {
      for (let darts = 1; darts <= 3; darts++) {
        const route = getCheckoutRoute(score, darts, rule);
        if (!route) continue;
        const sum = route.darts.reduce((total, code) => total + routeDartValue(code), 0);
        const valid =
          route.darts.length <= darts &&
          (route.leave === undefined
            ? sum === score && finishes(route.darts[route.darts.length - 1], rule)
            : sum === score - route.leave && route.leave >= (rule === 'straight_out' ? 1 : 2));
        if (!valid) badRoutes.push(`${rule} ${score}/${darts}: ${JSON.stringify(route)}`);
      }
    }
  }
  if (badRoutes.length > 0) console.log('Virheelliset suositukset:', badRoutes.slice(0, 10).join('; '));
  check('Jokainen suositus lopettaa oikeasti tai on merkitty petaukseksi', badRoutes.length === 0);

  return { allPassed: results.every((r) => r.passed), results }; 
} 