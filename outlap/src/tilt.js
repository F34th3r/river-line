// Steering by turning the phone like a steering wheel. It only reads gravity, so it never drifts away.
const RAD = Math.PI / 180, clamp = (x, a, b) => x < a ? a : x > b ? b : x, wait = ms => new Promise(r => setTimeout(r, ms));
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export class Tilt {
  constructor() {
    this.state = 'unknown'; // unknown, ask (needs a tap), live, off
    this.why = ''; this.a = 0; this.zero = 0; this.n = 0; this.last = 0; this.k = 1; this.fl = 0;
    this.forced = 0; // how far the page itself turned the picture: 0, 90 or -90 degrees
    this.onFlip = null; this.src = '';
  }
  off(why) { this.state = 'off'; this.why = why; return false; }
  // Can this page get the sensor at all? On claude.ai the viewer hands it out, in the Claude app it never arrives.
  async probe() {
    if (!window.DeviceMotionEvent && !window.DeviceOrientationEvent) { this.off('none'); return this.state; }
    this.state = 'ask';
    if (window.claude?.use) { try { const p = await Promise.race([window.claude.use('permissions'), wait(20000)]); if (p) { this.perm = p; await this.look(); } } catch { } }
    return this.state;
  }
  async look() {
    let s; try { s = await this.perm.state('motion'); } catch { return; } if (s && typeof s === 'object') s = s.state ?? s.motion;
    if (s === 'unavailable') this.off('app'); else if (s === 'denied') this.off('denied'); else this.grant = s === 'granted';
  }
  // Call it straight from a tap, iOS only asks then.
  start() { return this.p ||= this.begin().finally(() => { this.p = null; }); }
  async begin() {
    if (this.state === 'live') return true; if (this.state === 'off') return false;
    if (this.perm && this.grant === false) { try { await this.perm.request(['motion']); } catch { } await this.look(); if (!this.grant) return this.state === 'off' ? false : this.off('denied'); } // allowing it reloads the page
    const A = [window.DeviceMotionEvent, window.DeviceOrientationEvent].find(e => typeof e?.requestPermission === 'function');
    if (A) { let r; try { r = await A.requestPermission(); } catch { return this.off(window.claude ? 'app' : 'denied'); } if (r !== 'granted') return this.off('denied'); }
    if (!this.on) { this.on = true; addEventListener('deviceorientation', e => this.ori(e)); addEventListener('devicemotion', e => this.mot(e)); }
    for (let i = 0; i < 26 && this.n < 2; i++) await wait(50); // a second of silence means there is no sensor here
    if (this.n < 2) return this.off(window.claude ? 'app' : 'none'); this.state = 'live'; return true;
  }
  // both events are turned into the same thing: which way is up, seen from the phone (x right, y to the top edge, z out of the glass)
  ori(e) { if (e.beta == null || e.gamma == null) return; const b = e.beta * RAD, g = e.gamma * RAD, c = Math.cos(b); this.src = 'o'; this.set(-c * Math.sin(g), Math.sin(b), c * Math.cos(g)); }
  mot(e) { const a = e.accelerationIncludingGravity; if (this.src === 'o' || !a || a.x == null) return; const m = (Math.hypot(a.x, a.y, a.z) || 1) * (IOS ? -1 : 1); this.set(a.x / m, a.y / m, a.z / m); }
  angle() { return (screen.orientation?.angle ?? window.orientation ?? 0) + this.forced; }
  set(x, y, z) {
    const now = performance.now(), dt = clamp((now - this.last) / 1000, .001, .1), A = this.angle() * RAD, c = Math.cos(A), s = Math.sin(A); this.last = now; this.n++;
    const u = x * s + y * c; let r = x * c - y * s; this.u = u; // up seen along the picture's own up and right axes
    // the player always holds the picture upright, so gravity gives away a picture that is upside down
    if (u * (this.forced ? 1 : this.k) < -.35) { this.fl += dt; if (this.fl > .45) { this.fl = 0; if (this.forced) { this.onFlip?.(); this.turned(); return; } this.k = -this.k; } } else this.fl = 0;
    if (!this.forced) r *= this.k; const a = Math.asin(clamp(-r, -1, 1)) / RAD; this.a += (a - this.a) * (this.n < 3 ? 1 : 1 - Math.exp(-dt / .032)); if (this.c) this.still(a, now);
  }
  // take the way the phone is held right now as straight ahead, once it has been held still for a moment
  centre() { this.c = { t: performance.now(), s: 0, n: 0, lo: 99, hi: -99 }; }
  still(a, now) { const c = this.c; c.s += a; c.n++; c.lo = Math.min(c.lo, a); c.hi = Math.max(c.hi, a); if (now - c.t < 280) return; const m = c.s / c.n; if (c.hi - c.lo > 3.5) { if (now - c.t0 > 2500) this.c = null; else this.c = { t: now, t0: c.t0 || c.t, s: 0, n: 0, lo: 99, hi: -99 }; return; } this.zero = Math.abs(m) < 9 ? m : 0; this.c = null; }
  turned() { this.n = 0; this.zero = 0; this.fl = 0; }
  // -1 (right) to 1 (left), like the other inputs; sens 0..1
  steer(sens = .5) { const x = (this.a - this.zero) / (36 - 24 * sens), m = clamp((Math.abs(x) - .025) / .975, 0, 1); return -Math.sign(x) * Math.pow(m, 1.18); }
}
