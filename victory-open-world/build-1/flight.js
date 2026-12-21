/* How a craft flies. One model serves the player, the enemy pilots and, later, other players: each has a set of controls (stick, fire,
   boost, brake, roll, turn about) and this file turns controls into motion. It knows nothing about who is holding the stick.

   The model is arcade, not simulation. The stick turns the craft left and right and pitches it up and down; the craft banks by itself in a
   turn and levels out when the stick is let go. It never stalls, and it cannot be flown upside down except in the two set manoeuvres:
   the barrel roll and the half loop that turns it about. */

import { clamp, damp, wrapPi, smooth, TAU } from './util.js';
import { TYPES, ROLL_T, ROLL_CD, UTURN_T, UTURN_CD, PITCH_MAX, CEIL, FLOOR, WORLD_R } from './config.js';

export function newShip(id, kind, team) {
  const T = TYPES[kind];
  return {
    id, kind, team, ctl: 'ai', alive: true,
    x: 0, y: 120, z: 0, yaw: 0, pitch: 0, roll: 0, bank: 0, spd: T.cruise, yr: 0, pr: 0, vx: 0, vy: 0, vz: 0,
    px: 0, py: 120, pz: 0, pyaw: 0, ppitch: 0, proll: 0,   // the pose one step ago, so the picture can be drawn between steps
    hp: T.hp, max: T.hp, inv: 0, hitT: 0, regenT: 0, bumpT: 0, deadT: 0, edge: false,
    rollT: 0, rollDir: 1, rollCd: 0, ut: 0, utP0: 0, utCd: 0, fireCd: 0, assist: 1,
    aimX: 0, aimY: 0, aimZ: 0, aimOn: false,              // an enemy pilot's chosen line of fire
    in: { x: 0, y: 0, fire: false, boost: false, brake: false, roll: 0, turn: false },
    score: 0, combo: 0, comboT: 0, kills: 0, losses: 0, ai: null
  };
}

/** The direction a craft's nose points. It holds for any pitch, including past the vertical during the half loop. */
export function forwardOf(s, out) {
  const cp = Math.cos(s.pitch); out.x = -Math.sin(s.yaw) * cp; out.y = Math.sin(s.pitch); out.z = -Math.cos(s.yaw) * cp; return out;
}
/** Set heading and pitch from a direction. */
function faceAlong(s, x, y, z) {
  const l = Math.hypot(x, y, z) || 1; s.pitch = clamp(Math.asin(clamp(y / l, -1, 1)), -PITCH_MAX, PITCH_MAX); s.yaw = Math.atan2(-x, -z);
}

const F = { x: 0, y: 0, z: 0 }, N = { nx: 0, ny: 0, nz: 0, depth: 0 };

