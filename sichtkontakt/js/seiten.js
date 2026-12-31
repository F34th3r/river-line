// Alle Bildschirme außerhalb des Kampfes.
import { $, el, de, note } from './anzeige.js';
import { set, save } from './speicher.js';
import { read, known, say, PAINT, names } from './aussehen.js';
import { find, thing, hints } from './dinge.js';
import { inClaude, newCode, cleanCode, codeOk, lobby } from './verbindung.js';
import { table } from './duell.js';
import * as T from './ton.js';
import { setVolume, setVoice } from './ton.js';

const UI = $('ui'), APP = document.querySelector('meta[name="app-url"]')?.content || '';
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const X = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>', BACK = '<svg viewBox="0 0 24 24"><path d="M14.500 5 7.500 12l7 7"/></svg>', CAM = '<svg viewBox="0 0 24 24"><path d="M4 7.500h3.500L9 5h6l1.500 2.500H20a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8.500a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.500"/></svg>', GEAR = '<svg viewBox="0 0 24 24"><path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5"/></svg>';
let off = null;                                                      // räumt die vorige Seite auf
/** Seite zeigen. acts: {name: Funktion} für Knöpfe mit data-a */
export function show(html, cls = '', acts = {}, bye = null) {
  off?.(); off = bye; const p = el('div', 'seite ' + cls, html); UI.replaceChildren(p); p.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; T.play('tipp', { gain: .6 }); acts[b.dataset.a]?.(b, e); });
  return p;
}
export function clear() { off?.(); off = null; UI.replaceChildren(); }
const head = (t, back = true) => `<div class="kopfz">${back ? `<button class="rund klein" data-a="zurueck" aria-label="Zurück">${BACK}</button>` : ''}<h2>${t}</h2></div>`;

export function title(on) {
  document.body.classList.add('titel');
  return show(`<div><h1><span>Sicht</span><span>kontakt</span></h1><p>Deine Kamera ist das Spielfeld. Wer dich sieht, kann dich treffen.</p></div>
   <div class="fuss auf"><button class="knopf h" data-a="duell">Duell</button><button class="knopf" data-a="ueben">Üben</button><button class="knopf d" data-a="mehr">${GEAR}Einstellungen</button></div>`, '', on, null).id = 's-titel';
}
export function noCam(why, on) {
  const app = inClaude && why === 'NotAllowedError'; document.body.classList.remove('titel');
  show(`${head('Keine Kamera')}<p>${why === 'NotFoundError' ? 'An diesem Gerät ist keine Kamera zu finden.' : app ? 'Hier ist die Kamera nicht freigegeben. In der Claude-App geht das gar nicht: Öffne den Link in Safari oder Chrome und melde dich dort bei Claude an. Falls du „Nicht erlauben“ getippt hast, kannst du es im Berechtigungs-Menü des Artefakts wieder erlauben.' : why === 'NotReadableError' || why === 'AbortError' ? 'Die Kamera wird gerade von einer anderen App benutzt. Schließ sie und versuche es noch einmal.' : 'Der Browser hat die Kamera nicht freigegeben. Erlaube sie in den Website-Einstellungen und versuche es noch einmal.'}</p>
   ${APP && inClaude ? `<label class="f" for="adr">Link zum Kopieren</label><div class="feld"><input type="text" id="adr" readonly value="${esc(APP)}"><button class="knopf" data-a="kopie" aria-label="Link kopieren"><svg viewBox="0 0 24 24"><path d="M9 9h11v11H9zM5 15H4V4h11v1"/></svg></button></div>` : ''}<div class="fuss"><button class="knopf h" data-a="nochmal">Erneut versuchen</button><button class="knopf d" data-a="demo">Ohne Kamera ansehen</button></div>`, 'zu', { ...on, kopie: () => { const a = $('adr'); a.focus(); a.select(); navigator.clipboard?.writeText(APP).then(() => note('Link kopiert.'), () => note('Halte den Link gedrückt, um ihn zu kopieren.')); } });
}

