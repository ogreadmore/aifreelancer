/* The world: what stands where, and what can be hit.

   The country is far too large to hold in memory at once, so it is built in square chunks as they are needed. A chunk's contents depend
   only on the world's seed and the chunk's place on the map: every player who shares a seed builds exactly the same country, and a chunk
   that is thrown away comes back identical. Nothing in this file draws anything. It produces lists of coloured triangles and lines for the
   renderer, and a list of solid blocks for the simulation, and it answers the simulation's questions ("does this sphere touch anything?",
   "does this shot reach its target?").

   The scenery follows the original game's seven sectors: the same shapes and colours, placed around a point on the map where the original
   placed them around a flight path. */

import { RNG, hash2, TAU, clamp } from './util.js';
import { C, CH, WORLD_R, HEX, DISTRICTS, TOWER, OUTER, districtAt, LM, ARCHI, ATLAS } from './config.js';

/* ---------------- a small matrix kit ----------------
   A transform is twelve numbers: three rows of a 3 x 3 (turn and stretch) with the position as each row's fourth number.
   Turns are given as three angles applied in the same order Three.js uses, so shapes copied from the original keep their poses. */
const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
function compose(x, y, z, rx, ry, rz, sx, sy, sz) {
  const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz);
  return [c * e * sx, -c * f * sy, d * sz, x,
    (a * f + b * e * d) * sx, (a * e - b * f * d) * sy, -b * c * sz, y,
    (b * f - a * e * d) * sx, (b * e + a * f * d) * sy, a * c * sz, z];
}
function mul(A, B) {
  return [
    A[0] * B[0] + A[1] * B[4] + A[2] * B[8], A[0] * B[1] + A[1] * B[5] + A[2] * B[9], A[0] * B[2] + A[1] * B[6] + A[2] * B[10], A[0] * B[3] + A[1] * B[7] + A[2] * B[11] + A[3],
    A[4] * B[0] + A[5] * B[4] + A[6] * B[8], A[4] * B[1] + A[5] * B[5] + A[6] * B[9], A[4] * B[2] + A[5] * B[6] + A[6] * B[10], A[4] * B[3] + A[5] * B[7] + A[6] * B[11] + A[7],
    A[8] * B[0] + A[9] * B[4] + A[10] * B[8], A[8] * B[1] + A[9] * B[5] + A[10] * B[9], A[8] * B[2] + A[9] * B[6] + A[10] * B[10], A[8] * B[3] + A[9] * B[7] + A[10] * B[11] + A[11]
  ];
}

const rgbCache = new Map();
function rgb(hex) { let c = rgbCache.get(hex); if (!c) { c = [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255]; rgbCache.set(hex, c); } return c; }

/* The original lights its solid volumes with a soft overall light and one lamp from above and to the left. Here that shading is worked out
   once per face and stored in the face's colour, so the whole world can be drawn with one unlit material. */
const LL = Math.hypot(0.5, 1, 0.9), LX = -0.5 / LL, LY = 1 / LL, LZ = 0.9 / LL;
const shade = d => 0.72 + 0.5 * Math.max(0, d);

const circCache = new Map();
function circ(n) { let t = circCache.get(n); if (!t) { t = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU; t.push(Math.cos(a), Math.sin(a)); } circCache.set(n, t); } return t; }

const BOXF = [
  [[-.5, -.5, -.5], [-.5, -.5, .5], [-.5, .5, .5], [-.5, .5, -.5]], [[.5, -.5, -.5], [.5, .5, -.5], [.5, .5, .5], [.5, -.5, .5]],
  [[-.5, -.5, -.5], [.5, -.5, -.5], [.5, -.5, .5], [-.5, -.5, .5]], [[-.5, .5, -.5], [-.5, .5, .5], [.5, .5, .5], [.5, .5, -.5]],
  [[-.5, -.5, -.5], [-.5, .5, -.5], [.5, .5, -.5], [.5, -.5, -.5]], [[-.5, -.5, .5], [.5, -.5, .5], [.5, .5, .5], [-.5, .5, .5]]
];
const PLATE = [[-.5, -.5, 0], [.5, -.5, 0], [.5, .5, 0], [-.5, .5, 0]];
/* the hyperboloid lattice of the original's towers, as line ends in a unit box (radius 1 at the foot, height 1) */
function latticeLines(n, r1, phi, rings) {
  const p = [];
  for (let i = 0; i < n; i++) { const a = i / n * TAU; for (const s of [1, -1]) p.push(Math.cos(a), 0, Math.sin(a), r1 * Math.cos(a + s * phi), 1, r1 * Math.sin(a + s * phi)); }
  for (let k = 0; k <= rings; k++) {
    const f = k / rings, rad = Math.sqrt((1 - f) * (1 - f) + f * f * r1 * r1 + 2 * (1 - f) * f * r1 * Math.cos(phi));
    for (let j = 0; j < 24; j++) { const a0 = j / 24 * TAU, a1 = (j + 1) / 24 * TAU; p.push(rad * Math.cos(a0), f, rad * Math.sin(a0), rad * Math.cos(a1), f, rad * Math.sin(a1)); }
  }
  return p;
}
const LATTICE = [latticeLines(14, 0.42, 2.1, 5), latticeLines(10, 0.7, 1.4, 3)];

/* ---------------- the builder ----------------
   Scenery is described with calls like box(), disc() and ring(), in the spirit of the original's M(geometry, material, ...) helper.
   push() and pop() nest one frame inside another, as a Three.js Group would. */
class Builder {
  constructor() {
    this.base = { p: [], c: [] };    // the ground itself, coloured by district
    this.paint = { p: [], c: [] };   // shapes painted on the ground, drawn in the order they were added
    this.flat = { p: [], c: [] };    // everything that stands or floats
    this.line = { p: [], c: [] };    // thin lines: lattices, fans, grids
    this.gtex = { p: [], u: [] };    // ground that carries the Tower district's grid
    this.atlas = { p: [], u: [] };   // lettered plates
    this.solids = [];
    this.P = IDENT; this.stack = []; this.tgt = this.flat; this.onGround = false;
  }
  push(x, y, z, rx = 0, ry = 0, rz = 0, s = 1) { this.stack.push(this.P); this.P = mul(this.P, compose(x, y, z, rx, ry, rz, s, s, s)); }
  pop() { this.P = this.stack.pop(); }
  /** Start painting on the ground: the frame's XY plane lies flat (its Y pointing north), turned by rot. */
  ground(x, z, rot = 0) { this.stack.push(this.P); this.P = compose(x, 0, z, -Math.PI / 2, 0, rot, 1, 1, 1); this.tgt = this.paint; this.onGround = true; }
  endGround() { this.P = this.stack.pop(); this.tgt = this.flat; this.onGround = false; }

