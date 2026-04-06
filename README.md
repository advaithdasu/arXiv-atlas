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
  → k-means on embeddings              Browser loads embeddings.bin
  → UMAP to 2D                           → enables search
  → export JSON + binary               User searches
                                          → embed query via /api/embed
                                          → cosine sim in browser
                                          → highlight top 100 papers
```

## Quickstart

### Prerequisites

- Node.js 18+
- Python 3.10+
- A [HuggingFace token](https://huggingface.co/settings/tokens) with read + inference permissions

### Run the pipeline

```bash
cd pipeline
pip install -r requirements.txt
huggingface-cli login
python pipeline.py
```

This streams papers from HuggingFace, embeds them locally (~2-4 hours), clusters, runs UMAP, and writes `public/data/final.json` + `public/data/embeddings.bin`. The embedding step is checkpointed — if it crashes, re-run and it picks up where it left off.

### Run the frontend

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. The map renders immediately from `final.json`. Search activates once `embeddings.bin` loads.

### Deploy

Push to GitHub and connect to [Vercel](https://vercel.com). Set `HF_TOKEN` as a sensitive environment variable in your Vercel project settings. That's it — Vercel handles the rest.

## Project structure

```
pipeline/
  pipeline.py           # Data pipeline: stream → embed → cluster → UMAP → export
  requirements.txt      # Python dependencies
api/
  embed.ts              # Vercel serverless function: proxies search queries to HF
src/
  App.tsx               # Main app shell
  components/
    Map.tsx             # deck.gl ScatterplotLayer (67k points)
    SearchBar.tsx       # Debounced search input
    Sidebar.tsx         # Results list + hover card
  lib/
    embeddings.ts       # Float16Array loader + cosine similarity
    search.ts           # Search orchestration with retry logic
public/data/
  final.json            # Paper metadata + 2D coordinates + cluster labels
  embeddings.bin        # Float16 embeddings (N × 384, ~51MB)
```

## Tech stack

- **Frontend:** React, Vite, TypeScript, deck.gl
- **Embeddings:** sentence-transformers/all-MiniLM-L6-v2 (384-dim)
- **Clustering:** k-means on full embeddings, c-TF-IDF labels
- **Layout:** UMAP (2D projection for visualization only)
- **Search:** Native Float16Array (ES2025) + cosine similarity in browser
- **Backend:** Single Vercel serverless function (~20 lines)
- **Deploy:** Vercel (frontend + API), no separate backend needed

## License

MIT
