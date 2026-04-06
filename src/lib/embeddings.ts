export interface Paper {
  id: string;
  title: string;
  abstract: string;
  categories: string[];
  x: number;
  y: number;
  cluster_id: number;
  cluster_label: string;
}

let embeddingsArray: Float16Array | null = null;
let embeddingDim = 384;

export async function loadEmbeddings(
  paperCount: number
): Promise<Float16Array> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/embeddings.bin`);
  if (!res.ok) throw new Error(`Failed to load embeddings: ${res.status}`);
  const buffer = await res.arrayBuffer();
  const expected = paperCount * embeddingDim * 2;
  if (buffer.byteLength !== expected) {
    throw new Error(
      `Embeddings size mismatch: got ${buffer.byteLength}, expected ${expected}`
    );
  }
  embeddingsArray = new Float16Array(buffer);
  return embeddingsArray;
}

export function getEmbeddings(): Float16Array | null {
  return embeddingsArray;
}

export function cosineSimilarity(a: number[], b: Float16Array, offset: number): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < embeddingDim; i++) {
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

export function findTopK(
  queryEmbedding: number[],
  embeddings: Float16Array,
  k: number
): { index: number; score: number }[] {
  const n = embeddings.length / embeddingDim;
  const scores: { index: number; score: number }[] = [];

  for (let i = 0; i < n; i++) {
    const score = cosineSimilarity(queryEmbedding, embeddings, i * embeddingDim);
    scores.push({ index: i, score });
  }

  scores.sort((a, b) => b.score - a.score);
  return scores.slice(0, k);
}
