import { useMemo } from "react";
import type { Paper } from "../lib/embeddings";
import type { SearchResult } from "../lib/search";
import { latexToHtml } from "../lib/latex";

function PaperTitle({ title }: { title: string }) {
  const html = useMemo(() => latexToHtml(title), [title]);
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}

interface SidebarProps {
  papers: Paper[];
  results: SearchResult[] | null;
  hoveredPaper: Paper | null;
  selectedPaper: Paper | null;
  onClearSelected: () => void;
}

export default function Sidebar({ papers, results, hoveredPaper, selectedPaper, onClearSelected }: SidebarProps) {
  const topResults = results?.slice(0, 10) ?? [];
  const showHover = hoveredPaper && hoveredPaper.id !== selectedPaper?.id;

  return (
    <div className="sidebar">
      <h1 className="sidebar-title">arXiv Atlas</h1>
      <p className="sidebar-subtitle">
        Interactive map of {papers.length.toLocaleString()} papers from 2026
      </p>

      {selectedPaper && (
        <div className="sidebar-section">
          <h2 className="section-label">Selected</h2>
          <div className="hover-card">
            <div className="hover-card-header">
              <h3><PaperTitle title={selectedPaper.title} /></h3>
              <button className="close-btn" onClick={onClearSelected} aria-label="Close">
                ×
              </button>
            </div>
            <a
              href={`https://arxiv.org/abs/${selectedPaper.id}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              arxiv.org/abs/{selectedPaper.id}
            </a>
            <div className="hover-categories">
              {selectedPaper.categories.map((c) => (
                <span key={c} className="category-tag">
                  {c}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {showHover && (
        <div className="sidebar-section">
          <h2 className="section-label">Hovering</h2>
          <div className="hover-card">
            <h3><PaperTitle title={hoveredPaper.title} /></h3>
            <a
              href={`https://arxiv.org/abs/${hoveredPaper.id}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              arxiv.org/abs/{hoveredPaper.id}
            </a>
            <div className="hover-categories">
              {hoveredPaper.categories.map((c) => (
                <span key={c} className="category-tag">
                  {c}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {topResults.length > 0 && (
        <div className="search-results">
          <h2>Search Results</h2>
          <ul>
            {topResults.map((r) => {
              const paper = papers[r.index];
              if (!paper) return null;
              return (
                <li key={paper.id}>
                  <a
                    href={`https://arxiv.org/abs/${paper.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <PaperTitle title={paper.title} />
                  </a>
                  <span className="result-score">
                    {(r.score * 100).toFixed(0)}%
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
