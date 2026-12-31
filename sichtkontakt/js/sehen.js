// Sehen: lässt die Netze im Takt laufen und führt Personen und Gegenstände zwischen den Messungen nach.
// Orte werden als „Weltrichtung“ gespeichert (Bildrichtung minus Kameraschwenk), damit sie beim Drehen stehen bleiben.
import { poseNet, fineNet, objNet, iou } from './nn.js';
import { perMetre, capsules, SURE, len, mid } from './ballistik.js';
import { probe, match, known } from './aussehen.js';
import { thing } from './dinge.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), now_ = () => performance.now(), wait = ms => new Promise(r => setTimeout(r, ms));
const canvas = (w = 1, h = 1) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
let ids = 1;

export class Eyes {
  constructor(cam, pan) {
    this.cam = cam; this.pan = pan; this.persons = []; this.things = [];
    this.want = { person: false, things: [], look: null, strict: 'normal', height: 1.75, all: false };
    this.net = {}; this.part = { pose: 0, fein: 0, obj: 0 }; this.err = {}; this.run = false; this.hz = { p: 0, o: 0 }; this.ms = { p: 0, o: 0 };
    this.snap = canvas(); this.sx = this.snap.getContext('2d'); this.a = canvas(); this.f = canvas(256, 256); this.o = canvas(); this.c = canvas(56, 96); this.cx = this.c.getContext('2d', { willReadFrequently: true });
    this.n = 0; this.on = {}; this.seenAll = [];
  }
  /* ---------- Laden ---------- */
  load(name) {
    const make = { pose: poseNet, fein: fineNet, obj: objNet }[name];
    return this.net[name + 'P'] ??= make(p => { this.part[name] = p; this.on.part?.(); }).then(n => { this.net[name] = n; this.on.part?.(); return n; }).catch(e => { console.warn(name, e); this.err[name] = e; this.net[name + 'P'] = null; this.on.part?.(); throw e; });
  }
  get ready() { return !!this.net.pose; }
  /* ---------- Takt ---------- */
  start() { if (this.run) return; this.run = true; this.loop(); }
  stop() { this.run = false; }
  async loop() {
    const my = this.turn = (this.turn ?? 0) + 1;
    while (this.run && my === this.turn) {
      const w = this.want, t0 = now_(); let did = false;
      if (this.cam.on && !document.hidden && this.cam.frames !== this.lastFrame) {
        this.busy = true; const goP = w.person && this.net.pose, goO = (w.things.length || w.all) && this.net.obj;
        try {
          if (goP && (!goO || this.n % 3)) { await this.stepPerson(); did = true; }
          else if (goO) { await this.stepThings(); did = true; }
        } catch (e) { console.warn('Erkennung', e); this.err.run = e; await wait(300); }
        this.n++; this.busy = false;
      }
      this.tidy();
      /* der Grafikkarte Luft für das Spielbild lassen; nach einem Schuss sofort weiter */
      await wait(did ? (this.hurry > now_() ? 1 : clamp((now_() - t0) * .3, 6, 70)) : 12);
    }
  }
  urgent() { this.hurry = now_() + 500; }
  grab() {
    const { cam } = this, s = Math.min(1, 960 / cam.long), w = Math.round(cam.w * s), h = Math.round(cam.h * s);
    if (this.snap.width !== w || this.snap.height !== h) { this.snap.width = w; this.snap.height = h; }
    this.lastFrame = cam.frames; this.sx.drawImage(cam.img, 0, 0, w, h);
    const t = cam.t || now_(); return { t, p: this.shift(t), w, h, s };
  }
  shift(t) { const a = this.pan.at(t), K = this.cam.K; return [a[0] * K, a[1] * K]; }
  get off() { const K = this.cam.K; return [this.pan.pos[0] * K, this.pan.pos[1] * K]; }
  /* Ausschnitt (Mitte u, v und Anteil z der Bildseiten) auf eine Fläche mit durch 32 teilbaren Seiten malen */
  crop(cv, g, long, u = .5, v = .5, z = 1) {
    const s = long / Math.max(g.w, g.h), dw = Math.round(g.w * s), dh = Math.round(g.h * s), W = Math.ceil(dw / 32) * 32, H = Math.ceil(dh / 32) * 32;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    u = clamp(u, z / 2, 1 - z / 2); v = clamp(v, z / 2, 1 - z / 2);
    const x = cv.getContext('2d'); x.fillStyle = '#777'; x.fillRect(0, 0, W, H); x.imageSmoothingQuality = 'medium';
    x.drawImage(this.snap, (u - z / 2) * g.w, (v - z / 2) * g.h, z * g.w, z * g.h, 0, 0, dw, dh);
    return (a, b) => this.cam.dir(u - z / 2 + a * W / dw * z, v - z / 2 + b * H / dh * z);
  }
  /* ---------- Personen ---------- */
  /* Langsame Geräte messen seltener. Dann gelten Personen entsprechend länger als gesehen. */
  get slow() { return Math.max(1, Math.min(6, this.ms.p / 130)); }
  fresh(p, ms, t = now_()) { return t - p.t < ms * this.slow; }
  get target() { return this.want.look ? this.persons.find(p => p.mine) : this.persons.reduce((a, b) => (!a || b.conf > a.conf ? b : a), null); }
  async stepPerson() {
    const g = this.grab(), t0 = now_(), T = this.target, fresh = T && g.t - T.t < 450 * this.slow && this.net.fein && T.conf > .25, close = this.persons.some(p => p.m > .3 && this.fresh(p, 900));
    let found;
    if (fresh && this.n % 6) {
      /* bekannte Person: nur noch den vergrößerten Ausschnitt genau messen */
      const k = this.nowK(T, g.t, g.p), P = k.filter(q => q[2] > .15); let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const [x, y] of P.length > 3 ? P : k) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const R = Math.max((x1 - x0) / 2, (y1 - y0) / 2, .12 * T.m) * 1.28 + .05 * T.m, [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2], a = this.cam.uv(cx - R, cy - R), b = this.cam.uv(cx + R, cy + R), x = this.f.getContext('2d');
      x.fillStyle = '#777'; x.fillRect(0, 0, 256, 256); x.imageSmoothingQuality = 'medium'; const [ax, ay, bw, bh] = [a[0] * g.w, a[1] * g.h, (b[0] - a[0]) * g.w, (b[1] - a[1]) * g.h];
      const L = Math.max(0, ax), O = Math.max(0, ay), Rr = Math.min(g.w, ax + bw), U = Math.min(g.h, ay + bh); if (Rr > L && U > O) x.drawImage(this.snap, L, O, Rr - L, U - O, (L - ax) / bw * 256, (O - ay) / bh * 256, (Rr - L) / bw * 256, (U - O) / bh * 256);
      const r = await this.net.fein.run(this.f), q = r.map(([u, v, s]) => [cx - R + u * 2 * R, cy - R + v * 2 * R, s]), good = q.reduce((s, c) => s + c[2], 0) / 17;
      if (good > .2) this.put(T, q, g, good); else T.bad = (T.bad ?? 0) + 1;
    } else {
      /* Suche: ganzes Bild, dazwischen die vergrößerte Mitte, wo das Fadenkreuz steht (für weit entfernte Personen) */
      const near = this.n % 2 === 0 || fresh || close ? 1 : .5, map = this.crop(this.a, g, 256, .5, .5, near);
      found = (await this.net.pose.run(this.a)).map(p => ({ s: p.s, k: p.k.map(([u, v, s]) => [...map(u, v), s]) })).filter(p => p.k.filter(q => q[2] > SURE).length > 3);
      this.assign(found, g, near === 1);
    }
    for (const p of this.persons) if (g.t - p.t < 30 && (!p.lookT || g.t - p.lookT > (p.n < 6 ? 60 : 260))) this.looks(p, g);
    this.pick(); this.time('p', t0); this.on.person?.(g.t);
  }
  /* Körperpunkte einer Spur zur Zeit t als Bildrichtung */
  nowK(p, t, off = this.off) { const d = clamp((t - p.t) / 1000, 0, .25); return p.k.map(q => [q[0] + off[0] + p.v[0] * d, q[1] + off[1] + p.v[1] * d, q[2]]); }
  assign(found, g, whole) {
    const used = new Set();
    for (const f of found.sort((a, b) => b.s - a.s)) {
      const c = centre(f.k), m = perMetre(f.k, this.want.height); if (m <= 0) continue; let best = null, bd = .75;
      for (const p of this.persons) { if (used.has(p)) continue; const q = centre(this.nowK(p, g.t, g.p)), d = len(q, c) / Math.max(m, p.m); if (d < bd) { bd = d; best = p; } }
      if (!best) {
        /* derselbe Mensch wird manchmal doppelt gemeldet */
        if ([...used].some(p => len(centre(this.nowK(p, g.t, g.p)), c) / m < .35) || f.s < .17) continue;
        best = { id: ids++, k: null, v: [0, 0], n: 0, mN: 0, match: null, conf: f.s, hist: [] }; this.persons.push(best);
      }
      used.add(best); this.put(best, f.k, g, f.s);
    }
    if (whole) for (const p of this.persons) if (!used.has(p)) p.bad = (p.bad ?? 0) + 1;
  }
  put(p, k, g, conf) {
    const w = k.map(q => [q[0] - g.p[0], q[1] - g.p[1], q[2]]), c = centre(w);
    if (p.k) {
      const dt = Math.max(.02, (g.t - p.t) / 1000), old = p.c, jump = len(old, c) / Math.max(p.m, .01);
      if (dt < .6) { const v = [(c[0] - old[0]) / dt, (c[1] - old[1]) / dt], a = .35; const lim = 7 * p.m; for (const i of [0, 1]) p.v[i] = clamp(p.v[i] + (v[i] - p.v[i]) * a, -lim, lim); } else p.v = [0, 0];
      /* ruhige Haltung glätten, schnelle Bewegung sofort übernehmen */
      const a = clamp(.5 + jump / dt * .16, .5, .95);
      p.k = w.map((q, i) => { const o = p.k[i], s = q[2] > o[2] ? q[2] : o[2] + (q[2] - o[2]) * .55, b = q[2] < .12 ? .2 : a; return [o[0] + p.v[0] * dt * (1 - b) + (q[0] - o[0]) * b, o[1] + p.v[1] * dt * (1 - b) + (q[1] - o[1]) * b, s]; });
    } else { p.k = w; p.v = [0, 0]; p.born = g.t; }
    p.c = centre(p.k); p.t = g.t; p.n++; p.bad = 0; p.conf += (conf - p.conf) * .4;
    const m = perMetre(p.k, this.want.height); p.m = p.m ? p.m + (m - p.m) * .3 : m;
    p.hist.push({ t: g.t, k: p.k, m: p.m, v: [...p.v] }); if (p.hist.length > 14) p.hist.shift();
  }
  /** Körper zur Zeit t in Weltrichtung, für die Trefferberechnung. null, wenn dazu (noch) nichts gemessen wurde */
  bodyAt(p, t, guess = 70) {
    const h = p.hist, l = h.at(-1); if (!l) return null;
    const make = (k, m, v) => ({ k, m, C: capsules(k, m), v });
    if (t >= l.t) { const d = t - l.t; if (d > guess) return null; return make(l.k.map(q => [q[0] + l.v[0] * d / 1000, q[1] + l.v[1] * d / 1000, q[2]]), l.m, l.v); }
    for (let i = h.length - 1; i > 0; i--) if (h[i - 1].t <= t) { const a = h[i - 1], b = h[i], q = (t - a.t) / Math.max(1, b.t - a.t); return make(b.k.map((x, j) => [a.k[j][0] + (x[0] - a.k[j][0]) * q, a.k[j][1] + (x[1] - a.k[j][1]) * q, Math.max(x[2], a.k[j][2])]), b.m, b.v); }
    return make(h[0].k, h[0].m, h[0].v);
  }
  /* Farben der Kleidung messen */
  looks(p, g) {
    p.lookT = g.t; const k = p.k.map(q => [q[0] + g.p[0], q[1] + g.p[1], q[2]]), P = k.filter(q => q[2] > .15); if (P.length < 4) return;
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const [x, y] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } const e = .16 * p.m; x0 -= e; x1 += e; y0 -= e; y1 += e;
    const a = this.cam.uv(x0, y0), b = this.cam.uv(x1, y1), { c, cx } = this, W = c.width, H = c.height; cx.fillStyle = '#000'; cx.fillRect(0, 0, W, H);
    cx.drawImage(this.snap, a[0] * g.w, a[1] * g.h, (b[0] - a[0]) * g.w, (b[1] - a[1]) * g.h, 0, 0, W, H); const d = cx.getImageData(0, 0, W, H).data;
    /* dunkle Räume aufhellen, Farbstich der Beleuchtung zum Teil herausrechnen */
    const L = this.pan.light, gray = (L[0] + L[1] + L[2]) / 3 || .5, gain = clamp((.46 / Math.max(gray, .05)) ** .6, .8, 2.1), G = L.map(v => gain * clamp((gray / Math.max(v, .02)) ** .45, .8, 1.3));
    const at = (x, y) => { const u = (x - x0) / (x1 - x0) * W | 0, v = (y - y0) / (y1 - y0) * H | 0; if (u < 0 || v < 0 || u >= W || v >= H) return null; const i = (v * W + u) * 4; return [0, 1, 2].map(j => Math.min(1, d[i + j] / 255 * G[j])); };
    p.P = probe(k, p.m, at); this.score(p);
  }
  score(p) { const s = this.want.look && p.P ? match(p.P, this.want.look) : null; if (s === null) return; p.match = p.match === null ? s : p.match + (s - p.match) * (p.mN < 4 ? .5 : .22); p.mN++; }
  /* Wer von den Personen ist der beschriebene Gegner? */
  pick() {
    const { look, strict } = this.want; if (!look) return;
    const L = this.persons.filter(p => this.fresh(p, 900)), any = !known(look) || strict === 'aus', bar = { aus: 0, normal: .36, streng: .55 }[strict] ?? .36;
    let best = null, bs = 0; for (const p of L) { const m = p.match ?? (any ? .5 : 0), s = (any ? .5 + m * .5 : m) + (p.mine ? .08 : 0) + Math.min(.05, p.m * .1); if (s > bs) { bs = s; best = p; } }
    /* ist nur ein Mensch zu sehen, reicht eine grobe Übereinstimmung */
    const ok = best && (any || (best.match ?? 0) >= (L.length === 1 ? bar * .72 : bar) - (best.mine ? .06 : 0));
    for (const p of this.persons) p.mine = ok && p === best;
  }
  /* ---------- Gegenstände ---------- */
  async stepThings() {
    const g = this.grab(), t0 = now_(), w = this.want, all = w.all && (!w.things.length || this.n % 4 === 1), cls = all ? null : [...new Set(w.things.flatMap(t => t.cls))].sort((a, b) => a - b);
    if (!all && !cls.length) return;
    this.zo = !this.zo; const z = all || this.zo ? 1 : .55, map = this.crop(this.o, g, 384, .5, .5, z);
    if (!this.heated && !all) this.heated = true;
    const L = (await this.net.obj.run(this.o, cls, all ? .32 : .22)).map(d => { const a = map(d.x - d.w / 2, d.y - d.h / 2), b = map(d.x + d.w / 2, d.y + d.h / 2); return { c: d.c, s: d.s, x: (a[0] + b[0]) / 2 - g.p[0], y: (a[1] + b[1]) / 2 - g.p[1], w: b[0] - a[0], h: b[1] - a[1] }; });
    if (all) { this.seenAll = L; this.on.all?.(L); if (!w.things.length) { this.time('o', t0); return; } }
    const used = new Set();
    for (const d of L) {
      const word = w.things.find(t => t.cls.includes(d.c)); if (!word) continue;
      let best = null, bs = .18; for (const o of this.things) { if (used.has(o) || o.word !== word) continue; const i = iou(o, d), n = Math.hypot(o.x - d.x, o.y - d.y) / Math.max(o.w, o.h, d.w, d.h), s = Math.max(i, n < .7 ? .75 - n : 0); if (s > bs) { bs = s; best = o; } }
      if (!best) { if (d.s < .3) continue; best = { id: ids++, word, c: d.c, x: d.x, y: d.y, w: d.w, h: d.h, s: d.s, n: 0, born: g.t }; this.things.push(best); }
      used.add(best); const a = best.n ? clamp(.35 + Math.hypot(best.x - d.x, best.y - d.y) / Math.max(d.w, d.h), .35, .9) : 1; for (const k of ['x', 'y', 'w', 'h']) best[k] += (d[k] - best[k]) * a;
      best.s += (d.s - best.s) * .5; best.c = d.c; best.t = g.t; best.n++; best.bad = 0;
    }
    /* im Bild erwartet, aber nicht gefunden */
    const half = this.cam.dir(1, 1).map(v => v * z); for (const o of this.things) if (!used.has(o) && Math.abs(o.x + g.p[0]) + o.w * .3 < half[0] && Math.abs(o.y + g.p[1]) + o.h * .3 < half[1]) o.bad = (o.bad ?? 0) + 1;
    this.time('o', t0); this.on.thing?.(g.t);
  }
  /* übliche Größe; hohe schmale Lampen sind Stehlampen */
  sizeOf(o) { return o.c === 7 && o.h > 2.8 * o.w ? 1.5 : thing(o.c)?.size ?? .4; }
  distOf(o) { return clamp(this.sizeOf(o) / Math.max(o.w, o.h, 1e-4), .2, 60); }
  time(k, t0) { const d = now_() - t0; this.ms[k] += (d - this.ms[k]) * .2; const n = now_(); this.hz[k] += (1000 / Math.max(1, n - (this['l' + k] ?? n - 100)) - this.hz[k]) * .15; this['l' + k] = n; }
  tidy() {
    const n = now_(); this.persons = this.persons.filter(p => this.fresh(p, 1600, n) && !((p.bad ?? 0) > (p.n > 5 ? 5 : 1)));
    this.things = this.things.filter(o => (o.keep || n - o.t < 9000) && !((o.bad ?? 0) > (o.keep ? 60 : o.n > 3 ? 7 : 2)));
  }
  clear() { this.persons = []; this.things = []; }
}
export function centre(k) { const S = k[5][2] > SURE && k[6][2] > SURE ? mid(k[5], k[6]) : null, H = k[11][2] > SURE && k[12][2] > SURE ? mid(k[11], k[12]) : null; if (S && H) return mid(S, H); let x = 0, y = 0, n = 0; for (const q of k) { const w = Math.max(.02, q[2]); x += q[0] * w; y += q[1] * w; n += w; } return S ? [S[0], S[1] + .0] : [x / n, y / n]; }
