"""
arXiv Atlas data pipeline.

Streams arxiv papers from HuggingFace, embeds abstracts, clusters,
reduces with UMAP, and exports JSON + binary for the frontend.
"""

import json
import sys
from pathlib import Path

import numpy as np

# Resolve all paths relative to this script's location.
SCRIPT_DIR = Path(__file__).resolve().parent
PIPELINE_DIR = SCRIPT_DIR
PUBLIC_DATA_DIR = SCRIPT_DIR.parent / "public" / "data"

EMBEDDINGS_CHECKPOINT = PIPELINE_DIR / "embeddings_raw.npy"
UMAP_CHECKPOINT = PIPELINE_DIR / "umap_coords.npy"
# Paper IDs (in row order) that the checkpoints above were computed for.
CHECKPOINT_IDS = PIPELINE_DIR / "checkpoint_ids.json"
FINAL_JSON = PUBLIC_DATA_DIR / "final.json"
EMBEDDINGS_BIN = PUBLIC_DATA_DIR / "embeddings.bin"

# ---------------------------------------------------------------------------
# Step 1: Verify dataset
# ---------------------------------------------------------------------------

def verify_dataset():
    """Try candidate HuggingFace datasets and return (dataset_name, sample_rows)."""
    from datasets import load_dataset

    candidates = [
        "open-index/open-arxiv",
        "arxiv-community/arxiv_dataset",
    ]

    for name in candidates:
        print(f"[Step 1] Trying dataset: {name} ...")
        try:
            ds = load_dataset(name, split="train", streaming=True)
            rows = list(zip(range(10), ds))  # take 10 rows
            rows = [r for _, r in rows]

            # Check required fields exist
            sample = rows[0]
            for field in ("title", "abstract", "categories"):
                if field not in sample:
                    print(f"  Missing field '{field}', skipping.")
                    raise KeyError(field)

            # Check that dates look like 2026
            has_2026 = False
            for row in rows:
                # Date may be in 'update_date', 'created', 'id', or other fields
                row_str = json.dumps(row, default=str)
                if "2026" in row_str:
                    has_2026 = True
                    break

            if has_2026:
                print(f"  Found 2026-dated papers.")
            else:
                print(f"  Warning: no 2026 dates in first 10 rows (may appear later).")

            print(f"[Step 1] Selected dataset: {name}")
            return name

        except Exception as e:
            print(f"  Failed: {e}")
            continue

    print("[Step 1] ERROR: No suitable dataset found.")
    sys.exit(1)


# ---------------------------------------------------------------------------
# Step 2: Stream + filter
# ---------------------------------------------------------------------------

def stream_and_filter(dataset_name: str) -> list[dict]:
    """Stream all rows, filter to 2026 papers, return list of dicts."""
    from datasets import load_dataset

    print(f"[Step 2] Streaming from {dataset_name}, filtering to 2026 ...")
    ds = load_dataset(dataset_name, split="train", streaming=True)

    papers = []
    seen = 0
    for row in ds:
        seen += 1
        if seen % 50_000 == 0:
            print(f"  Scanned {seen:,} rows, collected {len(papers):,} papers so far ...")

        # Filter to 2026 papers using date fields only (not abstract/title text).
        is_2026 = False
        for date_field in ("update_date", "created", "submitter_date", "date"):
            val = str(row.get(date_field, ""))
            if "2026" in val:
                is_2026 = True
                break
        # Fallback: arXiv IDs starting with "26" are from 2026 (format: YYMM.NNNNN)
        if not is_2026:
            paper_id = str(row.get("id", ""))
            if paper_id.startswith("26"):
                is_2026 = True
        if not is_2026:
            continue

        paper_id = str(row.get("id", ""))
        title = (row.get("title") or "").strip()
        abstract = (row.get("abstract") or "").strip()
        categories = row.get("categories", "")

        if not title or not abstract:
            continue

        # categories may be a space-separated string or a list
        if isinstance(categories, str):
            categories = [c.strip() for c in categories.replace(",", " ").split() if c.strip()]

        papers.append({
            "id": paper_id,
            "title": title,
            "abstract": abstract,
            "categories": categories,
        })

    print(f"[Step 2] Collected {len(papers):,} papers from 2026 (scanned {seen:,} total).")
    assert len(papers) > 10_000, (
        f"Expected >10,000 papers but got {len(papers):,}. "
        "The dataset may not have enough 2026 content yet."
    )
    return papers