  _t(W, x0, y0, z0, x1, y1, z1, x2, y2, z2, c, k) {
    const p = this.tgt.p, q = this.tgt.c, g = this.onGround;
    p.push(W[0] * x0 + W[1] * y0 + W[2] * z0 + W[3], g ? 0 : W[4] * x0 + W[5] * y0 + W[6] * z0 + W[7], W[8] * x0 + W[9] * y0 + W[10] * z0 + W[11],
      W[0] * x1 + W[1] * y1 + W[2] * z1 + W[3], g ? 0 : W[4] * x1 + W[5] * y1 + W[6] * z1 + W[7], W[8] * x1 + W[9] * y1 + W[10] * z1 + W[11],
      W[0] * x2 + W[1] * y2 + W[2] * z2 + W[3], g ? 0 : W[4] * x2 + W[5] * y2 + W[6] * z2 + W[7], W[8] * x2 + W[9] * y2 + W[10] * z2 + W[11]);
    const r = Math.min(1, c[0] * k), gg = Math.min(1, c[1] * k), b = Math.min(1, c[2] * k);
    q.push(r, gg, b, r, gg, b, r, gg, b);
  }
  _q(W, A, B, D, E, c, k) { this._t(W, A[0], A[1], A[2], B[0], B[1], B[2], D[0], D[1], D[2], c, k); this._t(W, A[0], A[1], A[2], D[0], D[1], D[2], E[0], E[1], E[2], c, k); }
  /** How brightly a surface facing (nx, ny, nz) in the shape's own frame is lit. */
  _lit(W, nx, ny, nz) {
    const x = W[0] * nx + W[1] * ny + W[2] * nz, y = W[4] * nx + W[5] * ny + W[6] * nz, z = W[8] * nx + W[9] * ny + W[10] * nz, l = Math.hypot(x, y, z) || 1;
    return shade((x * LX + y * LY + z * LZ) / l);
  }

  /** A block. o.vol shades it like a solid volume; o.solid makes it something a craft can hit. */
  box(hex, sx, sy, sz, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, o) {
    const W = mul(this.P, compose(x, y, z, rx, ry, rz, sx, sy, sz)), c = rgb(hex), vol = !!(o && o.vol);
    for (let f = 0; f < 6; f++) {
      const F = BOXF[f], ax = f >> 1, sg = f & 1 ? 1 : -1;   // faces come in pairs: -X +X -Y +Y -Z +Z
      const k = vol ? this._lit(W, ax === 0 ? sg : 0, ax === 1 ? sg : 0, ax === 2 ? sg : 0) : 1;
      this._q(W, F[0], F[1], F[2], F[3], c, k);
    }
    if (o && o.solid) this.solid(W);
  }
  /** A flat rectangle in the frame's XY plane. */
  plate(hex, w, h, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, o) {
    const W = mul(this.P, compose(x, y, z, rx, ry, rz, w, h, 1));
    this._q(W, PLATE[0], PLATE[1], PLATE[2], PLATE[3], rgb(hex), 1);
    if (o && o.solid) this.solid(W);
  }
  /** Any four points in the frame's XY plane. */
  quad(hex, x0, y0, x1, y1, x2, y2, x3, y3) { this._q(this.P, [x0, y0, 0], [x1, y1, 0], [x2, y2, 0], [x3, y3, 0], rgb(hex), 1); }
  /** A filled circle, or an ellipse when the two radii differ. */
  disc(hex, r1, r2, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 28) {
    const W = mul(this.P, compose(x, y, z, rx, ry, rz, r1, r2, 1)), t = circ(seg), c = rgb(hex);
    for (let i = 0; i < seg; i++) this._t(W, 0, 0, 0, t[i * 2], t[i * 2 + 1], 0, t[i * 2 + 2], t[i * 2 + 3], 0, c, 1);
  }
  /** A ring of outer radius r whose hole is `inner` of it (0.975 is the original's thin ring, 0.86 its heavy one). */
  ring(hex, r, inner, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 48) {
    const W = mul(this.P, compose(x, y, z, rx, ry, rz, r, r, 1)), t = circ(seg), c = rgb(hex);
    for (let i = 0; i < seg; i++) {
      const c0 = t[i * 2], s0 = t[i * 2 + 1], c1 = t[i * 2 + 2], s1 = t[i * 2 + 3];
      this._q(W, [c0 * inner, s0 * inner, 0], [c0, s0, 0], [c1, s1, 0], [c1 * inner, s1 * inner, 0], c, 1);
    }
  }
  tri(hex, sx, sy, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const W = mul(this.P, compose(x, y, z, rx, ry, rz, sx, sy, 1)); this._t(W, 0, 1, 0, -0.87, -0.5, 0, 0.87, -0.5, 0, rgb(hex), 1);
  }
  crescent(hex, s, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const W = mul(this.P, compose(x, y, z, rx, ry, rz, s, s, 1)), c = rgb(hex), n = 14;
    const pt = k => { const o = -Math.PI / 2 + k * Math.PI / n, i = -1.03 + k * 2.06 / n; return [[Math.cos(o), Math.sin(o), 0], [-0.6 + 1.166 * Math.cos(i), 1.166 * Math.sin(i), 0]]; };
    for (let k = 0; k < n; k++) { const a = pt(k), b = pt(k + 1); this._q(W, a[1], a[0], b[0], b[1], c, 1); }
  }
  /** An upright cylinder (its axis along the frame's Y). */
  cyl(hex, r, h, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, o) {
    const W = mul(this.P, compose(x, y, z, rx, ry, rz, r, h, r)), seg = 16, t = circ(seg), c = rgb(hex), vol = !!(o && o.vol);
    for (let i = 0; i < seg; i++) {
      const c0 = t[i * 2], s0 = t[i * 2 + 1], c1 = t[i * 2 + 2], s1 = t[i * 2 + 3];
      this._q(W, [c0, -.5, s0], [c1, -.5, s1], [c1, .5, s1], [c0, .5, s0], c, vol ? this._lit(W, c0 + c1, 0, s0 + s1) : 1);
      this._t(W, 0, .5, 0, c0, .5, s0, c1, .5, s1, c, vol ? this._lit(W, 0, 1, 0) : 1);
      this._t(W, 0, -.5, 0, c0, -.5, s0, c1, -.5, s1, c, vol ? this._lit(W, 0, -1, 0) : 1);
    }
    if (o && o.solid) this.solid(mul(this.P, compose(x, y, z, rx, ry, rz, r * 1.6, h, r * 1.6)));
  }
  /** A cone or, with seg 4, a pyramid: point up, base down. */
  cone(hex, r, h, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 16, o) {
    const W = mul(this.P, compose(x, y, z, rx, ry, rz, r, h, r)), t = circ(seg), c = rgb(hex), vol = !!(o && o.vol);
    for (let i = 0; i < seg; i++) {
      const c0 = t[i * 2], s0 = t[i * 2 + 1], c1 = t[i * 2 + 2], s1 = t[i * 2 + 3];
      this._t(W, 0, .5, 0, c0, -.5, s0, c1, -.5, s1, c, vol ? this._lit(W, c0 + c1, 0.8, s0 + s1) : 1);
    }
    if (o && o.solid) this.solid(mul(this.P, compose(x, y, z, rx, ry, rz, r * 1.1, h, r * 1.1)));
  }
  /** A straight thin line between two points of the frame. */
  seg(hex, x0, y0, z0, x1, y1, z1) {
    const W = this.P, c = rgb(hex);
    this.line.p.push(W[0] * x0 + W[1] * y0 + W[2] * z0 + W[3], W[4] * x0 + W[5] * y0 + W[6] * z0 + W[7], W[8] * x0 + W[9] * y0 + W[10] * z0 + W[11],
      W[0] * x1 + W[1] * y1 + W[2] * z1 + W[3], W[4] * x1 + W[5] * y1 + W[6] * z1 + W[7], W[8] * x1 + W[9] * y1 + W[10] * z1 + W[11]);
    this.line.c.push(c[0], c[1], c[2], c[0], c[1], c[2]);
  }
  _lines(W, L, c) {
    const p = this.line.p, q = this.line.c;
    for (let i = 0; i < L.length; i += 3) { const x = L[i], y = L[i + 1], z = L[i + 2]; p.push(W[0] * x + W[1] * y + W[2] * z + W[3], W[4] * x + W[5] * y + W[6] * z + W[7], W[8] * x + W[9] * y + W[10] * z + W[11]); q.push(c[0], c[1], c[2]); }
  }
  /** A lattice tower standing at (x, y, z): kind 0 is the tall waisted one, 1 the squat one. */
  lattice(hex, kind, r, h, x = 0, y = 0, z = 0) { this._lines(mul(this.P, compose(x, y, z, 0, 0, 0, r, h, r)), LATTICE[kind], rgb(hex)); }
  /** A fan of n lines from the frame's origin. */
  fan(hex, n, spread, s) { for (let i = 0; i < n; i++) { const a = (i / (n - 1) - 0.5) * spread; this.seg(hex, 0, 0, 0, Math.sin(a) * s, Math.cos(a) * s, 0); } }
  /** A square grid of lines, s wide, in the frame's XY plane. */
  grid(hex, n, s) { for (let i = 0; i <= n; i++) { const t = (i / n - 0.5) * s, h = s / 2; this.seg(hex, t, -h, 0, t, h, 0); this.seg(hex, -h, t, 0, h, t, 0); } }
  /** A lettered plate cut from the atlas. */
  sign(rect, w, h, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const W = mul(this.P, compose(x, y, z, rx, ry, rz, w, h, 1)), p = this.atlas.p, u = this.atlas.u;
    const u0 = (rect[0] + 1) / 1024, u1 = (rect[0] + rect[2] - 1) / 1024, v1 = 1 - (rect[1] + 1) / 1024, v0 = 1 - (rect[1] + rect[3] - 1) / 1024;
    const V = [[-.5, -.5, u0, v0], [.5, -.5, u1, v0], [.5, .5, u1, v1], [-.5, -.5, u0, v0], [.5, .5, u1, v1], [-.5, .5, u0, v1]];
    for (const [a, b, uu, vv] of V) { p.push(W[0] * a + W[1] * b + W[3], W[4] * a + W[5] * b + W[7], W[8] * a + W[9] * b + W[11]); u.push(uu, vv); }
  }
  /** Record a unit cube under transform W as something solid. Thin things are given a little thickness so nothing can slip through them. */
  solid(W) {
    let ax = Math.hypot(W[0], W[4], W[8]), ay = Math.hypot(W[1], W[5], W[9]), az = Math.hypot(W[2], W[6], W[10]);
    const m = [W[0] / ax, W[4] / ax, W[8] / ax, W[1] / ay, W[5] / ay, W[9] / ay, W[2] / az, W[6] / az, W[10] / az];
    const hx = Math.max(ax / 2, 0.7), hy = Math.max(ay / 2, 0.7), hz = Math.max(az / 2, 0.7);
    this.solids.push({ x: W[3], y: W[7], z: W[11], hx, hy, hz, r: Math.hypot(hx, hy, hz), m });
  }
  solidBox(x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) { this.solid(mul(this.P, compose(x, y, z, rx, ry, rz, sx, sy, sz))); }
}

