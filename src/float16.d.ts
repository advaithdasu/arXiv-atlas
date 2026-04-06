// Float16Array is ES2025 and available in all modern browsers since April 2025,
// but TypeScript's lib doesn't include it yet.
declare class Float16Array {
  constructor(buffer: ArrayBuffer);
  constructor(length: number);
  constructor(array: ArrayLike<number>);
  readonly length: number;
  readonly byteLength: number;
  [index: number]: number;
  [Symbol.iterator](): IterableIterator<number>;
}
