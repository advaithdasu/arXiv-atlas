import { useState, useRef, useCallback } from "react";

interface SearchBarProps {
  disabled: boolean;
  loading: boolean;
  onSearch: (query: string) => void;
  onClear: () => void;
}

export default function SearchBar({
  disabled,
  loading,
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
      }, 300);
    },
    [onSearch, onClear]
  );

  return (
    <div className="search-bar">
      <input
        type="text"
        placeholder={disabled ? "Loading embeddings..." : "Search papers..."}
        value={value}
        onChange={handleChange}
        disabled={disabled}
        title={disabled ? "Loading embeddings..." : ""}
      />
      {loading && <span className="search-spinner">Searching...</span>}
    </div>
  );
}