/* ---------------- shapes shared by several districts ---------------- */
const PAL1 = [C.red, C.red, C.yellow, C.ochre, C.blue, C.pink, C.cream, C.cream, C.gray, C.green, C.navy, C.brown, C.white, C.soot];

/** The original's suprematist composition: a handful of flat bars and blocks on one slant, a few thin lines, sometimes a circle or a crescent. */
function composition(b, R, s, pal) {
  const n = 4 + R.int(6), base = R.range(TAU), th = Math.max(0.5, 0.12 * s), ln = Math.max(0.3, 0.07 * s);
  for (let i = 0; i < n; i++) {
    const w = R.range(1.2, 7) * s, h = R.range(0.6, 3.2) * s;
    b.box(R.pick(pal), w, h, th, R.range(-5, 5) * s, R.range(-5, 5) * s, R.range(-3.5, 3.5) * s, 0, 0, base + R.pick([0, 0, Math.PI / 2]) + R.range(-0.06, 0.06));
  }
  for (let i = 0, k = 2 + R.int(3); i < k; i++)
    b.box(R.pick([C.cream, C.gray, C.red, C.yellow]), R.range(6, 17) * s, ln, ln, R.range(-4, 4) * s, R.range(-4, 4) * s, R.range(-3, 3) * s, 0, 0, base + R.pick([0, Math.PI / 2, 0.5]));
  if (R.chance(0.5)) b.disc(R.pick([C.green, C.black, C.red, C.cream, C.blue]), 1.3 * s, 1.3 * s, R.range(-6, 6) * s, R.range(-6, 6) * s, R.range(-2, 2) * s);
  if (R.chance(0.3)) b.crescent(R.pick([C.blue, C.cream, C.yellow]), 2 * s, R.range(-6, 6) * s, R.range(-6, 6) * s, R.range(-2, 2) * s, 0, 0, R.range(TAU));
}
function crossMark(b, hex, s) { const t = Math.max(0.3, 0.06 * s); b.box(hex, 6 * s, t, t); b.box(hex, t, 3 * s, t, 0, 0.6 * s, 0); b.box(hex, 1.6 * s, t, t, 0, 1.4 * s, 0); }

