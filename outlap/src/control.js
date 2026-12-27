// Keyboard, gamepad and touch input, turned into pedals and a tyre-aware steering angle.
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export class Input {
  constructor(el) {
    this.k = {}; this.hit = new Set(); this.st = 0; this.th = 0; this.br = 0; this.touch = { st: 0, th: 0, br: 0, tilt: null }; this.src = 'key'; this.opts = { sens: 1, invert: false }; this.pb = [];
    addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Tab'].includes(e.key) && this.game) e.preventDefault(); if (!e.repeat) this.hit.add(e.code); this.k[e.code] = 1; this.src = 'key'; }); addEventListener('keyup', e => { this.k[e.code] = 0; }); addEventListener('blur', () => { this.k = {}; });
  }
  was(c) { return this.hit.delete(c); }
  pad() { const g = (navigator.getGamepads ? [...navigator.getGamepads()] : []).find(p => p && p.connected && p.axes.length >= 2); if (!g) return null; const b = i => g.buttons[i]?.value || 0, x = g.axes[0] || 0, dz = .06, s = Math.abs(x) < dz ? 0 : (x - Math.sign(x) * dz) / (1 - dz), e = i => { const v = b(i) > .5, p = this.pb[i]; this.pb[i] = v; return v && !p; }; return { st: -Math.sign(s) * Math.pow(Math.abs(s), 1.35), th: b(7), br: b(6), boost: b(0) > .5, flap: e(3), up: e(5), dn: e(4), cam: e(8) || e(11), pause: e(9), any: Math.abs(s) > .15 || b(7) > .1 || b(6) > .1 || b(0) > .5 }; }
  // returns raw driver demands
  read(dt, v) {
    const k = this.k, L = k.ArrowLeft || k.KeyA, R = k.ArrowRight || k.KeyD, U = k.ArrowUp || k.KeyW, D = k.ArrowDown || k.KeyS || k.Space, g = this.pad(); if (g && g.any) this.src = 'pad'; const o = { boost: false, flap: false, up: false, dn: false, cam: false, pause: false };
    if (this.src === 'pad' && g) { this.st += clamp(g.st - this.st, -dt * 9, dt * 9); this.th = g.th; this.br = g.br; o.boost = g.boost; } else if (this.src === 'touch') { const t = this.touch, s = t.tilt ? t.tilt() : t.st; this.st += clamp(s - this.st, -dt * 13, dt * 13); this.th += clamp(t.th - this.th, -dt * 9, dt * 5); this.br += clamp(t.br - this.br, -dt * 14, dt * 20); }
    else { const tg = (L ? 1 : 0) - (R ? 1 : 0), hi = ss(15, 80, v), at = 5.2 - 2.1 * hi, rel = 6.5 - 1.5 * hi, r = tg === 0 ? rel : tg * this.st < 0 ? 9 : at; this.st += clamp(tg - this.st, -r * dt, r * dt); this.th += clamp((U ? 1 : 0) - this.th, -dt * 8, dt * 4.5); this.br += clamp((D ? 1 : 0) - this.br, -dt * 14, dt * 20); o.boost = !!(k.ShiftLeft || k.ShiftRight); }
    o.flap = this.was('KeyF') || (g && g.flap); o.up = this.was('KeyE') || (g && g.up); o.dn = this.was('KeyQ') || (g && g.dn); o.cam = this.was('KeyC') || (g && g.cam); o.pause = this.was('Escape') || this.was('KeyP') || (g && g.pause); o.reset = this.was('KeyR') || this.touch.resetHit; this.touch.resetHit = false; o.st = this.st; o.th = this.th; o.br = this.br; return o;
  }
}
// Input asks for a share of the front tyres' grip; the wheels also follow the direction of travel, like caster does.
export function drive(c, i, dt, a, T) {
  const v = Math.max(c.vlong || 0, 0), sp = c.sp, w = ss(5, 15, v), R = c.R, yr = c.w[0] * R[3] + c.w[1] * R[4] + c.w[2] * R[5], vf = (c.vlat || 0) + yr * sp.zf, th = -Math.atan2(vf, Math.max(v, 4)), x = clamp(i.st, -1, 1), f = Math.min(Math.abs(x), 1) * .985, s = Math.tan(Math.asin(f) / 1.52) / 1.58, pk = sp.sa[0] * (1 + .35 * c.wet), fine = Math.sign(x) * Math.min(s, 1.06) * pk + th * a.align; const tgt = clamp(x * .33 * (1 - w) + fine * w, -.36, .36), rate = 2.6 + 3 * (1 - w); c.steer += clamp(tgt - c.steer, -rate * dt, rate * dt);
  if (c.rev) { if (i.th > .2 || (i.br < .1 && c.speed < .6)) c.rev = false; else { c.throttle = Math.min(.8, i.br); c.brake = 0; c.steer = clamp(x * .30, -.33, .33); if (c.vlong < -9) c.throttle = 0; return; } } else if (i.br > .6 && c.speed < .8 && !c.hold) { c.revT = (c.revT || 0) + dt; if (c.revT > .45) { c.rev = true; c.revT = 0; } } else c.revT = 0;
  let t = i.th, b = i.br; if (a.brakeHelp && v > 14) { const RV = c.wet > .5 ? T.wetV : T.dryV, vt = Math.min(T.at(RV, c.loc.s + v * .05), T.at(RV, c.loc.s + v * .17) + 1) * (a.helpPace || .955), e = v - vt; if (e > .4) { b = Math.max(b, clamp((e - .3) * .28, 0, 1)); t = 0; } else if (e > -1.5) t = Math.min(t, .55 + -e * .3); } if (a.autoThrottle && b < .05) t = Math.max(t, 1);
  c.throttle = b > .3 && a.brakeHelp ? 0 : t; c.brake = b; c.boost = i.boost; if (i.up) c.shift(1); if (i.dn) c.shift(-1);
}
