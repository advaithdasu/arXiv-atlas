export interface Paper {
  id: string;
  title: string;
  categories: string[];
  x: number;
  y: number;
  cluster_id: number;
  cluster_label: string;
}

export const EMBEDDING_DIM = 384;

/**
 * Normalized score at or above which a paper is drawn as a match on the map.
 * With the sigmoid below (k = 2 / IQR) this is median + ~2.65 IQR, which in
 * practice selects roughly the top 0.1–2% of papers for a query.
 */
export const HIGHLIGHT_THRESHOLD = 0.995;

export function cosineSimilarity(
  a: Float32Array | number[],
  b: Float16Array,
  offset: number,
  dim: number = EMBEDDING_DIM
): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < dim; i++) {
    const ai = a[i];
    const bi = Number(b[offset + i]);
    dot += ai * bi;
    normA += ai * ai;
    normB += bi * bi;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return dot / denom;
}

export function computeAllScores(
  queryEmbedding: Float32Array,
  embeddings: Float16Array,
  dim: number
): Float32Array {
  const n = embeddings.length / dim;
  const scores = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    scores[i] = cosineSimilarity(queryEmbedding, embeddings, i * dim, dim);
  }
  return scores;
}

export function extractTopK(
  scores: Float32Array,
  k: number
): { index: number; score: number }[] {
  // Use a simple partial sort — for k=10 out of 108k, this is faster than full sort
  const topK: { index: number; score: number }[] = [];
  for (let i = 0; i < scores.length; i++) {
    const score = scores[i];
    if (topK.length < k) {
      topK.push({ index: i, score });
      if (topK.length === k) topK.sort((a, b) => a.score - b.score);
    } else if (score > topK[0].score) {
      topK[0] = { index: i, score };
      topK.sort((a, b) => a.score - b.score);
    }
  }
  topK.sort((a, b) => b.score - a.score);
  return topK;
}

/**
 * Non-linear score normalization using a sigmoid curve.
 * Stretches the typical cosine sim range (0.1-0.5) into a perceptually
 * useful 0-1 range. The midpoint is the median score and steepness
 * is calibrated to the score spread (IQR).
 */
export function normalizeScores(scores: Float32Array): Float32Array {
  const n = scores.length;
  if (n === 0) return new Float32Array(0);

  // Find median and IQR for adaptive sigmoid
  const sorted = Float32Array.from(scores).sort();
  const median = sorted[Math.floor(n * 0.5)];
  const q25 = sorted[Math.floor(n * 0.25)];
  const q75 = sorted[Math.floor(n * 0.75)];
  const iqr = q75 - q25 || 0.1; // avoid division by zero

  // Steepness: higher = sharper cutoff around median.
  // With k = 2 / IQR, a score 1 IQR above the median maps to
  // sigmoid(2) ≈ 0.88, and 2 IQR above maps to sigmoid(4) ≈ 0.98.
  const k = 2 / iqr;

  const normalized = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    // Sigmoid: 1 / (1 + exp(-k * (x - median)))
    normalized[i] = 1 / (1 + Math.exp(-k * (scores[i] - median)));
  }
  return normalized;
}
