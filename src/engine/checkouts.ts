// [AI] Suosikkitupla: laskee lopetusreitit, jotka päättyvät pelaajan valitsemaan tuplaan. 
interface SetupDart { 
  code: string; 
  value: number; 
} 
 
// Valmistelutikat arvon mukaan suurimmasta pienimpään; samalla arvolla S ennen T ennen D. 
const SETUP_DARTS: SetupDart[] = (() => { 
  const darts: SetupDart[] = [{ code: 'Bull', value: 50 }, { code: '25', value: 25 }]; 
  for (let n = 1; n <= 20; n++) { 
    darts.push({ code: `S${n}`, value: n }, { code: `T${n}`, value: n * 3 }, { code: `D${n}`, value: n * 2 }); 
  } 
  const rank = (code: string) => (code.startsWith('S') ? 0 : code.startsWith('T') ? 1 : 2); 
  return darts.sort((a, b) => b.value - a.value || rank(a.code) - rank(b.code)); 
})(); 
 
/** 
* Palauttaa enintään `limit` reittiä, jotka päättyvät tuplaan `double` (1-20 tai 25 = Bull). 
* Lyhyet reitit tulevat ensin. Tyhjä lista, jos reittiä ei ole. 
*/ 
export function getRoutesToDouble( 
  score: number, 
  double: number, 
  dartsRemaining: number = 3, 
  limit: number = 2 
): string[][] { 
  const validDouble = (Number.isInteger(double) && double >= 1 && double <= 20) || double === 25; 
  if (!validDouble || !Number.isInteger(score) || score < 2) return []; 
 
  const finishCode = double === 25 ? 'Bull' : `D${double}`; 
  const rest = score - double * 2; 
  if (rest < 0) return []; 
  if (rest === 0) return [[finishCode]]; 
 
  const routes: string[][] = []; 
 
  if (dartsRemaining >= 2) { 
    for (const a of SETUP_DARTS) { 
      if (a.value === rest) routes.push([a.code, finishCode]); 
    } 
  } 
 
  if (dartsRemaining >= 3) { 
    for (let i = 0; i < SETUP_DARTS.length; i++) { 
      for (let j = i; j < SETUP_DARTS.length; j++) { 
        if (SETUP_DARTS[i].value + SETUP_DARTS[j].value === rest) { 
          routes.push([SETUP_DARTS[i].code, SETUP_DARTS[j].code, finishCode]); 
        } 
      } 
    } 
  } 
 
  return routes.slice(0, limit); 
} 