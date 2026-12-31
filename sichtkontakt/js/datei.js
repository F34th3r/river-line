// Zahlendateien (Netze, Waffen) laden und dabei den echten Fortschritt melden.
// In Claude liegen sie als Text (Base64) neben der Seite, weil dort nicht jeder Besucher .bin-Dateien bekommt. Auf einer eigenen Adresse sind es .bin-Dateien.
const HERE = new URL('..', import.meta.url).href, TEXT = document.querySelector('meta[name="dateien"]')?.content === 'text';
const SIX = new Uint8Array(256).fill(99); [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'].forEach((c, i) => { SIX[c.charCodeAt(0)] = i; });

/** name ohne Endung, z. B. „models/pose“, size in Bytes. onPart(0..1) */
export async function binary(name, size, onPart = () => {}) {
  const r = await fetch(`${HERE}${name}.${TEXT ? 'txt' : 'bin'}`); if (!r.ok) throw Error(`${name}: ${r.status}`);
  const out = new Uint8Array(size); let o = 0, acc = 0, bits = 0;
  const take = v => {
    if (!TEXT) { if (o + v.length > size) throw Error(`${name}: zu groß`); out.set(v, o); o += v.length; return; }
    for (let i = 0; i < v.length; i++) { const d = SIX[v[i]]; if (d > 63) continue; acc = (acc << 6 | d) & 0x3fff; bits += 6; if (bits > 7) { bits -= 8; if (o < size) out[o] = acc >> bits; o++; } }
  };
  if (r.body?.getReader) for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; take(value); onPart(Math.min(1, o / size)); }
  else take(new Uint8Array(await r.arrayBuffer()));
  if (o !== size) throw Error(`${name}: unvollständig, ${o} von ${size}`); onPart(1); return out.buffer;
}
