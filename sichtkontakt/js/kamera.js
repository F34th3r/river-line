// Kamera: Bild starten, am Leben halten, Bildpunkte in Richtungen umrechnen.
import { FOV } from './config.js';

export class Cam {
  constructor(video) {
    this.v = video; this.fov = FOV; this.zoom = 1; this.on = false; this.demo = null; this.why = '';
    this.W = innerWidth; this.H = innerHeight; this.onframe = null; this.frames = 0; this.t = 0;
    video.muted = true; video.playsInline = true; video.autoplay = true;
    document.addEventListener('visibilitychange', () => { if (!document.hidden && this.on && !this.demo) this.wake(); });
  }
  get w() { return this.demo ? this.demo.width : this.v.videoWidth || 720; }
  get h() { return this.demo ? this.demo.height : this.v.videoHeight || 1280; }
  get img() { return this.demo ?? this.v; }
  get long() { return Math.max(this.w, this.h); }
  /** Steigung am Rand der langen Bildseite, mal zwei: so viel „Richtung“ steckt in einer langen Bildseite */
  get K() { return 2 * Math.tan(this.fov * Math.PI / 360); }
  async start() {
    this.on = true; this.why = '';
    const md = navigator.mediaDevices;
    if (!md?.getUserMedia) { this.on = false; this.why = 'NoDevice'; throw Object.assign(Error('keine Kamera'), { name: 'NotFoundError' }); }
    const ask = v => md.getUserMedia({ video: v, audio: false });
    const s = await ask({ facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } })
      .catch(e => { if (e.name === 'NotAllowedError' || e.name === 'NotFoundError') throw e; return ask({ facingMode: 'environment' }); })
      .catch(e => { if (e.name === 'NotAllowedError' || e.name === 'NotFoundError') throw e; return ask(true); })
      .catch(e => { if (e.name === 'OverconstrainedError') e = Object.assign(Error('keine passende Kamera'), { name: 'NotFoundError' }); this.on = false; this.why = e.name; throw e; });
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = s; this.demo = null; this.v.srcObject = s;
    s.getVideoTracks()[0].addEventListener('ended', () => this.on && !document.hidden && this.wake());
    await this.v.play().catch(() => {});
    if (!this.v.videoWidth) await new Promise(ok => { this.v.addEventListener('loadedmetadata', ok, { once: true }); setTimeout(ok, 3000); });
    this.listen();
  }
  /* Das iPhone hält die Kamera im Hintergrund an. Danach weiterlaufen lassen oder neu öffnen. */
  async wake() {
    const t = this.stream?.getVideoTracks()[0];
    if (!t || t.readyState === 'ended') return this.start().catch(() => {});
    if (this.v.paused) this.v.play().catch(() => {});
    const n = this.frames; setTimeout(() => { if (this.frames === n && this.on && !document.hidden) { t.stop(); this.start().catch(() => {}); } }, 1800);
  }
  listen() {
    const run = this.run = (this.run ?? 0) + 1, v = this.v;
    const hit = now => { if (run !== this.run) return; this.frames++; this.t = now; this.onframe?.(now); };
    if (v.requestVideoFrameCallback) { const f = () => { if (run !== this.run) return; hit(performance.now()); v.requestVideoFrameCallback(f); }; v.requestVideoFrameCallback(f); }
    else { let last = -1; const f = () => { if (run !== this.run) return; if (v.currentTime !== last) { last = v.currentTime; hit(performance.now()); } requestAnimationFrame(f); }; f(); }
  }
  /** Ohne echte Kamera: ein gezeichnetes Bild als Quelle (draw(t) malt auf die Fläche) */
  fake(canvas, draw) {
    this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; this.demo = canvas; this.on = true; const run = this.run = (this.run ?? 0) + 1;
    const f = () => { if (run !== this.run) return; const n = performance.now(); if (n - this.t > 30) { draw(n); this.frames++; this.t = n; this.onframe?.(n); } requestAnimationFrame(f); }; f();
  }
  stop() { this.on = false; this.run++; this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; this.v.srcObject = null; }
  /** Bildschirmpunkte je Richtungseinheit. Das Bild füllt den Schirm, überstehende Ränder fallen weg. */
  get px() { return Math.max(this.W / this.w, this.H / this.h) * this.zoom * this.long / this.K; }
  /* Bildanteil (0..1) <-> Richtung ab Fadenkreuz */
  dir(u, v) { const q = this.K / this.long; return [(u - .5) * this.w * q, (v - .5) * this.h * q]; }
  uv(x, y) { const q = this.long / this.K; return [x * q / this.w + .5, y * q / this.h + .5]; }
  /* Richtung -> Bildschirm */
  at(x, y) { const p = this.px; return [this.W / 2 + x * p, this.H / 2 + y * p]; }
}
