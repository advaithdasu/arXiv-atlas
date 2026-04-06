// Polyfill Float16Array for Node.js test environment
// In browsers this is native (ES2025), but Node.js doesn't support it yet
if (typeof globalThis.Float16Array === "undefined") {
  // Use Float32Array as a drop-in for tests — the math is identical,
  // we just lose the 16-bit storage optimization
  (globalThis as Record<string, unknown>).Float16Array = Float32Array;
}
