/* Connecting players' browsers directly, with no server of the game's own.

   A web page cannot simply be given an address to connect to. Two browsers can connect directly (WebRTC), but first each must be told
   how to reach the other and be given a one-time key. Usually a server passes those notes along. Here the players pass them themselves:
     the host's game writes an invitation (its addresses and key) and the host sends it to a friend, by text message or however they like;
     the friend's game reads it and writes a reply (its own addresses and key), which the friend sends back;
     the host's game reads the reply, and the two browsers connect. From then on everything flows straight between them.
   Each further player is invited the same way. They all connect to the host, whose game passes on what each says to the others.

   What this leans on, and what it cannot do:
     to learn its own public address a browser asks a public look-up service (STUN). Nothing else about the game goes there;
     some networks refuse direct connections, and with no relay server two players on such networks cannot connect;
     each player's browser learns the other's address. That is what "direct" means.

   An invitation or a reply is the browser's own connection note (SDP), packed small so it fits in a link. The packing loses nothing:
   what the other browser reads is, to the letter, what this one wrote (pack() checks that before handing a code out). A code that
   arrives is untrusted text: it is checked for size and shape before anything is done with it. */

import { randomId } from './net.js';

const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
const GATHER_MS = 3500;       // how long to wait for the browser to list its addresses
const MAX_CODE = 6000, MAX_NOTE = 12000, MAX_WIRE = 8200;
const ID_OK = /^[a-z0-9]{10}$/;

/* ---------------- packing ----------------
   Most of a connection note is the same every time. Each stock phrase below is swapped for a single character, the long key and the
   local names are stored as raw bytes rather than as text, and the result is compressed and written in letters safe for a link.
   New phrases may be added at the end only: the position of each is part of the format. */
const DICT = [
  '\r\na=candidate:', '\r\na=', '\r\n', ' 1 udp ', ' 1 tcp ', ' typ host generation 0', ' typ srflx raddr ', ' typ host', ' typ srflx', ' typ relay raddr ', ' rport ', ' generation 0',
  ' network-cost 999', ' network-id ', ' tcptype active', ' ufrag ', 'v=0', 'o=- ', ' IN IP4 ', ' IN IP6 ', 's=-', 't=0 0', 'group:BUNDLE 0', 'extmap-allow-mixed', 'msid-semantic: WMS',
  'msid-semantic:WMS *', 'm=application ', ' UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 ', 'c=IN IP6 ', 'ice-ufrag:', 'ice-pwd:', 'ice-options:trickle', 'fingerprint:sha-256 ',
  'setup:actpass', 'setup:active', 'setup:passive', 'mid:0', 'sctp-port:5000', 'max-message-size:262144', 'max-message-size:1073741823', 'sendrecv', '0.0.0.0', '127.0.0.1',
  'end-of-candidates', 'o=mozilla...THIS_IS_SDPARTA-', 'ice-options:trickle renomination', '192.168.', '10.0.', '2001:', 'fe80::'
];
const ORDER = DICT.map((w, i) => i).sort((a, b) => DICT[b].length - DICT[a].length);
const raw = hex => hex.match(/../g).map(h => String.fromCharCode(parseInt(h, 16))).join('');
const hexOf = (s, i, n) => { let o = ''; for (let k = 0; k < n; k++) o += (s.charCodeAt(i + k) & 255).toString(16).padStart(2, '0'); return o; };

/** A connection note with its stock phrases swapped out: a string of characters 0-255. null if the note uses characters this scheme needs for itself. */
function squeeze(note) {
  if (/[^\x09\x0a\x0d\x20-\x7e]/.test(note)) return null;
  const s = note.replace(/((?:[0-9A-F]{2}:){31}[0-9A-F]{2})|([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local/g,
    (m, key, a, b, c, d, e) => (key ? '\x1e' + raw(key.replace(/:/g, '')) : '\x1f' + raw(a + b + c + d + e)));
  let out = '';
  for (let i = 0; i < s.length;) {
    const ch = s.charCodeAt(i);
    if (ch === 0x1e) { out += s.substr(i, 33); i += 33; continue; }
    if (ch === 0x1f) { out += s.substr(i, 17); i += 17; continue; }
    let hit = -1; for (const k of ORDER) if (s.startsWith(DICT[k], i)) { hit = k; break; }
    if (hit >= 0) { out += String.fromCharCode(128 + hit); i += DICT[hit].length; } else { out += s[i]; i++; }
  }
  return out;
}
function unsqueeze(d) {
  let out = '';
  for (let i = 0; i < d.length;) {
    const ch = d.charCodeAt(i);
    if (ch === 0x1e) { if (i + 33 > d.length) throw new Error('cut short'); out += hexOf(d, i + 1, 32).toUpperCase().match(/../g).join(':'); i += 33; }
    else if (ch === 0x1f) { if (i + 17 > d.length) throw new Error('cut short'); const h = hexOf(d, i + 1, 16); out += h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20) + '.local'; i += 17; }
    else if (ch >= 128) { const w = DICT[ch - 128]; if (w === undefined) throw new Error('unknown phrase'); out += w; i++; }
    else { out += d[i]; i++; }
    if (out.length > MAX_NOTE) throw new Error('too long');
  }
  return out;
}
const CAN_ZIP = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
async function zip(bytes) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); }
/** Unpacks compressed bytes, giving up if they grow past `cap`: a small code must not be able to unpack into something enormous. */
async function unzip(bytes, cap) {
  const rd = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > cap) { try { rd.cancel(); } catch (e) {} throw new Error('too long'); } parts.push(value); }
  const out = new Uint8Array(n); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out;
}
function toLink(bytes) { let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function fromLink(text) { const s = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4)), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
const latin = s => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255; return b; };
const unlatin = b => { let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return s; };

