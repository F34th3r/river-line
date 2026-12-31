// Beispielraum, wenn es keine Kamera gibt (zum Ansehen am Computer). Wird einfach gemalt.
export function room(c) {
  c.width = 720; c.height = 1280; const x = c.getContext('2d'); let px = 0, py = 0, tx = 0, ty = 0, t0 = 0;
  const box = (X, Y, w, h, f) => { x.fillStyle = f; x.fillRect(X, Y, w, h); };
  function draw(t) {
    if (!t0) t0 = t; const s = (t - t0) / 1000; tx = Math.sin(s * .35) * 90; ty = Math.sin(s * .5) * 26; px += (tx - px) * .06; py += (ty - py) * .06; x.save(); x.fillStyle = '#b9ad9c'; x.fillRect(0, 0, 720, 1280); x.translate(-px, -py);
    const g = x.createLinearGradient(0, -80, 0, 860); g.addColorStop(0, '#d8cdbb'); g.addColorStop(1, '#c4b7a3'); x.fillStyle = g; x.fillRect(-300, -100, 1320, 980); box(-300, 860, 1320, 26, '#efe9dc'); const f = x.createLinearGradient(0, 886, 0, 1400); f.addColorStop(0, '#8c6a48'); f.addColorStop(1, '#6a4c31'); x.fillStyle = f; x.fillRect(-300, 886, 1320, 520); x.strokeStyle = 'rgba(40,22,10,.3)'; x.lineWidth = 3; for (let i = -14; i < 20; i++) { x.beginPath(); x.moveTo(360 + i * 60, 886); x.lineTo(360 + i * 150, 1400); x.stroke(); }
    /* Fenster */ box(-120, 150, 250, 380, '#f6f2ea'); const w = x.createLinearGradient(0, 165, 0, 515); w.addColorStop(0, '#9fd0ee'); w.addColorStop(1, '#dff0f8'); x.fillStyle = w; x.fillRect(-105, 165, 220, 350); box(-2, 165, 12, 350, '#f6f2ea'); box(-105, 330, 220, 12, '#f6f2ea');
    /* Schrank */ box(520, 330, 300, 540, '#6d5139'); box(532, 342, 276, 160, '#8a6849'); box(532, 512, 276, 160, '#8a6849'); box(532, 682, 276, 178, '#8a6849'); box(560, 380, 34, 122, '#2f64b5'); box(598, 396, 28, 106, '#c22c2c'); box(630, 372, 38, 130, '#3b8a45'); box(690, 590, 60, 82, '#cbb48f');
    /* Lampe */ box(332, 330, 12, 540, '#3a3f44'); x.fillStyle = '#3a3f44'; x.beginPath(); x.ellipse(338, 872, 76, 15, 0, 0, 7); x.fill(); const l = x.createRadialGradient(338, 300, 10, 338, 300, 330); l.addColorStop(0, 'rgba(255,226,150,.75)'); l.addColorStop(1, 'rgba(255,226,150,0)'); x.fillStyle = l; x.fillRect(0, -40, 700, 700); x.fillStyle = '#f4dfa8'; x.beginPath(); x.moveTo(284, 220); x.lineTo(392, 220); x.lineTo(428, 356); x.lineTo(248, 356); x.fill();
    x.restore();
  }
  return { draw };
}
