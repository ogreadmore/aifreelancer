/* The game's front door: it builds the pieces, runs the loop, and turns what happens in the simulation into picture, sound and words.

     world.js   what stands where (built from a seed)          sim.js     craft, shots, score, the director
     flight.js  how a craft flies                               ai.js      enemy pilots
     render.js  the picture                                     fx.js      explosions and the ace's finale
     input.js   keyboard and mouse, controller, touch           hud.js     score, radar, markers
     ui.js      menus and settings                              audio.js   the synth

   The loop keeps two clocks. The simulation always moves in steps of 1/60 s; the screen is drawn as often as the browser allows,
   part-way between the last two steps. A test can therefore drive the game without waiting for frames: see window.__ow below. */

import { TICK, DISTRICTS, districtAt, TYPES, C, STORE, DIFFS, SHOT } from './config.js';
import { clamp } from './util.js';
import { World } from './world.js';
import { Sim } from './sim.js';
import { Renderer } from './render.js';
import { Fx } from './fx.js';
import { Hud } from './hud.js';
import { Input, rumble, TOUCH_ONLY } from './input.js';
import { UI } from './ui.js';
import { AU } from './audio.js';
import { T } from './models.js';

const $ = id => document.getElementById(id);
/** The year of the opera. Every player who keeps this seed flies over the same country. */
const SEED = 1913;
const KIND = { wedge: 'fighters', disc: 'discs', dart: 'darts' };

