// Misst, wie weit die Kamera zwischen zwei Bildern geschwenkt wurde, nur aus dem Bild selbst.
// Damit bleiben Einschusslöcher an der Wand und Lebensleisten am Ziel, auch zwischen zwei Erkennungen.
export class Pan {
  constructor() {
    this.cv = document.createElement('canvas'); this.x = this.cv.getContext('2d', { willReadFrequently: true });
    this.W = this.H = 0; this.key = null; this.from = [0, 0]; this.d = [0, 0];
    this.pos = [0, 0];            // aufsummierte Verschiebung des Bildinhalts, in Anteilen der langen Bildseite
    this.speed = 0; this.light = [.5, .5, .5]; this.top = [.5, .5, .5]; this.low = [.5, .5, .5]; this.lum = .5;
    this.hist = []; this.lost = 0;
  }
  size(w, h) {
    const L = 128, s = L / Math.max(w, h), W = Math.max(16, Math.round(w * s / 4) * 4), H = Math.max(16, Math.round(h * s / 4) * 4);
    if (W === this.W && H === this.H) return;
    this.W = this.cv.width = W; this.H = this.cv.height = H; this.key = null;
  }
  /* drei Stufen: volle, halbe und viertel Größe */
  pyramid(d) {
    const { W, H } = this, a = new Float32Array(W * H), half = (s, w, h) => { const o = new Float32Array((w >> 1) * (h >> 1)); for (let y = 0, p = 0; y < h >> 1; y++) for (let x = 0; x < w >> 1; x++) { const i = y * 2 * w + x * 2; o[p++] = (s[i] + s[i + 1] + s[i + w] + s[i + w + 1]) / 4; } return o; };
    let r = 0, g = 0, b = 0; const T = [0, 0, 0], B = [0, 0, 0];
    for (let i = 0, p = 0, n = W * H; i < n; i++, p += 4) { a[i] = .3 * d[p] + .59 * d[p + 1] + .11 * d[p + 2]; if (!(i & 7)) { r += d[p]; g += d[p + 1]; b += d[p + 2]; const q = i < n / 2 ? T : B; q[0] += d[p]; q[1] += d[p + 1]; q[2] += d[p + 2]; } }
    const n = W * H / 8 * 255, k = .18, mix = (o, v, q) => { for (let i = 0; i < 3; i++) o[i] += (v[i] / q - o[i]) * k; };
    mix(this.light, [r, g, b], n); mix(this.top, T, n / 2); mix(this.low, B, n / 2); this.lum = .3 * this.light[0] + .59 * this.light[1] + .11 * this.light[2];
    const h1 = half(a, W, H), h2 = half(h1, W >> 1, H >> 1); return [a, h1, h2];
  }
  /* mittlerer Unterschied zweier Bilder bei Verschiebung (dx, dy), ohne Helligkeitssprünge. skip: Bereiche, die sich selbst bewegen */
  diff(A, B, w, h, dx, dy, step, skip) {
    const x0 = Math.max(1, dx + 1), x1 = Math.min(w - 1, w + dx - 1), y0 = Math.max(1, dy + 1), y1 = Math.min(h - 1, h + dy - 1); let s = 0, n = 0, m = 0;
    if (x1 - x0 < w * .3 || y1 - y0 < h * .3) return 1e9;
    for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) {
      if (skip && skip[(y * 16 / h | 0) * 16 + (x * 16 / w | 0)]) continue;
      m += B[y * w + x] - A[(y - dy) * w + x - dx]; n++;
    }
    if (n < 40) return 1e9; m /= n;
    for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) {
      if (skip && skip[(y * 16 / h | 0) * 16 + (x * 16 / w | 0)]) continue;
      const e = Math.abs(B[y * w + x] - A[(y - dy) * w + x - dx] - m); s += e < 40 ? e : 40;
    }
    return s / n;
  }
  /** Neues Kamerabild. skip: Kästen {x0, y0, x1, y1} (0..1) mit Personen, die sich selbst bewegen */
  update(img, w, h, t, skip = []) {
    this.size(w, h); const { W, H, x } = this;
    try { x.drawImage(img, 0, 0, W, H); } catch { return; }
    const B = this.pyramid(x.getImageData(0, 0, W, H).data), L = Math.max(W, H), last = this.hist.at(-1);
    const note = () => { this.hist.push([t, this.pos[0], this.pos[1]]); if (this.hist.length > 90) this.hist.shift(); };
    /* Verglichen wird mit einem festgehaltenen Bezugsbild, nicht mit dem Bild davor. So summieren sich kleine Fehler nicht auf. */
    if (!this.key) { this.key = B; this.from = [...this.pos]; this.d = [0, 0]; return note(); }
    let mask = null; if (skip.length) { mask = new Uint8Array(256); for (const s of skip) for (let j = Math.max(0, s.y0 * 16 | 0); j <= Math.min(15, s.y1 * 16 | 0); j++) for (let i = Math.max(0, s.x0 * 16 | 0); i <= Math.min(15, s.x1 * 16 | 0); i++) mask[j * 16 + i] = 1; if (mask.reduce((a, b) => a + b) > 190) mask = null; }
    const D = (l, dx, dy) => this.diff(this.key[l], B[l], W >> l, H >> l, dx, dy, l ? 1 : 2, mask);
    /* grob suchen, dann zweimal verfeinern */
    const c0 = this.d.map(v => Math.round(v / 4)); let best = c0, e = D(2, ...c0) * .97; const flat = [];
    for (let y = -5; y <= 5; y++) for (let q = -6; q <= 6; q++) { const v = D(2, c0[0] + q, c0[1] + y); flat.push(v); if (v < e) { e = v; best = [c0[0] + q, c0[1] + y]; } }
    for (const l of [1, 0]) { const c = [best[0] * 2, best[1] * 2]; e = 1e9; best = c; for (let y = -1; y <= 1; y++) for (let q = -1; q <= 1; q++) { const v = D(l, c[0] + q, c[1] + y); if (v < e) { e = v; best = [c[0] + q, c[1] + y]; } } }
    /* Bruchteile eines Bildpunkts über eine Parabel */
    const sub = (a, b, c) => { const n = a - 2 * b + c; return n > 1e-6 && a < 1e8 && c < 1e8 ? Math.max(-.5, Math.min(.5, (a - c) / (2 * n))) : 0; };
    const d = [best[0] + sub(D(0, best[0] - 1, best[1]), e, D(0, best[0] + 1, best[1])), best[1] + sub(D(0, best[0], best[1] - 1), e, D(0, best[0], best[1] + 1))];
    flat.sort((a, b) => a - b); const bad = e > 17 || flat[70] - flat[0] < 1.1; this.lost = bad ? this.lost + 1 : 0;   // glatte Wand oder zu schnell geschwenkt
    const old = [...this.pos]; if (e < 30) { this.d = d; this.pos = [this.from[0] + d[0] / L, this.from[1] + d[1] / L]; }
    const dt = last ? Math.max(8, t - last[0]) / 1000 : .033; this.speed += (Math.hypot(this.pos[0] - old[0], this.pos[1] - old[1]) / dt - this.speed) * .4;
    if (Math.abs(d[0]) > W * .22 || Math.abs(d[1]) > H * .22 || e > 11) { this.key = B; this.from = [...this.pos]; this.d = [0, 0]; }
    note();
  }
  /** Stand zur Zeit t */
  at(t) {
    const h = this.hist; if (!h.length) return [0, 0];
    for (let i = h.length - 1; i > 0; i--) if (h[i - 1][0] <= t) { const a = h[i - 1], b = h[i], k = Math.min(1, Math.max(0, (t - a[0]) / Math.max(1, b[0] - a[0]))); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
    return [h[0][1], h[0][2]];
  }
}
