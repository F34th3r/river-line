// Ein Ding zeigen, das die Erkennung noch nicht kennt.
// Das Netz liefert je Bildfeld 256 Merkmale. Aus wenigen Aufnahmen wird daraus die Richtung berechnet, die dieses Ding
// am besten von allem anderen trennt (lineare Diskriminanz). „grund.bin“ enthält dafür, wie Merkmale gewöhnlich streuen.
import { OWN, iou } from './nn.js';
import { binary } from './datei.js';
import { addThing } from './dinge.js';
import { set, save } from './speicher.js';
import { text, de, note, tag } from './anzeige.js';
import * as T from './ton.js';

const D = 256, wait = ms => new Promise(r => setTimeout(r, ms));
const b64 = f => { const u = new Uint8Array(f.buffer, f.byteOffset, f.byteLength); let s = ''; for (const v of u) s += String.fromCharCode(v); return btoa(s); };
const f32 = s => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return new Float32Array(u.buffer); };

/** Früher Gelerntes beim Start wieder eintragen */
export function names() { for (const l of set.learned) addThing(l.id, l.word, l.size); }
export function recall(net) { for (const l of set.learned) try { net.teach(l.id, f32(l.w), l.b); } catch { /* beschädigter Eintrag */ } }

let ground = null;
async function base() {
  if (ground) return ground; const a = new Float32Array(await binary('models/grund', (D + D * (D + 1) / 2) * 4)), S = new Float32Array(D * D);
  for (let i = 0, p = D; i < D; i++) for (let k = 0; k <= i; k++, p++) S[i * D + k] = S[k * D + i] = a[p]; return ground = { mu: a.slice(0, D), S };
}
const quant = (a, q) => a[Math.min(a.length - 1, Math.max(0, Math.round((a.length - 1) * q)))];
/** P: Merkmale vom Ding, Q: von allem anderen (je n × 256). Gibt Gewichte und Schwelle zurück, null wenn es sich nicht trennen lässt */
export function solve(P, Q, { mu, S }) {
  const n = P.length / D, m = new Float32Array(D), w = new Float32Array(D), dot = (A, i) => { let s = 0; for (let k = 0; k < D; k++) s += A[i * D + k] * w[k]; return s; };
  for (let i = 0; i < n; i++) for (let k = 0; k < D; k++) m[k] += P[i * D + k] / n;
  for (let i = 0; i < D; i++) { let s = 0; for (let k = 0; k < D; k++) s += S[i * D + k] * (m[k] - mu[k]); w[i] = s; }
  const p = Float32Array.from({ length: n }, (_, i) => dot(P, i)).sort(), q = Float32Array.from({ length: Q.length / D }, (_, i) => dot(Q, i)).sort();
  const hi = quant(p, .4), mid = quant(q, .5); let lo = quant(q, .998); if (hi < lo) lo = Math.min(lo, Math.max(hi - .5 * (hi - mid), quant(q, .97)));   // das Ding war wohl auch beim Umschauen kurz im Bild
  const all = hi - mid, gap = (hi - lo) / Math.max(1e-6, all); if (!(all > 0) || gap < -.6) return null;
  const k = 6 / Math.max(hi - lo, .25 * all); for (let i = 0; i < D; i++) w[i] *= k; return { w, b: -(hi * .6 + lo * .4) * k, gap };
}

