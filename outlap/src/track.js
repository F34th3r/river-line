// Circuit data + fast surface queries. No rendering code in here, so it also runs in node for tuning.
// Track space: s = metres along the centre line, t = metres from the centre line (+ = left).
const buf = s => { const b = atob(s), n = b.length, u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = b.charCodeAt(i); return u.buffer; };
export const dec = o => {
  const b = buf(o.d); if (o.t === 'f32') return new Float32Array(b); if (o.t === 'u16') return new Uint16Array(b);
  const u = new Uint16Array(b), f = new Float32Array(u.length), k = (o.hi - o.lo) / 65535; for (let i = 0; i < u.length; i++) f[i] = o.lo + u[i] * k; return f;
};
export const SURF = { ROAD: 0, KERB: 1, RUNOFF: 2, GRASS: 3, GRAVEL: 4 };
export const KERB_W = 1.3;
const cr = (a, b, c, d, u) => b + .5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
const crd = (a, b, c, d, u) => .5 * (c - a + u * (2 * (2 * a - 5 * b + 4 * c - d) + u * 3 * (3 * (b - c) + d - a)));
export const kerbProfile = q => q <= 0 || q >= 1 ? 0 : q < .62 ? (x => x * x * (3 - 2 * x))(q / .62) : q < .86 ? 1 : 1 - (q - .86) / .14;

