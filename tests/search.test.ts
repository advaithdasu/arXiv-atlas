import { describe, it, expect } from "vitest";
import { computeFocusRegion } from "../src/lib/focus";
import type { Paper } from "../src/lib/embeddings";

function makePaper(x: number, y: number, cluster_id = 0): Paper {
  return {
    id: `${x}-${y}`,
    title: "test",
    categories: ["cs.AI"],
    x,
    y,
    cluster_id,
    cluster_label: "test",
  };
}

describe("computeFocusRegion", () => {
  it("returns weighted centroid of high-score papers", () => {
    const papers = [
      makePaper(0, 0),
      makePaper(10, 10),
      makePaper(5, 5),
    ];
    // Only paper at (10,10) and (5,5) are above threshold
    const scores = new Float32Array([0.1, 1.0, 0.8]);

    const result = computeFocusRegion(papers, scores, 0.7);
    expect(result).not.toBeNull();
    // Centroid should be weighted toward (10,10) since score=1.0 > score=0.8
    expect(result!.center[0]).toBeGreaterThan(5);
    expect(result!.center[1]).toBeGreaterThan(5);
  });

  it("returns null when all scores below threshold", () => {
    const papers = [makePaper(0, 0), makePaper(1, 1)];
    const scores = new Float32Array([0.1, 0.2]);
    const result = computeFocusRegion(papers, scores, 0.7);
    expect(result).toBeNull();
  });

  it("returns null for empty arrays", () => {
    const result = computeFocusRegion([], new Float32Array([]), 0.7);
    expect(result).toBeNull();
  });

  it("handles single paper above threshold", () => {
    const papers = [makePaper(5, 5)];
    const scores = new Float32Array([0.9]);
    const result = computeFocusRegion(papers, scores, 0.7);
    expect(result).not.toBeNull();
    expect(result!.center[0]).toBeCloseTo(5, 1);
    expect(result!.center[1]).toBeCloseTo(5, 1);
  });

  it("defaults to the map's highlight threshold, ignoring merely above-median papers", () => {
    // Many moderately-scored papers far away must not drag the camera off
    // the small set that is actually highlighted.
    const papers = [makePaper(10, 10), makePaper(10.2, 10)];
    const scores = [0.999, 0.998];
    for (let i = 0; i < 1000; i++) {
      papers.push(makePaper(0, 0));
      scores.push(0.9);
    }
    const result = computeFocusRegion(papers, new Float32Array(scores));
    expect(result).not.toBeNull();
    expect(result!.center[0]).toBeCloseTo(10.1, 1);
    expect(result!.center[1]).toBeCloseTo(10, 1);
  });

  it("returns center only (no zoom)", () => {
    const papers = [
      makePaper(0, 0),
      makePaper(2, 2),
    ];
    const scores = new Float32Array([0.9, 0.8]);
    const result = computeFocusRegion(papers, scores, 0.7);
    expect(result).not.toBeNull();
    expect(result).toHaveProperty("center");
    expect(result).not.toHaveProperty("zoom");
  });
});