/** Advance one craft by one step. emit(type, ship, detail) reports what happened (a roll began, it struck something). */
export function stepShip(s, world, dt, emit) {
  const T = TYPES[s.kind], I = s.in;
  s.px = s.x; s.py = s.y; s.pz = s.z; s.pyaw = s.yaw; s.ppitch = s.pitch; s.proll = s.roll;
  if (s.inv > 0) s.inv -= dt; if (s.hitT > 0) s.hitT -= dt; if (s.rollCd > 0) s.rollCd -= dt; if (s.utCd > 0) s.utCd -= dt;
  if (s.bumpT > 0) s.bumpT -= dt; if (s.fireCd > 0) s.fireCd -= dt; s.regenT += dt;

  // the two set manoeuvres: asked for once, then they run their course
  if (I.turn && s.ut <= 0 && s.utCd <= 0) { s.ut = UTURN_T; s.utP0 = s.pitch; s.utCd = UTURN_CD; s.rollT = 0; emit('uturn', s); }
  else if (I.roll && s.rollT <= 0 && s.rollCd <= 0 && s.ut <= 0) { s.rollT = ROLL_T; s.rollDir = I.roll > 0 ? 1 : -1; s.rollCd = ROLL_CD; emit('roll', s); }
  I.roll = 0; I.turn = false;

  // speed: a climb costs a little, a dive gives a little back
  const want = (I.boost ? T.boost : I.brake ? T.brake : T.cruise) * (1 - 0.16 * Math.sin(clamp(s.pitch, -PITCH_MAX, PITCH_MAX)));
  s.spd = damp(s.spd, want, I.brake ? 2.6 : 1.6, dt);

  let side = 0;
  if (s.ut > 0) {
    // the half loop: pull up and over until the craft points back the way it came, then roll upright
    s.ut -= dt; const u = 1 - Math.max(0, s.ut) / UTURN_T, e = u * u * (3 - 2 * u);
    s.pitch = s.utP0 + (Math.PI - s.utP0) * e; s.yr = 0; s.pr = 0; s.bank = damp(s.bank, 0, 8, dt);
    s.roll = s.bank + Math.PI * smooth(0.5, 1, u);
    if (s.ut <= 0) {
      // "inverted and facing back" and "upright and facing the other way" are the same pose: change to the second way of writing it,
      // for this step and the one before, so the drawing between them does not spin
      s.yaw = wrapPi(s.yaw + Math.PI); s.pitch = 0; s.roll = s.bank;
      s.pyaw = wrapPi(s.pyaw + Math.PI); s.ppitch = Math.PI - s.ppitch; s.proll -= Math.PI;
    }
  } else {
    const tm = T.turn * (I.brake ? 1.32 : I.boost ? 0.78 : 1);   // braking tightens the turn, boosting widens it
    s.yr = damp(s.yr, -clamp(I.x, -1, 1) * tm, 7, dt); s.pr = damp(s.pr, clamp(I.y, -1, 1) * T.pitch, 7, dt);
    s.yaw = wrapPi(s.yaw + s.yr * dt); s.pitch += s.pr * dt;
    if (Math.abs(I.y) < 0.04) s.pitch = damp(s.pitch, 0, 0.5, dt);   // hands off: ease back to level
    if (s.pitch > PITCH_MAX) { s.pitch = PITCH_MAX; if (s.pr > 0) s.pr = 0; } else if (s.pitch < -PITCH_MAX) { s.pitch = -PITCH_MAX; if (s.pr < 0) s.pr = 0; }
    s.bank = damp(s.bank, clamp(s.yr * 0.68, -1.1, 1.1), 6, dt);
    let extra = 0;
    if (s.rollT > 0) {
      s.rollT -= dt;
      if (s.rollT > 0) { const q = 1 - s.rollT / ROLL_T; extra = -s.rollDir * q * TAU; side = s.rollDir * 30 * Math.sin(Math.PI * q); }   // one full turn, sliding sideways as it goes
    }
    s.roll = s.bank + extra;
  }

  forwardOf(s, F);
  const rx = Math.cos(s.yaw), rz = -Math.sin(s.yaw);   // the craft's right-hand side, level with the horizon
  s.vx = F.x * s.spd + rx * side; s.vy = F.y * s.spd; s.vz = F.z * s.spd + rz * side;
  s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;

  // the ground is skimmed, not struck; the ceiling presses the nose down; the edge of the world turns the craft back
  if (s.y < FLOOR) { s.y = FLOOR; if (s.ut <= 0 && s.pitch < 0.06) { s.pitch = damp(s.pitch, 0.07, 14, dt); if (s.pr < 0) s.pr = 0; } }
  if (s.y > CEIL && s.ut <= 0) {   // the higher above the ceiling, the lower the nose is allowed: level a little way over it, then down
    const cap = Math.max(-0.2, (CEIL + 60 - s.y) / 150);
    if (s.pitch > cap) { s.pitch = damp(s.pitch, cap, 6, dt); if (s.pr > 0) s.pr = 0; }
  }
  const rr = Math.hypot(s.x, s.z);
  s.edge = rr > WORLD_R;
  if (s.edge && s.ut <= 0) s.yaw = wrapPi(s.yaw + wrapPi(Math.atan2(s.x, s.z) - s.yaw) * Math.min(1, dt * (0.7 + (rr - WORLD_R) / 220)));

  // anything solid: slide off it, lose some speed, and say so
  if (world.collide(s.x, s.y, s.z, T.r, N)) {
    s.x += N.nx * N.depth; s.y += N.ny * N.depth; s.z += N.nz * N.depth;
    forwardOf(s, F);
    const dn = F.x * N.nx + F.y * N.ny + F.z * N.nz;
    if (dn < 0) { F.x -= 1.5 * dn * N.nx; F.y -= 1.5 * dn * N.ny; F.z -= 1.5 * dn * N.nz; s.spd *= 0.72; s.yr = 0; s.pr = 0; }   // nose along the surface and a little away from it
    if (s.ut > 0) { s.ut = 0; s.roll = s.bank; }   // knocked out of a half loop: carry on from wherever the nose now points
    faceAlong(s, F.x, F.y, F.z);
    if (s.bumpT <= 0) { s.bumpT = 0.7; emit('bump', s); }
  }
}