export class Track {
  constructor(w) {
    this.N = w.N; this.L = w.L; this.ds = w.ds; this.start = w.start; this.corners = w.corners; this.raw = w; this.fr = w.fr; this.M = w.fr.length;
    for (const k of ['x', 'y', 'z', 'h', 'k', 'bank', 'w', 'rt', 'rv', 'ro', 'extra', 'asph', 'g0', 'g1', 'kerb', 'kh', 'tyre', 'wall', 'fence', 'vh']) this[k] = dec(w[k]);
    const N = this.N; this.fx = new Float32Array(N); this.fz = new Float32Array(N); this.lx = new Float32Array(N); this.lz = new Float32Array(N);
    for (let i = 0; i < N; i++) { const c = Math.cos(this.h[i]), s = Math.sin(this.h[i]); this.fx[i] = c; this.fz[i] = -s; this.lx[i] = -s; this.lz[i] = -c; }
    // curvature of the racing line (signed, + = left) for the AI
    const px = new Float64Array(N), pz = new Float64Array(N); for (let i = 0; i < N; i++) { px[i] = this.x[i] + this.lx[i] * this.rt[i]; pz[i] = this.z[i] + this.lz[i] * this.rt[i]; }
    this.lk = new Float32Array(N); const S = 3; for (let i = 0; i < N; i++) { const a = (i - S + N) % N, b = (i + S) % N; const ax = px[i] - px[a], az = pz[i] - pz[a], bx = px[b] - px[i], bz = pz[b] - pz[i], c = Math.hypot(px[b] - px[a], pz[b] - pz[a]); this.lk[i] = -2 * (ax * bz - az * bx) / (Math.hypot(ax, az) * Math.hypot(bx, bz) * c + 1e-9); }
    this.px = px; this.pz = pz; this.dry = this.rv; this.wetV = this.profile(.63, .93); this.dryV = this.profile(1, 1);
    this.sector = [1560, 3330].map(v => v); // sector ends, metres after the start line
  }
  // fastest possible speed along the racing line for a given grip (quasi steady state, forward and backward passes)
  profile(gk, pk) {
    const N = this.N, g = 9.81, m = 818, rho = 1.2, ClA = 4.3, CdA = 1.22, P = 735e3 * pk, mu = 1.74 * gk, v = new Float32Array(N), dl = new Float32Array(N), sl = new Float32Array(N), zz = new Float32Array(N), k = new Float32Array(N); for (let i = 0; i < N; i++) { const j = (i + 1) % N, h = (i - 1 + N) % N; dl[i] = Math.hypot(this.px[j] - this.px[i], this.pz[j] - this.pz[i]); sl[i] = (this.y[j] - this.y[h]) / (2 * this.ds); let q = 0; for (let a = -2; a <= 2; a++) q += this.lk[(i + a + N) % N]; k[i] = Math.abs(q / 5); } for (let i = 0; i < N; i++) { let q = 0; for (let a = 1; a < 5; a++) q += sl[(i + a) % N] - sl[(i - a + N) % N]; zz[i] = q / 4 / (5 * this.ds); }
    const Nf = (V, i) => m * (g + V * V * zz[i]) + .5 * rho * ClA * V * V, bk = i => Math.abs(this.bank[i]) * Math.sign(-this.bank[i] * this.lk[i] || 1); for (let i = 0; i < N; i++) { let lo = 5, hi = 130; for (let n = 0; n < 24; n++) { const a = (lo + hi) / 2; if (m * a * a * k[i] - m * g * bk(i) < mu * Math.max(Nf(a, i), 0) * .985) lo = a; else hi = a; } v[i] = Math.min(lo, 97); }
    const lim = (V, i) => { const F = mu * Math.max(Nf(V, i), 0), l = Math.max(0, m * V * V * k[i] - m * g * bk(i)); return Math.sqrt(Math.max(F * F - l * l, 0)); };
    for (let r = 0; r < 2; r++) { for (let i = 0; i < N; i++) { const j = (i + 1) % N, F = Math.min(lim(v[i], i) * .62, P / Math.max(v[i], 8)), a = (F - .5 * rho * CdA * v[i] * v[i] - 120 - m * g * sl[i]) / m; v[j] = Math.min(v[j], Math.sqrt(Math.max(v[i] * v[i] + 2 * a * dl[i], 9))); } for (let i = N - 1; i >= 0; i--) { const j = (i + 1) % N, F = Math.min(lim(v[j], j) * .93, 60e3), a = (F + .5 * rho * CdA * v[j] * v[j] + m * g * sl[j]) / m; v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * a * dl[i])); } } return v;
  }
  wrap(s) { s %= this.L; return s < 0 ? s + this.L : s; }
  // distance after the start line
  lapS(s) { return this.wrap(s - this.start); }
  at(a, s) { const q = this.wrap(s) / this.ds, i = q | 0, u = q - i; return a[i % this.N] * (1 - u) + a[(i + 1) % this.N] * u; }
  at2(a, sd, s) { const q = this.wrap(s) / this.ds, i = q | 0, u = q - i, o = sd * this.N; return a[o + i % this.N] * (1 - u) + a[o + (i + 1) % this.N] * u; }
  pos(s, t, out = {}) { const q = this.wrap(s) / this.ds, i = (q | 0) % this.N, u = q - (q | 0), j = (i + 1) % this.N; const l = (a) => a[i] * (1 - u) + a[j] * u; const lx = l(this.lx), lz = l(this.lz), n = 1 / Math.hypot(lx, lz); out.x = l(this.x) + lx * n * t; out.z = l(this.z) + lz * n * t; out.lx = lx * n; out.lz = lz * n; out.fx = -lz * n; out.fz = lx * n; out.i = i; out.y = this.height(i, u, t); return out; }
  nearest(x, z) { let b = 0, d = 1e18; for (let i = 0; i < this.N; i += 2) { const a = x - this.x[i], c = z - this.z[i], e = a * a + c * c; if (e < d) { d = e; b = i; } } return b; }
  height(i, u, t) { // smooth height of road or verge
    const N = this.N, a = (i - 1 + N) % N, c = (i + 1) % N, d = (i + 2) % N, w = this.w[i] * (1 - u) + this.w[c] * u, at = Math.abs(t);
    const y = cr(this.y[a], this.y[i], this.y[c], this.y[d], u), b = cr(this.bank[a], this.bank[i], this.bank[c], this.bank[d], u);
    if (at <= w) return y + t * b;
    const sd = t > 0 ? 0 : 1, o = sd * N, wd = (this.ro[o + i] + this.extra[o + i]) * (1 - u) + (this.ro[o + c] + this.extra[o + c]) * u, f = Math.min(1, (at - w) / wd), M = this.M; let j = 0; while (j < M - 2 && f > this.fr[j + 1]) j++;
    const q = (f - this.fr[j]) / (this.fr[j + 1] - this.fr[j]), p0 = (o + i) * M + j, p1 = (o + c) * M + j; return (this.vh[p0] * (1 - q) + this.vh[p0 + 1] * q) * (1 - u) + (this.vh[p1] * (1 - q) + this.vh[p1 + 1] * q) * u;
  }
  locate(x, z, hint, o) {
    const { N, ds, k, fx, fz, lx, lz } = this; let i = hint, u = 0, t = 0;
    for (let n = 0; n < 60; n++) { const dx = x - this.x[i], dz = z - this.z[i], lo = dx * fx[i] + dz * fz[i]; t = dx * lx[i] + dz * lz[i]; const r = 1 - k[i] * t; u = lo / (r < .3 ? .3 : r) / ds; let st = Math.round(u); if (st === 0) break; st = st > 24 ? 24 : st < -24 ? -24 : st; i = (i + st + N) % N; }
    if (u < 0) { i = (i - 1 + N) % N; u += 1; } if (u < 0) u = 0; else if (u > 1) u = 1;
    const j = (i + 1) % N, cx = this.x[i] * (1 - u) + this.x[j] * u, cz = this.z[i] * (1 - u) + this.z[j] * u, ax = lx[i] * (1 - u) + lx[j] * u, az = lz[i] * (1 - u) + lz[j] * u, m = 1 / Math.sqrt(ax * ax + az * az);
    o.i = i; o.u = u; o.s = (i + u) * ds; o.t = ((x - cx) * ax + (z - cz) * az) * m; o.lx = ax * m; o.lz = az * m; return o;
  }
  // full surface query for a wheel or a prop: height, normal, material
  surf(x, z, hint, o) {
    this.locate(x, z, hint, o); const { N, M } = this, i = o.i, u = o.u, t = o.t, a = (i - 1 + N) % N, c = (i + 1) % N, d = (i + 2) % N, v = 1 - u;
    const w = this.w[i] * v + this.w[c] * u, at = t < 0 ? -t : t, ya = this.y[a], yb = this.y[i], yc = this.y[c], yd = this.y[d]; let y = cr(ya, yb, yc, yd, u), g = crd(ya, yb, yc, yd, u) / this.ds, b = cr(this.bank[a], this.bank[i], this.bank[c], this.bank[d], u), lat = b;
    o.w = w; o.edge = at - w; const sd = t > 0 ? 0 : 1, q0 = sd * N;
    if (at <= w) { y += t * b; o.type = 0; }
    else {
      const e = at - w, wd = (this.ro[q0 + i] + this.extra[q0 + i]) * v + (this.ro[q0 + c] + this.extra[q0 + c]) * u; let f = e / wd; if (f > 1) f = 1; let j = 0; while (j < M - 2 && f > this.fr[j + 1]) j++;
      const df = this.fr[j + 1] - this.fr[j], q = (f - this.fr[j]) / df, p0 = (q0 + i) * M + j, p1 = (q0 + c) * M + j, h0 = this.vh[p0] * v + this.vh[p1] * u, h1 = this.vh[p0 + 1] * v + this.vh[p1 + 1] * u; y = h0 * (1 - q) + h1 * q; lat = (h1 - h0) / (df * wd) * (t > 0 ? 1 : -1);
      const kb = this.kerb[q0 + i] * v + this.kerb[q0 + c] * u, as = this.asph[q0 + i] * v + this.asph[q0 + c] * u, gb = this.g1[q0 + i] * v + this.g1[q0 + c] * u, ga = this.g0[q0 + i] * v + this.g0[q0 + c] * u;
      if (kb > .3 && e < KERB_W) { o.type = 1; const kh = this.kh[q0 + i] * v + this.kh[q0 + c] * u; y += kh * kb * kerbProfile(e / KERB_W) + .006 * Math.sin(o.s * 10.5); }
      else if (e < as) o.type = 2; else if (gb > 1 && e > ga && e < gb) o.type = 4; else o.type = 3;
    }
    o.y = y; const lx = o.lx, lz = o.lz, Fx = -lz, Fz = lx; let X = g * lz - Fz * lat, Y = Fz * lx - Fx * lz, Zz = Fx * lat - g * lx; const m = 1 / Math.sqrt(X * X + Y * Y + Zz * Zz); o.nx = X * m; o.ny = Y * m; o.nz = Zz * m; o.grade = g; o.bank = lat; return o;
  }
  // barrier: distance from the road edge on the side of t, plus the wall direction
  barrier(i, u, side) { const o = side * this.N, j = (i + 1) % this.N; return this.w[i] * (1 - u) + this.w[j] * u + this.ro[o + i] * (1 - u) + this.ro[o + j] * u; }
}
