/* Flying together: how one player's game hears about another's.

   Every player's game runs its own simulation (see the note at the top of sim.js). This file carries the news between them:
     about thirty times a second each game says where its own craft are and what shots they have just fired;
     at once, and without fail, it says when one of its shots has hit someone else's craft, and when one of its own craft has fallen.
   The host's game also flies the enemy pilots and passes on what the director announces.

   Other players' craft are drawn a tenth of a second in the past. That way there is nearly always a later report to draw toward, and
   their flight looks smooth however unevenly the reports arrive. Their shots are released on the same delay, so they leave the craft
   where it is seen to be.

   Whatever arrives from another game is treated as untrusted: it is checked for shape, every number is checked and clamped, a game may
   only speak for craft in its own range of numbers, only the host may speak for the enemy, and how much a hit takes is never taken
   from the message. Nothing received is ever run as code or shown as HTML. This is robustness, not a referee: a friend who alters
   their own game can still cheat.

   How the messages travel is not decided here. A transport is any object with { id, open(onMessage), send(text, mustArrive), close() }.
   TabTransport joins windows of one browser on one computer; LoopHub joins games inside one page, for tests, with a delay and a loss
   rate to stand in for a real network. */

import { TYPES, DIFFS, KINDS, PILOTS, STORE, WORLD_R, CEIL } from './config.js';
import { clamp } from './util.js';

export const NET_VERSION = 1;
export const MAXP = PILOTS.length;
const SEND_EVERY = 2;      // steps between reports: thirty a second
const DELAY = 0.1;         // how far in the past other craft are drawn, in seconds
const EXTRAP = 0.25;       // with no later report, a craft carries straight on for this long, then holds
const LOST = 4;            // seconds of silence before a player is taken to have gone
const KEEP = 14, MAX_MSG = 8000, HELLO_EVERY = 0.5, HELLO_FOR = 6;
const ID_OK = /^[a-z0-9]{6,24}$/;
const F_ALIVE = 1, F_BOOST = 2, F_BRAKE = 4, F_INV = 8, F_ROLL = 16, F_LOOP = 32, F_HIT = 64, F_AWAY = 128, F_SEEK = 256;
const TOLD = ['flight', 'ace', 'clear'];   // what the director announces, passed on to everyone. Add to the end only.

const num = v => typeof v === 'number' && v - v === 0;   // a real, finite number
const r = Math.round;

/* ---------------- a little rotation maths ----------------
   A craft's attitude is three angles (heading, pitch, roll, applied in that order). Angles cannot be blended safely: half way
   through the turn-about, for one, the same attitude is written two different ways. So reports are turned into quaternions,
   blended as those, and turned back. */
function quatOf(pitch, yaw, roll, o) {
  const c1 = Math.cos(pitch / 2), c2 = Math.cos(yaw / 2), c3 = Math.cos(roll / 2), s1 = Math.sin(pitch / 2), s2 = Math.sin(yaw / 2), s3 = Math.sin(roll / 2);
  o[0] = s1 * c2 * c3 + c1 * s2 * s3; o[1] = c1 * s2 * c3 - s1 * c2 * s3; o[2] = c1 * c2 * s3 - s1 * s2 * c3; o[3] = c1 * c2 * c3 + s1 * s2 * s3; return o;
}
function slerp(a, b, t, o) {
  let bx = b[0], by = b[1], bz = b[2], bw = b[3], cos = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw;
  if (cos < 0) { cos = -cos; bx = -bx; by = -by; bz = -bz; bw = -bw; }   // the short way round
  let ka = 1 - t, kb = t;
  if (cos < 0.9995) { const th = Math.acos(cos), sn = Math.sin(th); ka = Math.sin((1 - t) * th) / sn; kb = Math.sin(t * th) / sn; }
  o[0] = a[0] * ka + bx * kb; o[1] = a[1] * ka + by * kb; o[2] = a[2] * ka + bz * kb; o[3] = a[3] * ka + bw * kb;
  const l = Math.hypot(o[0], o[1], o[2], o[3]) || 1; o[0] /= l; o[1] /= l; o[2] /= l; o[3] /= l; return o;
}
/** Sets a craft's pitch, yaw and roll from a quaternion. */
function anglesOf(q, s) {
  const x = q[0], y = q[1], z = q[2], w = q[3], m23 = 2 * (y * z - x * w);
  s.pitch = Math.asin(-clamp(m23, -1, 1));
  if (Math.abs(m23) < 0.9999999) { s.yaw = Math.atan2(2 * (x * z + y * w), 1 - 2 * (x * x + y * y)); s.roll = Math.atan2(2 * (x * y + z * w), 1 - 2 * (x * x + z * z)); }
  else { s.yaw = Math.atan2(-2 * (x * z - y * w), 1 - 2 * (y * y + z * z)); s.roll = 0; }
}
const QT = [0, 0, 0, 1];