/* ---------- Gegner beschreiben ---------- */
const DOLL = '<path data-t="unten" d="M35 128h42l5 88a7 7 0 0 1-7 7h-9a6 6 0 0 1-6-6l-4-58-4 58a6 6 0 0 1-6 6h-9a7 7 0 0 1-7-7z"/><path data-t="oben" d="M44 56h24c12 1 20 6 23 18l9 42a7 7 0 0 1-13 4l-9-30-1 40H35l-1-40-9 30a7 7 0 0 1-13-4l9-42c3-12 11-17 23-18z"/><path d="M42 27a14 17 0 0 0 28 0z" fill="#e9c6a3"/><path data-t="kopf" d="M38 30c-3-17 6-26 18-26s21 9 18 26c-3-5-5-8-6-11-8 2-17 1-23-1-2 4-4 7-7 12z"/>';
const phrase = d => [d.oben.length && 'oben ' + d.oben.join(' und '), d.unten.length && 'unten ' + d.unten.join(' und '), d.kopf.length && 'Kopf ' + d.kopf.join(' und ')].filter(Boolean).join(', ');
export function describe(on, found = null) {
  let part = 'oben', d = read(set.look); if (found) { for (const k of ['oben', 'unten', 'kopf']) if (found[k]?.length) d[k] = found[k]; set.look = phrase(d); }
  if (d.groesse) set.height = d.groesse;
  const p = show(`${head('Wen suchst du?')}
   <label class="f" for="gtext" style="margin-top:0">Beschreibe deinen Gegner</label><div class="feld"><textarea id="gtext" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="z. B. roter Pulli, blaue Jeans, schwarze Kappe">${esc(set.look)}</textarea><button class="knopf ab" data-a="lesen">${CAM}<span>Ablesen</span></button></div>
   <div class="puppe"><svg viewBox="0 0 112 230" role="img" aria-label="Vorschau">${DOLL}</svg><div><div class="teile"><button data-a="teil" data-p="kopf">Kopf</button><button data-a="teil" data-p="oben">Oben</button><button data-a="teil" data-p="unten">Unten</button></div><div class="farben">${Object.entries(PAINT).map(([n, h]) => `<button data-a="farbe" data-n="${n}" aria-label="${n}" title="${n}" style="background:${h}"></button>`).join('')}</div></div></div>
   <label class="f" for="gross2">Größe: <b id="gr"></b></label><input type="range" id="gross2" min="1.0" max="2.1" step="0.01" value="${set.height}">
   <label class="f" for="name">Dein Name</label><input type="text" id="name" maxlength="14" autocomplete="off" placeholder="So sieht dich dein Gegner" value="${esc(set.name)}">
   <div class="fuss"><button class="knopf h" data-a="weiter">Weiter</button></div>`, 'zu', {
    zurueck: on.zurueck, teil: b => { part = b.dataset.p; draw(); }, lesen: () => { keep(); on.lesen(); },
    farbe: b => { const n = b.dataset.n, L = d[part], i = L.indexOf(n); if (i >= 0) L.splice(i, 1); else { L.push(n); if (L.length > 2) L.shift(); } q('#gtext').value = set.look = phrase(d); draw(); },
    weiter: () => { keep(); if (!known(d)) { note('Beschreibe mindestens eine Farbe der Kleidung, sonst zählt jede Person als Gegner.', 4200); if (!on.once) { on.once = true; return; } } on.weiter(); },
  }, () => { clearTimeout(later); keep(); });
  const q = s => p.querySelector(s), keep = () => save({ look: q('#gtext').value.trim(), name: q('#name').value.trim(), height: +q('#gross2').value });
  function draw() {
    for (const s of p.querySelectorAll('[data-t]')) { const L = d[s.dataset.t]; s.setAttribute('fill', L.length ? PAINT[L[0]] : 'rgba(244,241,232,.12)'); s.classList.toggle('an', s.dataset.t === part); }
    for (const b of p.querySelectorAll('.teile button')) b.classList.toggle('an', b.dataset.p === part); for (const b of p.querySelectorAll('.farben button')) b.classList.toggle('an', d[part].includes(b.dataset.n));
    const v = +q('#gross2').value; q('#gr').textContent = de(v, 2) + ' m'; q('#gross2').style.setProperty('--p', (v - 1) / 1.1 * 100 + '%');
  }
  let later = 0; q('#gtext').addEventListener('input', e => { clearTimeout(later); later = setTimeout(keep, 500); d = read(e.target.value); set.look = e.target.value; if (d.groesse) q('#gross2').value = d.groesse; draw(); });
  q('#gross2').addEventListener('input', draw); p.querySelector('.puppe svg').addEventListener('click', e => { const t = e.target.closest('[data-t]'); if (t) { part = t.dataset.t; draw(); } }); draw();
}
/** Live-Bild mit Knopf unten: Kleidung ablesen */
export function scan(on, state) {
  const p = show(`<div class="kopfz"><button class="rund klein" data-a="zurueck" aria-label="Zurück">${BACK}</button></div><div class="fuss"><p style="text-align:center;font-weight:700;text-shadow:0 1px 4px #000" id="stext"></p><button class="knopf h" data-a="ab" disabled>Ablesen</button></div>`, '', { zurueck: on.zurueck, ab: () => on.ab() }, () => clearInterval(i));
  const i = setInterval(() => { const s = state(); p.querySelector('#stext').textContent = s.text; p.querySelector('[data-a=ab]').disabled = !s.ok; }, 200);
}

