/* The controls. Keyboard and mouse, a game controller, and touch all end up as the same small set of commands:
     a stick (x: left/right, y: down/up), fire, boost, brake, roll left or right, turn about.
   The flight model never knows which device they came from. Every command exists on all three; when one is added or changed,
   check the keyboard keys, the controller map M_ in pollPad, the #touch buttons, and the three rows of instructions on the title screen.

   Steering is the same idea everywhere: push the way you want the nose to go.
     mouse   the pointer's distance from the middle of the screen is the stick
     keys    W A S D or the arrows
     pad     the left stick or the D-pad
     touch   put a finger down anywhere and drag: where it first landed is the middle of the stick */

import { clamp } from './util.js';
import { STORE } from './config.js';

const $ = id => document.getElementById(id);
export const TOUCH_ONLY = matchMedia('(hover:none) and (pointer:coarse)').matches;   // a phone or tablet with no mouse
const stickCurve = v => Math.sign(v) * Math.pow(Math.abs(v), 1.7);   // small movements near the centre stay small; full deflection is still full

export function rumble(strength, ms) {
  try {
    const l = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const g of l) if (g && g.connected && g.vibrationActuator && g.vibrationActuator.playEffect) {
      const p = g.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.6 }); if (p && p.catch) p.catch(() => {});
    }
  } catch (e) {}
}

export class Input {
  /** hooks: { playing(), menu(), menuMain(menu), menuBack(menu), stepDiff(d), pause(), wake(), hint(text, secs), padStatus(text), key(code) } */
  constructor(canvas, hooks) {
    this.canvas = canvas; this.h = hooks;
    this.keys = {}; this.kx = 0; this.ky = 0;
    this.mouse = { on: false, sx: 0, sy: 0, fire: false, px: 0, py: 0, t0: 0 };
    this.fingers = new Map(); this.touch = { used: false, id: null, ox: 0, oy: 0, sx: 0, sy: 0 };
    this.held = { boost: null, brake: null, fire: null };   // which finger holds each of the hold-down touch buttons
    this.pad = { x: 0, y: 0, fire: false, boost: false, brake: false, on: false, prev: [], id: '', last: -1, sens: 0.8, stat: null, ts: 0, seenAt: 0, mdir: '', mrep: 0 };
    this.invert = false; this.roll = 0; this.turn = false; this.padSel = null;
    try { const v = +localStorage.getItem(STORE + 'sens'); if (v >= 0.3 && v <= 1.6) this.pad.sens = v; this.invert = localStorage.getItem(STORE + 'invert') === '1'; } catch (e) {}
    this.listen();
  }

  /* ---------------- what the game reads ---------------- */
  /** Called once for each step of the simulation: fills `out` with the controls as they stand, and forgets the one-shot commands. */
  sample(out) {
    let x = 0, y = 0; const p = this.pad, t = this.touch;
    if (this.kx || this.ky) { x = this.kx; y = this.ky; }
    else if (p.x || p.y) { x = clamp(p.x * p.sens * 1.25, -1, 1); y = clamp(-p.y * p.sens * 1.25, -1, 1); }
    else if (t.id !== null) { x = t.sx; y = t.sy; }
    else if (this.mouse.on) { const k = Math.min(1, (performance.now() - this.mouse.t0) / 1200); x = this.mouse.sx * k; y = this.mouse.sy * k; }   // eased in after a start: see fresh()
    out.x = x; out.y = this.invert ? -y : y;
    const k = this.keys;
    out.fire = !!(this.mouse.fire || k.Space || k.KeyJ || p.fire || this.held.fire !== null);
    out.boost = !!(k.ShiftLeft || k.ShiftRight || p.boost || this.held.boost !== null);
    out.brake = !!(k.KeyZ || p.brake || this.held.brake !== null);
    out.roll = this.roll; out.turn = this.turn; this.roll = 0; this.turn = false;
    out.touch = t.used;
    return out;
  }
  /** Called once a frame: reads the controller and eases the keyboard's stick, so a tap on a key is a small correction. */
  poll(rdt) {
    this.pollPad();
    const k = this.keys, playing = this.h.playing();
    const tx = playing ? (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0) : 0, ty = playing ? (k.ArrowUp || k.KeyW ? 1 : 0) - (k.ArrowDown || k.KeyS ? 1 : 0) : 0;
    const ease = (v, t) => { const r = (t === 0 ? 9 : 5.5) * rdt; return Math.abs(t - v) <= r ? t : v + Math.sign(t - v) * r; };
    this.kx = ease(this.kx, tx); this.ky = ease(this.ky, ty);
    if ((tx || ty) && this.mouse.on) { this.mouse.on = false; this.showAim(false); }   // keys take over from the mouse until it moves again
  }
  setSens(v) { this.pad.sens = clamp(Math.round(v * 10) / 10, 0.3, 1.6); try { localStorage.setItem(STORE + 'sens', String(this.pad.sens)); } catch (e) {} }
  setInvert(on) { this.invert = !!on; try { localStorage.setItem(STORE + 'invert', on ? '1' : '0'); } catch (e) {} }
  /** A flight is starting or resuming. The pointer is wherever the button that was just clicked happened to be, which would throw the
      craft into a hard turn at once: so the mouse's pull comes in gently over the next second, time enough to bring it to the middle. */
  fresh() { this.mouse.t0 = performance.now(); this.roll = 0; this.turn = false; }
  /** Let go of everything (the window lost the keyboard, a menu opened). */
  release() { for (const k in this.keys) this.keys[k] = false; this.fingersOff(); this.mouse.fire = false; this.roll = 0; this.turn = false; }

