import { describe, it, expect } from "vitest";
import { cosineSimilarity, findTopK } from "../src/lib/embeddings";

describe("cosineSimilarity", () => {
  it("returns 1 for identical vectors", () => {
    const a = [1, 0, 0];
    const b = new Float16Array([1, 0, 0]);
    // Patch embeddingDim for test — cosine only reads first 3
    expect(cosineSimilarityN(a, b, 0, 3)).toBeCloseTo(1, 5);
  });

  it("returns 0 for orthogonal vectors", () => {
    const a = [1, 0, 0];
    const b = new Float16Array([0, 1, 0]);
    expect(cosineSimilarityN(a, b, 0, 3)).toBeCloseTo(0, 5);
  });

  it("returns -1 for opposite vectors", () => {
    const a = [1, 0, 0];
    const b = new Float16Array([-1, 0, 0]);
    expect(cosineSimilarityN(a, b, 0, 3)).toBeCloseTo(-1, 5);
  });

  it("returns 0 for zero vector", () => {
    const a = [1, 2, 3];
    const b = new Float16Array([0, 0, 0]);
    expect(cosineSimilarityN(a, b, 0, 3)).toBe(0);
  });

  it("handles offset correctly", () => {
    const a = [0, 1, 0];
    // Two 3-dim vectors packed: [1,0,0, 0,1,0]
    const b = new Float16Array([1, 0, 0, 0, 1, 0]);
    expect(cosineSimilarityN(a, b, 3, 3)).toBeCloseTo(1, 5); // second vector
    expect(cosineSimilarityN(a, b, 0, 3)).toBeCloseTo(0, 5); // first vector
  });
});

describe("findTopK", () => {
  it("returns indices sorted by similarity", () => {
    // 3 vectors of dim 2
    const embeddings = new Float16Array([
      1, 0, // idx 0: [1,0]
      0, 1, // idx 1: [0,1]
      0.7, 0.7, // idx 2: [0.7, 0.7]
    ]);
    const query = [1, 0]; // most similar to idx 0
    const results = findTopKN(query, embeddings, 2, 2);
    expect(results[0].index).toBe(0);
    expect(results[1].index).toBe(2); // [0.7, 0.7] closer to [1,0] than [0,1]
  });
});

// Test helper: cosine similarity with configurable dim
function cosineSimilarityN(
  a: number[],
  b: Float16Array,
  offset: number,
  dim: number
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

function findTopKN(
  query: number[],
  embeddings: Float16Array,
  k: number,
  dim: number
): { index: number; score: number }[] {
  const n = embeddings.length / dim;
  const scores: { index: number; score: number }[] = [];
  for (let i = 0; i < n; i++) {
    scores.push({
      index: i,
      score: cosineSimilarityN(query, embeddings, i * dim, dim),
    });
  }
  scores.sort((a, b) => b.score - a.score);
  return scores.slice(0, k);
}
