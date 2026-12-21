/* The simulation: every craft, every shot, who hit whom, the score, and the director that sends enemy flights.

   It advances in fixed steps of 1/60 s and never looks at the screen, the clock or Math.random. Everything it knows is plain numbers in
   plain objects, so its state can be saved, sent to another player or replayed, and a test can run minutes of flight in a moment.
   What happened in a step (a shot fired, a craft destroyed) is written to `events`; the picture and the sound are made from those.

   Flying together. Each player's game runs this same simulation, but only for what is its own: its player's craft, the shots that craft
   fires and, in the host's game, the enemy pilots. Everyone else's craft sit in `ships` too, marked ctl 'net', and are put where their
   own game says they are (net.js does that before each step). Two rules keep the games agreed without a referee:
     the game that fired a shot decides what it hit, and
     the game that owns a craft decides what a hit does to it (a roll may have knocked it aside; the craft may be standing down).
   So a hit on someone else's craft is not applied here: it is noted in `claims` for their game to judge. */

import { TICK, TYPES, SHOT, DIFFS, PVP, LOCK, WORLD_R, CEIL, LM } from './config.js';
import { RNG, clamp } from './util.js';
import { newShip, stepShip, forwardOf, headingOf } from './flight.js';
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
    this.ships = []; this.shots = []; this.events = []; this.nextId = 1; this.idBase = 0; this.player = null;
    this.mode = 'solo'; this.slot = 0; this.sharing = false; this.pvp = false; this.gone = false;
    this.claims = []; this.deaths = []; this.fresh = [];   // for other players' games: hits on their craft, craft of ours that fell, shots just fired
    this.dir = { on: false, t: 0, next: 5, wave: 0, kills: 0, aceAt: 9, ace: -1, tokens: new Map() };
    this._emit = (type, s) => { this.emit(type, s); if (type === 'bump') this.damage(s, s.kind === 'player' ? 12 * this.diff.dmg : 1, 0); };
  }
  setDiff(k) { this.diffKey = DIFFS[k] ? k : 'comp'; this.diff = DIFFS[this.diffKey]; }
  emit(type, s, a = 0, b = 0) { this.events.push({ type, id: s ? s.id : 0, kind: s ? s.kind : '', x: s ? s.x : 0, y: s ? s.y : 0, z: s ? s.z : 0, a, b }); }
  byId(id) { for (const s of this.ships) if (s.id === id) return s; return null; }
  /** A new craft of this game's own. Its number is this game's alone: every player's game counts in its own thousand. */
  add(kind, team, ctl) {
    let id, n = 0; do { id = this.idBase + this.nextId; this.nextId = this.nextId % 999 + 1; } while (this.byId(id) && ++n < 999);
    const s = newShip(id, kind, team); s.ctl = ctl; s.slot = this.slot; this.ships.push(s); return s;
  }
  /** Another player's craft (or, away from the host, an enemy the host is flying). It is moved by what their game reports. */
  addRemote(id, kind, team, slot) { const s = newShip(id, kind, team); s.ctl = 'net'; s.slot = slot; this.ships.push(s); return s; }
  remove(s) { this.release(s); this.dir.tokens.delete(s.id); this.ships = this.ships.filter(e => e !== s); }
  place(s, x, y, z, yaw) {
    s.x = s.px = x; s.y = s.py = y; s.z = s.pz = z; s.yaw = s.pyaw = yaw; s.pitch = s.ppitch = 0; s.roll = s.proll = 0;
    s.bank = 0; s.yr = 0; s.pr = 0; s.ut = 0; s.rollT = 0; s.flip = 0; s.croll = 0; s.backT = 0; s.lock = 0; s.spd = TYPES[s.kind].cruise;
  }
  /** Begin a flight: this game's player in the air, and (flying alone, or hosting a flight against the enemy) the director awake.
      o.mode: 'solo', 'coop' (players together against enemy flights) or 'duel' (players against each other) · o.slot: which player
      this is, 0 for the host or a lone player · o.spawn: where to appear; otherwise over the void, heading north toward the White Circle. */
  begin(o = {}) {
    const mode = o.mode === 'coop' || o.mode === 'duel' ? o.mode : 'solo', slot = mode === 'solo' ? 0 : o.slot | 0;
    this.ships = []; this.shots = []; this.events = []; this.claims = []; this.deaths = []; this.fresh = []; this.tick = 0; this.time = 0; this.gone = false;
    this.mode = mode; this.slot = slot; this.sharing = mode !== 'solo'; this.pvp = mode === 'duel'; this.idBase = slot * 1000; this.nextId = 1;
    // the first enemies are sent after eleven seconds: time to try the controls
    this.dir = { on: mode === 'solo' || (mode === 'coop' && slot === 0), t: 0, next: 11, wave: 0, kills: 0, aceAt: 9, ace: -1, tokens: new Map() };
    const p = this.add('player', this.pvp ? 10 + slot : 0, 'local'), sp = o.spawn;   // in a duel every player is a side of their own
    if (sp) this.place(p, sp.x, sp.y, sp.z, sp.yaw); else this.place(p, LM.circle.x, 150, LM.circle.z + 1500, 0);
    p.inv = 2; this.player = p; return p;
  }

  /** A flight begun alone is opened to other players: it becomes a flight together, with this game as its host. */
  share() { if (this.mode === 'solo') { this.mode = 'coop'; this.sharing = true; } }

  step() {
    const dt = TICK; this.tick++; this.time += dt;
    for (const s of this.ships) if (s.alive && s.ctl === 'ai') think(this, s, dt);
    for (const s of this.ships) {
      if (s.ctl === 'net' || s.away) continue;   // another game's craft is placed by that game; a craft standing down holds still
      if (s.alive) { stepShip(s, this.world, dt, this._emit); if (s.alive) { if (s.kind === 'player') this.lockOn(s); this.fire(s); this.upkeep(s, dt); } }
      else if (s.kind === 'player') { s.deadT -= dt; if (s.deadT <= 0) this.respawn(s); }
    }
    this.stepShots(dt); this.rams(); this.director(dt);
    // enemy craft that fell are cleared away. (One can fall between steps too, when another player's game reports a hit: hence a flag that waits.)
    if (this.gone) { this.gone = false; this.ships = this.ships.filter(s => s.alive || s.kind === 'player'); }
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
    if (isP && this.pvp && s.inv > PVP.grace) s.inv = 0;   // against other players, the safety a craft comes back with ends when it opens fire
    forwardOf(s, F); let dx = F.x, dy = F.y, dz = F.z, tgt = 0; const v = W.speed + s.spd;
    if (isP) {   // a locked gun fires at where its target will be, and the shot goes on following it
      const e = s.lock ? this.byId(s.lock) : null;
      if (e && e.alive) { const ll = this.lead(s, e, v, AIM); dx = AIM.x / ll; dy = AIM.y / ll; dz = AIM.z / ll; tgt = e.id; }
    } else if (s.aimOn) { dx = s.aimX; dy = s.aimY; dz = s.aimZ; }
    if (T.ace) for (const k of s.hp < s.max * 0.5 ? [-0.14, -0.07, 0, 0.07, 0.14] : [-0.08, 0, 0.08]) { const c = Math.cos(k), sn = Math.sin(k); this.shoot(s, W, dx * c - dz * sn, dy, dx * sn + dz * c, v, 0); }   // an ace fires a fan
    else this.shoot(s, W, dx, dy, dz, v, tgt);
    this.emit('fire', s);
  }
  shoot(s, W, dx, dy, dz, v, tgt) {
    const x = s.x + dx * 3, y = s.y + dy * 3, z = s.z + dz * 3;
    if (this.shots.length >= 420) this.shots.shift();
    const b = { kind: W.kind, team: s.team, owner: s.id, tgt, x, y, z, px: x, py: y, pz: z, vx: dx * v, vy: dy * v, vz: dz * v, life: 0, max: W.life, dead: false, ghost: false };
    this.shots.push(b);
    if (this.sharing) { if (this.fresh.length >= 64) this.fresh.shift(); this.fresh.push(b); }
  }
  /** A shot fired in another player's game, shown here. It flies and ends like any other, but what it hit is for that game to say. */
  ghost(o) {
    const W = o.kind === 1 ? SHOT.orb : SHOT.bolt, s = this.byId(o.owner);
    if (this.shots.length >= 420) this.shots.shift();
    this.shots.push({ kind: W.kind, team: s ? s.team : -1, owner: o.owner, tgt: 0, x: o.x, y: o.y, z: o.z, px: o.x, py: o.y, pz: o.z, vx: o.vx, vy: o.vy, vz: o.vz, life: 0, max: W.life, dead: false, ghost: true });
  }
  /** Where a shot from s must go to meet craft e, allowing for e's motion: fills out with the offset from s, returns its length. */
  lead(s, e, v, out) {
    const dx = e.x - s.x, dy = e.y - s.y, dz = e.z - s.z; let t = Math.hypot(dx, dy, dz) / v, lx = 0, ly = 0, lz = 0, ll = 0;
    for (let i = 0; i < 2; i++) { lx = dx + e.vx * t; ly = dy + e.vy * t; lz = dz + e.vz * t; ll = Math.hypot(lx, ly, lz) || 1; t = ll / v; }
    out.x = lx; out.y = ly; out.z = lz; return ll;
  }
  /** The gun's lock. Each step it looks for the enemy whose lead point (where a shot must go to meet it) lies nearest the nose.
      One inside the cone, and within the gun's reach, is caught: s.lock is its number. Once caught it stays caught while it keeps
      inside a wider cone, and gives way only to another much nearer the nose, so the lock does not flicker from one to the next. */
  lockOn(s) {
    forwardOf(s, F);
    const v = SHOT.bolt.speed + s.spd, reach = v * SHOT.bolt.life * 0.92, cone = LOCK.cone * this.diff.assist * s.assist;
    let best = null, ba = 1e9, cur = null, ca = 1e9;
    for (const e of this.ships) {
      if (!e.alive || e.away || e.team === s.team || (e.kind === 'player' && e.inv > 0)) continue;
      const ll = this.lead(s, e, v, AIM); if (ll > reach || ll < 4) continue;
      const ang = Math.acos(clamp((AIM.x * F.x + AIM.y * F.y + AIM.z * F.z) / ll, -1, 1)) - Math.atan2(TYPES[e.kind].r, ll);   // how far off the nose, allowing for its size
      if (e.id === s.lock) { cur = e; ca = ang; }
      if (ang < ba) { ba = ang; best = e; }
    }
    if (cur && ca < cone * LOCK.hold && !(best !== cur && ba < cone && ba < ca * 0.5 - 0.02)) return s.lock;
    const id = best && ba < cone ? best.id : 0;
    if (id && id !== s.lock) this.emit('lock', best);
    return (s.lock = id);
  }
  /** The enemy to mark on a player's screen: the one the gun is locked on, or failing that the one nearest the nose, with distance
      counting too. out gets the place to shoot at to hit it, and out.d how far off that is. */
  pickTarget(s, out) {
    let best = s.lock ? this.byId(s.lock) : null;
    if (!best || !best.alive) {
      forwardOf(s, F); best = null; let bs = 1e9;
      for (const e of this.ships) {
        if (!e.alive || e.away || e.team === s.team) continue;
        const dx = e.x - s.x, dy = e.y - s.y, dz = e.z - s.z, d = Math.hypot(dx, dy, dz) || 1; if (d > 1600) continue;
        const score = d * (1.5 - (dx * F.x + dy * F.y + dz * F.z) / d); if (score < bs) { bs = score; best = e; }
      }
    }
    if (best) { const d = this.lead(s, best, SHOT.bolt.speed + s.spd, out); out.x += s.x; out.y += s.y; out.z += s.z; out.d = d; }
    return best;
  }

  stepShots(dt) {
    const W = this.world, shots = this.shots; let dead = 0;
    for (let i = 0; i < shots.length; i++) {
      const b = shots[i]; b.px = b.x; b.py = b.y; b.pz = b.z;
      if (b.tgt) this.follow(b, dt);
      const dx = b.vx * dt, dy = b.vy * dt, dz = b.vz * dt;
      let t = W.segment(b.x, b.y, b.z, b.x + dx, b.y + dy, b.z + dz), hit = null;
      for (const s of this.ships) {
        if (!s.alive || s.away || s.team === b.team) continue;
        const isP = s.kind === 'player'; if (isP && s.inv > 0) continue;
        // generous toward the player both ways: what a player shoots at is a little larger than it looks, and a player is a little smaller to an enemy's shot
        const ts = segSphere(b.x, b.y, b.z, dx, dy, dz, s.x, s.y, s.z, isP && b.kind === 1 ? TYPES.player.r * 0.8 : TYPES[s.kind].r + 0.9 * this.diff.assist);
        if (ts < t) { t = ts; hit = s; }
      }
      if (t <= 1) {
        b.x += dx * t; b.y += dy * t; b.z += dz * t; b.dead = true; dead++;
        if (!hit || b.ghost) this.events.push({ type: 'spark', id: 0, kind: '', x: b.x, y: b.y, z: b.z, a: b.kind, b: 0 });   // scenery; or another game's shot, which only ends here
        else if (hit.ctl === 'net') { this.claims.push({ id: hit.id, kind: b.kind, by: b.owner }); hit.hitT = 0.09; this.emit('hit', hit); }   // their craft: their game judges the hit
        else this.strike(hit, b.kind, b.owner);
      } else { b.x += dx; b.y += dy; b.z += dz; b.life += dt; if (b.life > b.max) { b.dead = true; dead++; } }
    }
    if (dead) this.shots = shots.filter(b => !b.dead);
  }

  /** A shot from a locked gun bends toward where its target will be, as sharply as LOCK.turn allows. If the target is destroyed, or gets
      too far off the shot's line, the shot flies on straight. */
  follow(b, dt) {
    const e = this.byId(b.tgt); if (!e || !e.alive || e.away) { b.tgt = 0; return; }
    const v = Math.hypot(b.vx, b.vy, b.vz) || 1, ex = e.x - b.x, ey = e.y - b.y, ez = e.z - b.z, t = Math.hypot(ex, ey, ez) / v;
    let ax = ex + e.vx * t, ay = ey + e.vy * t, az = ez + e.vz * t; const al = Math.hypot(ax, ay, az) || 1; ax /= al; ay /= al; az /= al;
    const ux = b.vx / v, uy = b.vy / v, uz = b.vz / v, cos = ax * ux + ay * uy + az * uz;
    if (cos < Math.cos(LOCK.see)) { b.tgt = 0; return; }
    const ang = Math.acos(clamp(cos, -1, 1)), k = ang < 1e-4 ? 1 : Math.min(1, LOCK.turn * this.diff.assist * dt / ang);
    const nx = ux + (ax - ux) * k, ny = uy + (ay - uy) * k, nz = uz + (az - uz) * k, nl = Math.hypot(nx, ny, nz) || 1;
    b.vx = nx / nl * v; b.vy = ny / nl * v; b.vz = nz / nl * v;
  }

  /* ---------------- damage ---------------- */
  /** A shot has reached one of this game's own craft: a roll knocks it aside, or it does its damage. kind 0 is a player's bolt, 1 an
      enemy's orb. What it takes is decided here from the kind of shot, never taken from another game's word. */
  strike(s, kind, by) {
    if (!s.alive || s.away || s.ctl === 'net') return;
    const isP = s.kind === 'player'; if (isP && s.inv > 0) return;
    if (s.rollT > 0 && (kind === 1 || isP)) { this.emit('deflect', s); if (isP) s.score += 20; return; }   // a barrel roll knocks a shot aside
    if (!isP) this.damage(s, kind === 1 ? SHOT.orb.dmg : SHOT.bolt.dmg, by);
    else if (kind === 1) this.damage(s, SHOT.orb.dmg * this.diff.dmg, by);
    else this.damage(s, PVP.bolt, by, PVP.grace);
  }
  damage(s, d, by, grace = 0.55) {
    if (!s.alive || s.god) return;   // god: the craft that flies itself behind the title screen cannot be hurt
    if (s.kind === 'player') {
      if (s.inv > 0) return;
      s.inv = grace; s.regenT = 0; s.combo = 0; s.comboT = 0;   // a moment's grace after each hit, so one burst cannot empty the shield
      this.emit('hurt', s, d);
    } else { this.emit('hit', s); if (s.ai) s.ai.stung = true; }
    s.hp -= d; s.hitT = 0.09;
    if (s.hp <= 0) this.kill(s, by);
  }
  /** One of this game's own craft is destroyed. by: the craft that did it, which may be another player's. */
  kill(s, by) {
    const T = TYPES[s.kind]; s.alive = false; s.hp = 0; s.deadT = 2.6; this.release(s); this.dir.tokens.delete(s.id);
    this.emit('boom', s, T.r, T.ace ? 1 : 0);
    if (this.sharing) this.deaths.push({ id: s.id, kind: s.kind, by: by | 0, x: s.x, y: s.y, z: s.z });
    const k = by ? this.byId(by) : null;
    if (k && k.kind === 'player' && k.ctl !== 'net') this.credit(k, s);   // another player's kill is counted in their game, when it hears of this
    if (s.kind === 'player') { s.losses++; s.combo = 0; s.comboT = 0; return; }
    this.gone = true; this.dir.kills++;
    if (T.ace) { this.dir.ace = -1; this.dir.aceAt = this.dir.kills + 12; this.emit('acedown', s); }
    if (!this.ships.some(e => e.alive && e.team === s.team)) { this.dir.next = Math.min(this.dir.next, this.dir.t + this.rng.range(4, 7) * this.diff.gap); this.emit('clear', s); }
  }
  /** Count a kill for one of this game's players. Each inside eight seconds of the last raises the multiplier. what: the craft brought down. */
  credit(k, what) {
    const T = TYPES[what.kind]; k.combo = Math.min(8, k.combo + 1); k.comboT = 8; k.kills++;
    const pts = Math.round(T.score * k.combo * this.diff.score); k.score += pts; this.emit('kill', what, pts, k.combo);
  }
  respawn(s) {
    let x = s.x, z = s.z, yaw = s.yaw;
    if (this.pvp) {   // not on top of whoever won: some way off, facing back toward the fight
      const R = this.rng, a = R.range(Math.PI * 2), d = R.range(PVP.away[0], PVP.away[1]); x += Math.sin(a) * d; z += Math.cos(a) * d;
      const r = Math.hypot(x, z), lim = WORLD_R - 500; if (r > lim) { x *= lim / r; z *= lim / r; }
      yaw = Math.atan2(x - s.x, z - s.z);
    } else if (Math.hypot(x, z) > WORLD_R - 400) yaw = Math.atan2(x, z);
    let y = clamp(s.y, 130, 480), n = 0;
    while (n++ < 8 && this.world.collide(x, y, z, 14, null)) y += 45;
    this.place(s, x, y, z, yaw); s.alive = true; s.hp = s.max; s.inv = 3; s.regenT = 0; this.emit('respawn', s);
  }
  /** Two craft of opposite sides touching: both are knocked, the smaller comes off worse. Each game moves and hurts only its own
      craft: the other player's game sees the same touch and does the same for theirs. */
  rams() {
    const S = this.ships;
    for (let i = 0; i < S.length; i++) {
      const a = S[i]; if (!a.alive || a.away) continue;
      for (let j = i + 1; j < S.length; j++) {
        const b = S[j]; if (!b.alive || !a.alive || b.away || a.team === b.team) continue;
        const la = a.ctl !== 'net', lb = b.ctl !== 'net'; if (!la && !lb) continue;
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, rr = (TYPES[a.kind].r + TYPES[b.kind].r) * 0.85, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > rr * rr) continue;
        const d = Math.sqrt(d2) || 1, push = (rr - d) / 2;
        if (la) { a.x -= dx / d * push; a.y -= dy / d * push; a.z -= dz / d * push; }
        if (lb) { b.x += dx / d * push; b.y += dy / d * push; b.z += dz / d * push; }
        if ((la && a.bumpT > 0) || (lb && b.bumpT > 0)) continue;
        if (la) a.bumpT = 0.5; if (lb) b.bumpT = 0.5; this.emit('ram', la ? a : b);
        const hard = 18 * this.diff.dmg, da = a.kind === 'player' ? hard : TYPES[b.kind].ace ? 1 : 4, db = b.kind === 'player' ? hard : TYPES[a.kind].ace ? 1 : 4;
        if (la) this.damage(a, da, b.id); if (lb) this.damage(b, db, a.id);
      }
    }
  }

  /* ---------------- enemy pilots' shared rules ---------------- */
  nearestFoe(s, range) {
    let best = null, bd = range * range;
    for (const e of this.ships) { if (!e.alive || e.away || e.team === s.team) continue; const d = (e.x - s.x) ** 2 + (e.y - s.y) ** 2 + (e.z - s.z) ** 2; if (d < bd) { bd = d; best = e; } }
    return best;
  }
  /** May this pilot attack that target now? Only so many at once; the rest circle and wait. */
  token(s, tg) {
    let set = this.dir.tokens.get(tg.id); if (!set) { set = new Set(); this.dir.tokens.set(tg.id, set); }
    if (set.has(s.id)) return true; if (set.size < this.diff.attackers) { set.add(s.id); return true; } return false;
  }
  release(s) { for (const set of this.dir.tokens.values()) set.delete(s.id); }

  /* ---------------- the director ----------------
     Sends flights of enemies to wherever a player is, a few seconds apart, never more than the difficulty allows at once,
     and after enough of them have been shot down, an ace. With several players it picks one of them each time, and allows
     two more enemies in the air for each player beyond the first. */
  director(dt) {
    const D = this.dir; if (!D.on) return; D.t += dt; if (D.t < D.next) return;
    const ps = this.ships.filter(s => s.kind === 'player' && s.alive && !s.away && s.team === 0);
    if (!ps.length) { D.next = D.t + 2; return; }
    const p = ps.length > 1 ? ps[this.rng.int(ps.length)] : ps[0], cap = Math.min(14, this.diff.cap + 2 * (ps.length - 1));
    const foes = this.ships.reduce((n, s) => n + (s.alive && s.team === 1 ? 1 : 0), 0);
    if (foes >= cap) { D.next = D.t + 3; return; }
    if (D.kills >= D.aceAt && D.ace < 0) this.sendAce(p); else this.sendFlight(p, cap - foes);
    D.next = D.t + this.rng.range(15, 23) * this.diff.gap;
  }
  /** A clear spot `dist` away from the player, within about 75 degrees of where the player is heading, so they see what is coming. */
  spawnPoint(p, dist) {
    const R = this.rng, brg = headingOf(p) + R.range(-1.3, 1.3); let x = p.x - Math.sin(brg) * dist, z = p.z - Math.cos(brg) * dist;
    const r = Math.hypot(x, z), lim = WORLD_R - 500; if (r > lim) { x *= lim / r; z *= lim / r; }
    let y = clamp(p.y + R.range(-40, 160), 80, CEIL - 200), n = 0;
    while (n++ < 6 && this.world.collide(x, y, z, 40, null)) y += 60;
    return { x, y, z, yaw: Math.atan2(x - p.x, z - p.z) };   // facing the player
  }
  /** Where a player joining this flight should appear. Together: off the host's wing, heading the same way.
      In a duel: some way ahead of the host and facing them, so the fight opens with a head-on pass. */
  spawnNear(p, slot) {
    const h = headingOf(p), fx = -Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h);
    let x, z, yaw;
    if (this.pvp) { const side = (slot - 2) * 160; x = p.x + fx * 900 + rx * side; z = p.z + fz * 900 + rz * side; yaw = Math.atan2(x - p.x, z - p.z); }
    else { const k = Math.ceil(slot / 2), sd = (slot % 2 ? 1 : -1) * k * 34; x = p.x + rx * sd - fx * k * 22; z = p.z + rz * sd - fz * k * 22; yaw = h; }
    const r = Math.hypot(x, z), lim = WORLD_R - 500; if (r > lim) { x *= lim / r; z *= lim / r; }
    let y = clamp(p.y, 60, CEIL - 100), n = 0;
    while (n++ < 8 && this.world.collide(x, y, z, 14, null)) y += 45;
    return { x, y, z, yaw };
  }
  sendFlight(p, room) {
    const R = this.rng, D = this.dir, q = R.next(), kind = D.wave === 0 ? 'wedge' : q < 0.55 ? 'wedge' : q < 0.82 ? 'disc' : 'dart';
    const n = Math.max(1, Math.min(room, kind === 'disc' ? 4 + R.int(2) : 2 + Math.min(2, (D.wave / 2) | 0) + (R.chance(0.3) ? 1 : 0)));
    const o = this.spawnPoint(p, R.range(950, 1300)), fx = -Math.sin(o.yaw), fz = -Math.cos(o.yaw), rx = Math.cos(o.yaw), rz = -Math.sin(o.yaw);
    for (let i = 0; i < n; i++) {   // a V: the leader in front, the rest stepped back to either side
      const k = Math.ceil(i / 2), sd = (i % 2 ? 1 : -1) * k * 20, s = this.add(kind, 1, 'ai');
      this.place(s, o.x + rx * sd - fx * k * 16, o.y + k * 4, o.z + rz * sd - fz * k * 16, o.yaw);
      s.ai = newPilot(R, this.diff.skill + R.range(-0.15, 0.15) + Math.min(0.15, D.wave * 0.01));
      if (i === 0) this.emit('flight', s, n);
    }
    D.wave++;
  }
  sendAce(p) {
    const o = this.spawnPoint(p, 1400), s = this.add('bully', 1, 'ai');
    this.place(s, o.x, o.y + 40, o.z, o.yaw); s.ai = newPilot(this.rng, Math.min(1, this.diff.skill + 0.3)); this.dir.ace = s.id; this.emit('ace', s);
  }
  /** The compass point, in words, of a place as seen from a craft: which way to look for it. */
  compassFrom(p, x, z) { return COMPASS[((Math.round(Math.atan2(x - p.x, -(z - p.z)) / (Math.PI / 4)) % 8) + 8) % 8]; }
}

export { TICK };