/** Printed cloth, w wide and h tall, centred in the frame's XY plane. kind 0: stripes. 1: chevrons. 2: dots (for the ground only). p: the repeat. */
function cloth(b, kind, A, B, w, h, p) {
  if (kind === 0) {
    const n = Math.max(2, Math.round(w / (p / 2))), sw = w / n;
    for (let i = 0; i < n; i++) b.plate(i % 2 ? B : A, sw, h, -w / 2 + (i + 0.5) * sw, 0, 0);
  } else if (kind === 1) {
    const m = Math.max(1, Math.round(w / p)), zw = w / m, amp = zw * 0.45;
    for (let y = -h / 2 - amp / 2, r = 0; y < h / 2 - amp / 2; r++) {
      const t = Math.min((r % 2 ? 0.7 : 0.3) * p, h / 2 - amp / 2 - y + 0.01), col = r % 2 ? B : A;
      for (let j = 0; j < m; j++) {
        const xl = -w / 2 + j * zw, xm = xl + zw / 2, xr = xl + zw;
        b.quad(col, xl, y, xm, y + amp, xm, y + amp + t, xl, y + t); b.quad(col, xm, y + amp, xr, y, xr, y + t, xm, y + amp + t);
      }
      y += t;
    }
  } else {
    b.plate(B, w, h);
    const nx = Math.max(1, Math.floor(w / p)), ny = Math.max(1, Math.floor(h / p));
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const x = (i + 0.5 - nx / 2) * p, y = (j + 0.5 - ny / 2) * p;
      if ((i + j) % 2) b.ring(A, p * 0.32, 0.7, x, y, 0, 0, 0, 0, 14); else b.disc(A, p * 0.36, p * 0.36, x, y, 0, 0, 0, 0, 14);
    }
  }
}
const CLOTH = [[C.black, C.cream], [C.blue, C.cream], [C.red, C.cream], [C.black, C.red], [C.cream, C.blue]];

/** A strip of film running along the frame's X: sprocket holes, and a frame of a staring eye again and again. */
function film(b, len, h) {
  const fw = h * 1.33, n = Math.max(1, Math.floor(len / fw)), x0 = -n * fw / 2;
  if (b.onGround) b.plate(0x101010, len, h); else b.box(0x101010, len, h, 1.2);
  for (let i = 0; i < n; i++) {
    const cx = x0 + (i + 0.5) * fw;
    for (const s of b.onGround ? [1] : [1, -1]) {
      for (let j = 0; j < 3; j++) { const hx = cx + ((j + 0.5) / 3 - 0.5) * fw; b.plate(C.cream, fw * 0.12, h * 0.1, hx, h * 0.39, s * 0.9); b.plate(C.cream, fw * 0.12, h * 0.1, hx, -h * 0.39, s * 0.9); }
      b.plate(C.gray, fw * 0.9, h * 0.5, cx, 0, s * 0.9); b.disc(C.black, h * 0.18, h * 0.18, cx, 0, s * 1.5, 0, 0, 0, 14); b.disc(C.cream, h * 0.05, h * 0.05, cx + h * 0.06, h * 0.05, s * 2.1, 0, 0, 0, 8);
    }
  }
}
/** The kino-eye: it looks out of both faces. */
function eye(b, s) {
  const d = Math.max(0.7, 0.03 * s);
  b.disc(C.cream, 1.7 * s, s);
  for (const k of [1, -1]) { b.disc(C.gray, 0.72 * s, 0.72 * s, 0, 0, k * d); b.disc(C.black, 0.38 * s, 0.38 * s, 0, 0, k * 2 * d); b.disc(C.white, 0.1 * s, 0.1 * s, 0.2 * s, 0.2 * s, k * 3 * d, 0, 0, 0, 10); }
}
/** A thin ring gate, or several nested one behind another. */
function ringGate(b, R, cols, r0, n, red) { for (let i = 0; i < n; i++) b.ring(i === 0 && red ? C.red : R.pick(cols), r0 + i * 11, 0.975, 0, 0, -i * 7.5); }

/* ---------------- standing scenery, district by district ----------------
   Each function places one thing at a point on the map. Sizes are the original's, scaled up about three times: there the scenery
   stood beside a narrow path, here it has to read from a long way off and leave room to fly between.

   What is solid follows one rule a player can read at a glance: anything flat (the paper-thin planes of a composition, cloth, film,
   posters) can be flown through like the painting it is; anything with real bulk (blocks, beams, towers, chimneys) cannot. So the
   paper districts are open sky to dive through, and the two districts of architecture, the proun and the tower's city, ask for care. */
