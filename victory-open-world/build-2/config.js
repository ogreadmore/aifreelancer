/* The fixed facts of the game: palette, the map, the districts, difficulty and the aircraft.
   Nothing in here changes while the game runs. */

/** The palette, taken unchanged from the original game. */
export const C = {
  red: 0xd8261c, dred: 0x8e1410, black: 0x0d0d0f, cream: 0xe9e3d0, white: 0xf6f3e8, yellow: 0xe8b021, ochre: 0xc4861c,
  blue: 0x2a45c9, pink: 0xe7a9bd, green: 0x1e7a3c, gray: 0x8d8f90, lgray: 0xbdbdb4, navy: 0x1b2350, brown: 0x7a4a22, soot: 0x2b2b30
};

/** The simulation always advances in steps of this length, whatever the screen's frame rate. */
export const TICK = 1 / 60;

/* ---------------- the map ----------------
   North is -Z, east is +X, up is +Y. A heading (yaw) of 0 faces north and grows as the craft turns left.
   The Tower's district is a hexagon in the middle; the other six are wedges around it, so every border is a straight line. */
export const CH = 600;           // the world is built in square chunks this wide
export const WORLD_R = 9000;     // beyond this the world turns you back
export const HEX = 2300;         // from the centre to each side of the Tower's hexagon
export const RING = 5200;        // from the centre to the middle of each outer district
export const CEIL = 900;         // how high a craft may climb
export const FLOOR = 3.2;        // how low it may skim
export const VIEW = 2300;        // how far scenery is drawn (the fog closes just short of it)

const D2R = Math.PI / 180;
/* Districts keep the original's sector order, so a district's index is also the index of its music.
   brg: compass bearing of the district's middle from the centre of the world, in degrees. */
export const DISTRICTS = [
  { id: 'void', num: 'I', ru: 'СУПРЕМАТИЗМ', en: 'The void', brg: 180, bg: 0x0b0b0e, ground: 0x121216, light: false, dust: 0xe9e3d0 },
  { id: 'proun', num: 'II', ru: 'ПРОУН', en: 'Paper architecture', brg: 240, bg: 0xe4decb, ground: 0xd6cfba, light: true, dust: 0x55524a },
  { id: 'line', num: 'III', ru: 'ЛИНИЯ', en: 'The line', brg: 300, bg: 0x050506, ground: 0x0c0c0e, light: false, dust: 0xffffff },
  { id: 'pattern', num: 'IV', ru: 'ТКАНЬ', en: 'The pattern', brg: 120, bg: 0xe3b84a, ground: 0xd2a535, light: true, dust: 0x5a4310 },
  { id: 'kino', num: 'V', ru: 'КИНО-ГЛАЗ', en: 'The kino-eye', brg: 60, bg: 0x161616, ground: 0x202020, light: false, dust: 0x9a9a9a },
  { id: 'tower', num: 'VI', ru: 'БАШНЯ', en: 'The tower', brg: null, bg: 0x110506, ground: 0x160708, light: false, dust: 0xd8261c },
  { id: 'sun', num: 'VII', ru: 'СОЛНЦЕ', en: 'The sun', brg: 0, bg: 0x0a0302, ground: 0x170806, light: false, dust: 0xe8b021 }
];
export const TOWER = 5;          // index of the central district
for (const d of DISTRICTS) {
  if (d.brg === null) { d.dx = 0; d.dz = 0; d.x = 0; d.z = 0; continue; }
  d.dx = Math.sin(d.brg * D2R); d.dz = -Math.cos(d.brg * D2R);   // unit vector from the centre toward the district
  d.x = d.dx * RING; d.z = d.dz * RING;
}
/** The outer districts in order of bearing, for the wedge test. */
export const OUTER = DISTRICTS.map((d, i) => i).filter(i => i !== TOWER);

/** Which district a point on the map belongs to. */
export function districtAt(x, z) {
  let best = -1, bd = -1e9;
  for (const i of OUTER) { const d = DISTRICTS[i], v = x * d.dx + z * d.dz; if (v > bd) { bd = v; best = i; } }
  return bd < HEX ? TOWER : best;
}

