// Race logic and simulation. No rendering in here, so whole races can be simulated in node.
import { CarSim, collide, SPEC } from './physics.js';
import { Driver } from './ai.js';
import { TEAMS, DRIVERS } from './teams.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, rnd = a => { let s = a >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
export const DIFF = { easy: { pace: .895, name: 'Rookie' }, normal: { pace: .935, name: 'Pro' }, hard: { pace: .968, name: 'Expert' }, legend: { pace: .986, name: 'Legend' } };
export class Game {
  constructor(track) { this.T = track; this.cars = []; this.on = () => { }; this.H = 1 / 480; this.acc = 0; this.t = 0; }
  // opt: { mode:'race'|'time'|'free'|'demo', team, laps, diff, wet, field, assists, seed }
  setup(opt) {
    this.opt = opt; const T = this.T, R = this.R = rnd(opt.seed ?? (Math.random() * 1e9 | 0)); this.mode = opt.mode; this.laps = opt.laps || 5; this.wet = opt.wet || 0; this.t = 0; this.acc = 0; this.state = 'grid'; this.lights = 0; this.go = 0; this.first = null; this.best = { t: 1e9, i: -1 }; this.fin = 0; this.sectBest = [1e9, 1e9, 1e9]; this.cars = []; this.yellow = null;
    const D = DIFF[opt.diff || 'normal'], n = opt.mode === 'race' || opt.mode === 'demo' ? clamp(opt.field || 20, 2, 20) : 1; let list = DRIVERS.slice(); // the player takes the first seat of the chosen team
    const team = opt.team ?? 0; const me = { ...DRIVERS[0], team, num: opt.num ?? 27 }; const others = list.slice(1).map(d => ({ ...d })); if (team !== 0) { const o = others.find(d => d.team === team); o.team = 0; }
    const pool = others.map(d => ({ d, k: TEAMS[d.team].pace + d.sk + (R() - .5) * .006 })).sort((a, b) => b.k - a.k); let grid = pool.slice(0, n - 1).map(p => p.d); const slot = opt.mode === 'race' ? clamp(opt.slot ?? Math.round(n * .5) - 1, 0, n - 1) : 0; if (opt.mode !== 'demo') grid.splice(slot, 0, me); else if (grid.length < n) grid.push({ ...me, name: 'Lena Brandt', code: 'BRA' }); grid = grid.slice(0, n);
    grid.forEach((d, g) => {
      const player = opt.mode !== 'demo' && d === me, c = new CarSim(T), pace = player ? .97 : D.pace * (TEAMS[d.team].pace + d.sk) * (1 + (R() - .5) * .004); c.wet = this.wet; c.mu = 1; const drv = new Driver(c, { skill: pace, aggr: .4 + R() * .5, seed: R() * 100, react: .16 + R() * .22 }); if (!player) { c.tc = 1; c.abs = 1; c.stab = .8; c.wearK = .5; c.frag = .62; } c.sev = opt.sev ?? 2;
      const o = { id: g, d, team: d.team, player, sim: c, drv, lap: 0, sIn: 0, prog: 0, pos: g + 1, grid: g + 1, laps: [], cur: [0, 0, 0], sec: 0, lapT: 0, last: 0, best: 1e9, valid: true, total: 0, done: false, gap: 0, int: 0, compound: this.wet ? 3 : 1, wasRoad: 4, pen: 0, prev: { p: [0, 0, 0], q: [0, 0, 0, 1], hub: [0, 0, 0, 0], rot: [0, 0, 0, 0], steer: 0 }, offT: 0, s: 0, t: 0, v: 0, car: c, flapOK: false, i: g, ret: false, gone: false, wt: 0 }; drv.i = g;
      if (opt.mode === 'free' || opt.mode === 'time') c.reset(T.wrap(T.start - 420), T.at(T.rt, T.start - 420), opt.v0 || 52); else this.gridPos(o, g); this.snap(o); this.cars.push(o); if (player) this.me = o;
    });
    if (opt.mode === 'demo') this.me = null; if (opt.mode === 'race' || opt.mode === 'demo') { this.state = 'grid'; this.wait = 2.6; } else { this.state = 'run'; for (const o of this.cars) { o.lap = 0; o.out = true; } } this.rank(); return this;
  }
  gridPos(o, g) { const T = this.T, s = T.start - 6 - g * 8 - 2.95, t = (g % 2 ? -1 : 1) * T.at(T.w, s) * .47; o.sim.reset(T.wrap(s), t, 0); o.sim.hold = true; o.lap = 0; o.s = s; }
  snap(o) { const c = o.sim, p = o.prev; for (let i = 0; i < 3; i++) p.p[i] = c.p[i]; for (let i = 0; i < 4; i++) { p.q[i] = c.q[i]; p.hub[i] = c.wh[i].hub; p.rot[i] = c.wh[i].rot; } p.steer = c.steer; }
  // advance by real time dt; returns the interpolation factor for drawing
  step(dt, control) {
    this.acc += Math.min(dt, .1); const H = this.H; let n = 0; while (this.acc >= H) { this.acc -= H; for (const o of this.cars) this.snap(o); if (n % 4 === 0) this.think(H * 4, control); this.sub(H, n); n++; } return this.acc / H;
  }
  think(dt, control) {
    const T = this.T, cars = this.cars; this.yellow = null; for (const o of cars) { if (o.gone) continue; const c = o.sim; o.s = c.loc.s; o.t = c.loc.t; o.v = c.wreck ? c.speed : Math.max(c.vlong || 0, 0); if (c.wreck) this.wrecked(o, dt); }
    // slipstream and dirty air
    for (const o of cars) { if (o.gone) continue; let sl = 0, dy = 0; for (const q of cars) { if (q === o || q.gone) continue; let d = q.s - o.s; if (d < -T.L / 2) d += T.L; else if (d > T.L / 2) d -= T.L; if (d > 4 && d < 75) { const lat = Math.abs(q.t - o.t), k = clamp(1 - lat / 2.6, 0, 1) * clamp((q.v - 20) / 30, 0, 1); sl = Math.max(sl, k * (1 - (d - 4) / 71)); if (d < 28) dy = Math.max(dy, k * (1 - d / 28)); } } o.sim.slipstream += (sl - o.sim.slipstream) * Math.min(1, dt * 5); o.sim.dirty += (dy - o.sim.dirty) * Math.min(1, dt * 5); }
    for (const o of cars) {
      if (o.gone) continue; const c = o.sim, ahead = o.ahead; o.flapOK = this.state === 'run' && !this.wet && (this.mode !== 'race' && this.mode !== 'demo' ? true : o.lap >= 2 && ahead && o.int < 1.0 && o.int > 0) && this.flapZone(o.s);
      if (c.wreck) { c.throttle = 0; c.boost = false; c.brake = o.wt > .25 ? .55 : 0; c.steer *= .985; } else if (o.player && !o.done && control) control(o, dt); else { const near = []; for (const q of cars) if (q !== o && !q.gone) { let d = q.s - o.s; if (d < -T.L / 2) d += T.L; else if (d > T.L / 2) d -= T.L; if (d > -12 && d < (q.v < 22 ? 260 : 130)) near.push(q); } const go = this.state !== 'grid' && this.t > this.go + o.drv.react; if (this.state === 'grid' || !go) { c.throttle = this.state === 'grid' && this.lights > 1 ? .55 + .3 * Math.sin(this.t * 9 + o.id) : 0; c.brake = 0; c.steer *= .9; } else { const lead = this.mode === 'race' && this.me && !this.me.done ? clamp((o.prog - this.me.prog) / 900, -1, 1) : 0; o.drv.drive(dt, near, { flap: o.flapOK, boost: o.int < 1.3 || this.t - this.go < 9 || o.lap === this.laps, pace: (o.done ? .72 : 1) * this.flagged(o) * (1 - lead * .010) * (this.t - this.go < 14 ? .985 : 1), calm: clamp((22 - (this.t - this.go)) / 6, 0, 1) }); if (o.drv.stuck > 5) { this.rescue(o); o.drv.stuck = 0; } } }
      c.hold = this.state === 'grid' || (this.t < this.go + (o.player ? 0 : o.drv.react)); if (c.throttle < .5 || !o.flapOK) c.flapOpen = false;
    }
  }
  // a crashed car: rivals retire and are cleared after a while, the player gets a repaired car
  wrecked(o, dt) { const c = o.sim, T = this.T; if (!o.wt) { o.wt = 1e-4; this.on('wreck', o); if (!o.player) o.ret = true; } o.wt += dt; if (Math.abs(o.t) < T.at(T.w, o.s) + 5 && this.state === 'run') this.yellow = { s: o.s, o }; if (!o.player && ((o.wt > 9 && c.speed < 1) || o.wt > 16)) { o.gone = true; this.on('clear', o); } }
  flagged(o) { const y = this.yellow; if (!y || y.o === o) return 1; let d = y.s - o.s; const L = this.T.L; if (d < -L / 2) d += L; else if (d > L / 2) d -= L; return d > -15 && d < 220 ? .84 : 1; }
  flapZone(s) { const a = this.T.lapS(s), L = this.T.L; return a > L - 90 || a < 560 || (a > this.T.lapS(4180) && a < this.T.lapS(4590)) || (a > this.T.lapS(2600) && a < this.T.lapS(3110)); }
  rescue(o, back = 0) { const T = this.T, s = this.free(T.wrap(o.sim.loc.s - back), o), b = o.sim.batt, tw = o.sim.wh.map(w => [w.T, w.wear]); o.sim.reset(s, T.at(T.rt, s), 12); o.sim.batt = b; o.wt = 0; o.sim.wh.forEach((w, i) => { w.T = tw[i][0]; w.wear = tw[i][1]; }); this.snap(o); }
  // the next spot on the circuit with nobody close behind or on it
  free(s, o) { const T = this.T; for (let k = 0; k < 24; k++) { let ok = true; for (const q of this.cars) { if (q === o || q.gone) continue; let d = q.sim.loc.s - s; if (d < -T.L / 2) d += T.L; else if (d > T.L / 2) d -= T.L; if (d > -(8 + q.sim.speed * 1.1) && d < 14) { ok = false; break; } } if (ok) return s; s = T.wrap(s - 11); } return s; }
  sub(H, n) {
    this.t += H; if (this.state === 'grid') { this.wait -= H; if (this.wait <= 0 && this.lights < 5) { this.lights++; this.wait = this.lights < 5 ? 1 : .8 + this.R() * 1.9; this.on('light', this.lights); } else if (this.lights >= 5 && this.wait <= 0) { this.lights = 0; this.state = 'run'; this.go = this.t; this.on('go'); } }
    for (const o of this.cars) { if (o.gone) continue; if (!o.player && (n & 1) && this.cars.length > 1 && this.lowRate) continue; o.sim.step(o.player || !this.lowRate ? H : H * 2); }
    if (n % 2 === 0) { const C = this.cars; for (let i = 0; i < C.length; i++) if (!C[i].gone) for (let j = i + 1; j < C.length; j++) { if (C[j].gone) continue; const a = C[i].sim, b = C[j].sim, dx = a.p[0] - b.p[0], dz = a.p[2] - b.p[2]; if (dx * dx + dz * dz < 35) { const h = collide(a, b, H * 2); if (h > 1.5) this.on('contact', { a: C[i], b: C[j], v: h }); } } }
    if (n % 4 === 0) this.track(H * 4);
  }
  track(dt) { // laps, sectors, limits
    const T = this.T, run = this.state === 'run'; for (const o of this.cars) {
      if (o.ret) continue;
      const s = T.lapS(o.sim.loc.s), p = o._s ?? s; o._s = s; let d = s - p; const L = T.L; if (d < -L / 2) d += L; if (d > L / 2) d -= L; o.dist = (o.dist ?? (s > L / 2 ? s - L : s)) + d; if (!run) continue; if (!o.done) o.lapT += dt;
      const lap = Math.floor(o.dist / L) + 1; const sc = s < T.sector[0] ? 0 : s < T.sector[1] ? 1 : 2; const on = o.sim.onRoad; if (on === 0 && this.t - this.go > 6) { o.offT += dt; if (o.offT > .12 && o.valid && o.lap > 0) { o.valid = false; this.on('limits', o); } } else o.offT = 0;
      if (lap > (o.maxLap ?? 0)) { // crossed the line
        const f = s / Math.max(o.sim.vlong, 5); if (o.lap > 0 && !o.done) { const t = o.lapT - f; o.last = t; o.cur[2] = t - o.sT; const good = o.valid; o.laps.push({ t, good }); this.sector(o, 2, o.cur[2]); let pb = false, fl = false; if (good && t < o.best) { o.best = t; pb = true; o.bestSec = o.cur.slice(); } if (good && t < this.best.t) { fl = this.best.i >= 0 || this.mode !== 'race'; this.best = { t, i: o.id }; fl = true; } this.on('lap', { o, t, pb, fl, good }); } o.maxLap = lap; o.lap = lap; o.lapT = f; o.valid = true; o.cur = [0, 0, 0]; o.sT = 0; o.sec = 0; if (o.lap === this.laps && this.mode === 'race' && !o.done) this.on('final', o);
        if (this.mode === 'race' && lap > this.laps && !o.done) { o.done = true; o.total = this.t - this.go - f; o.place = ++this.fin; this.on('finish', o); if (o.place === 1) this.winT = this.t; } if (o.player) this.on('line', o);
      } else if (o.lap > 0 && sc > o.sec && lap === o.maxLap) { const v = o.lapT - o.sT; o.cur[o.sec] = v; o.sT = o.lapT; const k = o.sec; o.sec = sc; this.sector(o, k, v); }
      o.prog = o.dist;
    } this.rank();
  }
  sector(o, k, v) { const b = this.sectBest[k], pb = o.bestSec ? o.bestSec[k] : 1e9; let c = 'y'; if (v < pb) c = 'g'; if (v < b && o.valid) { c = 'p'; this.sectBest[k] = v; } (o.secCol ??= ['', '', ''])[k] = c; if (o.player) this.on('sector', { o, k, v, c, d: v - Math.min(pb, b) }); }
  rank() {
    const C = this.order = this.cars.slice().sort((a, b) => a.ret !== b.ret ? (a.ret ? 1 : -1) : a.done && b.done ? a.place - b.place : a.done ? -1 : b.done ? 1 : (b.dist ?? 0) - (a.dist ?? 0)); C.forEach((o, i) => { const p = o.pos; o.pos = i + 1; o.ahead = C[i - 1]; o.behind = C[i + 1]; const v = Math.max(o.sim.vlong || 0, 18); o.int = i && !o.ret ? (C[i - 1].done ? o.int : (C[i - 1].dist - o.dist) / v) : 0; o.gap = i ? (C[0].done && !o.done ? o.gap : (C[0].dist - o.dist) / v) : 0; if (o.done && i) { o.int = o.total - C[i - 1].total; o.gap = o.total - C[0].total; } if (p !== o.pos && o.player && this.state === 'run' && this.t - this.go > 5 && !o.done) this.on('place', { o, from: p, to: o.pos }); });
  }
}
export { SPEC };
