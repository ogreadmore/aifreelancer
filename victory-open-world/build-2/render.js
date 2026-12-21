/* The picture: the scene, the world's chunks, the craft, the shots, the camera and the sky.

   The simulation runs in fixed steps; the screen may refresh faster or slower. Each frame is therefore drawn part-way between the last
   two steps (`alpha`), which is why every craft and shot remembers where it was one step ago.

   The ground is drawn first and without depth: nothing is ever below it, so everything else simply paints over it. That lets the
   country's ground painting lie exactly on the ground with no shimmer, however far away it is. */

import { T, G, inkMat, wingMat, flashM, buildShip, setFlash, TAU } from './models.js';
import { C, CH, VIEW, DISTRICTS, districtAt, INK, ATLAS, TYPES } from './config.js';
import { clamp, damp, lerp, smooth, rand } from './util.js';
import { FIN_T } from './fx.js';
import { buildLandmarks } from './landmarks.js';

const DUSTN = 520, CAPB = 256, CAPO = 256, BX = 170, BY = 90;
const E = new T.Euler(0, 0, 0, 'YXZ'), Q0 = new T.Quaternion(), Q1 = new T.Quaternion(), V = new T.Vector3(), VF = new T.Vector3(), VU = new T.Vector3(), ZAX = new T.Vector3(0, 0, 1);
const FONT = '"Russo One","Arial Black",Impact,sans-serif';

/** The Tower district's ground: a dark field ruled with red, as in the original's sixth sector. */
function gridTexture(gl) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#160708'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#a8190f'; x.lineWidth = 3; x.strokeRect(0, 0, 128, 128);
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = gl.capabilities.getMaxAnisotropy(); return t;
}
/** Every lettered plate in the world on one picture: the tower city's posters and the film quarter's words. */
function atlasTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d'), tex = new T.CanvasTexture(c); tex.anisotropy = 4;
  const paint = () => {
    x.fillStyle = '#0d0d0f'; x.fillRect(0, 0, 1024, 1024);
    ['ВПЕРЁД', 'ВЫШЕ', 'ЛЕТИ', 'ОГОНЬ', 'КЛИН'].forEach((w, i) => {
      const [px, py, pw, ph] = ATLAS.posters[i], bg = i % 2 ? '#e9e3d0' : '#d8261c', fg = i % 2 ? '#d8261c' : '#e9e3d0';
      x.save(); x.translate(px, py); x.beginPath(); x.rect(0, 0, pw, ph); x.clip(); x.scale(pw / 256, ph / 384);
      x.fillStyle = bg; x.fillRect(0, 0, 256, 384);
      x.fillStyle = '#0d0d0f'; x.save(); x.translate(128, 192); x.rotate(-0.5); x.fillRect(-260, -34, 520, 68); x.restore();
      x.fillStyle = fg; x.beginPath(); x.arc(i % 2 ? 190 : 66, 84, 44, 0, TAU); x.fill();
      x.fillStyle = '#0d0d0f'; x.beginPath(); x.moveTo(20, 360); x.lineTo(236, 360); x.lineTo(236, 300); x.closePath(); x.fill();
      x.translate(128, 196); x.rotate(-0.5); x.fillStyle = '#e9e3d0'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '56px ' + FONT; x.fillText(w, 0, 4);
      x.restore();
    });
    ['КИНО', 'ГЛАЗ', 'МОНТАЖ', 'КАДР'].forEach((w, i) => {
      const [px, py, pw, ph] = ATLAS.words[i];
      x.save(); x.translate(px, py); x.fillStyle = i % 2 ? '#e9e3d0' : '#d8261c'; x.fillRect(0, 0, pw, ph); x.fillStyle = i % 2 ? '#0d0d0f' : '#e9e3d0';
      x.font = '62px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(w, pw / 2, ph / 2 + 4, pw - 16); x.restore();
    });
    tex.needsUpdate = true;
  };
  paint();
  // the letters are painted with the display font: paint again once it has arrived
  try { if (document.fonts && document.fonts.load) document.fonts.load('56px "Russo One"', 'ВПЕРЁДЫШЛТИОГНЬКАМЖЗ').then(paint).catch(() => {}); } catch (e) {}
  return tex;
}

