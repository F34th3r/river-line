// Alle Geräusche werden beim Start berechnet, es gibt keine Tondateien.
const R = 44100;
let ctx = null, out = null, bufs = {}, vol = .9, making = null, voice = true;
const rnd = (a, b) => a + Math.random() * (b - a);

/* Baukasten: ein Geräusch in Ruhe vorausrechnen */
async function make(secs, build) {
  const O = window.OfflineAudioContext ?? window.webkitOfflineAudioContext, c = new O(1, Math.ceil(secs * R), R);
  const shape = c.createWaveShaper(), curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) curve[i] = Math.tanh((i / 511.5 - 1) * 1.7); shape.curve = curve; const mix = c.createGain(); mix.connect(shape); shape.connect(c.destination);
  const nb = c.createBuffer(1, R * 2, R), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const env = (g, t, a, dur) => { const p = c.createGain(); p.gain.setValueAtTime(.0001, t); p.gain.linearRampToValueAtTime(g, t + a); p.gain.exponentialRampToValueAtTime(.0001, t + a + dur); p.connect(mix); return p; };
  /* Rauschen durch einen Filter, der sich über die Zeit schließt */
  const noise = (g, t, dur, type, f0, f1 = f0, q = .7, a = .001) => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); s.connect(f); f.connect(env(g, t, a, dur)); s.start(t, Math.random()); s.stop(t + dur + a + .05); };
  const tone = (g, t, dur, f0, f1 = f0, type = 'sine', a = .001) => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + dur); o.connect(env(g, t, a, dur)); o.start(t); o.stop(t + dur + a + .05); };
  const clack = (t, g = 1, f = 1400) => { noise(.8 * g, t, .014, 'bandpass', f * 1.7, f, 1.4); tone(.5 * g, t, .05, f * .23, f * .15); tone(.16 * g, t, .06, f * 2.1, f * 2, 'triangle'); };
  build({ noise, tone, clack }); return c.startRendering();
}
const shot = ({ low, lowT, body, dark, crack, tail, echo = [] }) => ({ noise, tone }) => {
  noise(1, 0, .005, 'highpass', 3200); noise(crack, .001, .055, 'bandpass', 2600, 1300, .6); noise(1.15, .001, body, 'lowpass', 6500, dark, .4); tone(1.25, 0, lowT, low, low * .3); tone(.5, 0, lowT * .6, low * 2.1, low * .7, 'triangle');
  noise(.2, .012, tail, 'bandpass', 900, 260, .35, .02); for (const [t, g] of echo) noise(g, t, .16, 'bandpass', 1100, 420, .5, .012); tone(.05, .03, .05, 2750, 2600, 'triangle'); tone(.04, .034, .06, 4120, 3900, 'triangle');
};
const BOOK = {
  falke: [.7, shot({ low: 165, lowT: .1, body: .13, dark: 420, crack: .9, tail: .42, echo: [[.075, .14], [.15, .08]] })],
  rums: [1.2, shot({ low: 118, lowT: .2, body: .24, dark: 200, crack: .75, tail: .85, echo: [[.1, .24], [.21, .13], [.35, .07]] })],
  fernblick: [1.9, shot({ low: 135, lowT: .17, body: .2, dark: 260, crack: 1.3, tail: 1.5, echo: [[.13, .26], [.29, .18], [.5, .11], [.8, .06]] })],
  spatz: [.55, shot({ low: 205, lowT: .07, body: .085, dark: 700, crack: 1, tail: .28, echo: [[.06, .1]] })],
  out: [.2, k => { k.clack(0, .7, 1700); k.noise(.12, .02, .1, 'bandpass', 2400, 900, 1); }],
  in: [.3, k => { k.noise(.14, 0, .07, 'bandpass', 900, 2200, 1); k.clack(.075, 1, 1250); k.tone(.6, .075, .07, 190, 90); }],
  bolt: [.35, k => { k.noise(.16, 0, .06, 'bandpass', 1500, 2600, 1.2); k.clack(.055, .8, 1900); k.clack(.15, 1, 1500); }],
  pump: [.5, k => { k.noise(.2, 0, .09, 'bandpass', 1100, 2100, 1); k.clack(.085, 1, 1150); k.noise(.18, .19, .08, 'bandpass', 2000, 1000, 1); k.clack(.28, 1.1, 980); k.tone(.5, .28, .07, 170, 80); }],
  shell: [.2, k => { k.noise(.12, 0, .05, 'bandpass', 700, 1500, 1); k.clack(.05, .65, 1050); }],
  dry: [.08, k => k.clack(0, .5, 2300)],
  aim: [.12, k => { k.noise(.09, 0, .09, 'bandpass', 700, 1500, .8, .02); }],
  swap: [.25, k => { k.noise(.13, 0, .16, 'bandpass', 500, 1700, .7, .05); k.clack(.15, .3, 1500); }],
  hit: [.09, k => { k.tone(.55, 0, .04, 1750, 1300, 'triangle'); k.noise(.35, 0, .012, 'highpass', 4000); }],
  schild: [.2, k => { k.tone(.32, 0, .13, 1180, 1720); k.tone(.22, .004, .15, 2360, 2900); k.noise(.2, 0, .03, 'highpass', 5000); }],
  kopf: [.4, k => { k.tone(.5, 0, .3, 2093, 2080); k.tone(.35, 0, .24, 3136, 3120); k.tone(.18, 0, .16, 5274, 5250); k.noise(.4, 0, .014, 'highpass', 4500); }],
  bruch: [.75, k => { k.noise(.7, 0, .09, 'highpass', 2600); k.tone(.6, 0, .16, 320, 70); for (let i = 0; i < 26; i++) { const f = rnd(1900, 6400); k.tone(rnd(.05, .17), rnd(0, .42) ** 1.3, rnd(.05, .18), f, f * .985); } }],
  sieg: [1.7, k => { k.tone(.9, 0, .4, 98, 40); k.noise(.5, 0, .2, 'lowpass', 2400, 200); [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { k.tone(.3, .06 + i * .075, .9, f, f, 'triangle', .004); k.tone(.1, .06 + i * .075, .6, f * 2, f * 2); }); k.tone(.22, .42, 1, 1568, 1568, 'triangle', .01); }],
  tod: [1.8, k => { k.tone(1, 0, .9, 150, 28); k.noise(.7, 0, .5, 'lowpass', 1500, 90); k.tone(.35, .05, 1.3, 392, 98, 'sawtooth', .02); k.tone(.25, .05, 1.4, 311, 78, 'triangle', .02); }],
  weg: [.9, k => { k.noise(.9, 0, .12, 'lowpass', 5200, 500); k.tone(.7, 0, .14, 210, 60); for (let i = 0; i < 16; i++) { const t = rnd(.02, .5); k.noise(rnd(.1, .3), t, .03, 'bandpass', rnd(900, 3800), rnd(500, 1500), 3); } k.tone(.25, .02, .5, 1046, 1040, 'triangle'); k.tone(.2, .1, .5, 1568, 1560, 'triangle'); }],
  zaehl: [.15, k => { k.tone(.5, 0, .1, 587, 587, 'triangle'); k.tone(.2, 0, .06, 1174, 1174); }],
  los: [.6, k => { k.tone(.5, 0, .42, 880, 880, 'triangle', .003); k.tone(.3, 0, .36, 1318, 1318, 'triangle', .003); k.tone(.7, 0, .12, 150, 60); }],
  heilen: [.7, k => [392, 493.9, 587.3, 784].forEach((f, i) => k.tone(.25, i * .08, .4, f, f, 'sine', .02))],
  binden: [.35, k => { k.noise(.22, 0, .12, 'bandpass', 2600, 3800, 1.2, .03); k.noise(.16, .16, .13, 'bandpass', 3000, 1800, 1.2, .02); }],
  autsch: [.4, k => { k.tone(1, 0, .16, 120, 46); k.noise(.7, 0, .08, 'lowpass', 1300, 200); k.noise(.2, .01, .2, 'bandpass', 500, 260, 1); }],
  herz: [.5, k => { k.tone(.9, 0, .11, 74, 42); k.tone(.7, .17, .12, 66, 38); }],
  ping: [.35, k => { k.tone(.2, 0, .26, rnd(2600, 3600), rnd(700, 1100)); k.noise(.14, 0, .03, 'highpass', 3000); }],
  wand: [.14, k => { k.noise(.5, 0, .05, 'bandpass', 1500, 500, .8); k.tone(.3, 0, .04, 240, 110); }],
  tipp: [.06, k => { k.tone(.3, 0, .03, 820, 640, 'triangle'); k.noise(.12, 0, .006, 'highpass', 3000); }],
  da: [.4, k => { k.tone(.3, 0, .16, 784, 784, 'triangle', .004); k.tone(.3, .1, .22, 1174.7, 1174.7, 'triangle', .004); }],
};
let primed = false;
export function unlock() {
  /* Das iPhone erlaubt Sprachausgabe erst, wenn die erste direkt auf ein Tippen folgt */
  if (!primed && voice) { primed = true; try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch { /* gibt es nicht überall */ } }
  const A = window.AudioContext ?? window.webkitAudioContext; if (!A) return;
  if (!ctx) {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* nur Safari */ }
    ctx = new A({ latencyHint: 'interactive' }); const c = ctx.createDynamicsCompressor(); c.threshold.value = -12; c.ratio.value = 5; c.attack.value = .002; c.release.value = .14; out = ctx.createGain(); out.gain.value = vol; out.connect(c); c.connect(ctx.destination);
    making ??= (async () => { for (const [n, [s, f]] of Object.entries(BOOK)) { const v = ['falke', 'spatz', 'ping', 'hit', 'wand'].includes(n) ? 3 : 1; bufs[n] = []; for (let i = 0; i < v; i++) bufs[n].push(await make(s, f)); } })().catch(e => console.warn('Ton', e));
  }
  if (ctx.state !== 'running') ctx.resume?.().catch(() => {});
}
/* Nach einem Neuladen startet die App von selbst weiter, dann schaltet das nächste Tippen den Ton frei */
for (const n of ['touchend', 'click']) document.addEventListener(n, () => { if (ctx?.state !== 'running') unlock(); }, { passive: true });
document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend?.() : ctx.resume?.().catch(() => {}); });
/** Geräusch abspielen. rate: Tonhöhe, jitter: zufällige Abweichung, damit nichts zweimal gleich klingt */
export function play(name, { gain = 1, rate = 1, jitter = .06, delay = 0, pan = 0 } = {}) {
  const L = bufs[name]; if (!ctx || ctx.state !== 'running' || !L?.length || vol <= 0) return;
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = L[Math.random() * L.length | 0]; s.playbackRate.value = rate * (1 + (Math.random() - .5) * 2 * jitter); g.gain.value = gain; s.connect(g);
  if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(out); } else g.connect(out); s.start(ctx.currentTime + delay);
}
export const setVolume = v => { vol = v; if (out) out.gain.setTargetAtTime(v, ctx.currentTime, .03); };
export const setVoice = v => { voice = v; if (!v) try { speechSynthesis.cancel(); } catch { /* gibt es nicht überall */ } };
/** kurze Ansage auf Deutsch, wenn das Gerät eine Stimme hat */
export function speak(text) { if (!voice || vol <= 0) return; try { const u = new SpeechSynthesisUtterance(text); u.lang = 'de-DE'; u.rate = 1.12; u.volume = Math.min(1, vol); const v = speechSynthesis.getVoices().find(v => /^de/i.test(v.lang)); if (v) u.voice = v; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { /* gibt es nicht überall */ } }
export const _book = BOOK, _make = make;
