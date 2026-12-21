/* Sound: the original game's synth and step sequencer, carried over whole, with a few effects added for free flight.
   Every district has the theme of the original's matching sector: warm detuned pads, a pulsing bass, an echoing arpeggio and a wistful
   lead over 80s drums. A theme builds in layers each time round, and tightens up when a fight is on.
   Nothing here is a recording: every note and every effect is made on the spot. */

import { rand } from './util.js';

let ac = null, G = null, timer = null, step = 0, nextT = 0, cur = null, muted = false, held = false, loud = false, bossMode = false, mv = 0.7, sv = 0.7;
const bad = [], NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pc = (l, acc) => NOTE[l] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0);
const midiOf = s => { const m = /^([A-G])([#b]?)(\d)$/.exec(s); return 12 * (+m[3] + 1) + pc(m[1], m[2]); };
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
function chord(s) { const m = /^([A-G])([#b]?)(m|7)?$/.exec(s), p = pc(m[1], m[2]), q = m[3] || 'M'; return { bass: 36 + p, pad: 48 + p, tones: q === 'm' ? [0, 3, 7] : q === '7' ? [0, 4, 7, 10] : [0, 4, 7] }; }
// a melody is eight bars split by |; each note is name:length in sixteenths (16 to a bar); r is a rest
function leadMap(str, name) { const at = {}; let st = 0; str.split('|').forEach((bar, bi) => { let n = 0; bar.trim().split(/\s+/).forEach(tok => { const k = tok.split(':'), len = +k[1]; if (k[0] !== 'r') at[st] = [midiOf(k[0]), len]; st += len; n += len; }); if (n !== 16) bad.push(name + ' bar ' + (bi + 1) + ': ' + n + ' steps'); }); return at; }
const song = (name, bpm, chords, lead, o) => Object.assign({ name, bpm, chords: chords.split(' ').map(chord), leadAt: leadMap(lead, name), arp: [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 2, 1, 3] }, o);
/* in district order: void, proun, line, pattern, kino, tower, sun */
const SONGS = [
  song('void', 100, 'Am Am F F C C G Em',
    'E5:6 D5:2 C5:4 A4:4 | B4:4 C5:4 A4:8 | A4:6 G4:2 F4:4 A4:4 | C5:8 r:4 A4:2 C5:2 | E5:6 D5:2 C5:4 G4:4 | C5:4 D5:4 E5:8 | D5:6 C5:2 B4:4 G4:4 | B4:8 r:8'),
  song('proun', 108, 'Dm Bb F C Dm Bb Gm A',
    'D5:4 F5:4 E5:4 D5:4 | F5:6 D5:2 Bb4:8 | C5:4 A4:4 C5:4 F5:4 | E5:8 r:4 C5:4 | D5:4 F5:4 A5:6 G5:2 | F5:4 D5:4 F5:8 | G5:4 F5:4 D5:4 Bb4:4 | C#5:4 E5:4 A4:8', { arp: [0, 2, 1, 3, 0, 2, 1, 3, 2, 1, 3, 2, 0, 1, 2, 3] }),
  song('line', 104, 'Em Em C C Am Am B B',
    'B4:8 E5:8 | G5:6 F#5:2 E5:8 | E5:8 G5:8 | C5:4 E5:4 G5:8 | A4:8 C5:8 | E5:6 D5:2 C5:8 | B4:4 D#5:4 F#5:8 | F#5:8 r:8', { arp: [0, 3, 1, 4, 2, 5, 1, 4, 0, 3, 1, 4, 2, 5, 3, 1], sparse: true }),
  song('pattern', 116, 'F C Dm Bb F C Bb C',
    'A4:2 C5:2 F5:4 E5:2 D5:2 C5:4 | E5:4 G5:4 E5:4 C5:4 | D5:2 F5:2 A5:4 G5:2 F5:2 D5:4 | F5:4 D5:4 Bb4:8 | A4:2 C5:2 F5:4 A5:4 G5:4 | G5:4 E5:4 C5:4 E5:4 | D5:4 F5:4 Bb5:4 A5:4 | G5:8 C5:4 r:4', { kick2: true }),
  song('kino', 112, 'Cm Ab Eb Bb Cm Ab Fm G',
    'G4:4 C5:4 Eb5:6 D5:2 | C5:8 Ab4:4 C5:4 | Bb4:4 Eb5:4 G5:6 F5:2 | D5:8 r:4 Bb4:4 | G4:4 C5:4 Eb5:4 G5:4 | Ab5:6 G5:2 Eb5:8 | F5:4 Eb5:4 C5:4 Ab4:4 | B4:4 D5:4 G4:8', { arp: [0, 1, 2, 1, 3, 2, 1, 2, 0, 1, 2, 1, 4, 3, 2, 1] }),
  song('tower', 120, 'Gm Eb Bb F Gm Eb Cm D',
    'D5:2 D5:2 G5:4 F5:2 Eb5:2 D5:4 | Bb4:4 Eb5:4 G5:8 | F5:2 F5:2 Bb5:4 A5:2 G5:2 F5:4 | C5:4 F5:4 A5:8 | D5:2 D5:2 G5:4 Bb5:4 A5:4 | G5:4 Eb5:4 Bb4:8 | C5:4 Eb5:4 G5:4 Eb5:4 | F#5:4 A5:4 D5:8', { kick2: true }),
  song('sun', 126, 'Bm G D A Bm G Em F#',
    'F#5:4 B5:4 A5:2 G5:2 F#5:4 | D5:4 G5:4 B5:8 | A5:4 F#5:4 D5:4 F#5:4 | E5:8 C#5:4 E5:4 | F#5:4 B5:4 D6:6 C#6:2 | B5:8 G5:4 B5:4 | G5:4 E5:4 B4:4 E5:4 | A#4:4 C#5:4 F#5:8', { kick2: true })
];
// the original's last boss has a wordless "tra-la-la" in an oom-pah style, sung by a synthetic voice; it is kept here for a later finale
const TRALALA = song('tralala', 138, 'G G C G Am D G D',
  'D5:2 B4:2 G4:2 B4:2 D5:2 G5:2 D5:4 | E5:2 D5:2 B4:2 D5:2 G4:4 r:4 | E5:2 C5:2 G4:2 C5:2 E5:2 G5:2 E5:4 | D5:2 B4:2 G4:2 B4:2 D5:8 | C5:2 E5:2 A5:2 E5:2 C5:2 E5:2 A4:4 | F#5:2 D5:2 A4:2 D5:2 F#5:2 A5:2 F#5:4 | G5:2 F#5:2 E5:2 D5:2 C5:2 B4:2 A4:2 B4:2 | A4:2 D5:2 F#5:2 A5:2 G5:4 r:4', { polka: true });

function build(ctx) {
  const master = ctx.createGain(); master.gain.value = 0.85; const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; master.connect(comp); comp.connect(ctx.destination);
  const music = ctx.createGain(); music.gain.value = 0.6; music.connect(master); const sfx = ctx.createGain(); sfx.gain.value = 0.6; sfx.connect(master);
  const nl = ctx.sampleRate * 2, noise = ctx.createBuffer(1, nl, ctx.sampleRate), nd = noise.getChannelData(0); for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1;
  // reverb from a generated impulse, and a filtered echo
  const rev = ctx.createConvolver(), rl = Math.floor(ctx.sampleRate * 2.4), ir = ctx.createBuffer(2, rl, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let k = 0; k < rl; k++) { const x = (Math.random() * 2 - 1) * Math.pow(1 - k / rl, 2.6); lp += (x - lp) * 0.35; d[k] = lp; } }
  rev.buffer = ir; const revG = ctx.createGain(); revG.gain.value = 0.5; rev.connect(revG); revG.connect(music);
  const dly = ctx.createDelay(1.5); dly.delayTime.value = 0.36; const fb = ctx.createGain(); fb.gain.value = 0.34; const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2600;
  dly.connect(dlp); dlp.connect(fb); fb.connect(dly); dlp.connect(music);
  return { ctx, master, music, sfx, noise, rev, dly };
}
const env = (p, t, a, peak, hold, r) => { p.setValueAtTime(0.0001, t); p.exponentialRampToValueAtTime(peak, t + a); p.setValueAtTime(peak, t + a + hold); p.exponentialRampToValueAtTime(0.0001, t + a + hold + r); };
function tone(g, type, f, t, dur, peak, dest, f2, a) {
  const o = g.ctx.createOscillator(), v = g.ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  env(v.gain, t, a || 0.004, peak, 0, dur); o.connect(v); v.connect(dest); o.start(t); o.stop(t + dur + (a || 0.004) + 0.05); return v;
}
function hiss(g, t, dur, peak, type, f, q, dest, f2) {
  const s = g.ctx.createBufferSource(); s.buffer = g.noise; s.loop = true; const fl = g.ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur); fl.Q.value = q || 1;
  const v = g.ctx.createGain(); env(v.gain, t, 0.003, peak, 0, dur); s.connect(fl); fl.connect(v); v.connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.06); return v;
}
function send(g, node, dest, amt) { const s = g.ctx.createGain(); s.gain.value = amt; node.connect(s); s.connect(dest); }

/* ---- instruments ---- */
function pad(g, t, ch, dur, cut) {
  const f = g.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; f.Q.value = 0.6; const v = g.ctx.createGain(); env(v.gain, t, 0.3, 0.03, Math.max(0.05, dur - 0.45), 0.7); f.connect(v); v.connect(g.music); send(g, v, g.rev, 0.6);
  for (const iv of ch.tones.concat([12])) for (const det of [-7, 7]) { const o = g.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(ch.pad + iv); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + dur + 1.1); }
}
function bass(g, t, m, dur, peak) {
  const f = g.ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 4; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(220, t + Math.min(dur, 0.25)); const v = g.ctx.createGain(); env(v.gain, t, 0.005, peak || 0.2, 0, dur); f.connect(v); v.connect(g.music);
  for (const [ty, mm] of [['sawtooth', m], ['square', m - 12]]) { const o = g.ctx.createOscillator(); o.type = ty; o.frequency.value = hz(mm); o.connect(f); o.start(t); o.stop(t + dur + 0.06); }
}
function pluck(g, t, m, dur, peak) {
  const f = g.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(900, t + dur); const v = g.ctx.createGain(); env(v.gain, t, 0.004, peak, 0, dur); f.connect(v); v.connect(g.music); send(g, v, g.dly, 0.55);
  const o = g.ctx.createOscillator(); o.type = 'square'; o.frequency.value = hz(m); o.connect(f); o.start(t); o.stop(t + dur + 0.06);
}
function lead(g, t, m, dur, peak) {
  const f = g.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2400; f.Q.value = 1.2; const v = g.ctx.createGain(); env(v.gain, t, 0.02, peak, Math.max(0.01, dur - 0.1), 0.12); f.connect(v); v.connect(g.music); send(g, v, g.dly, 0.4); send(g, v, g.rev, 0.35);
  const lfo = g.ctx.createOscillator(), lg = g.ctx.createGain(); lfo.frequency.value = 5.6; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(hz(m) * 0.006, t + Math.min(0.35, dur)); lfo.connect(lg); lfo.start(t); lfo.stop(t + dur + 0.2);
  for (const [ty, det] of [['sawtooth', -5], ['square', 5]]) { const o = g.ctx.createOscillator(); o.type = ty; o.frequency.value = hz(m); o.detune.value = det; lg.connect(o.frequency); o.connect(f); o.start(t); o.stop(t + dur + 0.2); }
}
// a synthetic "la": a buzzing source through three vowel formants that slide open from an L
function voice(g, t, m, dur, peak) {
  const src = g.ctx.createOscillator(); src.type = 'sawtooth'; src.frequency.value = hz(m); const lfo = g.ctx.createOscillator(), lg = g.ctx.createGain(); lfo.frequency.value = 5.2; lg.gain.value = hz(m) * 0.008; lfo.connect(lg); lg.connect(src.frequency);
  const v = g.ctx.createGain(); env(v.gain, t, 0.03, peak, Math.max(0.01, dur - 0.09), 0.08); v.connect(g.music); send(g, v, g.rev, 0.3);
  for (const [f0, f1, q, amp] of [[330, 760, 7, 1], [1500, 1150, 9, 0.7], [2500, 2500, 10, 0.25]]) { const b = g.ctx.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.linearRampToValueAtTime(f1, t + 0.07); const a = g.ctx.createGain(); a.gain.value = amp; src.connect(b); b.connect(a); a.connect(v); }
  src.start(t); lfo.start(t); src.stop(t + dur + 0.15); lfo.stop(t + dur + 0.15);
}
const kick = (g, t) => { tone(g, 'sine', 140, t, 0.2, 0.85, g.music, 42); hiss(g, t, 0.012, 0.2, 'highpass', 3000, 1, g.music); };
const snare = (g, t, lvl) => { const v = hiss(g, t, 0.2, 0.3 * (lvl || 1), 'bandpass', 1900, 0.7, g.music); send(g, v, g.rev, 0.7); tone(g, 'triangle', 200, t, 0.09, 0.22 * (lvl || 1), g.music, 140); };
const hat = (g, t, lvl, open) => hiss(g, t, open ? 0.14 : 0.03, lvl, 'highpass', 7600, 1, g.music);
const tom = (g, t, f) => tone(g, 'sine', f, t, 0.2, 0.4, g.music, f * 0.6);
const stab = (g, t, ch, dur) => {
  const f = g.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1900; const v = g.ctx.createGain(); env(v.gain, t, 0.006, 0.06, 0, dur); f.connect(v); v.connect(g.music); send(g, v, g.rev, 0.3);
  for (const iv of ch.tones) { const o = g.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(ch.pad + 12 + iv); o.connect(f); o.start(t); o.stop(t + dur + 0.06); }
};
const bell = (g, t, m, peak) => { const v = tone(g, 'sine', hz(m), t, 0.35, peak, g.music); send(g, v, g.dly, 0.3); tone(g, 'sine', hz(m) * 3.01, t, 0.12, peak * 0.3, g.music); };

function playStep(g, s, abs, t, spb, boss) {
  const n = s.chords.length, bar = Math.floor(abs / 16), i = abs % 16, loop = Math.floor(bar / n), cb = bar % n, ch = s.chords[cb], L = s.leadAt[cb * 16 + i];
  if (s.polka) {   // oom-pah: bass on one and three, chord on two and four, a voice on top
    if (i === 0 || i === 8) { bass(g, t, ch.bass + (i === 8 ? 7 : 12), spb * 3, 0.24); kick(g, t); }
    if (i === 4 || i === 12) { stab(g, t, ch, spb * 2); snare(g, t, 0.55); }
    if (i % 2 === 0) hat(g, t, 0.05);
    if (L) { voice(g, t, L[0] - 12, L[1] * spb * 0.92, 0.5); if (loop % 2 === 1) bell(g, t, L[0] + 12, 0.05); }
    if (cb === n - 1 && i >= 12) tom(g, t, 200 - (i - 12) * 30);
    return;
  }
  const full = loop >= 1 || boss, leadOn = boss || (loop >= 2 && loop % 3 !== 0), brk = !boss && loop >= 3 && loop % 3 === 0;
  if (i === 0) pad(g, t, ch, spb * 16, boss ? 1800 : s.sparse ? 900 : 1200);
  if (full) { if (boss || i % 2 === 0) bass(g, t, ch.bass + (i === 6 || i === 14 ? 12 : 0), spb * (boss ? 0.9 : 1.7)); } else if (i === 0 || i === 8) bass(g, t, ch.bass, spb * 6);
  if (full) { if (i === 0 || i === 8 || (boss && (i === 4 || i === 12)) || (s.kick2 && i === 10)) kick(g, t); if (i === 4 || i === 12) snare(g, t); }
  if (i % 2 === 0 || boss) hat(g, t, i % 4 === 0 ? 0.1 : 0.055, i === 14);
  if (full && cb === n - 1 && i >= 12) tom(g, t, 190 - (i - 12) * 28);
  if (full && !(s.sparse && i % 2)) { const k = s.arp[i], len = ch.tones.length; pluck(g, t, ch.pad + 12 + ch.tones[k % len] + 12 * Math.floor(k / len) + (brk ? 12 : 0), spb * 0.9, brk ? 0.07 : 0.045); }
  if (boss && i === 0) stab(g, t, ch, spb * 3);
  if (leadOn && L) { lead(g, t, L[0], L[1] * spb * 0.95, 0.08); if (!boss && loop % 3 === 2) lead(g, t, L[0] + 12, L[1] * spb * 0.95, 0.028); }
}
const spbOf = () => 60 / (cur.bpm * (bossMode && !cur.polka ? 1.06 : 1)) / 4;
function tick() {
  if (!ac || !cur || ac.state !== 'running') return; const spb = spbOf();
  if (nextT < ac.currentTime) nextT = ac.currentTime + 0.05;
  while (nextT < ac.currentTime + 0.18) { try { playStep(G, cur, step, nextT, spb, bossMode); } catch (e) {} step++; nextT += spb; }
}
// iPhones leave the sound engine asleep ('suspended', or 'interrupted' after a call or a trip to another app) until a tap asks for it
function wake() { if (!ac || held || ac.state === 'running' || ac.state === 'closed') return; try { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
// An iPhone on silent mutes web games. The game goes along with that unless the player asks for sound anyway (the Sound button).
function session() { try { if (navigator.audioSession) navigator.audioSession.type = loud ? 'playback' : 'auto'; } catch (e) {} }
function init() {
  if (ac) { wake(); return; }
  session();
  try { const A = window.AudioContext || window.webkitAudioContext; ac = new A(); } catch (e) { ac = null; return; }
  G = build(ac); G.master.gain.value = muted ? 0 : 0.85; G.music.gain.value = 0.86 * mv; G.sfx.gain.value = 0.86 * sv; if (!timer) timer = setInterval(tick, 40);
  wake();
}

/* ---- sound effects, from the same synth ---- */
const SFX = {
  shoot(g, t) { tone(g, 'sawtooth', 1100 + rand(-60, 60), t, 0.07, 0.05, g.sfx, 240); hiss(g, t, 0.02, 0.05, 'highpass', 5000, 1, g.sfx); },
  eshoot(g, t) { tone(g, 'square', 520 + rand(-30, 30), t, 0.09, 0.05, g.sfx, 300); },   // an enemy's shot: lower and rounder than the player's
  bosshit(g, t) { tone(g, 'square', 260 + rand(-20, 20), t, 0.07, 0.15, g.sfx, 120); hiss(g, t, 0.05, 0.13, 'bandpass', 1400, 1.2, g.sfx); },
  hit(g, t) { tone(g, 'square', 1900 + rand(-200, 200), t, 0.04, 0.07, g.sfx, 900); hiss(g, t, 0.03, 0.1, 'bandpass', 3400, 2, g.sfx); },
  boom(g, t, v) { const n = hiss(g, t, 0.5 * v, 0.5 * Math.min(1.4, v), 'lowpass', 1400, 0.7, g.sfx, 60); send(g, n, g.rev, 0.5); tone(g, 'sine', 120, t, 0.35 * v, 0.5, g.sfx, 30); tone(g, 'sawtooth', 220, t, 0.16, 0.12, g.sfx, 55); },
  hurt(g, t) { tone(g, 'sawtooth', 160, t, 0.34, 0.35, g.sfx, 50); tone(g, 'sawtooth', 170, t, 0.34, 0.25, g.sfx, 46); hiss(g, t, 0.2, 0.3, 'lowpass', 900, 1, g.sfx, 120); tone(g, 'square', 880, t + 0.02, 0.07, 0.1, g.sfx); tone(g, 'square', 660, t + 0.11, 0.09, 0.1, g.sfx); },
  bump(g, t) { tone(g, 'sine', 110, t, 0.22, 0.5, g.sfx, 44); hiss(g, t, 0.12, 0.3, 'lowpass', 700, 1, g.sfx, 140); tone(g, 'square', 300, t, 0.05, 0.1, g.sfx, 120); },   // striking the scenery
  pickup(g, t) { [0, 4, 7, 12].forEach((iv, i) => { const v = tone(g, 'triangle', hz(72 + iv), t + i * 0.06, 0.16, 0.2, g.sfx); send(g, v, g.dly, 0.3); }); },
  roll(g, t) { hiss(g, t, 0.42, 0.22, 'bandpass', 380, 2.5, g.sfx, 2800); },
  uturn(g, t) { hiss(g, t, 1.1, 0.22, 'bandpass', 2600, 2.2, g.sfx, 300); tone(g, 'sawtooth', 90, t, 1.0, 0.12, g.sfx, 180, 0.2); },   // the half loop: a long whoosh over and down
  deflect(g, t) { tone(g, 'sine', 1568, t, 0.22, 0.16, g.sfx); tone(g, 'sine', 2349, t, 0.16, 0.1, g.sfx); },
  warn(g, t) { for (let i = 0; i < 3; i++) { tone(g, 'sawtooth', 360, t + i * 0.56, 0.5, 0.16, g.sfx, 720, 0.05); tone(g, 'sawtooth', 365, t + i * 0.56, 0.5, 0.1, g.sfx, 730, 0.05); } },   // a rising siren
  dart(g, t) { tone(g, 'sawtooth', 1500, t, 0.24, 0.05, g.sfx, 420); },
  alert(g, t) { [990, 990, 1320].forEach((f, i) => tone(g, 'sine', f, t + i * 0.16, i === 2 ? 0.22 : 0.08, 0.08, g.sfx)); },   // enemies sighted: three pips
  lock(g, t) { [1175, 1568].forEach((f, i) => tone(g, 'triangle', f, t + i * 0.055, 0.06, 0.11, g.sfx)); },   // the gun has caught an enemy: two quick rising pips
  // the finale of an ace: a held breath that swells for v seconds, cracks that climb in pitch, then the break (a deep drop, a long roar and a bright chord)
  charge(g, t, v) {
    const D = Math.max(0.3, v), o = g.ctx.createOscillator(), f = g.ctx.createBiquadFilter(), a = g.ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(46, t); o.frequency.exponentialRampToValueAtTime(190, t + D);
    f.type = 'lowpass'; f.frequency.setValueAtTime(180, t); f.frequency.exponentialRampToValueAtTime(3200, t + D); a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(0.2, t + D); a.gain.exponentialRampToValueAtTime(0.0001, t + D + 0.06);
    o.connect(f); f.connect(a); a.connect(g.sfx); o.start(t); o.stop(t + D + 0.1);
    const s = g.ctx.createBufferSource(), b = g.ctx.createBiquadFilter(), n = g.ctx.createGain(); s.buffer = g.noise; s.loop = true; b.type = 'bandpass'; b.Q.value = 3; b.frequency.setValueAtTime(240, t); b.frequency.exponentialRampToValueAtTime(6000, t + D);
    n.gain.setValueAtTime(0.0001, t); n.gain.exponentialRampToValueAtTime(0.15, t + D); n.gain.exponentialRampToValueAtTime(0.0001, t + D + 0.05); s.connect(b); b.connect(n); n.connect(g.sfx); s.start(t); s.stop(t + D + 0.1);
  },
  crack(g, t, v) { tone(g, 'square', 240 * Math.pow(1.122, v), t, 0.09, 0.13, g.sfx, 90); hiss(g, t, 0.16, 0.26, 'bandpass', 900 + v * 260, 1.4, g.sfx); tone(g, 'sine', 90, t, 0.2, 0.3, g.sfx, 40); },
  finale(g, t) {
    const n = hiss(g, t, 2.6, 0.6, 'lowpass', 5200, 0.6, g.sfx, 90); send(g, n, g.rev, 0.7); tone(g, 'sine', 150, t, 1.8, 0.66, g.sfx, 24); tone(g, 'sawtooth', 96, t, 1.1, 0.22, g.sfx, 30); hiss(g, t, 0.07, 0.36, 'highpass', 2500, 1, g.sfx);
    [50, 57, 62, 66, 69, 74].forEach(m => { const c = tone(g, 'sawtooth', hz(m), t + 0.03, 1.6, 0.05, g.sfx, null, 0.01); send(g, c, g.rev, 0.6); });
  },
  clear(g, t) { [[60, 64, 67], [67, 71, 74], [72, 76, 79]].forEach((c, i) => c.forEach(m => { const v = tone(g, 'sawtooth', hz(m), t + i * 0.22, i === 2 ? 0.7 : 0.2, 0.07, g.sfx, null, 0.02); send(g, v, g.rev, 0.5); })); },
  radio(g, t) { hiss(g, t, 1.5, 0.09, 'bandpass', 600, 3, g.sfx, 3200); [0.25, 0.45, 0.65, 1.05].forEach((d, i) => tone(g, 'sine', i === 3 ? 1320 : 990, t + d, i === 3 ? 0.28 : 0.09, 0.07, g.sfx)); }   // tuning in, then call-sign pips
};
function setSong(s) { cur = s; step = 0; if (ac && s) { G.dly.delayTime.value = Math.min(1.4, (60 / s.bpm / 4) * 3); nextT = ac.currentTime + 0.12; } }

export const AU = {
  init,
  vol(music, effects) { mv = music; sv = effects; if (G) { G.music.gain.value = 0.86 * mv; G.sfx.gain.value = 0.86 * sv; } },
  /** Play an effect. v is the effect's own size or pitch where it has one. gain (0..1) turns it down, for things heard from far off. */
  sfx(name, v = 1, gain = 1) {
    if (!ac || muted || ac.state !== 'running' || gain <= 0.02) return;
    try {
      let g = G;
      if (gain < 0.98) {   // a quieter copy of the mixer's inputs, for this one sound
        const mk = dest => { const n = ac.createGain(); n.gain.value = gain; n.connect(dest); return n; };
        g = { ctx: ac, noise: G.noise, music: G.music, sfx: mk(G.sfx), rev: mk(G.rev), dly: mk(G.dly) };
      }
      SFX[name](g, ac.currentTime + 0.005, v);
    } catch (e) {}
  },
  /** The theme for a district (0..6), or null for silence. Tuning to a new one is heard as a radio finding its station. */
  song(i) { const s = i == null ? null : SONGS[i]; if (s === cur) return; setSong(s); if (s) this.sfx('radio'); },
  /** A fight is on: the theme fills out and quickens. */
  boss(on) { bossMode = !!on; },
  mute(on) { muted = !!on; if (ac) G.master.gain.value = muted ? 0 : 0.85; },
  loud(on) { loud = !!on; session(); },
  wake,
  hold(on) { held = on; if (!ac) return; try { on ? ac.suspend() : wake(); } catch (e) {} },
  // test hook: render one sound effect off-line, through the same mixer, and report its level
  async testSfx(name, v, secs) {
    const sr = 22050, off = new OfflineAudioContext(2, Math.floor(sr * (secs || 3)), sr), g = build(off); g.music.gain.value = 0.86 * mv; g.sfx.gain.value = 0.86 * sv; SFX[name](g, 0.05, v === undefined ? 1 : v);
    const d = (await off.startRendering()).getChannelData(0); let peak = 0, sum = 0; for (let k = 0; k < d.length; k++) { const a = Math.abs(d[k]); if (a > peak) peak = a; sum += d[k] * d[k]; }
    return { name, peak: +peak.toFixed(3), rms: +Math.sqrt(sum / d.length).toFixed(4) };
  },
  // test hook: render a stretch of a theme off-line and report its level, so a silent or clipping track is caught without ears
  async test(i, secs, boss, fromLoop) {
    const s = i === 'tralala' ? TRALALA : SONGS[i], sr = 22050, off = new OfflineAudioContext(2, Math.floor(sr * secs), sr), g = build(off), spb = 60 / s.bpm / 4; let n = 0, errs = 0;
    for (let t = 0.05, st = (fromLoop || 0) * s.chords.length * 16; t < secs - 0.2; t += spb, st++) { try { playStep(g, s, st, t, spb, !!boss); n++; } catch (e) { errs++; bad.push(s.name + ': ' + e.message); } }
    for (const k of Object.keys(SFX)) { try { SFX[k](g, 0.3, 1); } catch (e) { errs++; bad.push('sfx ' + k + ': ' + e.message); } }
    const buf = await off.startRendering(), d = buf.getChannelData(0); let peak = 0, sum = 0; for (let k = 0; k < d.length; k++) { const a = Math.abs(d[k]); if (a > peak) peak = a; sum += d[k] * d[k]; }
    return { song: s.name, steps: n, errs, peak: +peak.toFixed(3), rms: +Math.sqrt(sum / d.length).toFixed(4), notes: Object.keys(s.leadAt).length, bad: bad.slice() };
  }
};
