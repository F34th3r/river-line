// Open-wheel car: 6 degree of freedom body, four sprung wheels, combined-slip tyres, aero, hybrid power unit.
// Car space: x right, y up, -z forward. Origin of the 3D model = on the ground under the centre of gravity.
import { SURF } from './track.js';
const G = 9.81, RHO = 1.2, clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
export const SPEC = {
  m: 818, hcg: .295, I: [1000, 1080, 190], // pitch, yaw, roll
  r: .36, zf: -1.8354, zr: 1.5307, xf: .805, xr: .774,
  k: [215e3, 195e3], c: [7600, 7000], cr: [9800, 9200], arb: [150e3, 60e3], stop: .040, kstop: 520e3,
  mu: [1.78, 1.86], ls: .062, Fz0: 4300, sa: [.118, .108], sr: .105, // peak grip, load sensitivity, slip angle/ratio at the peak
  ClA: 4.35, bal: .447, CdA: 1.22, flapCd: .27, flapCl: .55,
  P: 612e3, Pe: 132e3, idle: 4200, redline: 12600, limit: 12950, Ie: .048, Iw: 1.15,
  gears: [16.6, 12.6, 10.05, 8.35, 7.1, 6.16, 5.42, 4.74], brake: [4700, 3650], width: 1.0, half: 2.72,
};
// normalised power curve of the V6
const PC = [[4000, .22], [6000, .43], [8000, .67], [9000, .80], [10000, .915], [10800, .98], [11500, 1], [12200, .985], [12950, .93]];
const pcurve = r => { if (r <= PC[0][0]) return PC[0][1] * r / PC[0][0]; for (let i = 1; i < PC.length; i++) if (r < PC[i][0]) { const [a, b] = PC[i - 1], [c, d] = PC[i]; return b + (d - b) * (r - a) / (c - a); } return .85; };
// tyre curve: 1 at slip 1, falls gently to ~.84 when sliding
const curve = s => { const b = 1.72 * s, e = b - .12 * (b - Math.atan(b)); return Math.sin(1.52 * Math.atan(e)) / .99995; };
export const SURFACE = [ // grip, rolling drag, roughness
  { mu: 1, drag: 0, rough: 0 }, { mu: .965, drag: 0, rough: .15 }, { mu: .97, drag: 0, rough: .05 }, { mu: .50, drag: .055, rough: 1 }, { mu: .56, drag: .26, rough: 1.5 }];

