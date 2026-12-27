// What flies away in a crash: wheels, wings and carbon splinters, each with its own simple physics.
import { THREE, std } from './gfx.js';
import { TEAMS } from './teams.js';
const V = THREE.Vector3, Qt = THREE.Quaternion, M4 = THREE.Matrix4, clamp = (x, a, b) => x < a ? a : x > b ? b : x, rnd = Math.random, sr = k => (rnd() - .5) * 2 * k;
const HOME = { 1: [-.55, .19, -2.70], 2: [.55, .19, -2.70], 8: [0, .76, 2.08] }, BOX = { 1: [.40, .13, .32], 2: [.40, .13, .32], 8: [.54, .19, .30] };
export class Wreck {
  constructor(scene, T, CF, fx, q) {
    this.T = T; this.CF = CF; this.fx = fx; this.b = []; this.N = q.shards || 110; this.s = []; this.k = 0; this.snd = () => { };
    // a bent, torn piece of laminate
    const g = new THREE.BufferGeometry(), P = [[-1, 0, -.55], [-.2, .10, -.8], [.95, -.05, -.35], [1.1, .04, .25], [.25, .13, .70], [-.55, .02, .55], [0, .16, 0]], ix = []; for (let i = 0; i < 6; i++) ix.push(6, (i + 1) % 6, i); g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3)); g.setIndex(ix); g.computeVertexNormals(); this.m = new THREE.InstancedMesh(g, std({ color: 0xffffff, roughness: .42, metalness: .1, side: THREE.DoubleSide }, null, {}, 'shard'), this.N); this.m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.N * 3), 3); this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.m.frustumCulled = false; this.m.count = 0; scene.add(this.m);
    for (let i = 0; i < this.N; i++) this.s.push({ l: 0, p: new V(), v: new V(), q: new Qt(), w: new V(), s: new V() });
  }
  clear() { this.b.length = 0; for (const s of this.s) s.l = 0; this.CF.loose = []; this.m.count = 0; }
  // take over what broke off this car since the last frame
  car(o, dist) {
    const c = o.sim; if (c.parts.length) { for (const p of c.parts) this.part(o, p); c.parts.length = 0; }
    const e = c.ev; if (o.bang > 3.2 && dist < 170) { const n = Math.min(46, (o.bang - 2.4) * 3.2) * (this.N > 90 ? 1 : .6), col = TEAMS[o.team].c; for (let i = 0; i < n; i++) this.shard(e.hx, e.hy ?? c.p[1], e.hz, c.v, o.bang, rnd() < .42 ? col[rnd() * 3 | 0] : null, c.loc.i); }
  }
  shard(x, y, z, v, h, col, i0) { const s = this.s[this.k = (this.k + 1) % this.N], b = Math.min(1, h / 18); s.p.set(x + sr(.3), y + rnd() * .3, z + sr(.3)); s.v.set(v[0] * (.35 + rnd() * .6) + sr(2 + 7 * b), 1.2 + rnd() * (2.5 + 5 * b), v[2] * (.35 + rnd() * .6) + sr(2 + 7 * b)); s.w.set(sr(26), sr(26), sr(26)); s.q.set(sr(1), sr(1), sr(1), 1).normalize(); const z0 = .035 + rnd() ** 2.6 * .20; s.s.set(z0 * (1 + rnd() * .8), z0, z0 * (.5 + rnd() * .5)); s.l = 16 + rnd() * 10; s.rest = false; s.i = i0; const c = new THREE.Color(col || 0x0d0e10); if (!col) c.setRGB(.012 + rnd() * .014, .012 + rnd() * .014, .014 + rnd() * .016); this.m.instanceColor.setXYZ(this.k, c.r, c.g, c.b); this.dirty = true; }
  part(o, p) {
    const c = o.sim, R = c.R, wheel = p.i !== undefined, f = p.i < 2, h = wheel ? [(p.i & 1 ? 1 : -1) * (f ? .805 : .774), .36, f ? -1.8354 : 1.5307] : HOME[p.bit], lx = h[0], ly = h[1] - .295, lz = h[2], ax = R[0] * lx + R[3] * ly + R[6] * lz, ay = R[1] * lx + R[4] * ly + R[7] * lz, az = R[2] * lx + R[5] * ly + R[8] * lz, w = c.w, sd = Math.sign(lx) || sr(1);
    const b = { bit: p.bit, i: wheel ? p.i : -1, team: o.team, num: o.d.num, compound: o.compound, p: new V(c.p[0] + ax, c.p[1] + ay, c.p[2] + az), v: new V(c.v[0] + w[1] * az - w[2] * ay, c.v[1] + w[2] * ax - w[0] * az, c.v[2] + w[0] * ay - w[1] * ax), q: new Qt(...c.q), w: new V(w[0], w[1], w[2]), t: 0, hint: c.loc.i, loc: {}, sf: { i: c.loc.i }, still: 0, S: wheel ? .36 * (f ? 1 : 1.19) : 1 };
    const out = 1.2 + rnd() * 3; b.v.x += R[0] * sd * out + sr(1); b.v.z += R[2] * sd * out + sr(1); b.v.y += 1.6 + rnd() * 3.6; if (wheel) { const om = p.om * .85; b.w.x -= R[0] * om; b.w.y -= R[1] * om; b.w.z -= R[2] * om; b.w.x += sr(4); b.w.y += sr(4); b.w.z += sr(4); b.left = !(p.i & 1); b.hw = f ? .15 : .19; b.m = 21; b.I = 1.05; } else { b.w.x += sr(9); b.w.y += sr(7); b.w.z += sr(9); b.box = BOX[p.bit]; b.m = 9; b.I = 1.1; } this.b.push(b); if (this.b.length > 12) this.b.shift();
  }
  bump(b, x, y, z, nx, ny, nz, e, mu) { // impulse at the arm x,y,z with normal n; round inertia is close enough here
    const v = b.v, w = b.w; let vx = v.x + w.y * z - w.z * y, vy = v.y + w.z * x - w.x * z, vz = v.z + w.x * y - w.y * x; const vn = vx * nx + vy * ny + vz * nz; if (vn >= 0) return 0; const cx = y * nz - z * ny, cy = z * nx - x * nz, cz = x * ny - y * nx, im = 1 / b.m + (cx * cx + cy * cy + cz * cz) / b.I, j = -(1 + (vn < -.8 ? e : 0)) * vn / im; vx -= vn * nx; vy -= vn * ny; vz -= vn * nz; const vt = Math.hypot(vx, vy, vz); let jx = nx * j, jy = ny * j, jz = nz * j; if (vt > 1e-3) { const jt = Math.min(mu * j, vt / (1 / b.m + (x * x + y * y + z * z) / b.I)) / vt; jx -= vx * jt; jy -= vy * jt; jz -= vz * jt; } v.x += jx / b.m; v.y += jy / b.m; v.z += jz / b.m; w.x += (y * jz - z * jy) / b.I; w.y += (z * jx - x * jz) / b.I; w.z += (x * jy - y * jx) / b.I; return -vn;
  }
  update(dt, cam, cars, wet) {
    const T = this.T, n = Math.max(1, Math.ceil(dt * 200)), h = dt / n, a = this._a || (this._a = new V()), r = this._r || (this._r = new V()), dq = this._dq || (this._dq = new Qt()), L = []; let hit = 0;
    for (const b of this.b) {
      b.t += dt; if (b.still < 1.2) for (let k = 0; k < n; k++) {
        b.v.y -= 9.81 * h; const dr = 1 - h * (b.box ? .35 : .05); b.v.multiplyScalar(dr); b.p.addScaledVector(b.v, h); const wl = b.w.length(); if (wl > 1e-4) { dq.setFromAxisAngle(a.copy(b.w).divideScalar(wl), wl * h); b.q.premultiply(dq).normalize(); } b.w.multiplyScalar(1 - h * .25);
        const s = T.surf(b.p.x, b.p.z, b.sf.i, b.sf), soft = s.type > 2, e = soft ? .22 : b.box ? .24 : .46, mu = soft ? .8 : .62;
        if (b.box) { for (let c = 0; c < 8; c++) { r.set(b.box[0] * (c & 1 ? 1 : -1), b.box[1] * (c & 2 ? 1 : -1), b.box[2] * (c & 4 ? 1 : -1)).applyQuaternion(b.q); const g = (b.p.y + r.y - s.y - (r.x * -s.nx + r.z * -s.nz) / s.ny) * s.ny; if (g < 0) { hit = Math.max(hit, this.bump(b, r.x, r.y, r.z, s.nx, s.ny, s.nz, e, mu * .75)); b.p.y -= g * .35; } } }
        else { a.set(1, 0, 0).applyQuaternion(b.q); const an = a.x * s.nx + a.y * s.ny + a.z * s.nz; r.set(-s.nx + a.x * an, -s.ny + a.y * an, -s.nz + a.z * an); const m = r.length(); if (m > 1e-3) r.multiplyScalar(.36 / m); r.addScaledVector(a, -b.hw * clamp(an / .10, -1, 1)); const g = (b.p.y - s.y) * s.ny + r.x * s.nx + r.y * s.ny + r.z * s.nz; if (g < 0) { hit = Math.max(hit, this.bump(b, r.x, r.y, r.z, s.nx, s.ny, s.nz, e, mu)); b.p.y -= g * .5; if (soft) b.w.multiplyScalar(1 - h * 3); } }
        // barriers, and the wire fence above them
        const sd = s.t > 0 ? 0 : 1, lim = T.barrier(s.i, s.u, sd) - .35 - (T.tyre[sd * T.N + s.i] > .5 ? .9 : 0), over = Math.abs(s.t) - lim; if (over > 0 && b.p.y - s.y < 4) { const sg = sd ? 1 : -1, nx = s.lx * sg, nz = s.lz * sg; b.p.x += nx * over; b.p.z += nz * over; const vn = b.v.x * nx + b.v.z * nz; if (vn < 0) { b.v.x -= nx * vn * 1.4; b.v.z -= nz * vn * 1.4; b.w.x += sr(5); b.w.z += sr(5); hit = Math.max(hit, -vn); } }
      }
      b.still = b.v.lengthSq() < .05 && b.w.lengthSq() < .12 ? b.still + dt : 0;
      // cars run into what is lying around
      for (const o of cars) { if (o.gone) continue; const c = o.sim, dx = b.p.x - c.p[0], dz = b.p.z - c.p[2]; if (dx * dx + dz * dz > 11 || (o === b.o && b.t < .8)) continue; const R = c.R, x = dx * R[0] + dz * R[2], z = dx * R[6] + dz * R[8]; if (Math.abs(x) < 1.15 && z > -3.25 && z < 2.6 && Math.abs(b.p.y - c.p[1]) < .8 && b.t > .7) { const rel = Math.hypot(c.v[0] - b.v.x, c.v[2] - b.v.z); if (rel > 1.5) { const f = Math.sign(x) || 1; b.v.set(c.v[0] * .8 + R[0] * f * (1.5 + rel * .10), 1.5 + rel * .10 * rnd(), c.v[2] * .8 + R[2] * f * (1.5 + rel * .10)); b.w.set(sr(12), sr(12), sr(12)); b.still = 0; b.p.x += R[0] * f * .25; b.p.z += R[2] * f * .25; if (c.ev.hit < 2.4) { c.ev.hit = Math.min(5, 1.7 + rel * .04); c.ev.hx = b.p.x; c.ev.hy = b.p.y; c.ev.hz = b.p.z; } } } }
      const d = b.p.distanceTo(cam.position); if (b.t > 22 && (d > 90 || b.t > 40)) { b.dead = true; continue; } const Mx = b.M || (b.M = new M4()); r.set(b.S === 1 ? 1 : b.S, b.S === 1 ? 1 : .36, b.S === 1 ? 1 : .36); if (b.box) { const c = HOME[b.bit]; Mx.compose(b.p, b.q, a.set(1, 1, 1)).multiply((this._t || (this._t = new M4())).makeTranslation(-c[0], -c[1], -c[2])); } else { Mx.compose(b.p, b.q, a.set(1, 1, 1)); if (b.left) Mx.multiply(this._y || (this._y = new M4().makeRotationY(Math.PI))); Mx.scale(r); } b.d = d; b.spin = clamp((b.w.length() - 26) / 60, 0, 1); L.push(b);
      if (b.t < 1.6 && this.fx && rnd() < dt * 22 && b.p.y < b.sf.y + .6 && b.v.lengthSq() > 30) this.fx.puff(b.p.x, b.p.y - .2, b.p.z, b.v.x * .3, .8, b.v.z * .3, .2, 1.1, .6, b.sf.type > 2 ? .40 : .5, b.sf.type > 2 ? .34 : .5, b.sf.type > 2 ? .24 : .5, .20);
    }
    this.b = this.b.filter(b => !b.dead); this.CF.loose = L; if (hit > 3) this.snd(hit);
    // splinters
    let c = 0; const A = this.m.instanceMatrix.array, Mx = this._m || (this._m = new M4()), O = this._o || (this._o = {}); for (let i = 0; i < this.N; i++) {
      const s = this.s[i]; if (s.l <= 0) { if (s.z) continue; s.z = true; for (let k = 0; k < 16; k++) A[i * 16 + k] = 0; c = 1; continue; } s.z = false; s.l -= dt; if (!s.rest) {
        s.v.y -= 9.81 * dt; s.v.multiplyScalar(1 - dt * .8); s.p.addScaledVector(s.v, dt); const wl = s.w.length(); dq.setFromAxisAngle(a.copy(s.w).divideScalar(wl || 1), wl * dt); s.q.premultiply(dq).normalize(); T.surf(s.p.x, s.p.z, s.i, O); s.i = O.i; const lim = T.barrier(O.i, O.u, O.t > 0 ? 0 : 1) - .1; if (Math.abs(O.t) > lim) { const g = O.t > 0 ? -1 : 1, v = s.v.x * O.lx * g + s.v.z * O.lz * g; if (v < 0) { s.v.x -= O.lx * g * v * 1.3; s.v.z -= O.lz * g * v * 1.3; } }
        if (s.p.y < O.y + .02) { s.p.y = O.y + .02; if (s.v.y < -1.1) { s.v.y *= -.34; s.v.x *= .72; s.v.z *= .72; s.w.multiplyScalar(.6); } else { s.v.y = 0; const f = Math.exp(-dt * (O.type > 2 ? 9 : 3.2)); s.v.x *= f; s.v.z *= f; s.w.multiplyScalar(f * .9); a.set(0, 1, 0).applyQuaternion(s.q); const up = r.set(O.nx, O.ny, O.nz); if (a.dot(up) < 0) up.negate(); dq.setFromUnitVectors(a, up); s.q.premultiply(new Qt().slerp(dq, Math.min(1, dt * 14))).normalize(); if (s.v.lengthSq() < .06) s.rest = true; } }
      } else if (s.l > .8 && s.done) continue; const k = Math.min(1, s.l / .8); Mx.compose(s.p, s.q, a.copy(s.s).multiplyScalar(k)); Mx.toArray(A, i * 16); s.done = s.rest; c = 1;
    }
    if (c) { this.m.count = this.N; this.m.instanceMatrix.needsUpdate = true; } if (this.dirty) { this.m.instanceColor.needsUpdate = true; this.dirty = false; }
  }
}
