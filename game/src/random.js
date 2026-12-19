// A small seeded random number generator (mulberry32): the same seed gives the same
// archipelago, clouds and enemy patrols, which makes the screenshot scenes repeatable.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float between low and high from the seeded stream. */
export function randomRange(random, low, high) {
  return low + random() * (high - low);
}

/** An integer between low and high inclusive from the seeded stream. */
export function randomInt(random, low, high) {
  return low + Math.floor(random() * (high - low + 1));
}

/** One item from a list, chosen by the seeded stream. */
export function randomPick(random, items) {
  return items[Math.floor(random() * items.length) % items.length];
}