/** Packs a connection note into a code. kind: 'i' an invitation, 'r' a reply. ids: who it is from and for (ten characters each).
    The first letter of a code says how it was packed: A plain, B with stock phrases swapped; lower case when it could not be compressed. */
export async function pack(kind, ids, note) {
  const d = squeeze(note), plain = new TextEncoder().encode(kind + ids + note);
  const tries = d !== null && unsqueeze(d) === note ? [['B', latin(kind + ids + d)], ['A', plain]] : [['A', plain]];   // the swapped form is used only if it reads back exactly
  for (const [mode, bytes] of tries) {
    const code = CAN_ZIP ? mode + toLink(await zip(bytes)) : mode.toLowerCase() + toLink(bytes);
    try { const back = await unpack(code); if (back.kind === kind && back.ids === ids && back.note === note) return code; } catch (e) { /* try the plainer form */ }
  }
  throw new Error('cannot pack');
}
/** Reads a code back. Throws if it is not one, or is damaged. */
export async function unpack(code) {
  if (typeof code !== 'string' || code.length < 8 || code.length > MAX_CODE || !/^[ABab][A-Za-z0-9_-]+$/.test(code)) throw new Error('not a code');
  const mode = code[0]; let bytes = fromLink(code.slice(1));
  if (mode === 'A' || mode === 'B') { if (!CAN_ZIP) throw new Error('needs a newer browser'); bytes = await unzip(bytes, MAX_NOTE + 64); }
  const text = mode === 'A' || mode === 'a' ? new TextDecoder().decode(bytes) : unlatin(bytes), kind = text[0], n = kind === 'i' ? 20 : kind === 'r' ? 10 : -1;
  if (n < 0 || text.length < n + 20) throw new Error('not a code');
  const ids = text.slice(1, 1 + n), body = text.slice(1 + n), note = mode === 'A' || mode === 'a' ? body : unsqueeze(body);
  if (!/^[a-z0-9]+$/.test(ids) || note.length > MAX_NOTE || note.slice(0, 2) !== 'v=') throw new Error('not a code');
  return { kind, ids, note };
}
/** Finds a code in whatever was pasted: a whole link, or the code alone. Returns { kind, code } or null. kind is 'i', 'r' or '' (not said). */
export function findCode(text) {
  const t = String(text || '').trim(); if (t.length > MAX_CODE + 400) return null;
  let m = /[#&?]([ir])=([ABab][A-Za-z0-9_-]{20,})/.exec(t); if (m) return { kind: m[1], code: m[2] };
  m = /^[ABab][A-Za-z0-9_-]{20,}$/.exec(t); return m ? { kind: '', code: t } : null;
}

function gathered(pc) {
  return new Promise(res => {
    if (pc.iceGatheringState === 'complete') return res();
    const done = () => { clearTimeout(to); pc.removeEventListener('icegatheringstatechange', check); res(); }, check = () => { if (pc.iceGatheringState === 'complete') done(); }, to = setTimeout(done, GATHER_MS);
    pc.addEventListener('icegatheringstatechange', check);
  });
}

/* ---------------- the transport ----------------
   One of these serves a game as host or as guest. To net.js it looks like any transport: send() reaches everyone in the room and
   onMessage says who spoke. A guest has one connection, to the host; the host has one to each guest and passes guests' words along. */
export class RtcTransport {
  /** onLink(id, what): a connection opened ('open'), ended ('closed') or could not be made ('failed') */
  constructor(onLink) { this.id = randomId(); this.role = ''; this.hostId = ''; this.links = new Map(); this.onMsg = null; this.onLink = onLink || null; }
  /** Can this browser, on this page, make direct connections at all? (Inside a preview frame, for one, it cannot.) */
  static get works() {
    try { if (typeof RTCPeerConnection !== 'function' || location.origin === 'null') return false; const pc = new RTCPeerConnection(); pc.close(); return true; } catch (e) { return false; }
  }
  open(onMessage) { this.onMsg = onMessage; }
  get count() { let n = 0; for (const L of this.links.values()) if (L.open) n++; return n; }
  send(text, mustArrive) {
    if (this.role === 'host') { const wire = this.id + '\n' + text; for (const L of this.links.values()) this.put(L, wire, mustArrive); }
    else { const L = this.links.get(this.hostId); if (L) this.put(L, text, mustArrive); }
  }
  put(L, wire, must) {
    const ch = must ? L.r : L.u; if (!L.open || !ch || ch.readyState !== 'open') return;
    try { if (!must && ch.bufferedAmount > 60000) return; ch.send(wire); } catch (e) { /* the connection is going; its close will say so */ }   // a report that cannot go at once is not worth queueing: a newer one follows
  }
  make(id) {
    const L = { id, pc: new RTCPeerConnection({ iceServers: ICE }), r: null, u: null, open: false, pending: true, over: false };
    // two channels, agreed in advance: one where everything arrives and in order, one where a late message is simply dropped
    L.r = L.pc.createDataChannel('r', { negotiated: true, id: 0 });
    L.u = L.pc.createDataChannel('u', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
    L.r.onmessage = e => this.got(L, e.data, true); L.u.onmessage = e => this.got(L, e.data, false);
    L.r.onopen = () => { if (L.over) return; L.open = true; L.pending = false; this.tell(L, 'open'); };
    const end = what => { if (L.over) return; L.over = true; const was = L.open; L.open = false; this.links.delete(L.id); try { L.pc.close(); } catch (e) {} this.tell(L, was ? 'closed' : what); };
    L.r.onclose = () => end('failed');
    L.pc.onconnectionstatechange = () => { const s = L.pc.connectionState; if (s === 'failed' || s === 'closed') end('failed'); };
    L.end = end; this.links.set(id, L); return L;
  }
  tell(L, what) { if (this.onLink) try { this.onLink(L.id, what); } catch (e) {} }
  got(L, data, must) {
    if (typeof data !== 'string' || data.length > MAX_WIRE || !this.onMsg) return;
    if (this.role === 'host') {
      this.onMsg(L.id, data);
      if (this.links.size > 1) { const wire = L.id + '\n' + data; for (const o of this.links.values()) if (o !== L) this.put(o, wire, must); }   // pass it on, marked with who said it
    } else if (data.charCodeAt(10) === 10) this.onMsg(data.slice(0, 10), data.slice(11));
  }

  /** Host: write an invitation for one more player. Resolves to the code to send them. */
  async invite() {
    if (this.role === 'guest') throw new Error('a guest cannot invite');
    this.role = 'host';
    const L = this.make(randomId());
    try { await L.pc.setLocalDescription(await L.pc.createOffer()); await gathered(L.pc); return await pack('i', this.id + L.id, L.pc.localDescription.sdp); }
    catch (e) { L.end('failed'); throw e; }
  }
  /** Host: read a guest's reply. The connection then opens by itself (onLink says when), or fails. Returns the guest's id. */
  async accept(code) {
    const o = await unpack(code); if (o.kind !== 'r') throw new Error('not a reply');
    const L = this.links.get(o.ids); if (!L || !L.pending || L.replied) throw new Error('no invitation');
    L.replied = true;
    try { await L.pc.setRemoteDescription({ type: 'answer', sdp: o.note }); } catch (e) { L.replied = false; throw e; }
    return L.id;
  }
  /** Host: forget invitations nobody has answered. */
  cancel() { for (const L of [...this.links.values()]) if (L.pending) { L.over = true; this.links.delete(L.id); try { L.pc.close(); } catch (e) {} } }
  /** Guest: read an invitation and write the reply to send back. The connection opens once the host has read it. */
  async answer(code) {
    const o = await unpack(code); if (o.kind !== 'i') throw new Error('not an invitation');
    const h = o.ids.slice(0, 10), g = o.ids.slice(10); if (!ID_OK.test(h) || !ID_OK.test(g) || h === g) throw new Error('not an invitation');
    this.close(); this.role = 'guest'; this.id = g; this.hostId = h;
    const L = this.make(h);
    try { await L.pc.setRemoteDescription({ type: 'offer', sdp: o.note }); await L.pc.setLocalDescription(await L.pc.createAnswer()); await gathered(L.pc); return await pack('r', g, L.pc.localDescription.sdp); }
    catch (e) { L.end('failed'); throw e; }
  }
  close() { for (const L of [...this.links.values()]) { L.over = true; try { L.pc.close(); } catch (e) {} } this.links.clear(); }
}