/* ---------- Verbinden ---------- */
export function connect(on, duel, want = '') {
  let L = { stop() {}, set() {} }, code = want || duel.code || (codeOk(set.code) && Date.now() - set.codeAt < 432e5 ? set.code : newCode()), qr = null;
  const link = () => (inClaude ? APP : location.href.split('#')[0]), url = () => link() + '#duell-' + code;
  const p = show(`${head('Zweites Handy')}<div id="wer"></div><div id="such"><div class="code"><canvas width="172" height="172" aria-label="QR-Code"></canvas><div><strong id="kode"></strong><p>${inClaude ? 'Scanne diesen QR-Code mit der App auf dem anderen Handy, oder gib dort den Code ein.' : 'Scanne diesen QR-Code mit der Kamera des anderen Handys, oder gib dort den Code ein.'}</p></div></div>
   <div id="lob"></div><label class="f" for="fremd">Code vom anderen Handy</label><div class="feld"><input type="text" id="fremd" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="z. B. k7q4m"><button class="knopf" data-a="los" aria-label="Verbinden"><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></div><button class="knopf scan" data-a="scannen">${CAM}QR-Code scannen</button><p class="k" id="netz" style="margin-top:12px"></p>${inClaude ? '<claude-share hidden><button class="knopf d" type="button" style="width:100%;margin-top:14px">Mit einem Freund teilen</button></claude-share>' : ''}</div><div class="fuss" id="unten"></div>`, 'zu', {
    zurueck: on.zurueck, los: () => { const c = cleanCode(p.querySelector('#fremd').value); if (!codeOk(c)) return note('Der Code hat fünf Zeichen, zum Beispiel k7q4m.'); go(c); }, bereit: () => { on.bereit(); draw(); }, neu: () => go(newCode()), scannen: () => on.scannen(), wahl: b => go(b.dataset.c),
  }, () => { L.stop(); clearInterval(t); });
  const q = s => p.querySelector(s);
  async function go(c) { code = c; q('#kode').textContent = c; paint(); q('#netz').textContent = 'Verbinde …'; L.set({ name: set.name, code: c, busy: !!duel.rival }); try { await duel.connect(c); } catch (e) { q('#netz').textContent = e.message || 'Keine Verbindung möglich.'; } draw(); }
  async function paint() { try { qr ??= (await import('../vendor/qrcode.js')); const f = qr.qrcode ?? qr.default, k = f(0, 'M'); k.addData(url()); k.make(); const n = k.getModuleCount(), c = q('canvas'), s = Math.max(4, Math.floor(516 / (n + 2))), x = c.getContext('2d'); c.width = c.height = s * (n + 2); x.fillStyle = '#f4f1e8'; x.fillRect(0, 0, 999, 999); x.fillStyle = '#0e1519'; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (k.isDark(i, j)) x.fillRect((j + 1) * s, (i + 1) * s, s, s); } catch (e) { console.warn('QR', e); } }
  function draw() {
    const r = duel.rival, ok = r && !duel.link?.away; q('#such').hidden = !!ok; q('#wer').innerHTML = ok ? `<div class="vs"><div class="${duel.ready > duel.round ? 'ok' : ''}"><b>${esc(set.name || 'Du')}</b><span>${duel.ready > duel.round ? 'bereit' : 'noch nicht bereit'}</span></div><i>gegen</i><div class="${r.rd > duel.round ? 'ok' : ''}"><b>${esc(duel.rivalName)}</b><span>${r.rd > duel.round ? 'bereit' : 'noch nicht bereit'}</span></div></div><p class="k" style="text-align:center">Nach „Bereit“ habt ihr ${set.hide} Sekunden, um in Deckung zu gehen. Achtet auf eure Umgebung.</p>${inClaude ? '' : `<p class="k" id="weg" style="text-align:center">${duel.link?.direct ? 'Direkt von Handy zu Handy verbunden (P2P)' : 'Verbunden über Vermittler, direkter Weg wird gesucht …'}</p>`}` : '';
    q('#unten').innerHTML = ok ? `<div id="nl"></div><button class="knopf h" data-a="bereit" ${duel.ready > duel.round || !on.loaded() ? 'disabled' : ''}>${duel.ready > duel.round ? 'Warte auf ' + esc(duel.rivalName) : 'Bereit'}</button>` : '<div id="nl"></div>'; load();
  }
  function load() { const n = q('#nl'), v = on.progress(); if (n) n.innerHTML = v < 1 ? `<p class="k">Erkennung lädt, ${Math.round(v * 100)} %</p><div class="laden"><i style="width:${v * 100}%"></i></div>` : ''; const b = q('[data-a=bereit]'); if (b && duel.ready <= duel.round) b.disabled = !on.loaded(); }
  const t = setInterval(load, 400);
  q('#fremd').addEventListener('keydown', e => { if (e.key === 'Enter') q('[data-a=los]').click(); }); q('#fremd').addEventListener('input', e => { const c = cleanCode(e.target.value); if (codeOk(c) && c !== code) go(c); });
  duel.on.status = (ok, c) => { if (!q('#netz')) return; q('#netz').textContent = ok ? 'Verbunden mit dem Netz. Warte auf das andere Handy …' : c ? 'Hier geht es nur, wenn beide in Claude angemeldet sind und das Artefakt öffnen dürfen.' : 'Suche Verbindung …'; };
  duel.on.join = () => { T.play('da'); save({ code, codeAt: Date.now() }); draw(); }; duel.on.change = draw; duel.on.away = draw; duel.on.full = () => note('In diesem Duell sind schon zwei Handys. Nimm einen neuen Code.', 4000);
  if (inClaude) lobby({ name: set.name, code }, list => {
    const l = q('#lob'); if (!l) return; const free = (list ?? []).filter(v => codeOk(v.code) && v.code !== code);
    l.innerHTML = free.length ? `<label class="f">Gerade in der App</label><div class="liste">${free.map(v => `<button data-a="wahl" data-c="${esc(v.code)}"><b>${esc(v.name || 'Handy')}</b><span>${v.busy ? 'im Duell' : 'herausfordern'}</span></button>`).join('')}</div>` : '';
  }).then(v => { L = v; }).catch(() => {});
  if (!want && duel.link && !duel.link.closed && duel.code === code) { q('#kode').textContent = code; paint(); draw(); } else go(code);
  return { scanned: c => { if (codeOk(c) && c !== code && !duel.rival) { note('Code erkannt'); go(c); } } };
}

