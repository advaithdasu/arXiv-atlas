import { describe, it, expect } from "vitest";
import { computeAllScores, extractTopK, normalizeScores } from "../src/lib/embeddings";

// Test helper: cosine similarity with configurable dim
function cosineSimilarityN(
  a: Float32Array | number[],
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

describe("cosineSimilarity", () => {
  it("returns 1 for identical vectors", () => {
    const a = new Float32Array([1, 0, 0]);
    const b = new Float16Array([1, 0, 0]);
    expect(cosineSimilarityN(a, b, 0, 3)).toBeCloseTo(1, 5);
  });

  it("returns 0 for orthogonal vectors", () => {
    const a = new Float32Array([1, 0, 0]);
    const b = new Float16Array([0, 1, 0]);
    expect(cosineSimilarityN(a, b, 0, 3)).toBeCloseTo(0, 5);
  });

  it("returns -1 for opposite vectors", () => {
    const a = new Float32Array([1, 0, 0]);
    const b = new Float16Array([-1, 0, 0]);
    expect(cosineSimilarityN(a, b, 0, 3)).toBeCloseTo(-1, 5);
  });

  it("returns 0 for zero vector", () => {
    const a = new Float32Array([1, 2, 3]);
    const b = new Float16Array([0, 0, 0]);
    expect(cosineSimilarityN(a, b, 0, 3)).toBe(0);
  });

  it("handles offset correctly", () => {
    const a = new Float32Array([0, 1, 0]);
    // Two 3-dim vectors packed: [1,0,0, 0,1,0]
    const b = new Float16Array([1, 0, 0, 0, 1, 0]);
    expect(cosineSimilarityN(a, b, 3, 3)).toBeCloseTo(1, 5); // second vector
    expect(cosineSimilarityN(a, b, 0, 3)).toBeCloseTo(0, 5); // first vector
  });

  it("accepts Float32Array as first argument", () => {
    const a = new Float32Array([0.5, 0.5, 0]);
    const b = new Float16Array([1, 0, 0]);
    const sim = cosineSimilarityN(a, b, 0, 3);
    expect(sim).toBeGreaterThan(0);
    expect(sim).toBeLessThan(1);
  });
});

describe("computeAllScores", () => {
  it("returns correct scores for known vectors", () => {
    const dim = 3;
    // 3 vectors of dim 3
    const embeddings = new Float16Array([
      1, 0, 0, // idx 0
      0, 1, 0, // idx 1
      1, 0, 0, // idx 2 (same as idx 0)
    ]);
    const query = new Float32Array([1, 0, 0]);
    const scores = computeAllScores(query, embeddings, dim);

    expect(scores).toBeInstanceOf(Float32Array);
    expect(scores.length).toBe(3);
    expect(scores[0]).toBeCloseTo(1, 3);   // identical
    expect(scores[1]).toBeCloseTo(0, 3);   // orthogonal
    expect(scores[2]).toBeCloseTo(1, 3);   // identical
  });

  it("returns Float32Array of correct length", () => {
    const dim = 2;
    const embeddings = new Float16Array([1, 0, 0, 1, 0.5, 0.5, 1, 1]);
    const query = new Float32Array([1, 0]);
    const scores = computeAllScores(query, embeddings, dim);
    expect(scores.length).toBe(4);
  });
});

describe("extractTopK", () => {
  it("returns top-K indices sorted by score descending", () => {
    const scores = new Float32Array([0.1, 0.9, 0.5, 0.3, 0.8]);
    const topK = extractTopK(scores, 3);
    expect(topK.length).toBe(3);
    expect(topK[0].index).toBe(1); // 0.9
    expect(topK[1].index).toBe(4); // 0.8
    expect(topK[2].index).toBe(2); // 0.5
  });

  it("handles k larger than array length", () => {
    const scores = new Float32Array([0.5, 0.3]);
    const topK = extractTopK(scores, 10);
    expect(topK.length).toBe(2);
  });

  it("returns empty array for empty scores", () => {
    const scores = new Float32Array([]);
    const topK = extractTopK(scores, 5);
    expect(topK.length).toBe(0);
  });
});

describe("normalizeScores (sigmoid)", () => {
  it("median score maps to ~0.5", () => {
    const scores = new Float32Array([0.1, 0.2, 0.3, 0.4, 0.5]);
    const normalized = normalizeScores(scores);
    // Median is 0.3, should map close to 0.5
    expect(normalized[2]).toBeCloseTo(0.5, 1);
  });

  it("preserves ordering", () => {
    const scores = new Float32Array([0.1, 0.3, 0.5, 0.8]);
    const normalized = normalizeScores(scores);
    for (let i = 1; i < normalized.length; i++) {
      expect(normalized[i]).toBeGreaterThan(normalized[i - 1]);
    }
  });

  it("highest score maps above 0.5, lowest below 0.5", () => {
    const scores = new Float32Array([0.1, 0.3, 0.5, 0.8]);
    const normalized = normalizeScores(scores);
    expect(normalized[0]).toBeLessThan(0.5);
    expect(normalized[3]).toBeGreaterThan(0.5);
  });

  it("handles all-same scores (IQR = 0)", () => {
    const scores = new Float32Array([0.5, 0.5, 0.5]);
    const normalized = normalizeScores(scores);
    // All same → all map to 0.5 (sigmoid at x = median)
    expect(normalized[0]).toBeCloseTo(0.5, 3);
    expect(normalized[1]).toBeCloseTo(0.5, 3);
  });

  it("handles negative cosine similarity values", () => {
    const scores = new Float32Array([-0.5, 0, 0.5]);
    const normalized = normalizeScores(scores);
    // Ordering preserved, lowest below 0.5, highest above
    expect(normalized[0]).toBeLessThan(normalized[1]);
    expect(normalized[1]).toBeLessThan(normalized[2]);
    expect(normalized[0]).toBeLessThan(0.5);
    expect(normalized[2]).toBeGreaterThan(0.5);
  });

  it("returns Float32Array of same length", () => {
    const scores = new Float32Array([0.1, 0.2, 0.3, 0.4]);
    const normalized = normalizeScores(scores);
    expect(normalized).toBeInstanceOf(Float32Array);
    expect(normalized.length).toBe(4);
  });

  it("returns empty array for empty input", () => {
    const normalized = normalizeScores(new Float32Array(0));
    expect(normalized.length).toBe(0);
  });
});
