// Verbindung zwischen zwei Handys. Jedes schickt laufend seinen vollständigen Stand, nie nur eine Änderung:
// Geht eine Nachricht verloren, bringt die nächste alles mit.
// In Claude läuft das über den Raum der Seite, auf einer eigenen Adresse direkt von Handy zu Handy (WebRTC).
// Öffentliche Vermittler (MQTT, verschlüsselt) bringen die Handys zusammen und springen ein, wenn der direkte Weg nicht geht.

export const inClaude = !!window.claude?.use;
const ABC = 'abcdefghjknpqrstuvxyz23456789';   // ohne leicht verwechselbare und ohne sehr breite Zeichen
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), v => ABC[v % ABC.length]).join('');
export const cleanCode = s => (s || '').toLowerCase().replace(/^.*#?duell-/, '').replace(/[^a-z0-9]/g, '').replace(/0/g, 'o').replace(/1/g, 'l').slice(0, 5);
export const codeOk = s => /^[a-z0-9]{5}$/.test(s);
export const me = Array.from(crypto.getRandomValues(new Uint8Array(6)), v => v.toString(16).padStart(2, '0')).join('');

/* ---------- Claude: Raum der Seite ---------- */
let roomP = null, noOwn = false;
const getRoom = () => roomP ??= Promise.race([Promise.resolve(window.claude?.use?.('room') ?? null).catch(() => null), new Promise(ok => setTimeout(() => ok(null), 15000))]).then(r => { if (!r) roomP = null; return r; });
/** Wer hat die App gerade offen? onList([{id, name, code, busy}]). Gibt eine Funktion zum Beenden zurück */
export async function lobby(mine, onList) {
  const r = await getRoom(); if (!r) { onList(null); return { set() {}, stop() {} }; }
  let off = () => {}, dead = false; const set = m => { r.presence({ n: m.name || 'Handy', c: m.code, z: m.busy ? 1 : 0, u: me }).catch(() => {}); };
  try { set(mine); off = r.onPeers(({ peers }) => { if (!dead) onList(peers.filter(p => !p.sameTab && p.kind === 'viewer' && p.presence?.u && p.presence.u !== me).map(p => ({ id: String(p.presence.u), name: String(p.presence.n ?? 'Handy').slice(0, 18), code: cleanCode(String(p.presence.c ?? '')), busy: !!p.presence.z }))); }, () => onList(null)); } catch { onList(null); }
  return { set, stop() { dead = true; off(); r.presence({ n: null, c: null, z: null, u: null }).catch(() => {}); } };
}
async function viaRoom(code, h) {
  const base = await getRoom(); if (!base) throw Error('Claude lässt hier keine Verbindung zu. Beide müssen angemeldet sein, und wer eingeladen ist, braucht mehr als nur „Ansehen“.');
  /* Ein eigener Raum je Duell ist nicht überall erlaubt. Sonst läuft es im gemeinsamen Raum der Seite, unter dem Code. */
  let r = base, own = false; if (!noOwn) try { r = await base.join('duell-' + code); own = true; } catch { noOwn = true; }
  const key = own ? 'd' : 'd_' + code, offs = [], had = new Map();
  const take = peers => { for (const p of peers) { if (p.sameTab) continue; const d = p.presence?.[key]; if (d && typeof d === 'object') { if (d.id !== me) { had.set(p.peer, d.id); h.state(d); } } else if (had.has(p.peer)) { h.left(had.get(p.peer)); had.delete(p.peer); } } };
  offs.push(r.onPeers(({ peers, left }) => { take(peers); for (const p of left) { const d = p.presence?.[key]; if (d?.id && d.id !== me) h.left(d.id); } }, e => h.down(e.code)));
  offs.push(r.on('bild', m => { if (!m.sameTab && m.data?.c === code && m.data.id !== me) h.chunk(m.data); }, () => {}));
  offs.push(r.onConnection(ok => h.up(ok), () => {}));
  return { send: s => r.presence({ [key]: s }).catch(e => { if (/revoked|not_granted|disabled/.test(e?.code)) h.down(e.code); }), chunk: c => r.emit('bild', { ...c, c: code }).catch(() => {}), part: 2600, close() { offs.forEach(f => { try { f(); } catch { /* schon zu */ } }); r.presence({ [key]: null }).catch(() => {}); if (own) r.leave?.().catch(() => {}); } };
}

/* ---------- Eigene Adresse: MQTT über WebSocket ---------- */
const BROKERS = () => window.__broker ?? ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const utf = new TextEncoder(), tef = new TextDecoder();
const str = s => { const b = utf.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
const packet = (type, body) => { const L = []; let n = body.length; do { let d = n & 127; n >>= 7; if (n) d |= 128; L.push(d); } while (n); const o = new Uint8Array(1 + L.length + body.length); o[0] = type; o.set(L, 1); o.set(body, 1 + L.length); return o; };
class Mqtt {
  constructor(url, topic, on) { this.url = url; this.topic = topic; this.on = on; this.ok = false; this.dead = false; this.tries = 0; this.open(); }
  open() {
    if (this.dead) return; let w; try { w = new WebSocket(this.url, 'mqtt'); } catch { return; } w.binaryType = 'arraybuffer'; this.w = w; let buf = new Uint8Array(0);
    w.onopen = () => w.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 40, ...str('sk' + me + Math.random().toString(36).slice(2, 6))]));
    w.onmessage = e => {
      const a = new Uint8Array(e.data), b = new Uint8Array(buf.length + a.length); b.set(buf); b.set(a, buf.length); buf = b;
      for (;;) {
        if (buf.length < 2) return; let n = 0, k = 0, i = 1; for (;; i++) { if (i >= buf.length) return; n |= (buf[i] & 127) << k; k += 7; if (!(buf[i] & 128)) { i++; break; } } if (buf.length < i + n) return;
        const t = buf[0] >> 4, d = buf.slice(i, i + n); buf = buf.slice(i + n);
        if (t === 2) { if (d[1]) { w.close(); return; } w.send(packet(0x82, [0, 1, ...str(this.topic + '/+'), 0])); }
        else if (t === 9) { this.ok = true; this.tries = 0; this.on.up(); }
        else if (t === 3) { const l = d[0] << 8 | d[1]; this.on.msg(d.slice(2 + l)); }
      }
    };
    w.onclose = w.onerror = () => { if (this.w !== w) return; this.w = null; if (this.ok) { this.ok = false; this.on.up(); } if (!this.dead) setTimeout(() => this.open(), Math.min(15000, 900 * 1.8 ** this.tries++)); };
    clearInterval(this.ping); this.ping = setInterval(() => { if (this.ok) try { w.send(packet(0xc0, [])); } catch { /* wird neu verbunden */ } }, 18000);
  }
  pub(b) { if (this.ok && this.w?.readyState === 1 && this.w.bufferedAmount < 2e5) this.w.send(packet(0x30, [...str(this.topic + '/' + me), ...b])); }
  close() { this.dead = true; clearInterval(this.ping); try { this.w?.close(); } catch { /* egal */ } }
}
/* ---------- Direkte Verbindung (P2P): WebRTC-Datenkanal ----------
   Die Vermittler tragen nur den Verbindungsaufbau. Steht der Kanal, läuft alles direkt von Handy zu Handy. Klappt das nicht, bleibt es beim Vermittler. */
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
class Direct {
  constructor(signal, msg, change) { this.signal = signal; this.msg = msg; this.change = change; this.P = new Map(); this.dead = false; }
  get ok() { const t = performance.now(); for (const p of this.P.values()) if (p.dc?.readyState === 'open' && t - p.heard < 3500) return true; return false; }
  drop(id) { const p = this.P.get(id); if (!p) return; this.P.delete(id); clearTimeout(p.to); try { p.pc.close(); } catch { /* egal */ } this.change(); }
  make(id) {
    this.drop(id); const pc = new RTCPeerConnection({ iceServers: ICE }), p = { pc, dc: null, heard: 0, born: performance.now() }; this.P.set(id, p);
    pc.onconnectionstatechange = () => { if (/failed|closed/.test(pc.connectionState) && this.P.get(id) === p) this.drop(id); };
    p.to = setTimeout(() => { if (this.P.get(id) === p && p.dc?.readyState !== 'open') this.drop(id); }, 15000); return p;
  }
  wire(p, dc) { p.dc = dc; dc.onopen = () => { p.heard = performance.now(); this.change(); }; dc.onclose = () => this.change(); dc.onmessage = e => { const was = this.ok; p.heard = performance.now(); if (!was) this.change(); try { this.msg(JSON.parse(e.data)); } catch { /* kaputt */ } }; }
  async sdp(pc, d) { await pc.setLocalDescription(d); if (pc.iceGatheringState !== 'complete') await new Promise(ok => { setTimeout(ok, 1500); pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && ok()); }); return { t: pc.localDescription.type, s: pc.localDescription.sdp }; }
  /** Der andere ist da. Nur das Handy mit der kleineren Kennung bietet an, sonst kreuzen sich die Angebote */
  async meet(id) {
    if (this.dead || me > id || this.P.has(id) || this.P.size > 2 || !window.RTCPeerConnection) return;
    try { const p = this.make(id); this.wire(p, p.pc.createDataChannel('sk')); this.signal({ to: id, ...await this.sdp(p.pc, await p.pc.createOffer()) }); } catch (e) { console.warn('P2P', e); }
  }
  async got(from, d) {
    if (this.dead || d?.to !== me || !window.RTCPeerConnection) return;
    try {
      if (d.t === 'offer') { if (!this.P.has(from) && this.P.size > 2) return; const p = this.make(from); p.pc.ondatachannel = e => this.wire(p, e.channel); await p.pc.setRemoteDescription({ type: 'offer', sdp: d.s }); this.signal({ to: from, ...await this.sdp(p.pc, await p.pc.createAnswer()) }); }
      else { const p = this.P.get(from); if (p?.pc.signalingState === 'have-local-offer') await p.pc.setRemoteDescription({ type: 'answer', sdp: d.s }); }
    } catch (e) { console.warn('P2P', e); }
  }
  send(o) { const s = JSON.stringify(o); for (const p of this.P.values()) if (p.dc?.readyState === 'open') try { p.dc.send(s); } catch { /* egal */ } }
  close() { this.dead = true; for (const id of [...this.P.keys()]) this.drop(id); }
}
async function viaRelay(code, h) {
  /* Aus dem Code entstehen ein Kanalname, der nichts verrät, und ein Schlüssel. Die Vermittler sehen nur Zeichensalat. */
  const raw = await crypto.subtle.importKey('raw', utf.encode('sichtkontakt:' + code), 'PBKDF2', false, ['deriveBits']), bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: utf.encode('duell-v1'), iterations: 60000 }, raw, 384));
  const topic = 'sk1/' + Array.from(bits.slice(0, 16), v => v.toString(16).padStart(2, '0')).join(''), key = await crypto.subtle.importKey('raw', bits.slice(16, 48), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const seen = new Map(); let L = [];
  const take = o => { if (o.f === me) return; const q = o.f + o.k; if (o.k === 's') { if ((seen.get(q) ?? 0) >= o.q) return; seen.set(q, o.q); h.state(o.d); } else if (o.k === 'x') h.left(o.f); else if (o.k === 'b') h.chunk(o.d); };
  const msg = async b => { try { const o = JSON.parse(tef.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)))); if (o.k === 'r') { D.got(o.f, o.d); return; } take(o); if (o.k === 's' && o.f !== me && (!o.d?.vs || o.d.vs === me)) D.meet(o.f); } catch { /* fremde Nachricht */ } };
  const up = () => { h.up(L.some(m => m.ok) || D.ok); h.way?.(D.ok); }; L = BROKERS().map(u => new Mqtt(u, topic, { up, msg })); let q = Date.now();
  const relay = async o => { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, utf.encode(JSON.stringify(o)))), b = new Uint8Array(12 + c.length); b.set(iv); b.set(c, 12); L.forEach(m => m.pub(b)); };
  let lastRelay = 0, was = false; const D = new Direct(d => relay({ f: me, k: 'r', q: ++q, d }), take, up);
  /* Direkt senden, wenn es geht. Der Vermittler bekommt dann nur alle paar Sekunden ein Lebenszeichen, damit ein Neustart des anderen Handys auffällt */
  const put = async (k, d) => { const o = { f: me, k, q: ++q, d }, ok = D.ok, t = performance.now(); if (ok !== was) { was = ok; up(); } if (ok) D.send(o); if (!ok || k === 'x' || k === 's' && t - lastRelay > 3000) { lastRelay = t; await relay(o); } };
  return { send: s => put('s', s), chunk: c => put('b', c), part: 9000, close() { put('x', 0).finally(() => setTimeout(() => { D.close(); L.forEach(m => m.close()); }, 250)); } };
}