/** Livebild mit Rahmen, gelesen wird in start.js */
export function scanCode(on) { show(`<div class="kopfz"><button class="rund klein" data-a="zurueck" aria-label="Zurück">${BACK}</button><h2>QR-Code scannen</h2></div><div class="rahmen" style="width:min(70vw,52vh);height:min(70vw,52vh)" aria-hidden="true"></div><div class="fuss"><p class="mitte">Halte den QR-Code vom anderen Handy in den Rahmen.</p></div>`, 'bildseite', on); }

/* ---------- Ergebnis eines Duells ---------- */
export function result(kind, duel, on) {
  const k = kind === 'tod' ? duel.killer : duel.kill, w = kind === 'tod' ? `${duel.rivalName} hat dich erwischt.` : kind === 'sieg' ? `Du hast ${duel.rivalName} erledigt.` : `Ihr habt euch gleichzeitig getroffen.`;
  const p = show(`<div style="flex:1"></div><h2>${kind === 'tod' ? 'Erledigt' : kind === 'sieg' ? 'Sieg' : 'Remis'}</h2><p>${esc(w)} Es steht ${duel.wins[0]} : ${duel.wins[1]}.</p><div class="bild"><img alt="Der entscheidende Schuss" id="kb"><dl class="rechnung">${table(k)}</dl></div><div class="fuss"><button class="knopf h" data-a="nochmal">Revanche</button><button class="knopf d" data-a="ende">Beenden</button></div>`, `erg auf ${kind}`, { nochmal: b => { on.nochmal(); b.disabled = true; b.textContent = `Warte auf ${duel.rivalName}`; }, ende: on.ende });
  const img = p.querySelector('#kb'), put = u => { if (u) { img.src = u; img.hidden = false; } }; img.hidden = true; put(kind === 'tod' ? duel.picture : duel.killCam); duel.on.image = u => { if (kind === 'tod') put(u); };
  duel.on.change = () => { const b = p.querySelector('[data-a=nochmal]'); if (b && duel.rival?.rd > duel.round && duel.ready <= duel.round) b.textContent = `${duel.rivalName} will Revanche`; }; duel.on.change(); duel.on.away = () => { const b = p.querySelector('[data-a=nochmal]'); if (b) { b.disabled = true; b.textContent = `${duel.rivalName} ist nicht mehr da`; } };
}

