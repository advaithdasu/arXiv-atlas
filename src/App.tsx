import { useState, useEffect, useCallback } from "react";
import toast, { Toaster } from "react-hot-toast";
import Map from "./components/Map";
import SearchBar from "./components/SearchBar";
import Sidebar from "./components/Sidebar";
import MobilePopup from "./components/MobilePopup";
import { type Paper, normalizeScores } from "./lib/embeddings";
import { cancelSearch, initSearch, search, type SearchResult } from "./lib/search";
import "./App.css";

function checkWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl") || canvas.getContext("webgl2"));
  } catch {
    return false;
  }
}

export default function App() {
  const [papers, setPapers] = useState<Paper[]>([]);
  const [searchReady, setSearchReady] = useState(false);
  const [modelProgress, setModelProgress] = useState<number | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [normalizedScores, setNormalizedScores] = useState<Float32Array | null>(null);
  const [topResults, setTopResults] = useState<SearchResult[] | null>(null);
  const [hoveredPaper, setHoveredPaper] = useState<Paper | null>(null);
  const [selectedPaper, setSelectedPaper] = useState<Paper | null>(null);
  const [webglSupported] = useState(checkWebGL);

  // Load papers (final.json)
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/final.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data: Paper[]) => setPapers(data))
      .catch((err) => console.error("Failed to load papers:", err));
  }, []);

  // Initialize search Worker after papers are loaded
  useEffect(() => {
    if (papers.length === 0) return;

    initSearch(papers.length, {
      onProgress: (progress) => setModelProgress(progress),
      onReady: () => {
        setSearchReady(true);
        setModelProgress(null);
      },
      onError: (message) => {
        setSearchError(message);
        setModelProgress(null);
      },
    });
  }, [papers.length]);

  const handleSearch = useCallback(async (query: string) => {
    setSearching(true);
    try {
      const response = await search(query);
      setNormalizedScores(normalizeScores(response.scores));
      setTopResults(response.topK);
      setSearching(false);
    } catch (err) {
      // Ignore cancellation errors (expected when typing fast)
      if (err instanceof Error && err.message === "Cancelled") return;
      toast.error(err instanceof Error ? err.message : "Search failed");
      setSearching(false);
    }
  }, []);

  const handleClear = useCallback(() => {
    // Drop any in-flight search so its result can't repaint the map after the
    // input has been cleared.
    cancelSearch();
    setSearching(false);
    setNormalizedScores(null);
    setTopResults(null);
  }, []);

  if (!webglSupported) {
    return (
      <div className="error-screen">
        <h1>WebGL Required</h1>
        <p>
          arXiv Atlas needs WebGL to render the paper map. Please use a modern
          browser with hardware acceleration enabled.
        </p>
      </div>
    );
  }

  return (
    <div className="app">
      <Toaster position="bottom-center" />
      <div className="map-container">
        {papers.length > 0 && (
          <Map
            papers={papers}
            scores={normalizedScores}
            onHover={setHoveredPaper}
            onClick={setSelectedPaper}
          />
        )}
      </div>
      <div className="ui-overlay">
        <SearchBar
          disabled={!searchReady}
          loading={searching}
          modelProgress={modelProgress}
          onSearch={handleSearch}
          onClear={handleClear}
        />
        {searchError && (
          <div className="embeddings-error">{searchError}</div>
        )}
      </div>
      <Sidebar
        papers={papers}
        results={topResults}
        normalizedScores={normalizedScores}
        hoveredPaper={hoveredPaper}
        selectedPaper={selectedPaper}
        onClearSelected={() => setSelectedPaper(null)}
      />
      <MobilePopup
        paper={selectedPaper}
        onClose={() => setSelectedPaper(null)}
      />
    </div>
  );
}
