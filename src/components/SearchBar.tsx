import { useState, useRef, useCallback } from "react";

interface SearchBarProps {
  disabled: boolean;
  loading: boolean;
  modelProgress: number | null; // 0-1 during model load, null when ready
  onSearch: (query: string) => void;
  onClear: () => void;
}

export default function SearchBar({
  disabled,
  loading,
  modelProgress,
  onSearch,
  onClear,
}: SearchBarProps) {
  const [value, setValue] = useState("");
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const text = e.target.value;
      setValue(text);

      if (debounceRef.current) clearTimeout(debounceRef.current);

      if (!text.trim()) {
        onClear();
        return;
      }

      debounceRef.current = setTimeout(() => {
        onSearch(text.trim());
      }, 500);
    },
    [onSearch, onClear]
  );

  const placeholder = disabled
    ? modelProgress !== null
      ? `Loading search model... ${Math.round((modelProgress ?? 0) * 100)}%`
      : "Loading embeddings..."
    : "Search papers...";

  return (
    <div className="search-bar">
      <input
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={handleChange}
        disabled={disabled}
        title={disabled ? placeholder : ""}
      />
      {loading && <span className="search-spinner">Searching...</span>}
    </div>
  );
}
