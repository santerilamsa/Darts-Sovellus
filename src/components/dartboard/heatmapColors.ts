/** @file [B] Provisional classification. Maps sector hit counts to the heatmap color scale. Human edits to the palette have not been verified. */

export const HEATMAP_COLORS = ['#2B2824', '#5DB283', '#E3B04B', '#DB4B3C'] as const;

/** [A] AI-generated code. */
export function getMaxSectorHits(hits: Record<string, number>): number {
  return Math.max(1, ...Object.entries(hits)
    .filter(([sector]) => sector !== 'Huti')
    .map(([, count]) => count));
}

/** [A] AI-generated code. */
export function getHeatmapColor(hits: number, maxHits: number): string {
  if (hits <= 0) return HEATMAP_COLORS[0];
  if (hits / maxHits < 0.25) return HEATMAP_COLORS[1];
  if (hits / maxHits < 0.8) return HEATMAP_COLORS[2];
  return HEATMAP_COLORS[3];
}