/* ---------------- landmarks ----------------
   One great object in each district, drawn without fog so it can be seen from across the world.
   keep: scenery is kept this far away from it. The drawing code and the collision code both read these numbers. */
const dOf = id => DISTRICTS.find(d => d.id === id);
/** The heading that turns an object's front (+Z) from a district's middle toward the centre of the world. */
const inward = id => Math.atan2(-dOf(id).dx, -dOf(id).dz);
export const LM = {
  tower: { x: 0, y: 0, z: 0, keep: 340, H: 720, R0: 165, R1: 30, lean: -0.1 },                                   // Tatlin's Tower: height, radius at the foot and at the top
  circle: { x: dOf('void').x, y: 430, z: dOf('void').z, keep: 240, R: 200, yaw: inward('void'), tilt: -0.3 },    // the White Circle
  archi: { x: dOf('proun').x, y: 0, z: dOf('proun').z, keep: 360, S: 11, yaw: inward('proun') },                 // the Architekton (S: how many times the original boss model)
  rings: { x: dOf('line').x, y: 400, z: dOf('line').z, keep: 260, R: [340, 258, 178] },                          // the Spatial Construction
  loom: { x: dOf('pattern').x, y: 0, z: dOf('pattern').z, keep: 360, W: 520, H: 380, yaw: inward('pattern') },   // the Loom
  eye: { x: dOf('kino').x, y: 330, z: dOf('kino').z, keep: 280, S: 170, yaw: inward('kino') },                   // the Kino-Eye (S: half its height)
  sun: { x: 0, y: 760, z: -10400, keep: 0, R: 760 }                                                              // the eclipsed sun, beyond the northern edge, out of reach
};
/** The Architekton, block by block: colour, size x y z, position x y z (in the original boss model's units). */
export const ARCHI = [
  [C.white, 28, 3.2, 9, 0, 0, 0], [C.white, 14, 3, 7, -3, 3.1, -0.5], [C.lgray, 6, 5, 5, 5, 5.6, -1], [C.white, 2.2, 9, 2.2, -8, 6, 0], [C.white, 2, 6, 2, 11, 4.5, 1],
  [C.lgray, 9, 1.6, 10, -12, -2.3, 0], [C.white, 5, 2, 12, 9, -2.6, -1], [C.gray, 3, 1.2, 3, 1, 7.8, -1]
];

/** Lettered plates share one picture (an atlas). Each entry is its place in that picture, in pixels of a 1024 square: x, y, w, h. */
export const ATLAS = {
  posters: [0, 1, 2, 3, 4].map(i => [i * 200 + 4, 4, 192, 288]),        // ВПЕРЁД, ВЫШЕ, ЛЕТИ, ОГОНЬ, КЛИН
  words: [0, 1, 2, 3].map(i => [i * 256, 304, 256, 96])                 // КИНО, ГЛАЗ, МОНТАЖ, КАДР
};

/** Colours that depend on whether the sky is dark or light, as in the original's dark and light sectors. */
export const INK = {
  dark: { ink: C.cream, anti: C.black, shot: 0xffcb2e, eb: 0xff6fa8 },
  light: { ink: C.black, anti: C.cream, shot: 0xd8261c, eb: 0x2a45c9 }
};

/* ---------------- difficulty ----------------
   The original's four levels, by the same names.
   dmg: damage you take · skill: how well enemy pilots fly and shoot (0..1) · attackers: how many may attack one target at a time ·
   assist: how forgiving your aim is · cap: most enemies in the air at once · gap: breathing space between enemy flights */
