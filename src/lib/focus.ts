import type { Paper } from "./embeddings";

export function computeFocusRegion(
  papers: Paper[],
  normalizedScores: Float32Array,
  threshold: number = 0.7
): { center: [number, number] } | null {
  let weightSum = 0;
  let cx = 0;
  let cy = 0;

  for (let i = 0; i < normalizedScores.length; i++) {
    const s = normalizedScores[i];
    if (s < threshold) continue;
    const p = papers[i];
    const w = s * s; // Square weight to emphasize high scores
    cx += p.x * w;
    cy += p.y * w;
    weightSum += w;
  }

  if (weightSum === 0) return null;

  return { center: [cx / weightSum, cy / weightSum] };
}