export class Renderer {
  /** hooks: { onLight(isLight) }. Throws if WebGL cannot start. */
  constructor(canvas, world, hooks) {
    this.world = world; this.hooks = hooks; this.reduced = false; this.fx = null;
    this.gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    const s = this.scene = new T.Scene(); s.background = new T.Color(DISTRICTS[0].bg); s.fog = new T.Fog(DISTRICTS[0].bg, VIEW * 0.28, VIEW * 0.96);
    this.camera = new T.PerspectiveCamera(62, 1, 1.5, 26000); this.baseFov = 62;
    s.add(new T.AmbientLight(0xffffff, 0.72)); const sun = new T.DirectionalLight(0xffffff, 0.5); sun.position.set(-0.5, 1, 0.9); s.add(sun);

    // the world's chunks share six materials between them
    const ground = { vertexColors: true, depthTest: false, depthWrite: false, side: T.DoubleSide };
    this.mBase = new T.MeshBasicMaterial(ground); this.mPaint = new T.MeshBasicMaterial(ground);
    this.mGrid = new T.MeshBasicMaterial({ map: gridTexture(this.gl), depthTest: false, depthWrite: false, side: T.DoubleSide });
    this.mFlat = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }); this.mLine = new T.LineBasicMaterial({ vertexColors: true });
    this.mAtlas = new T.MeshBasicMaterial({ map: atlasTexture(), side: T.DoubleSide });
    this.chunks = new Map(); this.order = [];
    const rad = Math.ceil(VIEW / CH) + 2;   // which chunks to keep built, nearest first
    for (let i = -rad; i <= rad; i++) for (let j = -rad; j <= rad; j++) { const d = Math.hypot(i, j) * CH; if (d <= VIEW + CH * 1.45) this.order.push([i, j, d]); }
    this.order.sort((a, b) => a[2] - b[2]); this.keep = rad + 1;

    this.landmarks = buildLandmarks(); s.add(this.landmarks.root);

    const p = new Float32Array(DUSTN * 3); for (let i = 0; i < DUSTN; i++) { p[i * 3] = rand(-BX, BX); p[i * 3 + 1] = rand(1, BY * 2); p[i * 3 + 2] = rand(-BX, BX); }
    const dg = new T.BufferGeometry(); dg.setAttribute('position', new T.BufferAttribute(p, 3));
    this.dust = new T.Points(dg, new T.PointsMaterial({ color: 0xe9e3d0, size: 0.42, sizeAttenuation: true })); this.dust.frustumCulled = false; s.add(this.dust);

    this.mBolt = new T.MeshBasicMaterial({ color: INK.dark.shot, fog: false }); this.bolts = new T.InstancedMesh(G.box, this.mBolt, CAPB);
    this.mOrb = new T.MeshBasicMaterial({ color: INK.dark.eb, fog: false }); this.orbs = new T.InstancedMesh(G.octa, this.mOrb, CAPO);
    for (const m of [this.bolts, this.orbs]) { m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(T.DynamicDrawUsage); s.add(m); }
    this.dummy = new T.Object3D();

    // sights: two squares ahead of the nose as in the original, a bracket on the marked enemy and a diamond where to shoot to hit it
    this.mRet = new T.LineBasicMaterial({ color: C.cream, fog: false, depthTest: false, transparent: true });
    this.mLock = new T.LineBasicMaterial({ color: C.red, fog: false, depthTest: false, transparent: true });
    this.retNear = new T.LineLoop(G.sq, this.mRet); this.retFar = new T.LineLoop(G.sq, this.mRet); this.brk = new T.LineLoop(G.sq, this.mLock); this.lead = new T.LineLoop(G.sq, this.mLock);
    for (const r of [this.retNear, this.retFar, this.brk, this.lead]) { r.renderOrder = 10; r.visible = false; r.frustumCulled = false; s.add(r); }

    this.ships = new Map(); this.seen = new Set();
    // a ring that closes on the enemy the gun is locked on
    this.lockRing = new T.Mesh(G.ring, new T.MeshBasicMaterial({ color: C.yellow, fog: false, depthTest: false, transparent: true, side: T.DoubleSide }));
    this.lockRing.renderOrder = 10; this.lockRing.visible = false; this.lockRing.frustumCulled = false; s.add(this.lockRing); this.lockId = 0; this.lockT = 0;

    this.cam = { q: new T.Quaternion(), dist: 12.5, lean: 0.38, init: false }; this.shake = 0; this.spin = 0; this.time = 0; this.frameN = 0;
    this.light = false; this.bg = DISTRICTS.map(d => new T.Color(d.bg));
    this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));   // set here too: the ratio changes when the window moves to another screen or the page is zoomed
    this.gl.setSize(w, h, false);
    this.camera.aspect = w / h; this.baseFov = this.camera.aspect < 1.25 ? 80 : 62; this.camera.fov = this.baseFov; this.camera.updateProjectionMatrix();
  }

  /* ---------------- the world ---------------- */
  buildChunk(ch) {
    const g = new T.Group();
    const add = (data, second, size, mat, order, line) => {
      if (!data.p.length) return;
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(data.p, 3)); geo.setAttribute(second, new T.BufferAttribute(second === 'color' ? data.c : data.u, size)); geo.computeBoundingSphere();
      const m = line ? new T.LineSegments(geo, mat) : new T.Mesh(geo, mat); m.renderOrder = order; m.matrixAutoUpdate = false; g.add(m);
    };
    add(ch.base, 'color', 3, this.mBase, -30); add(ch.gtex, 'uv', 2, this.mGrid, -30); add(ch.paint, 'color', 3, this.mPaint, -20);
    add(ch.flat, 'color', 3, this.mFlat, 0); add(ch.line, 'color', 3, this.mLine, 0, true); add(ch.atlas, 'uv', 2, this.mAtlas, 0);
    g.matrixAutoUpdate = false; this.scene.add(g); return g;
  }
  /** Build up to `budget` missing chunks round a point, nearest first, and now and then drop the ones left far behind. */
  syncChunks(x, z, budget) {
    const ci = Math.floor(x / CH), cj = Math.floor(z / CH); let built = 0;
    for (const [di, dj] of this.order) {
      const i = ci + di, j = cj + dj, key = i * 4096 + j; if (this.chunks.has(key)) continue;
      if (built >= budget) break;
      this.chunks.set(key, { i, j, g: this.buildChunk(this.world.chunk(i, j)) }); built++;
    }
    if (this.frameN % 40 === 0) for (const [key, c] of this.chunks) {
      if (Math.max(Math.abs(c.i - ci), Math.abs(c.j - cj)) <= this.keep) continue;
      this.scene.remove(c.g); for (const m of c.g.children) m.geometry.dispose(); this.chunks.delete(key);
    }
    return built;
  }

  /* ---------------- craft and shots ---------------- */
  syncShips(sim, a, rdt) {
    const seen = this.seen; seen.clear();
    for (const s of sim.ships) {
      let e = this.ships.get(s.id);
      if (!e) { e = { g: buildShip(s.kind, s.slot), flash: false }; this.scene.add(e.g); this.ships.set(s.id, e); }
      seen.add(s.id); const g = e.g;
      if (!s.alive || s.away) { g.visible = false; continue; }   // away: its pilot is standing down (flying together, a pause takes the craft out of the sky)
      g.position.set(lerp(s.px, s.x, a), lerp(s.py, s.y, a), lerp(s.pz, s.z, a));
      E.set(s.ppitch, s.pyaw, s.proll); Q0.setFromEuler(E); E.set(s.pitch, s.yaw, s.roll); Q1.setFromEuler(E); g.quaternion.copy(Q0).slerp(Q1, a);
      g.visible = s.kind === 'player' && s.inv > 0 ? ((this.time * 18) | 0) % 2 === 0 : true;   // a craft that cannot be hurt blinks
      const fl = s.hitT > 0 && s.kind !== 'player'; if (fl !== e.flash) { e.flash = fl; setFlash(g, fl ? flashM : null); }
      if (g.userData.spin) g.userData.spin.rotation.z += rdt * 2.2;
      if (g.userData.flame) g.userData.flame.scale.z = (s.in.boost ? 2.6 : s.in.brake ? 0.4 : 1.1) + Math.random() * 0.5;
    }
    for (const [id, e] of this.ships) if (!seen.has(id)) { this.scene.remove(e.g); this.ships.delete(id); }
  }
  /** Hand a craft's model over (for an ace's finale): it stays in the scene but is no longer this renderer's to move or remove. */
  takeShip(id) { const e = this.ships.get(id); if (!e) return null; this.ships.delete(id); if (e.flash) setFlash(e.g, null); e.g.visible = true; return e.g; }
  syncShots(sim, a) {
    let nb = 0, no = 0; const d = this.dummy, t = this.time;
    for (const b of sim.shots) {
      d.position.set(lerp(b.px, b.x, a), lerp(b.py, b.y, a), lerp(b.pz, b.z, a));
      if (b.kind === 0) { if (nb >= CAPB) continue; V.set(b.vx, b.vy, b.vz).normalize(); d.quaternion.setFromUnitVectors(ZAX, V); d.scale.set(0.95, 0.38, 12); d.updateMatrix(); this.bolts.setMatrixAt(nb++, d.matrix); }
      else { if (no >= CAPO) continue; d.rotation.set(t * 5 + b.owner, t * 4, 0); d.scale.setScalar(1.25 + Math.sin(t * 22 + b.owner) * 0.22); d.updateMatrix(); this.orbs.setMatrixAt(no++, d.matrix); }
    }
    this.bolts.count = nb; this.orbs.count = no; if (nb) this.bolts.instanceMatrix.needsUpdate = true; if (no) this.orbs.instanceMatrix.needsUpdate = true;
  }

  /* ---------------- camera ---------------- */
  /* The chase camera keeps behind the craft and takes on the craft's own attitude, a little late: its heading, its climb (so in a
     loop the view goes over the top with it) and the roll with which it rights itself, though not the lean of an ordinary turn.
     Attitudes are blended as quaternions, so nothing flips at the top of a loop. */
  updateCamera(s, a, rdt) {
    const c = this.cam, cam = this.camera, px = lerp(s.px, s.x, a), py = lerp(s.py, s.y, a), pz = lerp(s.pz, s.z, a);
    E.set(s.pitch, s.yaw, s.croll); Q1.setFromEuler(E);   // where the rig is headed: the craft's attitude without the bank of a turn or a barrel roll
    if (!c.init) { c.q.copy(Q1); c.init = true; }
    c.q.slerp(Q1, 1 - Math.exp(-4.4 * rdt));
    c.dist = damp(c.dist, s.in.boost ? 15 : s.in.brake ? 10.8 : 12.5, 2.5, rdt);
    Q0.copy(c.q).slerp(Q1, c.lean);   // the view leans toward where the nose points, ahead of the rig
    VF.set(0, 0, -1).applyQuaternion(c.q); VU.set(0, 1, 0).applyQuaternion(c.q); V.set(0, 0, -1).applyQuaternion(Q0);
    this.shake = Math.max(0, this.shake - rdt * 1.7); const sh = this.reduced ? 0 : this.shake * 0.45;
    let cx = px - VF.x * c.dist + VU.x * 2.9 + rand(-1, 1) * sh, cy = py - VF.y * c.dist + VU.y * 2.9 + rand(-1, 1) * sh, cz = pz - VF.z * c.dist + VU.z * 2.9;
    let lx = px + V.x * 45 + VU.x * 0.7, ly = py + V.y * 45 + VU.y * 0.7, lz = pz + V.z * 45 + VU.z * 0.7, zoom = 0;
    const fin = this.fx && this.fx.fin;
    if (fin && !this.reduced) {   // an ace's finale: the camera leaves the chase for a moment to watch it break
      zoom = fin.zoom; const w = smooth(0, 0.3, fin.t) * (1 - smooth(FIN_T + 0.9, FIN_T + 1.7, fin.t));
      if (w > 0) {
        const dx = px - fin.p.x, dy = py - fin.p.y, dz = pz - fin.p.z, d = Math.hypot(dx, dy, dz) || 1, D = clamp(d * 0.5, 50, 120);
        cx = lerp(cx, fin.p.x + dx / d * D, w); cy = lerp(cy, fin.p.y + dy / d * D + 10, w); cz = lerp(cz, fin.p.z + dz / d * D, w);
        lx = lerp(lx, fin.p.x, w); ly = lerp(ly, fin.p.y, w); lz = lerp(lz, fin.p.z, w);
      }
    }
    if (cy < 1.4) cy = 1.4;
    cam.position.set(cx, cy, cz); cam.up.copy(VU); cam.lookAt(lx, ly, lz); cam.rotateZ(clamp(s.bank * 0.12, -0.14, 0.14));   // "up" is the rig's own, which on the far side of a loop points at the ground
    const f = this.baseFov + clamp((s.spd / TYPES[s.kind].cruise - 1) * 16, -6, 14) + zoom;
    if (Math.abs(cam.fov - f) > 0.05) { cam.fov = damp(cam.fov, f, fin ? 9 : 5, rdt); cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }
  /** Where a point in the world falls on the screen: out.x and out.y run -1..1, out.behind says it is behind the camera. */
  project(x, y, z, out) {
    V.set(x, y, z).applyMatrix4(this.camera.matrixWorldInverse); out.behind = V.z > 0; out.dist = V.length();
    V.applyMatrix4(this.camera.projectionMatrix); out.x = V.x; out.y = V.y; return out;
  }

  /* ---------------- sky ---------------- */
  /** The sky is one flat colour that shifts as a border is crossed. When it passes from dark to light, everything drawn in "ink" turns over. */
  updateSky(x, z, rdt) {
    let r = 0, g = 0, b = 0;
    for (let k = 0; k < 9; k++) { const a = k * TAU / 8, d = k === 8 ? 0 : 420, c = this.bg[districtAt(x + Math.cos(a) * d, z + Math.sin(a) * d)]; r += c.r; g += c.g; b += c.b; }
    const c = this.scene.background, k = 1 - Math.exp(-1.6 * rdt); c.r += (r / 9 - c.r) * k; c.g += (g / 9 - c.g) * k; c.b += (b / 9 - c.b) * k; this.scene.fog.color.copy(c);
    const lum = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b, light = this.light ? lum > 0.36 : lum > 0.48;
    if (light !== this.light) this.setLight(light);
  }
  setLight(light) {
    this.light = light; const I = light ? INK.light : INK.dark;
    inkMat.color.setHex(I.ink); wingMat.color.setHex(I.ink); this.mRet.color.setHex(I.ink); this.mBolt.color.setHex(I.shot); this.mOrb.color.setHex(I.eb);
    this.dust.material.size = light ? 0.3 : 0.42; this.hooks.onLight(light);
  }
  /** Jump the sky straight to a place's colour (at the start of a flight). */
  snapSky(x, z) { const c = this.bg[districtAt(x, z)]; this.scene.background.copy(c); this.scene.fog.color.copy(c); this.setLight(DISTRICTS[districtAt(x, z)].light); }
  setDust(hex) { this.dust.material.color.setHex(hex); }

  /** Specks hanging in the air. They stay put while the craft moves, which is what gives a sense of speed in open sky. */
  updateDust() {
    const pa = this.dust.geometry.attributes.position, arr = pa.array, c = this.camera.position; let ch = false;
    for (let i = 0; i < DUSTN * 3; i += 3) {
      const x = arr[i] - c.x, y = arr[i + 1] - c.y, z = arr[i + 2] - c.z;
      if (x > BX || x < -BX) { arr[i] = c.x + ((((x + BX) % (2 * BX)) + 2 * BX) % (2 * BX)) - BX; ch = true; }
      if (y > BY || y < -BY) { arr[i + 1] = Math.max(0.6, c.y + ((((y + BY) % (2 * BY)) + 2 * BY) % (2 * BY)) - BY); ch = true; }
      if (z > BX || z < -BX) { arr[i + 2] = c.z + ((((z + BX) % (2 * BX)) + 2 * BX) % (2 * BX)) - BX; ch = true; }
    }
    if (ch) pa.needsUpdate = true;
  }

  /* ---------------- sights ---------------- */
  sights(s, o, rdt) {
    const cam = this.camera, e = this.ships.get(s.id), show = !!(o.playing && s.alive && s.ut <= 0 && e);
    this.retNear.visible = this.retFar.visible = show;
    if (show) {
      V.set(0, 0, -1).applyQuaternion(e.g.quaternion);
      this.retNear.position.copy(e.g.position).addScaledVector(V, 30); this.retNear.quaternion.copy(cam.quaternion); this.retNear.scale.setScalar(1.15);
      this.retFar.quaternion.copy(cam.quaternion);
      if (o.lock) { this.spin += rdt * 4; this.retFar.position.set(o.lock.x, o.lock.y, o.lock.z); this.retFar.material = this.mLock; this.retFar.scale.setScalar(Math.max(2.2, this.retFar.position.distanceTo(cam.position) * 0.014)); this.retFar.rotateZ(this.spin); }
      else { this.retFar.position.copy(e.g.position).addScaledVector(V, 76); this.retFar.material = this.mRet; this.retFar.scale.setScalar(1.5); this.retFar.rotateZ(Math.PI / 4); }
    }
    const te = o.target ? this.ships.get(o.target.id) : null, on = !!(te && o.playing && s.alive);
    this.brk.visible = on; this.lead.visible = on && o.lead.d < 560;
    if (on) {   // both are kept about the same size on the screen however far off they are
      this.brk.position.copy(te.g.position); this.brk.quaternion.copy(cam.quaternion); this.brk.scale.setScalar(Math.max(TYPES[o.target.kind].r * 1.5, te.g.position.distanceTo(cam.position) * 0.022));
      this.lead.position.set(o.lead.x, o.lead.y, o.lead.z); this.lead.quaternion.copy(cam.quaternion); this.lead.rotateZ(Math.PI / 4); this.lead.scale.setScalar(this.lead.position.distanceTo(cam.position) * 0.009);
    }
    // the lock: a yellow ring that closes on the enemy as the gun catches it, then breathes for as long as it holds
    const lk = o.locked && o.playing && s.alive ? this.ships.get(o.locked.id) : null; this.lockRing.visible = !!lk;
    if (lk) {
      if (this.lockId !== o.locked.id) { this.lockId = o.locked.id; this.lockT = 0; } this.lockT += rdt;
      const k = 1 + 1.5 * Math.max(0, 1 - this.lockT / 0.22) + 0.05 * Math.sin(this.time * 9);
      this.lockRing.position.copy(lk.g.position); this.lockRing.quaternion.copy(cam.quaternion);
      this.lockRing.scale.setScalar(Math.max(TYPES[o.locked.kind].r * 2.2, lk.g.position.distanceTo(cam.position) * 0.036) * k);
    } else this.lockId = 0;
  }

  /** Draw one frame. alpha: how far between the last two simulation steps this moment lies. rdt: real seconds since the last frame. */
  frame(sim, alpha, rdt, o) {
    this.frameN++; this.time += rdt; const p = sim.player;
    this.syncShips(sim, alpha, rdt); this.syncShots(sim, alpha);
    if (p) { this.updateCamera(p, alpha, rdt); this.updateSky(p.x, p.z, rdt); this.sights(p, o, rdt); this.landmarks.update(this.time, rdt, p.x, p.y, p.z); }
    this.syncChunks(this.camera.position.x, this.camera.position.z, this.chunks.size < 40 ? 4 : 1);
    this.updateDust(); if (this.fx) this.fx.update(rdt);
    this.gl.render(this.scene, this.camera);
  }
}
