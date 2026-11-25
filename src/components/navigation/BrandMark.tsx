/** @file Draws the application logo and brand text. Code provenance requires author verification. */

import React from 'react';

// Sovelluksen tunnus: pelkistetty tikkataulu (rengas, vihreä/punainen kehä ja bull) sekä nimi.
export const BoardIcon: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <circle cx="16" cy="16" r="15" fill="#1B1916" stroke="#3A3631" strokeWidth="1" />
    <circle cx="16" cy="16" r="11.5" fill="none" stroke="#2F7D52" strokeWidth="2.5" strokeDasharray="3.61 3.61" />
    <circle cx="16" cy="16" r="11.5" fill="none" stroke="#C8392E" strokeWidth="2.5" strokeDasharray="3.61 3.61" strokeDashoffset="3.61" />
    <circle cx="16" cy="16" r="7" fill="none" stroke="#E9DFC8" strokeWidth="0.8" opacity="0.5" />
    <circle cx="16" cy="16" r="3" fill="#2F7D52" />
    <circle cx="16" cy="16" r="1.4" fill="#C8392E" />
  </svg>
);

interface BrandMarkProps {
  subtitle?: string;
  size?: 'sm' | 'md';
}

/** Draws the application logo and brand text.  @remarks Code provenance requires author verification. */
export const BrandMark: React.FC<BrandMarkProps> = ({ subtitle, size = 'md' }) => (
  <div className="flex items-center gap-2.5">
    <div className="relative">
      <div className="absolute inset-0 rounded-full bg-accent/40 blur-md" aria-hidden="true" />
      <BoardIcon className={`relative ${size === 'md' ? 'w-9 h-9' : 'w-8 h-8'}`} />
    </div>
    <div className="leading-none">
      <span
        className={`font-display font-bold uppercase text-chalk block ${
          size === 'md' ? 'text-[22px]' : 'text-lg'
        }`}
      >
        Darts Pro
      </span>
      {subtitle && <span className="text-[11px] text-stone-500 block mt-1">{subtitle}</span>}
    </div>
  </div>
);
