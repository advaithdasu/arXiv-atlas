import { getEmbeddings, findTopK } from "./embeddings";

export interface SearchResult {
  index: number;
  score: number;
}

let abortController: AbortController | null = null;

async function embedQuery(text: string): Promise<number[]> {
  if (abortController) abortController.abort();
  abortController = new AbortController();

  const doFetch = () =>
    fetch(`${import.meta.env.BASE_URL}api/embed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortController.prototype === undefined
        ? abortController!.signal
        : abortController!.signal,
    });

  let res: Response;
  try {
    res = await withTimeout(doFetch(), 3000);
  } catch {
    // Retry once
    try {
      res = await withTimeout(doFetch(), 3000);
    } catch {
      throw new Error("Search unavailable — check your connection");
    }
  }

  if (!res.ok) {
    // Retry once on error
    try {
      res = await withTimeout(doFetch(), 3000);
    } catch {
      throw new Error("Search unavailable — check your connection");
    }
    if (!res.ok) {
      throw new Error("Search unavailable — check your connection");
    }
  }

  const data = await res.json();
  return data.embedding;
}

function withTimeout(fetchPromise: Promise<Response>, ms: number): Promise<Response> {
  return Promise.race([
    fetchPromise,
    new Promise<Response>((_, reject) =>
      setTimeout(() => reject(new Error("timeout")), ms)
    ),
  ]);
}

export async function search(query: string): Promise<SearchResult[]> {
  const embeddings = getEmbeddings();
  if (!embeddings) throw new Error("Embeddings not loaded");

  const queryEmbedding = await embedQuery(query);
  return findTopK(queryEmbedding, embeddings, 100);
}
