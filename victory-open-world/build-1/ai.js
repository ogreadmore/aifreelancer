/* Enemy pilots. A pilot does not move its craft: it works the same controls a player has (stick, fire, boost, brake, roll, turn about)
   and the flight model does the rest, so it can do nothing a player could not.

   A pilot is always in one of four moods:
     seek    close on the target, lead it, and fire short bursts when the nose is on;
     orbit   circle at a distance, waiting for a turn (only so many may attack one target at once, so a fight stays readable);
     evade   break hard away when shot or when the target is on its tail, sometimes with a roll, sometimes ending in a half loop;
     extend  after a pass, run straight on for a moment before coming back round. This is what gives the player an opening.
   Whatever the mood, a pilot pulls up from the ground, turns away from anything solid ahead, and stays inside the world. */

import { clamp, damp, wrapPi } from './util.js';
import { TYPES, SHOT, CEIL, WORLD_R } from './config.js';
import { forwardOf } from './flight.js';

export function newPilot(R, skill) {
  return {
    state: 'seek', tgt: -1, scan: R.range(0.3), skill: clamp(skill, 0.05, 1),
    nx: 0, ny: 0, wx: 0, wy: 0, wanderT: 0,        // the aim wanders a little: less with skill
    burst: 0, cool: R.range(0.6, 1.6), threat: 0, stung: false,   // stung: it has just been hit (set by the simulation)
    evT: 0, evX: 1, evY: 0.3, extT: 0, jink: 0, avoidT: 0, avoidX: 1,
    orbitDir: R.sign(), orbitH: R.range(-50, 90), token: false
  };
}

const F = { x: 0, y: 0, z: 0 }, G = { x: 0, y: 0, z: 0 }, S = { x: 0, y: 0, err: 0 };
/** Stick deflection that would point a craft at a place. */
function steer(s, tx, ty, tz, gain) {
  const dx = tx - s.x, dy = ty - s.y, dz = tz - s.z;
  const ey = wrapPi(Math.atan2(-dx, -dz) - s.yaw), ep = Math.atan2(dy, Math.hypot(dx, dz)) - s.pitch;
  S.x = clamp(-ey * gain, -1, 1); S.y = clamp(ep * gain, -1, 1); S.err = Math.hypot(ey * Math.cos(s.pitch), ep);
  return S;
}