/* ---------------- transports ---------------- */
function randomText(n, alphabet) {
  const a = new Uint32Array(n); let s = '';
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(a); else for (let i = 0; i < n; i++) a[i] = Math.random() * 4294967296;
  for (let i = 0; i < n; i++) s += alphabet[a[i] % alphabet.length];
  return s;
}
export const randomId = () => randomText(10, 'abcdefghijklmnopqrstuvwxyz0123456789');
/** A room code that is easy to read out: no letters or digits that are mistaken for one another. */
export const roomCode = () => randomText(5, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789');
export const cleanCode = t => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

/** Joins the windows of one browser on one computer. Good for trying things out; players on different devices need another transport. */
export class TabTransport {
  constructor(code) { this.id = randomId(); this.name = STORE + 'room.' + cleanCode(code); this.ch = null; }
  static get works() { return typeof BroadcastChannel !== 'undefined' && typeof location !== 'undefined' && location.origin !== 'null'; }
  open(onMessage) {
    this.ch = new BroadcastChannel(this.name);
    this.ch.onmessage = e => { const d = e.data; if (d && typeof d.f === 'string' && typeof d.d === 'string') onMessage(d.f, d.d); };
  }
  send(text) { if (this.ch) try { this.ch.postMessage({ f: this.id, d: text }); } catch (e) {} }
  close() { if (this.ch) { this.ch.close(); this.ch = null; } }
}

/** For tests: any number of games joined inside one page. Messages take `lag` seconds (give or take `jitter`) and, unless they were
    marked as having to arrive, are lost `loss` of the time. Nothing moves until pump(now) is called. */
export class LoopHub {
  constructor(o = {}) { this.lag = o.lag || 0; this.jitter = o.jitter || 0; this.loss = o.loss || 0; this.ends = []; this.q = []; this.seed = 12345; this.now = 0; this.sent = 0; this.bytes = 0; }
  rnd() { this.seed = (Math.imul(this.seed, 1103515245) + 12345) | 0; return ((this.seed >>> 8) & 0xffff) / 65536; }
  end() {
    const hub = this, e = {
      id: randomId(), on: null, cut: false,
      open(f) { this.on = f; },
      send(text, mustArrive) {
        if (this.cut) return; hub.sent++; hub.bytes += text.length;
        // messages that must arrive take exactly `lag`, so they keep their order, as a real reliable channel would; the rest wander
        for (const o of hub.ends) { if (o === this || !o.on) continue; if (!mustArrive && hub.rnd() < hub.loss) continue; hub.q.push({ at: hub.now + hub.lag + (mustArrive ? 0 : (hub.rnd() * 2 - 1) * hub.jitter), to: o, from: this.id, text }); }
      },
      close() { this.on = null; hub.ends = hub.ends.filter(o => o !== this); }
    };
    this.ends.push(e); return e;
  }
  pump(now) {
    this.now = now; if (!this.q.length) return;
    const due = this.q.filter(m => m.at <= now); if (!due.length) return;
    this.q = this.q.filter(m => m.at > now);
    due.sort((a, b) => a.at - b.at);
    for (const m of due) if (m.to.on && !m.to.cut) m.to.on(m.from, m.text);
  }
}

/* ---------------- the game's end of it ---------------- */
export class Net {
  /** hooks, all optional:
        joined({ slot, mode, diff, spawn })   this game has been let into a room and should begin flying
        ended(why)                            it is over: 'nobody' (no room answered), 'full', 'version', 'host' (the host has gone)
        feed(what, slotA, slotB)              news for the players: 'join', 'left', 'lost', 'down' (A brought down by B; B is -1 for an enemy, -2 for the scenery)
        roster()                              who is in the room has changed
        clock()                               seconds, steadily increasing; a test supplies its own */
  constructor(sim, hooks) {
    this.sim = sim; this.h = hooks || {}; this.clock = this.h.clock || (() => performance.now() / 1000);
    this.tr = null; this.role = ''; this.on = false; this.slot = 0; this.mode = 'coop'; this.code = ''; this.hostId = '';
    this.peers = new Map(); this.n = 0; this.t0 = 0; this.helloT = 0; this.lastPre = 0; this.dropped = false;
    this.hits = []; this.kills = []; this.told = []; this._seen = new Set();
  }

  /* ---- joining and leaving ---- */
  /** Open a room. mode: 'coop' (together against enemy flights) or 'duel' (against each other). The caller begins the flight itself. */
  host(tr, mode, code) {
    this.leave(); this.tr = tr; this.role = 'host'; this.on = true; this.slot = 0; this.mode = mode === 'duel' ? 'duel' : 'coop'; this.code = code || ''; this.hostId = tr.id;
    tr.open((from, text) => this.recv(from, text)); this.changed();
  }
  /** Look for a room. Nothing more happens until the host answers (hooks.joined) or nobody does (hooks.ended). */
  join(tr, code) {
    this.leave(); this.tr = tr; this.role = 'join'; this.on = false; this.code = code || ''; this.t0 = this.clock(); this.helloT = -Infinity;
    tr.open((from, text) => this.recv(from, text)); this.hello();
  }
  rejoin() {
    for (const P of this.peers.values()) for (const s of P.ships.values()) this.sim.remove(s);
    this.peers.clear(); this.on = false; this.hits.length = 0; this.kills.length = 0; this.told.length = 0; this.t0 = this.clock(); this.helloT = -Infinity; this.hello();
  }
  /** The simulation has been started afresh (a flight has begun): the pictures of other players' craft are built again from their next reports. */
  resync() { for (const P of this.peers.values()) { for (const s of P.ships.values()) this.sim.remove(s); P.ships.clear(); P.shotQ.length = 0; } this.hits.length = 0; this.kills.length = 0; }
  get busy() { return this.role === 'join' && !this.on; }
  hello() { const now = this.clock(); if (now - this.helloT < HELLO_EVERY) return; this.helloT = now; this.send(['hi', NET_VERSION], true); }
  /** Leave the room, saying so. Safe to call at any time. */
  leave() {
    if (this.tr) { if (this.on) this.send(['bye'], true); this.tr.close(); }
    for (const P of this.peers.values()) for (const s of P.ships.values()) this.sim.remove(s);
    this.peers.clear(); this.tr = null; this.role = ''; this.on = false; this.dropped = false; this.hits.length = 0; this.kills.length = 0; this.told.length = 0; this.n = 0;
  }
  end(why) { this.leave(); if (this.h.ended) this.h.ended(why); }
  changed() { if (this.h.roster) this.h.roster(); }
  feed(what, a, b) { if (this.h.feed) this.h.feed(what, a, b); }
  send(m, mustArrive) { if (this.tr) this.tr.send(JSON.stringify(m), !!mustArrive); }
  teamOf(slot) { return this.mode === 'duel' ? 10 + slot : 0; }
  /** Which player a craft's number belongs to; -1 for an enemy pilot, -2 for none (the scenery). */
  pilotOf(id) { return !id ? -2 : id % 1000 === 1 ? (id / 1000) | 0 : -1; }
  peer(id, slot) {
    const P = { id, slot, off: null, lastT: -Infinity, heard: this.clock(), ships: new Map(), graves: new Map(), shotQ: [], score: 0, kills: 0, losses: 0, quota: 150, hitQuota: 40, quotaT: this.clock() };
    this.peers.set(id, P); return P;
  }
  drop(P, why) {
    for (const s of P.ships.values()) this.sim.remove(s);
    this.peers.delete(P.id);
    if (this.role === 'join' && P.id === this.hostId) { this.end('host'); return; }
    this.feed(why, P.slot); if (this.role === 'host') this.tellRoster(); this.changed();
  }
  tellRoster() { const L = [[this.tr.id, 0]]; for (const P of this.peers.values()) L.push([P.id, P.slot]); this.send(['ros', L], true); }
  /** Everyone in the room, in order, for the scoreboard. */
  list() {
    const p = this.sim.player, L = [{ slot: this.slot, me: true, score: p ? Math.floor(p.score) : 0, kills: p ? p.kills : 0, losses: p ? p.losses : 0 }];
    for (const P of this.peers.values()) L.push({ slot: P.slot, me: false, score: P.score, kills: P.kills, losses: P.losses });
    return L.sort((a, b) => a.slot - b.slot);
  }

  /* ---- what arrives ---- */
  recv(from, text) {
    if (!this.tr || typeof text !== 'string' || text.length > MAX_MSG || typeof from !== 'string' || !ID_OK.test(from) || from === this.tr.id) return;
    let m; try { m = JSON.parse(text); } catch (e) { return; }
    if (!Array.isArray(m) || typeof m[0] !== 'string') return;
    try { this.take(from, m); } catch (e) { /* a message this game cannot make sense of is dropped; it must never stop the game */ }
  }
  take(from, m) {
    const now = this.clock(), P = this.peers.get(from);
    if (P) {   // nobody may flood the game: so many messages a second, and so many claimed hits
      const dt = now - P.quotaT; P.quotaT = now; P.quota = Math.min(150, P.quota + dt * 150); P.hitQuota = Math.min(40, P.hitQuota + dt * 40);
      if (P.quota < 1) return; P.quota--;
    }
    switch (m[0]) {
      case 'hi': if (this.role === 'host') this.onHello(from, m); break;
      case 'wel': if (this.busy && m[2] === this.tr.id) this.onWelcome(from, m); break;
      case 'no': if (this.busy && m[1] === this.tr.id) this.end(m[2] === 'full' ? 'full' : 'version'); break;
      case 'ros': if (this.on && this.role === 'join' && from === this.hostId) this.onRoster(m); break;
      case 'bye': if (P) this.drop(P, 'left'); break;
      case 's': if (this.on && P) this.onState(P, m, now); break;
      case 'h': if (this.on && P) this.onHit(P, m); break;
      case 'k': if (this.on && P) this.onKill(P, m, now); break;
      case 'e': if (this.on && P && this.role === 'join' && from === this.hostId) this.onTold(m); break;
    }
  }
  onHello(from, m) {
    if (m[1] !== NET_VERSION) { this.send(['no', from, 'version'], true); return; }
    let P = this.peers.get(from);
    if (!P) {
      let slot = -1; for (let i = 1; i < MAXP && slot < 0; i++) { let used = false; for (const Q of this.peers.values()) if (Q.slot === i) used = true; if (!used) slot = i; }
      if (slot < 0) { this.send(['no', from, 'full'], true); return; }
      P = this.peer(from, slot); this.feed('join', slot); this.changed();
    }
    const sp = this.sim.spawnNear(this.sim.player, P.slot);
    this.send(['wel', NET_VERSION, from, P.slot, this.mode, this.sim.diffKey, r(sp.x * 10), r(sp.y * 10), r(sp.z * 10), r(sp.yaw * 1000)], true);
    this.tellRoster();
  }
  onWelcome(from, m) {
    const slot = m[3], mode = m[4], diff = m[5];
    if (m[1] !== NET_VERSION || !Number.isInteger(slot) || slot < 1 || slot >= MAXP || (mode !== 'coop' && mode !== 'duel') || typeof diff !== 'string' || !Object.prototype.hasOwnProperty.call(DIFFS, diff)) return;
    for (let i = 6; i < 10; i++) if (!num(m[i])) return;
    this.hostId = from; this.slot = slot; this.mode = mode; this.on = true; this.n = 0; this.peer(from, 0);
    const spawn = { x: clamp(m[6] / 10, -WORLD_R, WORLD_R), y: clamp(m[7] / 10, 20, CEIL), z: clamp(m[8] / 10, -WORLD_R, WORLD_R), yaw: clamp(m[9] / 1000, -7, 7) };
    if (this.h.joined) this.h.joined({ slot, mode, diff, spawn });
    this.changed();
  }
  onRoster(m) {
    const L = m[1]; if (!Array.isArray(L) || L.length > MAXP) return;
    const want = new Map(), slots = new Set();
    for (const e of L) {
      if (!Array.isArray(e) || typeof e[0] !== 'string' || !ID_OK.test(e[0]) || !Number.isInteger(e[1]) || e[1] < 0 || e[1] >= MAXP || slots.has(e[1]) || want.has(e[0])) return;
      if ((e[0] === this.hostId) !== (e[1] === 0)) return;   // the host is player 0 and nobody else is
      want.set(e[0], e[1]); slots.add(e[1]);
    }
    if (!want.has(this.hostId)) return;
    if (!want.has(this.tr.id)) { this.dropped = true; return; }   // the host gave this game up for lost (its window was hidden a while): pre() asks to be let back in, once this game is running again
    if (want.get(this.tr.id) !== this.slot) return;
    for (const P of [...this.peers.values()]) if (want.get(P.id) !== P.slot) this.drop(P, 'left');
    for (const [id, slot] of want) if (id !== this.tr.id && !this.peers.has(id)) { this.peer(id, slot); this.feed('join', slot); }
    this.changed();
  }
  /** ['s', time, [score, kills, losses], [craft...], [shots...]]: where this player's craft are, and what they have just fired. */
  onState(P, m, now) {
    if (!num(m[1])) return; const t = m[1] / 1000; if (t <= P.lastT) return;
    const d = now - t;
    if (P.off === null || Math.abs(d - P.off) > 0.4) {   // their first word, or their clock has jumped (their window slept): start the picture afresh
      P.off = d; P.shotQ.length = 0; for (const s of P.ships.values()) s.net.buf.length = 0;
    } else if (d < P.off) P.off = d; else P.off += (d - P.off) * 0.02;
    P.lastT = t; P.heard = now;
    const me = m[2];
    if (Array.isArray(me) && num(me[0]) && num(me[1]) && num(me[2])) { P.score = clamp(me[0] | 0, 0, 99999999); P.kills = clamp(me[1] | 0, 0, 99999); P.losses = clamp(me[2] | 0, 0, 99999); }
    const L = m[3], seen = this._seen; seen.clear(); if (!Array.isArray(L) || L.length > 40) return;
    for (const a of L) {
      if (!Array.isArray(a) || a.length < 11) continue;
      let ok = true; for (let i = 0; i < 11; i++) if (!num(a[i])) { ok = false; break; } if (!ok) continue;
      const id = a[0] | 0, kind = KINDS[a[1] | 0]; if (!kind || a[1] < 0 || id <= 0 || ((id / 1000) | 0) !== P.slot) continue;   // a game speaks only for craft in its own range
      const isP = kind === 'player'; if (isP ? id !== P.slot * 1000 + 1 : P.slot !== 0 || id % 1000 < 2) continue;                 // one craft each; only the host flies the enemy
      if (P.graves.has(id)) continue;
      let s = P.ships.get(id);
      if (!s) { if (P.ships.size >= 40) continue; s = this.sim.addRemote(id, kind, isP ? this.teamOf(P.slot) : 1, P.slot); s.alive = false; s.net = { buf: [], killT: -Infinity, fl: 0, shown: false, fireN: -1, missT: 0 }; P.ships.set(id, s); }
      else if (s.kind !== kind) continue;
      seen.add(id); s.net.missT = 0;
      const b = s.net.buf;
      b.push({
        t, x: clamp(a[2] / 10, -WORLD_R - 600, WORLD_R + 600), y: clamp(a[3] / 10, 0, CEIL + 400), z: clamp(a[4] / 10, -WORLD_R - 600, WORLD_R + 600),
        q: quatOf(clamp(a[5] / 1000, -7, 7), clamp(a[6] / 1000, -7, 7), clamp(a[7] / 1000, -14, 14), [0, 0, 0, 1]),
        hp: clamp(a[8], 0, TYPES[kind].hp), fl: a[9] | 0, aux: a[10] | 0
      });
      if (b.length > KEEP) b.shift();
    }
    // An enemy the host no longer lists is gone. It is kept for half a second all the same (pre() clears it away after that):
    // the word that it was shot down travels separately and may arrive just after this report, and its picture is wanted for the explosion.
    for (const [id, s] of P.ships) if (!seen.has(id) && s.kind !== 'player' && !s.net.missT) s.net.missT = now;
    const Q = m[4]; if (!Array.isArray(Q)) return;
    for (let i = 0; i < Q.length && i < 24; i++) {
      const a = Q[i]; if (!Array.isArray(a) || a.length < 8) continue;
      let ok = true; for (let j = 0; j < 8; j++) if (!num(a[j])) { ok = false; break; } if (!ok) continue;
      const owner = a[0] | 0, kind = a[1] === 1 ? 1 : 0, s = P.ships.get(owner); if (!s || (kind === 1) === (s.kind === 'player')) continue;   // players fire bolts, enemy pilots fire orbs
      if (P.shotQ.length >= 96) P.shotQ.shift();
      P.shotQ.push({ t, owner, kind, x: clamp(a[2] / 10, -WORLD_R - 600, WORLD_R + 600), y: clamp(a[3] / 10, 0, CEIL + 400), z: clamp(a[4] / 10, -WORLD_R - 600, WORLD_R + 600), vx: clamp(a[5], -700, 700), vy: clamp(a[6], -700, 700), vz: clamp(a[7], -700, 700) });
    }
  }
  /** ['h', craft, kind of shot, by]: "my shot has hit your craft". Only its owner acts on it, and decides what it does. */
  onHit(P, m) {
    if (!num(m[1]) || !num(m[2]) || !num(m[3])) return; if (P.hitQuota < 1) return; P.hitQuota--;
    const id = m[1] | 0, kind = m[2] === 1 ? 1 : 0, by = m[3] | 0;
    if (((by / 1000) | 0) !== P.slot || ((id / 1000) | 0) !== this.slot) return;
    if (kind === 1 && (P.slot !== 0 || by % 1000 < 2)) return;   // orbs are the enemy pilots', and those are the host's
    if (kind === 0 && by % 1000 !== 1) return;                   // bolts are a player's
    if (this.hits.length < 64) this.hits.push({ id, kind, by });
  }
  /** ['k', craft, kind, by, x, y, z, time]: "this craft of mine has been destroyed", and who did it. */
  onKill(P, m, now) {
    for (let i = 1; i < 8; i++) if (!num(m[i])) return;
    const id = m[1] | 0, kind = KINDS[m[2] | 0]; if (!kind || m[2] < 0 || id <= 0 || ((id / 1000) | 0) !== P.slot) return;
    const isP = kind === 'player'; if (isP ? id !== P.slot * 1000 + 1 : P.slot !== 0 || id % 1000 < 2) return;
    if (this.kills.length < 64) this.kills.push({ P, id, kind, by: m[3] | 0, x: clamp(m[4] / 10, -WORLD_R - 600, WORLD_R + 600), y: clamp(m[5] / 10, 0, CEIL + 400), z: clamp(m[6] / 10, -WORLD_R - 600, WORLD_R + 600), t: m[7] / 1000, at: now });
  }
  /** ['e', which, craft, kind, x, y, z, a]: something the host's director announced. */
  onTold(m) {
    for (let i = 1; i < 8; i++) if (!num(m[i])) return;
    const type = TOLD[m[1] | 0], kind = KINDS[m[3] | 0]; if (!type || m[1] < 0 || !kind || m[3] < 0) return;
    if (this.told.length < 16) this.told.push({ type, id: m[2] | 0, kind, x: clamp(m[4] / 10, -WORLD_R - 600, WORLD_R + 600), y: clamp(m[5] / 10, 0, CEIL + 400), z: clamp(m[6] / 10, -WORLD_R - 600, WORLD_R + 600), a: clamp(m[7] | 0, 0, 99), b: 0 });
  }

  /* ---- once a step, before the simulation moves: put everyone else's craft where they now are ---- */
  pre(dt) {
    if (!this.tr) return;
    if (this.dropped) { this.dropped = false; if (this.on && this.role === 'join') this.rejoin(); }
    if (this.busy) { if (this.clock() - this.t0 > HELLO_FOR) this.end('nobody'); else this.hello(); return; }
    const sim = this.sim, now = this.clock(), me = sim.player;
    if (now - this.lastPre > 1.5) for (const P of this.peers.values()) P.heard = now;   // this game was itself asleep: give the others a fresh hearing before calling them lost
    this.lastPre = now;
    for (const k of this.kills) {
      const P = k.P, T = TYPES[k.kind]; if (this.peers.get(P.id) !== P) continue;
      const s = P.ships.get(k.id);
      if (s) {
        if (s.alive) { s.x = s.px = k.x; s.y = s.py = k.y; s.z = s.pz = k.z; s.alive = false; s.hp = 0; sim.emit('boom', s, T.r, T.ace ? 1 : 0); }
        if (k.kind === 'player') s.net.killT = k.t; else { sim.remove(s); P.ships.delete(k.id); }
      } else sim.events.push({ type: 'boom', id: k.id, kind: k.kind, x: k.x, y: k.y, z: k.z, a: T.r, b: T.ace ? 1 : 0 });   // not in this game's picture, but the explosion is real
      if (k.kind !== 'player') P.graves.set(k.id, k.at);   // a late report must not bring it back
      if (me && k.by === me.id) sim.credit(me, k);          // it was this player's kill: their game says so
      if (k.kind === 'player') this.feed('down', P.slot, this.pilotOf(k.by));
    }
    this.kills.length = 0;
    for (const h of this.hits) {   // only a craft of the other side can have hit one of ours, whatever the message claims
      const s = sim.byId(h.id), k = sim.byId(h.by); if (s && k && s.ctl !== 'net' && k.ctl === 'net' && k.team !== s.team) sim.strike(s, h.kind, h.by);
    }
    this.hits.length = 0;
    for (const ev of this.told) sim.events.push(ev);
    this.told.length = 0;
    for (const P of [...this.peers.values()]) {
      if (now - P.heard > LOST) { this.drop(P, 'lost'); if (!this.tr) return; continue; }
      if (P.off === null) continue;
      const pt = now - P.off - DELAY;   // the moment of theirs that is shown now
      for (const [id, s] of P.ships) { if (s.net.missT && now - s.net.missT > 0.5) { sim.remove(s); P.ships.delete(id); } else this.pose(s, pt, dt); }
      while (P.shotQ.length && P.shotQ[0].t <= pt) {
        const q = P.shotQ.shift(), o = P.ships.get(q.owner); if (!o || !o.alive || o.away) continue;
        sim.ghost(q); if (o.net.fireN !== this.n) { o.net.fireN = this.n; sim.emit('fire', o); }   // one report of gunfire a step for each craft, however many shots are in its volley
      }
      if (P.graves.size) for (const [id, at] of P.graves) if (now - at > 8) P.graves.delete(id);
    }
  }
  /** Set one of another game's craft to where it was at their moment pt. */
  pose(s, pt, dt) {
    const N = s.net, b = N.buf; if (!b.length) return;
    while (b.length > 2 && b[1].t <= pt) b.shift();
    const a = b[0], c = b.length > 1 ? b[1] : null, sim = this.sim;
    let x = a.x, y = a.y, z = a.z, q = a.q, vx = 0, vy = 0, vz = 0, cur = a, snap = !N.shown;
    if (c && pt >= a.t) {
      const span = Math.max(1e-3, c.t - a.t), u = (pt - a.t) / span;
      if (u >= 1) cur = c;
      if (Math.abs(c.x - a.x) + Math.abs(c.y - a.y) + Math.abs(c.z - a.z) > 240) { if (u >= 1) { x = c.x; y = c.y; z = c.z; q = c.q; snap = true; } }   // re-placed (it came back somewhere else): no gliding across the map
      else {
        vx = (c.x - a.x) / span; vy = (c.y - a.y) / span; vz = (c.z - a.z) / span;
        const ue = Math.min(u, 1 + EXTRAP / span);
        x = a.x + (c.x - a.x) * ue; y = a.y + (c.y - a.y) * ue; z = a.z + (c.z - a.z) * ue; q = slerp(a.q, c.q, Math.min(u, 1), QT);
      }
    }
    const fl = cur.fl, was = s.alive, alive = !!(fl & F_ALIVE) && cur.t > N.killT;
    if (alive && !was) snap = true;
    s.px = s.x; s.py = s.y; s.pz = s.z; s.ppitch = s.pitch; s.pyaw = s.yaw; s.proll = s.roll;
    s.x = x; s.y = y; s.z = z; anglesOf(q, s);
    if (snap) { s.px = x; s.py = y; s.pz = z; s.ppitch = s.pitch; s.pyaw = s.yaw; s.proll = s.roll; N.shown = true; }
    s.vx = vx; s.vy = vy; s.vz = vz; s.spd = Math.hypot(vx, vy, vz) || TYPES[s.kind].cruise;
    s.hp = cur.hp; s.away = !!(fl & F_AWAY); s.inv = fl & F_INV ? 0.2 : 0; s.in.boost = !!(fl & F_BOOST); s.in.brake = !!(fl & F_BRAKE);
    const roll = !!(fl & F_ROLL), loop = !!(fl & F_LOOP);
    if (alive && !s.away) { if (roll && !(N.fl & F_ROLL)) sim.emit('roll', s); if (loop && !(N.fl & F_LOOP)) sim.emit('uturn', s); }
    s.rollT = roll ? 0.1 : 0; s.ut = loop ? 0.1 : 0;
    if (fl & F_HIT) s.hitT = 0.09; else if (s.hitT > 0) s.hitT -= dt;
    s.hot = !!(fl & F_SEEK) && !!sim.player && cur.aux === sim.player.id;
    if (was && !alive) { const T = TYPES[s.kind]; sim.emit('boom', s, T.r, T.ace ? 1 : 0); }   // its fall was not announced (the word was lost): the report says it all the same
    s.alive = alive; N.fl = fl;
  }

  /* ---- once a step, after the simulation has moved: tell the others ---- */
  post() {
    if (!this.on) return;
    const sim = this.sim, tms = r(this.clock() * 1000);
    for (const c of sim.claims) this.send(['h', c.id, c.kind, c.by], true);
    sim.claims.length = 0;
    for (const d of sim.deaths) {
      this.send(['k', d.id, KINDS.indexOf(d.kind), d.by, r(d.x * 10), r(d.y * 10), r(d.z * 10), tms], true);
      if (d.kind === 'player') this.feed('down', this.slot, this.pilotOf(d.by));
    }
    sim.deaths.length = 0;
    if (this.role === 'host') for (const ev of sim.events) { const i = TOLD.indexOf(ev.type); if (i >= 0) this.send(['e', i, ev.id, KINDS.indexOf(ev.kind), r(ev.x * 10), r(ev.y * 10), r(ev.z * 10), ev.a | 0], true); }
    if (++this.n % SEND_EVERY === 0) this.report(tms);
    if (this.role === 'host' && this.n % 120 === 0) this.tellRoster();   // repeated now and then, so a game that was dropped while its window slept finds out and asks back in
  }
  /** Say where this game's own craft are, now. Also called when the window is about to be hidden, so the others hear "standing down". */
  report(tms) {
    if (!this.on) return;
    const sim = this.sim, L = [], Q = [], p = sim.player; if (tms === undefined) tms = r(this.clock() * 1000);
    for (const s of sim.ships) {
      if (s.ctl === 'net') continue;
      let fl = 0, aux = 0;
      if (s.alive) fl |= F_ALIVE; if (s.in.boost) fl |= F_BOOST; if (s.in.brake) fl |= F_BRAKE; if (s.inv > 0 || s.god) fl |= F_INV;
      if (s.rollT > 0) fl |= F_ROLL; if (s.ut > 0) fl |= F_LOOP; if (s.hitT > 0) fl |= F_HIT; if (s.away) fl |= F_AWAY;
      if (s.ai) { if (s.ai.state === 'seek') fl |= F_SEEK; aux = s.ai.tgt; }
      L.push([s.id, KINDS.indexOf(s.kind), r(s.x * 10), r(s.y * 10), r(s.z * 10), r(s.pitch * 1000), r(s.yaw * 1000), r(s.roll * 1000), r(s.hp), fl, aux]);
    }
    for (const b of sim.fresh) if (!b.dead && Q.length < 24) Q.push([b.owner, b.kind, r(b.x * 10), r(b.y * 10), r(b.z * 10), r(b.vx), r(b.vy), r(b.vz)]);
    sim.fresh.length = 0;
    this.send(['s', tms, [p ? Math.floor(p.score) : 0, p ? p.kills : 0, p ? p.losses : 0], L, Q], false);
  }
}