const SITE = [];
/* I: the suprematist void */
SITE[0] = (b, R, x, z) => {
  const k = R.next();
  if (k < 0.42) { const s = R.range(3, 9); b.push(x, R.range(30 + 6 * s, 420), z, R.range(-0.5, 0.5), R.range(TAU), R.range(TAU)); composition(b, R, s, PAL1); b.pop(); }
  else if (k < 0.5) { const s = R.range(13, 22); b.push(x, R.range(280, 640), z, R.range(-0.5, 0.5), R.range(TAU), R.range(TAU)); composition(b, R, s, PAL1); b.pop(); }
  else if (k < 0.7) b.box(R.pick([C.cream, C.gray, C.red, C.yellow]), R.range(120, 340), 0.6, 0.6, x, R.range(20, 380), z, R.range(-0.5, 0.5), R.range(TAU), R.range(-0.4, 0.4));
  else if (k < 0.8) { b.push(x, R.range(40, 320), z, R.range(-0.4, 0.4), R.range(TAU), R.range(TAU)); crossMark(b, R.pick([C.gray, C.cream, C.pink]), R.range(3, 7)); b.pop(); }
  else if (k < 0.92) b.box(R.pick([C.red, C.yellow, C.blue, C.cream, C.pink]), R.range(66, 120), 0.9, R.range(42, 90), x, R.range(50, 380), z, R.range(-0.25, 0.25), R.range(TAU), R.range(-0.25, 0.25));
};
/* II: proun, paper architecture */
SITE[1] = (b, R, x, z) => {
  const pal = [C.white, C.white, C.lgray, C.gray, C.black, C.black, C.red, C.ochre, 0x4a4a4c], k = R.next(), V = { vol: true, solid: true };
  if (k < 0.24) { const w = R.range(6, 26), h = R.range(6, 26); b.box(R.pick(pal), w, h, R.range(90, 300), x, R.range(h, 320), z, 0, R.range(TAU), 0, V); }
  else if (k < 0.4) {   // a small architekton: blocks stepped up from the ground, with a black line and a red square
    b.push(x, 0, z, 0, R.range(TAU), 0); let y = 0, w = R.range(50, 110), d = R.range(30, 70); const d0 = d;
    for (let i = 0, n = 3 + R.int(4); i < n; i++) { const h = R.range(8, 34); b.box(i === 0 || R.chance(0.6) ? C.white : R.pick([C.lgray, C.gray, C.black]), w, h, d, R.range(-8, 8), y + h / 2, R.range(-6, 6), 0, 0, 0, V); y += h; w *= R.range(0.45, 0.85); d *= R.range(0.5, 0.9); }
    b.box(C.black, R.range(30, 70), 1.5, 1.8, R.range(-20, 20), R.range(4, 12), d0 / 2 + 7); b.box(C.red, 9, 9, 1, R.range(-14, 14), R.range(6, 14), d0 / 2 + 6.6);
    b.pop();
  }
  else if (k < 0.54) {
    if (R.chance(0.5)) b.box(R.pick(pal), R.range(180, 390), R.range(3.6, 12), R.range(4.5, 18), x, R.range(36, 300), z, 0, R.range(TAU), R.range(-0.12, 0.12), V);
    else { const h = R.range(150, 330); b.box(R.pick(pal), R.range(3.6, 12), h, R.range(4.5, 18), x, h / 2 - 2, z, R.range(-0.06, 0.06), R.range(TAU), R.range(-0.06, 0.06), V); }
  }
  else if (k < 0.66) { const r = R.range(24, 78); b.push(x, R.range(r * 0.6, 260), z, 0, R.range(TAU), 0); b.disc(R.pick([C.black, C.black, C.red, C.gray]), r, r); if (R.chance(0.6)) b.ring(C.black, r * 1.5, 0.975, 0, 0, 1.2); b.pop(); }
  else if (k < 0.76) {   // a frame to fly through
    const c = R.pick([C.red, C.black, C.white]), t = R.range(4, 6.5), w = R.range(90, 130), h = R.range(54, 76);
    b.push(x, R.range(h / 2 + 6, 240), z, 0, R.range(TAU), R.range(-0.12, 0.12));
    b.box(c, w + t, t, t, 0, h / 2, 0, 0, 0, 0, V); b.box(c, w + t, t, t, 0, -h / 2, 0, 0, 0, 0, V); b.box(c, t, h, t, -w / 2, 0, 0, 0, 0, 0, V); b.box(c, t, h, t, w / 2, 0, 0, 0, 0, 0, V); b.pop();
  }
  else if (k < 0.88) b.box(C.black, R.range(120, 360), 0.5, 0.5, x, R.range(20, 300), z, R.range(-0.4, 0.4), R.range(TAU), R.range(-0.3, 0.3));
  else if (k < 0.95) b.box(R.pick([C.white, C.lgray, C.black]), R.range(150, 260), 3.6, R.range(180, 330), x, R.range(90, 300), z, 0, R.range(TAU), R.range(-0.2, 0.2), V);
};
/* III: the line */
SITE[2] = (b, R, x, z) => {
  const Wt = [C.cream, C.cream, C.white, C.gray], k = R.next();
  if (k < 0.2) { const r0 = R.range(54, 84); b.push(x, R.range(r0 + 8, 300), z, R.range(-0.2, 0.2), R.range(TAU), 0); ringGate(b, R, Wt, r0, 1 + R.int(3), R.chance(0.22)); b.pop(); }
  else if (k < 0.34) {   // a globe of rings
    const n = 5 + R.int(4), r = R.range(22, 56); b.push(x, R.range(r + 10, 360), z, R.range(-0.5, 0.5), R.range(TAU), R.range(-0.5, 0.5));
    for (let i = 0; i < n; i++) b.ring(R.pick(Wt), r * (1 - i * 0.07), 0.975, 0, 0, 0, 0, i * Math.PI / n, 0); b.pop();
  }
  else if (k < 0.56) { b.push(x, R.range(20, 340), z, R.range(TAU), R.range(TAU), R.range(TAU)); b.fan(R.pick(Wt), 14, 1.6, R.range(60, 210)); b.pop(); }
  else if (k < 0.7) { b.push(x, R.range(40, 300), z, R.range(-0.4, 0.4), R.range(TAU), R.range(-0.3, 0.3)); b.grid(R.pick([C.gray, C.cream]), 10, R.range(90, 210)); b.pop(); }
  else if (k < 0.88) b.box(R.pick(Wt), R.range(150, 450), 0.4, 0.4, x, R.range(10, 360), z, R.range(-0.5, 0.5), R.range(TAU), R.range(-0.35, 0.35));
  else if (k < 0.96) { const r = R.range(15, 42); b.push(x, R.range(r + 6, 320), z, R.range(-0.5, 0.5), R.range(TAU), R.range(TAU)); b.disc(C.cream, r, r); for (const s of [1, -1]) { b.disc(0x050506, r * 0.93, r * 0.93, 0, 0, s * 0.7); b.box(C.red, r * 2.6, 0.75, 0.3, 0, 0, s * 1.4); } b.pop(); }
};
/* IV: the pattern */
SITE[3] = (b, R, x, z) => {
  const k = R.next(), [A, B] = R.pick(CLOTH), p = R.pick([24, 30, 42]), kind = R.int(2);
  if (k < 0.3) { const h = R.range(36, 90), len = R.range(180, 420); b.push(x, R.range(h / 2 + 8, 260), z, 0, R.range(TAU), 0); cloth(b, kind, A, B, len, h, p); b.pop(); }
  else if (k < 0.45) { const w = R.range(30, 66), len = R.range(210, 450); b.push(x, R.range(120, 320), z, -Math.PI / 2 + R.range(-0.12, 0.12), 0, R.range(TAU)); cloth(b, kind, A, B, w, len, p); b.pop(); }
  else if (k < 0.62) { const w = R.range(42, 90), len = R.range(120, 270); b.push(x, R.range(70, 340), z, R.range(-1, 1), R.range(TAU), R.range(TAU)); cloth(b, kind, A, B, w, len, p); b.pop(); }
  else if (k < 0.78) { const r = R.range(24, 66); b.push(x, R.range(r * 0.6, 280), z, 0, R.range(TAU), 0); b.disc(R.pick([C.black, C.blue, C.red, C.cream]), r, r); b.ring(C.black, r * 1.4, 0.975, 0, 0, 1.2); b.pop(); }
  else if (k < 0.95) b.box(R.pick([C.black, C.blue, C.red]), R.range(120, 330), 0.45, 0.45, x, R.range(20, 320), z, R.range(-0.4, 0.4), R.range(TAU), R.range(-0.3, 0.3));
};
/* V: the kino-eye */
SITE[4] = (b, R, x, z) => {
  const k = R.next();
  if (k < 0.28) { const h = R.range(15, 30); b.push(x, R.range(h, 300), z, 0, R.range(TAU), 0); b.push(0, 0, 0, R.range(TAU), 0, 0); film(b, R.range(210, 540), h); b.pop(); b.pop(); }
  else if (k < 0.44) { const s = R.range(9, 27); b.push(x, R.range(s + 8, 300), z, 0, R.range(TAU), 0); eye(b, s); b.pop(); }
  else if (k < 0.56) {   // a plate of halftone dots
    const w = R.range(30, 66), n = 6, pt = w / n, m = 3 + R.int(4); b.push(x, R.range(40, 300), z, R.range(-0.6, 0.6), R.range(TAU), R.range(TAU)); b.plate(C.lgray, w, m * pt);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) for (const s of [1, -1]) b.disc(0x1a1a1a, pt * (0.19 + ((i + j) % 3) * 0.06), pt * (0.19 + ((i + j) % 3) * 0.06), (i + 0.5 - n / 2) * pt, (j + 0.5 - m / 2) * pt, s * 0.7, 0, 0, 0, 10);
    b.pop();
  }
  else if (k < 0.7) { const w = R.range(36, 66); b.push(x, R.range(30, 260), z, 0, R.range(TAU), R.range(-0.35, 0.35)); b.sign(R.pick(ATLAS.words), w, w * 0.375); b.pop(); }
  else if (k < 0.78) { const r0 = R.range(60, 75); b.push(x, R.range(r0 + 8, 280), z, 0, R.range(TAU), 0); ringGate(b, R, [C.gray, C.cream, C.soot], r0, 3, false); b.pop(); }
  else if (k < 0.88) {   // a loudspeaker on a mast
    const h = R.range(42, 100), a = R.range(TAU); b.lattice(C.gray, 1, 7.2, h, x, 0, z); b.solidBox(x, h / 2, z, 5, h, 5);
    b.push(x, h + 4.5, z, 0, a, 0); b.cone(R.pick([C.lgray, C.red, C.soot]), 9, 15, 0, 0, 0, 0, 0, Math.PI / 2); b.pop();
  }
  else if (k < 0.97) b.box(R.pick([C.gray, C.cream, C.red, C.soot]), R.range(120, 360), 0.45, 0.45, x, R.range(20, 320), z, R.range(-0.4, 0.4), R.range(TAU), R.range(-0.3, 0.3));
};
/* VI: the tower's night city */
SITE[5] = (b, R, x, z) => {
  const k = R.next(), V = { vol: true, solid: true };
  if (k < 0.34) { const h = R.range(42, 174), r = R.range(9, 24), kind = R.chance(0.7) ? 0 : 1; b.lattice(R.pick([C.cream, C.cream, C.red, C.ochre]), kind, r, h, x, 0, z); b.solidBox(x, h / 2, z, r * 0.7, h, r * 0.7); }
  else if (k < 0.48) {   // a poster on two legs
    const s = R.range(24, 42); b.push(x, 0, z, 0, R.range(TAU), 0); b.sign(R.pick(ATLAS.posters), s, s * 1.5, 0, s * 0.75 + 18, 0);
    b.box(C.dred, 0.9, 21, 0.9, -s * 0.35, 9, 0); b.box(C.dred, 0.9, 21, 0.9, s * 0.35, 9, 0); b.pop();
  }
  else if (k < 0.58) {   // a gate: a beam across two lattice legs
    b.push(x, 0, z, 0, R.range(TAU), 0); b.box(R.pick([C.dred, C.red, C.soot]), 210, 4.2, 4.2, 0, 66, 0, 0, 0, 0, V);
    for (const sx of [-72, 72]) { b.lattice(C.cream, 1, 9, 64, sx, 0, 0); b.solidBox(sx, 32, 0, 7, 64, 7); }
    b.box(C.yellow, 18, 7.2, 0.6, R.range(-30, 30), 60, 2.6); b.pop();
  }
  else if (k < 0.72) { const h = R.range(78, 150), r = R.range(4.2, 7.8); b.cyl(0x3b1512, r, h, x, h / 2, z, 0, 0, 0, V); b.cyl(C.cream, r * 1.05, 3.6, x, h - 9, z, 0, 0, 0, { vol: true }); b.cyl(C.red, r * 1.05, 3.6, x, h - 18, z, 0, 0, 0, { vol: true }); }
  else if (k < 0.96) {
    const w = R.range(18, 48), h = R.range(12, 54), d = R.range(24, 66), a = R.range(TAU); b.push(x, 0, z, 0, a, 0);
    b.box(R.pick([0x2a0d0c, 0x3b1512, C.soot, C.dred]), w, h, d, 0, h / 2, 0, 0, 0, 0, V);
    if (R.chance(0.4)) { const h2 = R.range(6, 24); b.box(R.pick([0x2a0d0c, 0x3b1512, C.soot]), w * 0.5, h2, d * 0.6, R.range(-w * 0.2, w * 0.2), h + h2 / 2, 0, 0, 0, 0, V); }
    b.pop();
  }
};
/* VII: the sun. Everything here points at it. */
SITE[6] = (b, R, x, z) => {
  const hot = [C.yellow, C.yellow, C.red, C.ochre, 0xe8431c], k = R.next(), y = R.range(18, 420), S = LM.sun;
  const yaw = Math.atan2(S.x - x, S.z - z), el = Math.atan2(S.y - y, Math.hypot(S.x - x, S.z - z));
  b.push(x, y, z, 0, yaw, 0);
  if (k < 0.5) for (let i = 0, n = 2 + R.int(3); i < n; i++) b.box(R.pick(hot), R.range(0.75, 3.3), R.range(0.75, 3.3), R.range(120, 390), R.range(-70, 70), R.range(-40, 40), R.range(-60, 60), -el, 0, 0);   // a sheaf of rays
  else if (k < 0.64) { const s = R.range(12, 36); b.push(0, 0, 0, R.range(-0.5, 0.5), R.range(-0.7, 0.7), R.range(-0.3, 0.3)); b.box(C.cream, s * 1.14, s * 1.14, 0.6); b.box(0x000000, s, s, 1.5); b.pop(); }
  else if (k < 0.82) { const s = R.range(12, 39); b.tri(R.pick(hot), s * 0.5, s * 1.6, 0, 0, 0, R.range(-0.4, 0.4), R.range(-0.6, 0.6), R.range(TAU)); }
  else if (k < 0.94) { const r = R.range(4.5, 15); b.disc(R.pick([C.red, C.cream, C.yellow]), r, r, 0, 0, 0, 0, R.range(-0.8, 0.8), 0); }
  b.pop();
};

