/** @file Draws dartboard sectors for throw input and sector hit visualization. Code provenance requires author verification. */

import React from 'react';
import { Multiplier } from '../../types/darts';
import { getHeatmapColor, getMaxSectorHits } from './heatmapColors';

export const SECTOR_ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];

interface DartboardSVGProps {
  onThrow?: (sector: number, multiplier: Multiplier) => void;
  heatmapHits?: Record<string, number>;
  selectedSector?: { sector: number; multiplier: Multiplier } | null;
  interactive?: boolean;
  size?: number | string;
  className?: string;
  showHitLabels?: boolean;
}

/** Draws dartboard sectors for throw input and sector hit visualization.  @remarks Code provenance requires author verification. */
export const DartboardSVG: React.FC<DartboardSVGProps> = ({
  onThrow,
  heatmapHits,
  selectedSector,
  interactive = true,
  size = '100%',
  className = '',
  showHitLabels = false
}) => {
  const cx = 225;
  const cy = 225;

  // Radii
  const rBullInner = 10;
  const rBullOuter = 21;
  const rTripleInner = 105;
  const rTripleOuter = 117;
  const rDoubleInner = 168;
  const rDoubleOuter = 180;
  const rBoardEdge = 220;

  const maxHits = heatmapHits ? getMaxSectorHits(heatmapHits) : 1;
  /** Chooses heatmap colors when hit data is present, otherwise board colors.  @remarks Code provenance requires author verification. */
  const getSegmentColor = (key: string, baseColor: string) =>
    heatmapHits ? getHeatmapColor(heatmapHits[key] ?? 0, maxHits) : baseColor;

  /** Formats the sector and multiplier as a dart label.  @remarks Code provenance requires author verification. */
  const getSectorCode = (sector: number, mult: Multiplier) => {
    if (sector === 25) return mult === 2 ? 'BULL' : '25';
    if (mult === 3) return `T${sector}`;
    if (mult === 2) return `D${sector}`;
    if (mult === 1) return `S${sector}`;
    return 'Huti';
  };

  // Helper to construct SVG arc path
  const describeArc = (
    rInner: number,
    rOuter: number,
    startAngleDeg: number,
    endAngleDeg: number
  ) => {
    /** Converts degrees to radians for sector geometry.  @remarks Code provenance requires author verification. */
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const a1 = toRad(startAngleDeg);
    const a2 = toRad(endAngleDeg);

    const x1 = cx + rOuter * Math.cos(a1);
    const y1 = cy + rOuter * Math.sin(a1);
    const x2 = cx + rOuter * Math.cos(a2);
    const y2 = cy + rOuter * Math.sin(a2);

    const x3 = cx + rInner * Math.cos(a2);
    const y3 = cy + rInner * Math.sin(a2);
    const x4 = cx + rInner * Math.cos(a1);
    const y4 = cy + rInner * Math.sin(a1);

    return `M ${x1} ${y1} A ${rOuter} ${rOuter} 0 0 1 ${x2} ${y2} L ${x3} ${y3} A ${rInner} ${rInner} 0 0 0 ${x4} ${y4} Z`;
  };

  /** Sends a clicked sector to the throw handler when input is enabled.  @remarks Code provenance requires author verification. */
  const handleSegmentClick = (sector: number, multiplier: Multiplier) => {
    if (interactive && onThrow) {
      onThrow(sector, multiplier);
    }
  };

  /** Checks whether this segment matches the selected dart target.  @remarks Code provenance requires author verification. */
  const isSelected = (sector: number, mult: Multiplier) => {
    return selectedSector?.sector === sector && selectedSector?.multiplier === mult;
  };

  return (
    <div className={`relative flex items-center justify-center select-none ${className}`}>
      <svg
        viewBox="0 0 450 450"
        style={{ width: size, height: size, maxWidth: '100%', maxHeight: '100%' }}
        className="drop- overflow-visible"
      >
        <defs>
          <radialGradient id="dartboardShadow" cx="50%" cy="50%" r="50%">
            <stop offset="90%" stopColor="#141210" stopOpacity="1" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.85" />
          </radialGradient>
          <filter id="wireGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="0" stdDeviation="0.8" floodColor="#ffffff" floodOpacity="0.3" />
          </filter>
        </defs>

        {/* Outer Catch Ring */}
        <circle cx={cx} cy={cy} r={rBoardEdge} fill="#141210" stroke="#2B2824" strokeWidth="3" />

        {/* Outer Miss Catch Zone (Clickable if interactive) */}
        {interactive && (
          <circle
            cx={cx}
            cy={cy}
            r={rBoardEdge}
            fill="transparent"
            className="cursor-pointer"
            onClick={() => handleSegmentClick(0, 0)}
          >
            <title>Ulkoreuna / Huti (0 pts)</title>
          </circle>
        )}

        {/* 20 Radial Segments */}
        {SECTOR_ORDER.map((sector, index) => {
          // Angle for each sector. Sector 20 is index 0 at top (-90 degrees)
          const angleStep = 360 / 20; // 18 deg
          const startAngle = -90 - angleStep / 2 + index * angleStep;
          const endAngle = startAngle + angleStep;
          const midAngle = startAngle + angleStep / 2;

          const isEven = index % 2 === 0;
          const singleColor = isEven ? '#1B1916' : '#E9DFC8'; // Black / Off-White
          const ringColor = isEven ? '#C8392E' : '#2F7D52'; // Red / Green

          const dDouble = describeArc(rDoubleInner, rDoubleOuter, startAngle, endAngle);
          const dSingleOuter = describeArc(rTripleOuter, rDoubleInner, startAngle, endAngle);
          const dTriple = describeArc(rTripleInner, rTripleOuter, startAngle, endAngle);
          const dSingleInner = describeArc(rBullOuter, rTripleInner, startAngle, endAngle);

          // Hits count for labels
          const sKey = `S${sector}`;
          const dKey = `D${sector}`;
          const tKey = `T${sector}`;
          const sHits = heatmapHits ? (heatmapHits[sKey] || 0) : 0;
          const dHits = heatmapHits ? (heatmapHits[dKey] || 0) : 0;
          const tHits = heatmapHits ? (heatmapHits[tKey] || 0) : 0;

          // Number coordinates
          const toRad = (deg: number) => (deg * Math.PI) / 180;
          const textR = 200;
          const textX = cx + textR * Math.cos(toRad(midAngle));
          const textY = cy + textR * Math.sin(toRad(midAngle)) + 5;
          const hitLabels = [
            { radius: 143, count: sHits },
            { radius: 174, count: dHits },
            { radius: 111, count: tHits }
          ];

          return (
            <g key={sector}>
              {/* Outer Single Bed */}
              <path
                d={dSingleOuter}
                fill={getSegmentColor(sKey, singleColor)}
                stroke="#8C8577"
                strokeWidth="0.8"
                className={`transition-colors duration-150 ${
                  interactive ? 'cursor-pointer hover:opacity-85' : ''
                } ${isSelected(sector, 1) ? 'fill-emerald-400 ring-2 ring-emerald-300' : ''}`}
                onClick={() => handleSegmentClick(sector, 1)}
              >
                <title>{`S${sector} (${sector} p)`}{sHits ? ` - ${sHits} osumaa` : ''}</title>
              </path>

              {/* Double Ring */}
              <path
                d={dDouble}
                fill={getSegmentColor(dKey, ringColor)}
                stroke="#A39C8D"
                strokeWidth="0.9"
                className={`transition-colors duration-150 ${
                  interactive ? 'cursor-pointer hover:opacity-85' : ''
                } ${isSelected(sector, 2) ? 'fill-emerald-400' : ''}`}
                onClick={() => handleSegmentClick(sector, 2)}
              >
                <title>{`D${sector} (${sector * 2} p)`}{dHits ? ` - ${dHits} osumaa` : ''}</title>
              </path>

              {/* Triple Ring */}
              <path
                d={dTriple}
                fill={getSegmentColor(tKey, ringColor)}
                stroke="#A39C8D"
                strokeWidth="0.9"
                className={`transition-colors duration-150 ${
                  interactive ? 'cursor-pointer hover:opacity-85' : ''
                } ${isSelected(sector, 3) ? 'fill-emerald-400' : ''}`}
                onClick={() => handleSegmentClick(sector, 3)}
              >
                <title>{`T${sector} (${sector * 3} p)`}{tHits ? ` - ${tHits} osumaa` : ''}</title>
              </path>

              {/* Inner Single Bed */}
              <path
                d={dSingleInner}
                fill={getSegmentColor(sKey, singleColor)}
                stroke="#8C8577"
                strokeWidth="0.8"
                className={`transition-colors duration-150 ${
                  interactive ? 'cursor-pointer hover:opacity-85' : ''
                } ${isSelected(sector, 1) ? 'fill-emerald-400 ring-2 ring-emerald-300' : ''}`}
                onClick={() => handleSegmentClick(sector, 1)}
              >
                <title>{`S${sector} (${sector} p)`}</title>
              </path>

              {showHitLabels && hitLabels.filter(({ count }) => count > 0).map(({ radius, count }) => (
                <text
                  key={radius}
                  x={cx + radius * Math.cos(toRad(midAngle))}
                  y={cy + radius * Math.sin(toRad(midAngle))}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#131210"
                  fontSize={radius === 143 ? 14 : 10}
                  fontWeight="900"
                  className="pointer-events-none"
                >
                  {count}
                </text>
              ))}

              {/* Number Label on Outer Ring */}
              <text
                x={textX}
                y={textY}
                textAnchor="middle"
                fill="#EEE8DC"
                fontSize="15"
                fontWeight="700"
                fontFamily="system-ui, -apple-system, sans-serif"
                className="pointer-events-none select-none drop-shadow"
              >
                {sector}
              </text>
            </g>
          );
        })}

        {/* Outer Bull (25 pts) */}
        <circle
          cx={cx}
          cy={cy}
          r={rBullOuter}
          fill={getSegmentColor('25', '#2F7D52')}
          stroke="#A39C8D"
          strokeWidth="1.2"
          className={`transition-colors duration-150 ${
            interactive ? 'cursor-pointer hover:opacity-85' : ''
          } ${isSelected(25, 1) ? 'fill-emerald-400' : ''}`}
          onClick={() => handleSegmentClick(25, 1)}
        >
          <title>Ulompi häränsilmä (25 p)</title>
        </circle>

        {/* Inner Bullseye (50 pts / Double Bull) */}
        <circle
          cx={cx}
          cy={cy}
          r={rBullInner}
          fill={getSegmentColor('BULL', '#C8392E')}
          stroke="#D8D0C0"
          strokeWidth="1.4"
          className={`transition-colors duration-150 ${
            interactive ? 'cursor-pointer hover:opacity-85' : ''
          } ${isSelected(25, 2) ? 'fill-amber-400 ring-2 ring-white' : ''}`}
          onClick={() => handleSegmentClick(25, 2)}
        >
          <title>Häränsilmä BULL (50 p - Tupla)</title>
        </circle>

        {/* Center dot */}
        <circle cx={cx} cy={cy} r="1.5" fill="#EEE8DC" pointerEvents="none" />
      </svg>
    </div>
  );
};
