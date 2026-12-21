/* Fly together: the screen where a player invites a friend, or accepts an invitation, and the links that pass between them.

   There is no server to meet on (see rtc.js), so the two players carry the introductions themselves:
     whoever invites gets a link to send. Their friend opens it, accepts, and gets a reply link to send back.
     When the reply reaches the game that made the invitation, the two connect and the flight begins.
   A reply can reach that game three ways: pasted into the box here; opened in the same window (the page notices its address change);
   or opened in another tab of the same browser, which hands it over and can then be closed.

   Everything typed or pasted here, and anything in the page's address, is untrusted text: it is only ever passed to rtc.js, which
   checks it, or shown back as plain text. */

import { STORE } from './config.js';
import { RtcTransport, findCode } from './rtc.js';

const $ = id => document.getElementById(id);
const WHY = {
  'not a code': 'That does not look like one of the game’s links. Copy the whole link and try again.',
  'not an invitation': 'That is a reply, not an invitation. A reply goes back to whoever sent the invitation.',
  'not a reply': 'That is an invitation, not a reply. Your friend opens it and sends you a reply.',
  'no invitation': 'That reply answers an invitation this window did not make, or one already used. Make a new invitation.',
  'needs a newer browser': 'This browser is too old to read the link. Update it, or use another browser.'
};
const DAMAGED = 'The link was damaged on the way. Ask your friend to send it again.';
const NO_WAY = 'Could not connect. Some networks do not allow a direct connection, and a link only works once. Try a new invitation.';

export class Lobby {
  /** hooks: sound() the player has clicked, so sound may start · flying() is a flight under way · hosting() the transport of a flight
      this game is hosting, or null · host(transport, mode) begin, or carry on, as host · guest(transport) join the host's flight ·
      shown(id) which menu is now on screen */
  constructor(h) {
    this.h = h; this.can = RtcTransport.works; this.tr = null; this.mode = 'coop'; this.from = 'title'; this.view = 'menu'; this.invite = ''; this.asked = ''; this.role = ''; this.timer = 0; this.busy = false;
    this.courier = false;   // this tab was opened by a reply link, only to hand the reply to the tab that is waiting for it
    try { const m = localStorage.getItem(STORE + 'mode'); if (m === 'duel') this.mode = 'duel'; } catch (e) {}
    $('tgopen').addEventListener('click', () => this.open('title'));
    $('tginvite').addEventListener('click', () => this.open('pause'));
    $('tg-back').addEventListener('click', () => this.back());
    $('tg-invite').addEventListener('click', () => this.makeInvite());
    $('tg-have').addEventListener('click', () => { this.asked = ''; this.show('asked'); });
    $('tg-accept').addEventListener('click', () => this.accept());
    $('tg-decline').addEventListener('click', () => { this.asked = ''; this.show('menu'); if (this.from !== 'title') this.back(); });
    $('tg-connect').addEventListener('click', () => this.reply($('tg-in').value));
    $('tg-cancel').addEventListener('click', () => this.cancel());
    $('tg-copy').addEventListener('click', () => this.copy());
    $('tg-share').addEventListener('click', () => this.share());
    $('tg-in').addEventListener('paste', () => setTimeout(() => { if (this.role === 'host' && findCode($('tg-in').value)) this.reply($('tg-in').value); }, 0));   // a pasted reply needs no further click
    for (const b of $('tg-mode').querySelectorAll('button')) b.addEventListener('click', () => { this.mode = b.dataset.mode === 'duel' ? 'duel' : 'coop'; try { localStorage.setItem(STORE + 'mode', this.mode); } catch (e) {} this.syncMode(); });
    if (!navigator.share) $('tg-share').hidden = true;
    if (!this.can) { $('tg-about').textContent = 'Flying together is not possible in this window: it cannot make direct connections. Open the game at its own address, in a current browser.'; $('tg-invite').disabled = true; $('tg-have').disabled = true; }
    this.syncMode();
    // a reply opened in another tab of this browser is handed over to the tab that is waiting for it
    try { this.bc = new BroadcastChannel(STORE + 'reply'); this.bc.onmessage = e => { const d = e.data; if (d && typeof d.r === 'string') this.handed(d.r); else if (d && d.ok === true) this.delivered(); }; } catch (e) { this.bc = null; }
    addEventListener('storage', e => { if (e.key === STORE + 'reply') this.stored(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.stored(); });
    addEventListener('hashchange', () => this.readAddress());
    this.readAddress();
  }
  status(t) { $('tg-status').textContent = t || ''; }
  syncMode() { for (const b of $('tg-mode').querySelectorAll('button')) { const on = b.dataset.mode === this.mode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); } }
  show(view) {
    this.view = view; for (const v of ['menu', 'asked', 'swap']) $('tg-' + v).hidden = v !== view;
    if (view === 'menu') { $('tg-mode').hidden = this.h.flying(); $('tg-have').hidden = this.h.flying(); }
    if (view === 'asked') { const known = !!this.asked; $('tg-paste').hidden = known; $('tg-paste').value = ''; $('tg-asktext').textContent = known ? 'You have been invited to fly together.' : 'Paste the invitation your friend sent you.'; }
    const home = $('tg-' + view).querySelector('[data-home]'); if (home && !$('together').hidden) try { home.focus(); } catch (e) {}
  }
  /** Bring the screen up over the title or the pause menu. */
  open(from) {
    this.from = from; $(from).hidden = true; $('together').hidden = false; this.h.shown('together');
    if (this.asked && from === 'title') this.show('asked'); else if (this.role && this.view === 'swap') this.show('swap'); else { this.status(''); this.show('menu'); }
  }
  hide() { $('together').hidden = true; }
  back() { if ($('together').hidden) return; this.hide(); $(this.from).hidden = false; this.h.shown(this.from); const b = $(this.from === 'pause' ? 'resume' : 'start'); try { b.focus(); } catch (e) {} }
  /** A flight has ended or the player has gone back to the title: let go of any connection the game itself is not using. */
  reset() { clearTimeout(this.timer); this.tr = null; this.role = ''; this.invite = ''; this.view = 'menu'; }
  explain(e) { const m = e && e.message; return WHY[m] || DAMAGED; }

