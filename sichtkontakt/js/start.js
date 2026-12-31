// Einstieg: verbindet Kamera, Erkennung, Bühne, Spielmodi und Bildschirme.
import { Cam } from './kamera.js';
import { Pan } from './schwenk.js';
import { Eyes } from './sehen.js';
import { Stage } from './buehne.js';
import { Game } from './spiel.js';
import { Duel } from './duell.js';
import { Practice } from './ueben.js';
import * as P from './seiten.js';
import * as A from './anzeige.js';
import * as T from './ton.js';
import { set, save } from './speicher.js';
import { read, known, names } from './aussehen.js';
import { inClaude, cleanCode, codeOk } from './verbindung.js';
import { capsules } from './ballistik.js';
import { room } from './demo.js';
import { learn, recall, names as ownNames } from './lernen.js';

const $ = A.$, cam = new Cam($('cam')), pan = new Pan(), eyes = new Eyes(cam, pan), stage = new Stage($('buehne'), cam, pan), game = new Game({ cam, pan, eyes, stage });
let duel = null, mode = null, where = 'titel', lock = null, connectPage = null, demo = false;
const practice = new Practice(game, { end: r => { hud(false); P.practiceEnd(r, { nochmal: () => runPractice(set.words, set.practice), ziele: goPractice, ende: home }); } });

/* ---------- Kamera ---------- */
cam.onframe = t => {
  const skip = []; for (const p of eyes.persons) if (eyes.fresh(p, 700, t)) { const k = eyes.nowK(p, t).filter(q => q[2] > .2); if (!k.length) continue; let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const [x, y] of k) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } const a = cam.uv(x0 - .1 * p.m, y0 - .15 * p.m), b = cam.uv(x1 + .1 * p.m, y1 + .08 * p.m); skip.push({ x0: a[0], y0: a[1], x1: b[0], y1: b[1] }); }
  pan.update(cam.img, cam.w, cam.h, t, skip); if (where === 'verbinden' || where === 'scannen') readQr(t);
};
async function openCam(next) {
  T.unlock(); if (cam.on && (cam.demo || cam.stream)) return next();
  try { sessionStorage.setItem('weiter', JSON.stringify([next.name, Date.now()])); } catch { /* ohne */ }
  try { await cam.start(); demo = false; try { sessionStorage.removeItem('weiter'); } catch { /* ohne */ } document.body.classList.remove('titel'); stage.holes = []; eyes.start(); wake(); next(); }
  catch (e) { console.warn('Kamera', e.name, e.message); P.noCam(e.name, { zurueck: home, nochmal: () => openCam(next), demo: () => { startDemo(); next(); } }); where = 'keine'; }
}
function startDemo() { const c = $('malen'); c.hidden = false; demo = true; const d = room(c); cam.fake(c, d.draw); demo = d; document.body.classList.remove('titel'); stage.holes = []; eyes.start(); A.note('Beispielraum ohne Kamera', 2500); }
async function wake() { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* nicht überall */ } }
document.addEventListener('visibilitychange', () => { if (!document.hidden && cam.on) wake(); if (document.hidden) game.release(); });

addEventListener('grafikweg', () => { A.note('Das Handy hat die Grafik angehalten. Die App startet neu …', 4000); setTimeout(() => location.reload(), 1500); });

/* ---------- Netze ---------- */
const need = { duell: ['pose', 'fein'], ueben: ['obj', 'pose', 'fein'] }; let want = [];
const loadNets = async k => { want = need[k]; for (const n of want) try { const net = await eyes.load(n); if (n === 'obj') recall(net); } catch { A.note('Die Erkennung konnte nicht geladen werden. Prüfe die Internetverbindung.', 5000); break; } };
const progress = () => (want.length ? want.reduce((s, n) => s + (eyes.net[n] ? 1 : Math.min(.96, eyes.part[n] * .96)), 0) / want.length : 0), loaded = k => (k === 'duell' ? !!eyes.net.pose : !!eyes.net.obj);

