import { HIGHLIGHT_THRESHOLD, type Paper } from "./embeddings";

/**
 * Camera target for a search: the score-weighted centroid of the papers that
 * are actually highlighted on the map.
 *
 * The threshold must match the map's highlight threshold. A much lower cutoff
 * (e.g. 0.7) lets in ~30% of all papers, and their centroid gets pulled toward
 * the middle of the map instead of the cluster the user can see lighting up.
 */
export function computeFocusRegion(
  papers: Paper[],
  normalizedScores: Float32Array,
  threshold: number = HIGHLIGHT_THRESHOLD
): { center: [number, number] } | null {
  let weightSum = 0;
  let cx = 0;
  let cy = 0;

  const n = Math.min(papers.length, normalizedScores.length);
  for (let i = 0; i < n; i++) {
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
