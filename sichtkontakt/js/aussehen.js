// Beschreibung des Gegners: Text verstehen, Farben an der Kleidung messen, beides vergleichen.
// Es zählt nur die Kleidung und die Größe. Gesichter werden nicht erkannt und nichts wird gespeichert.
import { SURE, mid } from './ballistik.js';

/* Farbname -> Mustertöne, der erste ist der Knopf in der Auswahl. Mehrere, weil Schatten und Lampen denselben Stoff verschieden färben. */
const TONES = {
  schwarz: ['#1d1e21', '#2c2d31', '#0d0d0f'], grau: ['#85898d', '#5b5e62', '#b1b4b7'], weiß: ['#eeeeea', '#d6d6d2'], beige: ['#cbb48f', '#dccbb0', '#a48c6a'],
  braun: ['#6e4728', '#4b3120', '#8d6240'], rot: ['#c22c2c', '#8a2026', '#5f1a20'], orange: ['#e57a26', '#c2622a', '#ff5f22', '#f2935a'], gelb: ['#ecc533', '#c9a32a', '#f4ee4a'],
  oliv: ['#6c6c38', '#4a4b2a', '#8a8a55'], grün: ['#3b8a45', '#24522f', '#5fae5b', '#86d63c'], türkis: ['#2ba39f', '#1f6f70', '#7fcac4', '#274f4e'], hellblau: ['#8dbbe4', '#a9cbe6', '#7396b8'],
  blau: ['#2f64b5', '#24427d', '#4f7fb8', '#46597e', '#22327a'], dunkelblau: ['#1f2c50', '#2b3a5e', '#171d33'], lila: ['#7746a3', '#4f3070', '#a27cc4'], rosa: ['#e89ab7', '#d56a92', '#f0c3cf'],
};
export const PAINT = Object.fromEntries(Object.entries(TONES).map(([n, l]) => [n, l[0]]));
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = c => (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4), cub = t => (t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
export function lab([r, g, b]) {
  r = lin(r); g = lin(g); b = lin(b);
  const x = cub((.4124 * r + .3576 * g + .1805 * b) / .9505), y = cub(.2126 * r + .7152 * g + .0722 * b), z = cub((.0193 * r + .1192 * g + .9505 * b) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
/* Vergleichsraum: Im Schatten verliert ein Stoff Helligkeit und Buntheit im gleichen Maß. Deshalb zählt die Buntheit im Verhältnis zur Helligkeit. */
const room = p => { const q = 60 / (p[0] + 14); return [p[0] * .48, p[1] * q, p[2] * q]; };
const SET = Object.fromEntries(Object.entries(TONES).map(([n, l]) => [n, l.map(h => room(lab(hex(h))))]));
/* Kräftiger als das Muster zu sein widerspricht einem Farbnamen kaum (Neonstoff, bunt eingestellte Kamera), ein anderer Farbton schon. */
const gap = (p, name) => { const a = room(p), ca = Math.hypot(a[1], a[2]); let m = 1e9; for (const b of SET[name]) { const cb = Math.hypot(b[1], b[2]), k = cb > 14 && ca > cb ? (cb + .3 * (ca - cb)) / ca : 1; m = Math.min(m, Math.hypot(a[0] - b[0], a[1] * k - b[1], a[2] * k - b[2])); } return m; };
/** 0..1: wie gut passt ein Farbton (Lab) zu einem Farbnamen */
export const alike = (p, name) => Math.exp(-((gap(p, name) / 15) ** 2));
export const nameOf = p => Object.keys(SET).reduce((a, n) => (gap(p, n) < gap(p, a) ? n : a), 'grau');

/* ---------- Text verstehen ---------- */
const WORDS = {
  schwarz: 'schwarz', dunkel: 'schwarz', anthrazit: 'schwarz', grau: 'grau', silber: 'grau', silbern: 'grau', weiss: 'weiß', beige: 'beige', creme: 'beige', cremefarben: 'beige', sand: 'beige', blond: 'beige', hell: 'weiß',
  braun: 'braun', bruenett: 'braun', rot: 'rot', weinrot: 'rot', dunkelrot: 'rot', bordeaux: 'rot', knallrot: 'rot', orange: 'orange', gelb: 'gelb', gold: 'gelb', golden: 'gelb', oliv: 'oliv', khaki: 'oliv', olivgruen: 'oliv',
  gruen: 'grün', dunkelgruen: 'grün', hellgruen: 'grün', mint: 'türkis', tuerkis: 'türkis', petrol: 'türkis', hellblau: 'hellblau', himmelblau: 'hellblau', blau: 'blau', dunkelblau: 'dunkelblau', navy: 'dunkelblau', marineblau: 'dunkelblau',
  lila: 'lila', violett: 'lila', rosa: 'rosa', pink: 'rosa', hellgrau: 'grau', dunkelgrau: 'grau', hellbraun: 'braun', dunkelbraun: 'braun',
};
const PART = [
  ['oben', /^(pulli|pullover|kapuzenpulli|hoodie|hoody|sweatshirt|sweater|sweatjacke|shirt|tshirt|t-shirt|hemd|jacke|.*jacke|mantel|weste|oberteil|bluse|top|trikot|polo|poloshirt|longsleeve|oben|obenrum|parka|sakko|blazer|jackett)$/],
  ['unten', /^(hose|.*hose|jeans|shorts|rock|leggings|chino|chinos|unterteil|unten|untenrum|strumpfhose|bermuda)$/],
  ['beide', /^(kleid|anzug|.*anzug|overall|jumpsuit|robe|bademantel)$/],
  ['kopf', /^(haare|haar|muetze|kappe|cap|basecap|hut|helm|kapuze|kopf|stirnband|turban|kopftuch|locken|zopf)$/],
];
const plain = s => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
const paintOf = w => { for (const e of ['', 'er', 'es', 'en', 'em', 'e', 'ne', 'nes', 'nen', 'farben', 'farbene', 'farbener', 'farbenes']) if (w.endsWith(e) && WORDS[w.slice(0, w.length - e.length)]) return WORDS[w.slice(0, w.length - e.length)]; return ''; };
/** „roter Pulli, blaue Jeans, schwarze Kappe, 1,80 m“ -> {oben: ['rot'], unten: ['blau'], kopf: ['schwarz'], groesse: 1.8} */
export function read(text) {
  const out = { oben: [], unten: [], kopf: [], groesse: 0 }; let s = ' ' + plain(text) + ' ';
  const m = s.match(/(?:^|\D)([12])\s*[.,m]\s*(\d{2})(?!\d)/) ?? s.match(/(?:^|\D)(1|2)(\d{2})\s*(?:cm|zentimeter)/);
  if (m) { const g = +m[1] + +m[2] / 100; if (g > 1 && g < 2.3) out.groesse = g; s = s.replace(m[0], ' , '); }
  const tok = s.replace(/t[- ]shirt/g, 'tshirt').replace(/[-/]/g, ' ').match(/[a-z]+|[,.;:]/g) ?? [], put = (p, c) => { for (const q of p === 'beide' ? ['oben', 'unten'] : [p]) for (const n of c) if (!out[q].includes(n) && out[q].length < 2) out[q].push(n); };
  let wait = [], last = '', all = false;                                           // Farben warten auf das nächste Kleidungsstück
  for (const w of tok) {
    if (/[,.;]/.test(w)) { if (wait.length && last && !out[last === 'beide' ? 'oben' : last].length) { put(last, wait); wait = []; } last = ''; continue; }
    const c = paintOf(w), p = PART.find(([, r]) => r.test(w))?.[0];
    if (p) {
      if (wait.length) { put(p, wait); wait = []; last = ''; }
      else last = p;
      const q = p === 'beide' ? 'oben' : p;
      if (!out[q].length) { if (w === 'jeans' || w === 'jeansjacke' || w === 'jeanshose') { if (last) put(p, ['blau']), last = ''; } else if (w === 'lederjacke') put(p, ['schwarz']), last = ''; }
    } else if (c) {
      if (last) { put(last, [c]); last = ''; } else wait.push(c);
      if (/^(blond|bruenett)/.test(w) && wait.length) { put('kopf', wait); wait = []; }
    }
    if (/^(komplett|ganz|alles|voll|durchgehend)$/.test(w)) all = true;
    if (!out.groesse) { if (/^(gross|gross(er|e|es)|riesig)$/.test(w)) out.groesse = 1.86; else if (/^klein(er|e|es)?$/.test(w)) out.groesse = 1.6; }
  }
  if (wait.length) for (const c of wait) put(!out.oben.length ? 'oben' : !out.unten.length ? 'unten' : 'kopf', [c]);
  if (all && out.oben.length && !out.unten.length) out.unten = [...out.oben];
  return out;
}
export const known = d => !!d && (d.oben?.length || d.unten?.length || d.kopf?.length) > 0;
export const say = d => [d.oben?.length && 'oben ' + d.oben.join('/'), d.unten?.length && 'unten ' + d.unten.join('/'), d.kopf?.length && 'Kopf ' + d.kopf.join('/')].filter(Boolean).join(', ');

/* ---------- Farben am Körper messen ---------- */
/** at(x, y) liefert [r, g, b] 0..1 an einem Körperpunkt-Ort oder null. k: Körperpunkte, m: Bildmaß je Meter. -> Farbproben je Körperteil */
export function probe(k, m, at) {
  const ok = i => k[i][2] > SURE, out = { oben: [], unten: [], kopf: [] }, add = (p, x, y) => { const c = at(x, y); if (c) out[p].push(lab(c)); };
  if (ok(5) && ok(6)) {
    const hp = ok(11) && ok(12), [a, b] = [k[5], k[6]], c = hp ? k[11] : [a[0], a[1] + .5 * m], d = hp ? k[12] : [b[0], b[1] + .5 * m];
    for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) { const u = .14 + i * .12, v = .16 + j * .11; add('oben', (a[0] * (1 - u) + b[0] * u) * (1 - v) + (c[0] * (1 - u) + d[0] * u) * v, (a[1] * (1 - u) + b[1] * u) * (1 - v) + (c[1] * (1 - u) + d[1] * u) * v); }
  }
  for (const [h, n, f] of [[11, 13, 15], [12, 14, 16]]) {
    if (ok(h) && ok(n)) for (let i = 3; i < 11; i++) for (const e of [-.03, 0, .03]) add('unten', k[h][0] + (k[n][0] - k[h][0]) * i / 10 + e * m, k[h][1] + (k[n][1] - k[h][1]) * i / 10);
    if (ok(n) && ok(f)) for (let i = 1; i < 7; i++) add('unten', k[n][0] + (k[f][0] - k[n][0]) * i / 10, k[n][1] + (k[f][1] - k[n][1]) * i / 10);
  }
  /* Haare oder Mütze: knapp über der Linie von Augen und Ohren */
  const F = [1, 2, 3, 4].filter(ok), G = F.length ? F : ok(0) ? [0] : [];
  if (G.length && F.length + ok(0) > 1) { let x = 0, y = 0; for (const i of G) { x += k[i][0] / G.length; y += k[i][1] / G.length; } if (!F.length) y -= .035 * m; for (const dx of [-.045, -.015, .015, .045]) for (const dy of [.065, .085, .105]) add('kopf', x + dx * m, y - dy * m); }
  return out;
}
/** Proben -> die ein bis zwei wichtigsten Farbnamen je Teil (für „Gegner scannen“) */
export function names(P) {
  const o = {};
  for (const p of ['oben', 'unten', 'kopf']) {
    if (P[p].length < 6) continue;
    const n = {}; for (const c of P[p]) { const q = nameOf(c); n[q] = (n[q] || 0) + 1 / P[p].length; }
    const L = Object.entries(n).sort((a, b) => b[1] - a[1]); o[p] = [L[0][0]]; if (L[1]?.[1] > .3) o[p].push(L[1][0]);
  }
  return o;
}
/* Im Alltag heißt auch dunkle oder helle Jeans einfach „blau“: benachbarte Namen zählen mit Abschlag */
const KIN = { schwarz: { dunkelblau: .8, grau: .5 }, grau: { schwarz: .6, weiß: .6 }, weiß: { grau: .6, beige: .7 }, beige: { braun: .7, weiß: .7 }, braun: { beige: .7, oliv: .6, orange: .5 }, rot: { orange: .6, rosa: .6 }, orange: { rot: .75, gelb: .6 }, gelb: { orange: .6, beige: .5 }, oliv: { grün: .8, braun: .6 }, grün: { oliv: .85, türkis: .6 }, türkis: { grün: .7, hellblau: .7 }, hellblau: { blau: .85, grau: .4 }, blau: { dunkelblau: .92, hellblau: .9 }, dunkelblau: { blau: .85, schwarz: .7 }, lila: { rosa: .6, blau: .4 }, rosa: { lila: .6, rot: .6 } };
export const fits = (p, name) => { let m = alike(p, name); for (const n in KIN[name]) m = Math.max(m, KIN[name][n] * alike(p, n)); return m; };
/** 0..1: wie gut passt eine Person zur Beschreibung. null, wenn nichts zu vergleichen ist */
export function match(P, d) {
  let s = 0, w = 0;
  for (const [p, g] of [['oben', 1], ['unten', .75], ['kopf', .4]]) {
    if (!d[p]?.length || P[p].length < 5) continue;
    const v = P[p].map(c => Math.max(...d[p].map(n => fits(c, n)))).sort((a, b) => b - a), n = Math.ceil(v.length * .7);
    s += g * v.slice(0, n).reduce((a, b) => a + b, 0) / n; w += g;      // die schlechtesten 30 % dürfen Aufdrucke, Falten oder Hintergrund sein
  }
  return w ? s / w : null;
}