  /* ---------------- mouse ---------------- */
  ptr(e) {
    const w = window.innerWidth, h = window.innerHeight, R = 0.36 * Math.min(w, h);
    let x = (e.clientX - w / 2) / R, y = -(e.clientY - h / 2) / R, m = Math.hypot(x, y);
    if (m < 0.05) { x = 0; y = 0; } else { const k = Math.pow(Math.min(1, (m - 0.05) / 0.95), 1.3) / m; x *= k; y *= k; }   // a small dead spot in the middle, then gently at first
    const M = this.mouse; M.sx = x; M.sy = y; M.on = true; M.px = e.clientX; M.py = e.clientY; this.showAim(true);
  }
  showAim(on) { const a = $('aim'); if (!a) return; on = on && this.h.playing() && !TOUCH_ONLY; a.hidden = !on; if (on) a.style.transform = 'translate(' + this.mouse.px + 'px,' + this.mouse.py + 'px)'; }
  /* A mouse reports only its first button going down as a press. A second button pressed while that one is held (a right-click to turn
     about while holding fire) arrives as a "move" that names the button, so both are read here, and the gun follows the left button's real state. */
  mouseButton(e) {
    if (!this.h.playing()) { this.mouse.fire = false; return; }
    if (e.button === 2 && (e.buttons & 2)) this.turn = true; else if (e.button === 1 && (e.buttons & 4)) this.roll = this.mouse.sx < 0 ? -1 : 1;
    this.mouse.fire = !!(e.buttons & 1);
  }

  /* ---------------- touch ---------------- */
  /* The first finger down steers. A second finger on the picture is remembered but does not take over; if the steering finger lifts
     while another is still down, that one carries on from where it is. */
  steerWith(id) { const f = this.fingers.get(id), t = this.touch; t.id = id; t.ox = f.x; t.oy = f.y; t.sx = 0; t.sy = 0; this.showStick(); }
  fingerMove(id, x, y) {
    const f = this.fingers.get(id); if (f) { f.x = x; f.y = y; }
    const t = this.touch; if (t.id !== id) return;
    const R = Math.max(56, 0.15 * Math.min(window.innerWidth, window.innerHeight)); let dx = x - t.ox, dy = y - t.oy; const d = Math.hypot(dx, dy);
    if (d > R) { t.ox += dx * (1 - R / d); t.oy += dy * (1 - R / d); dx *= R / d; dy *= R / d; }   // drag past the rim and the stick's middle follows the finger
    let sx = dx / R, sy = -dy / R; const m = Math.hypot(sx, sy);
    if (m < 0.08) { sx = 0; sy = 0; } else { const k = Math.pow(Math.min(1, (m - 0.08) / 0.92), 1.25) / m; sx *= k; sy *= k; }
    t.sx = sx; t.sy = sy; this.showStick(x, y);
  }
  fingerUp(id) {
    this.fingers.delete(id); const t = this.touch; if (t.id !== id) return;
    const next = this.fingers.keys().next(); if (next.done) { t.id = null; t.sx = t.sy = 0; this.showStick(); } else this.steerWith(next.value);
  }
  fingersOff() { this.fingers.clear(); this.touch.id = null; this.touch.sx = this.touch.sy = 0; this.holdsOff(); this.showStick(); }
  showStick(x, y) {
    const s = $('stick'), k = $('knob'), t = this.touch; if (!s) return; const on = t.id !== null && this.h.playing(); s.hidden = k.hidden = !on; if (!on) return;
    s.style.transform = 'translate(' + t.ox + 'px,' + t.oy + 'px)'; k.style.transform = 'translate(' + (x === undefined ? t.ox : x) + 'px,' + (y === undefined ? t.oy : y) + 'px)';
  }
  /* Boost, Brake and Fire are held down, where the other touch buttons are tapped. Each remembers which finger holds it, and lets go
     when that finger lifts (wherever it has wandered to), when the buttons leave the screen, or when no finger is left on the glass. */
  hold(a, id) { this.held[a] = id; const b = $('t' + a); if (b) b.classList.toggle('on', id !== null); }
  holdsOff(id) { for (const a in this.held) if (this.held[a] !== null && (id === undefined || this.held[a] === id)) this.hold(a, null); }