export class CarSim {
  constructor(track, o = {}) {
    this.track = track; this.sp = { ...SPEC, ...o }; this.p = [0, 0, 0]; this.v = [0, 0, 0]; this.w = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.R = new Float64Array(9);
    this.wh = [0, 1, 2, 3].map(i => ({ i, front: i < 2, x: (i % 2 ? 1 : -1) * (i < 2 ? this.sp.xf : this.sp.xr), z: i < 2 ? this.sp.zf : this.sp.zr, om: 0, rot: 0, comp: 0, Fz: 2000, Fx: 0, Fy: 0, sx: 0, sy: 0, slip: 0, sa: 0, sr: 0, T: 82, wear: 0, type: 0, contact: true, lock: 0, spin: 0, hub: 0, sf: { i: 0 } }));
    this.gear = 1; this.rpm = 4500; this.shiftT = 0; this.shiftDir = 0; this.steer = 0; this.throttle = 0; this.brake = 0; this.batt = 1; this.boost = false; this.flap = 0; this.flapOpen = false; this.mu = 1; this.wet = 0; this.slipstream = 0; this.dirty = 0; this.damage = 0; this.hold = false; this.auto = true; this.tc = 1; this.abs = 1; this.stab = .35; this.ev = { spark: 0, hit: 0, kerb: 0, shift: 0, scrape: 0, bottom: 0 }; this.g = [0, 0, 0]; this.speed = 0; this.loc = { i: 0, u: 0, s: 0, t: 0 }; this.time = 0; this.rev = false; this.clutch = 1; this.powerScale = 1; this.wearK = 1; this.drag2 = 1; this.brk = 0;
    for (const w of this.wh) w.x0 = (w.front ? -this.sp.zr / (this.sp.zf - this.sp.zr) : this.sp.zf / (this.sp.zf - this.sp.zr)) * this.sp.m * G / 2 / this.sp.k[w.front ? 0 : 1];
  }
  reset(s, t = 0, v = 0) {
    const T = this.track, P = T.pos(s, t), sf = T.surf(P.x, P.z, P.i, {}); this.p = [P.x, sf.y + this.sp.hcg, P.z]; this.v = [P.fx * v, sf.grade * v, P.fz * v]; this.w = [0, 0, 0];
    // orientation from the track: back = -forward, up = normal
    const n = [sf.nx, sf.ny, sf.nz]; let f = [P.fx, 0, P.fz]; const d = f[0] * n[0] + f[1] * n[1] + f[2] * n[2]; f = f.map((a, i) => a - n[i] * d); const m = Math.hypot(...f); f = f.map(a => a / m); const r = [f[1] * n[2] - f[2] * n[1], f[2] * n[0] - f[0] * n[2], f[0] * n[1] - f[1] * n[0]]; this.setBasis(r, n, f.map(a => -a));
    for (const w of this.wh) { w.om = v / this.sp.r; w.sx = w.sy = 0; w.sf.i = P.i; w.comp = 0; w.lock = 0; w.spin = 0; } this.gear = v > 1 ? this.bestGear(v) : 1; this.steer = 0; this.shiftT = 0; this.loc.i = P.i; T.locate(P.x, P.z, P.i, this.loc); this.speed = v; this.rpm = Math.max(this.sp.idle, v / this.sp.r * this.sp.gears[this.gear - 1] * 9.549); this.rev = false; this.kin();
  }
  setBasis(r, u, b) { // columns -> quaternion
    const m00 = r[0], m10 = r[1], m20 = r[2], m01 = u[0], m11 = u[1], m21 = u[2], m02 = b[0], m12 = b[1], m22 = b[2], t = m00 + m11 + m22; let x, y, z, w;
    if (t > 0) { const s = .5 / Math.sqrt(t + 1); w = .25 / s; x = (m21 - m12) * s; y = (m02 - m20) * s; z = (m10 - m01) * s; } else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); w = (m21 - m12) / s; x = .25 * s; y = (m01 + m10) / s; z = (m02 + m20) / s; } else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); w = (m02 - m20) / s; x = (m01 + m10) / s; y = .25 * s; z = (m12 + m21) / s; } else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); w = (m10 - m01) / s; x = (m02 + m20) / s; y = (m12 + m21) / s; z = .25 * s; }
    this.q = [x, y, z, w];
  }
  kin() { const [x, y, z, w] = this.q, R = this.R; R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y + z * w); R[2] = 2 * (x * z - y * w); R[3] = 2 * (x * y - z * w); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z + x * w); R[6] = 2 * (x * z + y * w); R[7] = 2 * (y * z - x * w); R[8] = 1 - 2 * (x * x + y * y); } // columns: right, up, back
  bestGear(v) { const g = this.sp.gears; let b = 1; for (let i = 0; i < 8; i++) { const r = v / this.sp.r * g[i] * 9.549; if (r > 11900) b = Math.min(8, i + 2); } return b; }
  shift(d) { const g = this.gear + d; if (this.shiftT > 0 || g < 1 || g > 8) return false; if (d < 0) { const r = this.wh[2].om * .5 + this.wh[3].om * .5; if (r * this.sp.gears[g - 1] * 9.549 > this.sp.limit + 250) return false; } this.gear = g; this.shiftT = d > 0 ? .045 : .06; this.shiftDir = d; this.ev.shift = d; return true; }
  autoShift(dt) {
    if (this.shiftT > 0 || this.rev) return; const om = (this.wh[2].om + this.wh[3].om) / 2, vx = this.vlong, v = Math.max(vx, 0) / this.sp.r, g = this.sp.gears; this.coolT = (this.coolT || 0) - dt; if (this.coolT > 0) return;
    const r = Math.min(om, v * 1.08 + 4) * g[this.gear - 1] * 9.549;
    if (r > 12250 && this.gear < 8 && this.throttle > .1) { this.shift(1); this.coolT = .12; }
    else if (this.gear > 1) { const rd = v * g[this.gear - 2] * 9.549; if (rd < (this.brake > .1 ? 11300 : this.throttle > .5 ? 10300 : 9300)) { this.shift(-1); this.coolT = this.brake > .1 ? .085 : .16; } }
  }
  step(dt) {
    const sp = this.sp, R = this.R, p = this.p, v = this.v, w = this.w, T = this.track; this.time += dt; this.kin();
    const rx = R[0], ry = R[1], rz = R[2], ux = R[3], uy = R[4], uz = R[5], bx = R[6], by = R[7], bz = R[8];
    const vl = -(v[0] * bx + v[1] * by + v[2] * bz), vs = v[0] * rx + v[1] * ry + v[2] * rz, sp2 = v[0] * v[0] + v[1] * v[1] + v[2] * v[2], V = Math.sqrt(sp2); this.vlong = vl; this.vlat = vs; this.speed = V;
    let Fx = 0, Fy = -sp.m * G, Fz = 0, Tx = 0, Ty = 0, Tz = 0; const add = (fx, fy, fz, ax, ay, az) => { Fx += fx; Fy += fy; Fz += fz; Tx += ay * fz - az * fy; Ty += az * fx - ax * fz; Tz += ax * fy - ay * fx; };
    // --- aero
    this.flap += clamp((this.flapOpen ? 1 : 0) - this.flap, -dt * 7, dt * 7); const cb = V > 1 ? clamp(vl / V, 0, 1) : 1, q = .5 * RHO * sp2, df = q * cb * cb * (sp.ClA - this.flap * sp.flapCl) * (1 - .22 * this.dirty) * (1 - .12 * this.damage), dr = q * (sp.CdA - this.flap * sp.flapCd) * (1 - .30 * this.slipstream) * (1 + (1 - cb) * .8) * this.drag2;
    const bal = sp.bal + this.flap * .035 - .05 * this.damage - .025 * this.dirty, dff = df * bal, dfr = df - dff; this.df = df; if (V > .5) { Fx -= dr * v[0] / V; Fy -= dr * v[1] / V; Fz -= dr * v[2] / V; }
    add(-ux * dff, -uy * dff, -uz * dff, bx * sp.zf, by * sp.zf, bz * sp.zf); add(-ux * dfr, -uy * dfr, -uz * dfr, bx * sp.zr, by * sp.zr, bz * sp.zr);
    // the player's brakes bite harder than the tyres alone would allow
    if (this.brk > 0 && this.brake > .02 && !this.rev && V > .2) { const F = this.brake * this.brk * sp.m * G * Math.min(1, V / 3) / V; Fx -= F * v[0]; Fy -= F * v[1]; Fz -= F * v[2]; }
    // --- power unit
    const gr = this.rev ? -14 : sp.gears[this.gear - 1], rl = this.wh[2], rr = this.wh[3], omr = (rl.om + rr.om) / 2; let erpm = omr * gr * 9.549; let cl = 1, thr = this.throttle;
    if (erpm < 7200 && !this.rev) { const want = lerp(sp.idle, 9800, thr); cl = clamp(erpm / Math.max(want, 1), .0, 1); this.rpm += clamp(Math.max(erpm, want) - this.rpm, -26000 * dt, 34000 * dt); } else this.rpm += clamp(Math.max(erpm, sp.idle) - this.rpm, -90000 * dt, 90000 * dt) ;
    if (this.shiftT > 0) { this.shiftT -= dt; if (this.shiftDir > 0) thr = 0; } this.cut = this.rpm > sp.limit; if (this.cut) thr = 0;
    this.boosting = this.boost && this.batt > .005 && thr > .6 && V > 14; const pw = (pcurve(this.rpm) * sp.P + (this.rpm > 6500 ? sp.Pe * (this.boosting ? 1.85 : this.batt > .02 ? .82 : .35) : 0)) * this.powerScale * (1 - .04 * this.damage); this.batt = clamp(this.batt + dt * ((this.brake > .05 && V > 15 ? .062 * this.brake : 0) + (thr < .05 && V > 20 ? .022 : 0) + .0028 - (this.boosting ? .085 : 0)), 0, 1);
    let te = pw / Math.max(this.rpm * .10472, 300) * thr; if (this.rev) te *= .35;
    // traction control
    if (this.tc > 0 && thr > 0) { const sl = Math.max(rl.sr, rr.sr) / sp.sr, sy = Math.max(Math.abs(rl.sa), Math.abs(rr.sa)) / sp.sa[1], lim = lerp(1.7, .92 - .30 * clamp(sy - .35, 0, 1), this.tc); this.tcCut = clamp((this.tcCut || 0) + ((sl > lim ? (sl - lim) * 16 : -3.2)) * dt * 3, 0, .93); te *= 1 - this.tcCut; } else this.tcCut = 0;
    const eb = this.shiftT > 0 ? 0 : (1 - Math.min(1, this.throttle * 6)) * (22 + 58 * clamp((this.rpm - 4500) / 8000, 0, 1)); let tw = (te - (omr * gr > 40 ? eb : 0)) * gr * .5 * (erpm < 7200 ? Math.max(cl, .55) : 1);
    if (this.hold) tw = 0;
    const lockT = clamp((rl.om - rr.om) * 420, -900 - Math.abs(tw) * .45, 900 + Math.abs(tw) * .45);
    // --- wheels
    let kerb = 0, onRoad = 0, slideMax = 0; const st = this.steer, cs = Math.cos(st), ss = Math.sin(st); const wh = this.wh;
    for (let i = 0; i < 4; i++) { // contact
      const o = wh[i], a = o.front ? 0 : 1, ly = sp.r - sp.hcg, lx = o.x, lz = o.z; const ax = rx * lx + ux * ly + bx * lz, ay = ry * lx + uy * ly + by * lz, az = rz * lx + uz * ly + bz * lz, sf = T.surf(p[0] + ax, p[2] + az, o.sf.i, o.sf); o.type = sf.type;
      const S = SURFACE[sf.type]; let gy = sf.y; if (S.rough || true) { const nn = sf.s * 1.0; gy += (Math.sin(nn * .9 + sf.t * .7) + Math.sin(nn * 2.3 + 1.3 + sf.t * 1.9) * .6 + Math.sin(nn * 5.1 + sf.t * 2.3) * .35) * (.0011 + S.rough * .0075); }
      const pen = sp.r - (p[1] + ay - gy) * sf.ny, vx = v[0] + w[1] * az - w[2] * ay, vy = v[1] + w[2] * ax - w[0] * az, vz = v[2] + w[0] * ay - w[1] * ax, xd = -(vx * sf.nx + vy * sf.ny + vz * sf.nz); o.ax = ax; o.ay = ay; o.az = az; o.pen = pen; o.xd = xd; o.hub = clamp(pen, -.055, .09);
    }
    for (let i = 0; i < 4; i++) {
      const o = wh[i], a = o.front ? 0 : 1, oth = wh[i ^ 1], sf = o.sf, S = SURFACE[o.type]; const x = o.x0 + o.pen; let N = 0;
      if (x > 0) { N = sp.k[a] * x + (o.xd > 0 ? sp.c[a] : sp.cr[a]) * o.xd + sp.arb[a] * clamp(o.pen - oth.pen, -.05, .05); if (o.pen > sp.stop) N += sp.kstop * (o.pen - sp.stop); N = clamp(N, 0, 42e3); } o.contact = N > 0; o.Fz = N; if (o.type === SURF.KERB) kerb = Math.max(kerb, 1); if (sf.edge < .15) onRoad++;
      // tyre axes on the surface
      let fx = o.front ? -rx * ss - bx * cs : -bx, fy = o.front ? -ry * ss - by * cs : -by, fz = o.front ? -rz * ss - bz * cs : -bz; const d = fx * sf.nx + fy * sf.ny + fz * sf.nz; fx -= sf.nx * d; fy -= sf.ny * d; fz -= sf.nz * d; const m = 1 / Math.sqrt(fx * fx + fy * fy + fz * fz); fx *= m; fy *= m; fz *= m; const sx = fy * sf.nz - fz * sf.ny, sy = fz * sf.nx - fx * sf.nz, sz = fx * sf.ny - fy * sf.nx;
      const cx = o.ax - sf.nx * sp.r, cy = o.ay - sf.ny * sp.r, cz = o.az - sf.nz * sp.r, vx = v[0] + w[1] * cz - w[2] * cy, vy = v[1] + w[2] * cx - w[0] * cz, vz = v[2] + w[0] * cy - w[1] * cx, vlo = vx * fx + vy * fy + vz * fz, vla = vx * sx + vy * sy + vz * sz;
      const va = Math.max(Math.abs(vlo), 2.6), sr = (o.om * sp.r - vlo) / va, sa = Math.atan2(vla, va), rlx = Math.min(1, dt * (Math.abs(vlo) + 5) / .22); o.sa += (sa - o.sa) * rlx; o.sr = sr;
      const tm = 1 - clamp(Math.abs(o.T - 98) / 95, 0, 1) ** 2 * .30, mu0 = sp.mu[a] * this.mu * S.mu * (o.type === 0 || o.type === 2 ? 1 - .34 * this.wet : 1 - .5 * this.wet) * tm * (1 - .16 * o.wear) * clamp(1 - sp.ls * (N / sp.Fz0 - 1), .62, 1.08), soft = 1 + (S.rough > .5 ? 1.6 : 0) + this.wet * .35, nx = sr / (sp.sr * soft), ny = o.sa / (sp.sa[a] * soft), sl = Math.sqrt(nx * nx + ny * ny) + 1e-6, F = N * mu0 * curve(sl); let flo = F * nx / sl, fla = -F * ny / sl; o.slip = sl; o.sx = nx; o.sy = ny; slideMax = Math.max(slideMax, sl);
      // wheel spin, implicit in the slip force
      let drive = a ? tw + (i === 2 ? -lockT : lockT) : 0; const Ie = a && cl > .9 ? .5 * sp.Ie * gr * gr : 0, I = sp.Iw + Ie; let bt = (this.brake * sp.brake[a] + (this.hold ? 6000 : 0)) * (a ? 1 : 1);
      if (this.abs > 0 && this.brake > 0 && Math.abs(vlo) > 3) { const t = -sr / sp.sr, lim = lerp(3, 1.0, this.abs); o.absK = clamp((o.absK === undefined ? 1 : o.absK) + (t > lim ? -(t - lim) * 60 : 7) * dt, .12, 1); bt *= o.absK; }
      const kF = N * mu0 * 2.6 / (sp.sr * soft * va) * sp.r, om0 = o.om; let num = drive - flo * sp.r; o.om += num * dt / (I + dt * kF * sp.r); const bd = bt * dt / (I + dt * kF * sp.r); if (Math.abs(o.om) <= bd) o.om = 0; else o.om -= Math.sign(o.om) * bd;
      o.lock = o.om === 0 && V > 3 && N > 0 ? 1 : 0; o.spin = o.om * sp.r - vlo; o.rot += o.om * dt; o.Fx = flo; o.Fy = fla;
      // rolling resistance and ploughing in soft ground
      const rrs = N * (.011 + S.drag * (o.type === 4 ? clamp(V / 12, .4, 1.5) : 1)) + (this.wet > 0 ? this.wet * N * .012 : 0); flo -= clamp(vlo * 900, -rrs, rrs);
      add(sf.nx * N + fx * flo + sx * fla, sf.ny * N + fy * flo + sy * fla, sf.nz * N + fz * flo + sz * fla, cx, cy, cz);
      // heat and wear
      const pwr = (Math.abs(flo * o.spin) + Math.abs(fla * vla)) * 1e-3; o.T += dt * (pwr * .105 + (N > 100 ? V * .045 : 0) - (o.T - 28) * (.030 + V * .00058) * (1 + this.wet * .8)); o.wear = Math.min(1, o.wear + pwr * dt * 5.4e-6 * this.wearK * (o.T > 118 ? 1.8 : 1)); o.slide = N > 200 ? clamp((sl - 1.15) * .7, 0, 1) * clamp(V / 10, 0, 1) : 0;
    }
    // --- floor
    let spark = 0; for (let j = 0; j < 3; j++) { const lz = [-1.35, 0, 1.45][j], ly = [.012, .014, .040][j] - sp.hcg, ax = ux * ly + bx * lz, ay = uy * ly + by * lz, az = uz * ly + bz * lz, sf = T.surf(p[0] + ax, p[2] + az, wh[j === 0 ? 0 : 2].sf.i, this._f || (this._f = { i: 0 })), g = p[1] + ay - sf.y; if (g < 0) { const vy = v[1] + w[2] * ax - w[0] * az, N = clamp(-g * 900e3 - vy * 9000, 0, 40e3), fr = N * .22 / Math.max(V, 1); add(-v[0] * fr, N, -v[2] * fr, ax, ay, az); spark = Math.max(spark, clamp(N / 9000, 0, 1) * (sf.type < 3 ? 1 : 0)); } }
    this.ev.spark = Math.max(this.ev.spark, V > 25 ? spark : 0); this.ev.kerb = kerb; this.onRoad = onRoad; this.slide = slideMax;
    // --- stability help: yaw damping towards what the front wheels ask for
    const yr = w[0] * ux + w[1] * uy + w[2] * uz; if (this.stab > 0 && V > 8 && onRoad > 1) { const want = clamp(vl * Math.tan(st) / (sp.zr - sp.zf), -22 / V, 22 / V), beta = Math.atan2(vs, Math.max(vl, 4)); const M = (clamp((want - yr) * 5200, -6500, 6500) + clamp(-beta * 9000, -4200, 4200) * 0 - yr * 380) * this.stab * clamp(V / 30, .3, 1.6); Tx += ux * M; Ty += uy * M; Tz += uz * M; }
    // --- integrate
    const im = dt / sp.m; this.g[0] += ((Fx * rx + Fy * ry + Fz * rz) / sp.m / G + ry - this.g[0]) * Math.min(1, dt * 14); this.g[1] += ((Fx * ux + Fy * uy + Fz * uz) / sp.m / G + uy - this.g[1]) * Math.min(1, dt * 14); this.g[2] += (-(Fx * bx + Fy * by + Fz * bz) / sp.m / G - by - this.g[2]) * Math.min(1, dt * 14);
    v[0] += Fx * im; v[1] += Fy * im; v[2] += Fz * im; const tx = (Tx * rx + Ty * ry + Tz * rz) / sp.I[0], ty = (Tx * ux + Ty * uy + Tz * uz) / sp.I[1], tz = (Tx * bx + Ty * by + Tz * bz) / sp.I[2]; w[0] += (rx * tx + ux * ty + bx * tz) * dt; w[1] += (ry * tx + uy * ty + by * tz) * dt; w[2] += (rz * tx + uz * ty + bz * tz) * dt; const dm = 1 - dt * .06; w[0] *= dm; w[1] *= dm; w[2] *= dm;
    if (this.hold) { v[0] = v[2] = 0; w[1] = 0; }
    p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt; const Q = this.q, hx = w[0] * dt * .5, hy = w[1] * dt * .5, hz = w[2] * dt * .5, [a, b, c, e] = Q; Q[0] = a + hx * e + hy * c - hz * b; Q[1] = b + hy * e + hz * a - hx * c; Q[2] = c + hz * e + hx * b - hy * a; Q[3] = e - hx * a - hy * b - hz * c; const n = 1 / Math.sqrt(Q[0] * Q[0] + Q[1] * Q[1] + Q[2] * Q[2] + Q[3] * Q[3]); Q[0] *= n; Q[1] *= n; Q[2] *= n; Q[3] *= n;
    T.locate(p[0], p[2], this.loc.i, this.loc); this.walls(dt); if (this.auto) this.autoShift(dt);
  }
  // barriers follow the corridor border; the four body corners are tested
  walls(dt) {
    const T = this.track, l = this.loc, w = T.w[l.i], sd = l.t > 0 ? 0 : 1, lim = T.barrier(l.i, l.u, sd); if (Math.abs(l.t) < lim - 3.2) return; const sp = this.sp, R = this.R, p = this.p, v = this.v, W = this.w, sg = sd ? -1 : 1, tyre = T.tyre[sd * T.N + l.i] > .5, o = this._w || (this._w = { i: 0 });
    for (let c = 0; c < 4; c++) {
      const lx = (c & 1 ? 1 : -1) * .98, lz = c < 2 ? -2.72 : 2.62, ax = R[0] * lx + R[6] * lz, az = R[2] * lx + R[8] * lz; o.i = l.i; T.locate(p[0] + ax, p[2] + az, l.i, o); if (o.t * sg < 0) continue; const b = T.barrier(o.i, o.u, sd) - (tyre ? .95 : .12), pen = Math.abs(o.t) - b; if (pen <= 0) continue;
      const j = (o.i + 1) % T.N, B0 = T.barrier(o.i, 0, sd), B1 = T.barrier(o.i, 1, sd), sl = (B1 - B0) / T.ds * sg; let nx = -o.lx * sg, nz = -o.lz * sg; const Fx = -o.lz, Fz = o.lx; nx += Fx * sl * sg; nz += Fz * sl * sg; const m = 1 / Math.hypot(nx, nz); nx *= m; nz *= m;
      const vx = v[0] + W[1] * az, vz = v[2] - W[1] * ax, vn = vx * nx + vz * nz, push = Math.min(pen, .25) * (tyre ? .10 : .5); p[0] += nx * push; p[2] += nz * push; if (vn >= 0) continue;
      const rn = ax * nz - az * nx, im = 1 / sp.m + rn * rn / sp.I[1], e = tyre ? .06 : .16, jn = -(1 + e) * vn / im * (tyre ? .45 : .8), tx = -nz, tz = nx, vt = vx * tx + vz * tz, rt = ax * tz - az * tx, jt = clamp(-vt / (1 / sp.m + rt * rt / sp.I[1]), -jn * (tyre ? .55 : .26), jn * (tyre ? .55 : .26));
      v[0] += (nx * jn + tx * jt) / sp.m; v[2] += (nz * jn + tz * jt) / sp.m; W[1] -= (rn * jn + rt * jt) / sp.I[1]; this.ev.hit = Math.max(this.ev.hit, -vn); this.ev.scrape = Math.max(this.ev.scrape, Math.min(1, Math.abs(vt) / 40)); this.ev.hx = p[0] + ax; this.ev.hz = p[2] + az; this.ev.tyre = tyre; if (-vn > 7) this.damage = Math.min(1, this.damage + (-vn - 6) * .03 * (this.tough ?? 1));
    }
  }
}
// car against car: oriented boxes on the ground plane
export function collide(a, b) {
  const dx = b.p[0] - a.p[0], dz = b.p[2] - a.p[2]; if (dx * dx + dz * dz > 34 || Math.abs(a.p[1] - b.p[1]) > 1.6) return 0; const HX = .96, HZ = 2.66, ax = [[a.R[0], a.R[2]], [a.R[6], a.R[8]], [b.R[0], b.R[2]], [b.R[6], b.R[8]]]; let best = 1e9, nx = 0, nz = 0;
  for (const [x0, z0] of ax) { const m = Math.hypot(x0, z0), x = x0 / m, z = z0 / m, ra = Math.abs(a.R[0] * x + a.R[2] * z) * HX + Math.abs(a.R[6] * x + a.R[8] * z) * HZ, rb = Math.abs(b.R[0] * x + b.R[2] * z) * HX + Math.abs(b.R[6] * x + b.R[8] * z) * HZ, d = dx * x + dz * z, o = ra + rb - Math.abs(d); if (o <= 0) return 0; if (o < best) { best = o; const s = d < 0 ? -1 : 1; nx = x * s; nz = z * s; } }
  // contact point: average of the corners that are inside the other box
  let cx = 0, cz = 0, n = 0; for (const [u, v] of [[a, b], [b, a]]) for (let c = 0; c < 4; c++) { const lx = c & 1 ? HX : -HX, lz = c < 2 ? -HZ : HZ, x = u.p[0] + u.R[0] * lx + u.R[6] * lz, z = u.p[2] + u.R[2] * lx + u.R[8] * lz, ex = x - v.p[0], ez = z - v.p[2]; if (Math.abs(ex * v.R[0] + ez * v.R[2]) < HX + .05 && Math.abs(ex * v.R[6] + ez * v.R[8]) < HZ + .05) { cx += x; cz += z; n++; } } if (n) { cx /= n; cz /= n; } else { cx = (a.p[0] + b.p[0]) / 2; cz = (a.p[2] + b.p[2]) / 2; }
  const ra = [cx - a.p[0], cz - a.p[2]], rb = [cx - b.p[0], cz - b.p[2]], ma = a.sp.m, mb = b.sp.m, vx = b.v[0] + b.w[1] * rb[1] - a.v[0] - a.w[1] * ra[1], vz = b.v[2] - b.w[1] * rb[0] - a.v[2] + a.w[1] * ra[0], vn = vx * nx + vz * nz, k = best * .5; a.p[0] -= nx * k * .5; a.p[2] -= nz * k * .5; b.p[0] += nx * k * .5; b.p[2] += nz * k * .5; if (vn >= 0) return 0;
  const an = ra[0] * nz - ra[1] * nx, bn = rb[0] * nz - rb[1] * nx, IY = 1700, im = 1 / ma + 1 / mb + an * an / IY + bn * bn / IY, j = -1.12 * vn / im, tx = -nz, tz = nx, vt = vx * tx + vz * tz, jt = clamp(-vt * 200, -.18 * j, .18 * j), jx = nx * j + tx * jt, jz = nz * j + tz * jt;
  a.v[0] -= jx / ma; a.v[2] -= jz / ma; b.v[0] += jx / mb; b.v[2] += jz / mb; a.w[1] += (ra[0] * jz - ra[1] * jx) / IY; b.w[1] -= (rb[0] * jz - rb[1] * jx) / IY; for (const c of [a, b]) { c.ev.hit = Math.max(c.ev.hit, -vn * .8); c.ev.hx = cx; c.ev.hz = cz; c.ev.car = 1; if (-vn > 5) c.damage = Math.min(1, c.damage + (-vn - 4.5) * .016 * (c.tough ?? 1)); } return -vn;
}
