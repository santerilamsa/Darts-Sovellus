/** @file Animates changes to a numeric display while preserving its text suffix. Code provenance requires author verification. */

import React, { useEffect, useRef, useState } from 'react';

// Laskee luvun nollasta tavoitearvoon, kun komponentti tulee näkyviin.
// Ottaa vastaan numeron tai merkkijonon (esim. "45.20" tai "62%") ja säilyttää desimaalit ja päätteen.
export const AnimatedNumber: React.FC<{ value: number | string; duration?: number }> = ({
  value,
  duration = 900
}) => {
  const text = String(value);
  const match = text.match(/^(-?\d+(?:\.(\d+))?)(.*)$/);
  const target = match ? parseFloat(match[1]) : NaN;
  const decimals = match?.[2]?.length ?? 0;
  const suffix = match?.[3] ?? '';
  const [current, setCurrent] = useState(0);
  const raf = useRef(0);

  useEffect(() => {
    if (Number.isNaN(target)) return;
    const start = performance.now();
    /** Interpolates the displayed number and schedules the next animation frame.  @remarks Code provenance requires author verification. */
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setCurrent(target * eased);
      if (t < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [target, duration]);

  if (Number.isNaN(target)) return <>{text}</>;
  return (
    <>
      {current.toFixed(decimals)}
      {suffix}
    </>
  );
};
