// Üben: eingetippte Wörter werden zu Zielen mit eigener Lebensleiste.
import { find, thing } from './dinge.js';
import { FULL, LIFE } from './config.js';
import * as A from './anzeige.js';
import * as T from './ton.js';
import { set, save } from './speicher.js';

const now = () => performance.now(), HP = 100, BACK = 2600;
/** Wort -> Suchauftrag für die Erkennung */
export function order(word) { const l = set.learned.find(q => q.word.toLowerCase() === word.toLowerCase()); if (l) return { word, cls: [l.id], own: true }; const cls = find(word); return { word, cls, person: cls.includes(1), known: cls.length > 0 }; }

export class Practice {
  constructor(game, on) { this.game = game; this.on = on; this.state = new Map(); this.phase = 'aus'; }
  open(words, kind) {
    this.kind = kind; this.orders = words.map(order).filter(o => o.cls.length); const E = this.game.eyes; E.clear();
    E.want.things = this.orders.filter(o => !o.person); E.want.person = this.orders.some(o => o.person); E.want.look = null; E.want.all = false; E.want.height = 1.75;
    this.state.clear(); this.points = 0; this.done = 0; this.phase = 'zaehlen'; this.game.stage.lower = 0;
    let n = 3; const tick = () => { if (n) { A.big(String(n), '', 950); T.play('zaehl'); n--; } else { clearInterval(this.count); A.big('LOS!', '', 800); T.play('los'); this.phase = 'lauf'; this.game.start(this); this.end = now() + 60000; this.call(true); } }; clearInterval(this.count); this.count = setInterval(tick, 850); tick();
  }
  close() { clearInterval(this.count); this.phase = 'aus'; const w = this.game.eyes.want; w.things = []; w.person = false; this.game.eyes.clear(); }
  hp() { return FULL; }
  healed() {}
  fired() {}
  missed({ hit, shot }) { if (hit) return; const d = shot.dirs[0], t = now(); if (this.phase !== 'lauf' || this.game.eyes.things.some(o => this.state.get(o.id)?.out && t - o.t < 8000 && Math.abs(d[0] - o.x) < o.w * .55 && Math.abs(d[1] - o.y) < o.h * .55)) this.game.stats.shots = Math.max(this.game.stats.hits, this.game.stats.shots - 1); }
  /* nächstes Ziel ansagen, möglichst eines, das schon einmal gesehen wurde */
  call(first) {
    const L = this.orders, seen = L.filter(o => this.seen(o)); let pick = (seen.length > 1 || first ? seen.filter(o => o !== this.goal) : seen)[0] && (seen.length > 1 ? seen.filter(o => o !== this.goal)[Math.random() * (seen.length - (seen.includes(this.goal) ? 1 : 0)) | 0] : seen[0]);
    this.goal = pick ?? L[Math.random() * L.length | 0]; this.goalT = now(); if (this.kind === 'zeit') { T.play('da', { gain: .6 }); T.speak(this.goal.word); }
  }
  onScreen(o) { const { cam, eyes: E } = this.game, f = E.off, [x, y] = cam.at(o.x + f[0], o.y + f[1]); return x > 10 && x < cam.W - 10 && y > 60 && y < cam.H - 40; }
  seen(o) { const E = this.game.eyes, t = now(); return o.person ? E.persons.some(p => E.fresh(p, 900, t)) : this.sure().some(q => q.word === o && this.onScreen(q)); }
  st(id) { let s = this.state.get(id); if (!s) this.state.set(id, s = { hp: HP, t: now(), out: 0 }); return s; }
  alive(id) { const s = this.st(id); if (s.out && now() - s.out > (this.kind === 'zeit' ? 1300 : BACK)) { s.out = 0; s.hp = s.max ?? HP; s.t = now(); T.play('schild', { gain: .35, rate: .7 }); } return !s.out; }
  wanted(o) { return this.kind !== 'zeit' || o === this.goal; }
  people() { const o = this.orders?.find(q => q.person); return this.phase === 'lauf' && o && this.wanted(o) ? this.game.eyes.persons.filter(p => p.n > 1 && this.alive('p' + p.id)) : []; }
  mine() { return true; }
  /* langsame Geräte messen seltener: Ziele entsprechend länger stehen lassen */
  get keep() { return Math.max(1600, this.game.eyes.ms.o * 4); }
  /* schwache Funde ausblenden, wenn dasselbe Wort anderswo viel deutlicher erkannt wurde */
  sure() { const t = now(), keep = this.keep, L = this.game.eyes.things.filter(o => o.n > 1 && t - o.t < keep), top = new Map(); for (const o of L) top.set(o.word, Math.max(top.get(o.word) ?? 0, o.s)); return L.filter(o => o.s > Math.max(.28, .5 * top.get(o.word))); }
  things() { return this.phase === 'lauf' ? this.sure().filter(o => this.alive(o.id)) : []; }
  hit(h, kind) {
    const q = h.target, o = kind === 'person' ? this.orders.find(v => v.person) : q.word; if (!this.wanted(o)) { if (now() - (this.wrong ?? 0) > 1200) { this.wrong = now(); A.say(`Gesucht: ${this.goal.word}`); } return 'fremd'; }
    const id = kind === 'person' ? 'p' + q.id : q.id, s = this.st(id); if (kind === 'person' && !s.max) { s.max = FULL; s.hp = FULL; } const sh = s.hp > LIFE; s.hp -= h.dmg; q.keep = true;
    if (s.hp <= 0) this.kill(s, q, o, h, kind); else if (h.zone === 'kopf') A.say('Kopftreffer!', 700); return sh ? 'schild' : 'leben';
  }
  kill(s, q, o, h, kind) {
    s.out = now(); s.hp = 0; this.done++; const secs = (now() - this.goalT) / 1000, p = 100 + Math.max(0, Math.round((8 - secs) * 12)) + (h.d > 6 ? 30 : 0) + (h.zone === 'kopf' || h.core ? 25 : 0); this.points += p; const st = this.game.stage;
    if (kind === 'person') st.dissolve(h.body.C, h.body.m); else st.burst(q.x, q.y, q.w, q.h, this.game.colorAt([q.x, q.y])); const c = this.game.screen(...h.points[0]); A.mark('aus'); setTimeout(() => A.number(c[0], c[1] - 60, this.kind === 'zeit' ? `+${p}` : `${o.word} erledigt`, 'text'), 90); T.play('weg'); this.game.stats.far = Math.max(this.game.stats.far ?? 0, h.d);
    if (this.kind === 'zeit') setTimeout(() => this.phase === 'lauf' && this.call(), 350); else this.goalT = now();
  }
  finish() { if (this.phase !== 'lauf') return; this.phase = 'ende'; const s = this.game.stats, r = { points: this.points, done: this.done, shots: s.shots, hits: s.hits, far: s.far ?? 0, secs: Math.round((now() - s.t0) / 1000), kind: this.kind }; const k = this.orders.map(o => o.word.toLowerCase()).sort().join(','); r.best = set.best[k] ?? 0; if (this.kind === 'zeit' && r.points > r.best) { r.record = r.best > 0; save({ best: { ...set.best, [k]: r.points } }); } this.game.stop(); T.play('sieg', { gain: .6, jitter: 0 }); this.on.end?.(r); }
  frame() {
    const { eyes: E, cam, stage } = this.game, t = now(), f = E.off, px = cam.px; A.mine(FULL); if (this.phase !== 'lauf') return;
    const left = Math.max(0, this.end - t); if (this.kind === 'zeit') { if (left <= 0) return this.finish(); const s = Math.ceil(left / 1000); if (s <= 5 && s !== this.sec) T.play('zaehl', { rate: 1.2 }); this.sec = s; A.text(A.ui.amini, this.seen(this.goal) ? 'Schieß auf' : 'Suche'); A.text(A.ui.awort, this.goal.word); A.text(A.ui.azeit, `${s} s`); A.text(A.ui.stand2, String(this.points)); }
    else { const here = this.things().filter(o => this.onScreen(o)), n = here.length + this.people().length; A.text(A.ui.amini, n ? 'Im Bild' : 'Suche'); A.text(A.ui.awort, n ? [...new Set([...here.map(o => o.word.word), ...(this.people().length ? [this.orders.find(o => o.person).word] : [])])].join(', ') : this.orders.map(o => o.word).join(', ')); const s = this.game.stats; A.text(A.ui.azeit, s.shots ? `${Math.round(s.hits / s.shots * 100)} % getroffen` : ''); A.text(A.ui.stand2, String(this.done)); }
    for (const o of this.things()) { if (!this.wanted(o.word)) continue; const age = t - o.t, keep = this.keep, s = this.st(o.id); let [x, y] = cam.at(o.x - o.w / 2 + f[0], o.y - o.h / 2 + f[1]), w = o.w * px, h = o.h * px; const k = stage.kick; if (x > cam.W - 20 || y > cam.H - 20 || x + w < 20 || y + h < 100) continue; { const X = Math.min(cam.W - 6, x + w), Y = Math.min(cam.H - 6, y + h); x = Math.max(6, x); y = Math.max(98, y); w = X - x; h = Math.max(24, Y - y); } if (!s.said && this.kind !== 'zeit') { s.said = true; T.play('da', { gain: .4 }); } A.tag('d' + o.id, { x: x + w / 2 + k[0], y: Math.max(y - 34, 104) + k[1], name: o.word.word, sub: `${A.de(E.distOf(o))} m`, hp: s.hp, full: HP, a: age > keep * .6 ? .5 : 1, box: [x + k[0], y + k[1], w, h] }); }
    { let best = null, bd = 1e9; const shown = this.things().some(o => this.wanted(o.word) && this.onScreen(o)); if (!shown) for (const o of E.things) { if (o.n < 3 || !this.wanted(o.word) || !this.alive(o.id)) continue; const [x, y] = cam.at(o.x + f[0], o.y + f[1]), q = Math.hypot(x - cam.W / 2, y - cam.H / 2); if (q < bd) { bd = q; best = [x, y]; } } if (best) A.arrow(best[0], best[1], cam.W, cam.H); else A.arrow(); }
    const po = this.orders.find(o => o.person); if (po && this.wanted(po)) for (const p of E.persons) { if (p.n < 2 || !E.fresh(p, 600, t) || !this.alive('p' + p.id)) continue; const s = this.st('p' + p.id), k = E.nowK(p, t), top = Math.min(...k.slice(0, 7).filter(q => q[2] > .2).map(q => q[1]), 9); if (top > 8) continue; const c = cam.at((k[5][0] + k[6][0]) / 2, top - .2 * p.m); A.tag('p' + p.id, { x: c[0], y: c[1] - 34, name: po.word, sub: `${A.de(1 / p.m)} m`, hp: s.max ? s.hp : FULL }); }
  }
}
export { thing };
