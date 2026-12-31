// Duell: Stand beider Handys abgleichen, Runden, Tod und Sieg.
// Der Schütze entscheidet: Sein Handy rechnet den Treffer aus, zählt den Schaden und meldet dem anderen, wenn der erledigt ist.
import { FULL, LIFE, gun as spec, ZONES } from './config.js';
import * as A from './anzeige.js';
import * as T from './ton.js';
import { set, save } from './speicher.js';
import { read, known, PAINT } from './aussehen.js';
import { Link } from './verbindung.js';
import { capsules } from './ballistik.js';

const now = () => performance.now();
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const plain = h => h && { gun: h.gun, z: h.zone, m: +h.d.toFixed(1), ms: +(h.t * 1000).toFixed(0), f: +(h.drop * 100).toFixed(1), l: +(h.lead * 100).toFixed(1), g: +(h.gap * 100).toFixed(1), d: h.dmg };

export class Duel {
  constructor(game, on) { this.game = game; this.on = on; this.phase = 'warten'; this.round = 0; this.wins = [0, 0]; this.dealt = 0; this.healedBy = 0; this.miss = 0; this.last = null; this.kill = null; this.rival = null; this.ready = 0; this.seenHit = 0; this.hits = 0; }
  /* ---------- Verbindung ---------- */
  async connect(code) {
    this.link?.close(); this.code = code; this.rival = null;
    const L = this.link = new Link(code, {
      state: (d, fresh) => this.take(d, fresh), status: (ok, c) => this.on.status?.(ok, c), full: () => this.on.full?.(), way: () => this.on.change?.(),
      away: () => { this.on.away?.(); if (this.phase === 'kampf') A.note(`Verbindung zu ${this.rivalName} ist unterbrochen …`, 5000); },
      image: u => { this.picture = u; this.on.image?.(u); },
    });
    this.send(); await L.open();
  }
  close() { this.link?.close(); this.link = null; this.phase = 'aus'; clearInterval(this.count); }
  get rivalName() { return String(this.rival?.n || 'Gegner').slice(0, 14); }
  send() {
    const look = read(set.look); this.link?.set({ n: (set.name || 'Spieler').slice(0, 14), ph: this.phase, r: this.round, rd: this.ready, dl: this.dealt, hl: this.healedBy, ms: this.miss, ht: this.last ? { ...this.last, i: this.hits } : null, kx: this.kill, w: this.wins[0], cd: set.hide, tl: look.oben[0] ?? '' });
  }
  take(d, fresh) {
    const old = this.rival; this.rival = d; if (fresh) this.on.join?.();
    if (d.tl && d.tl !== this.sleeve && PAINT[d.tl]) { this.sleeve = d.tl; this.game.stage.sleeves(rgb(PAINT[d.tl]).map(v => Math.min(1.25, (v * 1.1 + .06) ** 1.6 * 1.6 + .03))); }   // meine Ärmel in der Farbe, die der andere bei mir sieht
    if (this.ready > this.round && d.rd === this.ready && (this.phase === 'bereit' || this.phase === 'ende')) this.begin(this.ready);
    if (d.rd > this.round + 1 && this.phase !== 'kampf') { /* der andere ist schon weiter, z. B. nach Neuladen */ this.round = d.rd - 1; if (this.ready) { this.ready = d.rd; this.send(); this.begin(d.rd); } }
    if (this.phase === 'kampf' && d.r === this.round) {
      if (d.ht && d.ht.i > this.seenHit) { this.seenHit = d.ht.i; this.struck(d.ht); }
      if (d.ms > (this.seenMiss ?? 0)) { this.seenMiss = d.ms; T.play('ping', { gain: .55, pan: Math.random() * 1.6 - .8 }); }
      if (d.kx?.r === this.round) return this.die(d.kx);
    } else if (this.phase === 'ende' && this.kill?.r === this.round && d.kx?.r === this.round && !this.draw && now() - this.killAt < 1600) { this.draw = true; this.wins[0]--; this.on.end?.('remis', this.kill, d.kx); this.send(); }
    if (old && old.ph !== d.ph || fresh || old?.rd !== d.rd) this.on.change?.();
  }
  /* ---------- Runde ---------- */
  setReady() { this.ready = this.round + 1; if (this.phase !== 'ende') this.phase = 'bereit'; this.send(); if (this.rival?.rd === this.ready) this.begin(this.ready); else this.on.change?.(); }
  begin(r) {
    if (this.phase === 'zaehlen' || this.phase === 'kampf') return; { const l = read(set.look); A.colors(['kopf', 'oben', 'unten'].flatMap(k => l[k].slice(0, 1)).map(n => PAINT[n])); }
    this.round = r; this.phase = 'zaehlen'; this.dealt = this.healedBy = this.miss = this.hits = 0; this.last = this.kill = null; this.seenHit = this.seenMiss = 0; this.draw = false; this.picture = null; this.killCam = null; this.spot = null; this.send(); this.on.count?.();
    let n = Math.max(3, Math.min(30, this.rival?.id < this.link?.state?.id ? this.rival.cd || 10 : set.hide || 10)); const tick = () => { if (n > 0) { A.big(String(n), n > 3 ? 'Geht in Deckung!' : 'Gleich geht’s los', 1050); T.play('zaehl', { gain: n > 3 ? .45 : .9, rate: n > 3 ? .8 : 1 }); n--; } else { clearInterval(this.count); A.big('LOS!', '', 900); T.play('los'); this.phase = 'kampf'; this.game.start(this); this.send(); this.on.fight?.(); } };
    clearInterval(this.count); this.count = setInterval(tick, 1000); tick();
  }
  hp() { return Math.max(0, FULL - (this.rival?.r === this.round ? this.rival.dl || 0 : 0) + this.healedBy); }
  hpRival() { return Math.max(0, FULL - this.dealt + (this.rival?.r === this.round ? this.rival.hl || 0 : 0)); }
  healed(n) { const h = this.hp(); this.healedBy += Math.min(n, Math.max(0, LIFE - h)); this.send(); }
  /* ---------- was der Spielkern wissen will ---------- */
  people() { return this.phase === 'kampf' ? this.game.eyes.persons : []; }
  mine(p) { return p.mine; }
  fired() {}
  missed({ close, hit }) { if (!hit && close < .55) { this.miss++; this.send(); } }
  /** eigene Kugel hat jemanden getroffen */
  hit(h) {
    if (this.phase !== 'kampf') return null;
    if (!h.target.mine) { if (now() - (this.wrong ?? 0) > 1500) { this.wrong = now(); A.say('Falsche Person!'); this.wrongs = (this.wrongs ?? 0) + 1; if (this.wrongs === 3) A.note('Ist das doch dein Gegner? Stell im Menü unter Einstellungen die Beschreibung auf „Egal“.', 6500); } return 'fremd'; }
    const before = this.hpRival(), shield = before > LIFE; this.dealt += h.dmg; this.hits++; this.last = plain(h); const after = this.hpRival();
    if (shield && after <= LIFE) { T.play('bruch'); const b = h.body; if (b) { const c = b.C.find(q => q[0] === 'rumpf') ?? b.C[0]; this.game.stage.shatter((c[1][0] + c[2][0]) / 2, (c[1][1] + c[2][1]) / 2 + .15 * b.m, b.m); } A.say('Schild gebrochen!', 900); }
    if (h.zone === 'kopf' && after > 0) A.say('Kopftreffer!', 800);
    if (after <= 0) this.win(h); else this.send(); return shield ? 'schild' : 'leben';
  }
  /* ---------- Sieg: dieses Handy hat entschieden ---------- */
  win(h) {
    this.kill = { r: this.round, ...plain(h), hits: this.hits, shots: this.game.stats.shots }; this.killAt = now(); this.phase = 'ende'; this.wins[0]++; this.killCam = this.photo(h); this.send(); save({ wins: set.wins + 1 });
    const st = this.game.stage; if (h.body) st.dissolve(capsules(h.body.k, h.body.m), h.body.m); A.mark('aus'); T.play('sieg', { gain: .9, jitter: 0 }); this.game.stop(); st.lower = 0; A.big('ERLEDIGT', this.rivalName, 1300);
    if (set.cam) this.link?.image(this.killCam); setTimeout(() => { if (this.phase === 'ende' && !this.draw) this.on.end?.('sieg', this.kill); }, 1250);
  }
  /* ---------- Treffer am eigenen Körper: gemeldet vom anderen Handy ---------- */
  struck(h) { const hp = this.hp(), d = Number(h.d) || 0; A.flash('rot', Math.min(1, .45 + d / 90)); T.play(hp > LIFE ? 'schild' : 'autsch', { gain: .9, rate: .8 }); if (hp <= LIFE && hp + d > LIFE) { T.play('bruch', { gain: .8 }); A.say('Dein Schild ist weg!'); } this.game.stage.hurt(Math.min(1.4, d / 40)); try { navigator.vibrate?.([30, 30, 60]); } catch { /* egal */ } }
  die(k) {
    const both = this.kill?.r === this.round; this.phase = 'ende'; this.wins[1] = Math.max(this.wins[1] + (both ? 0 : 1), 0); this.game.stop(); this.killer = k; this.send();
    if (both) return; this.game.stage.lower = 1; this.game.stage.hurt(1.5); T.play('tod', { gain: .75, jitter: 0 }); A.danger(0); this.on.end?.('tod', k);
  }
  /** Bild vom entscheidenden Schuss: so hat der Schütze den Gegner gesehen, mit den Einschlägen */
  photo(h) {
    try {
      const { eyes: E, cam } = this.game, S = E.snap, b = h.body, p = E.shift(cam.t), c = document.createElement('canvas'), W = c.width = 300, H = c.height = 400, x = c.getContext('2d'), mid = b.C.find(q => q[0] === 'rumpf') ?? b.C[0], hit = h.points[0], [ex, ey] = cam.dir(1, 1);
      /* Ausschnitt um Oberkörper und Einschlag, nie größer als das Kamerabild und nie darüber hinaus */
      const R = Math.min(.72 * b.m, ey, ex / .75), hold = (v, r, e) => Math.max(-e + r, Math.min(e - r, v)), near = (v, g, r) => Math.max(g - r, Math.min(g + r, v));
      const cx = hold(near((mid[1][0] + mid[2][0]) / 2 + p[0], hit[0] + p[0], R * .5), R * .75, ex), cy = hold(near((mid[1][1] + mid[2][1]) / 2 + p[1] - .04 * b.m, hit[1] + p[1], R * .75), R, ey), a = cam.uv(cx - R * .75, cy - R), e = cam.uv(cx + R * .75, cy + R);
      x.fillStyle = '#1a252b'; x.fillRect(0, 0, W, H); x.imageSmoothingQuality = 'high'; x.drawImage(S, a[0] * S.width, a[1] * S.height, (e[0] - a[0]) * S.width, (e[1] - a[1]) * S.height, 0, 0, W, H);
      const q = H / (2 * R), to = v => [(v[0] + p[0] - cx) * q + W / 2, (v[1] + p[1] - cy) * q + H / 2]; x.lineCap = 'round'; x.globalAlpha = .5; x.strokeStyle = '#8cccf6'; x.lineWidth = 2; for (const [, u, v] of b.C) { x.beginPath(); x.moveTo(...to(u)); x.lineTo(...to(v)); x.stroke(); } x.globalAlpha = 1;
      for (const g of h.points) { const [u, v] = to(g), cr = () => { x.beginPath(); x.moveTo(u - 15, v); x.lineTo(u + 15, v); x.moveTo(u, v - 15); x.lineTo(u, v + 15); x.stroke(); x.beginPath(); x.arc(u, v, 9, 0, 7); x.stroke(); }; x.strokeStyle = '#0e1519'; x.lineWidth = 7; cr(); x.strokeStyle = '#ff6a2b'; x.lineWidth = 3.5; cr(); }
      return c.toDataURL('image/jpeg', .62);
    } catch (e) { console.warn('Bild', e); return null; }
  }
  /* ---------- Anzeige je Bild ---------- */
  frame() {
    const { eyes: E, cam, stage } = this.game, T_ = E.persons.find(p => p.mine), t = now(), seen = T_ && E.fresh(T_, 420, t); A.theirs(this.hpRival(), this.rivalName, seen, seen ? 1 / T_.m : 0, this.link?.away); const hp = this.hp(); A.mine(hp); A.text(A.ui.stand2, `${this.wins[0]} : ${this.wins[1]}`);
    if (this.phase === 'kampf' && hp > 0 && hp <= 35) { if (t - (this.beatT ?? 0) > 950) { this.beatT = t; T.play('herz', { gain: .7 }); } A.danger(.3 + .16 * Math.sin(t / 150)); this.red = true; } else if (this.red) { A.danger(0); this.red = false; }
    if (seen) this.spot = { x: T_.c[0], y: T_.c[1], t }; { const s = this.spot, o = E.off; if (!seen && s && this.phase === 'kampf' && t - s.t < 7000) { const p = cam.at(s.x + o[0], s.y + o[1]); A.arrow(p[0], p[1], cam.W, cam.H); } else A.arrow(); }
    if (seen && this.phase === 'kampf') { const k = E.nowK(T_, t), top = Math.min(...k.slice(0, 7).filter(q => q[2] > .2).map(q => q[1]), 9); if (top < 9) { const c = cam.at((k[5][0] + k[6][0]) / 2, top - .2 * T_.m); A.tag('gegner', { x: c[0] + stage.kick[0], y: c[1] - 34 + stage.kick[1], name: this.rivalName, hp: this.hpRival() }); } }
  }
}
export function table(k) { if (!k) return ''; const g = spec(k.gun), n = (v, d = 1) => A.de(Number(v) || 0, d); return [['Waffe', `${g.name}`], ['Getroffen', ZONES[k.z] ?? 'Körper'], ['Entfernung', `${n(k.m)} m`], ['Flugzeit', `${n(k.ms, 0)} ms`], ['Fallhöhe', `${n(k.f)} cm`], ['Vorhalt', `${n(k.l)} cm`], ['Schaden', n(k.d, 0)]].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join(''); }
export { known };
