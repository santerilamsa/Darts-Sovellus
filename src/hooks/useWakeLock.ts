/** @file Pitää puhelimen tai tabletin näytön päällä pelinäkymän ajan. */
import { useEffect } from 'react';
import { keepScreenAwake } from '../engine/wakeLock';

/** Lukko on voimassa, kun `active` on tosi; se vapautuu pelin päättyessä tai näkymästä poistuttaessa. */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    return keepScreenAwake(navigator.wakeLock, document);
  }, [active]);
}
