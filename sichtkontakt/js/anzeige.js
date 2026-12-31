// Alles, was als Text und Balken über dem Bild liegt.
import { FULL, LIFE, SHIELD, GUNS } from './config.js';
export const $ = id => document.getElementById(id);
export const el = (tag, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
export const text = (e, s) => { if (e._s !== s) { e._s = s; e.textContent = s; } };
export const de = (n, d = 1) => Number(n).toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const bar = (e, v, low) => { const s = Math.max(0, Math.min(1, v)).toFixed(3); if (e._v !== s) { e._v = s; e.style.setProperty('--v', s); } if (low !== undefined) e.classList.toggle('knapp', low); };
export const split = hp => ({ shield: Math.max(0, Math.min(SHIELD, hp - LIFE)), life: Math.max(0, Math.min(LIFE, hp)) });

const N = {}; for (const id of ['hud', 'kreuz', 'xtreff', 'marken', 'zahlen', 'gegner', 'gname', 'gsicht', 'aufgabe', 'amini', 'awort', 'azeit', 'stand2', 'melde', 'nschild', 'nleben', 'mjetzt', 'mvoll', 'mring', 'muni', 'nkit', 'kit', 'gross', 'hinweis', 'rot', 'mess', 'waffen', 'laden', 'ziel', 'pfeil', 'gfarben']) N[id] = $(id);
const B = { gs: N.gegner.querySelector('.schild'), gl: N.gegner.querySelector('.leben'), is: document.querySelector('#ich .schild'), il: document.querySelector('#ich .leben') };
export const ui = N;

export function mine(hp) { const { shield, life } = split(hp); bar(B.is, shield / SHIELD); bar(B.il, life / LIFE, life <= 30); text(N.nschild, String(Math.round(shield))); text(N.nleben, String(Math.ceil(life))); }
export function theirs(hp, name, seen, dist, away) { const { shield, life } = split(hp); bar(B.gs, shield / SHIELD); bar(B.gl, life / LIFE, life <= 30); text(N.gname, name); text(N.gsicht, away ? 'keine Verbindung' : seen ? `im Blick, ${de(dist)} m` : 'nicht zu sehen'); N.gegner.classList.toggle('da', !!seen); }
export function ammo(n, max, left = false) { text(N.mjetzt, String(n)); text(N.mvoll, '/' + max); N.muni.classList.toggle('leer', n <= Math.max(1, max * .2)); const s = `${(n / max * 100).toFixed(1)} 200`; if (N.mring._d !== s) { N.mring._d = s; N.mring.setAttribute('stroke-dasharray', s); } }
export function guns(icons, onPick) { N.waffen.replaceChildren(...GUNS.map((g, i) => { const b = el('button'); b.dataset.g = g.id; b.setAttribute('aria-label', `${g.name}, ${g.kind}`); b.style.setProperty('--bild', `url(${icons[g.id]})`); b.addEventListener('pointerdown', e => { e.preventDefault(); onPick(g.id); }); return b; })); }
export function picked(id) { for (const b of N.waffen.children) { const on = b.dataset.g === id; b.classList.toggle('an', on); b.setAttribute('aria-pressed', on); } }
let gapNow = 0; export function cross(px, cls) { px = Math.round(px * 2) / 2; if (px !== gapNow) { gapNow = px; N.kreuz.style.setProperty('--s', px + 'px'); } if (N.kreuz.className !== cls) N.kreuz.className = cls; }

/* Trefferzeichen und Schadenszahlen */
export function mark(kind) { const k = N.xtreff; k.setAttribute('class', kind); k.getAnimations().forEach(a => a.cancel()); const big = kind === 'kopf' || kind === 'aus'; k.animate([{ opacity: 1, transform: `scale(${big ? 1.9 : 1.35}) rotate(${big ? 12 : 0}deg)` }, { opacity: 1, transform: 'scale(1)', offset: .35 }, { opacity: 0, transform: 'scale(.92)' }], { duration: big ? 420 : 260, easing: 'cubic-bezier(.2,.9,.3,1)' }); }
const pool = Array.from({ length: 14 }, () => { const e = el('div', 'zahl'); N.zahlen.append(e); return e; }); let pi = 0;
export function number(x, y, s, kind = '') { const e = pool[pi++ % pool.length]; e.className = 'zahl ' + kind; e.textContent = s; const dx = (pi & 1 ? 1 : -1) * (20 + Math.random() * 38), big = kind === 'kopf' ? 1.35 : 1; e.getAnimations().forEach(a => a.cancel()); e.animate([{ opacity: 0, transform: `translate(${x}px,${y}px) translate(-50%,-50%) scale(.4)` }, { opacity: 1, transform: `translate(${x + dx * .4}px,${y - 34}px) translate(-50%,-50%) scale(${1.25 * big})`, offset: .14 }, { opacity: 1, transform: `translate(${x + dx * .7}px,${y - 56}px) translate(-50%,-50%) scale(1)`, offset: .5 }, { opacity: 0, transform: `translate(${x + dx}px,${y - 92}px) translate(-50%,-50%) scale(.9)` }], { duration: 900, easing: 'ease-out' }); }
/* immer nur eine Meldung zur Zeit */
export function say(s, ms = 1100) { const e = N.melde; e.textContent = s; e.getAnimations().forEach(a => a.cancel()); e.animate([{ opacity: 0, transform: 'translateX(-50%) scale(.7)' }, { opacity: 1, transform: 'translateX(-50%) scale(1.08)', offset: .1 }, { opacity: 1, transform: 'translateX(-50%) scale(1)', offset: .2 }, { opacity: 1, transform: 'translateX(-50%)', offset: .82 }, { opacity: 0, transform: 'translateX(-50%) translateY(-8px)' }], { duration: ms }); }
export function big(s, small = '', ms = 900) {
  const e = N.gross; e.replaceChildren(); if (!s) return; e.style.setProperty('--n', Math.max(1, s.length)); const box = el('div'), b = el('div'); if (small) { const q = el('small'); q.textContent = small; box.append(q); } b.textContent = s; box.append(b); e.append(box);
  box.animate([{ transform: 'scale(1.7)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: .16 }, { transform: 'scale(1)', opacity: 1, offset: .75 }, { transform: 'scale(.9)', opacity: 0 }], { duration: ms, fill: 'forwards' });
}
let tt = 0; export function note(s, ms = 2600) { const e = N.hinweis; e.textContent = s; e.classList.add('an'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('an'), ms); }
export function flash(kind = 'rot', a = 1) { const e = N.rot; e.classList.toggle('heil', kind === 'heil'); e.getAnimations().forEach(q => q.cancel()); e.animate([{ opacity: a }, { opacity: 0 }], { duration: kind === 'heil' ? 700 : 480, easing: 'ease-out' }); }
export function danger(v) { N.rot.style.opacity = v.toFixed(2); }

/* Marken über Zielen: Name, Balken und Eckwinkel, sie wandern mit */
const tags = new Map();
export function tag(id, o) {
  let t = tags.get(id); if (!t) { t = { m: el('div', 'marke', '<span></span><small></small><div class="balken schild"><i></i></div><div class="balken leben"><i></i></div>'), e: el('div', 'ecken') }; [t.name, t.sub, t.s, t.l] = t.m.children; N.marken.append(t.e, t.m); tags.set(id, t); }
  t.on = true; const { shield, life } = split(o.hp); text(t.name, o.name); text(t.sub, o.sub ?? ''); bar(t.s, shield / SHIELD); bar(t.l, o.full ? o.hp / o.full : life / LIFE, (o.full ? o.hp / o.full : life / LIFE) <= .3); t.s.hidden = !!o.full;
  t.m.style.transform = `translate(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px)`; t.m.style.opacity = o.a ?? 1;
  if (o.box) { const [x, y, w, h] = o.box; t.e.hidden = false; t.e.style.cssText = `width:${w.toFixed(1)}px;height:${h.toFixed(1)}px;transform:translate(${x.toFixed(1)}px,${y.toFixed(1)}px);opacity:${o.a ?? 1};--c:${o.color ?? 'var(--shield)'}`; } else t.e.hidden = true;
}
export function tagsEnd() { for (const [id, t] of tags) { if (!t.on) { t.m.remove(); t.e.remove(); tags.delete(id); } t.on = false; } }
/** Pfeil am Bildrand: dort war das Ziel zuletzt. x, y in Bildschirmpunkten, liegt es im Bild, verschwindet er */
export function arrow(x, y, W, H) {
  const out = x !== undefined && (x < 10 || x > W - 10 || y < 60 || y > H - 40); if (N.pfeil._o !== out) { N.pfeil._o = out; N.pfeil.toggleAttribute('hidden', !out); } if (!out) return;
  const a = Math.atan2(y - H / 2, x - W / 2), tall = H > W, px = Math.max(34, Math.min(W - 34, x)), py = Math.max(tall ? 150 : 96, Math.min(H - (tall ? 300 : 150), y)); N.pfeil.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px) rotate(${a.toFixed(3)}rad)`;
}
/** gesuchte Kleidung als kleine Farbfelder neben dem Namen */
export function colors(list) { const s = list.join(); if (N.gfarben._s === s) return; N.gfarben._s = s; N.gfarben.replaceChildren(...list.map(c => { const u = document.createElement('u'); u.style.background = c; return u; })); }
/** Auftrag in der Mitte oben (Üben) oder Gegnerleiste (Duell) */
export function top(kind) { N.gegner.hidden = kind !== 'duell'; N.aufgabe.hidden = kind !== 'ueben'; N.hud.classList.toggle('ueben', kind === 'ueben'); }
export const full = FULL;
