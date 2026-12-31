// Bühne: zeichnet Waffe, Mündungsfeuer, Hülsen, Einschläge und Funken durchsichtig über das Kamerabild.
import * as THREE from '../vendor/three.module.min.js';
import { loadGuns, shared, makeMat } from './waffen.js';
import { GUNS, gun as spec } from './config.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, back = t => { t = clamp(t, 0, 1); return 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2; };
/** Schlüsselbilder: [[zeit, wert], …] weich verbunden */
const keys = (K, t) => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t <= K[i][0]) return lerp(K[i - 1][1], K[i][1], ease((t - K[i - 1][0]) / (K[i][0] - K[i - 1][0]))); return K.at(-1)[1]; };
const mm = .001;
/* Punkte an der Waffe in mm: Mündung, Auswurf, Auge beim Zielen (Höhe der Visierung und Abstand dahinter), Magazin */
const AT = {
  falke: { muzzle: [496, 30, 0], port: [48, 42, 20], sight: [30, 90.5, 0], eye: 175, mag: [64, -80, 0] },
  rums: { muzzle: [448, 33, 0], port: [50, 30, 20], sight: [-34, 62, 0], eye: 120, mag: [30, -18, 0] },
  fernblick: { muzzle: [630, 33, 0], port: [60, 40, 20], sight: [-90, 94, 0], eye: 60, mag: [60, -45, 0] },
  spatz: { muzzle: [128, 33, 0], port: [52, 48, 12], sight: [-64, 57, 0], eye: 330, mag: [-52, -50, 0] },
};
/* Haltung aus der Hüfte: Hoch- und Querformat */
const HOLD = {
  tall: { fov: 58, pos: [.07, -.128, -.335], rot: [.02, .05, 0], spatz: [.052, -.125, -.42], fernblick: [.078, -.16, -.35] },
  wide: { fov: 42, pos: [.105, -.118, -.37], rot: [.012, .05, 0], spatz: [.09, -.112, -.44], fernblick: [.115, -.145, -.39] },
};
class Spring { constructor(k, d) { this.k = k; this.d = d; this.x = 0; this.v = 0; this.to = 0; } step(dt) { for (let n = Math.ceil(dt / .008), h = dt / n; n--;) { this.v += ((this.to - this.x) * this.k - this.v * this.d) * h; this.x += this.v * h; } return this.x; } hit(v) { this.v += v; } }

