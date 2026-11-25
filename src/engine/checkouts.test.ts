/** @file Tests provides standard checkout routes and routes to a preferred finishing double. Code provenance requires author verification. */

// [A] Yksikkötestit suosikkitupla-reiteille (ajetaan npm test -komennolla).
import { getRoutesToDouble } from './checkouts'; 
 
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
 
  return { allPassed: results.every((r) => r.passed), results }; 
} 