/* ---------- Titel ---------- */
function home() {
  duel?.close(); duel = null; practice.close(); game.stop(); mode = null; hud(false); where = 'titel'; stage.lower = 0; stage.cancel(); document.body.classList.remove('tot'); A.big(''); A.danger(0); eyes.want.person = false; eyes.want.look = null; eyes.want.all = false; eyes.want.things = []; connectPage = null; teachTick = null;
  if (cam.on) { cam.stop(); eyes.stop(); $('malen').hidden = true; cam.demo = null; try { lock?.release(); } catch { /* egal */ } } pan.pos = [0, 0]; pan.hist = []; pan.key = null; stage.holes = []; stage.bits = [];
  P.title({ duell: () => openCam(goDuel), ueben: () => openCam(goPractice), mehr: () => openSettings(home) });
}
function openSettings(back) { T.unlock(); document.body.classList.remove('titel'); P.settings({ zurueck: back, apply }); }
function apply() {
  document.body.classList.toggle('links', set.left); stage.left = set.left; stage.shake = set.shake; stage.flashes = set.flashes; T.setVolume(set.volume); T.setVoice(set.voice); cam.fov = set.fov; eyes.want.strict = set.strict; $('mess').hidden = !set.stats;
  const d = { spar: 1, auto: 1.6, hoch: 2 }[set.quality] ?? 1.6; if (stage.dpr !== d) { stage.dpr = d; stage.resize(); }
}

