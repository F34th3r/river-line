// Driver that follows the racing line on the real car physics, with racecraft. Also used as autopilot.
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export class Driver {
  constructor(car, o = {}) { this.car = car; this.T = car.track; this.skill = o.skill ?? 1; this.aggr = o.aggr ?? .5; this.off = 0; this.offT = 0; this.seed = o.seed ?? Math.random() * 100; this.react = o.react ?? .25; this.stuck = 0; this.side = 0; this.time = 0; this.GR = o.GR ?? 1.07; }
  // others: cars nearby as { s, t, v }
  drive(dt, others = [], opt = {}) {
    const c = this.car, T = this.T, sp = c.sp, v = Math.max(c.vlong || 0, 0), s = c.loc.s, t = c.loc.t, L = sp.zr - sp.zf, hw = T.at(T.w, s); this.time += dt; const RV = c.wet > .5 ? T.wetV : T.dryV;
    const line = T.at(T.rt, s), w = hw - 1.15; let lo = -w, hi = w, vcap = 1e9, lead = null, ld = 1e9, front = true, sv = 1e9; const calm = opt.calm || 0; const crn = Math.abs(T.at(T.lk, s + v * .55)), here = Math.abs(T.at(T.lk, s + 4));
    for (const o of others) {
      let d = o.s - s; if (d > T.L / 2) d -= T.L; else if (d < -T.L / 2) d += T.L; const lat = o.t - t, al = Math.abs(lat);
      if (d > -6.3 && d < 6.3) { const need = 2.4; if (lat > 0) hi = Math.min(hi, o.t - need); else lo = Math.max(lo, o.t + need); if (d > .6 || (d > -.6 && o.i > this.i)) { front = false; if (o.v < sv) sv = o.v; if (al < 2.15) vcap = Math.min(vcap, Math.max(o.v - .4 - (2.15 - al) * (d > 3.4 ? 2.2 : 1.1), 2)); } }
      else if (d > 0 && v - o.v > 10 && al < 3.8 && d < 90) vcap = Math.min(vcap, o.v + 7 + Math.max(al - 2.3, 0) * 16 + Math.sqrt(2 * 11 * Math.max(d - 7, 0))); // much slower car: pass with room, not flat out
      if (d > 6.3 && d < 9 + v * .55 + Math.max(v - o.v, 0) * 2.6 && Math.abs(o.t - (line + this.off)) < 2.35 && d < ld) { ld = d; lead = o; }
    }
    // overtaking: pick a side with room, prefer the one closer to the line of the next corner
    if (lead) {
      const gap = ld - 5.7, hd = .022 + (crn > .003 || here > .003 ? .032 : 0) + .075 * calm, near = T.at(T.rt, s + 25 + v * .9), can = calm > .5 ? crn < .004 && ld < 14 : crn < .009 || ld < 9; let A = lead.t + 2.75, B = lead.t - 2.75; const okA = A < hi, okB = B > lo, cA = okA ? Math.abs(A - near) + Math.abs(A - t) * .35 - (this.side > 0 ? 1.4 : 0) : 99, cB = okB ? Math.abs(B - near) + Math.abs(B - t) * .35 - (this.side < 0 ? 1.4 : 0) : 99; let pass = false;
      if (can && Math.min(cA, cB) < 60 && (v > lead.v - .8 || gap < 7)) { this.side = cA < cB ? 1 : -1; this.offT = (cA < cB ? A : B) - line; pass = true; } else if (!can) this.offT *= Math.exp(-dt * 1.2);
      const over = Math.abs(lead.t - t) < 2.15 + .7 * calm; if (over || !pass) { const lv = Math.max(lead.v - (lead.car ? lead.car.brake : 0) * v * .030, 0), k = gap - 1.5 - v * hd; vcap = Math.min(vcap, k > 0 ? lv + Math.sqrt(2 * (pass ? 5.5 : 4.4) * k) : lv - clamp(-k * .55, .1, 2.2)); }
    } else { this.offT *= Math.exp(-dt * .5); if (Math.abs(this.offT) < .25) this.side = 0; }
    // a slow car stays on its side of the road until it is up to speed again
    const pr = T.at(RV, s); if (v < 28 && v < pr * .55 && Math.abs(t) > 1.2 && others.some(o => { let d = s - o.s; if (d < -T.L / 2) d += T.L; else if (d > T.L / 2) d -= T.L; return d > 4 && d < 150 && o.v > v + 5; })) this.offT = Math.sign(t) * Math.max(w - .4, Math.min(Math.abs(t), w)) - line;
    const rate = 1.2 + v * .05; this.off += clamp(clamp(this.offT, -9, 9) - this.off, -rate * dt, rate * dt);
    // steering target
    const Ld = 5.2 + v * .235, sA = s + Ld, q = T.wrap(sA) / T.ds, a = q | 0, u = q - a, A = a % T.N, B = (a + 1) % T.N, wa = T.at(T.w, sA) - 1.1; let tl = clamp(T.at(T.rt, sA) + this.off + Math.sin(this.time * .37 + this.seed) * .20, -wa, wa);
    if (hi < lo) { tl = (hi + lo) / 2; if (!front) vcap = Math.min(vcap, Math.max(sv - .7, 3)); } else { const p = tl; tl = clamp(tl, lo, hi); if (Math.abs(p - tl) > 1.2 && here > .008 && !front) vcap = Math.min(vcap, Math.max(sv - .1, 4)); } if (Math.abs(tl) > wa) { tl = clamp(tl, -wa, wa); if (!front) vcap = Math.min(vcap, Math.max(sv - .5, 3)); }
    let lx = T.lx[A] * (1 - u) + T.lx[B] * u, lz = T.lz[A] * (1 - u) + T.lz[B] * u; const m = 1 / Math.hypot(lx, lz), gx = T.x[A] * (1 - u) + T.x[B] * u + lx * m * tl - c.p[0], gz = T.z[A] * (1 - u) + T.z[B] * u + lz * m * tl - c.p[2], R = c.R, fx = -(gx * R[6] + gz * R[8]), rx = gx * R[0] + gz * R[2], D = Math.hypot(fx, rx), eta = Math.atan2(-rx, fx), kp = 2 * Math.sin(clamp(eta, -1.3, 1.3)) / Math.max(D, 3);
    const yr = c.w[0] * R[3] + c.w[1] * R[4] + c.w[2] * R[5]; let st = Math.atan(L * kp) + (kp * v - yr) * clamp(.05 + .6 / Math.max(v, 6), 0, .11); const mx = Math.min(.34, Math.atan(L * 42 / (v * v + 60)) + .115); const sat = Math.abs(st) > mx * .98 && v > 18 ? 1 : 0; this.sat = (this.sat || 0) + (sat - (this.sat || 0)) * Math.min(1, dt * (sat ? 6 : 10)); st = clamp(st, -mx, mx); c.steer += clamp(st - c.steer, -dt * 3.2, dt * 3.2);
    // speed
    const sk = Math.min(1.0, this.skill * (opt.pace ?? 1)); let vt = 1e9; for (let k = 0; k < 4; k++) { const d = v * (.035 + k * .085); vt = Math.min(vt, T.at(RV, s + d) + k * .9); }
    const wide = Math.abs(tl - T.at(T.rt, sA)); vt *= sk * (1 - clamp(wide - .5, 0, 6) * (here > .006 || crn > .006 ? .026 : .003)) * (1 - .20 * c.fwL - .16 * c.rwL - .10 * c.flL - .12 * c.suL) * (1 - .062 * c.dirty * (here > .003 || crn > .003 ? 1 : .2)) * Math.sqrt(clamp(c.mu, .3, 1.2)); if (c.wet > .5) vt *= .975; const er = Math.abs(t - clamp(line + this.off, lo, hi)); if (here > .0025 || crn > .0025) vt *= 1 - clamp(er - 1.4, 0, 6) * .024; if (this.sat > .25) vt = Math.min(vt, v - 1.5 * (this.sat - .25));
    // grip that is really there, with less downforce in dirty air or with broken wings: lift before the front tyres give up
    const can = this.GR * (1.80 - 4.6e-5 * v * v) * (c.wet > .5 ? .68 : 1) * c.mu * (9.81 + .00319 * v * v * (1 - .26 * c.dirty) * (1 - .5 * c.fwL) * (1 - .2 * c.flL)); let rm = 0; for (let k = 0; k < 5; k++) rm = Math.max(rm, Math.abs(T.at(T.lk, s + v * (.04 + k * .11)))); rm *= v * v / can; if (rm > .95) vt = Math.min(vt, v * Math.sqrt(.95 / rm)); if (Math.abs(t) > w + 1.6 && v > 12) vt = Math.min(vt, Math.max(12, pr * (crn > .004 || here > .004 ? .62 : .85)));
    if (opt.vmax) vt = Math.min(vt, opt.vmax); vt = Math.min(vt, vcap); const e = vt - v; let thr = clamp(e * .42 + .25, 0, 1), br = 0; if (e < -.35) { thr = 0; br = clamp((-e - .3) * .30, 0, 1); } if (Math.abs(t) > w + 2.2) thr = Math.min(thr, .5);
    c.brk = !front || lead ? clamp((v - vcap - 2.5) * .35, 0, 1.9) : 0; c.throttle += clamp(thr - c.throttle, -dt * 9, dt * 5.5); c.brake += clamp(br - c.brake, -dt * 9, dt * 12); const k = Math.abs(T.at(T.lk, s + v * .5)); c.boost = !!opt.boost && c.batt > .15 && k < .002 && v > 40; c.flapOpen = !!opt.flap && k < .0012 && br < .05 && c.throttle > .9 && v > 45;
    if (v < 2.5 && !c.hold && !opt.vmax) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 2);
  }
}