export const DIFFS = {
  etude: { ru: 'Этюд', en: 'easy', dmg: 0.6, skill: 0.22, attackers: 1, assist: 1.4, cap: 5, gap: 1.4, score: 0.75 },
  comp: { ru: 'Композиция', en: 'medium', dmg: 1, skill: 0.5, attackers: 2, assist: 1, cap: 7, gap: 1, score: 1 },
  udarnik: { ru: 'Ударник', en: 'hard', dmg: 1.35, skill: 0.75, attackers: 3, assist: 0.8, cap: 9, gap: 0.75, score: 1.6 },
  zaum: { ru: 'Заумь', en: 'crazy', dmg: 1.8, skill: 1, attackers: 4, assist: 0.62, cap: 11, gap: 0.55, score: 3 }
};
export const DORDER = ['etude', 'comp', 'udarnik', 'zaum'];

/* ---------------- aircraft ----------------
   r: size for hits · hp: what it can take (the player's is a shield of 100; enemies count in the player's shots) ·
   cruise/boost/brake: speeds · turn/pitch: how fast it comes round at full stick, in radians a second · score: points for bringing it down */
export const TYPES = {
  player: { r: 1.7, hp: 100, cruise: 72, boost: 126, brake: 38, turn: 1.3, pitch: 1.15, score: 500, free: true },   // free: it can be flown right over the top (see flight.js)
  wedge: { r: 2.7, hp: 5, cruise: 66, boost: 106, brake: 40, turn: 1.08, pitch: 0.98, score: 200 },
  disc: { r: 2.9, hp: 2, cruise: 56, boost: 78, brake: 38, turn: 0.95, pitch: 0.8, score: 100 },
  dart: { r: 2.4, hp: 3, cruise: 90, boost: 138, brake: 56, turn: 0.72, pitch: 0.72, score: 150 },
  bully: { r: 6.5, hp: 150, cruise: 70, boost: 116, brake: 42, turn: 0.98, pitch: 0.9, score: 5000, ace: true, ru: 'Забияка', en: 'The Bully' }
};

/** Shots. kind 0: the player's bolt. kind 1: an enemy's slower, bright shot, which a barrel roll deflects. */
export const SHOT = {
  bolt: { kind: 0, speed: 330, life: 1.4, dmg: 1, every: 0.105 },   // it reaches a little past where enemy pilots circle while they wait their turn
  orb: { kind: 1, speed: 150, life: 2.5, dmg: 10, every: 0.16 }
};

/* ---------------- flying together ----------------
   Each player's craft keeps one colour on every screen, and players are known by it, so nobody has to type a name. */
export const PILOTS = [
  { ru: 'Красный', en: 'Red', hex: C.red, css: '#d8261c' },
  { ru: 'Синий', en: 'Blue', hex: C.blue, css: '#3f5be0' },
  { ru: 'Жёлтый', en: 'Yellow', hex: C.yellow, css: '#e8b021' },
  { ru: 'Зелёный', en: 'Green', hex: C.green, css: '#2a9a50' }
];
/** Kinds of craft by number, for messages between players' games. Add to the end only. */
export const KINDS = ['player', 'wedge', 'disc', 'dart', 'bully'];
/** Player against player. bolt: what one of another player's shots takes from a shield of 100 · grace: the moment after a hit when
    nothing more can land · away: how far from where it fell a craft comes back, so the winner is not sitting on it. */
export const PVP = { bolt: 7, grace: 0.22, away: [700, 1000] };

/** The gun's lock. cone: how near the nose (in radians) an enemy's lead point must come to be caught; the difficulty and a touch
    screen widen or narrow it · hold: once caught it stays caught inside this many times the cone · turn: how sharply a shot bends
    to follow its target, in radians a second · see: a shot gives up on a target that gets this far (radians) off its line */
export const LOCK = { cone: 0.26, hold: 1.8, turn: 1.6, see: 1.1 };

export const ROLL_T = 0.55;      // seconds a barrel roll lasts
export const ROLL_CD = 0.85;     // seconds before the next one
export const UTURN_T = 1.25;     // seconds the half loop takes
export const UTURN_CD = 2.4;
export const PITCH_MAX = 1.2;    // steepest climb or dive, in radians

/** This game's saved settings live under this prefix. The original game on the same site owns "redwedge.". */
export const STORE = 'tenthcountry.';
