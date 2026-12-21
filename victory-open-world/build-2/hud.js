/* The heads-up display: score, shield, where you are, and the three things that keep a turning fight readable on a small screen:
     a radar (you in the middle, the top of the circle is the way you are heading),
     a box on each enemy too far off to see well, and
     an arrow at the edge of the screen toward each enemy out of view.
   Flying together, other players show in their own colours: as enemies if they are against you, and with a small diamond if they are
   with you; and a line for each player sits under the district's name.
   It is all ordinary page elements over the 3D picture, apart from the sights, which the renderer draws in the scene. */

import { DISTRICTS, TYPES, PILOTS } from './config.js';
import { TAU } from './util.js';
import { headingOf } from './flight.js';

const $ = id => document.getElementById(id);
const PR = { x: 0, y: 0, behind: false, dist: 0 }, RANGE = 1500, NMARK = 12;

export class Hud {
  /** project(x, y, z, out): the renderer's way of placing a point of the world on the screen */
  constructor(project) {
    this.project = project; this.c = {}; this.light = false; this.n = 0; this.hintT = 0; this.banT = 0;
    this.rc = $('radar'); this.rx = this.rc.getContext('2d');
    this.pool = []; const box = $('marks'); for (let i = 0; i < NMARK; i++) { const el = document.createElement('i'); el.hidden = true; box.appendChild(el); this.pool.push({ el, cls: '', on: false, col: '' }); }
    this.foes = []; this.friends = [];
  }
  show(on) { $('hud').hidden = !on; if (!on) { for (const m of this.pool) { m.el.hidden = true; m.on = false; } } }
  // only touch the page when a value has changed
  txt(id, v) { if (this.c[id] !== v) { this.c[id] = v; $(id).textContent = v; } }
  w(id, v) { v = Math.round(v * 100) / 100; if (this.c[id] !== v) { this.c[id] = v; $(id).style.width = v + '%'; } }

  banner(big, small, secs, cls) { $('bbig').textContent = big; $('bsm').textContent = small || ''; $('banner').className = 'on ' + (cls || ''); clearTimeout(this.banT); this.banT = setTimeout(() => { $('banner').className = ''; }, secs * 1000); }
  hint(text, secs) { const h = $('hint'); h.textContent = text; h.classList.add('on'); clearTimeout(this.hintT); this.hintT = setTimeout(() => h.classList.remove('on'), secs * 1000); }   // a new hint cancels the old one's timer
  flash(cls) { const f = $('flash'); f.className = ''; void f.offsetWidth; f.className = cls; }
  clear() { clearTimeout(this.banT); clearTimeout(this.hintT); $('banner').className = ''; $('hint').classList.remove('on'); }
  /** Flying together: one line for each player, with how many craft they have brought down. list: from Net.list(), or null to clear. */
  mates(list) {
    const key = list ? list.map(o => o.slot + ':' + o.kills + (o.me ? 'm' : '')).join('|') : '';
    if (key === this.c.mates) return; this.c.mates = key;
    const el = $('mates'); el.textContent = ''; if (!list) return;
    for (const o of list) {
      const P = PILOTS[o.slot] || PILOTS[0], s = document.createElement('span'), i = document.createElement('i');
      if (o.me) s.className = 'me'; s.textContent = P.ru + ' · ' + P.en + ' · ' + o.kills; i.style.background = P.css; s.appendChild(i); el.appendChild(s);
    }
  }

