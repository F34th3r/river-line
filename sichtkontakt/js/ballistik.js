// Trefferberechnung ohne Grafik und ohne Kamera, damit man sie einzeln messen kann.
//
// Maße: Bildpunkte werden vorher durch die Brennweite geteilt. Ein Punkt [x, y] ist dann die Steigung eines Strahls
// aus der Kamera: 0,1 heißt „auf 10 Meter Entfernung 1 Meter neben der Mitte“. x nach rechts, y nach unten, Mitte = Fadenkreuz.
// Körperpunkte: [x, y, Sicherheit] in der Reihenfolge von MoveNet (0 Nase … 16 rechter Knöchel).

const RAD = Math.PI / 180, G = 9.81;
export const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const SURE = .25;                                            // ab hier gilt ein Körperpunkt als gesehen

/* ---------- Flug einer Kugel ---------- */
/** Flugzeit und Fallhöhe bis zur Entfernung d. Die Kugel wird durch die Luft langsamer: v(x) = v0 · e^(−k·x) */
export function flight(gun, d) {
  const t = gun.k > 1e-6 ? (Math.exp(gun.k * d) - 1) / (gun.k * gun.v) : d / gun.v;
  return { t, drop: G * t * t / 2, v: gun.v * Math.exp(-gun.k * d) };
}
/** Zufällige Abweichung innerhalb eines Kegels (halber Winkel in Grad), in der Mitte dichter */
export function spread(deg, rnd = Math.random) {
  const r = Math.tan(deg * RAD) * Math.sqrt(rnd()) * lerp(.55, 1, rnd()), a = rnd() * 2 * Math.PI;
  return [Math.cos(a) * r, Math.sin(a) * r];
}
/** Schaden nach Entfernung: bis far[0] voll, ab far[1] nur noch der Anteil far[2] */
export const fade = (gun, d) => lerp(1, gun.far[2], clamp((d - gun.far[0]) / (gun.far[1] - gun.far[0]), 0, 1));

/* ---------- Körper ---------- */
/* Körpermaße in Metern bei 1,75 m Größe: Abstand zweier Punkte, der sich beim Drehen nur verkürzen kann */
const BONES = [[5, 6, .36, 1], [11, 12, .22, .4], [5, 7, .29, .7], [6, 8, .29, .7], [7, 9, .26, .6], [8, 10, .26, .6], [11, 13, .43, .8], [12, 14, .43, .8], [13, 15, .42, .8], [14, 16, .42, .8]];
/** Bildmaß je Meter am Körper. Verkürzte Glieder ziehen den Wert nur nach unten, deshalb zählt das obere Ende. */
export function perMetre(k, height = 1.75) {
  const s = height / 1.75, L = [], ok = i => k[i][2] > SURE;
  if (ok(5) && ok(6) && ok(11) && ok(12)) L.push([len(mid(k[5], k[6]), mid(k[11], k[12])) / (.5 * s), 2]);
  for (const [a, b, m, w] of BONES) if (ok(a) && ok(b)) L.push([len(k[a], k[b]) / (m * s), w]);
  const eyes = ok(1) && ok(2) ? len(k[1], k[2]) / .066 : 0, ears = ok(3) && ok(4) ? len(k[3], k[4]) / .15 : 0;
  if (!L.length) return Math.max(eyes, ears);                       // nur das Gesicht schaut aus der Deckung
  L.sort((a, b) => b[0] - a[0]);
  let need = L.reduce((q, l) => q + l[1], 0) * .28, m = L[0][0];    // gewichtetes oberes Viertel, ein Ausreißer allein reicht nicht
  for (const [v, w] of L) { m = v; need -= w; if (need <= 0) break; }
  return m;
}
/** Trefferzonen als Kapseln: [Zone, Anfang, Ende, Radius in Metern]. Nur was die Kamera wirklich sieht, Deckung schützt. */
export function capsules(k, m) {
  const C = [], ok = i => k[i][2] > SURE, add = (z, a, b, r) => C.push([z, a, b, r]), limb = (z, a, b, r) => ok(a) && ok(b) && add(z, k[a], k[b], r);
  const face = [0, 1, 2, 3, 4].filter(ok), sh = ok(5) && ok(6) ? mid(k[5], k[6]) : null, hp = ok(11) && ok(12) ? mid(k[11], k[12]) : null;
  if (face.length) {
    let x = 0, y = 0; for (const i of face) { x += k[i][0]; y += k[i][1]; } x /= face.length; y /= face.length;
    if (ok(3) && ok(4)) x = (k[3][0] + k[4][0]) / 2;
    add('kopf', [x, y - .055 * m], [x, y + .025 * m], .1);
    if (sh) add('rumpf', [x + (sh[0] - x) * .6, y + (sh[1] - y) * .6], sh, .06);
  }
  if (sh) add('rumpf', k[5], k[6], .075);
  if (hp) add('rumpf', k[11], k[12], .1);
  if (sh && hp) { add('rumpf', sh, hp, .15); limb('rumpf', 5, 11, .065); limb('rumpf', 6, 12, .065); } else if (sh) add('rumpf', sh, [sh[0], sh[1] + .2 * m], .14);
  limb('arm', 5, 7, .06); limb('arm', 6, 8, .06); limb('arm', 7, 9, .055); limb('arm', 8, 10, .055);
  limb('bein', 11, 13, .095); limb('bein', 12, 14, .095); limb('bein', 13, 15, .07); limb('bein', 14, 16, .07);
  for (const i of [15, 16]) if (ok(i)) add('bein', k[i], [k[i][0], k[i][1] + .05 * m], .075);
  return C;
}
/** Abstand eines Punktes zur Achse einer Kapsel */
export function off(p, a, b) {
  const x = b[0] - a[0], y = b[1] - a[1], q = x * x + y * y, t = q ? clamp(((p[0] - a[0]) * x + (p[1] - a[1]) * y) / q, 0, 1) : 0;
  return Math.hypot(p[0] - a[0] - x * t, p[1] - a[1] - y * t);
}
/** Welche Zone liegt am Punkt p? gap < 0 heißt im Körper, sonst Meter daneben */
export function zoneAt(p, C, m) {
  let best = { gap: 1e9, zone: '' }, head = 1e9;
  for (const [z, a, b, r] of C) { const g = off(p, a, b) / m - r; if (z === 'kopf') head = Math.min(head, g); if (g < best.gap) best = { gap: g, zone: z }; }
  if (head < -.005) return { gap: head, zone: 'kopf' };             // der Kopf hat Vorrang vor dem Hals dahinter
  return best;
}

