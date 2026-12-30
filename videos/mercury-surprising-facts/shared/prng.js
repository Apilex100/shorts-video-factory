/**
 * Deterministic seeded PRNG helpers (mulberry32).
 * Use everywhere in procedural Three.js textures, starfields, and particle fields.
 * Never call unseeded Math.random() in HyperFrames compositions.
 */

export function hashStringToSeed(str) {
  let h = 2166136261 >>> 0;
  const s = String(str);
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createSeededRandom(seed = 1337) {
  let state = (typeof seed === "string" ? hashStringToSeed(seed) : seed) >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randRange(rand, min, max) {
  return min + rand() * (max - min);
}

export function randInt(rand, min, maxInclusive) {
  return Math.floor(randRange(rand, min, maxInclusive + 1));
}

export function pickSeeded(rand, items) {
  if (!Array.isArray(items) || items.length === 0) return undefined;
  return items[Math.floor(rand() * items.length)];
}

export function shuffleSeeded(rand, items) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}
