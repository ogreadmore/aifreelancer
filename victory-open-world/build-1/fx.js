/* Effects that are only for show: the flat shapes thrown out by an explosion, the rings that swell and fade, and the staged finale
   of an ace. None of this is part of the simulation, so it may use Math.random and real time freely.

   The finale is the original game's boss ending, moved into free flight: the game holds its breath, a wedge is driven into the craft
   (after Lissitzky's poster "Beat the Whites with the Red Wedge"), it cracks, and then it comes apart into its own shapes.
   In the original the boss always faced the screen; here the whole staging is turned to face the camera at the moment it begins. */

import { T, G, M, flat, flashWhite } from './models.js';
import { rand, pick, TAU } from './util.js';
import { C } from './config.js';

const CAP = 300;            // most particles of one shape at once
export const FIN_T = 1.55;  // seconds from the last hit to the break

export class Fx {
  /** hooks: { sfx(name, v), shake(v), flash(cls), banner(big, small, secs), rumble(strength, ms), reduced } */
  constructor(scene, camera, hooks) {
    this.scene = scene; this.camera = camera; this.hooks = hooks;
    this.pools = [G.plane, G.tri, G.circle].map(geo => {
      const m = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ side: T.DoubleSide }), CAP);
      m.instanceColor = new T.BufferAttribute(new Float32Array(CAP * 3), 3); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.instanceColor.setUsage(T.DynamicDrawUsage);
      m.count = 0; m.frustumCulled = false; scene.add(m); return m;
    });
    this.parts = []; this.rings = []; this.fx = []; this.debris = []; this.fin = null;
    this.dummy = new T.Object3D(); this.n = [0, 0, 0];
  }

  /** One flat shape in flight. shape: 0 square, 1 triangle, 2 circle. */
  part(shape, x, y, z, vx, vy, vz, sx, sy, hex, max, spin) {
    if (this.parts.length >= CAP * 2) return;
    this.parts.push({ shape, x, y, z, vx, vy, vz, sx, sy, r: (hex >> 16 & 255) / 255, g: (hex >> 8 & 255) / 255, b: (hex & 255) / 255, life: 0, max,
      ax: rand(TAU), ay: rand(TAU), az: rand(TAU), wx: rand(-spin, spin), wy: rand(-spin, spin), wz: rand(-spin, spin) });
  }
  /** A ring that swells and fades, turned to face the camera. */
  ring(x, y, z, hex, size, dur, fog = true) {
    const m = new T.Mesh(G.ring, new T.MeshBasicMaterial({ color: hex, transparent: true, side: T.DoubleSide, depthWrite: false, fog }));
    m.position.set(x, y, z); m.quaternion.copy(this.camera.quaternion); this.scene.add(m); this.rings.push({ m, life: 0, max: dur, size });
  }
  /** An explosion: a scatter of flat shapes and one ring. */
  boom(x, y, z, size, cols) {
    const n = Math.min(28, (6 + size * 5) | 0);
    for (let i = 0; i < n; i++) {
      const s = rand(0.25, 0.9) * size * 0.55 + 0.15, v = new T.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(6, 22) * (0.6 + size * 0.3));
      this.part(pick([0, 0, 1, 2]), x, y, z, v.x, v.y, v.z, s * rand(0.4, 1.8), s * rand(0.3, 1), pick(cols), rand(0.45, 1.1), 8);
    }
    this.ring(x, y, z, cols[0], size * 4.2, 0.42);
  }
  /** Where a shot ends against something solid. */
  spark(x, y, z, hex) { for (let i = 0; i < 3; i++) this.part(0, x, y, z, rand(-9, 9), rand(-9, 9), rand(-9, 9), 0.5, 0.5, hex, 0.22, 6); }
  /** A large cloud of flat shapes: squares, bars, triangles, circles. */
  burst(p, n, size, cols, spd, life) {
    for (let i = 0; i < n; i++) {
      const s = rand(0.3, 1) * size, long = Math.random() < 0.3, v = new T.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(0.35, 1) * spd);
      this.part(pick([0, 0, 0, 1, 2]), p.x, p.y, p.z, v.x, v.y, v.z, long ? s * rand(1.6, 3.2) : s * rand(0.6, 1.3), long ? s * rand(0.12, 0.3) : s * rand(0.6, 1.3), pick(cols), life * rand(0.6, 1.1), 5);
    }
  }

  /* ---- one-off staged effects: each has a mesh and a function that poses it from 0 (start) to 1 (end) ---- */
  _add(parent, m, max, fn, own, delay) { m.visible = false; parent.add(m); this.fx.push({ m, t: -(delay || 0), max, fn, own }); }
  /** Thin bars thrown outward from the middle, like the beams on an agitprop poster. */
  rays(parent, n, cols, len, dur, a0, arc, delay, r0) {
    for (let i = 0; i < n; i++) {
      const a = (a0 || 0) + (arc || TAU) * (i + rand(-0.3, 0.3)) / n, L = len * rand(0.5, 1.15), w = len * rand(0.008, 0.04), cx = Math.cos(a), cy = Math.sin(a), m = new T.Mesh(G.plane, flat(pick(cols), { fog: false }));
      m.rotation.z = a - Math.PI / 2;
      this._add(parent, m, dur * rand(0.75, 1.2), (m, f) => { const l = Math.max(0.01, L * Math.min(1, f * 3.5)), r = (r0 || 0) + L * f * 0.85 + l / 2; m.position.set(cx * r, cy * r, 0); m.scale.set(Math.max(0.001, w * (1 - f * f)), l, 1); }, false, (delay || 0) + rand(0.06));
    }
  }
  /** A ring (or, with G.circle, a flat disc of colour) that swells and fades. */
  shock(parent, col, size, dur, delay, geo) {
    const disc = geo === G.circle, m = new T.Mesh(geo || G.ring, new T.MeshBasicMaterial({ color: col, transparent: true, side: T.DoubleSide, depthWrite: false, fog: false }));
    this._add(parent, m, dur, (m, f) => { const e = 1 - Math.pow(1 - f, 3); m.scale.setScalar(0.5 + size * e); m.material.opacity = disc ? 0.85 * (1 - f) : Math.pow(1 - f, 1.4); }, true, delay);
  }

  /** Begin the finale of an ace. g: its model, in the scene, at world position p. F: { k: size, wa: the way the wedge travels, cols, say }.
      eye: where it will be watched from (the player's craft); the whole staging is turned to face that way. */
  startFinale(g, p, F, eye) {
    const H = this.hooks, k = F.k, fin = { F, t: 0, i: 0, ts: 0.06, zoom: 0, steps: [], p: p.clone(), G: new T.Group(), parts: [], wedge: null };
    fin.G.position.copy(p); if (eye && eye.distanceToSquared(p) > 1) fin.G.lookAt(eye); else fin.G.quaternion.copy(this.camera.quaternion); this.scene.add(fin.G);
    // the craft's own shapes are what will fly
    const list = []; g.updateMatrixWorld(true); g.traverse(o => { if (o.isMesh && o.visible) list.push(o); });
    for (const o of list) {
      fin.G.attach(o); const d = o.position.clone(); if (d.lengthSq() < 0.04) d.set(rand(-1, 1), rand(-1, 1), rand(-0.3, 1)); d.normalize();
      const q = { m: o, p0: o.position.clone(), d, v: null, s0: o.scale.clone(), sc: 1, life: 0 }; this.debris.push(q); fin.parts.push(q);
    }
    this.scene.remove(g);
    fin.wedge = M(G.tri, flat(F.wedge || C.red, { fog: false })); fin.wedge.rotation.z = F.wa - Math.PI / 2; fin.G.add(fin.wedge); this._wedge(fin);
    const at = (t, fn) => fin.steps.push([t, fn]);
    const flashOn = on => { for (const q of fin.parts) q.m.material = on ? flashWhite : q.m.userData.m0; };
    const crackAt = () => { const v = new T.Vector3(); pick(fin.parts).m.getWorldPosition(v); return v; };
    at(0, () => { flashOn(true); H.sfx('charge', FIN_T); H.rumble(0.5, 250); H.shake(0.5); });
    at(0.16, () => flashOn(false));
    [0.46, 0.7, 0.9, 1.07, 1.21, 1.32, 1.41, 1.48].forEach((t, i) => at(t, () => { const v = crackAt(); this.boom(v.x + rand(-2, 2) * k, v.y + rand(-2, 2) * k, v.z, rand(2.2, 3.6) * k, F.cols); H.sfx('crack', i); H.shake(0.3 + i * 0.06); H.rumble(0.3 + i * 0.05, 90); }));
    at(FIN_T - 0.07, () => flashOn(true));
    at(FIN_T, () => { flashOn(false); this._break(fin); });
    at(FIN_T + 0.42, () => { this.burst(p, 46, 1.5 * k, F.cols, 30 * k, 2.4); this.shock(fin.G, F.cols[1], 70 * k, 1.1); H.sfx('boom', 1.6); H.shake(0.7); });
    at(FIN_T + 0.5, () => H.banner('ПОБЕДА', F.say, 2.4));
    for (const d of [0.95, 1.4]) at(FIN_T + d, () => { this.boom(p.x + rand(-9, 9) * k, p.y + rand(-6, 6) * k, p.z + rand(-6, 6) * k, rand(2, 3.4) * k, F.cols); H.sfx('boom', 1); });
    at(FIN_T + 3.2, () => { this.scene.remove(fin.G); this.fin = null; });
    this.fin = fin;
  }
  // the wedge: its tip reaches the heart of the craft exactly at the break, then it drives on through and thins away
  _wedge(fin) {
    const w = fin.wedge; if (!w) return;
    const F = fin.F, k = F.k, t = fin.t, L = 26 * k, u = Math.min(1, t / FIN_T), s = t < FIN_T ? -72 * k * (1 - u * u * u) : (t - FIN_T) * 170 * k, c = Math.cos(F.wa), sn = Math.sin(F.wa);
    w.position.set(c * (s - L), sn * (s - L), 8 * k); w.scale.set(7 * k * (t < FIN_T ? 1 : Math.max(0.001, 1 - (t - FIN_T) / 0.4)), L, 1);
    if (t > FIN_T + 0.4) { fin.G.remove(w); fin.wedge = null; }
  }
  _break(fin) {
    const H = this.hooks, F = fin.F, k = F.k, c = F.cols, p = fin.p;
    H.flash(H.reduced ? 'get' : 'fin'); H.shake(1.3); H.rumble(1, 700); H.sfx('finale');
    this.shock(fin.G, c[0], 26 * k, 0.45, 0, G.circle);
    [[c[0], 42, 0.9, 0], [c[1], 58, 1.05, 0.05], [c[2], 76, 1.25, 0.11], [c[0], 100, 1.5, 0.18]].forEach(([col, size, dur, d]) => this.shock(fin.G, col, size * k, dur, d));
    this.rays(fin.G, 24, c, 62 * k, 1.15, rand(TAU), TAU, 0, 5 * k);
    this.burst(p, 110, 2.1 * k, c, 44 * k, 2.6);
    // the craft's own shapes fly apart, cleaved to either side of the wedge's path
    const nx = -Math.sin(F.wa), ny = Math.cos(F.wa);
    for (const q of fin.parts) {
      const side = Math.sign(q.m.position.x * nx + q.m.position.y * ny) || (Math.random() < 0.5 ? 1 : -1);
      q.v = q.d.clone().multiplyScalar(rand(8, 17)); q.v.x += nx * side * 6; q.v.y += ny * side * 6; q.v.z += rand(1, 9);
      q.w = new T.Vector3(rand(-2.2, 2.2), rand(-2.2, 2.2), rand(-2.2, 2.2)); q.max = rand(2, 2.4); q.drag = 0.5;
    }
  }

  /** Advance everything by dt seconds of real time. */
  update(dt) {
    const fin = this.fin;
    if (fin) {
      fin.t += dt; const t = fin.t;
      while (this.fin === fin && fin.i < fin.steps.length && t >= fin.steps[fin.i][0]) fin.steps[fin.i++][1]();
      // time around the finale: a held breath, a slow crack, the break, then back up to speed
      fin.ts = t < 0.4 ? 0.06 : t < FIN_T ? 0.3 : t < FIN_T + 0.2 ? 0.16 : Math.min(1, 0.16 + (t - FIN_T - 0.2) * 0.75);
      fin.zoom = t < FIN_T ? -7 * t / FIN_T : 10 * Math.max(0, 1 - (t - FIN_T) / 1.2);
      if (t < FIN_T) {   // the craft shudders and its pieces start to slide apart
        const e = t / FIN_T, j = this.hooks.reduced ? 0 : e * 0.32 * fin.F.k;
        for (const q of fin.parts) if (!q.v) q.m.position.copy(q.p0).multiplyScalar(1 + 0.35 * e * e).add(new T.Vector3(rand(-j, j), rand(-j, j), 0));
      }
      this._wedge(fin);
    }
    // loose particles
    const n = this.n, d = this.dummy; n[0] = n[1] = n[2] = 0; let live = 0;
    for (const q of this.parts) {
      q.life += dt; const f = q.life / q.max; if (f >= 1) continue; live++;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const k = Math.max(0, 1 - 1.4 * dt); q.vx *= k; q.vy *= k; q.vz *= k;
      q.ax += q.wx * dt; q.ay += q.wy * dt; q.az += q.wz * dt;
      const m = this.pools[q.shape], i = n[q.shape]; if (i >= CAP) continue; n[q.shape]++;
      const s = Math.max(0.001, 1 - f * f); d.position.set(q.x, q.y, q.z); d.rotation.set(q.ax, q.ay, q.az); d.scale.set(q.sx * s, q.sy * s, 1); d.updateMatrix();
      m.setMatrixAt(i, d.matrix); m.instanceColor.setXYZ(i, q.r, q.g, q.b);
    }
    if (live !== this.parts.length) this.parts = this.parts.filter(q => q.life < q.max);
    for (let i = 0; i < 3; i++) { const m = this.pools[i]; m.count = n[i]; if (n[i]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }
    // rings
    if (this.rings.length) {
      for (const r of this.rings) { r.life += dt; const f = r.life / r.max; r.m.scale.setScalar(0.5 + r.size * f); r.m.material.opacity = Math.max(0, 1 - f); if (f >= 1) { this.scene.remove(r.m); r.m.material.dispose(); } }
      this.rings = this.rings.filter(r => r.life < r.max);
    }
    // staged effects
    if (this.fx.length) {
      for (const q of this.fx) { q.t += dt; if (q.t < 0) continue; const f = Math.min(1, q.t / q.max); q.m.visible = true; q.fn(q.m, f); if (f >= 1) { if (q.m.parent) q.m.parent.remove(q.m); if (q.own) q.m.material.dispose(); } }
      this.fx = this.fx.filter(q => q.t < q.max);
    }
    // an ace's own pieces in flight
    if (this.debris.length) {
      for (const q of this.debris) {
        if (!q.v) continue; q.life += dt; const f = q.life / q.max, m = q.m; m.position.addScaledVector(q.v, dt); q.v.multiplyScalar(Math.max(0, 1 - q.drag * dt));
        m.rotation.x += q.w.x * dt; m.rotation.y += q.w.y * dt; m.rotation.z += q.w.z * dt;
        const s = f < 0.7 ? 1 : Math.max(0.001, 1 - (f - 0.7) / 0.3); m.scale.set(q.s0.x * s, q.s0.y * s, q.s0.z * s);
        if (f >= 1 && m.parent) m.parent.remove(m);
      }
      this.debris = this.debris.filter(q => !q.v || q.life < q.max);
    }
  }
  /** Sweep everything away (on leaving a flight). */
  clear() {
    this.parts = []; for (const r of this.rings) { this.scene.remove(r.m); r.m.material.dispose(); } this.rings = [];
    for (const q of this.fx) { if (q.m.parent) q.m.parent.remove(q.m); if (q.own) q.m.material.dispose(); } this.fx = [];
    for (const q of this.debris) if (q.m.parent) q.m.parent.remove(q.m); this.debris = [];
    if (this.fin) { this.scene.remove(this.fin.G); this.fin = null; }
  }
}