/* ---------- Duell ---------- */
function goDuel() { where = 'beschreiben'; loadNets('duell'); duel ??= new Duel(game, { end: (k, x) => ended(k, x), count: startRound, fight: () => {} }); const c = cleanCode(location.hash); if (codeOk(c) && !duel.code) duel.code = c; describe(); }
function describe(found) { where = 'beschreiben'; eyes.want.person = true; eyes.want.things = []; P.describe({ zurueck: home, lesen: scan, weiter: () => connect() }, found); }
function scan() {
  where = 'lesen'; eyes.want.person = true; eyes.want.look = known(read(set.look)) ? read(set.look) : null; eyes.want.height = set.height; stage.lower = 1; hud(false); const seen = [];
  const best = () => { const t = performance.now(); let b = null, bd = .5; for (const p of eyes.persons) { if (!eyes.fresh(p, 600, t) || !p.P) continue; const f = eyes.off, d = Math.abs(p.c[0] + f[0]) + Math.abs(p.c[1] + f[1]) * .5; if (d < bd) { bd = d; b = p; } } return b; };
  P.scan({ zurueck: () => { stage.lower = 0; describe(); }, ab: () => { const b = best(); if (!b) return; const P_ = { oben: [], unten: [], kopf: [] }; for (const s of seen.filter(s => s.id === b.id).slice(-8)) for (const k in P_) P_[k].push(...s.P[k]); const n = names(P_.oben.length ? P_ : b.P); T.play('da'); stage.lower = 0; describe(n); } }, () => { const b = best(); if (b && seen.at(-1)?.P !== b.P) { seen.push({ id: b.id, P: b.P }); if (seen.length > 40) seen.shift(); } const n = b ? names(b.P) : {}; return { ok: !!b && !!(n.oben || n.unten), text: !eyes.net.pose ? `Erkennung lädt, ${Math.round(progress() * 100)} %` : b ? `Ich sehe: ${P.say({ oben: n.oben, unten: n.unten, kopf: n.kopf }) || 'eine Person'}` : 'Halte die Kamera so, dass dein Gegner ganz im Bild ist.' }; });
}
function connect(code = '') { where = 'verbinden'; stage.lower = 0; Object.assign(eyes.want, { look: read(set.look), height: set.height, person: true, strict: set.strict }); duel.phase = duel.phase === 'aus' ? 'warten' : duel.phase; connectPage = P.connect({ zurueck: () => describe(), scannen: () => { where = 'scannen'; stage.lower = 1; P.scanCode({ zurueck: () => connect() }); }, bereit: () => duel.setReady(), progress, loaded: () => loaded('duell') }, duel, typeof code === 'string' ? code : ''); }
function startRound() { where = 'kampf'; mode = duel; Object.assign(eyes.want, { look: read(set.look), height: set.height, person: true, things: [], strict: set.strict }); P.clear(); document.body.classList.remove('tot'); stage.lower = 0; hud(true, 'duell'); game.on = false; game.reset(); }
function ended(kind) { document.body.classList.toggle('tot', kind === 'tod'); hud(false); A.big(''); where = 'ergebnis'; P.result(kind, duel, { nochmal: () => { duel.setReady(); }, ende: home }); }
/* QR-Code des anderen Handys mit der laufenden Kamera lesen */
let qrT = 0, jsQ = null; const qc = document.createElement('canvas');
async function readQr(t) {
  if (t - qrT < 420 || duel?.rival) return; qrT = t; try {
    if (!jsQ) { jsQ = 'lädt'; await new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../vendor/jsqr.js', import.meta.url).href; s.onload = ok; s.onerror = no; document.head.append(s); }); jsQ = window.jsQR; } if (typeof jsQ !== 'function') return;
    const q = Math.min(cam.w, cam.h) * .94, S = 560; if (qc.width !== S) qc.width = qc.height = S; const x = qc.getContext('2d', { willReadFrequently: true }); x.drawImage(cam.img, (cam.w - q) / 2, (cam.h - q) / 2, q, q, 0, 0, S, S); const d = x.getImageData(0, 0, S, S), r = jsQ(d.data, d.width, d.height, { inversionAttempts: 'dontInvert' }), m = r?.data.match(/#duell-([a-z0-9]{5})$/); if (m && where === 'verbinden') connectPage?.scanned(m[1]); else if (m && where === 'scannen') { T.play('da'); connect(m[1]); }
  } catch (e) { console.warn('QR', e); }
}

/* ---------- Üben ---------- */
function goPractice() { where = 'ueben'; loadNets('ueben'); hud(false); practice.close(); eyes.want.person = false; P.practice({ zurueck: home, los: runPractice, lernen: teach, progress, loaded: () => loaded('ueben') }, eyes); }
function runPractice(words, kind) { P.clear(); where = 'lauf'; mode = practice; document.body.classList.remove('tot'); game.on = false; game.reset(); hud(true, 'ueben'); practice.open(words, kind); }
function teach(word) { where = 'lernen'; stage.lower = 1; eyes.want.all = false; learn({ word, eyes, cam, show: P.show, onframe: f => { teachTick = f; }, done: ok => { stage.lower = 0; if (ok) { save({ words: [...set.words.filter(w => w.toLowerCase() !== word.toLowerCase()), word].slice(-6) }); A.note(`${word} ist gelernt.`); } goPractice(); } }); }
let teachTick = null;

/* ---------- Anzeige und Bedienung ---------- */
function hud(on, kind) { A.arrow(); $('hud').hidden = !on; $('kreuz').hidden = !on; if (on) { A.top(kind); game.show(); } A.tagsEnd(); }
const hold = (id, down, up) => { const b = $(id); let pid = null; const end = e => { if (pid === null || (e.pointerId !== undefined && e.pointerId !== pid)) return; pid = null; b.classList.remove('druck'); up?.(); }; b.addEventListener('pointerdown', e => { if (pid !== null) return; e.preventDefault(); pid = e.pointerId; try { b.setPointerCapture(pid); } catch { /* egal */ } b.classList.add('druck'); T.unlock(); down(); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, end); addEventListener('blur', () => end({})); };
hold('feuer', () => game.press(), () => game.up()); hold('ziel', () => game.aim()); hold('laden', () => game.reload()); hold('kit', () => game.heal());
$('pause').addEventListener('click', () => { if (!mode || mode.phase === 'zaehlen' && mode === practice) return; const k = mode === duel ? 'duell' : 'ueben', back = () => { P.clear(); hud(true, k); game.on = k === 'duell' ? duel.phase === 'kampf' : practice.phase === 'lauf'; if (k === 'ueben' && stopped) { practice.end += performance.now() - stopped; stopped = 0; } }; if (k === 'ueben') { game.on = false; stopped = performance.now(); } game.release(); P.pause(k, { weiter: back, mehr: () => openSettings(() => { P.clear(); back(); }), ende: () => (k === 'ueben' && game.stats.shots ? (game.on = true, stopped = 0, practice.finish()) : home()) }); }); let stopped = 0;
addEventListener('keydown', e => { if (e.repeat || /INPUT|TEXTAREA/.test(e.target.tagName)) return; const k = e.key.toLowerCase(); if (k === ' ') { e.preventDefault(); game.press(); } else if (k === 'r') game.reload(); else if (k === 'f') game.aim(); else if (k === 'h') game.heal(); else if ('1234'.includes(k)) game.pick(['falke', 'rums', 'fernblick', 'spatz'][k - 1]); else if (k === 'escape' && mode) $('pause').click(); });
addEventListener('keyup', e => { if (e.key === ' ') game.up(); });
stage.cv.style.pointerEvents = 'none'; $('welt').addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && game.on) { if (e.button === 2) game.aim(); else game.press(); } }); addEventListener('pointerup', e => { if (e.pointerType === 'mouse') game.up(); }); addEventListener('contextmenu', e => e.preventDefault());
for (const n of ['gesturestart', 'dblclick']) addEventListener(n, e => e.preventDefault(), { passive: false }); document.addEventListener('touchmove', e => { if (!e.target.closest?.('.seite,input')) e.preventDefault(); }, { passive: false });
/* Das iPhone lässt die Seite nach dem Tippen manchmal verschoben stehen */
addEventListener('focusout', () => setTimeout(() => scrollTo(0, 0), 60));
const fit = () => { cam.W = innerWidth; cam.H = innerHeight; stage.resize(); }; addEventListener('resize', fit); addEventListener('orientationchange', () => setTimeout(fit, 250));

