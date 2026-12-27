// Crash model. Every car is a cluster of spheres with their own stiffness: they crush, break off and take their forces
// where the car is really touched, so cars pitch, climb over wheels, roll and come to rest. No rendering in here.
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, H0 = .295;
export const LOST = { WL: 1, WR: 2, RW: 8, W: i => 16 << i };
const WL = 0, WR = 1, NOSE = 2, SL = 3, SR = 4, TOP = 5, REAR = 6, RW = 7, W0 = 8, S0 = 12;
// x, y, z (metres, car space, 0 = ground), radius, part, stiffness N/m, elastic travel, depth where the hard structure starts
const S = (x, y, z, r, part, k, el, mx) => ({ x, y, z, r, part, k, el, mx, w: part >= W0 && part < S0 ? part - W0 : -1 }), two = (x, y, z, r, a, b, k, el, mx) => [S(-x, y, z, r, a, k, el, mx), S(x, y, z, r, b, k, el, mx)];
export const SPH = [
  ...two(.82, .20, -2.74, .17, WL, WR, 50e3, .05, .55), ...two(.44, .15, -2.89, .12, WL, WR, 50e3, .05, .55), // front wing
  S(0, .22, -2.84, .17, NOSE, 900e3, .03, .60), S(0, .32, -2.45, .17, NOSE, 1300e3, .03, .45), S(0, .45, -1.95, .22, NOSE, 1700e3, .03, .25), S(0, .48, -1.45, .28, NOSE, 2200e3, .03, .10),
  ...two(.665, .36, -1.835, .30, W0, W0 + 1, 520e3, .05, .26), ...two(.644, .36, 1.531, .32, W0 + 2, W0 + 3, 520e3, .05, .26), // wheels
  ...two(.42, .38, -.72, .33, SL, SR, 1200e3, .03, .20), ...two(.42, .38, -.05, .33, SL, SR, 1200e3, .03, .20), ...two(.40, .36, .60, .32, SL, SR, 1100e3, .03, .22), // side pods and floor
  S(0, .80, -.80, .17, TOP, 2600e3, .03, .03), ...two(.22, .78, -.35, .14, TOP, TOP, 2600e3, .03, .03), S(0, .90, .15, .17, TOP, 2200e3, .03, .05), S(0, .72, .75, .22, TOP, 600e3, .03, .16), // halo, roll hoop, engine cover
  S(0, .42, 1.25, .30, REAR, 1800e3, .03, .12), S(0, .42, 2.0, .20, REAR, 1100e3, .03, .30), ...two(.38, .30, 1.95, .19, REAR, REAR, 700e3, .03, .30), // gearbox and rear crash structure
  ...two(.42, .80, 2.10, .14, RW, RW, 160e3, .05, .5), ...two(.46, .60, 2.25, .12, RW, RW, 160e3, .05, .5), // rear wing
  ...two(.50, .30, -1.835, .16, S0, S0 + 1, 1200e3, .03, .10), ...two(.48, .30, 1.531, .16, S0 + 2, S0 + 3, 1200e3, .03, .10), // hubs, once their wheel is gone
];
export const NS = SPH.length;
// the damage state of one car; sev: 2 realistic, 1 light, 0 none
export function fresh(c) {
  c.cr = new Float32Array(NS); c.cd = new Float32Array(NS * 3); c.act = new Uint8Array(NS); c.sw = new Float64Array(NS * 3); c.scr = []; c.parts = []; c.sev ??= 2; c.frag ??= 1; c.gf = { i: 0 }; c.wf = { i: 0 }; heal(c);
}
export function heal(c) {
  c.cr.fill(0); c.cd.fill(0); c.lost = 0; c.dm = { wl: 0, wr: 0, rw: 0, nose: 0, side: 0, rear: 0, su: [0, 0, 0, 0] }; c.wreck = false; c.fwL = c.rwL = c.flL = c.enL = c.suL = 0; c.damage = 0; c.airT = 0; c.flipT = 0; c.hotT = 0; c.gk = 1; c.dv = 0; c.scr.length = 0; c.parts.length = 0; for (const w of c.wh) { w.gone = false; w.toe = 0; w.camb = 0; } acts(c); c.dk = (c.dk || 0) + 1;
}
function acts(c) { for (let k = 0; k < NS; k++) { const p = SPH[k].part; c.act[k] = p === WL ? !(c.lost & 1) : p === WR ? !(c.lost & 2) : p === RW ? !(c.lost & 8) : p >= S0 ? (c.lost >> (4 + p - S0)) & 1 : p >= W0 ? !((c.lost >> (4 + p - W0)) & 1) : 1; } }
function place(c) { const R = c.R, p = c.p, w = c.sw; for (let k = 0, j = 0; k < NS; k++, j += 3) { const s = SPH[k], x = s.x, y = s.y - H0, z = s.z; w[j] = p[0] + R[0] * x + R[3] * y + R[6] * z; w[j + 1] = p[1] + R[1] * x + R[4] * y + R[7] * z; w[j + 2] = p[2] + R[2] * x + R[5] * y + R[8] * z; } }
// mobility (1 / effective mass) of a point at arm a, along direction n
function mob(c, ax, ay, az, nx, ny, nz) { const R = c.R, I = c.sp.I, tx = ay * nz - az * ny, ty = az * nx - ax * nz, tz = ax * ny - ay * nx, a = tx * R[0] + ty * R[1] + tz * R[2], b = tx * R[3] + ty * R[4] + tz * R[5], d = tx * R[6] + ty * R[7] + tz * R[8]; return 1 / c.sp.m + a * a / I[0] + b * b / I[1] + d * d / I[2]; }
function push(c, ax, ay, az, jx, jy, jz) { const R = c.R, I = c.sp.I, v = c.v, w = c.w, m = c.sp.m; v[0] += jx / m; v[1] += jy / m; v[2] += jz / m; const tx = ay * jz - az * jy, ty = az * jx - ax * jz, tz = ax * jy - ay * jx, a = (tx * R[0] + ty * R[1] + tz * R[2]) / I[0], b = (tx * R[3] + ty * R[4] + tz * R[5]) / I[1], d = (tx * R[6] + ty * R[7] + tz * R[8]) / I[2]; w[0] += R[0] * a + R[3] * b + R[6] * d; w[1] += R[1] * a + R[4] * b + R[7] * d; w[2] += R[2] * a + R[5] * b + R[8] * d; }
// surface speed added by a spinning wheel at the offset d from its hub
const SP = [0, 0, 0]; function spin(c, i, dx, dy, dz) { const o = -c.wh[i].om, R = c.R; SP[0] = o * (R[1] * dz - R[2] * dy); SP[1] = o * (R[2] * dx - R[0] * dz); SP[2] = o * (R[0] * dy - R[1] * dx); }
const hard = (s, x) => x > s.mx ? 1 + 120 * (x - s.mx) : 1;
// one sphere against something that does not move: n points towards the car
function hit(c, k, pen, nx, ny, nz, px, py, pz, dt, Kw, mu, rest, gnd) {
  const s = SPH[k], ax = px - c.p[0], ay = py - c.p[1], az = pz - c.p[2], v = c.v, w = c.w; let pe = pen - c.cr[k]; if (pe <= 0) return 0;
  let vx = v[0] + w[1] * az - w[2] * ay, vy = v[1] + w[2] * ax - w[0] * az, vz = v[2] + w[0] * ay - w[1] * ax; const vn = vx * nx + vy * ny + vz * nz, K0 = s.k * hard(s, c.cr[k]), K = K0 * Kw / (K0 + Kw);
  if (vn < 0 && s.w < 0 && pe > s.el && c.sev) { const g = pen * Kw / (K0 + Kw) - s.el; if (g > c.cr[k] && (!gnd || -vn > 2.5)) { c.cr[k] = Math.min(g, s.mx + .12); keep(c, k, nx, ny, nz); pe = pen - c.cr[k]; } }
  const F = K * pen * Math.min(1, pe / s.el), im = mob(c, ax, ay, az, nx, ny, nz), out = Math.min(gnd ? .8 : 1.4, pe * 7), J = vn < 0 ? Math.min(F * dt, (-vn * (1 + rest) + out * .2) / im) : Math.min(F * dt * Math.max(rest, .05), Math.max(0, out - vn) / im); if (J <= 0) return 0;
  let jx = nx * J, jy = ny * J, jz = nz * J; vx -= nx * vn; vy -= ny * vn; vz -= nz * vn; if (s.w >= 0) { const j = k * 3; spin(c, s.w, px - c.sw[j], py - c.sw[j + 1], pz - c.sw[j + 2]); const q = SP[0] * nx + SP[1] * ny + SP[2] * nz; vx += (SP[0] - q * nx) * .55; vy += (SP[1] - q * ny) * .55; vz += (SP[2] - q * nz) * .55; }
  const vt = Math.sqrt(vx * vx + vy * vy + vz * vz); if (vt > .02) { const tx = -vx / vt, ty = -vy / vt, tz = -vz / vt, jt = Math.min(mu * J, vt / mob(c, ax, ay, az, tx, ty, tz)); jx += tx * jt; jy += ty * jt; jz += tz * jt; if (s.w >= 0) { const o = c.wh[s.w]; o.om -= Math.sign(o.om) * Math.min(Math.abs(o.om), jt * .20 / 1.15); } }
  push(c, ax, ay, az, jx, jy, jz); c.dv += J / c.sp.m; note(c, k, -vn, vt, F, px, py, pz, gnd); if (vn < 0) hurt(c, k, F / s.k, -vn, gnd); return -vn;
}
function keep(c, k, nx, ny, nz) { const R = c.R, j = k * 3, d = c.cd; d[j] = nx * R[0] + ny * R[1] + nz * R[2]; d[j + 1] = nx * R[3] + ny * R[4] + nz * R[5]; d[j + 2] = nx * R[6] + ny * R[7] + nz * R[8]; c.dk++; }
// what the effects and the sound need to know
function note(c, k, vn, vt, F, x, y, z, gnd) { const e = c.ev; if (vn > 2.5 && !gnd) c.hotT = 3; if (vn > e.hit && !(gnd && vn < 2)) { e.hit = vn; e.hx = x; e.hy = y; e.hz = z; } if (vt > 3) { e.scrape = Math.max(e.scrape, Math.min(1, vt / 40) * Math.min(1, F / 9000)); if (e.hit < 1.5) { e.hx = x; e.hy = y; e.hz = z; } if (c.scr.length < 30 && F > 1200) c.scr.push(x, y, z, Math.min(1, vt / 30), gnd ? c.gf.type : -1); } }
// damage by part: x = how far the part was pressed in (m)
function hurt(c, k, x, vn, gnd) {
  if (!c.sev) return; const s = SPH[k], D = c.dm, f = c.frag * (c.sev === 1 ? .55 : 1), P = s.part; let ch = 0;
  if (P === WL || P === WR) { const l = (x - .05) / .16 * f, n = P === WL ? 'wl' : 'wr'; if (l > D[n]) { D[n] = l; ch = 1; if (l >= 1) lose(c, P === WL ? 1 : 2); } }
  else if (P === NOSE) { const l = Math.max(0, (c.cr[k] + (k > 4 ? .15 : 0) - .12) / .55) * f; if (l > D.nose) { D.nose = l; ch = 1; } }
  else if (P === SL || P === SR) { const l = (c.cr[k] - .02) / .24 * f; if (l > D.side) { D.side = l; ch = 1; } }
  else if (P === REAR) { const l = (c.cr[k] - .03) / .32 * f; if (l > D.rear) { D.rear = l; ch = 1; } }
  else if (P === RW) { const l = (x - .05) / .18 * f; if (l > D.rw) { D.rw = l; ch = 1; if (l >= 1) lose(c, 8); } }
  else if (s.w >= 0) { const i = s.w, l = (x - .07) / .18 * f; if (l > D.su[i]) { D.su[i] = c.sev === 1 ? Math.min(l, .9) : l; ch = 1; if (l >= 1 && c.sev > 1) lose(c, 16 << i); } }
  if (ch) sum(c);
}
export function sum(c) {
  const D = c.dm, q = x => clamp(x, 0, 1); c.fwL = ((c.lost & 1 ? 1 : q(D.wl) * .45) + (c.lost & 2 ? 1 : q(D.wr) * .45)) / 2; c.rwL = c.lost & 8 ? 1 : q(D.rw) * .4; c.flL = Math.max(q(D.side), q(D.nose) * .6); c.enL = Math.max(q(D.rear), q(D.side) * .5); let m = 0; for (let i = 0; i < 4; i++) { const s = q(D.su[i]), w = c.wh[i], sg = i & 1 ? 1 : -1; if (s > m) m = s; w.toe = s > .02 && !w.gone ? sg * (i < 2 ? .050 : .028) * s * (c.sev === 1 ? .5 : 1) : 0; w.camb = s; } c.suL = m;
  c.damage = clamp(Math.max(c.fwL * .6, c.rwL * .7, c.flL * .6, c.enL * .8, c.suL * .8) + .15 * (c.fwL + c.rwL + c.flL + c.enL + c.suL) / 5, 0, 1); if (c.lost >> 4 || (c.sev > 1 && (D.nose >= 1 || D.side >= 1 || D.rear >= 1))) { c.wreck = true; c.damage = 1; }
}
export function lose(c, bit) {
  if (c.lost & bit) return; c.lost |= bit; if (bit >= 16) { const i = Math.log2(bit) - 4 | 0, w = c.wh[i]; w.gone = true; w.contact = false; w.Fz = 0; w.slide = 0; c.parts.push({ bit, i, om: w.om }); w.om = 0; } else c.parts.push({ bit }); if (c.parts.length > 12) c.parts.shift(); acts(c); c.dk++; sum(c);
}
// a hard landing: v = speed into the ground at this wheel (m/s)
export function land(c, i, v) { const l = (v - 3.8) / 5.6 * c.frag * (c.sev === 1 ? .55 : 1), D = c.dm; if (l > D.su[i]) { D.su[i] = c.sev === 1 ? Math.min(l, .9) : l; if (l >= 1 && c.sev > 1) lose(c, 16 << i); sum(c); } }
// barriers follow the edge of the corridor
export function walls(c, dt) {
  const T = c.track, l = c.loc, sd = l.t > 0 ? 0 : 1, lim = T.barrier(l.i, l.u, sd), at = Math.abs(l.t); if (at < lim - 4.1) return; const N = T.N, sg = sd ? -1 : 1, o = c.wf; place(c); let top = 0;
  for (let k = 0, j = 0; k < NS; k++, j += 3) {
    if (!c.act[k]) continue; const x = c.sw[j], y = c.sw[j + 1], z = c.sw[j + 2], s = SPH[k]; T.locate(x, z, l.i, o); if (o.t * sg < 0) continue; const q = sd * N + o.i, ty = T.tyre[q] > .5, pen = Math.abs(o.t) + s.r - T.barrier(o.i, o.u, sd) + (ty ? .95 : .06); if (pen <= c.cr[k]) continue;
    const B0 = T.barrier(o.i, 0, sd), B1 = T.barrier(o.i, 1, sd), sl = (B1 - B0) / T.ds; let nx = -o.lx * sg - o.lz * sl, nz = -o.lz * sg + o.lx * sl; const m = 1 / Math.hypot(nx, nz); nx *= m; nz *= m;
    const up = y - s.r - T.height(o.i, o.u, Math.sign(o.t) * Math.min(Math.abs(o.t), lim)) > 1.06, con = T.wall[q] > .5, Kw = up ? 90e3 : ty ? 800e3 * (pen > .85 ? 1 + 14 * (pen - .85) : 1) : con ? 9e6 : 2e6; const h = hit(c, k, pen, nx, 0, nz, x - nx * s.r, y, z - nz * s.r, dt, Kw, up ? .5 : ty ? .55 : con ? .30 : .27, ty ? .10 : .05, false); if (h > top) { top = h; c.ev.tyre = ty; }
  }
  // nothing gets through, however fast
  if (at > lim - .45) { const nx = -l.lx * sg, nz = -l.lz * sg, vn = c.v[0] * nx + c.v[2] * nz, d = at - lim + .45; c.p[0] += nx * d; c.p[2] += nz * d; if (vn < 0) { c.v[0] -= nx * vn; c.v[2] -= nz * vn; } }
}
const MU = [.50, .52, .52, .62, .90];
// body against the ground, once the car has left its wheels
export function ground(c, dt) {
  const T = c.track, f = c.gf; place(c);
  for (let k = 0, j = 0; k < NS; k++, j += 3) { const s = SPH[k]; if (!c.act[k] || s.w >= 0) continue; const x = c.sw[j], y = c.sw[j + 1], z = c.sw[j + 2]; T.surf(x, z, c.loc.i, f); const pen = s.r - (y - f.y) * f.ny; if (pen <= 0) continue; hit(c, k, pen, f.nx, f.ny, f.nz, x - f.nx * s.r, y - f.ny * s.r, z - f.nz * s.r, dt, f.type > 2 ? 420e3 : 5e6, MU[f.type], .06, true); }
}
// car against car
export function cars(a, b, dt) {
  const dx = b.p[0] - a.p[0], dy = b.p[1] - a.p[1], dz = b.p[2] - a.p[2]; if (dx * dx + dz * dz > 35 || dy > 2.4 || dy < -2.4) return 0; place(b); let pl = false, top = 0; const Ra = a.R, W = b.sw;
  for (let j = 0, q = 0; j < NS; j++, q += 3) {
    if (!b.act[j]) continue; const sb = SPH[j], ex = W[q] - a.p[0], ey = W[q + 1] - a.p[1], ez = W[q + 2] - a.p[2], lx = ex * Ra[0] + ey * Ra[1] + ez * Ra[2]; if (lx > .99 + sb.r || lx < -.99 - sb.r) continue; const lz = ex * Ra[6] + ey * Ra[7] + ez * Ra[8]; if (lz < -3.02 - sb.r || lz > 2.38 + sb.r) continue; const ly = ex * Ra[3] + ey * Ra[4] + ez * Ra[5] + H0; if (ly > 1.1 + sb.r || ly < -sb.r) continue;
    for (let i = 0; i < NS; i++) {
      if (!a.act[i]) continue; const sa = SPH[i], ux = lx - sa.x, uy = ly - sa.y, uz = lz - sa.z, rr = sa.r + sb.r, d2 = ux * ux + uy * uy + uz * uz; if (d2 >= rr * rr) continue; const d = Math.sqrt(d2), pen = rr - d, pe0 = pen - a.cr[i] - b.cr[j]; if (pe0 <= 0) continue; if (!pl) { place(a); pl = true; }
      // direction from a to b; deep contacts follow the closing direction, so nothing slips through
      let nx, ny, nz; if (d > .02) { const e = 1 / d; nx = (Ra[0] * ux + Ra[3] * uy + Ra[6] * uz) * e; ny = (Ra[1] * ux + Ra[4] * uy + Ra[7] * uz) * e; nz = (Ra[2] * ux + Ra[5] * uy + Ra[8] * uz) * e; } else { nx = ny = nz = 0; } const deep = clamp((pen / rr - .30) / .45, 0, 1); if (deep > 0) { let gx = a.v[0] - b.v[0], gz = a.v[2] - b.v[2], m = Math.hypot(gx, gz); if (m < 1.5) { gx = dx; gz = dz; m = Math.hypot(dx, dz) || 1; } nx = nx * (1 - deep) + gx / m * deep; ny *= 1 - deep; nz = nz * (1 - deep) + gz / m * deep; const l = Math.hypot(nx, ny, nz); if (l < .05) { nx = gx / m; ny = 0; nz = gz / m; } else { nx /= l; ny /= l; nz /= l; } }
      const g = i * 3, px = a.sw[g] + nx * (sa.r - pen * .5), py = a.sw[g + 1] + ny * (sa.r - pen * .5), pz = a.sw[g + 2] + nz * (sa.r - pen * .5), ax = px - a.p[0], ay = py - a.p[1], az = pz - a.p[2], bx = px - b.p[0], by = py - b.p[1], bz = pz - b.p[2];
      let vx = b.v[0] + b.w[1] * bz - b.w[2] * by - a.v[0] - a.w[1] * az + a.w[2] * ay, vy = b.v[1] + b.w[2] * bx - b.w[0] * bz - a.v[1] - a.w[2] * ax + a.w[0] * az, vz = b.v[2] + b.w[0] * by - b.w[1] * bx - a.v[2] - a.w[0] * ay + a.w[1] * ax; const vn = vx * nx + vy * ny + vz * nz, Ka = sa.k * hard(sa, a.cr[i]), Kb = sb.k * hard(sb, b.cr[j]), K = Ka * Kb / (Ka + Kb), el = Math.max(sa.el, sb.el); let pe = pe0;
      if (vn < 0 && pe > el) { const x = pe - el; if (sa.w < 0 && a.sev) { a.cr[i] = Math.min(a.cr[i] + x * Kb / (Ka + Kb), sa.mx + .12); keep(a, i, -nx, -ny, -nz); } if (sb.w < 0 && b.sev) { b.cr[j] = Math.min(b.cr[j] + x * Ka / (Ka + Kb), sb.mx + .12); keep(b, j, nx, ny, nz); } pe = Math.max(pen - a.cr[i] - b.cr[j], .001); }
      const F = K * pen * Math.min(1, pe / el), im = mob(a, ax, ay, az, nx, ny, nz) + mob(b, bx, by, bz, nx, ny, nz), out = Math.min(1.5, pe * 6), J = vn < 0 ? Math.min(F * dt, (-vn * 1.05 + out * .2) / im) : Math.min(F * dt * .06, Math.max(0, out - vn) / im); if (J <= 0) continue;
      // friction, with the tread of spinning wheels: a wheel that runs into a wheel climbs it
      vx -= nx * vn; vy -= ny * vn; vz -= nz * vn; if (sa.w >= 0) { spin(a, sa.w, px - a.sw[g], py - a.sw[g + 1], pz - a.sw[g + 2]); const n = SP[0] * nx + SP[1] * ny + SP[2] * nz; vx -= SP[0] - n * nx; vy -= SP[1] - n * ny; vz -= SP[2] - n * nz; } if (sb.w >= 0) { spin(b, sb.w, px - W[q], py - W[q + 1], pz - W[q + 2]); const n = SP[0] * nx + SP[1] * ny + SP[2] * nz; vx += SP[0] - n * nx; vy += SP[1] - n * ny; vz += SP[2] - n * nz; }
      const vt = Math.sqrt(vx * vx + vy * vy + vz * vz), ww = sa.w >= 0 && sb.w >= 0; let jx = nx * J, jy = ny * J, jz = nz * J; if (vt > .02) { const tx = -vx / vt, ty = -vy / vt, tz = -vz / vt, mu = ww ? 1.1 : .26, jt = Math.min(mu * J, vt / (mob(a, ax, ay, az, tx, ty, tz) + mob(b, bx, by, bz, tx, ty, tz))); jx += tx * jt; jy += ty * jt; jz += tz * jt; if (ww) { const o = a.wh[sa.w], u = b.wh[sb.w]; o.om -= Math.sign(o.om) * Math.min(Math.abs(o.om), jt * .22 / 1.15); u.om -= Math.sign(u.om) * Math.min(Math.abs(u.om), jt * .22 / 1.15); } }
      push(a, ax, ay, az, -jx, -jy, -jz); push(b, bx, by, bz, jx, jy, jz); a.dv += J / a.sp.m; b.dv += J / b.sp.m; const vs = Math.min(vt, Math.hypot(a.v[0] - b.v[0], a.v[2] - b.v[2])); note(a, i, -vn, vs, F, px, py, pz, false); note(b, j, -vn, vs, F, px, py, pz, false); a.ev.car = b.ev.car = 1; if (vn < 0) { hurt(a, i, F / sa.k, -vn, false); hurt(b, j, F / sb.k, -vn, false); if (-vn > top) top = -vn; }
    }
  }
  return top;
}
// the deepest dents, for drawing: position, direction and depth in car space
export function dents(c, out, n = 5) { const L = []; for (let k = 0; k < NS; k++) if (c.cr[k] > .015 && c.act[k] && SPH[k].w < 0 && SPH[k].part < S0) L.push(k); L.sort((a, b) => c.cr[b] - c.cr[a]); for (let i = 0; i < n; i++) { const k = L[i], o = i * 8; if (k === undefined) { for (let q = 0; q < 8; q++) out[o + q] = 0; continue; } const s = SPH[k], j = k * 3, x = c.cd[j], y = c.cd[j + 1], z = c.cd[j + 2], d = c.cr[k]; out[o] = s.x - x * s.r; out[o + 1] = s.y - y * s.r; out[o + 2] = s.z - z * s.r; out[o + 3] = s.r + .20 + d * 1.15; out[o + 4] = x * d; out[o + 5] = y * d; out[o + 6] = z * d; out[o + 7] = 1; } return L.length; }
