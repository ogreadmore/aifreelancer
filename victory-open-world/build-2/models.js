/* Shapes, materials and aircraft, in the original game's manner: everything is cut from a few flat geometries and a small palette.
   This file needs Three.js (the global THREE, loaded by index.html before any module runs). */

import { C, PILOTS } from './config.js';

const T = window.THREE, TAU = Math.PI * 2;

function triGeo() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0, 1, 0, -0.87, -0.5, 0, 0.87, -0.5, 0], 3)); g.computeVertexNormals(); return g; }
function crescentGeo() { const s = new T.Shape(); s.absarc(0, 0, 1, -Math.PI / 2, Math.PI / 2, false); s.absarc(-0.6, 0, 1.166, 1.03, -1.03, true); return new T.ShapeGeometry(s, 24); }
/** The red wedge: nose at -Z, which is "forward" for every craft in the game. */
function wedgeGeo() {
  const N = [0, 0, -2.7], L = [-1.3, 0, 1.1], R = [1.3, 0, 1.1], U = [0, 0.62, 0.8], D = [0, -0.26, 0.8];
  const tris = [N, L, U, N, U, R, L, R, U, N, D, L, N, R, D, L, D, R];
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(tris.flat(), 3)); g.computeVertexNormals(); return g;
}
function squareLoop() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); return g; }

export const G = {
  box: new T.BoxGeometry(1, 1, 1), plane: new T.PlaneGeometry(1, 1), circle: new T.CircleGeometry(1, 48), ring: new T.RingGeometry(0.86, 1, 48),
  thin: new T.RingGeometry(0.975, 1, 96), cyl: new T.CylinderGeometry(1, 1, 1, 32), cone4: new T.ConeGeometry(1, 1, 4), cone: new T.ConeGeometry(1, 1, 20, 1, true),
  octa: new T.OctahedronGeometry(1), tri: triGeo(), crescent: crescentGeo(), wedge: wedgeGeo(), sq: squareLoop(), half: new T.CircleGeometry(1, 40, 0, Math.PI)
};

/* materials are shared: one per colour and set of options */
const mats = new Map();
/** Flat, unlit colour: the look of most of the game. */
export function flat(c, o) { const k = 'f' + c + (o ? JSON.stringify(o) : ''); let m = mats.get(k); if (!m) { m = new T.MeshBasicMaterial(Object.assign({ color: c, side: T.DoubleSide }, o)); mats.set(k, m); } return m; }
/** Softly lit, for solid volumes. */
export function vol(c, o) { const k = 'v' + c + (o ? JSON.stringify(o) : ''); let m = mats.get(k); if (!m) { m = new T.MeshLambertMaterial(Object.assign({ color: c, side: T.DoubleSide }, o)); mats.set(k, m); } return m; }
export function lineM(c, o) { const k = 'l' + c + (o ? JSON.stringify(o) : ''); let m = mats.get(k); if (!m) { m = new T.LineBasicMaterial(Object.assign({ color: c }, o)); mats.set(k, m); } return m; }
export function M(geo, mat, sx = 1, sy = 1, sz = 1, x = 0, y = 0, z = 0) { const m = new T.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); return m; }

/** "Ink" is cream against a dark sky and black against a light one. Enemy craft are drawn in it, so they always stand out. */
export const inkMat = new T.MeshBasicMaterial({ color: C.cream, side: T.DoubleSide });
export const wingMat = new T.MeshBasicMaterial({ color: C.cream, side: T.DoubleSide });
/** What a craft turns for an instant when it is hit. */
export const flashM = new T.MeshBasicMaterial({ color: 0xffe27a, side: T.DoubleSide });
export const flashWhite = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide, fog: false });

const BUILD = {
  /* the player's wedge. Flying together, each player's is a colour of its own (the fin changes too where it would not show) */
  player(slot) {
    const g = new T.Group(), c = (PILOTS[slot] || PILOTS[0]).hex;
    g.add(new T.Mesh(G.wedge, vol(c)));
    g.add(M(G.box, wingMat, 4.2, 0.07, 0.42, 0, 0.02, 0.75));
    g.add(M(G.box, flat(c === C.yellow ? C.red : C.yellow), 0.09, 1.0, 0.9, 0, 0.5, 0.9));
    const flame = M(G.box, flat(C.yellow), 0.7, 0.24, 1, 0, 0.14, 1.6); g.add(flame); g.userData.flame = flame;
    return g;
  },
  /* the enemy fighter: the player's own shape in ink, with a red stripe */
  wedge() { const g = new T.Group(); g.add(new T.Mesh(G.wedge, inkMat)); g.add(M(G.box, flat(C.red), 0.5, 0.12, 2.2, 0, 0.36, 0.2)); g.scale.setScalar(1.9); return g; },
  /* a spinning disc carrying a red square: slow and fragile, it comes in numbers */
  disc() {
    const g = new T.Group(), sp = new T.Group(); const d = M(G.cyl, inkMat, 1.35, 0.25, 1.35); d.rotation.x = Math.PI / 2; sp.add(d);
    for (const z of [0.2, -0.2]) { sp.add(M(G.box, flat(C.red), 0.9, 0.9, 0.1, 0.25, 0.2, z)); sp.add(M(G.box, flat(C.gray), 2.3, 0.16, 0.1, 0, -0.4, z * 1.1)); }
    g.add(sp); g.userData.spin = sp; g.scale.setScalar(2.1); return g;
  },
  /* a red needle with fins: fast, and slow to turn */
  dart() { const g = new T.Group(); g.add(M(G.box, flat(C.red), 0.34, 0.34, 5.4)); g.add(M(G.box, inkMat, 1.9, 0.08, 1.3, 0, 0, 1.8)); g.add(M(G.box, flat(C.yellow), 0.08, 1.2, 0.9, 0, 0, 2)); g.scale.setScalar(1.85); return g; },
  /* the Bully: the first ace. A heavy wedge carrying two red fists on a cross-bar */
  bully() {
    const g = new T.Group();
    const body = new T.Mesh(G.wedge, inkMat); body.scale.setScalar(2.4); g.add(body);
    g.add(M(G.box, inkMat, 14, 0.3, 1.5, 0, 0.1, 1.6));
    g.add(M(G.box, flat(C.red), 2, 2, 2.6, -7, 0.1, 1.2)); g.add(M(G.box, flat(C.red), 2, 2, 2.6, 7, 0.1, 1.2));
    g.add(M(G.box, flat(C.yellow), 0.3, 2.8, 2.4, 0, 1.6, 2.2));
    g.add(M(G.box, flat(C.blue), 2.6, 0.3, 2.6, 0, -0.9, 0.6));
    g.add(M(G.box, flat(C.red), 0.9, 0.2, 4.2, 0, 0.95, 0));
    g.add(M(G.ring, flat(C.red), 2.5, 2.5, 1, 0, 0.3, 3.2));
    return g;
  }
};

/** A fresh model of a kind of craft. Its meshes remember their own materials so a hit can flash them and put them back. */
export function buildShip(kind, slot) {
  const g = (BUILD[kind] || BUILD.wedge)(slot | 0);
  g.rotation.order = 'YXZ';   // heading, then pitch, then roll: the order the flight model thinks in
  g.traverse(o => { if (o.isMesh) o.userData.m0 = o.material; });
  return g;
}
export function setFlash(g, mat) { g.traverse(o => { if (o.isMesh && o.userData.m0) o.material = mat || o.userData.m0; }); }

export { T, TAU };