  /** Once a frame while flying. o: { district, target, ace } */
  update(sim, p, o) {
    this.n++;
    this.txt('score', String(Math.floor(p.score)).padStart(7, '0'));
    this.txt('mult', p.combo > 1 ? '×' + p.combo : '');
    this.w('shield', Math.max(0, p.hp) / p.max * 100);
    const low = p.hp <= 30; if (this.c.low !== low) { this.c.low = low; $('shieldbar').classList.toggle('low', low); }
    const d = DISTRICTS[o.district]; this.txt('dname', d.num + ' · ' + d.ru); this.txt('dsub', d.en);
    if (this.n % 6 === 0) this.txt('flight', 'Высота · Alt ' + Math.round(p.y) + ' · Скорость · Speed ' + Math.round(p.spd));
    this.txt('kills', 'Сбито · Down ' + p.kills);
    const ace = o.ace, on = !!ace; if (this.c.boss !== on) { this.c.boss = on; $('bossbar').hidden = !on; }
    if (on) { const T0 = TYPES[ace.kind]; this.txt('bossname', T0.ru + ' · ' + T0.en); this.w('bosshp', Math.max(0, ace.hp) / ace.max * 100); const hf = ace.hitT > 0; if (this.c.hf !== hf) { this.c.hf = hf; $('bossbar').classList.toggle('hitf', hf); } }
    // everyone else in the air: enemies nearest first, then any players on this player's side
    const foes = this.foes, friends = this.friends; foes.length = 0; friends.length = 0;
    for (const s of sim.ships) {
      if (s === p || !s.alive || s.away) continue;
      s._d = Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z);
      if (s.team !== p.team) foes.push(s); else if (s.kind === 'player') friends.push(s);
    }
    foes.sort((a, b) => a._d - b._d);
    this.marks(p, o.target);
    if (this.n % 3 === 0) this.radar(p);
  }

  marks(p, target) {
    const w = innerWidth, h = innerHeight, pool = this.pool, foes = this.foes, friends = this.friends; let n = 0;
    for (let i = 0; i < foes.length + friends.length && n < pool.length; i++) {
      const foe = i < foes.length, s = foe ? foes[i] : friends[i - foes.length], m = pool[n]; this.project(s.x, s.y, s.z, PR);
      let x = PR.x, y = PR.y, cls, tr; const isP = s.kind === 'player', ace = TYPES[s.kind].ace ? ' ace' : '', col = isP ? (PILOTS[s.slot] || PILOTS[0]).css : '';
      if (!PR.behind && Math.abs(x) < 0.93 && Math.abs(y) < 0.9) {
        if (s === target || PR.dist < (foe ? 190 : 120)) continue;   // close enough to see, or already carrying the bracket
        cls = foe ? 'box' + ace + (isP ? ' pl' : '') : 'mate'; tr = 'translate(' + ((x * 0.5 + 0.5) * w).toFixed(1) + 'px,' + ((0.5 - y * 0.5) * h).toFixed(1) + 'px)' + (foe ? '' : ' rotate(45deg)');
      } else {
        if (PR.behind) { x = -x; y = -y; }
        let dx = x * w, dy = -y * h; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
        const k = Math.min((w / 2 - 40) / Math.max(1e-6, Math.abs(dx)), (h / 2 - 40) / Math.max(1e-6, Math.abs(dy)));
        const hot = foe && ((s.ai && s.ai.state === 'seek' && s.ai.tgt === p.id) || s.hot) && s._d < 420 ? ' hot' : '';   // it is coming for you
        cls = foe ? 'arr' + ace + (isP ? ' pl' : '') + hot : 'marr'; tr = 'translate(' + (w / 2 + dx * k).toFixed(1) + 'px,' + (h / 2 + dy * k).toFixed(1) + 'px) rotate(' + Math.atan2(dy, dx).toFixed(3) + 'rad)';
      }
      if (m.cls !== cls) { m.cls = cls; m.el.className = cls; } if (m.col !== col) { m.col = col; m.el.style.setProperty('--c', col || 'transparent'); }
      m.el.style.transform = tr; if (!m.on) { m.on = true; m.el.hidden = false; } n++;
    }
    for (; n < pool.length; n++) { const m = pool[n]; if (m.on) { m.on = false; m.el.hidden = true; } }
  }

  radar(p) {
    const cv = this.rc, x = this.rx, S = cv.width, u = S / 108, R = S / 2 - 3 * u, cx = S / 2, cy = S / 2;
    const ink = this.light ? '#0d0d0f' : '#e9e3d0', hy = headingOf(p), sy = Math.sin(hy), cyw = Math.cos(hy);
    x.clearRect(0, 0, S, S);
    x.fillStyle = this.light ? 'rgba(233,227,208,.6)' : 'rgba(13,13,15,.55)'; x.beginPath(); x.arc(cx, cy, R, 0, TAU); x.fill();
    x.strokeStyle = ink; x.lineWidth = 2 * u; x.stroke();
    x.globalAlpha = 0.35; x.lineWidth = u; x.beginPath(); x.arc(cx, cy, R / 2, 0, TAU); x.moveTo(cx, cy - R); x.lineTo(cx, cy + R); x.moveTo(cx - R, cy); x.lineTo(cx + R, cy); x.stroke(); x.globalAlpha = 1;
    // place a point of the map on the dial: straight ahead is up
    const put = (wx, wz, rim) => { const dx = wx - p.x, dz = wz - p.z; let a = (dx * cyw - dz * sy) * R / RANGE, b = (-dx * sy - dz * cyw) * R / RANGE; const l = Math.hypot(a, b); if (l > rim) { a *= rim / l; b *= rim / l; } return [cx + a, cy - b, l > rim]; };
    // the seven districts by their numerals, so there is always a way to steer by
    x.font = '600 ' + (10 * u) + 'px Oswald,"Arial Narrow",Arial,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = ink;
    for (const d of DISTRICTS) { const [a, b] = put(d.x, d.z, d.brg === null ? R - 27 * u : R - 11 * u); x.fillText(d.num, a, b); }   // the Tower's stops short of the rim, so it never sits on top of the district beyond it
    for (const s of this.foes) {
      const [a, b, far] = put(s.x, s.z, R - 4 * u), ace = !!TYPES[s.kind].ace, isP = s.kind === 'player', q = (ace ? 4.5 : isP ? 3.6 : far ? 1.8 : 2.8) * u;
      x.fillStyle = ace ? '#e8b021' : isP ? (PILOTS[s.slot] || PILOTS[0]).css : '#d8261c'; x.fillRect(a - q, b - q, q * 2, q * 2);
      if (isP) { x.strokeStyle = ink; x.lineWidth = u; x.strokeRect(a - q, b - q, q * 2, q * 2); }
    }
    for (const s of this.friends) {   // players on your side: a disc in their colour
      const [a, b] = put(s.x, s.z, R - 4 * u); x.fillStyle = (PILOTS[s.slot] || PILOTS[0]).css; x.beginPath(); x.arc(a, b, 3.2 * u, 0, TAU); x.fill(); x.strokeStyle = ink; x.lineWidth = u; x.stroke();
    }
    x.fillStyle = ink; x.beginPath(); x.moveTo(cx, cy - 6 * u); x.lineTo(cx - 4 * u, cy + 4.5 * u); x.lineTo(cx + 4 * u, cy + 4.5 * u); x.closePath(); x.fill();
  }
}
