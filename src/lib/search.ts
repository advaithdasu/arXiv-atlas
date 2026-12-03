export interface SearchResult {
  index: number;
  score: number;
}

export interface SearchResponse {
  scores: Float32Array;
  topK: SearchResult[];
}

type WorkerResult =
  | { type: "model-progress"; progress: number }
  | { type: "embeddings-ready" }
  | { type: "ready" }
  | { type: "result"; requestId: number; scores: Float32Array; topK: SearchResult[] }
  | { type: "error"; phase: "init"; message: string }
  | { type: "error"; phase: "search"; requestId: number; message: string };

let worker: Worker | null = null;
let isReady = false;
let nextRequestId = 0;
let pendingResolve: ((response: SearchResponse) => void) | null = null;
let pendingReject: ((error: Error) => void) | null = null;
let pendingRequestId = -1;

type ProgressCallback = (progress: number) => void;
type ReadyCallback = () => void;
type ErrorCallback = (message: string) => void;

let onProgress: ProgressCallback | null = null;
let onReady: ReadyCallback | null = null;
let onError: ErrorCallback | null = null;

export function initSearch(
  paperCount: number,
  callbacks: {
    onProgress?: ProgressCallback;
    onReady?: ReadyCallback;
    onError?: ErrorCallback;
  }
): void {
  if (worker) return; // Already initialized

  onProgress = callbacks.onProgress ?? null;
  onReady = callbacks.onReady ?? null;
  onError = callbacks.onError ?? null;

  try {
    worker = new Worker(
      new URL("./embedding-worker.ts", import.meta.url),
      { type: "module" }
    );
  } catch (err) {
    onError?.(`Search unavailable: ${err instanceof Error ? err.message : "Worker creation failed"}`);
    return;
  }

  worker.onmessage = (e: MessageEvent<WorkerResult>) => {
    const msg = e.data;

    switch (msg.type) {
      case "model-progress":
        onProgress?.(msg.progress);
        break;

      case "embeddings-ready":
        // Embeddings loaded, model may still be loading
        break;

      case "ready":
        isReady = true;
        onReady?.();
        break;

      case "result":
        if (msg.requestId === pendingRequestId && pendingResolve) {
          pendingResolve({ scores: msg.scores, topK: msg.topK });
          pendingResolve = null;
          pendingReject = null;
        }
        // Stale results (requestId mismatch) are silently discarded
        break;

      case "error":
        if (msg.phase === "init") {
          // Allow retry by resetting worker
          worker?.terminate();
          worker = null;
          isReady = false;
          onError?.(msg.message);
        } else if (msg.requestId === pendingRequestId && pendingReject) {
          // Errors from superseded requests are ignored, like stale results
          pendingReject(new Error(msg.message));
          pendingResolve = null;
          pendingReject = null;
        }
        break;
    }
  };

  worker.onerror = (err) => {
    // Reject any pending search promise so it doesn't hang
    if (pendingReject) {
      pendingReject(new Error(err.message));
      pendingResolve = null;
      pendingReject = null;
    }
    // Allow retry
    worker?.terminate();
    worker = null;
    isReady = false;
    onError?.(`Search worker error: ${err.message}`);
  };

  const baseURL = import.meta.env.BASE_URL;
  worker.postMessage({ type: "init", paperCount, baseURL });
}

export async function search(query: string): Promise<SearchResponse> {
  if (!worker || !isReady) {
    throw new Error("Search not ready");
  }

  cancelSearch();

  const requestId = nextRequestId++;
  pendingRequestId = requestId;

  return new Promise<SearchResponse>((resolve, reject) => {
    pendingResolve = resolve;
    pendingReject = reject;
    worker!.postMessage({ type: "search", text: query, requestId });
  });
}

/**
 * Reject the in-flight search (if any) with "Cancelled" and make sure its
 * result is discarded when the worker eventually posts it.
 */
export function cancelSearch(): void {
  pendingRequestId = -1;
  if (pendingReject) {
    pendingReject(new Error("Cancelled"));
    pendingResolve = null;
    pendingReject = null;
  }
}

export function isSearchReady(): boolean {
  return isReady;
}
