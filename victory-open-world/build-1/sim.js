/* The simulation: every craft, every shot, who hit whom, the score, and the director that sends enemy flights.

   It advances in fixed steps of 1/60 s and never looks at the screen, the clock or Math.random. Everything it knows is plain numbers in
   plain objects, so its state can be saved, sent to another player or replayed, and a test can run minutes of flight in a moment.
   What happened in a step (a shot fired, a craft destroyed) is written to `events`; the picture and the sound are made from those. */

import { TICK, TYPES, SHOT, DIFFS, WORLD_R, CEIL, LM } from './config.js';
import { RNG, clamp } from './util.js';
import { newShip, stepShip, forwardOf } from './flight.js';
import { think, newPilot } from './ai.js';

const F = { x: 0, y: 0, z: 0 }, AIM = { x: 0, y: 0, z: 0, id: 0 };
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

/** Where along a step (0..1) a moving point first comes within r of a centre, or 2 if it does not. */
function segSphere(x0, y0, z0, dx, dy, dz, cx, cy, cz, r) {
  const mx = x0 - cx, my = y0 - cy, mz = z0 - cz, c = mx * mx + my * my + mz * mz - r * r;
  if (c <= 0) return 0;
  const a = dx * dx + dy * dy + dz * dz, b = mx * dx + my * dy + mz * dz;
  if (b >= 0 || a < 1e-9) return 2;
  const disc = b * b - a * c; if (disc < 0) return 2;
  const t = (-b - Math.sqrt(disc)) / a; return t <= 1 ? t : 2;
}

export class Sim {
  constructor(world, diffKey) {
    this.world = world; this.rng = new RNG((world.seed ^ 0x5bd1e995) >>> 0);
    this.tick = 0; this.time = 0; this.setDiff(diffKey);
    this.ships = []; this.shots = []; this.events = []; this.nextId = 1; this.player = null;
    this.dir = { on: false, t: 0, next: 5, wave: 0, kills: 0, aceAt: 9, ace: -1, tokens: new Map() };
    this._emit = (type, s) => { this.emit(type, s); if (type === 'bump') this.damage(s, s.kind === 'player' ? 12 : 1, 0); };
  }
  setDiff(k) { this.diffKey = DIFFS[k] ? k : 'comp'; this.diff = DIFFS[this.diffKey]; }
  emit(type, s, a = 0, b = 0) { this.events.push({ type, id: s ? s.id : 0, kind: s ? s.kind : '', x: s ? s.x : 0, y: s ? s.y : 0, z: s ? s.z : 0, a, b }); }
  byId(id) { for (const s of this.ships) if (s.id === id) return s; return null; }
  add(kind, team, ctl) { const s = newShip(this.nextId++, kind, team); s.ctl = ctl; this.ships.push(s); return s; }
  place(s, x, y, z, yaw) {
    s.x = s.px = x; s.y = s.py = y; s.z = s.pz = z; s.yaw = s.pyaw = yaw; s.pitch = s.ppitch = 0; s.roll = s.proll = 0;
    s.bank = 0; s.yr = 0; s.pr = 0; s.ut = 0; s.rollT = 0; s.spd = TYPES[s.kind].cruise;
  }
  /** Begin a flight: one player's craft over the void, heading north toward the White Circle, and the director awake. */
  begin() {
    this.ships = []; this.shots = []; this.events = []; this.tick = 0; this.time = 0;
    this.dir = { on: true, t: 0, next: 11, wave: 0, kills: 0, aceAt: 9, ace: -1, tokens: new Map() };   // the first enemies are sent after eleven seconds: time to try the controls
    const p = this.add('player', 0, 'local'); this.place(p, LM.circle.x, 150, LM.circle.z + 1500, 0); p.inv = 2; this.player = p; return p;
  }

  step() {
    const dt = TICK; this.tick++; this.time += dt; this.gone = false;
    for (const s of this.ships) if (s.alive && s.ctl === 'ai') think(this, s, dt);
    for (const s of this.ships) {
      if (s.alive) { stepShip(s, this.world, dt, this._emit); if (s.alive) { this.fire(s); this.upkeep(s, dt); } }
      else if (s.kind === 'player') { s.deadT -= dt; if (s.deadT <= 0) this.respawn(s); }
    }
    this.stepShots(dt); this.rams(); this.director(dt);
    if (this.gone) this.ships = this.ships.filter(s => s.alive || s.kind === 'player');
  }

