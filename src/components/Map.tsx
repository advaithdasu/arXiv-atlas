import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import DeckGL from "@deck.gl/react";
import { ScatterplotLayer } from "@deck.gl/layers";
import { HIGHLIGHT_THRESHOLD, type Paper } from "../lib/embeddings";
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
const MOBILE_BREAKPOINT = 768; // keep in sync with the @media query in App.css
const MAX_INITIAL_ZOOM = 4.8;
const FIT_PADDING = 0.9; // fraction of the viewport the full map may fill
// deck.gl's Web Mercator world is 512px wide at zoom 0 (not 256 like slippy-map tiles)
const TILE_SIZE = 512;
const CAMERA_ENABLED = true;
const CAMERA_THRESHOLD = 0.5;
const DIM_ALPHA = 25; // ~0.1 opacity for non-matches

interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function computeBounds(papers: Paper[]): Bounds {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of papers) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, maxX, minY, maxY };
}

/** Width of the sidebar actually covering the map (it is hidden on mobile). */
function sidebarWidth(): number {
  return window.innerWidth > MOBILE_BREAKPOINT ? SIDEBAR_WIDTH : 0;
}

function degreesPerPx(zoom: number): number {
  return 360 / (TILE_SIZE * Math.pow(2, zoom));
}

/** Largest zoom (capped) at which the whole map fits in the visible area. */
function fitZoom(b: Bounds): number {
  const visibleWidth = window.innerWidth - sidebarWidth();
  const spanX = b.maxX - b.minX || 1;
  const spanY = b.maxY - b.minY || 1;
  const pxPerDegree = FIT_PADDING * Math.min(visibleWidth / spanX, window.innerHeight / spanY);
  return Math.min(MAX_INITIAL_ZOOM, Math.log2((pxPerDegree * TILE_SIZE) / 360));
}

/**
 * View state that puts `center` (data coordinates) in the middle of the part
 * of the screen not covered by the sidebar.
 */
function viewStateFor(center: [number, number], zoom: number) {
  const offsetPx = sidebarWidth() / 2;
  return {
    longitude: center[0] + offsetPx * degreesPerPx(zoom),
    latitude: center[1],
    zoom,
    pitch: 0,
    bearing: 0,
  };
}

function getInitialViewState(b: Bounds) {
  const center: [number, number] = [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2];
  return viewStateFor(center, fitZoom(b));
}

interface MapProps {
  papers: Paper[];
  scores: Float32Array | null;
  onHover: (paper: Paper | null) => void;
  onClick: (paper: Paper | null) => void;
}

export default function Map({ papers, scores, onHover, onClick }: MapProps) {
  const bounds = useMemo(() => computeBounds(papers), [papers]);
  const [viewState, setViewState] = useState<Record<string, unknown>>(() =>
    getInitialViewState(bounds)
  );
  const lastCentroidRef = useRef<[number, number] | null>(null);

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
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional: camera must transition when scores update
    setViewState({
      ...viewStateFor(focus.center, fitZoom(bounds)),
      transitionDuration: 500,
    });
  }, [normalized, papers, bounds]);

  // Reset camera when search is cleared
  useEffect(() => {
    if (scores === null && lastCentroidRef.current !== null) {
      lastCentroidRef.current = null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional: camera must reset when search clears
      setViewState({
        ...getInitialViewState(bounds),
        transitionDuration: 500,
      });
    }
  }, [scores, bounds]);

  const zoom = (viewState.zoom as number) ?? MAX_INITIAL_ZOOM;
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
          const alpha = normalized[index] >= HIGHLIGHT_THRESHOLD ? 255 : DIM_ALPHA;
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
    (info: { object?: Paper }) => onHover(info.object ?? null),
    [onHover]
  );

  // Use the picked object from the click itself: touch devices never fire
  // hover, so the last-hovered paper is stale (or null) on a tap.
  const handleClick = useCallback(
    (info: { object?: Paper }) => onClick(info.object ?? null),
    [onClick]
  );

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
