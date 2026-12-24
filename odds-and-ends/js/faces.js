// The people. Each picture is 1080 by 630, with the head in the middle, 300 px high and 66 px from the top.
export const FACES = [
  { file: 'gerome', name: 'An Italian woman', by: 'Jean-Léon Gérôme, about 1847', wall: [.87, .85, .80] },
  { file: 'eutyches', name: 'Eutyches, a boy', by: 'Egypt, AD 100–150. Painter unknown.', wall: [.42, .20, .17] },
  { file: 'oniji', name: 'Ōtani Oniji III, in character', by: 'Tōshūsai Sharaku, 1794', wall: [.80, .62, .28] },
  { file: 'vermeer', name: 'A young woman', by: 'Johannes Vermeer, about 1666. Nobody knows who she was.', wall: [.55, .64, .68] },
  { file: 'pareja', name: 'Juan de Pareja', by: 'Diego Velázquez, 1650. He owned Pareja, and signed the papers to free him the same year.', wall: [.80, .77, .71] },
  { file: 'modigliani', name: 'A woman with red hair', by: 'Amedeo Modigliani, about 1917', wall: [.72, .74, .72] },
  { file: 'vincent', name: 'Vincent van Gogh', by: 'Himself, 1887', wall: [.55, .65, .72] },
  { file: 'bearded', name: 'A man with a beard', by: 'Egypt, AD 160–180. Painter unknown.', wall: [.83, .78, .70] },
  { file: 'official', name: 'A government official', by: 'Chae Yongshin, 1921', wall: [.52, .61, .50] },
  { file: 'rembrandt', name: 'Rembrandt van Rijn', by: 'Himself, 1660', wall: [.38, .40, .35] },
  { file: 'linen', name: 'A woman, on the linen she was buried in', by: 'Egypt, AD 138–192. Painter unknown.', wall: [.72, .47, .36] },
];

export async function fit(face) {
  const image = await createImageBitmap(await fetch(`faces/${face.file}.webp`).then(r => r.blob()));
  // In an upright window the picture hangs a bit lower and there is some wall above it.
  const lift = innerHeight > innerWidth * 1.2 ? .13 : 0;
  return { fill: .95 - lift, at(pw, ph) { const y = Math.round(ph * lift), h = ph - y, a = h / pw, vh = Math.min(630, Math.max(300 / .8, 300 * .98 * a), 1080 * a), vw = vh / a, x0 = 540 - vw / 2, y0 = Math.min(630 - vh, Math.max(0, 66 - vh * .11)); return pixels(pw, ph, x => { if (y) x.drawImage(image, x0, 0, vw, 8, 0, 0, pw, y + 1); x.drawImage(image, x0, y0, vw, vh, 0, y, pw, h); }); } };
}

// A photograph somebody gives us. It never leaves the page.
export async function fromPhoto(blob) {
  const image = await createImageBitmap(blob, { imageOrientation: 'from-image' }), iw = image.width, ih = image.height;
  return {
    title: { name: 'You', by: `${new Date().getFullYear()}. Painter unknown.`, wall: [.86, .85, .82] }, fill: .95,
    at(pw, ph) {
      const a = ph / pw, tall = ih / iw > a * 1.25;
      return pixels(pw, ph, x => {
        if (!tall) { const s = Math.max(pw / iw, ph / ih), w = pw / s, h = ph / s; x.drawImage(image, (iw - w) / 2, (ih - h) * .35, w, h, 0, 0, pw, ph); return; }
        // An upright photo in a wide window: the backdrop is the photo itself, stretched and out of focus.
        const vh = Math.min(ih * .88, iw * a * 2.8), w = iw * ph / vh, top = Math.min(ih - vh, ih * .05); const tiny = document.createElement('canvas'); tiny.width = 7; tiny.height = 5; const z = tiny.getContext('2d'); z.imageSmoothingQuality = 'high'; z.drawImage(image, 0, top, iw, vh, 0, 0, 7, 5); x.drawImage(tiny, 0, 0, 7, 5, -pw * .1, -ph * .1, pw * 1.2, ph * 1.2);
        const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = ph; const y = c.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(image, 0, top, iw, vh, 0, 0, w, ph); y.globalCompositeOperation = 'destination-in'; const g = y.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#0000'); g.addColorStop(.14, '#000'); g.addColorStop(.86, '#000'); g.addColorStop(1, '#0000'); y.fillStyle = g; y.fillRect(0, 0, w, ph); x.drawImage(c, (pw - w) / 2, 0);
      }, true);
    },
  };
}

function pixels(pw, ph, paint, even) {
  const c = document.createElement('canvas'); c.width = pw; c.height = ph; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; paint(x); const d = x.getImageData(0, 0, pw, ph).data, out = new Uint8Array(pw * ph * 3); let lo = 0, hi = 255;
  if (even) { const n = new Uint32Array(256); for (let p = 0; p < d.length; p += 4) n[(d[p] * 3 + d[p + 1] * 6 + d[p + 2]) / 10 | 0]++; let s = 0; const all = pw * ph; for (lo = 0; s < all * .01; lo++) s += n[lo]; s = 0; for (hi = 255; s < all * .01; hi--) s += n[hi]; if (hi - lo < 40) { lo = 0; hi = 255; } lo *= .45; hi = 255 - (255 - hi) * .45; }
  for (let p = 0, q = 0; p < d.length; p += 4, q += 3) for (let k = 0; k < 3; k++) out[q + k] = Math.min(255, Math.max(0, (d[p + k] - lo) / (hi - lo) * 246 + 14)); return out;
}
