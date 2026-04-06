import { useState, useEffect, useCallback } from "react";
import toast, { Toaster } from "react-hot-toast";
import Map from "./components/Map";
import SearchBar from "./components/SearchBar";
import Sidebar from "./components/Sidebar";
import MobilePopup from "./components/MobilePopup";
import { loadEmbeddings, type Paper } from "./lib/embeddings";
import { search, type SearchResult } from "./lib/search";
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
  const [embeddingsReady, setEmbeddingsReady] = useState(false);
  const [embeddingsError, setEmbeddingsError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null);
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

  // Load embeddings after papers are loaded
  useEffect(() => {
    if (papers.length === 0) return;
    loadEmbeddings(papers.length)
      .then(() => setEmbeddingsReady(true))
      .catch((err) => {
        console.error("Failed to load embeddings:", err);
        setEmbeddingsError("Embeddings unavailable");
      });
  }, [papers.length]);

  const handleSearch = useCallback(async (query: string) => {
    setSearching(true);
    try {
      const results = await search(query);
      setSearchResults(results);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Search failed");
    } finally {
      setSearching(false);
    }
  }, []);

  const handleClear = useCallback(() => {
    setSearchResults(null);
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
            searchResults={searchResults}
            onHover={setHoveredPaper}
            onClick={setSelectedPaper}
          />
        )}
      </div>
      <div className="ui-overlay">
        <SearchBar
          disabled={!embeddingsReady}
          loading={searching}
          onSearch={handleSearch}
          onClear={handleClear}
        />
        {embeddingsError && (
          <div className="embeddings-error">{embeddingsError}</div>
        )}
      </div>
      <Sidebar
        papers={papers}
        results={searchResults}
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