/* ---------------- the painting on the ground ----------------
   Seen from the air the whole country is one flat composition. These shapes are the strongest cue to speed when flying low. */
const PAINT = [];
PAINT[0] = (b, R, x, z) => {
  const k = R.next(); b.ground(x, z, R.range(TAU));
  if (k < 0.5) b.plate(R.pick(PAL1), R.range(80, 300), R.range(16, 110));
  else if (k < 0.75) { const r = R.range(18, 60); b.disc(R.pick([C.green, C.red, C.cream, C.blue, C.yellow]), r, r, 0, 0, 0, 0, 0, 0, 36); }
  else b.plate(R.pick([C.cream, C.gray, C.red]), R.range(240, 520), 3);
  b.endGround();
};
PAINT[1] = (b, R, x, z) => {
  const k = R.next(); b.ground(x, z, R.range(TAU));
  if (k < 0.3) { const r = R.range(30, 90); b.disc(R.pick([C.black, C.black, C.red, C.gray]), r, r, 0, 0, 0, 0, 0, 0, 40); }
  else if (k < 0.5) { const s = R.range(30, 80); b.plate(R.pick([C.red, C.black]), s, s); }
  else if (k < 0.75) b.plate(R.pick([C.gray, C.lgray, C.white, C.ochre]), R.range(120, 340), R.range(10, 44));
  else b.plate(C.black, R.range(300, 580), 1.6);
  b.endGround();
};
PAINT[2] = (b, R, x, z) => {
  const k = R.next(); b.ground(x, z, R.range(TAU));
  if (k < 0.5) b.plate(R.pick([C.cream, C.cream, C.gray]), R.range(260, 580), 1.2);
  else if (k < 0.85) { const r = R.range(40, 130), n = 1 + R.int(3); for (let i = 0; i < n; i++) b.ring(R.pick([C.cream, C.white, C.gray]), r + i * 16, 1 - 1.6 / (r + i * 16), 0, 0, 0, 0, 0, 0, 64); }
  else { const r = R.range(6, 12); b.disc(C.red, r, r); }
  b.endGround();
};
PAINT[3] = (b, R, x, z) => {
  const k = R.next(), [A, B] = R.pick(CLOTH); b.ground(x, z, R.range(TAU));
  if (k < 0.7) cloth(b, R.int(3), A, B, R.range(40, 84), R.range(200, 450), R.pick([24, 30, 42]));
  else { const r = R.range(24, 70); b.disc(R.pick([C.black, C.blue, C.red, C.cream]), r, r, 0, 0, 0, 0, 0, 0, 40); b.ring(C.black, r * 1.4, 0.97, 0, 0, 0, 0, 0, 0, 56); }
  b.endGround();
};
PAINT[4] = (b, R, x, z) => {
  const k = R.next(); b.ground(x, z, R.range(TAU));
  if (k < 0.45) film(b, R.range(280, 560), R.range(24, 40));
  else if (k < 0.8) { const p = R.range(14, 22), n = 4 + R.int(8); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) b.disc(R.pick([C.gray, 0x4a4a4c]), p * 0.3, p * 0.3, (i - n / 2) * p, (j - 1) * p, 0, 0, 0, 0, 12); }
  else { const r = R.range(20, 48); b.disc(C.cream, r * 1.7, r, 0, 0, 0, 0, 0, 0, 40); b.disc(C.gray, r * 0.72, r * 0.72); b.disc(C.black, r * 0.38, r * 0.38); }
  b.endGround();
};
PAINT[5] = (b, R, x, z) => {
  const k = R.next(); b.ground(x, z, R.pick([0, Math.PI / 2]));
  if (k < 0.6) b.plate(R.pick([C.dred, C.red, C.soot]), R.range(260, 560), R.range(1.6, 5));
  else { const r = R.range(14, 40); b.ring(C.dred, r, 0.86, 0, 0, 0, 0, 0, 0, 40); }
  b.endGround();
};
PAINT[6] = (b, R, x, z) => {
  const hot = [C.yellow, C.red, C.ochre, 0xe8431c], k = R.next(), S = LM.sun;
  b.ground(x, z, Math.atan2(-(S.x - x), -(S.z - z)));   // the frame's Y axis points at the sun
  if (k < 0.7) { const w = R.range(6, 26), l = R.range(180, 520); b.tri(R.pick(hot), w, l / 1.5); }
  else { const r = R.range(10, 34); b.disc(R.pick([C.red, C.dred, C.yellow]), r, r); }
  b.endGround();
};