/* ---------- Bild für Bild ---------- */
let last = performance.now(), fps = 60, slow = 0, attract = 2, shots = 0;
function frame(t) {
  requestAnimationFrame(frame); const raw = (t - last) / 1000; last = t; if (raw <= 0) return; const dt = Math.min(raw, .1); fps += (1 / raw - fps) * .06; if (!stage.guns) return;
  if (set.quality === 'auto' && raw < .4) { slow = fps < 40 ? slow + dt : Math.max(0, slow - dt); if (slow > 5 && stage.dpr > 1) { stage.dpr = Math.max(1, stage.dpr - .3); stage.resize(); slow = 0; } }
  stage.left = set.left && where !== 'titel'; if (where === 'titel') title(dt); if (demo?.tick) demo.tick(dt);
  game.step(dt); cam.zoom = stage.zoomNow; stage.draw(dt); const k = stage.kick ?? [0, 0, 0]; $('welt').style.transform = `translate(${k[0].toFixed(2)}px,${k[1].toFixed(2)}px) rotate(${k[2].toFixed(4)}rad) scale(${(cam.zoom * (1 + Math.min(.05, stage.trauma ** 2 * .05))).toFixed(4)})`; $('rohr').hidden = !stage.scoped || !game.on;
  if (mode && !$('hud').hidden) mode.frame(); else if (where === 'lesen') scanTags(); else if (where === 'lernen') teachTick?.(); if (set.bones && where !== 'titel') bones(); A.tagsEnd();
  if (set.stats && !(stage.t * 4 % 1 > .1)) A.text($('mess'), `Bild ${fps.toFixed(0)}/s, Schärfe ${stage.dpr.toFixed(1)}\nKörper ${eyes.hz.p.toFixed(0)}/s, ${eyes.ms.p.toFixed(0)} ms\nDinge ${eyes.hz.o.toFixed(0)}/s, ${eyes.ms.o.toFixed(0)} ms\nKamera ${cam.w}×${cam.h}`);
}
function scanTags() { const t = performance.now(), f = eyes.off; for (const p of eyes.persons) { if (!eyes.fresh(p, 500, t) || !p.k) continue; const c = cam.at(p.c[0] + f[0], p.c[1] + f[1] - .55 * p.m), k = eyes.nowK(p, t).filter(q => q[2] > .2); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const [x, y] of k) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } const a = cam.at(x0 - .08 * p.m, y0 - .16 * p.m), b = cam.at(x1 + .08 * p.m, y1 + .06 * p.m); A.tag('s' + p.id, { x: c[0], y: -99, name: '', hp: 0, box: [a[0], a[1], b[0] - a[0], b[1] - a[1]], color: p.mine ? 'var(--fire)' : 'var(--shield)' }); } }
/* erkannte Trefferzonen als feine Linien */
function bones() { const t = performance.now(), B = stage.world, u = cam.px, f = eyes.off; for (const p of eyes.persons) { if (!eyes.fresh(p, 500, t)) continue; const k = eyes.nowK(p, t), c = p.mine || !eyes.want.look ? [.55, .8, .97] : [.9, .9, .9]; for (const [, a, b, r] of capsules(k, p.m)) { const A_ = cam.at(...a), D = cam.at(...b), l = Math.hypot(D[0] - A_[0], D[1] - A_[1]); B.add(11, (A_[0] + D[0]) / 2, (A_[1] + D[1]) / 2, (l + r * 2 * p.m * u) * 1.36, r * 2 * p.m * u * 1.36, Math.atan2(D[1] - A_[1], D[0] - A_[0]), ...c, .16); } } }
/* Titel: Die Waffe schießt auf die Zielscheibe hinter dem Schriftzug */
function title(dt) { if ($('ui').firstChild?.id !== 's-titel') return; attract -= dt; if (attract > 0) return; const id = stage.id; if (shots > 0) { shots--; const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * .16 * (id === 'fernblick' ? .3 : 1), u = Math.min(cam.W * .86, cam.H * .58) / 2 / cam.px, d = [Math.cos(a) * r * 3.2 * u, Math.sin(a) * r * 3.2 * u], q = Math.hypot(...d) / u, w = q < .42 && q > .23 || q > .61 && q < .8; stage.fire(); stage.tracer(d[0], d[1], 8); setTimeout(() => stage.impact(d[0], d[1], q < .085 ? [1, .42, .17] : w ? [.36, .66, .87] : [.95, .94, .9], 1.1), 60); T.play(id, { gain: .25 }); attract = { falke: .14, rums: 1.1, fernblick: 1.5, spatz: .34 }[id]; if (!shots) attract = 1.7; } else { const L = ['falke', 'rums', 'fernblick', 'spatz'], n = L[(L.indexOf(id) + 1) % 4]; if (title.n++ % 2) { stage.select(n); attract = 1; } shots = { falke: 6, rums: 2, fernblick: 1, spatz: 4 }[title.n % 2 ? n : id]; } }
title.n = 0;

ownNames(); apply(); fit(); home(); requestAnimationFrame(frame);
stage.load().then(() => { A.guns(stage.icons(), id => game.pick(id)); stage.select(set.gun, true); fit(); window.__bereit = true; try { const [n, t] = JSON.parse(sessionStorage.getItem('weiter') || '[]'); sessionStorage.removeItem('weiter'); if (n && Date.now() - t < 45000 && inClaude) openCam(n === 'goDuel' ? goDuel : goPractice); else if (codeOk(cleanCode(location.hash)) && /duell-/.test(location.hash)) A.note('Du wurdest zu einem Duell eingeladen. Tippe auf „Duell“.', 6000); } catch { /* ohne */ } }).catch(e => { console.error(e); A.note('Die Waffen konnten nicht geladen werden. Lade die Seite neu.', 8000); });
if (!inClaude && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register(new URL('../sw.js', import.meta.url)).catch(() => {});
export const __ = { cam, pan, eyes, stage, game, practice, set, get duel() { return duel; }, get where() { return where; }, home, goDuel, goPractice, startDemo }; if (window.__test) window.__ = __;