/* ---------- eine Verbindung ---------- */
export class Link {
  constructor(code, on) { this.code = code; this.on = on; this.rival = null; this.last = 0; this.state = null; this.live = false; this.parts = new Map(); this.closed = false; }
  async open() {
    const h = {
      state: d => {
        if (this.closed || typeof d?.id !== 'string') return;
        if (this.rival && this.rival !== d.id) { if (performance.now() - this.last < 9000) return; this.rival = null; }
        if (d.vs && d.vs !== me) { this.on.full?.(); return; }
        const fresh = !this.rival; this.rival = d.id; this.last = performance.now(); this.away = false; this.on.state?.(d, fresh);
      },
      left: id => { if (id === this.rival) { this.last = Math.min(this.last, performance.now() - 5000); } },
      up: ok => { this.live = ok; this.on.status?.(ok); if (ok && this.state) this.push(true); }, down: c => { this.live = false; this.on.status?.(false, c); },
      chunk: c => this.join(c), way: d => { if (d !== !!this.direct) { this.direct = d; this.on.way?.(d); } },
    };
    this.car = await (inClaude ? viaRoom(this.code, h) : viaRelay(this.code, h)); if (this.closed) { this.car.close(); return; }
    this.beat = setInterval(() => { this.push(true); const q = performance.now() - this.last; if (this.rival && q > 6500 && !this.away) { this.away = true; this.on.away?.(); } }, 1100);
  }
  /** neuen Stand setzen und sofort schicken */
  set(s) { this.state = { ...s, id: me, vs: this.rival ?? undefined }; this.push(); }
  push(beat) { if (!this.state || !this.car || this.closed) return; if (beat) this.state.b = (this.state.b ?? 0) + 1; this.state.vs = this.rival ?? undefined; this.car.send({ ...this.state }); }
  image(url) { if (!this.car || !url) return; const n = Math.ceil(url.length / this.car.part), k = Math.random().toString(36).slice(2, 7); let i = 0; const go = () => { if (i >= n || this.closed) return; this.car.chunk({ id: me, k, i, n, s: url.slice(i * this.car.part, (i + 1) * this.car.part) }); i++; setTimeout(go, 60); }; go(); }
  join(c) {
    if (!c || c.id !== this.rival || !(c.n > 0 && c.n < 60) || typeof c.s !== 'string') return; let p = this.parts.get(c.k); if (!p) { this.parts.clear(); this.parts.set(c.k, p = { n: c.n, a: [] }); } p.a[c.i] = c.s;
    if (p.a.filter(Boolean).length === p.n) { this.parts.delete(c.k); const u = p.a.join(''); if (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(u)) this.on.image?.(u); }
  }
  close() { this.closed = true; clearInterval(this.beat); this.car?.close(); }
}
