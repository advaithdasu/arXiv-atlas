import { describe, it, expect, vi, beforeEach } from "vitest";

describe("search module", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("embedQuery retries once on failure", async () => {
    let callCount = 0;
    global.fetch = vi.fn(async () => {
      callCount++;
      if (callCount === 1) {
        return new Response(null, { status: 500 });
      }
      return new Response(
        JSON.stringify({ embedding: new Array(384).fill(0.1) }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    // Import fresh to avoid module caching issues
    const { search } = await import("../src/lib/search");

    // Mock getEmbeddings to return a valid Float16Array
    const embeddings = await import("../src/lib/embeddings");
    vi.spyOn(embeddings, "getEmbeddings").mockReturnValue(
      new Float16Array(384)
    );

    const results = await search("test query");
    expect(results).toBeDefined();
    expect(callCount).toBe(2); // first call failed, second succeeded
  });

  it("throws after two failures", async () => {
    global.fetch = vi.fn(async () => {
      return new Response(null, { status: 500 });
    });

    const { search } = await import("../src/lib/search");
    const embeddings = await import("../src/lib/embeddings");
    vi.spyOn(embeddings, "getEmbeddings").mockReturnValue(
      new Float16Array(384)
    );

    await expect(search("test query")).rejects.toThrow("Search unavailable");
  });

  it("throws when embeddings not loaded", async () => {
    const { search } = await import("../src/lib/search");
    const embeddings = await import("../src/lib/embeddings");
    vi.spyOn(embeddings, "getEmbeddings").mockReturnValue(null);

    await expect(search("test")).rejects.toThrow("Embeddings not loaded");
  });
});
