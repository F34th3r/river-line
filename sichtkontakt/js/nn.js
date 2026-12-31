// Die drei Netze: Körper schnell (pose), Körper genau (fein), Gegenstände (obj).
// Alles rechnet auf dem Handy, es wird kein Bild verschickt.
import { binary } from './datei.js';
const HERE = new URL('..', import.meta.url).href;

/* ---------- Dateien laden, danach auf dem Gerät behalten ---------- */
let dbP = null;
const openDb = () => dbP ??= new Promise(ok => {
  try {
    const q = indexedDB.open('sichtkontakt-netze', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('n');
    q.onsuccess = () => ok(q.result);
    q.onerror = q.onblocked = () => ok(null);
  } catch { ok(null); }
});
const dbGet = async k => { const d = await openDb(); return d && new Promise(ok => { try { const q = d.transaction('n').objectStore('n').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); } catch { ok(null); } }); };
const dbPut = async (k, v) => { const d = await openDb(); try { d?.transaction('n', 'readwrite').objectStore('n').put(v, k); } catch { /* voll oder privat: dann eben jedes Mal laden */ } };

/** Netz holen. onPart(0..1) meldet den echten Fortschritt. */
export async function fetchNet(name, onPart = () => {}) {
  const j = await (await fetch(`${HERE}models/${name}.json`)).json();
  const key = `${name}:${j.bytes}`, old = await dbGet(key);
  if (old?.byteLength === j.bytes) { onPart(1); return { j, bin: old }; }
  const bin = await binary(`models/${name}`, j.bytes, onPart); dbPut(key, bin);
  return { j, bin };
}

/* ---------- TensorFlow.js ---------- */
const script = u => new Promise((ok, no) => {
  const s = document.createElement('script'); s.async = false; s.src = u; s.onload = ok; s.onerror = () => no(Error('Bibliothek fehlt')); document.head.append(s);
});
let tfP = null;
export const getTF = () => tfP ??= (async () => {
  await Promise.all(['tf-core', 'tf-converter', 'tf-backend-webgl'].map(f => script(`${HERE}vendor/${f}.es2017.min.js`)));
  const tf = window.tf;
  tf.enableProdMode();
  tf.env().set('WEBGL_DELETE_TEXTURE_THRESHOLD', 160e6);
  if (!await tf.setBackend('webgl')) throw Error('WebGL fehlt');
  await tf.ready();
  /* Das Handy kann der Seite die Grafik entziehen, etwa nach langer Pause. Dann hilft nur ein Neustart. */
  try { tf.backend().gpgpu.gl.canvas.addEventListener('webglcontextlost', () => dispatchEvent(new Event('grafikweg'))); } catch { /* egal */ }
  return tf;
})().catch(e => { tfP = null; throw e; });

/* Seitenverhältnis, in dem das Handy gerade gehalten wird */
const wide = () => innerWidth > innerHeight;
/** Shader im Hintergrund übersetzen lassen, damit das Spiel beim ersten Mal nicht stehen bleibt. */
async function warm(tf, run) {
  let o;
  try { tf.env().set('ENGINE_COMPILE_ONLY', true); o = tf.tidy(run); } catch { /* geht auch ohne */ } finally { tf.env().set('ENGINE_COMPILE_ONLY', false); }
  try { [].concat(o ?? []).forEach(t => t.dispose()); await tf.backend().checkCompileCompletionAsync(); tf.backend().getUniformLocations(); } catch { /* geht auch ohne */ }
  const p = [].concat(tf.tidy(run)); await p[0].data(); p.forEach(t => t.dispose());
}

