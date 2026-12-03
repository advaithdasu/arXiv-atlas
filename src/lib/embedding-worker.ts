import { pipeline, type FeatureExtractionPipeline } from "@huggingface/transformers";
import { computeAllScores, extractTopK, EMBEDDING_DIM } from "./embeddings";

let embedder: FeatureExtractionPipeline | null = null;
let embeddingsData: Float16Array | null = null;
let ready = false;

type InitMessage = { type: "init"; paperCount: number; baseURL: string };
type SearchMessage = { type: "search"; text: string; requestId: number };
type WorkerMessage = InitMessage | SearchMessage;

self.onmessage = async (e: MessageEvent<WorkerMessage>) => {
  const msg = e.data;

  if (msg.type === "init") {
    await handleInit(msg.paperCount, msg.baseURL);
  } else if (msg.type === "search") {
    handleSearch(msg.text, msg.requestId);
  }
};

async function handleInit(paperCount: number, baseURL: string) {
  try {
    // Load embeddings and model in parallel
    const [embResult] = await Promise.all([
      loadEmbeddings(paperCount, baseURL),
      loadModel(),
    ]);

    embeddingsData = embResult;
    ready = true;
    self.postMessage({ type: "ready" });
  } catch (err) {
    self.postMessage({
      type: "error",
      phase: "init",
      message: err instanceof Error ? err.message : "Failed to initialize",
    });
  }
}

async function loadEmbeddings(
  paperCount: number,
  baseURL: string
): Promise<Float16Array> {
  const res = await fetch(`${baseURL}data/embeddings.bin`);
  if (!res.ok) throw new Error(`Failed to load embeddings: HTTP ${res.status}`);

  const buffer = await res.arrayBuffer();
  const expected = paperCount * EMBEDDING_DIM * 2; // Float16 = 2 bytes
  if (buffer.byteLength !== expected) {
    throw new Error(
      `Embeddings size mismatch: got ${buffer.byteLength}, expected ${expected}`
    );
  }

  self.postMessage({ type: "embeddings-ready" });
  return new Float16Array(buffer);
}

async function loadModel(): Promise<void> {
  embedder = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", {
    progress_callback: (progress: { status: string; progress?: number }) => {
      if (progress.status === "progress" && progress.progress != null) {
        self.postMessage({
          type: "model-progress",
          progress: progress.progress / 100,
        });
      }
    },
  });
}

function handleSearch(text: string, requestId: number) {
  if (!ready || !embedder || !embeddingsData) {
    self.postMessage({
      type: "error",
      phase: "search",
      requestId,
      message: "Not ready yet",
    });
    return;
  }

  // Run async embed then sync cosine sim
  (async () => {
    try {
      const output = await embedder!(text, {
        pooling: "mean",
        normalize: true,
      });
      const queryEmbedding = new Float32Array(output.data as Float32Array);

      const scores = computeAllScores(
        queryEmbedding,
        embeddingsData!,
        EMBEDDING_DIM
      );
      const topK = extractTopK(scores, 10);

      // Transfer scores (zero-copy)
      self.postMessage(
        { type: "result", requestId, scores, topK },
        { transfer: [scores.buffer] }
      );
    } catch (err) {
      self.postMessage({
        type: "error",
        phase: "search",
        requestId,
        message: err instanceof Error ? err.message : "Search failed",
      });
    }
  })();
}