  /* ---- inviting ---- */
  async makeInvite() {
    if (!this.can || this.busy) return; this.busy = true; this.h.sound(); this.status('Writing the invitation…');
    try {
      const live = this.h.hosting();   // a flight this game already hosts: the new player joins that one
      if (live) this.tr = live; else if (!this.tr || this.role !== 'host') { if (this.tr) this.tr.close(); this.tr = new RtcTransport((id, what) => this.link(id, what)); }
      this.role = 'host'; this.tr.cancel();
      this.invite = location.origin + location.pathname + '#i=' + await this.tr.invite();
      $('tg-s1').innerHTML = '<b>1</b>'; $('tg-s1').append('Send this invitation to your friend.');
      $('tg-s2').innerHTML = '<b>2</b>'; $('tg-s2').append('They send a reply back. Open their link in this browser, or paste it here.');
      $('tg-out').value = this.invite; $('tg-in').value = ''; $('tg-in').hidden = false; $('tg-connect').hidden = false; $('tg-s2').hidden = false;
      this.show('swap'); this.status('Waiting for your friend’s reply.');
    } catch (e) { this.status('This browser could not write an invitation.'); }
    this.busy = false;
  }
  /** Whoever invited has been given a reply, by any of the three ways. */
  async reply(text) {
    const f = findCode(text); if (!this.tr || this.role !== 'host') return false;
    if (!f || f.kind === 'i') { this.status(WHY[f ? 'not a reply' : 'not a code']); return false; }
    this.h.sound(); this.status('Connecting…');
    try { await this.tr.accept(f.code); } catch (e) { this.status(this.explain(e)); return false; }
    clearTimeout(this.timer); this.timer = setTimeout(() => { if (this.role === 'host' && this.tr) { this.tr.cancel(); this.failed(); } }, 25000);
    return true;
  }
  cancel() { clearTimeout(this.timer); if (this.tr && this.tr !== this.h.hosting()) this.tr.close(); else if (this.tr) this.tr.cancel(); if (this.tr !== this.h.hosting()) this.tr = null; this.role = ''; this.status(''); this.show('menu'); if (this.from !== 'title') this.back(); }
  failed() { clearTimeout(this.timer); if (this.role === 'guest') { if (this.tr) this.tr.close(); this.tr = null; } this.role = ''; this.show('menu'); this.status(NO_WAY); }

