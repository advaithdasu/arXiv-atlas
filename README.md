# arXiv Atlas

![arXiv Atlas](arxiv-atlas.png)

An interactive map of 108,811 arXiv research papers published or revised in 2026. Papers are positioned by semantic similarity, so related work clusters together naturally. Type a query and watch the map respond: matching papers light up while everything else fades, and the camera pans to the relevant region of science.

**[View →](https://dasu.dev/arxiv-atlas)**

## What it does

You can explore the shape of an entire year of scientific research visually. The map isn't organized by hand-picked categories. Instead, each paper's abstract is embedded into a 384-dimensional vector using a sentence transformer model, then those vectors are projected down to 2D coordinates with UMAP. Papers that are semantically similar end up near each other on the map.

Search runs entirely in the browser. When you type a query, a local copy of the same sentence transformer model (loaded via transformers.js) embeds your text into the same 384-dim space, then cosine similarity is computed against all 108,811 paper embeddings in real time. Papers with the highest similarity scores appear at full opacity while the rest dim to near-invisible. The sidebar shows the top 10 matches with direct arXiv links.

## How it works

### Offline pipeline

A Python pipeline (`pipeline/pipeline.py`) processes the raw dataset:

1. **Data ingestion** — Streams ~108,811 papers from a public arXiv dataset on HuggingFace, keeping those published or revised in 2026
2. **Embedding** — Each paper's abstract is embedded with `all-MiniLM-L6-v2` (sentence-transformers), producing a 384-dimensional vector per paper
3. **Clustering** — K-means (k=30) runs on the full 384-dim embeddings to group related papers. Clustering is intentionally done in the original embedding space, not on the 2D UMAP output, because UMAP distorts inter-cluster distances to preserve local topology
4. **Cluster labeling** — c-TF-IDF (class-based TF-IDF) generates labels for each cluster by finding terms that are distinctive to that cluster, rather than just frequent across all papers
5. **Dimensionality reduction** — UMAP projects the 384-dim embeddings down to 2D coordinates for map layout (`n_neighbors=15, min_dist=0.1, cosine` metric)
6. **Export** — Outputs two static artifacts: `final.json` (paper metadata + 2D coordinates + cluster info) and `embeddings.bin` (raw Float16 binary of all 384-dim embeddings)

### Frontend

The frontend loads `final.json` first and renders the scatter plot immediately using deck.gl (WebGL). The map is navigable while the heavier data loads in the background.

A Web Worker handles all ML inference:
- Loads the `all-MiniLM-L6-v2` ONNX model (~30MB) via transformers.js
- Loads `embeddings.bin` (~80MB of Float16 data for 108,811 papers)
- On each search query, embeds the text and computes cosine similarity against all 108,811 paper vectors
- Returns similarity scores + top 10 results to the main thread via zero-copy Transferable transfer

Scores are normalized using an adaptive sigmoid function (centered on the median, scaled by IQR) so that displayed match percentages feel intuitive rather than showing raw cosine similarity values (which typically range from 0.1 to 0.5 even for strong matches).

Embeddings are stored as Float16 and loaded into native `Float16Array` (ES2025), halving memory usage compared to Float32.

### Architecture diagram

```
Pipeline (offline, run once)            Runtime (browser-only, no backend)
────────────────────────────            ────────────────────────────────────
HuggingFace dataset                     Browser loads final.json
  → embed abstracts (384-dim)             → renders 108,811 points via deck.gl
  → k-means on full embeddings          Web Worker loads:
  → c-TF-IDF cluster labels               → all-MiniLM-L6-v2 ONNX model
  → UMAP to 2D coordinates                → embeddings.bin (Float16)
  → export JSON + binary                User types a search query
                                           → model embeds query in-browser
                                           → cosine sim vs all 108,811 vectors
                                           → map updates with opacity + camera pan
```

## Project structure

```
pipeline/
  pipeline.py             Data pipeline: stream → embed → cluster → UMAP → export
  requirements.txt        Python dependencies

src/
  App.tsx                 Main app, progressive loading, search state management
  components/
    Map.tsx               deck.gl ScatterplotLayer, animated opacity transitions,
                          camera auto-zoom to matching clusters
    SearchBar.tsx          Debounced input (500ms), model download progress
    Sidebar.tsx            Top 10 results with match scores and arXiv links
    PaperTitle.tsx         LaTeX-to-HTML rendering for paper titles
    MobilePopup.tsx        Tap-to-view paper details on mobile
  lib/
    embeddings.ts          Cosine similarity, score normalization (sigmoid),
                           top-K extraction, Float16 utilities
    embedding-worker.ts    Web Worker: loads ML model + embeddings, runs inference
    search.ts              Worker lifecycle, request cancellation, progress reporting
    focus.ts               Camera centroid computation for search auto-zoom
    latex.ts               LaTeX accent/symbol conversion for paper titles

public/data/
  final.json              Paper metadata + 2D coordinates + cluster labels
  embeddings.bin          Float16 embeddings, 108811 × 384, row-major, no header
```

## Tech stack

| Layer | Tool | Purpose |
|-------|------|---------|
| Rendering | deck.gl (WebGL) | Renders 108,811 points at 60fps with animated transitions |
| Frontend | React + Vite + TypeScript | Component architecture, fast HMR, type safety |
| Embedding model | all-MiniLM-L6-v2 | 384-dim sentence embeddings, good balance of speed and quality |
| In-browser inference | transformers.js (ONNX) | Runs the embedding model client-side in a Web Worker |
| Clustering | k-means (k=30) | Groups papers in 384-dim space (not UMAP 2D) |
| Cluster labels | c-TF-IDF | Extracts distinctive terms per cluster vs. generic frequency |
| Layout | UMAP | 2D projection preserving local neighborhood structure |
| Embeddings format | Float16Array (ES2025) | Native half-precision, halves memory vs Float32 |
| Score normalization | Adaptive sigmoid | Maps raw cosine similarity to perceptually meaningful percentages |
| Deployment | Vercel | Static frontend + CDN-served data files, zero backend |

## Data format

Each paper in `final.json`:

```json
{
  "id": "2601.12345",
  "title": "...",
  "categories": ["cs.LG", "cs.AI"],
  "x": 12.34,
  "y": -5.67,
  "cluster_id": 14,
  "cluster_label": "attention / transformer / architecture"
}
```

`embeddings.bin` is a flat binary of IEEE 754 half-precision floats, row-major, shape 108811 x 384. Index *i* in the binary corresponds to index *i* in the JSON array.

## Acknowledgments

- Paper data from [arXiv](https://arxiv.org), accessed via public HuggingFace datasets
- Embeddings generated with [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) by the [Sentence-Transformers](https://www.sbert.net/) team
- In-browser inference via [transformers.js](https://huggingface.co/docs/transformers.js) by Hugging Face
- Dimensionality reduction with [UMAP](https://umap-learn.readthedocs.io/) by Leland McInnes
- WebGL rendering with [deck.gl](https://deck.gl/) by the vis.gl community

arXiv papers are provided under arXiv's [non-exclusive license to distribute](https://arxiv.org/help/license). Individual paper copyrights remain with their authors.

## License

MIT
