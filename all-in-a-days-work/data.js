// Unpacks rome.bin.gz, which workshop/bake.py makes.
export async function load() {
  const r = await fetch('rome.bin.gz');
  if (!r.ok) throw new Error('rome.bin.gz ' + r.status);
  // some servers unpack it on the way
  let raw = await r.arrayBuffer();
  if (new Uint8Array(raw, 0, 2)[0] === 0x1f) raw = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new DataView(raw).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n)));
  const block = k => { const [o, l] = meta.blocks[k]; return raw.slice(4 + n + o, 4 + n + o + l); };
  const U = meta.unit;

  const lines = [], v = new DataView(block('roads'));
  for (let o = 0; o < v.byteLength;) { const k = v.getUint8(o), c = v.getUint8(o + 1), p = new Float32Array(c * 2); o += 2; for (let i = 0; i < c * 2; i++, o += 2) p[i] = v.getInt16(o, true) * U; lines.push({ k, p }); }
  const poly = (name, flag) => { const v = new DataView(block(name)), out = []; for (let o = 0; o < v.byteLength;) { let hole = 0; if (flag) { hole = v.getUint16(o, true); o += 2; } const c = v.getUint16(o, true); o += 2; const p = new Float32Array(c * 2); for (let i = 0; i < c * 2; i++, o += 2) p[i] = v.getInt16(o, true) * U; out.push({ hole, p }); } return out; };
  const undelta = (name, w) => { const a = new Uint8Array(block(name)); for (let i = 0; i < a.length; i++) if (i % w) a[i] = a[i] + a[i - 1]; return a; };
  const heights = (name, w, lo, hi) => { const a = new Uint8Array(block(name)), f = new Float32Array(w * w); for (let i = 0, p = 0; i < w * w; i++) { if (i % w === 0) p = 0; p = p + a[i] + a[i + w * w] * 256 & 65535; f[i] = lo + p / 65535 * (hi - lo); } return f; };
  const f = [0, 1, 2, 3].map(i => undelta('field' + i, 256)), field = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < 65536; i++) for (let k = 0; k < 4; k++) field[i * 4 + k] = f[k][i];
  return {
    unit: U, tiles: meta.tiles, treeTiles: meta.treeTiles, churches: meta.churches, ancientRoads: meta.ancientRoads, ring: meta.ring, bridges: meta.bridges,
    buildings: block('buildings'), trees: block('trees'), lines, river: poly('river', true), walls: poly('walls', false),
    hInner: heights('hInner', 512, -20, 180), hOuter: heights('hOuter', 256, -20, 420),
    field, fieldOuter: undelta('fieldOuter', 256), greenInner: undelta('greenInner', 512), greenOuter: undelta('greenOuter', 512),
  };
}
