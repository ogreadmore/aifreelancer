/* The landmarks: one great object to each district, drawn without fog so that it shows from across the world and the player can
   steer by it. Most are the original game's bosses and backdrops at many times their size. Their sizes and places come from LM in
   config.js, which the collision code reads too. */

import { T, G, M, flat, vol, lineM, TAU } from './models.js';
import { C, LM, ARCHI } from './config.js';
import { clamp } from './util.js';

const NF = { fog: false };

export function buildLandmarks() {
  const root = new T.Group(), anim = [];

  /* VI, at the centre of the world: Tatlin's Tower. Two red spirals, a web between them, and three volumes turning inside at different speeds. */
  {
    const L = LM.tower, g = new T.Group(), H = L.H, s = H / 48;
    const hel = off => { const pts = []; for (let i = 0; i <= 120; i++) { const t = i / 120, a = t * TAU * 3.3 + off, r = L.R0 * (1 - t) + L.R1 * t; pts.push(new T.Vector3(Math.cos(a) * r, t * H, Math.sin(a) * r)); } return pts; };
    const h1 = hel(0), h2 = hel(Math.PI);
    for (const h of [h1, h2]) g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(h), 260, 0.4 * s, 5, false), vol(C.red, NF)));
    const lp = [], push = (a, b) => lp.push(a.x, a.y, a.z, b.x, b.y, b.z);
    for (let i = 0; i <= 120; i += 2) { const j = Math.min(120, i + 18); push(h1[i], h2[j]); push(h2[i], h1[j]); if (i % 6 === 0) push(h1[i], h2[i]); }
    const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(lp, 3)); g.add(new T.LineSegments(lg, lineM(C.cream, NF)));
    const spine = M(G.box, vol(C.dred, NF), 1.3 * s, H * 1.1, 1.3 * s, 6.5 * s, H * 0.5, 0); spine.rotation.z = 0.27; g.add(spine);
    const inner = [M(G.box, vol(C.cream, NF), 6 * s, 6 * s, 6 * s, 0, 9 * s, 0), M(G.cone4, vol(C.red, NF), 4.6 * s, 7 * s, 4.6 * s, 0, 21 * s, 0), M(G.cyl, vol(C.yellow, NF), 2.7 * s, 5 * s, 2.7 * s, 0, 32 * s, 0)];
    inner.forEach(m => g.add(m)); g.add(M(G.box, flat(C.cream, NF), 0.3 * s, 12 * s, 0.3 * s, 0, H + 5 * s, 0));
    g.position.set(L.x, 0, L.z); g.rotation.z = L.lean; root.add(g);
    anim.push((t, dt) => inner.forEach((m, i) => { m.rotation.y += dt * (0.2 + i * 0.25); }));
  }

  /* I: the White Circle, hanging over the void. Its arm of coloured bars turns slowly, on both faces. */
  {
    const L = LM.circle, g = new T.Group(), R = L.R, u = R / 9, arms = [];
    const disc = M(G.cyl, flat(C.cream, NF), R, 9, R); disc.rotation.x = Math.PI / 2; g.add(disc);
    for (const z of [1, -1]) {
      g.add(M(G.ring, flat(C.black, NF), 6.8 * u, 6.8 * u, 1, 0, 0, z * 8));
      const arm = new T.Group(); arm.add(M(G.box, flat(C.black, NF), 14 * u, 0.5 * u, 2)); arm.add(M(G.box, flat(C.red, NF), 0.7 * u, 7 * u, 2, 4.4 * u, 0, z));
      arm.add(M(G.box, flat(C.yellow, NF), 3 * u, u, 2, -4.6 * u, 3 * u, z)); arm.add(M(G.box, flat(C.blue, NF), 1.2 * u, 3.4 * u, 2, -5.4 * u, -3 * u, z));
      arm.position.z = z * 12; g.add(arm); arms.push(arm);
    }
    g.position.set(L.x, L.y, L.z); g.rotation.order = 'YXZ'; g.rotation.set(L.tilt, L.yaw, 0); root.add(g);
    anim.push((t, dt) => { arms[0].rotation.z += dt * 0.22; arms[1].rotation.z -= dt * 0.22; });
  }

  /* II: the Architekton, white on the paper ground, with the black circle and red square of a proun standing behind it. */
  {
    const L = LM.archi, g = new T.Group(), S = L.S;
    for (const [c, sx, sy, sz, x, y, z] of ARCHI) g.add(M(G.box, vol(c, NF), sx, sy, sz, x, y, z));
    g.add(M(G.box, flat(C.black, NF), 11, 0.5, 0.6, 6, -1.9, 4.6)); g.add(M(G.box, flat(C.black, NF), 0.5, 5, 0.6, -13.6, 1, 4.6)); g.add(M(G.box, flat(C.red, NF), 3.6, 3.6, 0.3, 0, 0.4, 4.6));
    g.scale.setScalar(S); g.position.set(L.x, 3.6 * S, L.z); g.rotation.y = L.yaw; root.add(g);
    const b = new T.Group(); b.add(M(G.circle, flat(C.black, NF), 230, 230, 1, -170, 330, -270)); b.add(M(G.thin, flat(C.black, NF), 330, 330, 1, -170, 330, -255));
    const sq = M(G.box, flat(C.red, NF), 150, 150, 2, 300, 240, -230); sq.rotation.z = 0.26; b.add(sq);
    b.position.set(L.x, 0, L.z); b.rotation.y = L.yaw; root.add(b);
  }

  /* III: the Spatial Construction: three great rings turning inside one another round a red core. They can be flown through. */
  {
    const L = LM.rings, g = new T.Group();
    const rs = L.R.map((r, i) => { const m = new T.Mesh(new T.TorusGeometry(r, 5 - i, 6, 120), flat(C.cream, NF)); g.add(m); return m; });
    const core = new T.Group(); core.add(M(G.octa, flat(C.red, NF), 34, 34, 34)); core.add(M(G.thin, flat(C.cream, NF), 52, 52, 1)); g.add(core);
    g.position.set(L.x, L.y, L.z); root.add(g);
    anim.push((t, dt) => { rs[0].rotation.x += dt * 0.12; rs[0].rotation.y += dt * 0.05; rs[1].rotation.y += dt * 0.17; rs[1].rotation.x += dt * 0.04; rs[2].rotation.x += dt * 0.26; rs[2].rotation.z += dt * 0.17; core.rotation.y += dt * 0.4; core.rotation.x += dt * 0.25; });
  }

  /* IV: the Loom. Warp threads hang from its beam, bands of finished cloth lie across its foot, and the shuttle crosses and recrosses. */
  {
    const L = LM.loom, g = new T.Group(), W = L.W, H = L.H;
    g.add(M(G.box, vol(C.black, NF), 16, H, 16, -W / 2, H / 2, 0)); g.add(M(G.box, vol(C.black, NF), 16, H, 16, W / 2, H / 2, 0)); g.add(M(G.box, vol(C.black, NF), W + 16, 14, 16, 0, H, 0));
    const lp = [], n = 64; for (let i = 0; i <= n; i++) { const x = -W / 2 + 12 + (W - 24) * i / n; lp.push(x, H, 0, x, 0, 0); }
    const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(lp, 3)); g.add(new T.LineSegments(lg, lineM(C.black, NF)));
    [C.red, C.cream, C.blue, C.black, C.cream, C.red, C.black, C.blue].forEach((c, i) => g.add(M(G.box, flat(c, NF), W - 24, 17, 1.5, 0, 12 + i * 18, 0)));
    const sh = new T.Group(); sh.add(M(G.octa, flat(C.black, NF), 44, 10, 10)); sh.add(M(G.octa, flat(C.red, NF), 7, 7, 7, 40, 0, 0)); sh.add(M(G.octa, flat(C.red, NF), 7, 7, 7, -40, 0, 0)); sh.add(M(G.box, flat(C.blue, NF), 12, 12, 12));
    sh.position.y = 8 * 18 + 26; g.add(sh);
    g.add(M(G.circle, flat(C.blue, NF), 170, 170, 1, 340, 430, -300)); g.add(M(G.circle, flat(C.black, NF), 110, 110, 1, -380, 300, -280));
    for (let i = 0; i < 3; i++) g.add(M(G.thin, flat(C.black, NF), 150 + i * 44, 150 + i * 44, 1, -380, 300, -270));
    g.position.set(L.x, 0, L.z); g.rotation.y = L.yaw; root.add(g);
    anim.push((t, dt) => { sh.position.x = Math.sin(t * 0.7) * (W / 2 - 60); sh.rotation.x += dt * 3; });
  }

  /* V: the Kino-Eye. It watches whoever is flying. */
  {
    const L = LM.eye, g = new T.Group(), S = L.S, v = new T.Vector3();
    g.add(M(G.circle, flat(C.cream, NF), 1.78 * S, S, 1));
    const iris = new T.Group(); iris.add(M(G.circle, flat(C.gray, NF), 0.69 * S, 0.69 * S, 1, 0, 0, 6)); iris.add(M(G.circle, flat(C.black, NF), 0.33 * S, 0.33 * S, 1, 0, 0, 12)); iris.add(M(G.circle, flat(C.white, NF), 0.086 * S, 0.086 * S, 1, 0.19 * S, 0.19 * S, 18)); g.add(iris);
    g.position.set(L.x, L.y, L.z); g.rotation.y = L.yaw; root.add(g);
    anim.push((t, dt, px, py, pz) => {
      v.set(px, py, pz); g.worldToLocal(v); const d = Math.hypot(v.x, v.y, v.z) || 1, k = Math.min(1, dt * 2);
      iris.position.x += (clamp(v.x / d * 1.6, -1, 1) * 0.3 * S - iris.position.x) * k; iris.position.y += (clamp(v.y / d * 1.6, -1, 1) * 0.16 * S - iris.position.y) * k;
    });
  }

  /* VII: the sun, beaten. The Black Square stands in front of it, and what is left of its light shows round the edges. */
  {
    const L = LM.sun, g = new T.Group(), R = L.R;
    g.add(M(G.circle, flat(0xe8431c, NF), R, R, 1, 0, 0, -120)); g.add(M(G.thin, flat(C.yellow, NF), R * 1.16, R * 1.16, 1, 0, 0, -60));
    for (let i = 0; i < 15; i++) {   // a half crown of rays, above the horizon
      const a = -0.17 + (Math.PI + 0.34) * i / 14, b = M(G.box, flat(i % 2 ? C.yellow : C.red, NF), R * 1.25, R * 0.02, 1, Math.cos(a) * R * 1.9, Math.sin(a) * R * 1.9, -180); b.rotation.z = a; g.add(b);
    }
    g.add(M(G.box, flat(0x000000, NF), R * 1.86, R * 1.86, 4));
    g.position.set(L.x, L.y, L.z); root.add(g);
  }

  return { root, update(t, dt, px, py, pz) { for (const a of anim) a(t, dt, px, py, pz); } };
}