export function think(sim, s, dt) {
  const a = s.ai, T = TYPES[s.kind], I = s.in, R = sim.rng, heavy = !!T.ace;
  if (a.cool > 0) a.cool -= dt;
  let wx = 0, wy = 0, boost = false, brake = false, fire = false;
  const stung = a.stung && R.chance(heavy ? 0.12 : 0.35 + 0.45 * a.skill);   // a hit makes most pilots break away; an ace shrugs most of them off
  s.aimOn = false; a.stung = false;

  a.scan -= dt; let tg = a.tgt >= 0 ? sim.byId(a.tgt) : null;
  if (!tg || !tg.alive || a.scan <= 0) { a.scan = 0.7; tg = sim.nearestFoe(s, 3000); a.tgt = tg ? tg.id : -1; }
  forwardOf(s, F);

  if (!tg) {
    // nobody to fight: circle where it is
    sim.release(s); wx = 0.22 * a.orbitDir; wy = clamp((240 - s.y) / 160 - s.pitch * 2, -0.5, 0.5);
  } else {
    const dx = tg.x - s.x, dy = tg.y - s.y, dz = tg.z - s.z, dist = Math.hypot(dx, dy, dz) || 1;
    const ahead = (dx * F.x + dy * F.y + dz * F.z) / dist;                          // 1: the target is dead ahead. -1: dead astern
    forwardOf(tg, G); const tgAims = -(dx * G.x + dy * G.y + dz * G.z) / dist;       // 1: the target's nose is pointing straight at this pilot

    if (a.state === 'seek' || a.state === 'orbit') {
      const mine = heavy || sim.token(s, tg);
      a.state = mine ? 'seek' : 'orbit';
      // shot at, or with the target sitting behind: after a moment's reaction, break away
      if (tgAims > 0.9 && ahead < 0.25 && dist < 320) a.threat += dt; else a.threat = Math.max(0, a.threat - dt * 2);
      if (stung || a.threat > 1.1 - 0.7 * a.skill) {
        a.state = 'evade'; a.threat = 0; a.evT = R.range(0.9, 1.7); a.evX = R.sign(); a.evY = R.range(-0.5, 0.9); a.burst = 0;
        if (R.chance(a.skill * 0.8)) I.roll = a.evX;
      }
    }

    if (a.state === 'seek') {
      // aim where the target will be when the shot arrives, plus a wandering error
      const t = dist / (SHOT.orb.speed + s.spd), k = 0.35 + 0.65 * a.skill;
      const lx = tg.x + tg.vx * t * k, ly = tg.y + tg.vy * t * k, lz = tg.z + tg.vz * t * k;
      a.wanderT -= dt; if (a.wanderT <= 0) { a.wanderT = R.range(0.3, 0.7); const w = (1 - a.skill) * 0.04 + 0.005; a.wx = R.range(-w, w); a.wy = R.range(-w, w); }   // at 200 units, a middling pilot's shots land within about 5 of where it means them
      a.nx = damp(a.nx, a.wx, 3, dt); a.ny = damp(a.ny, a.wy, 3, dt);
      const ex = lx - s.x, ey = ly - s.y, ez = lz - s.z, el = Math.hypot(ex, ey, ez) || 1, side = dist * a.nx, up = dist * a.ny;
      const ax = lx + Math.cos(s.yaw) * side, ay = ly + up, az = lz - Math.sin(s.yaw) * side;
      steer(s, ax, ay, az, 2.4); wx = S.x; wy = S.y;
      // a pilot cruises a little slower than the player, so it must boost to close a gap; near in, it brakes so as not to overshoot, or to turn tighter
      if (dist > 210 && ahead > 0.8) boost = true;
      else if ((dist < 110 && ahead > 0.6) || (a.skill > 0.45 && ahead < 0.35 && dist < 260)) brake = true;
      // fire in bursts while the nose is on
      if (a.burst > 0) { a.burst -= dt; fire = true; if (a.burst <= 0) a.cool = (1.7 - 0.9 * a.skill) * R.range(0.8, 1.3); }
      else if (a.cool <= 0 && S.err < 0.05 + 0.07 * (1 - a.skill) && dist < 340 && tg.inv <= 0) { a.burst = 0.3 + 0.5 * a.skill; fire = true; }
      if (fire && S.err < 0.16) { s.aimOn = true; const al = Math.hypot(ax - s.x, ay - s.y, az - s.z) || 1; s.aimX = (ax - s.x) / al; s.aimY = (ay - s.y) / al; s.aimZ = (az - s.z) / al; }
      if (dist < (s.kind === 'dart' ? 90 : 46) || (el < 60 && ahead < 0)) {   // too close, or gone past: run on, then come back
        a.state = 'extend'; a.extT = s.kind === 'dart' ? R.range(2.4, 3.4) : R.range(1.2, 2.3); a.jink = R.range(-0.25, 0.25); a.burst = 0;
      }
    } else if (a.state === 'orbit') {
      // hold a wide circle round the target until there is room to attack
      const h = Math.hypot(dx, dz) || 1, ox = -dx / h, oz = -dz / h, c = Math.cos(0.6 * a.orbitDir), sn = Math.sin(0.6 * a.orbitDir);
      steer(s, tg.x + (ox * c - oz * sn) * 430, clamp(tg.y + a.orbitH, 50, CEIL - 80), tg.z + (ox * sn + oz * c) * 430, 1.6); wx = S.x; wy = S.y;
      if (dist > 540) boost = true;
    } else if (a.state === 'evade') {
      a.evT -= dt; wx = a.evX; wy = a.evY; boost = true;
      if (a.evT <= 0) { a.state = 'seek'; if (R.chance(0.15 + 0.3 * a.skill) && ahead < 0) I.turn = true; }
    } else {   // extend
      a.extT -= dt; wx = a.jink; wy = clamp(0.12 - s.pitch, -0.5, 0.5); boost = true;
      if (a.extT <= 0) a.state = 'seek';
    }
  }

  // whatever the mood: mind the scenery, the ground, the ceiling and the edge of the world
  const look = s.spd * 0.9;
  if (a.avoidT <= 0 && sim.world.probe(s.x + F.x * look, s.y + F.y * look, s.z + F.z * look, T.r + 5)) { a.avoidT = 0.55; a.avoidX = R.sign(); }
  if (a.avoidT > 0) { a.avoidT -= dt; wx = a.avoidX * 0.85; wy = s.y > CEIL - 120 ? -0.6 : 1; fire = false; brake = false; }
  if (s.y < 30 && s.pitch < 0.15) wy = Math.max(wy, 0.9);
  if (s.y > CEIL - 70) wy = Math.min(wy, -0.5);
  if (Math.hypot(s.x, s.z) > WORLD_R - 350) wx = clamp(-wrapPi(Math.atan2(s.x, s.z) - s.yaw) * 2, -1, 1);

  const k = 5 + 9 * a.skill;   // a better pilot has quicker hands
  I.x = damp(I.x, wx, k, dt); I.y = damp(I.y, wy, k, dt); I.boost = boost; I.brake = brake && !boost; I.fire = fire;
}
