import type { Paper } from "../lib/embeddings";
import type { SearchResult } from "../lib/search";

interface SidebarProps {
  papers: Paper[];
  results: SearchResult[] | null;
  hoveredPaper: Paper | null;
}

export default function Sidebar({ papers, results, hoveredPaper }: SidebarProps) {
  const topResults = results?.slice(0, 10) ?? [];

  return (
    <div className="sidebar">
      <h1 className="sidebar-title">arXiv Atlas</h1>
      <p className="sidebar-subtitle">
        Interactive map of {papers.length.toLocaleString()} papers from 2026
      </p>

      {hoveredPaper && (
        <div className="hover-card">
          <h3>{hoveredPaper.title}</h3>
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
                    {paper.title}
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
