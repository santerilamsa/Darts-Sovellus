/** @file Suorittaa funktion kerran, kun komponentti poistuu näkyvistä. */

import { useEffect, useRef } from 'react';

/** Kutsuu viimeisimmän renderöinnin funktiota komponentin purkautuessa. */
export function useOnUnmount(fn: () => void): void {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  useEffect(() => () => fnRef.current(), []);
}