/* ---------- Körper ---------- */
/** int8 mit Maßstab je Kanal zurück in Kommazahlen */
function unpackGraph({ j, bin }) {
  const size = w => w.shape.reduce((a, b) => a * b, 1), out = [], specs = [];
  let o = 0;
  for (const w of j.w) {
    const n = size(w);
    if (w.k) {
      const s = new Float32Array(bin.slice(o, o + w.k * 4)), q = new Int8Array(bin, o + w.k * 4, n), f = new Float32Array(n);
      for (let i = 0, c = 0; i < n; i++) { f[i] = q[i] * s[c]; if (++c === w.k) c = 0; }
      out.push(new Uint8Array(f.buffer)); o += w.k * 4 + n;
    } else {
      const b = n * (w.dtype === 'bool' ? 1 : 4);
      out.push(new Uint8Array(bin.slice(o, o + b))); o += b;
    }
    o = (o + 3) & ~3;
    specs.push({ name: w.name, shape: w.shape, dtype: w.dtype });
  }
  const all = new Uint8Array(out.reduce((a, b) => a + b.length, 0)); let p = 0;
  for (const b of out) { all.set(b, p); p += b.length; }
  return { modelTopology: j.topology, signature: j.signature, weightSpecs: specs, weightData: all.buffer };
}
async function graphNet(name, sizes, onPart) {
  const [tf, file] = await Promise.all([getTF(), fetchNet(name, onPart)]);
  const art = unpackGraph(file);
  const dim = Object.values(art.signature.inputs)[0].tensorShape.dim;
  if (sizes) { dim[1].size = '-1'; dim[2].size = '-1'; }
  const m = await tf.loadGraphModel({ load: async () => art });
  return { tf, m };
}

/** Schnell: bis zu 6 Personen im ganzen Bild. run(canvas) -> [{s, k: [[x, y, s] × 17]}], Maße 0..1 */
export async function poseNet(onPart) {
  const { tf, m } = await graphNet('pose', true, onPart);
  await warm(tf, () => [m.execute(tf.zeros(wide() ? [1, 160, 256, 3] : [1, 256, 160, 3], 'int32'))]);
  return {
    warm: (h, w) => warm(tf, () => [m.execute(tf.zeros([1, h, w, 3], 'int32'))]),
    async run(cv) {
      const t = tf.tidy(() => m.execute(tf.expandDims(tf.browser.fromPixels(cv), 0))), d = await t.data(); t.dispose();
      const out = [];
      for (let i = 0; i < 6; i++) {
        const o = i * 56, k = [];
        for (let j = 0; j < 17; j++) k.push([d[o + j * 3 + 1], d[o + j * 3], d[o + j * 3 + 2]]);
        if (d[o + 55] > .08) out.push({ s: d[o + 55], k });
      }
      return out;
    },
  };
}
/** Genau: eine Person in einem quadratischen Ausschnitt von 256 Bildpunkten */
export async function fineNet(onPart) {
  const { tf, m } = await graphNet('fein', false, onPart);
  await warm(tf, () => [m.execute(tf.zeros([1, 256, 256, 3], 'int32'))]);
  return {
    async run(cv) {
      const t = tf.tidy(() => m.execute(tf.expandDims(tf.browser.fromPixels(cv), 0))), d = await t.data(); t.dispose();
      const k = []; for (let j = 0; j < 17; j++) k.push([d[j * 3 + 1], d[j * 3], d[j * 3 + 2]]);
      return k;
    },
  };
}

