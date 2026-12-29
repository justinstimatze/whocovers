// Taken from bizmodel-studio, src/domain/prng.ts, with the types removed. https://github.com/zallfm/bizmodel-studio
// Copyright (c) 2026 zallfm. MIT License; the full text is in THIRD-PARTY.md.
export function createSeededRng(seed) { // Mulberry32: the same seed always gives the same draws
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function sampleTriangular(rng, min, mode, max) {
  if (max <= min) return min;
  const m = Math.min(Math.max(mode, min), max), u = rng(), fc = (m - min) / (max - min);
  return u < fc ? min + Math.sqrt(u * (max - min) * (m - min)) : max - Math.sqrt((1 - u) * (max - min) * (max - m));
}
export function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const at = (Math.min(Math.max(p, 0), 100) / 100) * (sorted.length - 1), lo = Math.floor(at), hi = Math.ceil(at);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo);
}
