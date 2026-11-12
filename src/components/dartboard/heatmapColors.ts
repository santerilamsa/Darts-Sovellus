export const HEATMAP_COLORS = ['#273244', '#4ade80', '#facc15', '#ff626b'] as const;

export function getMaxSectorHits(hits: Record<string, number>): number {
  return Math.max(1, ...Object.entries(hits)
    .filter(([sector]) => sector !== 'Huti')
    .map(([, count]) => count));
}

export function getHeatmapColor(hits: number, maxHits: number): string {
  if (hits <= 0) return HEATMAP_COLORS[0];
  if (hits / maxHits < 0.25) return HEATMAP_COLORS[1];
  if (hits / maxHits < 0.8) return HEATMAP_COLORS[2];
  return HEATMAP_COLORS[3];
}
