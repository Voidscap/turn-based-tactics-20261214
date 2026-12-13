// Deterministic seeded random: the same seed replays the same battle,
// and ?seed= in the URL makes screenshots reproducible.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

export function seedFromUrl() {
  const raw = new URLSearchParams(location.search).get('seed');
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : 20261214;
}
