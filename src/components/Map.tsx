import React, { useCallback, useMemo, useState } from "react";
import DeckGL from "@deck.gl/react";
import { ScatterplotLayer } from "@deck.gl/layers";
import type { Paper } from "../lib/embeddings";
import type { SearchResult } from "../lib/search";

const CLUSTER_COLORS: [number, number, number][] = [
  [31, 119, 180], [255, 127, 14], [44, 160, 44], [214, 39, 40],
  [148, 103, 189], [140, 86, 75], [227, 119, 194], [127, 127, 127],
  [188, 189, 34], [23, 190, 207], [174, 199, 232], [255, 187, 120],
  [152, 223, 138], [255, 152, 150], [197, 176, 213], [196, 156, 148],
  [247, 182, 210], [199, 199, 199], [219, 219, 141], [158, 218, 229],
  [57, 59, 121], [82, 84, 163], [107, 110, 207], [156, 158, 222],
  [99, 121, 57], [140, 162, 82], [181, 207, 107], [206, 219, 156],
  [140, 109, 49], [189, 158, 57],
];

const HIGHLIGHT_COLOR: [number, number, number] = [255, 215, 0];

const SIDEBAR_WIDTH = 340;

function getInitialViewState() {
  const dataCenter = { lng: 0.5, lat: 4.6 };
  const zoom = 4.8;
  const screenWidth = window.innerWidth;
  const visibleWidth = screenWidth - SIDEBAR_WIDTH;
  const offsetPx = (screenWidth - visibleWidth) / 2;
  const degreesPerPx = 360 / (256 * Math.pow(2, zoom));
  return {
    longitude: dataCenter.lng + offsetPx * degreesPerPx,
    latitude: dataCenter.lat,
    zoom,
    pitch: 0,
    bearing: 0,
  };
}

interface MapProps {
  papers: Paper[];
  searchResults: SearchResult[] | null;
  onHover: (paper: Paper | null) => void;
  onClick: (paper: Paper | null) => void;
}

export default function Map({ papers, searchResults, onHover, onClick }: MapProps) {
  const [viewState, setViewState] = useState(getInitialViewState);
  const hoveredRef = React.useRef<Paper | null>(null);

  const highlightSet = useMemo(() => {
    if (!searchResults) return null;
    const set = new Set<number>();
    for (const r of searchResults) set.add(r.index);
    return set;
  }, [searchResults]);

  const pointSize = Math.min(6, Math.max(0.15, Math.pow(2, viewState.zoom - 6)));

  const layer = useMemo(
    () =>
      new ScatterplotLayer<Paper>({
        id: "papers",
        data: papers,
        getPosition: (d) => [d.x, d.y],
        getRadius: pointSize,
        radiusUnits: "pixels" as const,
        getFillColor: (d, { index }) => {
          if (highlightSet) {
            if (highlightSet.has(index)) return HIGHLIGHT_COLOR;
            const base = CLUSTER_COLORS[d.cluster_id % CLUSTER_COLORS.length];
            return [base[0], base[1], base[2], 50];
          }
          return CLUSTER_COLORS[d.cluster_id % CLUSTER_COLORS.length];
        },
        pickable: true,
        updateTriggers: {
          getFillColor: [highlightSet],
        },
      }),
    [papers, highlightSet, pointSize]
  );

  const handleHover = useCallback(
    (info: { object?: Paper }) => {
      const paper = info.object ?? null;
      hoveredRef.current = paper;
      onHover(paper);
    },
    [onHover]
  );

  const handleClick = useCallback(() => {
    onClick(hoveredRef.current);
  }, [onClick]);

  return (
    <DeckGL
      viewState={viewState}
      onViewStateChange={({ viewState: vs }) => setViewState(vs as typeof viewState)}
      controller={true}
      layers={[layer]}
      onHover={handleHover}
      onClick={handleClick}
      getCursor={({ isHovering }) => (isHovering ? "pointer" : "grab")}
    />
  );
}