  upkeep(s, dt) {
    if (s.kind !== 'player') return;
    if (s.regenT > 4 && s.hp < s.max) s.hp = Math.min(s.max, s.hp + 8 * dt);   // the shield mends itself after a few quiet seconds
    if (s.comboT > 0) { s.comboT -= dt; if (s.comboT <= 0) s.combo = 0; }
    if (s.edge && !s.edgeSaid) this.emit('edge', s); s.edgeSaid = s.edge;
  }

  /* ---------------- shooting ---------------- */
  fire(s) {
    if (!s.in.fire || s.fireCd > 0 || s.ut > 0) return;
    const T = TYPES[s.kind], isP = s.kind === 'player', W = isP ? SHOT.bolt : SHOT.orb; s.fireCd = W.every * (T.ace ? 1.5 : 1);
    forwardOf(s, F); let dx = F.x, dy = F.y, dz = F.z;
    if (isP) { if (this.assist(s, AIM)) { dx = AIM.x; dy = AIM.y; dz = AIM.z; } }
    else if (s.aimOn) { dx = s.aimX; dy = s.aimY; dz = s.aimZ; }
    const v = W.speed + s.spd;
    if (T.ace) for (const k of s.hp < s.max * 0.5 ? [-0.14, -0.07, 0, 0.07, 0.14] : [-0.08, 0, 0.08]) { const c = Math.cos(k), sn = Math.sin(k); this.shoot(s, W, dx * c - dz * sn, dy, dx * sn + dz * c, v); }   // an ace fires a fan
    else this.shoot(s, W, dx, dy, dz, v);
    this.emit('fire', s);
  }
  shoot(s, W, dx, dy, dz, v) {
    const x = s.x + dx * 3, y = s.y + dy * 3, z = s.z + dz * 3;
    if (this.shots.length >= 420) this.shots.shift();
    this.shots.push({ kind: W.kind, team: s.team, owner: s.id, x, y, z, px: x, py: y, pz: z, vx: dx * v, vy: dy * v, vz: dz * v, life: 0, max: W.life, dmg: W.dmg, dead: false });
  }
  /** Where a shot from s must go to meet craft e, allowing for e's motion: fills out with the offset from s, returns its length. */
  lead(s, e, v, out) {
    const dx = e.x - s.x, dy = e.y - s.y, dz = e.z - s.z; let t = Math.hypot(dx, dy, dz) / v, lx = 0, ly = 0, lz = 0, ll = 0;
    for (let i = 0; i < 2; i++) { lx = dx + e.vx * t; ly = dy + e.vy * t; lz = dz + e.vz * t; ll = Math.hypot(lx, ly, lz) || 1; t = ll / v; }
    out.x = lx; out.y = ly; out.z = lz; return ll;
  }
  /** Aim help: if an enemy's lead point is close to the player's nose, the shot is bent onto it. */
  assist(s, out) {
    const cone = 0.085 * this.diff.assist * s.assist, v = SHOT.bolt.speed + s.spd; forwardOf(s, F);
    let best = -2, found = false, bx = 0, by = 0, bz = 0;
    for (const e of this.ships) {
      if (!e.alive || e.team === s.team) continue;
      const ll = this.lead(s, e, v, out); if (ll > 440 || ll < 4) continue;
      const cos = (out.x * F.x + out.y * F.y + out.z * F.z) / ll;
      if (cos > best && Math.acos(clamp(cos, -1, 1)) < cone + Math.atan2(TYPES[e.kind].r, ll)) { best = cos; found = true; bx = out.x / ll; by = out.y / ll; bz = out.z / ll; out.id = e.id; }
    }
    out.x = bx; out.y = by; out.z = bz; return found;
  }
  /** The enemy to mark on a player's screen: the one nearest the nose, with distance counting too. out gets the place to shoot at. */
  pickTarget(s, out) {
    forwardOf(s, F); let best = null, bs = 1e9;
    for (const e of this.ships) {
      if (!e.alive || e.team === s.team) continue;
      const dx = e.x - s.x, dy = e.y - s.y, dz = e.z - s.z, d = Math.hypot(dx, dy, dz) || 1; if (d > 1600) continue;
      const score = d * (1.5 - (dx * F.x + dy * F.y + dz * F.z) / d); if (score < bs) { bs = score; best = e; }
    }
    if (best) { const d = this.lead(s, best, SHOT.bolt.speed + s.spd, out); out.x += s.x; out.y += s.y; out.z += s.z; out.d = d; }
    return best;
  }

