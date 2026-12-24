// The fly's own thread. It unpacks the measured nervous system for the page to draw, then runs the cells, a millisecond of fly time at
// a time. The page tells it where the light is and what is being touched; it sends back who fired and where the eye thinks the light is.
const LATE = 8, QCAP = 49152, CAP = 32768;   // the simulator's own limits, matching mind.c
const SLOW = 40;                             // he is run this many times slower than life, or a thought would be over in a blink
const GAIN = .8, TIRE = 8, COOL = .99;       // how hard cells push each other and how fast they tire: turned up until a light reaches his legs
const PATCH = 60;                            // how many columns of the eye the light falls on
let api, drive, spikes, world, meta, nCells, edgeAt, edges;
let look = null, touch = null, alive = false, columns = [], seer, lit, litAt, leftAt, clock = 0;
let poke = { i: -1, left: 0 };               // one cell made to fire, because someone put a finger on it

const where = new URL('.', self.location ? self.location.href : 'file:///').href;   // paths are relative to this file, not the page
const un = async (name, count) => {          // the data files are packed small; the browser unpacks them
  const r = await fetch(where + '../data/' + name);
  if (!r.ok) throw new Error(name + ' ' + r.status);
  const all = +(r.headers && r.headers.get('content-length')) || 0; let got = 0;
  const seen = count && all ? r.body.pipeThrough(new TransformStream({ transform(b, to) { got += b.length; count(got / all); to.enqueue(b); } })) : r.body;
  return new Uint8Array(await new Response(seen.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
};
let told = ''; const tell = t => { if (t !== told) { told = t; postMessage({ doing: t }); } };
const asJson = async name => JSON.parse(new TextDecoder().decode(await un(name)));

// --- the shapes ------------------------------------------------------------------------------------
// Each axis is a list of steps from the point before, one byte each, with the long ones kept in a second list. The first point of
// every branch is where it really is, not a step.
function unpackShapes(bytes, meta, counts) {
  const n = meta.points, out = new Uint16Array(n * 3);
  let at = 0;
  for (let ax = 0; ax < 3; ax++) {
    const small = new Int8Array(bytes.buffer, bytes.byteOffset + at, n);
    const long = new Int16Array(bytes.slice(at + n, at + n + meta.escapes[ax] * 2).buffer);
    let e = 0, run = 0, left = 0, b = 0;
    for (let i = 0; i < n; i++) {
      const v = small[i], step = v === -128 ? long[e++] : v;
      if (left === 0) { left = counts[b++]; run = step & 0xffff; } else run = (run + step) & 0xffff;
      left--; out[i * 3 + ax] = run;
    }
    at += n + meta.escapes[ax] * 2;
  }
  return out;
}

// Which cells stand out as threads of their own. Drawn all alike, 166,694 cells are a solid lump; so some of each kind are drawn
// sharp and solid, and all the others are the glow they sit in.
const STANDOUT = { descending_neuron: .8, ascending_neuron: .5, vnc_motor: 1, cb_motor: 1, visual_projection: .16, visual_centrifugal: .4,
  cb_intrinsic: .085, vnc_intrinsic: .12, ol_intrinsic: .035, ol_sensory: .1, sensory_ascending: .3, vnc_sensory: .12, cb_sensory: .1 };

// Lays the shapes out for drawing: twelve bytes a point (place, distance along the wire from the cell body, which cell, which way the
// wire runs) and a list of points to join up, the standout cells first, each part in shuffled order so any slice of it is a fair one.
function arrange(pos, counts, starts, perCell, cells) {
  const n = meta.points, nBr = meta.branches, s = meta.scale;
  const verts = new ArrayBuffer(n * 12), v16 = new Uint16Array(verts), v32 = new Uint32Array(verts);
  const index = new Uint32Array(n + nBr), first = new Uint32Array(nCells), count = new Uint32Array(nCells), middle = new Float32Array(nCells * 3);
  const brOf = new Uint32Array(nCells), ptOf = new Uint32Array(nBr);
  for (let c = 0, b = 0; c < nCells; c++) { brOf[c] = b; b += perCell[c]; }
  for (let b = 0, i = 0; b < nBr; b++) { ptOf[b] = i; i += counts[b]; }
  let seed = 12345; const chance = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const front = [], rest = [];
  for (let c = 0; c < nCells; c++) (chance() < (STANDOUT[meta.classes[cells[c * 8 + 2]]] ?? .2) ? front : rest).push(c);
  for (const l of [front, rest]) for (let c = l.length - 1; c > 0; c--) { const k = Math.floor(chance() * (c + 1)), t = l[c]; l[c] = l[k]; l[k] = t; }
  let at = 0, solid = 0;
  for (const list of [front, rest]) {
    for (const cell of list) {
      first[cell] = at; let mx = 0, my = 0, mz = 0, m = 0;
      for (let k = 0; k < perCell[cell]; k++) {
        const b = brOf[cell] + k, i0 = ptOf[b], c2 = counts[b]; let run = starts[b] * .5;
        for (let q = 0; q < c2; q++) {
          const i = i0 + q, a = (q ? i - 1 : i) * 3, z = (q < c2 - 1 ? i + 1 : i) * 3, o = i * 3;
          if (q) run += Math.hypot(pos[o] - pos[a], pos[o + 1] - pos[a + 1], pos[o + 2] - pos[a + 2]) / s;
          let tx = pos[z] - pos[a], ty = pos[z + 1] - pos[a + 1], tz = pos[z + 2] - pos[a + 2];
          if (tz < 0) { tx = -tx; ty = -ty; tz = -tz; }                       // a wire has no front, so half the directions are enough
          const l = Math.abs(tx) + Math.abs(ty) + tz || 1;
          v16[i * 6] = pos[o]; v16[i * 6 + 1] = pos[o + 1]; v16[i * 6 + 2] = pos[o + 2]; v16[i * 6 + 3] = Math.min(65535, run * 2) | 0;
          v32[i * 3 + 2] = (cell | Math.round((tx / l * .5 + .5) * 127) << 18 | Math.round((ty / l * .5 + .5) * 127) << 25) >>> 0;
          mx += pos[o]; my += pos[o + 1]; mz += pos[o + 2]; m++; index[at++] = i;
        }
        index[at++] = 0xffffffff;            // "lift the pen": the next point starts a new branch
      }
      if (m) { middle[cell * 3] = mx / m / s + meta.origin[0]; middle[cell * 3 + 1] = my / m / s + meta.origin[1]; middle[cell * 3 + 2] = mz / m / s + meta.origin[2]; }
      count[cell] = at - first[cell];
    }
    if (list === front) solid = at;
  }
  return { verts, index: index.subarray(0, at), first, count, middle, solid };
}

// --- the outside of the fly ------------------------------------------------------------------------
function unpackBody(b, info) {
  const n = info.points, m = info.corners, verts = new ArrayBuffer(n * 10), v = new Uint8Array(verts), index = new Uint32Array(m);
  for (let k = 0; k < 10; k++) for (let i = 0, o = k * n; i < n; i++) v[i * 10 + k] = b[o + i];
  const a = 10 * n; let top = 0;
  for (let i = 0; i < m; i++) { index[i] = top - (b[a + i] | b[a + m + i] << 8 | b[a + 2 * m + i] << 16); if (index[i] === top) top++; }
  return { verts, index };
}

// --- the simulator ---------------------------------------------------------------------------------
// wire.bin: how many connections, what the sixteen strengths stand for, partners per cell, synapses per cell, the order the cells are
// listed in, then every partner as a step from the one before, and every strength.
async function begin(cells, w) {
  const m = new Uint32Array(w.slice(0, 4).buffer)[0], level = w.slice(4, 20); let at = 20;
  const degree = new Uint16Array(w.slice(at, at + nCells * 2).buffer); at += nCells * 2;
  const ears = w.subarray(at, at += nCells), o = at; at += nCells * 3; const g = at, l = at + m * 3;
  const memory = new WebAssembly.Memory({ initial: Math.ceil(((nCells + 1) * 4 + m * 4 + nCells * 24 + LATE * QCAP * 4 + CAP * 4 + (1 << 22)) / 65536) });
  api = (await WebAssembly.instantiateStreaming(fetch(where + 'mind.wasm'), { env: { memory } })).instance.exports;
  let p = api.heap(); const take = b => { p = (p + 3) & ~3; const q = p; p += b; return q; };   // the module keeps its own stack at the bottom
  const pStart = take((nCells + 1) * 4), pEdge = take(m * 4), pSign = take(nCells), pV = take(nCells * 4), pG = take(nCells * 4), pAd = take(nCells * 4),
    pDr = take(nCells * 4), pEar = take(nCells * 4), pRest = take(nCells), pFired = take(nCells), pQ = take(LATE * QCAP * 4), pSp = take(CAP * 4);
  edgeAt = new Uint32Array(memory.buffer, pStart, nCells + 1); edges = new Uint32Array(memory.buffer, pEdge, m);
  const sign = new Uint8Array(memory.buffer, pSign, nCells), ear = new Float32Array(memory.buffer, pEar, nCells), order = new Uint32Array(nCells);
  for (let i = 0; i < nCells; i++) order[i] = w[o + i] | w[o + nCells + i] << 8 | w[o + 2 * nCells + i] << 16;
  for (let i = 0; i < nCells; i++) edgeAt[order[i] + 1] = degree[i];
  for (let i = 0; i < nCells; i++) { edgeAt[i + 1] += edgeAt[i]; sign[i] = cells[i * 8 + 1]; ear[i] = Math.pow(Math.max(60, 2 ** (ears[i] / 12)) / 1000, -.5); }
  for (let i = 0, e = 0; i < nCells; i++) {
    let to = 0, put = edgeAt[order[i]];
    for (let k = degree[i]; k > 0; k--, e++) { to += w[g + e] | w[g + m + e] << 8 | w[g + 2 * m + e] << 16; edges[put++] = order[to] << 8 | level[w[l + e]]; }
  }
  api.wire(nCells, CAP, pStart, pEdge, pSign, pV, pG, pAd, pDr, pRest, pFired, pQ, pSp, pEar);
  drive = new Float32Array(memory.buffer, pDr, nCells); spikes = new Uint32Array(memory.buffer, pSp, CAP);
  api.tune(GAIN, 1, TIRE, COOL, 0);
  const reach = new Uint16Array(nCells); for (let i = 0; i < nCells; i++) reach[i] = edgeAt[i + 1] - edgeAt[i];
  return reach;
}

// --- what he picks up ------------------------------------------------------------------------------
// Where a light lands, the receptors and the Mi1 cells of those columns fire, hard at first and then hardly at all, because an eye
// answers to change. Where it has just left, the L2 and L3 cells do. Everything past those cells is up to the wiring.
function prepare(cells) {
  const type = i => meta.types[cells[i * 8 + 4] | cells[i * 8 + 5] << 8 | cells[i * 8 + 6] << 16] || '';
  seer = new Int16Array(nCells).fill(-1);
  columns = world.columns.map((c, k) => { const on = [], off = []; for (const i of c.slice(6)) { const t = type(i); if (t === 'Mi1' || t[0] === 'R') on.push(i); else if (t === 'L2' || t === 'L3') off.push(i); if (t === 'Mi1') seer[i] = k; } return { x: c[3], y: c[4], z: c[5], on, off }; });
  lit = new Uint8Array(columns.length); litAt = new Float64Array(columns.length); leftAt = new Float64Array(columns.length).fill(-1e9);
}
const near = new Float32Array(4096), nearSort = new Float32Array(4096);
function senses(ms) {
  clock += ms; let edge = 2;
  if (look) {                               // the columns that point closest to where the light is; there is always a closest
    for (let c = 0; c < columns.length; c++) nearSort[c] = near[c] = columns[c].x * look[0] + columns[c].y * look[1] + columns[c].z * look[2];
    edge = nearSort.subarray(0, columns.length).sort()[columns.length - PATCH];
  }
  let n = 0;
  for (let c = 0; c < columns.length; c++) {
    const on = look && near[c] >= edge ? 1 : 0, col = columns[c];
    if (on !== lit[c]) { lit[c] = on; if (on) { litAt[c] = clock; for (const i of col.off) drive[i] = 0; } else { leftAt[c] = clock; for (const i of col.on) drive[i] = 0; } }
    if (on) { n++; const d = .25 * Math.exp((litAt[c] - clock) / 40) + .008; for (const i of col.on) drive[i] = d; }
    else if (clock - leftAt[c] < 60) { const d = clock - leftAt[c] < 30 ? .2 : 0; for (const i of col.off) drive[i] = d; }
  }
  if (touch) { touch.left -= ms; const d = touch.left > 0 ? touch.push : 0; for (const i of touch.cells) drive[i] = d; if (!d) touch = null; }
  if (poke.left > 0) { poke.left -= ms; drive[poke.i] = poke.left > 0 ? .9 : 0; }
  return n;
}

// --- the loop --------------------------------------------------------------------------------------
let wall = 0, owed = 0; const aim = [0, 0, 0];
function tick() {
  if (!alive) return;
  const t = performance.now(); if (!wall) wall = t;
  owed = Math.min(owed + (t - wall) / SLOW, 4); wall = t;
  const ms = Math.floor(owed);
  if (ms > 0) {
    owed -= ms; const seen = senses(ms), out = spikes.slice(0, api.step(ms)); let sure = 0;
    // where his own eye cells say the light is: every Mi1 cell that fires votes for the way its column looks
    for (const i of out) { const k = seer[i]; if (k >= 0) { aim[0] += columns[k].x; aim[1] += columns[k].y; aim[2] += columns[k].z; } }
    sure = Math.hypot(aim[0], aim[1], aim[2]);
    postMessage({ spikes: out, clock: api.when(), seen, aim: [aim[0], aim[1], aim[2]], sure }, [out.buffer]);
    for (let k = 0; k < 3; k++) aim[k] *= Math.pow(.86, ms);
  }
  setTimeout(tick, 8);
}

self.addEventListener('unhandledrejection', e => postMessage({ oops: 'fly: ' + (e.reason && e.reason.message || e.reason) }));
self.addEventListener('error', e => postMessage({ oops: 'fly: ' + e.message }));

onmessage = async e => {
  const m = e.data;
  if (m.look !== undefined) { look = m.look; return; }
  if (m.hush !== undefined) { const was = alive; alive = !m.hush && !!api && !!lit; if (alive && !was) { wall = 0; tick(); } return; }
  if (m.touch) { if (!drive) return; if (touch) for (const i of touch.cells) drive[i] = 0; touch = { cells: (world.groups[m.touch] || []).filter((_, k) => k % 3 === 0), left: 40, push: .1 }; return; }
  if (m.poke !== undefined) {                // a short burst in one cell, and an answer about who it is wired to, strongest first
    if (!drive || !(m.poke >= 0 && m.poke < nCells)) return;
    if (poke.left > 0) drive[poke.i] = 0;
    poke = { i: m.poke, left: 26 };
    const to = Array.from(edges.subarray(edgeAt[m.poke], edgeAt[m.poke + 1])).sort((a, b) => (b & 255) - (a & 255)).map(x => x >>> 8);
    postMessage({ poked: m.poke, to: Uint32Array.from(to), clock: api.when() }); return;
  }
  if (!m.go) return;
  let drawn = false; const wiring = un('wire.bin', k => { if (drawn) tell('Connecting them, ' + Math.floor(k * 100) + '%'); }); wiring.catch(() => {});   // the picture does not need it
  asJson('body.json.gz').then(async info => { const b = unpackBody(await un('body.bin'), info); postMessage({ body: info, verts: b.verts, index: b.index }, [b.verts, b.index.buffer]); }).catch(err => postMessage({ oops: 'fly: ' + err.message }));
  meta = await asJson('meta.json.gz'); nCells = meta.cells;
  const [shape, table, cells, w] = await Promise.all([un('shape.bin', k => tell('Fetching his nerve cells, ' + Math.floor(k * 100) + '%')), un('branch.bin'), un('cells.bin'), asJson('world.json.gz')]);
  world = w;
  const counts = new Uint16Array(table.buffer, 0, meta.branches), starts = new Uint16Array(table.buffer, meta.branches * 2, meta.branches), perCell = new Uint16Array(table.buffer, meta.branches * 4, nCells);
  const laid = arrange(unpackShapes(shape, meta, counts), counts, starts, perCell, cells);
  postMessage({ shapes: 1, meta, cells, groups: world.groups, frame: world.frame, ...laid }, [laid.verts, laid.index.buffer, laid.first.buffer, laid.count.buffer, laid.middle.buffer]);
  drawn = true; const degree = await begin(cells, await wiring);
  prepare(cells);
  alive = true; postMessage({ ready: 1, degree }); tick();
};