/* ---------- Schuss auswerten ---------- */
/** Hätte die Kugel getroffen?
 *  dir: Flugrichtung ab Fadenkreuz (Streuung), body: {k, m, C, v: [vx, vy] Bewegung im Bild je Sekunde}, assist in Metern */
export function judge(gun, dir, body, assist = .03) {
  const d = 1 / Math.max(body.m, 1e-4), f = flight(gun, d), lead = [body.v[0] * f.t, body.v[1] * f.t];
  /* Wo ist die Kugel, wenn sie beim Gegner ankommt, und wo ist der Gegner dann? */
  const p = [dir[0] - lead[0], dir[1] + f.drop / d - lead[1]], z = zoneAt(p, body.C, body.m), hit = z.gap <= assist + .006;
  const part = z.zone === 'kopf' ? gun.head : z.zone === 'rumpf' ? 1 : gun.limb, dmg = hit ? gun.dmg * part * fade(gun, d) : 0;
  return { hit, zone: z.zone, gap: z.gap, d, t: f.t, drop: f.drop, lead: Math.hypot(...lead) * d, dmg, at: p };
}
/** Gegenstand: Kasten mit abgerundeten Ecken, box {x, y, w, h} mit Mitte und Größe, size = echte Größe der langen Seite in Metern */
export function judgeThing(gun, dir, box, size) {
  const d = clamp(size / Math.max(box.w, box.h, 1e-4), .2, 60), f = flight(gun, d), p = [dir[0], dir[1] + f.drop / d];
  const qx = Math.abs(p[0] - box.x) / (box.w / 2), qy = Math.abs(p[1] - box.y) / (box.h / 2), q = (qx ** 3 + qy ** 3) ** (1 / 3), hit = q < .97;
  return { hit, zone: 'ding', gap: (q - 1) * Math.min(box.w, box.h) / 2 * d, core: q < .4, d, t: f.t, drop: f.drop, lead: 0, dmg: hit ? gun.dmg * (q < .4 ? 1.4 : 1) * fade(gun, d) : 0, at: p };
}
/** Mehrere Kugeln eines Schusses zusammenzählen */
export function total(list) {
  const H = list.filter(r => r.hit), n = {}; let dmg = 0;
  for (const r of H) { dmg += r.dmg; n[r.zone] = (n[r.zone] || 0) + r.dmg; }
  const zone = Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
  return { hits: H.length, dmg: Math.round(dmg), zone, best: H.find(r => r.zone === zone) ?? list.reduce((a, b) => (b.gap < a.gap ? b : a), list[0]) };
}