  stepShots(dt) {
    const W = this.world, shots = this.shots; let dead = 0;
    for (let i = 0; i < shots.length; i++) {
      const b = shots[i]; b.px = b.x; b.py = b.y; b.pz = b.z;
      const dx = b.vx * dt, dy = b.vy * dt, dz = b.vz * dt;
      let t = W.segment(b.x, b.y, b.z, b.x + dx, b.y + dy, b.z + dz), hit = null;
      for (const s of this.ships) {
        if (!s.alive || s.team === b.team) continue;
        const isP = s.kind === 'player'; if (isP && s.inv > 0) continue;
        // generous toward the player both ways: enemies are a little larger than they look, the player a little smaller
        const ts = segSphere(b.x, b.y, b.z, dx, dy, dz, s.x, s.y, s.z, isP ? TYPES.player.r * 0.8 : TYPES[s.kind].r + 0.9 * this.diff.assist);
        if (ts < t) { t = ts; hit = s; }
      }
      if (t <= 1) {
        b.x += dx * t; b.y += dy * t; b.z += dz * t; b.dead = true; dead++;
        if (!hit) this.events.push({ type: 'spark', id: 0, kind: '', x: b.x, y: b.y, z: b.z, a: b.kind, b: 0 });
        else if (b.kind === 1 && hit.rollT > 0) { this.emit('deflect', hit); if (hit.kind === 'player') hit.score += 20; }   // a barrel roll knocks an enemy's shot aside
        else this.damage(hit, b.dmg, b.owner);
      } else { b.x += dx; b.y += dy; b.z += dz; b.life += dt; if (b.life > b.max) { b.dead = true; dead++; } }
    }
    if (dead) this.shots = shots.filter(b => !b.dead);
  }

