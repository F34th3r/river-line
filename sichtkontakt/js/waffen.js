// Lädt die gebauten Waffen und beleuchtet sie mit dem Licht aus dem Kamerabild: Farbe und Helligkeit des Raums
// liegen auf dem Kunststoff, und im Metall spiegelt sich das (unscharfe) echte Bild.
import * as THREE from '../vendor/three.module.min.js';
import { binary } from './datei.js';

const HERE = new URL('..', import.meta.url).href;
const VERT = /* glsl */`
in vec4 position; in vec3 normal; in vec4 color; in vec2 stoff;
uniform mat4 modelViewMatrix, projectionMatrix; uniform mat3 normalMatrix;
out vec3 vN, vP, vC; out vec2 vS;
void main(){ vec4 p = modelViewMatrix * vec4(position.xyz / 40000., 1.); vP = p.xyz; vN = normalMatrix * normal; vC = color.rgb; vS = stoff; gl_Position = projectionMatrix * p; }`;
const FRAG = /* glsl */`
precision highp float;
in vec3 vN, vP, vC; in vec2 vS; out vec4 o;
uniform sampler2D uRoom; uniform vec3 uTop, uLow, uKey, uTint; uniform vec3 uDir; uniform vec4 uFlash; uniform float uGlas, uGlow, uAlpha;
vec3 lin(vec3 c){ return c * c * (c * .305306 + .682171) + c * .012523; }
vec3 tone(vec3 x){ x *= .86; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main(){
  vec3 N = normalize(vN), V = normalize(-vP); if (dot(N, V) < 0.) N = normalize(N - 1.02 * dot(N, V) * V);
  vec3 alb = lin(vC) * uTint; float rough = max(.07, vS.x), metal = vS.y, nv = clamp(dot(N, V), .001, 1.);
  vec3 F0 = mix(vec3(.045), alb, metal), dif = alb * (1. - metal);
  /* Umgebungslicht: oben Decke oder Himmel, unten Boden */
  float up = N.y * .5 + .5; vec3 amb = mix(uLow, uTop, smoothstep(0., 1., up));
  vec3 col = dif * amb;
  /* Spiegelung: Bild als Kugel um die Waffe */
  vec3 R = reflect(-V, N); float m = 2. * sqrt(R.x * R.x + R.y * R.y + (1. - R.z) * (1. - R.z)) + 1e-4; vec2 uv = .5 + R.xy / m * .92;
  vec3 env = lin(textureLod(uRoom, uv, rough * 5.5).rgb) * 1.25 + uTop * smoothstep(.2, 1., R.y) * .35;
  vec4 r = rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float a4 = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y; vec2 ab = vec2(-1.04, 1.04) * a4 + r.zw;
  float occ = clamp(dot(vC, vec3(.4)) * 3. + .35, .3, 1.);
  col += env * (F0 * ab.x + ab.y) * occ;
  /* Hauptlicht schräg von oben */
  vec3 L = normalize(uDir), H = normalize(L + V); float nl = max(dot(N, L), 0.), nh = max(dot(N, H), 0.), vh = max(dot(V, H), 0.), a = rough * rough, a2 = a * a;
  float D = a2 / (3.1416 * pow(nh * nh * (a2 - 1.) + 1., 2.)), k = (rough + 1.) * (rough + 1.) / 8., G = 1. / ((nl * (1. - k) + k) * (nv * (1. - k) + k) * 4.);
  vec3 F = F0 + (1. - F0) * pow(1. - vh, 5.);
  col += (dif / 3.1416 * (1. - F) + F * min(D * G, 6.)) * uKey * nl;
  /* feine helle Kante zum Hintergrund, damit die Waffe auch im Dunkeln Form hat */
  col += (uTop * .5 + .03) * pow(1. - nv, 4.) * (.35 + .65 * up) * .55;
  /* Mündungsfeuer beleuchtet die Waffe */
  vec3 q = uFlash.xyz - vP; float d2 = dot(q, q); col += (dif + F0 * .5) * vec3(1., .62, .28) * uFlash.w * max(dot(N, normalize(q)) * .75 + .25, 0.) / (.02 + d2 * 9.);
  float al = uAlpha;
  if (uGlas > .5) { col = env * .55 + vec3(.05, .16, .26) * (.4 + amb) + pow(1. - nv, 3.) * .3; al *= .34 + .5 * pow(1. - nv, 2.); }
  col += alb * uGlow;
  col = tone(col); o = vec4(pow(col, vec3(1. / 2.2)), al);
}`;

export const shared = {
  uRoom: { value: null }, uTop: { value: new THREE.Color(.8, .82, .85) }, uLow: { value: new THREE.Color(.3, .28, .26) }, uKey: { value: new THREE.Color(2.2, 2.1, 2) },
  uDir: { value: new THREE.Vector3(-.45, .8, .5) }, uFlash: { value: new THREE.Vector4(0, 0, 0, 0) },
};
export const makeMat = (o = {}) => new THREE.RawShaderMaterial({
  glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, transparent: !!o.glas,
  uniforms: { ...shared, uTint: { value: new THREE.Color(1, 1, 1) }, uGlas: { value: o.glas ? 1 : 0 }, uGlow: { value: 0 }, uAlpha: { value: 1 } },
});

/** -> { falke: { group, parts: { koerper, magazin, handL, … } }, … } */
export async function loadGuns(onPart = () => {}) {
  const j = await (await fetch(HERE + 'models/waffen.json')).json(), bin = new Uint8Array(await binary('models/waffen', j.bytes, onPart));
  const b = bin.buffer, out = {}, solid = makeMat(), glas = makeMat({ glas: true });
  for (const [id, parts] of Object.entries(j.waffen)) {
    const group = new THREE.Group(), P = {};
    for (const [name, e] of Object.entries(parts)) {
      const g = new THREE.BufferGeometry(), n = e.n; let o = e.o;
      g.setAttribute('position', new THREE.BufferAttribute(new Int16Array(b, o, n * 4), 4)); o += n * 8;
      g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b, o, n * 4), 4, true)); o += n * 4;
      g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(b, o, n * 4), 4, true)); o += n * 4;
      g.setAttribute('stoff', new THREE.BufferAttribute(new Uint8Array(b, o, n * 2), 2, true));
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, e.oi, e.i), 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
      const own = name.startsWith('aermel'), mat = name === 'glas' ? glas : own ? makeMat() : solid, mesh = new THREE.Mesh(g, mat);
      mesh.frustumCulled = false; mesh.name = name; if (name === 'glas') mesh.renderOrder = 3;
      P[name] = mesh;
    }
    /* Ärmel hängen an ihrer Hand */
    for (const s of ['L', 'R']) { const h = new THREE.Group(); h.name = 'arm' + s; if (P['hand' + s]) h.add(P['hand' + s]); if (P['aermel' + s]) h.add(P['aermel' + s]); P['arm' + s] = h; group.add(h); }
    for (const [name, m] of Object.entries(P)) if (!m.parent && m !== group) group.add(m);
    out[id] = { group, parts: P };
  }
  return out;
}