/* ---------- Bilder für Teilchen, beim Start gezeichnet ---------- */
const CELL = 128, COLS = 4;
function atlas() {
  const c = document.createElement('canvas'); c.width = CELL * COLS; c.height = CELL * 4; const x = c.getContext('2d'); let s = 11; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const at = (i, f) => { x.save(); x.beginPath(); x.rect((i % COLS) * CELL, (i / COLS | 0) * CELL, CELL, CELL); x.clip(); x.translate((i % COLS) * CELL + CELL / 2, (i / COLS | 0) * CELL + CELL / 2); f(); x.restore(); };
  const glow = (R, stops) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, R); for (const [o, a] of stops) g.addColorStop(o, `rgba(255,255,255,${a})`); x.fillStyle = g; x.fillRect(-64, -64, 128, 128); };
  at(0, () => glow(62, [[0, 1], [.25, .55], [.6, .14], [1, 0]]));                                              // weiches Licht
  at(1, () => { for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = r() * 30, R = 14 + r() * 20; x.save(); x.translate(Math.cos(a) * d, Math.sin(a) * d); const g = x.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, `rgba(255,255,255,${.1 + r() * .1})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-R, -R, R * 2, R * 2); x.restore(); } }); // Rauch
  at(2, () => { const g = x.createLinearGradient(-62, 0, 62, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.75, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(-62, 0); x.quadraticCurveTo(20, -9, 60, 0); x.quadraticCurveTo(20, 9, -62, 0); x.fill(); }); // Funke, Leuchtspur
  const star = (n, R0, R1, seed) => { s = seed; x.beginPath(); for (let i = 0; i <= n * 2; i++) { const a = i / n * Math.PI, R = i % 2 ? R0 * (.8 + r() * .4) : R1 * (.6 + r() * .4); x[i ? 'lineTo' : 'moveTo'](Math.cos(a) * R, Math.sin(a) * R); } x.closePath(); };
  at(3, () => { const g = x.createRadialGradient(0, 0, 4, 0, 0, 60); g.addColorStop(0, '#fff'); g.addColorStop(.5, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; star(7, 17, 62, 5); x.fill(); }); // Mündungsfeuer
  at(4, () => { const g = x.createRadialGradient(0, 0, 4, 0, 0, 60); g.addColorStop(0, '#fff'); g.addColorStop(.5, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; star(9, 14, 60, 77); x.fill(); });
  const hole = seed => { s = seed; x.fillStyle = 'rgba(0,0,0,.16)'; for (let i = 0; i < 16; i++) { const a = r() * 6.28, d = 10 + r() * 22; x.beginPath(); x.ellipse(Math.cos(a) * d, Math.sin(a) * d, 5 + r() * 9, 3 + r() * 6, a, 0, 7); x.fill(); } x.strokeStyle = 'rgba(12,12,14,.6)'; x.lineWidth = 1.6; for (let i = 0; i < 7; i++) { let a = r() * 6.28, d = 14; x.beginPath(); x.moveTo(Math.cos(a) * d, Math.sin(a) * d); for (let j = 0; j < 3; j++) { d += 6 + r() * 10; a += (r() - .5) * .5; x.lineTo(Math.cos(a) * d, Math.sin(a) * d); } x.stroke(); } x.fillStyle = 'rgba(150,146,138,.95)'; star(11, 17, 25, seed + 3); x.fill(); x.fillStyle = 'rgba(70,66,62,1)'; star(10, 13, 18, seed + 9); x.fill(); x.fillStyle = '#060607'; star(9, 9, 13, seed + 21); x.fill(); };
  at(5, () => hole(31)); at(6, () => hole(92));                                                                // Einschusslöcher
  at(7, () => { x.fillStyle = '#fff'; s = 40; x.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + r() * .6, R = 28 + r() * 28; x[i ? 'lineTo' : 'moveTo'](Math.cos(a) * R, Math.sin(a) * R); } x.fill(); x.fillStyle = 'rgba(0,0,0,.28)'; x.beginPath(); x.moveTo(-60, 8); x.lineTo(60, 26); x.lineTo(60, 64); x.lineTo(-60, 64); x.globalCompositeOperation = 'source-atop'; x.fill(); }); // Splitter
  const hex = (cx, cy, R) => { x.beginPath(); for (let i = 0; i < 6; i++) x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(i * 1.0472) * R, cy + Math.sin(i * 1.0472) * R); x.closePath(); };
  at(8, () => { for (let q = -3; q <= 3; q++) for (let j = -3; j <= 3; j++) { const cx = q * 18, cy = (j + (q & 1) / 2) * 20.8, d = Math.hypot(cx, cy); if (d > 54) continue; hex(cx, cy, 10.6); x.strokeStyle = `rgba(255,255,255,${1 - d / 60})`; x.lineWidth = 2; x.stroke(); if (d < 30) { x.fillStyle = `rgba(255,255,255,${.35 - d / 100})`; x.fill(); } } }); // Schildwaben
  at(9, () => { x.strokeStyle = '#fff'; x.lineWidth = 5; x.beginPath(); x.arc(0, 0, 54, 0, 7); x.stroke(); });                                                       // Ring
  at(10, () => { x.fillStyle = '#fff'; hex(0, 0, 50); x.fill(); x.fillStyle = 'rgba(0,0,0,.25)'; x.beginPath(); x.moveTo(-50, 0); x.lineTo(50, 0); x.lineTo(25, 44); x.lineTo(-25, 44); x.fill(); });                         // Schildscherbe
  at(11, () => { x.fillStyle = '#fff'; x.fillRect(-46, -46, 92, 92); });                                                                                              // Würfel
  at(12, () => { const g = x.createRadialGradient(0, 0, 0, 0, 0, 62); for (const [o, a] of [[0, 0], [.62, 0], [.86, .16], [.945, .5], [.965, 1], [.985, 1], [1, 0]]) g.addColorStop(o, `rgba(255,255,255,${a})`); x.fillStyle = g; x.fillRect(-64, -64, 128, 128); });          // Druckwelle
  return c;
}
const S = { glow: 0, smoke: 1, streak: 2, flashA: 3, flashB: 4, holeA: 5, holeB: 6, chip: 7, hex: 8, ring: 9, shard: 10, cube: 11, wave: 12 };

/* Sammelzeichner: alle Teilchen in einem Aufruf */
class Batch {
  constructor(tex, max = 700) {
    this.max = max; this.n = 0; this.p = new Float32Array(max * 8); this.u = new Float32Array(max * 8); this.c = new Float32Array(max * 16);
    const g = this.g = new THREE.BufferGeometry(), i = new Uint16Array(max * 6); for (let k = 0; k < max; k++) i.set([0, 1, 2, 2, 1, 3].map(v => v + k * 4), k * 6);
    this.at = [['pos', this.p, 2], ['uv', this.u, 2], ['col', this.c, 4]].map(([n, a, s]) => { const b = new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b; });
    g.setIndex(new THREE.BufferAttribute(i, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.mesh = new THREE.Mesh(g, new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      uniforms: { t: { value: tex }, view: { value: new THREE.Vector2(1, 1) } },
      vertexShader: 'in vec2 pos,uv;in vec4 col;uniform vec2 view;out vec2 u;out vec4 c;void main(){u=uv;c=col;gl_Position=vec4(pos.x/view.x*2.-1.,1.-pos.y/view.y*2.,0.,1.);}',
      /* col.a < 0: leuchtet (addieren), sonst deckt es ab */
      fragmentShader: 'precision mediump float;in vec2 u;in vec4 c;uniform sampler2D t;out vec4 o;void main(){vec4 q=texture(t,u);float a=q.a*abs(c.a);vec3 k=q.a>0.?q.rgb/max(q.a,.004):vec3(0.);o=c.a<0.?vec4(c.rgb*a,0.):vec4(k*c.rgb*a,a);}',
    }));
    this.mesh.frustumCulled = false;
  }
  add(cell, x, y, w, h, rot, r, g, b, a, glow) {
    if (this.n >= this.max || Math.abs(a) < .004) return; const k = this.n++, c = Math.cos(rot), s = Math.sin(rot), P = this.p, o = k * 8; w /= 2; h /= 2;
    for (let i = 0; i < 4; i++) { const u = i & 1 ? w : -w, v = i & 2 ? h : -h; P[o + i * 2] = x + u * c - v * s; P[o + i * 2 + 1] = y + u * s + v * c; this.c.set([r, g, b, glow ? -a : a], k * 16 + i * 4); }
    const e = .004, u0 = (cell % COLS) / COLS + e, v0 = 1 - (cell / COLS | 0) / 4 - e, d = 1 / COLS - 2 * e; this.u.set([u0, v0, u0 + d, v0, u0, v0 - d, u0 + d, v0 - d], o);
  }
  end() { this.g.setDrawRange(0, this.n * 6); for (const a of this.at) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4 * a.itemSize); a.needsUpdate = true; } this.n = 0; }
}

export class Stage {
  constructor(canvas, cam, pan) {
    this.cv = canvas; this.cam = cam; this.pan = pan; this.dpr = 1.6; this.shake = .8; this.flashes = true; this.left = false;
    const R = this.R = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }); R.outputColorSpace = THREE.LinearSRGBColorSpace; R.autoClear = false; R.setClearColor(0, 0);
    this.scene = new THREE.Scene(); this.eye = new THREE.PerspectiveCamera(58, 1, .02, 6); this.hold = new THREE.Group(); this.scene.add(this.hold);
    this.flat = new THREE.Scene(); this.front = new THREE.Scene(); this.flatCam = new THREE.Camera();
    const t = new THREE.CanvasTexture(atlas()); t.premultiplyAlpha = true; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    this.world = new Batch(t); this.flat.add(this.world.mesh); this.near = new Batch(t, 60); this.front.add(this.near.mesh);
    this.roomCv = document.createElement('canvas'); this.roomCv.width = this.roomCv.height = 64; this.roomX = this.roomCv.getContext('2d'); this.roomX.fillStyle = '#7a7f83'; this.roomX.fillRect(0, 0, 64, 64);
    const rt = this.room = new THREE.CanvasTexture(this.roomCv); rt.generateMipmaps = true; rt.minFilter = THREE.LinearMipmapLinearFilter; shared.uRoom.value = rt; this.roomT = 0;
    /* Hülsen */
    const g = new THREE.CylinderGeometry(4.6, 4.6, 19, 10), n = g.attributes.position.count, col = new Uint8Array(n * 4), st = new Uint8Array(n * 2), P = new Int16Array(n * 4), N = new Int8Array(n * 4);
    for (let i = 0; i < n; i++) { col.set([214, 165, 78, 255], i * 4); st.set([70, 230], i * 2); for (let j = 0; j < 3; j++) { P[i * 4 + j] = g.attributes.position.getComponent(i, j) * 40; N[i * 4 + j] = g.attributes.normal.getComponent(i, j) * 127; } }
    const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(P, 4)); b.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); b.setAttribute('color', new THREE.BufferAttribute(col, 4, true)); b.setAttribute('stoff', new THREE.BufferAttribute(st, 2, true)); b.setIndex(g.index);
    this.shells = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(b, null); m.visible = false; m.frustumCulled = false; this.scene.add(m); return { m, t: 9, v: new THREE.Vector3(), w: new THREE.Vector3() }; }); this.shellMat = makeMat(); this.shells.forEach(s => { s.m.material = this.shellMat; });
    this.rx = new Spring(260, 19); this.rz = new Spring(300, 22); this.rr = new Spring(190, 16); this.sx = new Spring(70, 13); this.sy = new Spring(70, 13); this.kx = new Spring(210, 17); this.ky = new Spring(210, 17); this.kr = new Spring(170, 15);
    this.aim = 0; this.tilt = 0; this.aiming = false; this.id = 'falke'; this.act = null; this.show = 1; this.sw = 1; this.bits = []; this.holes = []; this.t = 0; this.trauma = 0; this.lowered = 0; this.lower = 0; this.muzzle = [0, 0]; this.flashT = 9; this.zoomNow = 1; this.fx = { v: 0 };
  }
  async load(onPart) {
    this.guns = await loadGuns(onPart);
    for (const g of Object.values(this.guns)) { g.group.rotation.y = Math.PI / 2; g.wrap = new THREE.Group(); g.wrap.add(g.group); g.wrap.visible = false; this.hold.add(g.wrap); g.home = {}; for (const [n, m] of Object.entries(g.parts)) g.home[n] = m.position.clone(); }
    { const r = this.guns.rums, m = new THREE.Group(); for (const n of ['huelse2']) { const c = r.parts[n].clone(); c.position.set(-.027, -.02, .0285); m.add(c); } const p = new THREE.Group(); m.rotation.z = -Math.PI / 2; p.add(m); p.name = 'pick'; p.visible = false; r.group.add(p); r.parts.pick = p; r.home.pick = p.position.clone(); }
    this.guns[this.id].wrap.visible = true; this.resize();
    /* alle Shader jetzt bauen, damit der erste Schuss nicht ruckelt */
    this.world.add(0, 0, 0, 1, 1, 0, 1, 1, 1, .01); this.near.add(0, 0, 0, 1, 1, 0, 1, 1, 1, .01, 1); this.shells[0].m.visible = true; for (const g of Object.values(this.guns)) g.wrap.visible = true; this.draw(.016); for (const [i, g] of Object.entries(this.guns)) g.wrap.visible = i === this.id; this.shells[0].m.visible = false;
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.W = w; this.H = h; this.R.setPixelRatio(Math.min(devicePixelRatio || 1, this.dpr)); this.R.setSize(w, h, false); this.world.mesh.material.uniforms.view.value.set(w, h); this.near.mesh.material.uniforms.view.value.set(w, h);
    this.tall = h > w; const H = this.tall ? HOLD.tall : HOLD.wide, a = w / h; this.eye.fov = this.tall ? clamp(H.fov * (.462 / a) ** .25, 48, 66) : H.fov; this.eye.aspect = a; this.eye.updateProjectionMatrix();
  }
  get P() { return this.guns[this.id].parts; }
  /* ---------- Handlungen ---------- */
  select(id, quick) { if (id === this.id && !quick) return; this.act = { kind: 'switch', t: 0, d: quick ? .001 : .42, to: id, done: false }; }
  reload(secs) { this.act = { kind: 'reload', t: 0, d: secs }; }
  shellIn(secs) { this.act = { kind: 'shell', t: 0, d: secs }; }
  heal(secs) { this.act = { kind: 'heal', t: 0, d: secs }; }
  cancel() { if (this.act?.kind !== 'switch') this.act = null; }
  /** Schuss: Rückstoß, Feuer, Hülse. */
  fire() {
    const s = spec(this.id), k = s.kick * (1 - this.aim * .35), r = Math.random;
    this.rz.hit(1.5 * k); this.rx.hit(3.2 * k); this.rr.hit((r() - .5) * 3.4 * k); this.sx.hit((r() - .5) * .12 * k);
    const v = s.view * this.shake; this.ky.hit(210 * v); this.kx.hit((r() - .5) * 170 * v); this.kr.hit((r() - .5) * .55 * v); this.trauma = Math.min(1, this.trauma + .1 * s.kick);
    this.flashT = 0; this.flashRot = r() * 6.28; this.flashKind = r() < .5 ? S.flashA : S.flashB; this.shotT = 0;
    if (this.id !== 'rums' && this.id !== 'fernblick') this.eject(); else this.later = { t: this.id === 'rums' ? .26 : .42, f: () => this.eject() };
    if (this.id === 'rums') this.cycle = { t: 0, d: .62 }; else if (this.id === 'fernblick') this.cycle = { t: 0, d: 1.05 }; else this.cycle = { t: 0, d: .09 };
  }
  eject() { const s = this.shells.reduce((a, b) => (b.t > a.t ? b : a)), p = this.point(AT[this.id].port); s.t = 0; s.m.visible = true; s.m.position.copy(p); s.m.scale.setScalar(this.id === 'rums' ? 1.7 : this.id === 'fernblick' ? 1.35 : .85); s.v.set(.75 + Math.random() * .5, .75 + Math.random() * .5, .2 + Math.random() * .3); s.w.set(Math.random() * 20 - 10, Math.random() * 20 - 10, 12 + Math.random() * 14); s.m.rotation.set(1.2, 0, 1.4); if (this.id === 'rums') this.shellMat.uniforms.uTint.value.set(1.2, .42, .2); else this.shellMat.uniforms.uTint.value.set(1, 1, 1); }
  point(p) { return this.guns[this.id].group.localToWorld(new THREE.Vector3(p[0] * mm, p[1] * mm, p[2] * mm)); }
  /* ---------- Teilchen in der Welt: Orte sind Weltrichtungen ---------- */
  bit(o) { if (this.bits.length > 520) this.bits.shift(); this.bits.push({ vx: 0, vy: 0, g: 0, w: 10, h: 0, rot: 0, spin: 0, a: 1, r: 1, gC: 1, b: 1, t: 0, d: 1, grow: 0, drag: 0, glow: false, ...o }); }
  tracer(x, y, d = 5, hot = false) { const [mx, my] = this.muzzle; this.bits.push({ trace: true, mx, my, x, y, t: 0, d: clamp(.045 + d * .003, .05, .11), hot }); }
  /** Einschlag in eine Wand: Loch bleibt, Staub und Splitter in der Farbe der getroffenen Stelle */
  impact(x, y, rgb = [.6, .58, .55], big = 1, hole = true) {
    const r = Math.random, px = this.cam.px, u = 1 / px, [cr, cg, cb] = rgb;
    if (hole) { this.holes.push({ x, y, t: 0, k: r() < .5 ? S.holeA : S.holeB, w: (15 + r() * 6) * big * u, rot: r() * 6.28 }); if (this.holes.length > 60) this.holes.shift(); }
    this.bit({ k: S.glow, x, y, w: 46 * big * u, d: .07, a: .8, r: 1, gC: .85, b: .55, glow: true });
    for (let i = 0; i < 3; i++) this.bit({ k: S.smoke, x, y, w: (22 + r() * 16) * big * u, grow: 60 * big * u, vx: (r() - .5) * 30 * u, vy: (-14 - r() * 34) * u, d: .55 + r() * .5, a: .4, r: cr * .75 + .25, gC: cg * .75 + .24, b: cb * .75 + .23, rot: r() * 6, spin: r() - .5, drag: 2.5 });
    for (let i = 0; i < 7 * big; i++) { const a = -Math.PI / 2 + (r() - .5) * 2.6, v = (90 + r() * 230) * u * big; this.bit({ k: S.chip, x, y, w: (3 + r() * 6) * big * u, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 620 * u, d: .45 + r() * .4, a: 1, r: cr * (.7 + r() * .4), gC: cg * (.7 + r() * .4), b: cb * (.7 + r() * .4), rot: r() * 6, spin: (r() - .5) * 20 }); }
    for (let i = 0; i < 4; i++) { const a = r() * 6.28, v = (200 + r() * 260) * u; this.bit({ k: S.streak, x, y, w: 26 * u * big, h: 5 * u, vx: Math.cos(a) * v, vy: Math.sin(a) * v, d: .16 + r() * .12, r: 1, gC: .78, b: .42, glow: true, dir: true, g: 500 * u, drag: 3 }); }
  }
  /** Treffer am Gegner oder Ziel: Schildwaben oder Energiefunken, bewusst ohne Blut */
  spark(x, y, kind, big = 1) {
    const r = Math.random, u = 1 / this.cam.px, sh = kind === 'schild', C = sh ? [.55, .8, .98] : kind === 'kopf' ? [1, .81, .29] : [1, .52, .24];
    this.bit({ k: S.glow, x, y, w: 70 * big * u, d: .1, a: 1, r: C[0], gC: C[1], b: C[2], glow: true });
    if (sh) this.bit({ k: S.hex, x, y, w: 78 * big * u, grow: 130 * u, d: .32, a: 1, r: C[0], gC: C[1], b: C[2], glow: true, rot: r() });
    this.bit({ k: S.ring, x, y, w: 16 * big * u, grow: 300 * big * u, d: .2, a: .8, r: C[0], gC: C[1], b: C[2], glow: true });
    for (let i = 0; i < 9 * big; i++) { const a = r() * 6.28, v = (120 + r() * 300) * u; this.bit({ k: S.streak, x, y, w: (18 + r() * 18) * u, h: 5 * u, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60 * u, d: .2 + r() * .2, r: C[0], gC: C[1], b: C[2], glow: true, dir: true, g: 420 * u, drag: 2 }); }
  }
  shatter(x, y, m) { const r = Math.random, u = 1 / this.cam.px; this.bit({ k: S.wave, x, y, w: .3 * m, grow: 3.6 * m, d: .36, a: 1, r: .55, gC: .8, b: .98, glow: true }); for (let i = 0; i < 34; i++) { const a = r() * 6.28, q = r() * .55 * m, v = (.5 + r() * 1.6) * m; this.bit({ k: S.shard, x: x + Math.cos(a) * q * .5, y: y + Math.sin(a) * q, w: (5 + r() * 12) * u + .03 * m, vx: Math.cos(a) * v, vy: Math.sin(a) * v - .5 * m, g: 2.6 * m, d: .5 + r() * .5, a: .9, r: .62, gC: .85, b: 1, glow: r() < .6, rot: r() * 6, spin: (r() - .5) * 14 }); } }
  /** Gegner erledigt: Die Figur zerfällt in Lichtwürfel, die nach oben steigen */
  dissolve(caps, m) { const r = Math.random; for (const [, a, b, q] of caps) for (let i = 0; i < 9; i++) { const t = r(), x = lerp(a[0], b[0], t) + (r() - .5) * q * 1.6 * m, y = lerp(a[1], b[1], t) + (r() - .5) * q * 1.6 * m; this.bit({ k: S.cube, x, y, w: (.02 + r() * .035) * m, vx: (r() - .5) * .25 * m, vy: -(.15 + r() * .9) * m, g: -.5 * m, d: .7 + r() * 1.1, wait: r() * .5, a: .95, r: .6 + r() * .3, gC: .84, b: 1, glow: r() < .7, rot: 0, spin: r() - .5 }); } this.bit({ k: S.glow, x: caps[0][1][0], y: caps[0][1][1] + .5 * m, w: 2.4 * m, d: .45, a: .7, r: .55, gC: .8, b: 1, glow: true }); }
  burst(x, y, w, h, rgb) { const r = Math.random, u = 1 / this.cam.px, s = Math.max(w, h); for (let i = 0; i < 40; i++) { const a = r() * 6.28, v = (.6 + r() * 2.4) * s; this.bit({ k: i % 3 ? S.chip : S.cube, x: x + (r() - .5) * w * .8, y: y + (r() - .5) * h * .8, w: (4 + r() * 11) * u, vx: Math.cos(a) * v, vy: Math.sin(a) * v - .8 * s, g: 5 * s, d: .6 + r() * .6, a: 1, r: rgb[0] * (.7 + r() * .5), gC: rgb[1] * (.7 + r() * .5), b: rgb[2] * (.7 + r() * .5), rot: r() * 6, spin: (r() - .5) * 18 }); } for (let i = 0; i < 6; i++) this.bit({ k: S.smoke, x: x + (r() - .5) * w, y: y + (r() - .5) * h, w: s * .5, grow: s, vy: -.3 * s, d: .8 + r() * .5, a: .35, r: .8, gC: .79, b: .77, rot: r() * 6 }); const lim = Math.min(this.W, this.H) * u; this.bit({ k: S.wave, x, y, w: s * .3, grow: Math.min(s * 5, lim * 3.4), d: .3, a: .75, r: 1, gC: .9, b: .72, glow: true }); this.bit({ k: S.glow, x, y, w: Math.min(s * 2, lim * .8), d: .16, a: .8, r: 1, gC: .86, b: .6, glow: true }); }
  hurt(k = 1) { this.trauma = Math.min(1, this.trauma + .45 * k); this.kr.hit((Math.random() - .5) * 1.6 * this.shake); this.ky.hit(-160 * this.shake * k); }
  /* ---------- Bild für Bild ---------- */
  step(dt) {
    this.t += dt; const t = this.t, s = spec(this.id), A = AT[this.id], g = this.guns[this.id], H = this.tall ? HOLD.tall : HOLD.wide, mir = this.left ? -1 : 1;
    this.aim += ((this.aiming && this.act?.kind !== 'reload' && this.act?.kind !== 'heal' && this.act?.kind !== 'switch' ? 1 : 0) - this.aim) * (1 - Math.exp(-dt * (s.scope ? 11 : 15))); this.lowered += (this.lower - this.lowered) * (1 - Math.exp(-dt * 9));
    const a = this.aim < .002 ? 0 : this.aim, z = lerp(1, s.zoom, ease(a)); this.zoomNow = z;
    /* die Waffe hinkt dem Schwenk der Kamera etwas hinterher */
    const h = this.pan.hist, q = h.at(-1), o = h.at(-4) ?? q; if (q && o && q !== o) { const d = Math.max(30, q[0] - o[0]) / 1000; this.sx.to = clamp((q[1] - o[1]) / d * .02, -.03, .03); this.sy.to = clamp((q[2] - o[2]) / d * .02, -.025, .025); }
    const sx = this.sx.step(dt), sy = this.sy.step(dt), rx = this.rx.step(dt), rz = this.rz.step(dt), rr = this.rr.step(dt), calm = 1 - a * .8;
    const base = H[this.id] ?? H.pos, bx = Math.sin(t * 1.15) * .0016 * calm, by = (Math.sin(t * 2.3) * .0016 + Math.sin(t * .9) * .0012) * calm;
    let px = base[0], py = base[1], pz = base[2], ax = H.rot[0], ay = H.rot[1], az = 0;
    /* Zielen: Visier genau auf die Bildmitte */
    const e = ease(a); px = lerp(px, -A.sight[2] * mm, e); py = lerp(py, -A.sight[1] * mm, e); pz = lerp(pz, -(A.eye - A.sight[0]) * mm - (this.tall ? .06 : 0), e); ax = lerp(ax, 0, e); ay = lerp(ay, 0, e);
    px += sx * calm * mir + bx; py += -sy * calm + by; ay += -sx * 1.6 * calm * mir; ax += -sy * 1.5 * calm;
    pz += rz * .055 * (1 - a * .35); ax += rx * .052 * (1 - a * .55); az += rr * .05 * calm; py -= rx * .004 * calm;
    /* Handlungen */
    const P = g.parts, home = g.home; for (const n in P) if (n !== 'koerper') { P[n].position.copy(home[n]); P[n].rotation.set(0, 0, 0); if (!n.startsWith('huelse')) P[n].visible = n !== 'pick'; }
    const act = this.act; let down = this.lowered;
    if (act) {
      act.t += dt; const u = act.t / act.d;
      if (act.kind === 'switch') { down = Math.max(down, u < .45 ? ease(u / .45) : 1 - back((u - .45) / .55)); if (u >= .45 && !act.done) { act.done = true; g.wrap.visible = false; this.id = act.to; this.guns[this.id].wrap.visible = true; this.cycle = null; this.sleeves(); return this.step(0); } if (u >= 1) this.act = null; }
      else if (act.kind === 'reload') { const r = this.anim(u, P); ax += r[0]; az += r[1] * mir; px += r[2] * mir; py += r[3]; ay += r[4]; if (u >= 1) { this.act = null; P.magazin && (P.magazin.visible = true); } }
      else if (act.kind === 'shell') { const k = Math.sin(clamp(u, 0, 1) * Math.PI); this.tilt += (1 - this.tilt) * (1 - Math.exp(-dt * 12)); const L = P.armL; if (L) { L.position.x += lerp(-.205, -.165, k); L.position.y += lerp(-.12, -.022, k); L.position.z += lerp(-.05, .004, k); L.rotation.z = -.2; P.pick.visible = true; P.pick.position.set(lerp(-.006, .034, k), lerp(-.135, -.036, k), lerp(-.05, 0, k)); } if (u >= 1) this.act = null; }
      else if (act.kind === 'heal') { down = Math.max(down, keys([[0, 0], [.12, .85], [.88, .85], [1, 0]], u)); if (u >= 1) this.act = null; }
    }
    /* Schrot nachladen: Waffe gekippt halten, bis die letzte Patrone drin ist */
    if (act?.kind !== 'shell') this.tilt += (0 - this.tilt) * (1 - Math.exp(-dt * 9)); if (this.tilt > .002) { az -= .62 * this.tilt * mir; ax += .2 * this.tilt; ay -= .16 * this.tilt; py += .05 * this.tilt; px -= .02 * this.tilt * mir; }
    /* Verschluss, Schlitten, Repetieren */
    const c = this.cycle; if (c) {
      c.t += dt; const u = c.t / c.d;
      if (this.id === 'rums') { const k = keys([[0, 0], [.22, 0], [.46, 1], [.6, 1], [.86, 0], [1, 0]], u); P.pumpe.position.x = home.pumpe.x - .062 * k; P.armL.position.x -= .062 * k; ax += .05 * Math.sin(clamp((u - .2) / .8, 0, 1) * Math.PI); az -= .06 * k * mir; }
      else if (this.id === 'fernblick') { const up = keys([[0, 0], [.18, 0], [.3, 1], [.72, 1], [.86, 0], [1, 0]], u), bk = keys([[0, 0], [.3, 0], [.46, 1], [.56, 1], [.72, 0], [1, 0]], u); P.riegel.rotation.x = -.95 * up; P.riegel.position.y += .0325 * up * .3; P.riegel.position.x -= .062 * bk; const hx = keys([[0, 0], [.16, 1], [.86, 1], [1, 0]], u); P.armR.position.x += (-.012 - .062 * bk) * hx; P.armR.position.y += .06 * hx; P.armR.position.z += .03 * hx; ax += .07 * hx * (1 - a); az += .05 * hx * mir * (1 - a); }
      else { const k = Math.sin(clamp(u, 0, 1) * Math.PI); if (P.schlitten) P.schlitten.position.x = home.schlitten.x - .027 * k; if (this.id === 'falke' && P.riegel) P.riegel.position.x = home.riegel.x - .012 * k; if (P.abzug) P.abzug.rotation.z = -.25 * k; }
      if (u >= 1) this.cycle = null;
    }
    if (this.id === 'spatz' && this.empty && P.schlitten) P.schlitten.position.x = home.schlitten.x - .027;
    if (this.later && (this.later.t -= dt) <= 0) { this.later.f(); this.later = null; }
    py -= down * .3; ax += down * .75; px += down * .03;
    const W = g.wrap; W.position.set(px * mir, py, pz); W.rotation.set(ax, ay * mir, az); W.scale.x = mir;
    /* Zielfernrohr: Waffe ausblenden, das Fernrohrbild zeichnet die Oberfläche */
    this.scoped = !!s.scope && a > .82; W.visible = !this.scoped && down < .99 && this.show > 0;
    /* Stoß fürs Kamerabild */
    this.trauma = Math.max(0, this.trauma - dt * 1.7); const q2 = this.trauma ** 2 * this.shake, f = t * 31;
    this.kick = [this.kx.step(dt) * .11 + q2 * 9 * (Math.sin(f * 1.7) * .6 + Math.sin(f * 3.1 + 1.3) * .4), this.ky.step(dt) * .11 + q2 * 9 * (Math.sin(f * 2.3 + 2.1) * .6 + Math.sin(f * 4.7) * .4), this.kr.step(dt) * .02 + q2 * .012 * Math.sin(f * 1.1 + .7)];
    /* Hülsen fallen */
    for (const S_ of this.shells) { if (!S_.m.visible) continue; S_.t += dt; if (S_.t > .9) { S_.m.visible = false; continue; } S_.v.y -= 6.5 * dt; S_.m.position.addScaledVector(S_.v, dt * .42); S_.m.rotation.x += S_.w.x * dt; S_.m.rotation.z += S_.w.z * dt; }
    this.flashT += dt; this.shotT = (this.shotT ?? 9) + dt;
  }
  /* Magazinwechsel: [Neigung, Rolle, dx, dy] für die Waffe, die Teile bewegen sich mit */
  anim(u, P) {
    const M = P.magazin, L = P.armL, id = this.id, pist = id === 'spatz', reach = pist ? [0, -.02, 0] : id === 'falke' ? [-.148, -.088, .004] : [-.136, -.05, .004];
    const hand = keys([[0, 0], [.14, 1], [.72, 1], [.86, 0], [1, 0]], u), drop = keys([[0, 0], [.17, 0], [.33, 1], [.46, 1], [.62, .06], [.67, 0]], u);
    if (L) { L.position.x += reach[0] * hand; L.position.y += reach[1] * hand - .26 * drop * (pist ? 1.2 : 1); L.position.z += (reach[2] - .05 * drop) * hand; L.rotation.z = -.18 * hand; }
    if (M) { const ax = pist ? .28 : 0; M.position.y -= .26 * drop; M.position.x += -.26 * drop * ax - .02 * drop; M.position.z -= .05 * drop; M.rotation.z = -.35 * drop; M.visible = !(u > .36 && u < .43); }
    const pull = keys([[0, 0], [.74, 0], [.82, 1], [.86, 1], [.91, 0], [1, 0]], u); if (id === 'falke') { P.riegel.position.x -= .038 * pull; } else if (pist) P.schlitten.position.x = this.guns.spatz.home.schlitten.x - .027 * (u < .76 ? 1 : 1 - clamp((u - .76) / .05, 0, 1)); else P.riegel.position.x -= .05 * pull;
    const snap = Math.exp(-(((u - .67) / .022) ** 2)), click = Math.exp(-(((u - .88) / .02) ** 2)), tilt = keys([[0, 0], [.13, 1], [.7, .9], [.88, .55], [1, 0]], u);
    if (u > .67 && !this.act.s1) { this.act.s1 = 1; this.onact?.('in'); } if (u > .2 && !this.act.s0) { this.act.s0 = 1; this.onact?.('out'); } if (u > .82 && !this.act.s2) { this.act.s2 = 1; this.onact?.('bolt'); }
    return [.24 * tilt + .06 * snap - .05 * click, -.62 * tilt * (pist ? .8 : 1), -.03 * tilt, .052 * tilt + .014 * snap, -.2 * tilt];
  }
  sleeves(rgb = this.sleeve) { if (!rgb || !this.guns) return; this.sleeve = rgb; for (const g of Object.values(this.guns)) for (const n of ['aermelL', 'aermelR']) g.parts[n]?.material.uniforms.uTint.value.setRGB(...rgb); }
  light(dt) {
    /* Licht aus dem Kamerabild */
    const { top, low, lum } = this.pan, g = v => v ** 2.2, k = 1 - Math.exp(-dt * 5), T = shared.uTop.value, L = shared.uLow.value, K = shared.uKey.value, floor = .07;
    const to = (c, r, q, b) => { c.r += (r - c.r) * k; c.g += (q - c.g) * k; c.b += (b - c.b) * k; };
    to(T, ...top.map(v => g(v) * 1.45 + floor)); to(L, ...low.map(v => g(v) * .85 + floor * .6)); to(K, ...top.map(v => g(v) * 2.5 + .3 + lum * .7));
    if (this.cam.on && (this.roomT -= dt) <= 0) { this.roomT = .14; try { this.roomX.drawImage(this.cam.img, 0, 0, 64, 64); this.room.needsUpdate = true; } catch { /* noch kein Bild */ } }
  }
  draw(dt) {
    if (!this.guns) return; dt = Math.min(dt, .05); this.step(dt); this.light(dt);
    const { R, cam } = this, off = this.pan.pos.map(v => v * cam.K), at = (x, y) => { const p = cam.at(x + off[0], y + off[1]); return [p[0] + this.kick[0], p[1] + this.kick[1]]; }, px = cam.px, B = this.world;
    this.eye.updateMatrixWorld(); this.hold.updateMatrixWorld(true);
    const mz = this.point(AT[this.id].muzzle).project(this.eye); this.muzzle = this.scoped ? [this.W / 2, this.H * .62] : [(mz.x * .5 + .5) * this.W, (.5 - mz.y * .5) * this.H];
    for (const h of this.holes) { h.t += dt; const a = h.t > 16 ? 1 - (h.t - 16) / 3 : 1; if (a > 0) { const p = at(h.x, h.y); B.add(h.k, p[0], p[1], h.w * px, h.w * px, h.rot, 1, 1, 1, a * .95); } } if (this.holes[0]?.t > 19) this.holes.shift();
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const b = this.bits[i]; if (b.wait > 0) { b.wait -= dt; continue; } b.t += dt; if (b.t >= b.d) { this.bits.splice(i, 1); continue; } const u = b.t / b.d;
      if (b.trace) { const e = at(b.x, b.y), q = clamp(u * 1.25, 0, 1), w = clamp(u * 1.25 - .55, 0, 1), x0 = lerp(b.mx, e[0], w), y0 = lerp(b.my, e[1], w), x1 = lerp(b.mx, e[0], q), y1 = lerp(b.my, e[1], q), l = Math.hypot(x1 - x0, y1 - y0); B.add(S.streak, (x0 + x1) / 2, (y0 + y1) / 2, l + 10, lerp(9, 3, q), Math.atan2(y1 - y0, x1 - x0), 1, .88, .6, .9, true); continue; }
      const f = Math.exp(-b.drag * dt); b.vx *= f; b.vy = b.vy * f + b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.spin * dt; const w = (b.w + b.grow * u) * px, p = at(b.x, b.y), a = b.a * (u < .7 ? 1 : 1 - (u - .7) / .3) * (b.k === S.glow || b.k === S.ring || b.k === S.hex || b.k === S.smoke ? 1 - u : 1);
      B.add(b.k, p[0], p[1], b.dir ? w * (1 - u * .5) : w, b.h ? b.h * px : w, b.dir ? Math.atan2(b.vy, b.vx) : b.rot, b.r, b.gC, b.b, a, b.glow);
    }
    /* Mündungsfeuer und Pulverrauch */
    const N = this.near, f = this.flashT, k = spec(this.id).kick; if (f < .055 && !this.scoped) { const q = 1 - f / .055, w = (this.id === 'rums' ? 250 : this.id === 'fernblick' ? 230 : this.id === 'spatz' ? 120 : 150) * (.6 + .4 * q) * (this.flashes ? 1 : .5), [x, y] = this.muzzle; N.add(S.glow, x, y, w * 1.9, w * 1.9, 0, 1, .55, .2, .55 * q, true); N.add(this.flashKind, x, y, w, w, this.flashRot, 1, .74, .36, 1, true); N.add(this.flashKind, x, y, w * .55, w * .55, this.flashRot + 1, 1, .95, .8, 1, true); }
    if (this.shotT < .9 && !this.scoped) { const [x, y] = this.muzzle, u = this.shotT / .9; for (let i = 0; i < 3; i++) N.add(S.smoke, x + Math.sin(i * 2 + u * 3) * 14 * u, y - u * (46 + i * 26), 26 + u * 80 + i * 10, 26 + u * 80 + i * 10, i + u, .8, .8, .8, .2 * Math.min(1.6, k) * (1 - u) * (u > .04 ? 1 : 0)); }
    const F = shared.uFlash.value; if (f < .06 && this.flashes) { const p = this.point(AT[this.id].muzzle).applyMatrix4(this.eye.matrixWorldInverse); F.set(p.x, p.y, p.z + .05, .55 * k ** .5 * (1 - f / .06)); } else F.w = 0;
    B.end(); N.end(); R.clear(); R.render(this.flat, this.flatCam); if (this.show > 0) { R.clearDepth(); R.render(this.scene, this.eye); } R.render(this.front, this.flatCam);
  }
  /** Kleine Bilder der Waffen für die Auswahl */
  icons(w = 240, h = 104) {
    const c = document.createElement('canvas'), r = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true }); r.outputColorSpace = THREE.LinearSRGBColorSpace; r.setSize(w, h, false); const s = new THREE.Scene(), out = {}, half = .42, e = new THREE.OrthographicCamera(-half, half, half * h / w, -half * h / w, .1, 5);
    const T = shared.uTop.value.clone(), K = shared.uKey.value.clone(), L = shared.uLow.value.clone(); shared.uTop.value.set(1.3, 1.35, 1.4); shared.uLow.value.set(.6, .6, .62); shared.uKey.value.set(3.4, 3.3, 3.2);
    for (const [id, g] of Object.entries(this.guns)) { const cl = g.group.clone(true); cl.rotation.set(0, 0, 0); cl.traverse(m => { if (/^(arm|hand|aermel)/.test(m.name)) m.visible = false; }); const z = id === 'spatz' ? 1.55 : 1; cl.scale.set(-z, z, -z); cl.position.set(id === 'spatz' ? .03 : id === 'fernblick' ? .15 : .1, id === 'fernblick' ? -.02 : .03, -2); s.add(cl); r.setClearColor(0, 0); r.render(s, e); out[id] = c.toDataURL('image/png'); s.remove(cl); }
    shared.uTop.value.copy(T); shared.uKey.value.copy(K); shared.uLow.value.copy(L); r.dispose(); r.forceContextLoss(); return out;
  }
}