  listen() {
    const c = this.canvas, H = this.h;
    addEventListener('keydown', e => {
      const code = e.code, playing = H.playing();
      // typing or pasting into a box (an invitation, say) is not flying: only Escape still reaches the game from there
      const t = e.target; if (t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && t.type === 'text')) && code !== 'Escape') return;
      if (playing && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(code)) e.preventDefault();
      // Ctrl or Cmd with a key is the browser's shortcut (reload, find), not a game command.
      // With Cmd held a Mac never reports the other key coming back up, so that key is not recorded as held either.
      if (e.repeat || e.metaKey) return; this.keys[code] = true; if (e.ctrlKey) return;
      if (playing) { if (code === 'KeyQ') this.roll = -1; if (code === 'KeyE') this.roll = 1; if (code === 'KeyX' || code === 'KeyC') this.turn = true; }
      H.key(code, e);
    });
    addEventListener('keyup', e => { this.keys[e.code] = false; });
    addEventListener('blur', () => { this.release(); H.pause(); });

    c.addEventListener('pointermove', e => {
      if (e.pointerType !== 'touch') { this.ptr(e); if (e.button >= 0) this.mouseButton(e); return; }
      this.fingerMove(e.pointerId, e.clientX, e.clientY);
    });
    c.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') { this.touch.used = true; this.mouse.on = false; this.showAim(false); this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (this.touch.id === null) this.steerWith(e.pointerId); return; }
      this.ptr(e); try { c.setPointerCapture(e.pointerId); } catch (err) {}   // so letting go outside the window still stops the gun
      this.mouseButton(e); if (e.button === 1) e.preventDefault();
    });
    // over the picture, the middle button must not start the browser's auto-scroll, nor a thumb button take the page back or forward mid-flight
    for (const ev of ['mousedown', 'mouseup', 'auxclick']) c.addEventListener(ev, e => { if (e.button === 1 || e.button > 2) e.preventDefault(); });
    c.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('pointerup', e => { this.holdsOff(e.pointerId); if (e.pointerType === 'touch') { this.fingerUp(e.pointerId); return; } this.mouse.fire = !!(e.buttons & 1) && H.playing(); });
    addEventListener('pointercancel', e => { this.holdsOff(e.pointerId); if (e.pointerType === 'touch') this.fingerUp(e.pointerId); else this.mouse.fire = false; });
    // a safety net: once no finger is left on the screen at all, nothing is steering or held, whatever events went missing on the way
    for (const ev of ['touchend', 'touchcancel']) addEventListener(ev, e => { if (e.touches.length) return; this.holdsOff(); if (this.fingers.size || this.touch.id !== null) this.fingersOff(); }, { passive: true });
    $('touch').addEventListener('pointerdown', e => {
      const a = e.target && e.target.dataset ? e.target.dataset.a : null; if (!a) return; e.preventDefault(); this.touch.used = true;
      if (a === 'boost' || a === 'brake' || a === 'fire') { this.hold(a, e.pointerId); try { e.target.setPointerCapture(e.pointerId); } catch (err) {} }
      else if (a === 'rl') this.roll = -1; else if (a === 'rr') this.roll = 1; else if (a === 'turn') this.turn = true; else if (a === 'pause') H.pause();
    });
    // any finished tap, click or key press re-wakes the sound if the phone put it to sleep (a touch that has only just landed doesn't count on iPhone)
    ['touchend', 'pointerup', 'click', 'keydown'].forEach(ev => window.addEventListener(ev, () => H.wake(), { capture: true, passive: true }));
    // in flight the wheel is the game's alone, so a sideways two-finger swipe cannot take the browser back a page; in the menus it scrolls as usual
    addEventListener('wheel', e => { if (H.playing()) e.preventDefault(); }, { passive: false });
    // the controller's menu highlight belongs to the controller: a click, a tap or a key puts it away again
    for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { document.body.classList.remove('padnav'); this.padMark(null); }, true);
    addEventListener('gamepadconnected', e => { this.pad.id = ''; if (e.gamepad) this.pad.last = e.gamepad.index; });
    // a controller that drops out while it is being used (a flat battery, say) pauses the game; one that was lying idle does not
    addEventListener('gamepaddisconnected', () => { const inUse = this.pad.on && performance.now() - (this.pad.seenAt || -1e9) < 5000; this.pad.id = ''; if (inUse) H.pause(); });
  }

  /* ---------------- game controller ---------------- */
  padStatus(txt) { if (this.pad.stat !== txt) { this.pad.stat = txt; this.h.padStatus(txt); } }
  pollPad() {
    const pad = this.pad, H = this.h; let gp = null, blocked = false;
    try {
      // several devices can show up at once (a dongle may list a phantom one), so follow whichever was touched last
      const l = navigator.getGamepads ? navigator.getGamepads() : [], cands = [];
      for (const g of l) if (g && g.connected && g.axes.length >= 2 && g.buttons.length) {
        cands.push(g); if (g.buttons.some(b => b.pressed || b.value > 0.45) || Math.abs(g.axes[0]) > 0.5 || Math.abs(g.axes[1]) > 0.5) pad.last = g.index;
      }
      gp = cands.find(g => g.index === pad.last) || cands[0] || null;
    } catch (e) { blocked = true; }
    pad.on = !!gp;
    if (!gp) {
      this.padStatus(!navigator.getGamepads ? 'Controller · this browser has no controller support'
        : blocked ? 'Controller · blocked in this frame. Open the game at its own address to use one'
        : 'Controller · none seen yet. Press any button on it: the browser hides it until you do');
      pad.x = pad.y = 0; pad.fire = pad.boost = pad.brake = false; pad.prev = []; if (this.padSel) { document.body.classList.remove('padnav'); this.padMark(null); } return;
    }
    const std = gp.mapping === 'standard', dz = v => Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84;
    const down = i => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.45));
    const now = gp.buttons.map((b, i) => down(i)), hit = i => now[i] && !pad.prev[i];
    let x = stickCurve(dz(gp.axes[0] || 0)), y = stickCurve(dz(gp.axes[1] || 0));
    if (std) { if (now[14]) x = -1; if (now[15]) x = 1; if (now[12]) y = -1; if (now[13]) y = 1; }
    // live readout on the title and pause screens, so it is plain whether input is arriving
    const tNow = performance.now(); if (gp.timestamp !== pad.ts || x || y || now.some(v => v)) { pad.ts = gp.timestamp; pad.seenAt = tNow; }
    const idle = Math.round((tNow - (pad.seenAt || tNow)) / 1000), menu = H.menu();
    this.padStatus('Controller · ' + (gp.id.replace(/\s*\(.*$/, '').slice(0, 40) || 'connected') + (menu ? ' · stick ' + x.toFixed(1) + ', ' + y.toFixed(1) + ' · buttons ' + (now.map((v, i) => v ? i : -1).filter(i => i >= 0).join(' ') || 'none') : '')
      + (idle >= 5 ? ' · no input for ' + idle + 's' : ' · ready'));
    // standard pads: A / right trigger fire, B turns about, bumpers roll, X boosts, left trigger brakes, Start pauses.
    // other sticks and pads: button 1 (trigger) fires, 2 turns about, 3 and 4 roll, 5 boosts, 6 brakes.
    const M_ = std ? { fire: [0, 7], turn: [1], rl: [4], rr: [5], boost: [2], brake: [6], start: [9] }
      : { fire: [0], turn: [1], rl: [2], rr: [3], boost: [4], brake: [5], start: [9, 7] };
    const any = a => a.some(i => now[i]), anyHit = a => a.some(hit), playing = H.playing();
    pad.x = playing ? x : 0; pad.y = playing ? y : 0; pad.fire = playing && any(M_.fire); pad.boost = playing && any(M_.boost); pad.brake = playing && any(M_.brake);
    if (pad.id !== gp.id) { pad.id = gp.id; if (playing) H.hint(std ? 'Controller ready · stick to fly · A or right trigger fires · bumpers roll · B turns about · X boosts · left trigger brakes' : 'Controller ready · stick to fly · button 1 fires · 2 turns about · 3 and 4 roll · 5 boosts · 6 brakes', 6); }
    if (now.some((v, i) => v && !pad.prev[i])) H.wake();
    if (menu) this.padMenu(menu, x, y, anyHit(M_.fire), anyHit(M_.turn), anyHit(M_.start), anyHit(M_.rl), anyHit(M_.rr), tNow); else this.padMark(null);
    if (!menu && playing) {
      if (anyHit(M_.start)) H.pause();
      if (anyHit(M_.rl)) this.roll = -1; if (anyHit(M_.rr)) this.roll = 1; if (anyHit(M_.turn)) this.turn = true;
      if (x || y || any(M_.fire)) { if (this.mouse.on) { this.mouse.on = false; this.showAim(false); } }
    }
    pad.prev = now;
  }
  /* ---- a controller in the menus ----
     The stick or D-pad moves a highlight from control to control (to whichever lies nearest in that direction). A or the trigger presses
     the highlighted control, B goes back, and Start does the screen's main thing (begin, resume). On a slider, left and right change
     its value. On the title screen the bumpers step through the difficulty levels.
     Until the highlight has been moved, A also does the main thing, so a button left selected by an earlier mouse click cannot be pressed unseen.
     The highlight is a mark of the game's own (class padsel), not the browser's focus ring: a browser stops drawing focus rings when its window is not the active one. */
  padFocus(el) { if (!el) return; document.body.classList.add('padnav'); try { el.focus(); if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {} }
  padMark(el) { if (this.padSel === el) return; if (this.padSel) this.padSel.classList.remove('padsel'); this.padSel = el; if (el) el.classList.add('padsel'); }
  padMenu(menu, x, y, ok, back, start, lb, rb, tNow) {
    const pad = this.pad, H = this.h, els = [...menu.querySelectorAll('button, input')].filter(el => !el.disabled && el.offsetParent !== null), shown = document.body.classList.contains('padnav');
    let cur = document.activeElement; if (!els.includes(cur)) cur = null;
    // one step for each push of the stick, then repeating while it is held
    const wide = Math.abs(x) > Math.abs(y), dx = wide ? (x > 0.6 ? 1 : x < -0.6 ? -1 : 0) : 0, dy = wide ? 0 : (y > 0.6 ? 1 : y < -0.6 ? -1 : 0), dir = dx + ',' + dy;
    let step = false; if (dir !== pad.mdir) { pad.mdir = dir; pad.mrep = tNow + 380; step = !!(dx || dy); } else if ((dx || dy) && tNow >= pad.mrep) { pad.mrep = tNow + 130; step = true; }
    if (step) {
      if (!cur) this.padFocus(menu.querySelector('[data-home]') || els[0]);
      else if (dx && cur.type === 'range' && shown) { if (dx > 0) cur.stepUp(); else cur.stepDown(); cur.dispatchEvent(new Event('input', { bubbles: true })); }
      else {
        // left and right follow reading order, so a row of buttons that wraps carries on at the next line; up and down go to whatever is nearest above or below
        let best = null, bs = 1e9;
        if (dx) best = els[els.indexOf(cur) + dx] || null;
        else {
          // measured where the page laid things out, before the poster's tilt: on the slanted poster the right-hand end of a row sits higher than its left
          const at = el => { let ax = el.offsetWidth / 2, ay = el.offsetHeight / 2; for (let e = el; e && e !== menu; e = e.offsetParent) { ax += e.offsetLeft; ay += e.offsetTop; } return [ax, ay]; };
          const [ax, ay] = at(cur);
          for (const el of els) { if (el === cur) continue; const [bx, by] = at(el), along = (by - ay) * dy, across = Math.abs(bx - ax); if (along < 4) continue; const s = along + across * 2.5; if (s < bs) { bs = s; best = el; } }
        }
        this.padFocus(best || cur);
      }
    }
    if (ok) { if (cur && shown) { if (cur.type !== 'range') cur.click(); } else H.menuMain(menu); }
    else if (start) H.menuMain(menu);
    else if (back) H.menuBack(menu);
    if (menu.id === 'title') { if (lb) H.stepDiff(-1); if (rb) H.stepDiff(1); }
    // the mark follows whatever is selected now (a press may have opened another screen, or rebuilt the difficulty buttons)
    const f = document.activeElement; this.padMark(document.body.classList.contains('padnav') && f && f !== document.body && f.closest && f.closest('.ov') ? f : null);
  }
}
