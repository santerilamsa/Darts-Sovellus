/** @file Draws the decorative dartboard used in the dashboard. Code provenance requires author verification. */

import React from 'react';

// Etusivun koriste: iso, hitaasti pyörivä tikkataulu oikeassa reunassa.
// Kehien värit ovat tokeneista (accent = vihreä, signal = punainen), joten se toimii molemmissa teemoissa.
const SEGMENTS = 20;
const R = 180;

/** Builds a decorative dartboard ring segment from its radii and sector index.  @remarks Code provenance requires author verification. */
function ringPath(rOuter: number, rInner: number, i: number): string {
  const step = (Math.PI * 2) / SEGMENTS;
  const a0 = i * step - Math.PI / 2 - step / 2;
  const a1 = a0 + step;
  /** Converts polar coordinates into an SVG coordinate pair.  @remarks Code provenance requires author verification. */
  const p = (r: number, a: number) => `${200 + r * Math.cos(a)} ${200 + r * Math.sin(a)}`;
  return `M ${p(rOuter, a0)} A ${rOuter} ${rOuter} 0 0 1 ${p(rOuter, a1)} L ${p(rInner, a1)} A ${rInner} ${rInner} 0 0 0 ${p(rInner, a0)} Z`;
}

const DEFAULT_CLASS =
  'absolute -right-28 top-1/2 -translate-y-1/2 w-[420px] h-[420px] opacity-60 hidden sm:block [mask-image:linear-gradient(to_left,#000_30%,transparent_85%)]';

/** Draws the decorative dartboard used in the dashboard.  @remarks Code provenance requires author verification. */
export const HeroBoard: React.FC<{ className?: string }> = ({ className = DEFAULT_CLASS }) => (
  <div className={`pointer-events-none ${className}`} aria-hidden="true">
    <svg viewBox="0 0 400 400" className="w-full h-full animate-spin-slow">
      {Array.from({ length: SEGMENTS }, (_, i) => (
        <g key={i}>
          <path
            d={ringPath(R, R - 14, i)}
            className={i % 2 ? 'fill-accent/70' : 'fill-signal/70'}
          />
          <path
            d={ringPath(R - 70, R - 82, i)}
            className={i % 2 ? 'fill-accent/50' : 'fill-signal/50'}
          />
          <path d={ringPath(R - 14, R - 70, i)} className={i % 2 ? 'fill-chalk/[0.05]' : 'fill-chalk/[0.02]'} />
        </g>
      ))}
      <circle cx="200" cy="200" r={R + 10} className="fill-none stroke-line-strong" strokeWidth="1" />
      <circle cx="200" cy="200" r="22" className="fill-accent/60" />
      <circle cx="200" cy="200" r="9" className="fill-signal" />
    </svg>
    <svg viewBox="0 0 400 400" className="absolute inset-0 w-full h-full animate-spin-rev">
      <circle cx="200" cy="200" r="198" className="fill-none stroke-chalk/20" strokeWidth="1" strokeDasharray="2 10" />
    </svg>
  </div>
);
