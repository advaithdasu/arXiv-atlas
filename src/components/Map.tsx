import React, { useCallback, useEffect, useMemo, useState } from "react";
import DeckGL from "@deck.gl/react";
import { ScatterplotLayer } from "@deck.gl/layers";
import type { Paper } from "../lib/embeddings";
import { computeFocusRegion } from "../lib/focus";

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

const SIDEBAR_WIDTH = 340;
const CAMERA_ENABLED = true;
const CAMERA_THRESHOLD = 0.5;
const DIM_ALPHA = 25; // ~0.1 opacity for non-matches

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
  scores: Float32Array | null;
  onHover: (paper: Paper | null) => void;
  onClick: (paper: Paper | null) => void;
}

export default function Map({ papers, scores, onHover, onClick }: MapProps) {
  const [viewState, setViewState] = useState<Record<string, unknown>>(getInitialViewState);
  const hoveredRef = React.useRef<Paper | null>(null);
  const lastCentroidRef = React.useRef<[number, number] | null>(null);

  // scores prop is already normalized (sigmoid) by App.tsx
  const normalized = scores;

  // Camera auto-zoom when scores change
  useEffect(() => {
    if (!CAMERA_ENABLED || !normalized || !papers.length) return;

    const focus = computeFocusRegion(papers, normalized);
    if (!focus) return;

    const last = lastCentroidRef.current;
    if (last) {
      const dx = focus.center[0] - last[0];
      const dy = focus.center[1] - last[1];
      if (Math.sqrt(dx * dx + dy * dy) < CAMERA_THRESHOLD) return;
    }

    lastCentroidRef.current = focus.center;
    const initial = getInitialViewState();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional: camera must transition when scores update
    setViewState({
      ...initial,
      longitude: focus.center[0],
      latitude: focus.center[1],
      transitionDuration: 500,
    });
  }, [normalized, papers]);

  // Reset camera when search is cleared
  useEffect(() => {
    if (scores === null && lastCentroidRef.current !== null) {
      lastCentroidRef.current = null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional: camera must reset when search clears
      setViewState({
        ...getInitialViewState(),
        transitionDuration: 500,
      });
    }
  }, [scores]);

  const zoom = (viewState.zoom as number) ?? 4.8;
  const pointSize = Math.min(6, Math.max(0.15, Math.pow(2, zoom - 6)));

  const layer = useMemo(
    () =>
      new ScatterplotLayer<Paper>({
        id: "papers",
        data: papers,
        getPosition: (d) => [d.x, d.y],
        getRadius: pointSize,
        radiusUnits: "pixels" as const,
        getFillColor: (d, { index }) => {
          const base = CLUSTER_COLORS[d.cluster_id % CLUSTER_COLORS.length];
          if (!normalized) return base;
          const alpha = normalized[index] >= 0.995 ? 255 : DIM_ALPHA;
          return [base[0], base[1], base[2], alpha];
        },
        pickable: true,
        transitions: {
          getFillColor: { duration: 300 },
        },
        updateTriggers: {
          getFillColor: [normalized],
        },
      }),
    [papers, normalized, pointSize]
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
