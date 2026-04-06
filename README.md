# arXiv Atlas

Interactive semantic map of ~67,000 arXiv papers from 2026. Explore the research landscape visually — clusters emerge from embeddings, not hand-picked categories. Search in natural language and watch the relevant region of science light up.

**[Live demo →](https://advaithdasu.com/arxiv-atlas)**

## How it works

A Python pipeline embeds every paper's abstract with `all-MiniLM-L6-v2`, clusters them with k-means on the 384-dimensional embeddings, and projects to 2D with UMAP. The frontend loads the precomputed coordinates and renders 67k points with deck.gl (WebGL). When you search, your query gets embedded via a serverless function that calls the HuggingFace Inference API, then cosine similarity is computed client-side against all 67k vectors in ~50ms.

```
Pipeline (offline, run once)          Runtime (Vercel)
─────────────────────────────         ─────────────────────────
HuggingFace dataset                   Browser loads final.json
  → embed locally (384-dim)             → renders map instantly
  → k-means on embeddings             Browser loads embeddings.bin
  → UMAP to 2D                          → enables search
  → export JSON + binary              User searches
                                         → embed query via /api/embed
                                         → cosine sim in browser
                                         → highlight top 100 papers
```

## Architecture

**Offline pipeline** (`pipeline/pipeline.py`) streams ~67k papers from HuggingFace, embeds abstracts with sentence-transformers (384-dim vectors), runs k-means (k=30) on the full-dimensional embeddings for clustering, generates cluster labels via c-TF-IDF, then projects to 2D with UMAP for layout. Outputs two static artifacts: a JSON file with paper metadata and coordinates, and a raw Float16 binary of all embeddings.

Clustering is done on the original 384-dim embeddings, not on the UMAP output. UMAP distorts distances to preserve local topology, so clusters in 2D space don't correspond to semantic clusters. UMAP is used strictly for layout.

**Frontend** loads the JSON first and renders the scatter plot immediately — search is disabled until the ~80MB embedding binary finishes loading in the background. Embeddings are stored as Float16 and loaded directly into a native `Float16Array` (ES2025), halving browser memory compared to Float32. Cosine similarity runs in a tight loop over all 67k vectors on every search.

**Search backend** is a single Vercel serverless function (~20 lines of TypeScript) that proxies the user's query to HuggingFace's Inference API and returns a 384-dim embedding vector. All ranking happens client-side.

## Project structure

```
pipeline/
  pipeline.py             Data pipeline: stream → embed → cluster → UMAP → export
  requirements.txt        Python dependencies

api/
  embed.ts                Vercel serverless function: proxies queries to HF Inference API

src/
  App.tsx                 Main app shell, progressive loading, error states
  components/
    Map.tsx               deck.gl ScatterplotLayer, 67k points, hover tooltips
    SearchBar.tsx          Debounced input (300ms), loading states
    Sidebar.tsx            Top-10 results with arXiv links, hover card
  lib/
    embeddings.ts          Float16Array loader, shape validation, cosine similarity
    search.ts              Search orchestration: embed → rank → return top 100

public/data/
  final.json              Paper metadata + 2D coordinates + cluster labels (~155MB)
  embeddings.bin          Float16 embeddings, N × 384, row-major, no header (~80MB)
```

## Tech stack

| Layer | Tool | Why |
|-------|------|-----|
| Rendering | deck.gl ScatterplotLayer | WebGL, handles 67k points at 60fps |
| Frontend | React + Vite + TypeScript | Standard, fast builds |
| Embeddings | sentence-transformers/all-MiniLM-L6-v2 | 384-dim, fast, good general-purpose quality |
| Clustering | k-means (k=30) on 384-dim | Simple, deterministic, run on full embeddings not UMAP |
| Cluster labels | c-TF-IDF | Surfaces distinctive terms per cluster, not generic high-frequency words |
| Layout | UMAP (n_neighbors=15, min_dist=0.1, cosine) | 2D projection for visualization only |
| Client-side search | Native Float16Array (ES2025) + cosine similarity | ~50ms over 67k vectors, no server round-trip for ranking |
| Backend | Vercel serverless function | Single `/api/embed` endpoint, ~20 lines |
| Deploy | Vercel | Frontend, API, and static data in one platform |

## Data

Papers are sourced from public arXiv datasets on HuggingFace, filtered to 2026 publications. Each paper in `final.json` contains:

```json
{
  "id": "2601.12345",
  "title": "...",
  "abstract": "...",
  "categories": ["cs.LG", "cs.AI"],
  "x": 12.34,
  "y": -5.67,
  "cluster_id": 14,
  "cluster_label": "attention / transformer / architecture"
}
```

`embeddings.bin` is a flat binary of IEEE 754 half-precision floats, row-major, shape N x 384. Index *i* in the binary corresponds to index *i* in the JSON array.

## Acknowledgments

- Paper data from [arXiv](https://arxiv.org), accessed via [arxiv-community/arxiv_dataset](https://huggingface.co/datasets/arxiv-community/arxiv_dataset) on HuggingFace
- Embeddings generated with [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) by the [Sentence-Transformers](https://www.sbert.net/) team
- Runtime search embedding via [HuggingFace Inference API](https://huggingface.co/docs/api-inference)
- Dimensionality reduction with [UMAP](https://umap-learn.readthedocs.io/) by Leland McInnes
- WebGL rendering with [deck.gl](https://deck.gl/) by the vis.gl community

arXiv papers are provided under arXiv's [non-exclusive license to distribute](https://arxiv.org/help/license). Individual paper copyrights remain with their authors.

## License

MIT