/* ---------------- the ground itself ---------------- */
/** Keep the part of a polygon where nx*x + nz*z >= d. */
function clipPoly(poly, nx, nz, d) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = nx * a[0] + nz * a[1] - d, db = nx * b[0] + nz * b[1] - d;
    if (da >= 0) out.push(a);
    if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
/** The part of a polygon that lies in district i. Every district is convex, so this is a few straight cuts. */
function districtPart(poly, i) {
  if (i === TOWER) { for (const j of OUTER) { const d = DISTRICTS[j]; poly = clipPoly(poly, -d.dx, -d.dz, -HEX); if (poly.length < 3) return poly; } return poly; }
  const d = DISTRICTS[i]; poly = clipPoly(poly, d.dx, d.dz, HEX);
  for (const j of OUTER) { if (j === i || poly.length < 3) continue; const e = DISTRICTS[j]; poly = clipPoly(poly, d.dx - e.dx, d.dz - e.dz, 0); }
  return poly;
}
const GRID = 24;   // the Tower district's grid repeats every this many units
function groundBase(b, x0, z0) {
  const sq = [[x0, z0], [x0 + CH, z0], [x0 + CH, z0 + CH], [x0, z0 + CH]], ds = sq.map(p => districtAt(p[0], p[1]));
  const put = (poly, i) => {
    if (poly.length < 3) return; const c = rgb(DISTRICTS[i].ground);
    for (let k = 1; k < poly.length - 1; k++) for (const v of [poly[0], poly[k], poly[k + 1]]) {
      if (i === TOWER) { b.gtex.p.push(v[0], 0, v[1]); b.gtex.u.push(v[0] / GRID, v[1] / GRID); } else { b.base.p.push(v[0], 0, v[1]); b.base.c.push(c[0], c[1], c[2]); }
    }
  };
  if (ds[0] === ds[1] && ds[1] === ds[2] && ds[2] === ds[3]) put(sq, ds[0]);
  else for (let i = 0; i < DISTRICTS.length; i++) put(districtPart(sq, i), i);
}

/* ---------------- chunks ---------------- */
function blocked(x, z, k) {
  if (Math.hypot(x, z) > WORLD_R - 250) return true;
  for (const id in LM) { const m = LM[id]; if (m.keep && Math.hypot(x - m.x, z - m.z) < m.keep * k) return true; }
  return false;
}
const f32 = a => new Float32Array(a);
function buildChunk(seed, ci, cj) {
  const b = new Builder(), R = new RNG(hash2(seed, ci, cj)), x0 = ci * CH, z0 = cj * CH;
  groundBase(b, x0, z0);
  for (let i = 0, n = 3 + R.int(3); i < n; i++) { const x = x0 + R.range(CH), z = z0 + R.range(CH); if (!blocked(x, z, 0.75)) PAINT[districtAt(x, z)](b, R, x, z); }
  const N = 3, cs = CH / N;   // standing scenery: one site to each cell of a 3 x 3 grid, moved about within its cell
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = x0 + (i + R.range(0.15, 0.85)) * cs, z = z0 + (j + R.range(0.15, 0.85)) * cs;
    if (!blocked(x, z, 1)) SITE[districtAt(x, z)](b, R, x, z);
  }
  return {
    ci, cj, solids: b.solids,
    base: { p: f32(b.base.p), c: f32(b.base.c) }, paint: { p: f32(b.paint.p), c: f32(b.paint.c) }, flat: { p: f32(b.flat.p), c: f32(b.flat.c) },
    line: { p: f32(b.line.p), c: f32(b.line.c) }, gtex: { p: f32(b.gtex.p), u: f32(b.gtex.u) }, atlas: { p: f32(b.atlas.p), u: f32(b.atlas.u) }
  };
}