  /* ---- being invited ---- */
  async accept() {
    if (!this.can || this.busy) return;
    const f = findCode(this.asked || $('tg-paste').value);
    if (!f || f.kind === 'r') { this.status(WHY[f ? 'not an invitation' : 'not a code']); return; }
    this.busy = true; this.h.sound(); this.status('Reading the invitation…');
    try {
      if (this.tr) this.tr.close();
      this.tr = new RtcTransport((id, what) => this.link(id, what)); this.role = 'guest';
      const link = location.origin + location.pathname + '#r=' + await this.tr.answer(f.code);
      this.asked = ''; $('tg-s1').textContent = 'Send this reply back to your friend. When they open it, you are connected.';
      $('tg-out').value = link; this.invite = link; $('tg-in').hidden = true; $('tg-connect').hidden = true; $('tg-s2').hidden = true;
      this.show('swap'); this.status('Waiting for your friend to open the reply. Keep this window open.');
    } catch (e) { if (this.tr) this.tr.close(); this.tr = null; this.role = ''; this.status(this.explain(e)); }
    this.busy = false;
  }

  /* ---- a connection opened, ended, or could not be made ---- */
  link(id, what) {
    if (what === 'open') {
      clearTimeout(this.timer);
      if (this.role === 'host') { this.status('Connected.'); const tr = this.tr; this.role = ''; this.view = 'menu'; this.hide(); this.h.host(tr, this.mode); }
      else if (this.role === 'guest') { this.status('Connected. Joining the flight…'); const tr = this.tr; this.h.guest(tr); }
    } else if (what === 'failed' && this.role && !$('together').hidden) this.failed();
  }
  /** The flight has begun (or been refused): this screen's part is over. */
  done(note) { clearTimeout(this.timer); this.role = ''; this.view = 'menu'; if (note) { this.show('menu'); this.status(note); } else this.hide(); }

  /* ---- links ---- */
  async copy() {
    const t = $('tg-out'); let ok = false;
    try { await navigator.clipboard.writeText(t.value); ok = true; } catch (e) { try { t.focus(); t.select(); ok = document.execCommand('copy'); } catch (e2) {} }
    this.status(ok ? 'Copied. Paste it into a message to your friend.' : 'Select the link above and copy it.');
  }
  share() { try { navigator.share({ title: 'Victory Over the Sun', text: this.role === 'guest' ? 'My reply. Open it and we are connected:' : 'Fly with me. Open this, accept, and send me back the reply it gives you:', url: $('tg-out').value }).catch(() => {}); } catch (e) {} }
  /** The page's own address may carry an invitation (#i=) or a reply (#r=): someone opened a link. */
  readAddress() {
    const h = location.hash; if (h.length < 4) return;
    const f = findCode(h); if (!f || !f.kind) return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}   // read once: a reload must not use it again
    if (f.kind === 'i') { if (this.h.flying()) return; this.asked = f.code; this.open('title'); this.status(this.can ? '' : 'This window cannot make direct connections. Open the link in a current browser.'); return; }
    if (this.role === 'host' && this.tr) { this.reply(f.code); return; }   // opened in the very window that is waiting for it
    // otherwise another tab of this browser is waiting: hand the reply over, and say so here
    this.courier = true; try { localStorage.setItem(STORE + 'reply', JSON.stringify({ c: f.code, t: Date.now() })); } catch (e) {}
    if (this.bc) try { this.bc.postMessage({ r: f.code }); } catch (e) {}
    this.open('title'); this.show('menu');
    this.status('Reply received. Go back to the window where you made the invitation: it connects by itself. This one can be closed.');
  }
  delivered() { if (!this.courier || this.role) return; this.status('Reply delivered: your friend is connecting. Go back to the window with your game. This one can be closed.'); }
  async handed(code) { if (this.role !== 'host' || !this.tr) return; if (await this.reply(code)) { try { localStorage.removeItem(STORE + 'reply'); } catch (e) {} if (this.bc) try { this.bc.postMessage({ ok: true }); } catch (e) {} } }
  /** A reply another tab left for this one (the hand-over can be missed while this tab sleeps in the background). */
  stored() {
    if (this.role !== 'host' || !this.tr) return;
    try { const o = JSON.parse(localStorage.getItem(STORE + 'reply') || 'null'); if (o && typeof o.c === 'string' && Date.now() - o.t < 600000) this.handed(o.c); } catch (e) {}
  }
}
