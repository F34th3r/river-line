// Herz des Spiels: Waffe bedienen, Schüsse merken, auswerten, Folgen zeigen.
import { gun as spec, GUNS, KIT, FULL, LIFE, ASSIST, ZONES } from './config.js';
import { spread, judge, judgeThing, total, zoneAt, capsules } from './ballistik.js';
import * as A from './anzeige.js';
import * as T from './ton.js';
import { set } from './speicher.js';

const now = () => performance.now(), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/* kurzes Vibrieren: Android über die Schnittstelle, iPhone über einen unsichtbaren Schalter */
let tick = null; export function buzz(ms = 12) { try { if (navigator.vibrate) { navigator.vibrate(ms); return; } if (!tick) { tick = document.createElement('label'); tick.ariaHidden = 'true'; tick.style.cssText = 'position:fixed;left:-99px;opacity:0;pointer-events:none'; const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1; tick.append(i); document.body.append(tick); } tick.click(); } catch { /* geht nicht überall */ } }

export class Game {
  constructor({ cam, pan, eyes, stage }) {
    Object.assign(this, { cam, pan, eyes, stage }); this.id = set.gun; this.mags = Object.fromEntries(GUNS.map(g => [g.id, g.mag])); this.next = 0; this.bloom = 0; this.held = false; this.queue = false; this.shots = []; this.on = false; this.mode = null; this.kits = 0; this.streak = 0;
    this.stats = { shots: 0, hits: 0, heads: 0, dmg: 0 }; stage.onact = k => T.play(k === 'in' ? 'in' : k === 'out' ? 'out' : 'bolt', { gain: .8 });
  }
  get g() { return spec(this.id); }
  start(mode) { this.mode = mode; this.on = true; this.reset(); }
  reset() { for (const g of GUNS) this.mags[g.id] = g.mag; this.bloom = 0; this.shots = []; this.act = null; this.kits = KIT.count; this.streak = 0; this.stats = { shots: 0, hits: 0, heads: 0, dmg: 0, t0: now() }; this.stage.cancel(); this.stage.select(this.id, true); this.stage.aiming = false; this.stage.holes = []; this.release(); this.show(); }
  stop() { this.on = false; this.release(); this.stage.aiming = false; this.act = null; this.stage.cancel(); this.shots = []; }
  release() { this.held = false; this.queue = false; A.$('feuer').classList.remove('druck'); }
  show() { A.ammo(this.mags[this.id], this.g.mag); A.picked(this.id); A.text(A.ui.nkit, String(this.kits)); A.ui.kit.disabled = this.kits < 1; }
  /* ---------- Bedienung ---------- */
  pick(id) { if (!this.on || id === this.id || this.act?.kind === 'heal' && this.act.lock) return; this.act = null; this.id = id; set.gun = id; this.stage.select(id); this.stage.empty = this.mags[id] < 1; this.next = now() + 430; this.bloom = 0; this.aimOff(); T.play('swap'); this.show(); }
  aimOff() { this.stage.aiming = false; A.ui.ziel.classList.remove('an'); }
  aim(v = !this.stage.aiming) { if (!this.on) return; this.stage.aiming = v; A.ui.ziel.classList.toggle('an', v); T.play('aim'); }
  reload() {
    const g = this.g; if (!this.on || this.act || this.mags[this.id] >= g.mag) return; this.aimOff();
    if (g.single) { this.act = { kind: 'shell', t: now() + g.reload * 1000 }; this.stage.shellIn(g.reload); } else { this.act = { kind: 'reload', t: now() + g.reload * 1000 }; this.stage.reload(g.reload); }
  }
  heal() { if (!this.on || this.act?.kind === 'heal' || this.kits < 1) return; const hp = this.mode.hp?.() ?? FULL; if (hp >= LIFE) { A.note(hp >= FULL ? 'Du bist unverletzt.' : 'Der Verband heilt nur das Leben, und das ist noch voll.'); return; } this.aimOff(); this.act = { kind: 'heal', t: now() + KIT.secs * 1000, n: 0 }; this.stage.heal(KIT.secs); A.say('Verband anlegen …', KIT.secs * 1000); }
  press() { if (!this.on) return; this.held = true; this.queue = true; }
  up() { this.held = false; }
  /* ---------- Takt ---------- */
  step(dt) {
    const t = now(), g = this.g; this.bloom = Math.max(0, this.bloom - dt * (this.held ? 2 : 4.5));
    const a = this.act;
    if (a) {
      if (a.kind === 'heal') { if (t > a.t - KIT.secs * 1000 + a.n * 480 && a.n < 6) { a.n++; T.play('binden', { gain: .7 }); } if (this.queue || this.held) { this.act = null; this.stage.cancel(); A.say('Abgebrochen', 700); } else if (t >= a.t) { this.act = null; this.kits--; this.mode.healed?.(KIT.amount); T.play('heilen'); A.flash('heil', .9); this.show(); } }
      else if (a.kind === 'reload' && t >= a.t) { this.mags[this.id] = g.mag; this.stage.empty = false; this.act = null; this.show(); }
      else if (a.kind === 'shell') { if (this.queue && this.mags[this.id] > 0) { this.act = null; this.stage.cancel(); this.next = t + 120; } else if (t >= a.t) { this.mags[this.id]++; T.play('shell'); this.show(); if (this.mags[this.id] < g.mag) { a.t = t + g.reload * 1000; this.stage.shellIn(g.reload); } else { this.act = null; T.play('pump', { gain: .8 }); } } }
    }
    if (this.on && !this.act && (this.queue || this.held && g.auto || this.autoFire) && t >= this.next) {
      if (this.mags[this.id] > 0) this.fire(t); else if (this.queue) { T.play('dry'); this.queue = false; this.reload(); }
    }
    if (this.on && !this.act && this.mags[this.id] < 1 && t > this.next + 160) this.reload();
    this.judgeAll(t); this.aimState(t);
  }
  fire(t) {
    const g = this.g, st = this.stage, aim = st.aim > .7; this.queue = false; this.next = t + 1000 / g.rate; this.mags[this.id]--; st.empty = this.mags[this.id] < 1; this.show();
    const cone = (aim ? g.aim : g.cone * (1 - st.aim * .5)) + this.bloom, ft = this.cam.t || t, p = this.eyes.shift(ft), dirs = []; for (let i = 0; i < g.pellets; i++) { const s = spread(cone); dirs.push(s); }
    this.bloom = Math.min(g.maxBloom, this.bloom + g.bloom); this.stats.shots++; st.fire(); T.play(this.id, { gain: .95, jitter: .035 }); if (this.id === 'rums') T.play('pump', { delay: .2, gain: .75 }); if (this.id === 'fernblick') T.play('bolt', { delay: .32, gain: .9 }); buzz(this.id === 'falke' || this.id === 'spatz' ? 10 : 28); this.eyes.urgent();
    for (const d of dirs.slice(0, 4)) st.tracer(d[0] - p[0], d[1] - p[1], 6); this.shots.push({ t: ft, at: t, g, dirs: dirs.map(d => [d[0] - p[0], d[1] - p[1]]) }); this.mode.fired?.();
    if (g.scope && aim) { this.scopeBack = t + 260; }
  }
  /* ---------- Auswertung ---------- */
  judgeAll(t) {
    this.shots = this.shots.filter(s => !this.resolve(s, t));
  }
  resolve(s, t) {
    const E = this.eyes, m = this.mode, late = t - s.at > 340, assist = ASSIST[set.assist] ?? .03, targets = m.people?.() ?? [], boxes = m.things?.() ?? []; let wait = false;
    const near = targets.filter(p => { const l = p.hist.at(-1); if (!l || s.t - l.t > 700 * E.slow) return false; const z = zoneAt(s.dirs[0], capsules(l.k, l.m), l.m); return z.gap < 1.5; });
    const R = [];
    for (const p of near) { const b = E.bodyAt(p, s.t, late ? 420 * E.slow : 60); if (!b) { wait = true; continue; } R.push({ p, list: s.dirs.map(d => judge(s.g, d, b, assist)), body: b }); }
    for (const o of boxes) { const size = E.sizeOf(o); R.push({ o, list: s.dirs.map(d => judgeThing(s.g, d, o, size)) }); }
    if (wait && !late) return false;
    /* jede Kugel trifft nur das Vorderste */
    const own = new Map(), miss = []; let close = 9;
    s.dirs.forEach((d, i) => { let best = null; for (const q of R) { const r = q.list[i]; if (r.hit && (!best || r.d < best.r.d)) best = { q, r }; if (q.p && r.gap < close) close = r.gap; } if (best) { if (!own.has(best.q)) own.set(best.q, []); own.get(best.q).push({ ...best.r, dir: d }); } else miss.push(d); });
    for (const [q, list] of own) {
      const sum = total(list), hit = { ...sum.best, dmg: sum.dmg, zone: sum.zone, pellets: list.length, gun: s.g.id, points: list.map(r => r.dir), body: q.body, target: q.p ?? q.o };
      const kind = m.hit?.(hit, q.p ? 'person' : 'ding') ?? 'leben';                    // 'schild' | 'leben' | 'fremd' | null
      for (const r of list.slice(0, 5)) this.stage.spark(r.dir[0], r.dir[1], kind === 'schild' ? 'schild' : hit.zone === 'kopf' ? 'kopf' : 'leben', list.length > 1 ? .7 : 1);
      if (kind && kind !== 'fremd') { this.stats.hits++; this.stats.dmg += hit.dmg; this.streak++; if (hit.zone === 'kopf') this.stats.heads++; const c = this.screen(...hit.points[0]); A.number(c[0], c[1] - 20, String(hit.dmg), hit.zone === 'kopf' ? 'kopf' : kind === 'schild' ? 'schild' : ''); A.mark(hit.zone === 'kopf' ? 'kopf' : kind === 'schild' ? 'schild' : ''); T.play(hit.zone === 'kopf' ? 'kopf' : kind === 'schild' ? 'schild' : 'hit', { rate: 1 + Math.min(this.streak, 10) * .035, gain: .8 }); }
    }
    if (!own.size) this.streak = 0;
    const lot = miss.length > 6 ? 5 : miss.length; for (const d of miss.slice(0, lot)) this.stage.impact(d[0], d[1], this.colorAt(d), s.g.pellets > 1 ? .75 : s.g.scope ? 1.5 : 1);
    if (miss.length && !own.size) { T.play('wand', { gain: .4, delay: .03 }); if (Math.random() < .12) T.play('ping', { gain: .5 }); }
    m.missed?.({ close, shot: s, hit: own.size > 0 }); return true;
  }
  screen(x, y) { const o = this.eyes.off; return this.cam.at(x + o[0], y + o[1]); }
  colorAt(d) { try { const o = this.eyes.off, [u, v] = this.cam.uv(d[0] + o[0], d[1] + o[1]), p = this.pan, c = p.x.getImageData(clamp(u * p.W | 0, 0, p.W - 1), clamp(v * p.H | 0, 0, p.H - 1), 1, 1).data; return [c[0] / 255, c[1] / 255, c[2] / 255]; } catch { return [.6, .58, .55]; } }
  /* liegt das Fadenkreuz gerade auf einem Ziel? */
  aimState(t) {
    const E = this.eyes, o = E.off, c = [-o[0], -o[1]]; let s = ''; this.autoFire = false;
    for (const p of this.mode?.people?.() ?? []) { const b = E.bodyAt(p, t, 260 * E.slow); if (b && zoneAt(c, b.C, b.m).gap < .03) s = this.mode.mine?.(p) === false ? 'falsch' : 'auf'; }
    if (!s) for (const q of this.mode?.things?.() ?? []) if (Math.abs(c[0] - q.x) < q.w * .48 && Math.abs(c[1] - q.y) < q.h * .48) s = 'auf';
    this.over = s; const st = this.stage, g = this.g, px = Math.tan(((st.aim > .7 ? g.aim : g.cone) + this.bloom) * Math.PI / 180) * this.cam.px, vis = st.aim > .7;
    A.cross(clamp(px, 5, 90), [s, vis && 'vis', (st.scoped || !this.on || this.act?.kind === 'heal') && 'aus'].filter(Boolean).join(' '));
  }
}
export { ZONES };