/** The solid parts of the landmarks. They never change, so they are worked out once. */
function landmarkSolids() {
  const b = new Builder(), T = LM.tower, s = T.H / 48;
  // the Tower's three inner volumes turn, so each is taken as a block of about its size
  b.push(T.x, 0, T.z, 0, 0, T.lean); b.solidBox(0, 9 * s, 0, 6 * s, 6 * s, 6 * s); b.solidBox(0, 21 * s, 0, 5.4 * s, 7 * s, 5.4 * s); b.solidBox(0, 32 * s, 0, 4.6 * s, 5 * s, 4.6 * s); b.pop();
  const W = LM.circle; b.push(W.x, W.y, W.z, 0, W.yaw, 0); b.solidBox(0, 0, 0, W.R * 1.7, W.R * 1.7, 9, W.tilt, 0, 0); b.pop();
  const A = LM.archi; b.push(A.x, 3.6 * A.S, A.z, 0, A.yaw, 0, A.S); for (const [, sx, sy, sz, x, y, z] of ARCHI) b.solidBox(x, y, z, sx, sy, sz); b.pop();
  const E = LM.eye; b.push(E.x, E.y, E.z, 0, E.yaw, 0); b.solidBox(0, 0, 0, E.S * 1.78 * 1.6, E.S * 1.6, 10); b.pop();
  const L = LM.loom; b.push(L.x, 0, L.z, 0, L.yaw, 0); b.solidBox(-L.W / 2, L.H / 2, 0, 16, L.H, 16); b.solidBox(L.W / 2, L.H / 2, 0, 16, L.H, 16); b.solidBox(0, L.H, 0, L.W + 16, 14, 16); b.pop();
  return b.solids;
}

const N4 = [null, null, null, null], HIT = { nx: 0, ny: 0, nz: 0, depth: 0 };
/** How far a sphere has sunk into one solid block (0 if it is clear of it). The way out is left in HIT. */
function sink(s, x, y, z, r) {
  const dx = x - s.x, dy = y - s.y, dz = z - s.z, rr = s.r + r;
  if (dx * dx + dy * dy + dz * dz > rr * rr) return 0;
  const m = s.m, lx = dx * m[0] + dy * m[1] + dz * m[2], ly = dx * m[3] + dy * m[4] + dz * m[5], lz = dx * m[6] + dy * m[7] + dz * m[8];
  const ex = lx - clamp(lx, -s.hx, s.hx), ey = ly - clamp(ly, -s.hy, s.hy), ez = lz - clamp(lz, -s.hz, s.hz), d2 = ex * ex + ey * ey + ez * ez;
  if (d2 > r * r) return 0;
  let nx = 0, ny = 0, nz = 0, depth;
  if (d2 > 1e-8) { const d = Math.sqrt(d2); depth = r - d; nx = ex / d; ny = ey / d; nz = ez / d; }
  else {   // the centre is inside the block: leave by the nearest face
    const px = s.hx - Math.abs(lx), py = s.hy - Math.abs(ly), pz = s.hz - Math.abs(lz);
    if (px <= py && px <= pz) { nx = lx < 0 ? -1 : 1; depth = px + r; } else if (py <= pz) { ny = ly < 0 ? -1 : 1; depth = py + r; } else { nz = lz < 0 ? -1 : 1; depth = pz + r; }
  }
  HIT.nx = nx * m[0] + ny * m[3] + nz * m[6]; HIT.ny = nx * m[1] + ny * m[4] + nz * m[7]; HIT.nz = nx * m[2] + ny * m[5] + nz * m[8]; HIT.depth = depth;
  return depth;
}
/** Where along a segment (0..1) it first enters a solid block, or 2 if it misses. */
function cut(s, x0, y0, z0, dx, dy, dz) {
  const m = s.m, px = x0 - s.x, py = y0 - s.y, pz = z0 - s.z;
  const o = [px * m[0] + py * m[1] + pz * m[2], px * m[3] + py * m[4] + pz * m[5], px * m[6] + py * m[7] + pz * m[8]];
  const d = [dx * m[0] + dy * m[1] + dz * m[2], dx * m[3] + dy * m[4] + dz * m[5], dx * m[6] + dy * m[7] + dz * m[8]], h = [s.hx, s.hy, s.hz];
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (Math.abs(o[i]) > h[i]) return 2; continue; }
    let a = (-h[i] - o[i]) / d[i], b = (h[i] - o[i]) / d[i]; if (a > b) { const t = a; a = b; b = t; }
    if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return 2;
  }
  return t0;
}

export class World {
  constructor(seed) { this.seed = seed >>> 0; this.cache = new Map(); this.lsolids = landmarkSolids(); }
  /** The chunk at column ci, row cj, built on first asking and kept for a while. */
  chunk(ci, cj) {
    const k = ci * 4096 + cj; let c = this.cache.get(k);
    if (c) { this.cache.delete(k); this.cache.set(k, c); return c; }   // asked for again: move it to the fresh end of the queue
    c = buildChunk(this.seed, ci, cj); this.cache.set(k, c);
    if (this.cache.size > 240) { let n = 40; for (const old of this.cache.keys()) { this.cache.delete(old); if (--n <= 0) break; } }
    return c;
  }
  /** The four chunks whose scenery can reach a point: its own and the three nearest neighbours (nothing overhangs by more than half a chunk). */
  near(x, z) {
    const ci = Math.floor(x / CH), cj = Math.floor(z / CH), di = x - ci * CH < CH / 2 ? -1 : 1, dj = z - cj * CH < CH / 2 ? -1 : 1;
    N4[0] = this.chunk(ci, cj); N4[1] = this.chunk(ci + di, cj); N4[2] = this.chunk(ci, cj + dj); N4[3] = this.chunk(ci + di, cj + dj); return N4;
  }
  /** Does a sphere touch anything solid? If so, out gets the way out (nx, ny, nz) and how deep it is in. The ground is not included. */
  collide(x, y, z, r, out) {
    let best = 0; const n4 = this.near(x, z);
    for (let k = 0; k < 5; k++) {
      const list = k < 4 ? n4[k].solids : this.lsolids;
      for (let i = 0; i < list.length; i++) { const d = sink(list[i], x, y, z, r); if (d > best) { best = d; if (out) { out.nx = HIT.nx; out.ny = HIT.ny; out.nz = HIT.nz; out.depth = d; } } }
    }
    return best > 0;
  }
  /** How far along the segment from 0 to 1 a shot gets before something solid (or the ground) stops it: 2 means all the way. */
  segment(x0, y0, z0, x1, y1, z1) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, mx = (x0 + x1) / 2, my = (y0 + y1) / 2, mz = (z0 + z1) / 2, half = Math.hypot(dx, dy, dz) / 2;
    let best = 2; const n4 = this.near(mx, mz);
    for (let k = 0; k < 5; k++) {
      const list = k < 4 ? n4[k].solids : this.lsolids;
      for (let i = 0; i < list.length; i++) {
        const s = list[i], ex = mx - s.x, ey = my - s.y, ez = mz - s.z, rr = s.r + half;
        if (ex * ex + ey * ey + ez * ez > rr * rr) continue;
        const t = cut(s, x0, y0, z0, dx, dy, dz); if (t < best) best = t;
      }
    }
    if (y1 < 0 && y0 > y1) { const t = Math.max(0, y0 / (y0 - y1)); if (t < best) best = t; }
    return best;
  }
  /** A quick yes or no for a pilot looking ahead: is there something at this point? */
  probe(x, y, z, r) { return y < r || this.collide(x, y, z, r, null); }
}

export { districtAt };