/* ---------- Üben ---------- */
export function practice(on, eyes) {
  let W = [...set.words]; const p = show(`${head('Üben')}<label class="f" for="wort" style="margin-top:0">Worauf willst du schießen?</label><div class="feld"><input type="text" id="wort" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="z. B. Lampe"><button class="knopf" data-a="dazu" aria-label="Hinzufügen"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button></div><div class="worte" id="tips"></div>
   <label class="f">Deine Ziele</label><div class="worte" id="liste"></div><div id="sicht"></div><label class="f">Ablauf</label><div class="wahl"><button data-a="art" data-k="frei">Frei üben</button><button data-a="art" data-k="zeit">60 Sekunden auf Zeit</button></div>
   <div class="fuss"><div id="nl"></div><button class="knopf h" data-a="los">Los</button></div>`, 'zu', {
    zurueck: on.zurueck, dazu: () => add(q('#wort').value), tipp: b => add(b.dataset.w), weg: b => { W.splice(+b.dataset.i, 1); draw(); }, art: b => { save({ practice: b.dataset.k }); draw(); }, lernen: b => { save({ words: W }); on.lernen(b.dataset.w); },
    los: () => { if (q('#wort').value.trim()) add(q('#wort').value); if (!W.length) return note('Gib zuerst ein Ziel ein, zum Beispiel Lampe.'); save({ words: W }); on.los(W, set.practice); },
  }, () => { clearInterval(t); eyes.want.all = false; }), q = s => p.querySelector(s);
  const own = w => set.learned.some(l => l.word.toLowerCase() === w.toLowerCase());
  function add(w) {
    w = w.trim().replace(/\s+/g, ' ').slice(0, 24); if (!w) return; w = w[0].toUpperCase() + w.slice(1); q('#wort').value = ''; q('#tips').innerHTML = '';
    if (W.some(v => v.toLowerCase() === w.toLowerCase())) return note(`${w} steht schon auf der Liste.`); if (!find(w).length && !own(w)) return unknown(w); if (W.length >= 6) W.shift(); W.push(w); draw();
  }
  function unknown(w) { q('#tips').innerHTML = `<p class="k" style="width:100%">„${esc(w)}“ kennt die Erkennung noch nicht. Du kannst es ihr mit der Kamera zeigen.</p><button class="an" data-a="lernen" data-w="${esc(w)}">${esc(w)} zeigen</button>`; }
  function draw() { q('#liste').innerHTML = W.length ? W.map((w, i) => `<button class="an" data-a="weg" data-i="${i}" aria-label="${esc(w)} entfernen">${esc(w)}${X}</button>`).join('') : '<p class="k">Noch leer. Tipp ein Wort ein.</p>'; for (const b of p.querySelectorAll('[data-a=art]')) b.classList.toggle('an', b.dataset.k === set.practice); }
  q('#wort').addEventListener('input', e => { const v = e.target.value.trim().toLowerCase(); q('#tips').innerHTML = [...(v ? set.learned.map(l => l.word).filter(w => w.toLowerCase().startsWith(v)) : []), ...hints(v)].slice(0, 5).map(w => `<button data-a="tipp" data-w="${esc(w)}">${esc(w)}</button>`).join(''); }); q('#wort').addEventListener('keydown', e => { if (e.key === 'Enter') add(e.target.value); });
  /* was die Kamera gerade sieht, als Vorschlag zum Antippen */
  eyes.want.all = true; eyes.want.things = []; const last = new Map(); eyes.on.all = L => { const n = performance.now(); for (const d of L) if (d.s > .42 && d.w * d.h > .002) last.set(d.c, n); };
  let shown = ''; const look = () => { const n = performance.now(), v = on.progress(); q('#nl').innerHTML = v < 1 ? `<p class="k">Erkennung lädt, ${Math.round(v * 100)} %</p><div class="laden"><i style="width:${v * 100}%"></i></div>` : ''; q('[data-a=los]').disabled = !on.loaded(); const L = [...last].filter(([, s]) => n - s < 6000).map(([c]) => thing(c).name).filter(w => !W.some(v => v.toLowerCase() === w.toLowerCase())).slice(0, 6), s = L.join(); if (s !== shown) { shown = s; q('#sicht').innerHTML = L.length ? `<label class="f">Das sehe ich gerade</label><div class="worte">${L.map(w => `<button data-a="tipp" data-w="${esc(w)}">${esc(w)}</button>`).join('')}</div>` : ''; } }, t = setInterval(look, 500); draw(); look();
}
export function practiceEnd(r, on) {
  const pc = r.shots ? Math.round(r.hits / r.shots * 100) : 0;
  show(`<div style="flex:1"></div><h2>${r.kind === 'zeit' ? r.points : pc + ' %'}</h2><p>${r.kind === 'zeit' ? (r.record ? `Neuer Bestwert! Vorher waren es ${r.best}.` : r.best > r.points ? `Punkte. Dein Bestwert liegt bei ${r.best}.` : 'Punkte in 60 Sekunden.') : 'deiner Schüsse haben getroffen.'}</p><dl class="rechnung" style="margin-top:12px"><dt>Ziele erledigt</dt><dd>${r.done}</dd><dt>Schüsse</dt><dd>${r.shots}</dd><dt>Treffer</dt><dd>${r.hits} (${pc} %)</dd><dt>Weitester Erfolg</dt><dd>${r.far ? de(r.far) + ' m' : 'keiner'}</dd></dl><div class="fuss"><button class="knopf h" data-a="nochmal">Noch einmal</button><div class="reihe"><button class="knopf d" data-a="ziele">Ziele ändern</button><button class="knopf d" data-a="ende">Beenden</button></div></div>`, 'erg auf sieg', on);
}
export function pause(kind, on) { show(`${head(kind === 'duell' ? 'Menü' : 'Pause', false)}<p class="k">${kind === 'duell' ? 'Das Duell läuft weiter, dein Gegner kann dich noch treffen.' : ''}</p><div class="fuss"><button class="knopf h" data-a="weiter">Weiter</button><button class="knopf d" data-a="mehr">${GEAR}Einstellungen</button><button class="knopf d" data-a="ende">${kind === 'duell' ? 'Duell verlassen' : 'Üben beenden'}</button></div>`, 'zu auf', on); }

