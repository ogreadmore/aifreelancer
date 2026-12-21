/* Small maths helpers and the seeded random-number generator.
   Everything the simulation and the world builder do with chance goes through RNG, never Math.random:
   two players given the same seed must build the same world and see the same enemy decisions.
   Math.random is kept for things that are only for show (sparks, shake). */

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
/** Move a toward b at rate k per second, independent of the step length. */
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
/** Wrap an angle to -PI..PI. */
export const wrapPi = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const dampAngle = (a, b, k, dt) => a + wrapPi(b - a) * (1 - Math.exp(-k * dt));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** A well-mixed 32-bit hash of a seed and two integers (a chunk's column and row, say). */
export function hash2(seed, x, y) {
  let h = (seed ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** mulberry32: small, fast, and its whole state is one integer, so it can be saved and sent. */
export class RNG {
  constructor(seed) { this.s = seed >>> 0; }
  next() {
    let t = (this.s = (this.s + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** range(a) is 0..a; range(a, b) is a..b. */
  range(a, b) { return b === undefined ? this.next() * a : a + this.next() * (b - a); }
  int(n) { return (this.next() * n) | 0; }
  pick(arr) { return arr[(this.next() * arr.length) | 0]; }
  chance(p) { return this.next() < p; }
  sign() { return this.next() < 0.5 ? -1 : 1; }
}

/** For-show randomness. */
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const pick = a => a[(Math.random() * a.length) | 0];
