/* The menus: the title, the pause screen and the settings, and the options a player's browser remembers.
   They are the original game's poster blocks. A controller walks them through Input.padMenu. */

import { STORE, DIFFS, DORDER } from './config.js';
import { AU } from './audio.js';

const $ = id => document.getElementById(id);
/** Only phones and tablets that mute web games in silent mode are offered "sound even on silent". */
export const CAN_LOUD = !!navigator.audioSession && navigator.maxTouchPoints > 0;

export class UI {
  /** hooks: { start(), resume(), quit(), getDiff(), setDiff(key), input, onOpts(opts) } */
  constructor(h) {
    this.h = h; this.from = 'title';
    this.opts = { music: 70, sfx: 70, shake: true, auto: true, mute: false, loud: false };   // loud: play even when an iPhone is on silent
    try { const o = JSON.parse(localStorage.getItem(STORE + 'opts') || '{}'); for (const k in this.opts) if (typeof o[k] === typeof this.opts[k]) this.opts[k] = o[k]; } catch (e) {}
    $('start').addEventListener('click', () => h.start());
    $('resume').addEventListener('click', () => h.resume());
    $('quit').addEventListener('click', () => h.quit());
    $('snd1').addEventListener('click', () => this.stepSound()); $('snd2').addEventListener('click', () => this.stepSound());
    $('opts1').addEventListener('click', () => this.open('title')); $('opts2').addEventListener('click', () => this.open('pause'));
    $('optsdone').addEventListener('click', () => this.close());
    $('optsfull').addEventListener('click', () => this.fullscreen());
    if (!document.documentElement.requestFullscreen) $('optsfull').hidden = true;   // iPhones have no fullscreen for web pages
    $('optform').addEventListener('submit', e => e.preventDefault());
    $('optform').addEventListener('input', e => {
      const o = this.opts, inp = h.input; o.music = +$('o-music').value; o.sfx = +$('o-sfx').value; o.shake = $('o-shake').checked; o.auto = $('o-auto').checked;
      inp.setSens(+$('o-sens').value / 100); inp.setInvert($('o-invert').checked);
      this.save(); this.apply(); this.syncOpts(); if (e.target && e.target.id === 'o-sfx') { AU.init(); AU.sfx('pickup'); }
    });
    this.apply(); this.renderDiff();
  }
  save() { try { localStorage.setItem(STORE + 'opts', JSON.stringify(this.opts)); } catch (e) {} }
  apply() { const o = this.opts; AU.vol(o.music / 100, o.sfx / 100); AU.mute(o.mute); AU.loud(o.loud && CAN_LOUD); this.syncSound(); this.h.onOpts(o); }

  /* the Sound button, on the title and pause screens: on → (on, even on silent, where the phone has a silent mode to respect) → off */
  syncSound() {
    const o = this.opts, loud = o.loud && CAN_LOUD, label = o.mute ? 'Sound · off' : loud ? 'Sound · on, even on silent' : 'Sound · on';
    const hint = o.mute || !CAN_LOUD ? '' : loud ? 'Playing even in silent mode.' : 'Hear nothing? Silent mode may be on. Tap Sound to play anyway.';
    $('snd1').textContent = $('snd2').textContent = label; $('sndhint1').textContent = $('sndhint2').textContent = hint;
  }
  stepSound() {
    const o = this.opts;
    if (o.mute) { o.mute = false; o.loud = false; } else if (CAN_LOUD && !o.loud) o.loud = true; else { o.mute = true; o.loud = false; }
    this.save(); this.apply(); AU.init(); if (!o.mute) setTimeout(() => AU.sfx('pickup'), 120);   // a chime, so the player can hear that it worked
  }
  toggleMute() { this.opts.mute = !this.opts.mute; this.save(); this.apply(); }

  syncOpts() {
    const o = this.opts, inp = this.h.input, sn = Math.round(inp.pad.sens * 100);
    $('o-music').value = o.music; $('o-music-v').textContent = o.music + '%'; $('o-sfx').value = o.sfx; $('o-sfx-v').textContent = o.sfx + '%';
    $('o-sens').value = sn; $('o-sens-v').textContent = sn + '%'; $('o-invert').checked = inp.invert; $('o-shake').checked = o.shake; $('o-auto').checked = o.auto;
  }
  open(from) { this.from = from; this.syncOpts(); $(from).hidden = true; $('settings').hidden = false; $('o-music').focus(); }
  close() { if ($('settings').hidden) return; $('settings').hidden = true; $(this.from).hidden = false; $(this.from === 'pause' ? 'resume' : 'start').focus(); }
  showOnly(id) { for (const k of ['title', 'pause', 'settings', 'together']) $(k).hidden = k !== id; }
  /** The menu on the screen now, if any. */
  menu() { for (const id of ['settings', 'together', 'pause', 'title']) { const el = $(id); if (!el.hidden) return el; } return null; }
  fullscreen() { try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); } catch (e) {} }

  /* difficulty: the original's four levels */
  renderDiff() {
    const el = $('diffsel'), had = el.contains(document.activeElement), cur = this.h.getDiff(); el.innerHTML = '';
    const lab = document.createElement('span'); lab.textContent = 'Difficulty'; el.appendChild(lab);
    for (const k of DORDER) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = DIFFS[k].ru + ' · ' + DIFFS[k].en;
      if (k === cur) { b.className = 'on'; b.setAttribute('aria-pressed', 'true'); }
      b.addEventListener('click', () => { this.h.setDiff(k); this.renderDiff(); }); el.appendChild(b);
    }
    if (had) { const on = el.querySelector('button.on'); if (on) on.focus(); }   // the buttons are rebuilt: keep the keyboard or controller highlight on the chosen one
  }
  stepDiff(d) { const i = Math.max(0, Math.min(DORDER.length - 1, DORDER.indexOf(this.h.getDiff()) + d)); this.h.setDiff(DORDER[i]); this.renderDiff(); }
  best(n) { $('hi').textContent = n ? 'Best score · ' + n.toLocaleString() : ''; }
}