/* ---------- Einstellungen ---------- */
export function settings(on) {
  const R = [['left', 'Linkshänder', 'Schießen mit dem linken Daumen', [[false, 'Aus'], [true, 'An']]], ['assist', 'Zielhilfe', 'Wie knapp ein Schuss neben dem Ziel noch zählt', [['aus', 'Aus'], ['normal', 'Normal'], ['viel', 'Viel']]], ['strict', 'Beschreibung', 'Wie genau die Kleidung passen muss', [['aus', 'Egal'], ['normal', 'Normal'], ['streng', 'Streng']]], ['hide', 'Zeit zum Verstecken', 'Sekunden vor jedem Duell', [[3, '3'], [10, '10'], [20, '20'], [30, '30']]], ['volume', 'Lautstärke', '', [[0, 'Aus'], [.45, 'Leise'], [.9, 'Laut']]], ['voice', 'Ansage beim Üben', 'Liest das nächste Ziel vor', [[false, 'Aus'], [true, 'An']]], ['cam', 'Bild vom letzten Treffer', 'Geht nur an das Handy deines Gegners und wird nicht gespeichert', [[false, 'Aus'], [true, 'An']]], ['shake', 'Rückstoß im Bild', '', [[0, 'Aus'], [.45, 'Wenig'], [.8, 'Normal']]], ['flashes', 'Helle Blitze', '', [[false, 'Weniger'], [true, 'Normal']]], ['quality', 'Grafik', 'Bei Ruckeln „Sparsam“ nehmen', [['spar', 'Sparsam'], ['auto', 'Auto'], ['hoch', 'Hoch']]], ['bones', 'Erkannten Körper zeigen', '', [[false, 'Aus'], [true, 'An']]], ['stats', 'Messwerte zeigen', 'Bilder und Erkennungen je Sekunde', [[false, 'Aus'], [true, 'An']]]];
  const p = show(`${head('Einstellungen')}<div>${R.map(([k, n, s, o]) => `<div class="satz"><span>${n}${s ? `<small>${s}</small>` : ''}</span><div class="wahl">${o.map(([v, l]) => `<button data-a="set" data-k="${k}" data-v='${JSON.stringify(v)}'>${l}</button>`).join('')}</div></div>`).join('')}
    <label class="f" for="fov">Entfernung abgleichen: <b id="fv"></b></label><input type="range" id="fov" min="50" max="90" step="1" value="${set.fov}"><p class="klein">Zeigt die App zu kleine Entfernungen an, schieb nach links, bei zu großen nach rechts. Zum Prüfen stellt sich jemand 3 Meter vor dich.</p>
    <p class="klein" style="margin-top:20px">Die Erkennung läuft nur auf deinem Handy. Kamerabilder verlassen es nicht, außer dem Bild vom letzten Treffer, wenn es eingeschaltet ist.${inClaude ? '' : ' Beim Duell sind die Handys direkt verbunden (P2P) und sehen dabei gegenseitig ihre IP-Adresse. Zum Verbinden, und falls der direkte Weg nicht geht, laufen verschlüsselte Nachrichten über öffentliche MQTT-Vermittler (EMQX, HiveMQ, Mosquitto). STUN-Server von Google und Cloudflare helfen beim Verbinden.'}</p>
    <p class="klein" style="margin-top:8px">Körper: MoveNet (Google, Apache 2.0). Gegenstände: D-FINE-S (Apache 2.0), gelernt an Objects365. Dieses Gegenstands-Modell ist nur für private, nicht gewerbliche Nutzung gedacht. Außerdem: three.js, jsQR, qrcode-generator, TensorFlow.js, Schrift Sofia Sans (OFL).</p></div><div class="fuss"><button class="knopf" data-a="zurueck">Fertig</button></div>`, 'zu', { zurueck: on.zurueck, set: b => { save({ [b.dataset.k]: JSON.parse(b.dataset.v) }); on.apply(); draw(); T.play('hit', { gain: .7 }); } }, () => save());
  const f = p.querySelector('#fov'), draw = () => { for (const b of p.querySelectorAll('[data-a=set]')) b.classList.toggle('an', JSON.stringify(set[b.dataset.k]) === b.dataset.v); f.style.setProperty('--p', (set.fov - 50) / 40 * 100 + '%'); p.querySelector('#fv').textContent = set.fov + '° Blickwinkel'; }; f.addEventListener('input', () => { set.fov = +f.value; on.apply(); draw(); }); draw();
}
export { read, names, setVolume, setVoice, say, phrase };