  /* ---------------- damage ---------------- */
  damage(s, d, by) {
    if (!s.alive || s.god) return;   // god: the craft that flies itself behind the title screen cannot be hurt
    if (s.kind === 'player') {
      if (s.inv > 0) return;
      d *= this.diff.dmg; s.inv = 0.55; s.regenT = 0; s.combo = 0; s.comboT = 0;   // a moment's grace after each hit, so one burst cannot empty the shield
      this.emit('hurt', s, d);
    } else { this.emit('hit', s); if (s.ai) s.ai.stung = true; }
    s.hp -= d; s.hitT = 0.09;
    if (s.hp <= 0) this.kill(s, by);
  }
  kill(s, by) {
    const T = TYPES[s.kind]; s.alive = false; s.hp = 0; s.deadT = 2.6; this.release(s); this.dir.tokens.delete(s.id);
    this.emit('boom', s, T.r, T.ace ? 1 : 0);
    if (s.kind === 'player') { s.losses++; s.combo = 0; s.comboT = 0; return; }
    this.gone = true; this.dir.kills++;
    const k = by ? this.byId(by) : null;
    if (k && k.kind === 'player') {   // each kill inside eight seconds of the last raises the multiplier
      k.combo = Math.min(8, k.combo + 1); k.comboT = 8; k.kills++;
      const pts = Math.round(T.score * k.combo * this.diff.score); k.score += pts; this.emit('kill', s, pts, k.combo);
    }
    if (T.ace) { this.dir.ace = -1; this.dir.aceAt = this.dir.kills + 12; this.emit('acedown', s); }
    if (!this.ships.some(e => e.alive && e.team === s.team)) { this.dir.next = Math.min(this.dir.next, this.dir.t + this.rng.range(4, 7) * this.diff.gap); this.emit('clear', s); }
  }
  respawn(s) {
    let y = clamp(s.y, 130, 480), n = 0;
    while (n++ < 8 && this.world.collide(s.x, y, s.z, 14, null)) y += 45;
    const yaw = Math.hypot(s.x, s.z) > WORLD_R - 400 ? Math.atan2(s.x, s.z) : s.yaw;
    this.place(s, s.x, y, s.z, yaw); s.alive = true; s.hp = s.max; s.inv = 3; s.regenT = 0; this.emit('respawn', s);
  }
  /** Two craft of opposite sides touching: both are knocked, the smaller comes off worse. */
  rams() {
    const S = this.ships;
    for (let i = 0; i < S.length; i++) {
      const a = S[i]; if (!a.alive) continue;
      for (let j = i + 1; j < S.length; j++) {
        const b = S[j]; if (!b.alive || !a.alive || a.team === b.team) continue;
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, rr = (TYPES[a.kind].r + TYPES[b.kind].r) * 0.85, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > rr * rr) continue;
        const d = Math.sqrt(d2) || 1, push = (rr - d) / 2; a.x -= dx / d * push; a.y -= dy / d * push; a.z -= dz / d * push; b.x += dx / d * push; b.y += dy / d * push; b.z += dz / d * push;
        if (a.bumpT > 0 || b.bumpT > 0) continue;
        a.bumpT = b.bumpT = 0.5; this.emit('ram', a);
        const da = a.kind === 'player' ? 18 : TYPES[b.kind].ace ? 1 : 4, db = b.kind === 'player' ? 18 : TYPES[a.kind].ace ? 1 : 4;
        this.damage(a, da, b.id); this.damage(b, db, a.id);
      }
    }
  }

  /* ---------------- enemy pilots' shared rules ---------------- */
  nearestFoe(s, range) {
    let best = null, bd = range * range;
    for (const e of this.ships) { if (!e.alive || e.team === s.team) continue; const d = (e.x - s.x) ** 2 + (e.y - s.y) ** 2 + (e.z - s.z) ** 2; if (d < bd) { bd = d; best = e; } }
    return best;
  }
  /** May this pilot attack that target now? Only so many at once; the rest circle and wait. */
  token(s, tg) {
    let set = this.dir.tokens.get(tg.id); if (!set) { set = new Set(); this.dir.tokens.set(tg.id, set); }
    if (set.has(s.id)) return true; if (set.size < this.diff.attackers) { set.add(s.id); return true; } return false;
  }
  release(s) { for (const set of this.dir.tokens.values()) set.delete(s.id); }

  /* ---------------- the director ----------------
     Sends flights of enemies to wherever the player is, a few seconds apart, never more than the difficulty allows at once,
     and after enough of them have been shot down, an ace. */
  director(dt) {
    const D = this.dir; if (!D.on) return; D.t += dt; if (D.t < D.next) return;
    const p = this.player; if (!p || !p.alive) { D.next = D.t + 2; return; }
    const foes = this.ships.reduce((n, s) => n + (s.alive && s.team === 1 ? 1 : 0), 0);
    if (foes >= this.diff.cap) { D.next = D.t + 3; return; }
    if (D.kills >= D.aceAt && D.ace < 0) this.sendAce(p); else this.sendFlight(p, this.diff.cap - foes);
    D.next = D.t + this.rng.range(15, 23) * this.diff.gap;
  }
  /** A clear spot `dist` away from the player, within about 75 degrees of where the player is heading, so they see what is coming. */
  spawnPoint(p, dist) {
    const R = this.rng, brg = p.yaw + R.range(-1.3, 1.3); let x = p.x - Math.sin(brg) * dist, z = p.z - Math.cos(brg) * dist;
    const r = Math.hypot(x, z), lim = WORLD_R - 500; if (r > lim) { x *= lim / r; z *= lim / r; }
    let y = clamp(p.y + R.range(-40, 160), 80, CEIL - 200), n = 0;
    while (n++ < 6 && this.world.collide(x, y, z, 40, null)) y += 60;
    return { x, y, z, yaw: Math.atan2(x - p.x, z - p.z) };   // facing the player
  }
  sendFlight(p, room) {
    const R = this.rng, D = this.dir, q = R.next(), kind = D.wave === 0 ? 'wedge' : q < 0.55 ? 'wedge' : q < 0.82 ? 'disc' : 'dart';
    const n = Math.max(1, Math.min(room, kind === 'disc' ? 4 + R.int(2) : 2 + Math.min(2, (D.wave / 2) | 0) + (R.chance(0.3) ? 1 : 0)));
    const o = this.spawnPoint(p, R.range(950, 1300)), fx = -Math.sin(o.yaw), fz = -Math.cos(o.yaw), rx = Math.cos(o.yaw), rz = -Math.sin(o.yaw);
    for (let i = 0; i < n; i++) {   // a V: the leader in front, the rest stepped back to either side
      const k = Math.ceil(i / 2), sd = (i % 2 ? 1 : -1) * k * 20, s = this.add(kind, 1, 'ai');
      this.place(s, o.x + rx * sd - fx * k * 16, o.y + k * 4, o.z + rz * sd - fz * k * 16, o.yaw);
      s.ai = newPilot(R, this.diff.skill + R.range(-0.15, 0.15) + Math.min(0.15, D.wave * 0.01));
      if (i === 0) this.emit('flight', s, n, ((Math.round(Math.atan2(o.x - p.x, -(o.z - p.z)) / (Math.PI / 4)) % 8) + 8) % 8);
    }
    D.wave++;
  }
  sendAce(p) {
    const o = this.spawnPoint(p, 1400), s = this.add('bully', 1, 'ai');
    this.place(s, o.x, o.y + 40, o.z, o.yaw); s.ai = newPilot(this.rng, Math.min(1, this.diff.skill + 0.3)); this.dir.ace = s.id; this.emit('ace', s);
  }
  compass(i) { return COMPASS[i] || ''; }
}

export { TICK };