# ---------------------------------------------------------------------------
# Step 3: Embed
# ---------------------------------------------------------------------------

def check_checkpoint_ids(papers: list[dict], checkpoint: Path):
    """Fail if a checkpoint was computed for a different paper list or order.

    A row-count check alone isn't enough: a different set of papers with the
    same count would silently pair each title with someone else's embedding.
    """
    ids = [p["id"] for p in papers]
    if not CHECKPOINT_IDS.exists():
        # Checkpoint predates ID tracking: fall back to a row-count check.
        rows = np.load(str(checkpoint), mmap_mode="r").shape[0]
        if rows != len(ids):
            raise SystemExit(
                f"{checkpoint} has {rows} rows but there are {len(ids)} papers. "
                "Delete the checkpoint to recompute."
            )
        CHECKPOINT_IDS.write_text(json.dumps(ids))
        return
    if json.loads(CHECKPOINT_IDS.read_text()) != ids:
        raise SystemExit(
            f"{checkpoint} was computed for a different paper list. "
            "Delete the .npy checkpoints and checkpoint_ids.json to recompute."
        )


def embed_papers(papers: list[dict]) -> np.ndarray:
    """Embed abstracts using sentence-transformers. Returns (N, 384) float32 array."""
    if EMBEDDINGS_CHECKPOINT.exists():
        print(f"[Step 3] Loading cached embeddings from {EMBEDDINGS_CHECKPOINT}")
        check_checkpoint_ids(papers, EMBEDDINGS_CHECKPOINT)
        return np.load(str(EMBEDDINGS_CHECKPOINT))

    from sentence_transformers import SentenceTransformer

    print("[Step 3] Embedding abstracts with all-MiniLM-L6-v2 ...")
    model = SentenceTransformer("all-MiniLM-L6-v2")

    abstracts = [p["abstract"] for p in papers]
    batch_size = 256
    all_embeddings = []

    for start in range(0, len(abstracts), batch_size):
        end = min(start + batch_size, len(abstracts))
        batch = abstracts[start:end]
        emb = model.encode(batch, show_progress_bar=False)
        all_embeddings.append(emb)

        if (start // batch_size) % max(1, 1000 // batch_size) == 0 or end == len(abstracts):
            print(f"  Embedded {end:,} / {len(abstracts):,}")

    embeddings = np.vstack(all_embeddings).astype(np.float32)
    print(f"[Step 3] Embeddings shape: {embeddings.shape}")

    np.save(str(EMBEDDINGS_CHECKPOINT), embeddings)
    CHECKPOINT_IDS.write_text(json.dumps([p["id"] for p in papers]))
    UMAP_CHECKPOINT.unlink(missing_ok=True)  # computed from the old embeddings
    print(f"[Step 3] Saved checkpoint: {EMBEDDINGS_CHECKPOINT}")

    return embeddings


# ---------------------------------------------------------------------------
# Step 4: Cluster
# ---------------------------------------------------------------------------

def cluster_papers(papers: list[dict], embeddings: np.ndarray) -> tuple[list[int], list[str]]:
    """K-means on 384-dim embeddings, label clusters via c-TF-IDF on titles."""
    from sklearn.cluster import KMeans
    from sklearn.feature_extraction.text import TfidfVectorizer

    k = 30
    print(f"[Step 4] Running k-means (k={k}) on {embeddings.shape[0]:,} embeddings ...")
    km = KMeans(n_clusters=k, random_state=42, n_init=10)
    labels = km.fit_predict(embeddings)

    # c-TF-IDF: one "document" per cluster = concatenated titles
    print("[Step 4] Generating cluster labels via c-TF-IDF ...")
    cluster_docs = [""] * k
    for i, paper in enumerate(papers):
        cluster_docs[labels[i]] += " " + paper["title"]

    # Tokens must contain a letter, so LaTeX fragments like "_2" from "CrI_2"
    # can't become cluster labels ("3d", "6g" etc. are still kept).
    vectorizer = TfidfVectorizer(
        stop_words="english",
        max_features=10_000,
        token_pattern=r"(?u)\b(?=\w*[a-zA-Z])\w\w+\b",
    )
    tfidf_matrix = vectorizer.fit_transform(cluster_docs)
    feature_names = vectorizer.get_feature_names_out()

    cluster_labels = []
    for cid in range(k):
        row = tfidf_matrix[cid].toarray().flatten()
        top_indices = row.argsort()[-3:][::-1]
        top_terms = [feature_names[i] for i in top_indices]
        label = " / ".join(top_terms)
        cluster_labels.append(label)
        print(f"  Cluster {cid}: {label}")

    # Map per-paper
    paper_cluster_ids = labels.tolist()
    paper_cluster_labels = [cluster_labels[c] for c in paper_cluster_ids]

    return paper_cluster_ids, paper_cluster_labels


# ---------------------------------------------------------------------------
# Step 5: UMAP
# ---------------------------------------------------------------------------

def reduce_umap(papers: list[dict], embeddings: np.ndarray) -> np.ndarray:
    """UMAP to 2D. Returns (N, 2) array."""
    if UMAP_CHECKPOINT.exists():
        print(f"[Step 5] Loading cached UMAP coords from {UMAP_CHECKPOINT}")
        check_checkpoint_ids(papers, UMAP_CHECKPOINT)
        coords = np.load(str(UMAP_CHECKPOINT))
        assert coords.shape[0] == embeddings.shape[0], (
            f"Checkpoint has {coords.shape[0]} rows but we have {embeddings.shape[0]} embeddings. "
            "Delete the checkpoint to re-run UMAP."
        )
        return coords

    import umap

    print("[Step 5] Running UMAP (2D) ...")
    reducer = umap.UMAP(
        n_components=2,
        n_neighbors=15,
        min_dist=0.1,
        metric="cosine",
        random_state=42,
    )
    coords = reducer.fit_transform(embeddings)
    print(f"[Step 5] UMAP coords shape: {coords.shape}")

    np.save(str(UMAP_CHECKPOINT), coords)
    print(f"[Step 5] Saved checkpoint: {UMAP_CHECKPOINT}")

    return coords


# ---------------------------------------------------------------------------
# Step 6: Export
# ---------------------------------------------------------------------------

def export(papers: list[dict], coords: np.ndarray,
           cluster_ids: list[int], cluster_labels: list[str],
           embeddings: np.ndarray):
    """Write final.json and embeddings.bin."""
    PUBLIC_DATA_DIR.mkdir(parents=True, exist_ok=True)

    print(f"[Step 6] Writing {FINAL_JSON} ...")
    records = []
    for i, paper in enumerate(papers):
        records.append({
            "id": paper["id"],
            "title": paper["title"],
            "categories": paper["categories"],
            "x": float(coords[i, 0]),
            "y": float(coords[i, 1]),
            "cluster_id": int(cluster_ids[i]),
            "cluster_label": cluster_labels[i],
        })

    with open(FINAL_JSON, "w") as f:
        json.dump(records, f)

    print(f"[Step 6] Writing {EMBEDDINGS_BIN} ...")
    emb_f16 = embeddings.astype(np.float16)
    with open(EMBEDDINGS_BIN, "wb") as f:
        f.write(emb_f16.tobytes())

    print(f"[Step 6] Export complete.")


# ---------------------------------------------------------------------------
# Step 7: Self-validate
# ---------------------------------------------------------------------------

def validate(papers: list[dict], embeddings: np.ndarray, cluster_ids: list[int]):
    """Run sanity checks on the outputs."""
    print("[Step 7] Validating outputs ...")

    # final.json count
    with open(FINAL_JSON, "r") as f:
        data = json.load(f)
    assert len(data) == len(papers), (
        f"final.json has {len(data)} records but expected {len(papers)}"
    )

    # embeddings.bin size
    expected_size = len(papers) * 384 * 2
    actual_size = EMBEDDINGS_BIN.stat().st_size
    assert actual_size == expected_size, (
        f"embeddings.bin is {actual_size} bytes but expected {expected_size}"
    )

    # No unassigned clusters
    assert all(cid >= 0 for cid in cluster_ids), "Found unassigned cluster_id (-1)"

    print(f"[Step 7] All checks passed.")
    print(f"  Papers:         {len(papers):,}")
    print(f"  final.json:     {FINAL_JSON}  ({len(data):,} records)")
    print(f"  embeddings.bin: {EMBEDDINGS_BIN}  ({actual_size:,} bytes)")
    print(f"  Clusters:       {len(set(cluster_ids))}")


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    dataset_name = verify_dataset()
    papers = stream_and_filter(dataset_name)
    embeddings = embed_papers(papers)
    cluster_ids, cluster_labels = cluster_papers(papers, embeddings)
    coords = reduce_umap(papers, embeddings)
    export(papers, coords, cluster_ids, cluster_labels, embeddings)
    validate(papers, embeddings, cluster_ids)
    print("\nDone.")