/** Aufnahme-Seite. done(true), wenn das Ding gelernt und gespeichert ist */
export function learn({ word, eyes, cam, show, done, onframe }) {
  const P = [], Q = [], cv = document.createElement('canvas'), name = word.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), W = { hoch: [.225, .39], quadrat: [.3, .3], breit: [.39, .225] };
  let shape = 'hoch', live = true, page = null, size = .5, order = null; const q = s => page.querySelector(s), BACK = '<svg viewBox="0 0 24 24"><path d="M14.500 5 7.500 12l7 7"/></svg>';
  const box = () => { const [w, h] = W[shape], H = Math.min(cam.H, cam.W * 1.9); return [Math.min(w * H, cam.W * .86), Math.min(h * H, cam.H * .62)]; };
  const leave = ok => { if (!live) return; live = false; onframe(null); eyes.want.things = []; eyes.start(); done(ok); };
  const draw = () => { const [w, h] = box(), r = q('.rahmen'); if (r) { r.style.width = w + 'px'; r.style.height = h + 'px'; } for (const b of page.querySelectorAll('[data-a=form]')) b.classList.toggle('an', b.dataset.k === shape); };
  /* eine Aufnahme: ganzes Bild und vergrößerte Mitte */
  async function take(withThing) {
    const net = eyes.net.obj, g = eyes.grab(), [bw, bh] = box(), w = bw / cam.px, h = bh / cam.px;
    for (const z of [1, .62]) {
      const map = eyes.crop(cv, g, 384, .5, .5, z), a = map(0, 0), b = map(1, 1), F = { x: -a[0] / (b[0] - a[0]), y: -a[1] / (b[1] - a[1]), w: w / (b[0] - a[0]), h: h / (b[1] - a[1]) }; if (withThing && z < 1 && Math.max(F.w, F.h) > 1.02) continue;
      const r = await net.look(cv); if (!live) return; const I = withThing ? r.B.map(v => iou(v, F)) : r.B.map(() => 0), all = [...I.keys()], put = (L, i) => L.push(r.F.slice(i * D, i * D + D));
      if (withThing) { const best = all.sort((i, k) => I[k] - I[i]); const good = best.filter(i => I[i] > .6).slice(0, 60); (good.length > 2 ? good : best.slice(0, 3)).forEach(i => put(P, i)); fit.push(I[best[0]]); }
      const out = b => !withThing || Math.abs(b.x - F.x) > F.w * .55 || Math.abs(b.y - F.y) > F.h * .55 || b.w * b.h > 4 * F.w * F.h, far = [...I.keys()].filter(i => I[i] < .1 && out(r.B[i])).sort((i, k) => r.O[k] - r.O[i]); far.slice(0, 110).forEach(i => put(Q, i)); for (let n = 0; n < 70; n++) put(Q, far[Math.random() * far.length | 0]);
    }
  }
  const fit = [];
  async function series(n, withThing) {
    eyes.stop(); while (eyes.busy) await wait(20);
    for (let i = 0; i < n && live; i++) { const t = performance.now(); await take(withThing); if (!live) return false; T.play('hit', { gain: .5, rate: .9 + i * .04 }); q('.laden i').style.width = `${(i + 1) / n * 100}%`; q('.rahmen')?.animate([{ transform: 'translate(-50%,-50%) scale(1.04)' }, { transform: 'translate(-50%,-50%)' }], 180); await wait(Math.max(60, 480 - (performance.now() - t))); }
    return live;
  }
  const flat = L => { const f = new Float32Array(L.length * D); L.forEach((v, i) => f.set(v, i * D)); return f; }, bar = '<div class="laden"><i></i></div>', head = t => `<div class="kopfz"><button class="rund klein" data-a="zurueck" aria-label="Zurück">${BACK}</button><h2>${t}</h2></div>`;
  function first() {
    P.length = Q.length = fit.length = 0; eyes.want.things = []; onframe(null);
    page = show(`${head(name + ' zeigen')}<div class="rahmen" aria-hidden="true"></div><div class="fuss"><p class="mitte" id="lt">„${name}“ soll den Rahmen ausfüllen.</p><div class="wahl mitte"><button data-a="form" data-k="hoch">Hoch</button><button data-a="form" data-k="quadrat">Quadrat</button><button data-a="form" data-k="breit">Breit</button></div><button class="knopf h" data-a="ab">Aufnehmen</button></div>`, 'bildseite', {
      zurueck: () => leave(false), form: b => { shape = b.dataset.k; draw(); }, ab: async () => { const f = q('.fuss'); f.innerHTML = `<p class="mitte">Geh langsam etwas näher ran und wieder zurück.</p>${bar}`; if (await series(9, true)) second(); },
    }); draw();
  }
  function second() {
    T.play('da'); page = show(`${head('Jetzt alles andere')}<div class="fuss"><p class="mitte">Schwenk durch den Raum. „${name}“ darf dabei nicht im Bild sein.</p><button class="knopf h" data-a="ab">Aufnehmen</button></div>`, 'bildseite', {
      zurueck: first, ab: async () => { q('.fuss').innerHTML = `<p class="mitte">Schwenk langsam weiter.</p>${bar}`; if (!await series(7, false)) return; try { const r = solve(flat(P), flat(Q), await base()); r ? third(r) : again(); } catch (e) { console.warn('Lernen', e); again(); } },
    });
  }
  function again() { note(`„${word}“ hebt sich noch nicht genug ab. Zeig es noch einmal, möglichst groß und hell.`, 5000); first(); }
  function third(r) {
    const old = set.learned.find(l => l.word.toLowerCase() === word.toLowerCase()), id = old?.id ?? Math.max(OWN - 1, ...set.learned.map(l => l.id)) + 1; size = old?.size ?? .5; addThing(id, word, size); eyes.net.obj.teach(id, r.w, r.b); order = { word, cls: [id], own: true };
    eyes.clear(); eyes.want.all = false; eyes.want.things = [order]; eyes.start(); T.play('los', { gain: .6 }); const at = v => Math.log(v / .05) / Math.log(80), un = v => .05 * 80 ** v;
    page = show(`${head('Probe')}<div class="fuss"><p class="mitte" id="lt"></p><label class="f mitte" for="lg">Wie groß ist es? <b id="lgt"></b></label><input type="range" id="lg" min="0" max="1" step="0.01" value="${at(size)}"><button class="knopf h" data-a="ok">Passt</button><button class="knopf d" data-a="neu">Noch einmal zeigen</button></div>`, 'bildseite', {
      zurueck: () => leave(false), neu: first, ok: () => { save({ learned: [...set.learned.filter(l => l.id !== id), { word, id, size, b: r.b, w: b64(r.w) }].slice(-20) }); leave(true); },
    });
    const g = q('#lg'), upd = () => { size = un(+g.value); addThing(id, word, size); q('#lgt').textContent = size < 1 ? `${Math.round(size * 100)} cm` : `${de(size)} m`; g.style.setProperty('--p', g.value * 100 + '%'); }; g.addEventListener('input', upd); upd();
    onframe(() => { const t = performance.now(), f = eyes.off, L = eyes.things.filter(o => o.word === order && o.n > 1 && t - o.t < Math.max(1600, eyes.ms.o * 4)), px = cam.px; for (const o of L) { const [x, y] = cam.at(o.x - o.w / 2 + f[0], o.y - o.h / 2 + f[1]); tag('l' + o.id, { x: x + o.w * px / 2, y: Math.max(90, y - 26), name: word, sub: `${de(eyes.distOf(o))} m`, hp: 100, full: 100, box: [x, y, o.w * px, o.h * px] }); } text(q('#lt'), L.length ? 'Erkannt. Beweg dich etwas und schau, ob der Rahmen mitgeht.' : `Halte die Kamera auf „${word}“.`); });
  }
  first();
}
