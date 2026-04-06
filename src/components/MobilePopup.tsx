import type { Paper } from "../lib/embeddings";
import PaperTitle from "./PaperTitle";

interface MobilePopupProps {
  paper: Paper | null;
  onClose: () => void;
}

export default function MobilePopup({ paper, onClose }: MobilePopupProps) {
  if (!paper) return null;

  return (
    <div className="mobile-popup">
      <div className="hover-card">
        <div className="hover-card-header">
          <h3><PaperTitle title={paper.title} /></h3>
          <button className="close-btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <a
          href={`https://arxiv.org/abs/${paper.id}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          arxiv.org/abs/{paper.id}
        </a>
        <div className="hover-categories">
          {paper.categories.map((c) => (
            <span key={c} className="category-tag">
              {c}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