/* ---------- Gegenstände: Schrittliste aus models/obj.json ausrechnen ---------- */
export const OWN = 1000; // ab dieser Nummer: Dinge, die man der App selbst gezeigt hat
const VIRT = 560; // so groß „glaubt“ das Netz das Bild. Gemessen: bei kleinen Bildern der beste Wert.
/* alle Felder der drei Stufen durchgehen; box(d, q) rechnet vier Zahlen in einen Kasten um */
function cells(cv, n, f) {
  const W = cv.width, H = cv.height, g = v => 1 / (1 + Math.exp(-v)); let p = 0;
  for (let l = 0; l < 3; l++) {
    const st = 8 << l, a = .05 * 2 ** l, la = Math.log(a / (1 - a));
    for (let y = 0; y < H / st; y++) for (let x = 0; x < W / st; x++, p += n) {
      const u = (x + .5) * st / VIRT, v = (y + .5) * st / VIRT;
      f(p, (d, q) => ({ x: g(d[q] + Math.log(u / (1 - u))) * VIRT / W, y: g(d[q + 1] + Math.log(v / (1 - v))) * VIRT / H, w: g(d[q + 2] + la) * VIRT / W, h: g(d[q + 3] + la) * VIRT / H }));
    }
  }
}
export async function objNet(onPart) {
  const [tf, { j, bin }] = await Promise.all([getTF(), fetchNet('obj', onPart)]);
  /* Gewichte: [aus, ein, h, b] -> Reihenfolge von TensorFlow */
  const T = new Map();
  const raw = i => {
    const e = j.w[i], n = e.s.reduce((a, b) => a * b, 1);
    if ('f' in e) return new Float32Array(bin, e.f, n);
    const k = e.s[0], s = new Float32Array(bin, e.q, k), q = new Int8Array(bin, e.q + k * 4, n), f = new Float32Array(n), m = n / k;
    for (let a = 0, p = 0; a < k; a++) for (let b = 0; b < m; b++, p++) f[p] = q[p] * s[a];
    return f;
  };
  /* gleich hier umsortieren: Während „warm“ rechnet die Grafikkarte noch nichts, dort erzeugte Gewichte wären leer. */
  const turn = (f, a, b, c) => { const g = new Float32Array(f.length); for (let i = 0, p = 0; i < a; i++) for (let k = 0; k < b; k++) for (let m = 0; m < c; m++) g[(m * b + k) * a + i] = f[p++]; return g; };
  const vec = i => { if (!T.has(i)) T.set(i, tf.keep(tf.tensor1d(raw(i)))); return T.get(i); };
  const kern = (i, dw) => {
    if (!T.has(i)) { const [o, n, h = 1, w = 1] = j.w[i].s, f = raw(i); T.set(i, tf.keep(tf.tensor4d(turn(f, o, n, h * w), dw ? [h, w, o, 1] : [h, w, n, o]))); }
    return T.get(i);
  };
  const lin = i => { if (!T.has(i)) { const [o, n] = j.w[i].s; T.set(i, tf.keep(tf.tensor2d(turn(raw(i), o, n, 1), [n, o]))); } return T.get(i); };
  /* x / (1 + e^-x) in einem Schritt statt in dreien */
  const silu = x => tf.engine().makeTensorFromTensorInfo(tf.backend().compileAndRun({
    variableNames: ['A'], packedInputs: true, packedOutput: true, outputShape: x.shape, enableShapeUniforms: false,
    userCode: 'void main(){vec4 a=getAAtOutCoords();setOutput(a/(1.+exp(-clamp(a,-30.,30.))));}',
  }, [x], 'float32'));
  const norm = (x, w, b) => { const m = tf.mean(x, -1, true), d = tf.sub(x, m), v = tf.mean(tf.square(d), -1, true); return tf.add(tf.mul(tf.div(d, tf.sqrt(tf.add(v, 1e-5))), w), b); };
  const place = new Map(), where = (h, w) => {
    const key = h + 'x' + w;
    if (!place.has(key)) {
      const q = 64, f = new Float32Array(h * w * 256);
      for (let y = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++) for (const [v, g] of [[y, Math.sin], [y, Math.cos], [x, Math.sin], [x, Math.cos]]) for (let i = 0; i < q; i++) f[p++] = g(v / 10000 ** (i / q));
      place.set(key, tf.keep(tf.tensor2d(f, [h * w, 256])));
    }
    return place.get(key);
  };
  const attn = (x, o) => {
    const [, h, w, C] = x.shape, n = h * w, d = C / o.h, t = tf.reshape(x, [n, C]), P = ([a, b], y) => tf.add(tf.matMul(y, lin(a)), vec(b));
    const pe = tf.add(t, where(h, w)), heads = y => tf.transpose(tf.reshape(y, [n, o.h, d]), [1, 0, 2]);
    const a = tf.softmax(tf.div(tf.matMul(heads(P(o.q, pe)), heads(P(o.k, pe)), false, true), Math.sqrt(d)));
    let y = tf.reshape(tf.transpose(tf.matMul(a, heads(P(o.v, t))), [1, 0, 2]), [n, C]);
    y = norm(tf.add(t, P(o.p, y)), vec(o.n1[0]), vec(o.n1[1]));
    const u = P(o.l1, y), g = tf.mul(u, tf.mul(.5, tf.add(1, tf.erf(tf.div(u, Math.SQRT2)))));
    return tf.reshape(norm(tf.add(y, P(o.l2, g)), vec(o.n2[0]), vec(o.n2[1])), x.shape);
  };
  const heads = new Set(j.heads.map(h => h[0])), src = j.heads.map(h => j.ops.find(o => o.o === h[0]).i), some = new Map(); // Antwort nur für die gesuchten Arten
  const own = new Map(), drop = () => { some.forEach(v => v.forEach(t => t.dispose())); some.clear(); }; // own: selbst gezeigte Dinge
  const pick = (o, cls) => {
    const key = o.w + ':' + cls;
    if (!some.has(key)) {
      if (some.size > 11) drop();
      some.set(key, tf.tidy(() => {
        const old = cls.filter(c => c < OWN), W = [], B = []; if (old.length) { W.push(tf.gather(kern(o.w), old, 3)); B.push(tf.gather(vec(o.b), old)); }
        for (const c of cls) if (c >= OWN) { const l = own.get(c); W.push(tf.tensor4d(l.w, [1, 1, 256, 1])); B.push(tf.tensor1d([l.b])); }
        return [tf.keep(W.length > 1 ? tf.concat(W, 3) : tf.clone(W[0])), tf.keep(B.length > 1 ? tf.concat(B) : tf.clone(B[0]))];
      }));
    }
    return some.get(key);
  };
  const ready = (h, w, cls) => {
    for (const o of j.ops) if (o.t === 'conv') { kern(o.w, o.dw); vec(o.b); if (cls && heads.has(o.o)) pick(o, cls); } else if (o.t === 'ln') { vec(o.w); vec(o.b); } else if (o.t === 'attn') { for (const k of ['q', 'k', 'v', 'p', 'l1', 'l2']) { lin(o[k][0]); vec(o[k][1]); } for (const k of ['n1', 'n2']) o[k].forEach(vec); }
    where(h / 32, w / 32);
  };
  function step(o, R, cls) {
    const x = Array.isArray(o.i) ? o.i.map(i => R[i]) : R[o.i];
    switch (o.t) {
      case 'conv': {
        let w = kern(o.w, o.dw), b = vec(o.b);
        if (heads.has(o.o) && cls) [w, b] = pick(o, cls);
        const f = { x, filter: w, strides: o.st ?? 1, pad: o.p ?? 0, dimRoundingMode: 'floor', bias: b, activation: o.a === 'relu' ? 'relu' : 'linear' };
        let y = o.dw ? tf.fused.depthwiseConv2d(f) : tf.fused.conv2d(f);
        if (o.a === 'silu') y = silu(y);
        /* dazu der beste Wert aller Arten: Eine Wanduhr soll nicht als Lampe zählen, nur weil gerade nach Lampen gesucht wird */
        if (heads.has(o.o) && cls) y = tf.concat([y, tf.max(tf.fused.conv2d({ ...f, filter: kern(o.w), bias: vec(o.b) }), 3, true)], 3);
        return o.c ? tf.add(y, o.c) : y;
      }
      case 'pad': return tf.pad(x, [[0, 0], [0, 1], [0, 1], [0, 0]]);
      case 'pool': return tf.maxPool(x, 2, 1, 'valid');
      case 'cat': return tf.concat(x, 3);
      case 'add': return tf.add(x[0], x[1]);
      case 'cut': return tf.slice(x, [0, 0, 0, o.a], [-1, -1, -1, o.n]);
      case 'up': return tf.image.resizeNearestNeighbor(x, [x.shape[1] * 2, x.shape[2] * 2]);
      case 'ln': return norm(x, vec(o.w), vec(o.b));
      case 'attn': return attn(x, o);
      default: throw Error(o.t);
    }
  }
  /* wann wird ein Zwischenergebnis zuletzt gebraucht? Danach sofort freigeben. */
  const last = {}; j.ops.forEach((o, n) => [].concat(o.i).forEach(i => { last[i] = n; })); j.heads.flat().forEach(i => { last[i] = 1e9; });
  function forward(img, cls, feat) {
    const R = { 0: tf.div(tf.cast(tf.expandDims(img, 0), 'float32'), 255) };
    j.ops.forEach((o, n) => { R[o.o] = tf.tidy(() => step(o, R, cls)); [].concat(o.i).forEach(i => { if (last[i] === n && R[i] && !(feat && src.includes(i))) { R[i].dispose(); R[i] = null; } }); });
    if (feat) return tf.concat(j.heads.map(([c, b], l) => tf.concat([tf.reshape(R[src[l]], [-1, 256]), tf.reshape(tf.sigmoid(tf.max(R[c], 3)), [-1, 1]), tf.reshape(R[b], [-1, 4])], 1)), 0);
    return tf.concat(j.heads.map(([c, b]) => tf.reshape(tf.concat([tf.sigmoid(R[c]), R[b]], 3), [-1, R[c].shape[3] + 4])), 0);
  }
  const heat = (h, w, cls) => { ready(h, w, cls); return warm(tf, () => [forward(tf.zeros([h, w, 3], 'int32'), cls)]); };
  await (wide() ? heat(224, 384, [7]) : heat(384, 224, [7]));
  return {
    tf, forward, warm: heat,
    /** cv: Seiten durch 32 teilbar. cls: Nummern der gesuchten Arten oder null für alle 365. -> [{c, s, x, y, w, h}] mit Mitte und Größe, 0..1 */
    async run(cv, cls, min = .2) {
      if (cls) { cls = cls.filter(c => c < OWN || own.has(c)); if (!cls.length) return []; }
      const t = tf.tidy(() => forward(tf.browser.fromPixels(cv), cls)), n = t.shape[1], d = await t.data(), m = cls ? cls.length : n - 4; t.dispose();
      const L = [], M = new Map(), old = cls ? cls.filter(c => c < OWN).length : m;
      cells(cv, n, (p, box) => {
        let s = 0, c = 0; for (let i = 0; i < old; i++) if (d[p + i] > s) { s = d[p + i]; c = i; }
        if (s >= min && (!cls || s > .66 * d[p + m])) L.push({ c: cls ? cls[c] : c, s, ...box(d, p + n - 4) });
        for (let i = old; i < m; i++) if (d[p + i] > .5) { if (!M.has(cls[i])) M.set(cls[i], []); const b = box(d, p + n - 4); M.get(cls[i]).push({ x: b.x, y: b.y, w0: b.w, h: b.h, w: d[p + i] * Math.sqrt(d[p + m]) }); }
      });
      const o = nms(L); for (const [c, G] of M) o.push(...gather(G).map(g => ({ c, ...g }))); return o;
    },
    /** Merkmale eines Bildes für das Lernen: F [Felder × 256], O (Gegenstandsmaß), B (Kästen) */
    async look(cv) {
      const t = tf.tidy(() => forward(tf.browser.fromPixels(cv), null, true)), n = t.shape[1], N = t.shape[0], d = await t.data(); t.dispose(); const F = new Float32Array(N * 256), O = new Float32Array(N), B = []; let i = 0;
      cells(cv, n, (p, box) => { F.set(d.subarray(p, p + 256), i * 256); O[i++] = d[p + 256]; B.push(box(d, p + 257)); }); return { F, O, B, N };
    },
    teach(id, w, b) { drop(); own.set(id, { w, b }); },
  };
}
export const iou = (a, b) => {
  const w = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2), h = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2);
  return w <= 0 || h <= 0 ? 0 : w * h / (a.w * a.h + b.w * b.h - w * h);
};
/** Doppelte Kästen derselben Art zusammenfassen */
export function nms(L, t = .55) {
  const o = [];
  for (const d of L.sort((a, b) => b.s - a.s)) if (o.every(e => e.c !== d.c || iou(d, e) < t)) o.push(d);
  return o;
}
/** Selbst gezeigte Dinge: Viele Felder melden Teile oder das Ganze. Was ineinander liegt, gehört zusammen, die Ränder sind gewichtete Quantile. */
export function gather(G) {
  G = G.sort((a, b) => b.w - a.w).slice(0, 160); const E = G.map(b => [b.x - b.w0 / 2, b.y - b.h / 2, b.x + b.w0 / 2, b.y + b.h / 2]), lab = G.map((_, i) => i), root = i => { while (lab[i] !== i) i = lab[i]; return i; };
  for (let i = 0; i < G.length; i++) for (let k = 0; k < i; k++) { const a = E[i], b = E[k], w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); if (w > 0 && h > 0 && w * h > .5 * Math.min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1]))) lab[root(i)] = root(k); }
  const S = new Map(); G.forEach((_, i) => { const r = root(i); if (!S.has(r)) S.set(r, []); S.get(r).push(i); }); const o = [];
  for (const I of S.values()) {
    if (I.length < 2) continue; const all = I.reduce((s, i) => s + G[i].w, 0), q = (k, p) => { let c = 0; for (const i of [...I].sort((a, b) => E[a][k] - E[b][k])) { c += G[i].w; if (c >= p * all) return E[i][k]; } return E[I.at(-1)][k]; };
    const x0 = q(0, .32), y0 = q(1, .32), x1 = q(2, .68), y1 = q(3, .68); if (x1 > x0 && y1 > y0) o.push({ s: Math.min(.95, .36 + .6 * G[I[0]].w), x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 });
  }
  return o;
}