export function boot() {
  const RM0 = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const st = { mode: 'title', paused: false, starting: false, acc: 0, district: 0, pending: -1, distT: 0, fight: false, lock: 0, hi: 0, diff: 'comp', ctl: null, touchVis: false, hintT: 0 };
  try { st.hi = +(localStorage.getItem(STORE + 'hi') || 0) || 0; const d = localStorage.getItem(STORE + 'diff'); if (DIFFS[d]) st.diff = d; } catch (e) {}

  const world = new World(SEED), sim = new Sim(world, st.diff);
  let hud = null, render;
  try { render = new Renderer($('gl'), world, { onLight: l => { document.body.classList.toggle('light', l); if (hud) hud.light = l; } }); }
  catch (e) { window.__bootFail('webgl'); return; }
  hud = new Hud((x, y, z, out) => render.project(x, y, z, out));
  const fx = render.fx = new Fx(render.scene, render.camera, {
    reduced: RM0, sfx: (n, v) => AU.sfx(n, v), shake: v => { render.shake = Math.max(render.shake, v); }, flash: c => hud.flash(c),
    banner: (a, b, s) => { if (st.mode === 'play') hud.banner(a, b, s); }, rumble
  });

  const input = new Input($('gl'), {
    playing: () => st.mode === 'play' && !st.paused,
    menu: () => (st.starting ? null : ui.menu()),
    menuMain: m => { if (m.id === 'title') startGame(); else if (m.id === 'pause') setPause(false); else ui.close(); },
    menuBack: m => { if (m.id === 'settings') ui.close(); else if (m.id === 'pause') setPause(false); },
    stepDiff: d => ui.stepDiff(d),
    pause: () => { if (st.mode === 'play' && !st.paused) setPause(true); },
    wake: () => AU.wake(),
    hint: (t, s) => hud.hint(t, s),
    padStatus: t => { $('padstat').textContent = t; $('padstat2').textContent = t; },
    key: (code, e) => {
      if (code === 'KeyM') ui.toggleMute();
      if (code === 'KeyF') ui.fullscreen();
      if (!$('settings').hidden) { if (code === 'Escape') ui.close(); return; }
      if (st.mode === 'title') {
        if (code === 'ArrowLeft' || code === 'ArrowRight') ui.stepDiff(code === 'ArrowRight' ? 1 : -1);
        // Enter starts the game, but not when another button has the focus: there it presses that button
        else if (code === 'Enter') { const a = document.activeElement; if (!a || a === document.body || a.id === 'start') { e.preventDefault(); startGame(); } }
        return;
      }
      if (code === 'KeyP' || code === 'Escape') setPause(!st.paused);
    }
  });
  const ui = new UI({
    input, start: () => startGame(), resume: () => setPause(false), quit: () => { saveHi(); toTitle(); },
    getDiff: () => st.diff, setDiff: k => { if (!DIFFS[k] || st.mode !== 'title') return; st.diff = k; try { localStorage.setItem(STORE + 'diff', k); } catch (e) {} },
    onOpts: o => { render.reduced = RM0 || !o.shake; }
  });

  /* ---------------- flow ---------------- */
  function saveHi() { const p = sim.player; if (p && p.score > st.hi) st.hi = Math.floor(p.score); try { localStorage.setItem(STORE + 'hi', String(st.hi)); } catch (e) {} }
  // the scene changes while the red wipe covers the screen (at once where motion is reduced and there is no wipe)
  function transition(fn) { const w = $('wipe'); w.className = ''; void w.offsetWidth; w.className = 'go'; setTimeout(fn, RM0 ? 0 : 430); }
  function enterDistrict(i, first) { const d = DISTRICTS[i]; st.district = i; st.pending = -1; hud.banner(d.ru, d.num + ' · ' + d.en, first ? 3.4 : 2.6); AU.song(i); render.setDust(d.dust); }
  function place() { const p = sim.player; render.cam.init = false; render.snapSky(p.x, p.z); render.setDust(DISTRICTS[districtAt(p.x, p.z)].dust); fx.clear(); st.acc = 0; st.lock = 0; st.fight = false; }
  /** The title screen: the craft flies itself over the void, with nobody shooting. */
  function toTitle() {
    sim.begin(); sim.dir.on = false; sim.player.god = true; sim.player.inv = 0; place();
    st.mode = 'title'; st.paused = false; st.starting = false; AU.hold(false); AU.song(null); AU.boss(false);
    hud.show(false); hud.clear(); ui.showOnly('title'); ui.best(st.hi); ui.renderDiff(); document.body.classList.remove('playing');
  }
  function beginFlight() {
    sim.setDiff(st.diff); const p = sim.begin(); place();
    st.mode = 'play'; st.paused = false; st.starting = false; st.taught = false; input.fresh();
    ui.showOnly(null); hud.show(true); document.body.classList.add('playing'); enterDistrict(districtAt(p.x, p.z), true);
    clearTimeout(st.hintT); st.hintT = setTimeout(() => {
      if (st.mode !== 'play') return;
      hud.hint(input.touch.used || TOUCH_ONLY ? 'Drag to fly · the gun fires by itself when an enemy is in your sights · Roll deflects their shots'
        : input.pad.on ? 'Stick to fly · A or right trigger fires · X boosts · left trigger brakes · B turns about'
        : 'Mouse or WASD to fly · hold click or Space to fire · Shift boosts · Z brakes · X turns about', 8);
    }, 3800);
  }
  function startGame() { if (st.mode !== 'title' || st.starting) return; st.starting = true; AU.init(); transition(beginFlight); }
  function setPause(on) {
    if (st.mode !== 'play') return;
    if (!on) $('settings').hidden = true;
    st.paused = on; $('pause').hidden = !on; document.body.classList.toggle('playing', !on); AU.hold(on);
    if (on) { input.release(); saveHi(); $('resume').focus(); } else input.fresh();
  }

  /* ---------------- one step of the simulation ---------------- */
  const CTL = { x: 0, y: 0, fire: false, boost: false, brake: false, roll: 0, turn: false, touch: false };
  const LK = { x: 0, y: 0, z: 0, id: 0 }, TG = { x: 0, y: 0, z: 0, d: 0 }, LP = { x: 0, y: 0, z: 0 };
  function controls(p) {
    const I = p.in; input.sample(CTL); if (st.ctl) Object.assign(CTL, st.ctl);
    if (st.mode !== 'play') {   // the title screen: a slow weave at a steady height, climbing over anything in the way
      const c = Math.cos(p.pitch), ahead = world.probe(p.x - Math.sin(p.yaw) * c * 110, p.y + Math.sin(p.pitch) * 110, p.z - Math.cos(p.yaw) * c * 110, 9);
      if (ahead) st.climbT = 0.8; else if (st.climbT > 0) st.climbT -= TICK;
      I.x = 0.2 * Math.sin(sim.time * 0.23); I.y = st.climbT > 0 ? 1 : clamp((170 - p.y) / 150 - p.pitch * 2, -0.3, 0.3); I.fire = I.boost = I.brake = false; return;
    }
    if (!p.alive) return;
    p.assist = CTL.touch ? 1.6 : 1;   // a finger is a blunter instrument than a mouse: the aim help reaches further
    st.lock = sim.assist(p, LK) ? LK.id : 0;
    I.x = CTL.x; I.y = CTL.y; I.boost = CTL.boost; I.brake = CTL.brake && !CTL.boost;
    I.fire = !fx.fin && (CTL.fire || (CTL.touch && ui.opts.auto && st.lock !== 0));   // the guns fall silent for an ace's finale
    if (CTL.roll) I.roll = CTL.roll; if (CTL.turn) I.turn = true;
  }
  function tick() {
    const p = sim.player; controls(p); sim.step();
    for (const ev of sim.events) handle(ev); sim.events.length = 0;
    if (st.mode !== 'play') return;
    // which district this is: a border has to be crossed for a moment before the name and the music change, so skirting one does not flicker
    const d = districtAt(p.x, p.z);
    if (d === st.district) st.pending = -1; else if (d !== st.pending) { st.pending = d; st.distT = 0; } else if ((st.distT += TICK) > 1.2) enterDistrict(d, false);
    if (sim.tick % 30 === 0) {   // the music fills out while enemies are close
      let near = false; for (const s of sim.ships) if (s.alive && s.team !== p.team && Math.hypot(s.x - p.x, s.z - p.z) < 950) { near = true; break; }
      if (near !== st.fight) { st.fight = near; AU.boss(near); }
    }
  }

  /* ---------------- what the simulation reports ---------------- */
  function handle(ev) {
    const p = sim.player, mine = !!p && ev.id === p.id, d = p ? Math.hypot(ev.x - p.x, ev.y - p.y, ev.z - p.z) : 0;
    const g = mine ? 1 : clamp(1.15 - d / 520, 0, 1), ink = render.light ? C.black : C.cream;
    if (st.mode !== 'play') return;   // behind the title screen nothing is said or sounded
    switch (ev.type) {
      case 'fire': if (mine) AU.sfx('shoot'); else AU.sfx('eshoot', 1, g * 0.8); break;
      case 'hit': AU.sfx(TYPES[ev.kind].ace ? 'bosshit' : 'hit', 1, g); break;
      case 'spark': fx.spark(ev.x, ev.y, ev.z, ev.a === 0 ? (render.light ? 0xd8261c : 0xffcb2e) : (render.light ? 0x2a45c9 : 0xff6fa8)); break;
      case 'hurt': AU.sfx('hurt'); hud.flash('hit'); render.shake = Math.max(render.shake, 0.7); rumble(0.7, 220); break;
      case 'bump': AU.sfx('bump', 1, g * (mine ? 1 : 0.6)); if (mine) render.shake = Math.max(render.shake, 0.5); break;
      case 'ram': AU.sfx('bump', 1, g); break;
      case 'roll': AU.sfx('roll', 1, g * (mine ? 1 : 0.6)); break;
      case 'uturn': AU.sfx('uturn', 1, g * (mine ? 1 : 0.6)); break;
      case 'deflect': AU.sfx('deflect', 1, g); break;
      case 'boom':
        if (ev.kind === 'player') { fx.boom(ev.x, ev.y, ev.z, 3, [C.red, C.cream, C.yellow]); AU.sfx('boom', 1.5); render.shake = Math.max(render.shake, 0.9); rumble(1, 400); hud.hint('Клин сломан · The wedge is broken', 2.4); }
        else if (ev.b) {   // an ace: not just blown up, but taken apart
          const m = render.takeShip(ev.id);
          if (m) fx.startFinale(m, new T.Vector3(ev.x, ev.y, ev.z), { k: 1.15, wa: -0.42, cols: [ink, C.red, C.yellow, C.blue, ink], say: TYPES[ev.kind].en + ' is brought down' }, new T.Vector3(p.x, p.y, p.z));
          sim.shots = sim.shots.filter(b => b.team === p.team); p.inv = Math.max(p.inv, 3.2);   // nothing can hurt you while an ace comes apart
        }
        else { fx.boom(ev.x, ev.y, ev.z, ev.a, [ink, C.red, C.yellow, render.light ? C.gray : C.cream]); AU.sfx('boom', clamp(ev.a * 0.45, 0.5, 1.6), g); if (d < 220) render.shake = Math.max(render.shake, 0.35 * (1 - d / 220)); }
        break;
      case 'kill': hud.flash('get'); hud.hint('Сбит · Down · +' + ev.a.toLocaleString() + (ev.b > 1 ? ' · ×' + ev.b : ''), 1.8); break;
      case 'clear': if (!fx.fin) { AU.sfx('clear'); setTimeout(() => { if (st.mode === 'play' && !sim.ships.some(s => s.alive && s.team === 1)) hud.hint('Небо чистое · The sky is clear', 3); }, 1900); } break;
      case 'flight':
        AU.sfx('alert'); hud.hint('Звено · ' + ev.a + ' enemy ' + (KIND[ev.kind] || 'craft') + ' from the ' + sim.compass(ev.b), 4.5);
        if (!st.taught) {   // the first time enemies come, say how to hit one
          st.taught = true; clearTimeout(st.hintT);
          st.hintT = setTimeout(() => { if (st.mode === 'play') hud.hint('The red box marks an enemy · aim at the red diamond in front of it and your shots will meet it', 8); }, 5200);
        }
        break;
      case 'ace': hud.banner('ВНИМАНИЕ', 'Warning · ' + TYPES[ev.kind].en + ' is hunting you', 3.2, 'warn'); AU.sfx('warn'); break;
      case 'respawn': hud.hint('Back in the air', 2.2); break;
      case 'edge': hud.hint('Край · The edge of the Tenth Country · turning back', 3.5); break;
    }
  }

  /* ---------------- drawing ---------------- */
  const O = { playing: false, target: null, lead: TG, lock: null }, H = { district: 0, target: null, ace: null };
  function draw(rdt) {
    const p = sim.player, playing = st.mode === 'play'; let tg = null, lock = null;
    if (playing && p && p.alive) {
      tg = sim.pickTarget(p, TG);
      const e = st.lock ? sim.byId(st.lock) : null;   // the enemy the guns are being helped onto, and the point they are aimed at
      if (e && e.alive) { if (e === tg) lock = TG; else { sim.lead(p, e, SHOT.bolt.speed + p.spd, LP); LP.x += p.x; LP.y += p.y; LP.z += p.z; lock = LP; } }
    }
    O.playing = playing && !st.paused; O.target = tg; O.lock = lock;
    render.frame(sim, st.paused ? 1 : Math.min(1, st.acc / TICK), st.paused ? 0 : rdt, O);
    if (playing && p) { H.district = st.district; H.target = tg; H.ace = sim.dir.ace >= 0 ? sim.byId(sim.dir.ace) : null; hud.update(sim, p, H); }
  }
  /* the touch buttons show once a finger has been used, and only in flight */
  function touchUI() {
    const tv = input.touch.used && st.mode === 'play' && !st.paused;
    if (tv !== st.touchVis) { st.touchVis = tv; $('touch').hidden = !tv; document.body.classList.toggle('touch', tv); if (!tv) input.holdsOff(); }   // body.touch moves the hint line clear of the buttons
    const nf = ui.opts.auto; if (nf !== st.noFire) { st.noFire = nf; $('tfire').hidden = nf; }
  }
  /* Keep the screen awake while a flight is under way: to many devices a controller does not count as someone being there. */
  let awake = null, awakeWant = false;
  function keepAwake(want) {
    if (want === awakeWant) return; awakeWant = want;
    try {
      if (!want) { if (awake) { awake.release().catch(() => {}); awake = null; } return; }
      if (awake || !navigator.wakeLock) return;
      navigator.wakeLock.request('screen').then(l => {
        if (!awakeWant) { l.release().catch(() => {}); return; }
        awake = l; l.addEventListener('release', () => { if (awake === l) { awake = null; awakeWant = false; } });   // the system took it back: ask again when play resumes
      }).catch(() => {});
    } catch (e) {}
  }

  /* ---------------- the loop ---------------- */
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    let rdt = (now - last) / 1000; last = now; if (rdt > 0.1) rdt = 0.1; if (rdt <= 0) rdt = 0.001;
    input.poll(rdt); keepAwake(st.mode === 'play' && !st.paused); touchUI();
    if (!st.paused) {
      st.acc += rdt * (fx.fin ? fx.fin.ts : 1);   // an ace's finale slows the world around it
      let n = 0; while (st.acc >= TICK && n < 5) { tick(); st.acc -= TICK; n++; }
      if (n === 5) st.acc = 0;   // fell behind (a stall, a hidden tab): drop the backlog rather than race to catch up
    }
    draw(rdt);
  }

  /* The game stops itself whenever the player cannot be at the controls: the window loses the keyboard (handled in input.js), the tab is
     hidden, fullscreen ends (the Esc that ends it never reaches the game), or the phone takes the 3D drawing context away. */
  const autoPause = () => { if (st.mode === 'play' && !st.paused) setPause(true); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { autoPause(); saveHi(); } });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) autoPause(); });
  addEventListener('pagehide', saveHi);
  $('gl').addEventListener('webglcontextlost', autoPause);
  // measured again a moment after the event: when a phone is turned, the new size can arrive just after the event that announces it
  let resizeT = 0; const resizeSoon = () => { clearTimeout(resizeT); resizeT = setTimeout(() => render.resize(), 300); };
  addEventListener('resize', () => { render.resize(); resizeSoon(); }); addEventListener('orientationchange', resizeSoon);

  toTitle();
  render.syncChunks(sim.player.x, sim.player.z, 24);   // enough of the world to show behind the title; the rest is built a few chunks a frame

  /* Test hook. The simulation does not depend on frames, so a test can fly minutes in a moment:
       __ow.start()            begin a flight at once, without the wipe
       __ow.sim(seconds)       advance the game by that much game time, without drawing
       __ow.step(seconds)      the same, then draw one frame
       __ow.hold({x, y, fire, boost, brake, roll, turn})   hold the controls there (null lets go)
       __ow.put(x, y, z, yaw)  move the player's craft */
  window.__ow = {
    game: sim, world, render, fx, hud, input, ui, AU, st, TYPES,
    start() { if (st.mode === 'title') { AU.init(); beginFlight(); } },
    title() { toTitle(); },
    sim(s) { for (let i = 0, n = Math.round(s * 60); i < n; i++) tick(); },
    step(s) { this.sim(s || 0); draw(1 / 60); },
    hold(o) { st.ctl = o || null; },
    put(x, y, z, yaw) { sim.place(sim.player, x, y, z, yaw || 0); render.cam.init = false; },
    foes() { return sim.ships.filter(s => s.alive && s.team === 1).map(s => ({ id: s.id, kind: s.kind, hp: s.hp, state: s.ai && s.ai.state, x: Math.round(s.x), y: Math.round(s.y), z: Math.round(s.z) })); },
    count() { return { ships: sim.ships.length, shots: sim.shots.length, chunks: render.chunks.size, cached: world.cache.size, parts: fx.parts.length, calls: render.gl.info.render.calls, tris: render.gl.info.render.triangles }; }
  };
  requestAnimationFrame(frame);
  $('start').disabled = false; $('start').textContent = 'Begin flight';   // the title's button reads "Loading…" until the game is ready to start
}
