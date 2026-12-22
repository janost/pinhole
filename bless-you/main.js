// Direction: layout, the instrument, the Moon's moods, the sneeze, and who ends up with which hat.
(() => {
const { V, M } = BY, TAU = Math.PI * 2;
const $ = s => document.querySelector(s);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// name, inks (bands, bottom to top of the bottle), band length, does the Moon like it, how much it tickles
const SMELLS = [
  ['low tide', ['#0f5c63', '#7fd1b9', '#f2ead0', '#2b2440', '#c7d65a'], 1.2, -.5, .14],
  ['wet dog', ['#8a5a3c', '#f0cf9f', '#3b2430', '#f8efe0', '#c98f55'], 1, .6, .12],
  ['diesel ferry', ['#1d1a30', '#2e6fd8', '#f0502e', '#f7f0e6', '#7b3fa6'], .8, -.7, .22],
  ['hot tar', ['#17131f', '#ff5a1f', '#4a3f5c', '#ffd23c', '#17131f'], 1.3, .4, .16],
  ['football socks', ['#d8352c', '#fbf4ea', '#d8352c', '#fbf4ea', '#1f8a4c'], .7, -1, .2],
  ['Stilton', ['#f6eecb', '#2f5f9a', '#f6eecb', '#8fb4c4', '#ead77e'], 1.1, -.6, .2],
  ['old library', ['#7a2530', '#d3a04a', '#f3e4bf', '#2f5a44', '#b35a30'], .9, .7, .32],
  ['burnt toast', ['#2a1620', '#d07a2c', '#f8ca68', '#5e2c22', '#fff1d0'], 1, .1, .22],
  ['incense', ['#6a2c91', '#f2b91e', '#ecdff5', '#b01d62', '#2b1a4a'], 1.2, .4, .3],
  ['lavender drawer', ['#8f7be0', '#ddd3fc', '#5a46b0', '#b4e0a8', '#fbf4ea'], 1, 1, .1],
  ['cut grass', ['#1f9d4c', '#c2ec3e', '#0d5a3a', '#f6f9c8', '#59c93c'], .8, .9, .34],
  ['orange peel', ['#ff7a14', '#ffbf3a', '#fff3d6', '#f0371c', '#ffdc66'], .9, .8, .14],
  ['chip-shop vinegar', ['#f7e45a', '#fffbe0', '#c98a1a', '#7a3620', '#f2b91e'], .7, .2, .32],
  ['swimming baths', ['#19b7d8', '#e8fbff', '#0b5fb8', '#86e6e6', '#ffffff'], .8, -.2, .26],
  ['struck match', ['#ffe45a', '#ff3f1c', '#ffffff', '#3a2a6c', '#ff9a2e'], .6, .1, .36],
  ['black pepper', ['#17131f', '#fbf4ea', '#17131f', '#c0b6ca', '#e2465f'], .45, -.3, 1.6],
].map(([name, inks, len, like, tickle], i) => ({ i, name, inks: inks.map(rgb), css: inks, len, like, tickle, until: -9, held: 0, band: 0, heat: 0, speaking: false }));
const KEYS = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI'];
const SPAN = 40.96, RIB = 8192, DELAY = .55, FLIGHT = 1.5;

const canvas = $('#print'), gl = BY.createGL(canvas);
if (!gl) { document.body.classList.add('nogl'); return; }
const vao = gl.createVertexArray();
gl.bindVertexArray(vao);

const moon = new BY.Moon(gl), press = new BY.Press(gl), fluid = new BY.Fluid(gl), sound = new BY.Sound();
const tower = BY.buildTower(gl), vane = BY.buildVane(gl), rail = BY.buildRailing(gl), crowd = BY.buildCrowd(gl);
gl.bindVertexArray(vao);
const ribbon = { tex: BY.texture(gl, RIB, 1, 'rgba8', { wrap: gl.REPEAT, mips: true }) };
const S = { t: 0, W: 0, H: 0, dpr: 1, quality: 1, ptr: [0, 0], ptrS: [0, 0], lastTouch: -99, shake: 0, shock: -1, bend: [0, 0], vane: .6, vaneV: 0, rib: 0, burst: 0, sneezes: 0 };

// ---- layout ---------------------------------------------------------------
const L = {};
function layout() {
  const W = innerWidth, H = innerHeight, asp = W / H, tall = asp < 1;
  S.W = W; S.H = H;
  const want = Math.min(devicePixelRatio || 1, 2) * S.quality, cap = Math.sqrt(3.4e6 / (W * H));
  S.dpr = Math.min(want, cap);
  canvas.width = Math.round(W * S.dpr); canvas.height = Math.round(H * S.dpr);
  L.asp = asp; L.tall = tall; L.pitch = clamp(Math.min(W, H) / 190, 2.7, 5.6); // css px between engraved lines
  // the tower plane shows this many world units top to bottom
  const span = tall ? clamp(6.7 / asp, 9.3, 17) : clamp(9.3 * 1.45 / asp, 9.3, 10.8);
  L.fov = 2 * Math.atan(span / 2 / 15);
  L.eye = [0, 2.6, 15]; L.at = [0, -.72 + span / 2, 0];
  L.moon = tall ? [.05 * asp, .5 - .06 - .43 * asp, .43 * asp] : [(.605 - .5) * asp, .070, Math.min(.405, .29 * asp)];
  L.towerX = tall ? -.24 * asp * span : (.205 - .5) * asp * span;
  if (!tall) L.towerX = Math.max(L.towerX, -asp * span / 2 + 1.9);
  L.view = M.look(L.eye, L.at);
  L.proj = M.persp(L.fov, asp, .5, 60);
  L.fwd = V.norm(V.sub(L.at, L.eye)); L.right = V.norm(V.cross(L.fwd, [0, 1, 0])); L.up = V.cross(L.right, L.fwd);
  // railing
  const n = tall ? 8 : W < 900 ? 12 : 16, all = SMELLS.map((_, i) => i);
  L.bars = n === 16 ? all : n === 12 ? [0, 1, 2, 3, 4, 6, 9, 10, 11, 12, 14, 15] : [0, 1, 4, 6, 9, 11, 14, 15];
  const frac = tall ? .125 : .158, th = Math.tan(L.fov / 2);
  L.railZ = .82 / (2 * frac * th);
  const strip = tall ? 46 : 40; // css px kept for the labels
  L.strip = strip;
  const foot = at(0, -.5 + strip / H, L.railZ), wide = 2 * th * L.railZ * asp;
  L.railY = foot[1]; L.railW = foot[2]; L.bay = wide / n;
  // crowd: twelve people and a dog, spread over the width, in as many ranks as it takes
  const cd = tall ? 13 : 10.2, cw = 2 * th * cd * asp, step = cw * .94 / 12, rows = Math.max(1, Math.ceil(.50 / step));
  L.people = Array.from({ length: 12 }, (_, i) => {
    const r = i % rows, j = Math.sin(i * 91.7) * .5, z = 15 - cd - r * .75 + j * .35;
    const s = [1.0, .94, 1.05, .74, .98, 1.02, .92, .88, 1.07, .70, .99, .95][i] * 1.04;
    return { p: [(i - 5.5) * step + j * step * .3, -.05, z], s, yaw: Math.PI + Math.sin(i * 37.3) * .35 };
  });
  L.dog = { p: [(4.02 - 5.5) * step, -.05, 15 - cd + .9], s: .92, yaw: Math.PI + .5 };
  press.resize(canvas.width, canvas.height);
  fluid.resize(asp, Math.min(canvas.height, tall ? 760 : 540));
  moon.resize(L.moon[2] * 2.1 * canvas.height * .66);
  const st = document.documentElement.style;
  st.setProperty('--mx', (L.moon[0] / asp + .5) * 100 + 'vw'); st.setProperty('--my', (.5 - L.moon[1]) * H + 'px'); st.setProperty('--mr', L.moon[2] * H + 'px');
  st.setProperty('--rail', (strip + H * (frac + .055)).toFixed(0) + 'px');
  labels();
}
// world point at a screen position (screen heights from the middle) and view depth
const at = (x, y, d) => { const k = 2 * Math.tan(L.fov / 2) * d; return [0, 1, 2].map(i => L.eye[i] + L.fwd[i] * d + L.right[i] * x * k + L.up[i] * y * k); };
const toScreen = p => { const q = M.point(S.vp, p); return [q[0] * L.asp / 2, q[1] / 2]; };

const strip = $('#labels');
function labels() {
  strip.replaceChildren(...L.bars.map((i, k) => {
    const b = document.createElement('button'), s = SMELLS[i];
    b.type = 'button'; b.textContent = s.name; b.dataset.i = i; b.title = 'key ' + KEYS[i].slice(3); s.label = b; s.lit = false;
    b.style.width = 100 / L.bars.length + '%';
    b.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); e.stopPropagation(); wake(); press1(i, 'btn' + i); } });
    b.addEventListener('keyup', () => release('btn' + i));
    b.addEventListener('click', e => { if (!e.detail) { wake(); strikeBar(i, 1); } }); // assistive tech clicks without a pointer
    b.addEventListener('blur', () => release('btn' + i));
    return b;
  }));
  strip.style.height = L.strip + 'px';
}
const barX = k => (k + .5 - L.bars.length / 2) * L.bay;

// ---- the instrument -------------------------------------------------------
const holds = new Map(); // pointer or key -> smell
function press1(i, who) {
  const s = SMELLS[i];
  if (holds.get(who) === i) return;
  release(who);
  holds.set(who, i); s.held++;
  strikeBar(i, 1);
}
function release(who) { if (holds.has(who)) { SMELLS[holds.get(who)].held--; holds.delete(who); } }
function strikeBar(i, vel, wind) {
  const s = SMELLS[i], k = L.bars.indexOf(i);
  s.until = Math.max(s.until, S.t + .75); s.heat = 1; s.hitX = k < 0 ? 0 : barX(k);
  runs.push({ i, x: s.hitX, t: 0 });
  if (runs.length > 6) runs.shift();
  sound.strike(i, k < 0 ? 0 : (k + .5) / L.bars.length * 1.6 - .8, vel);
  if (wind) { s.until = S.t + 1.5; return; }
  caption(s);
  S.lastTouch = S.t; S.started = true;
}
const runs = [];
const barAt = px => clamp(Math.floor((px / S.W * 2 - 1 + S.railShift) * L.asp / 2 * (2 * Math.tan(L.fov / 2) * L.railZ) / L.bay + L.bars.length / 2), 0, L.bars.length - 1);
const inRail = y => y > S.H * (1 - (L.tall ? .19 : .225));

function wake() { sound.start(); S.idle = false; S.lastTouch = S.t; if (intro.t < intro.end) intro.rush = true; }
const drag = new Map();
canvas.addEventListener('pointerdown', e => {
  wake(); canvas.setPointerCapture(e.pointerId);
  const x = e.clientX, y = e.clientY;
  drag.set(e.pointerId, { x, y, rail: inRail(y) });
  if (inRail(y)) press1(L.bars[barAt(x)], e.pointerId);
  else if (overMoon(x, y)) pokeMoon();
});
strip.addEventListener('pointerdown', e => { // labels behave like the bars above them
  const b = e.target.closest('button'); if (!b) return;
  e.preventDefault(); wake(); canvas.setPointerCapture(e.pointerId);
  drag.set(e.pointerId, { x: e.clientX, y: e.clientY, rail: true });
  press1(+b.dataset.i, e.pointerId);
});
addEventListener('pointermove', e => {
  S.ptr = [(e.clientX / S.W - .5) * L.asp, .5 - e.clientY / S.H]; S.ptrT = S.t;
  const d = drag.get(e.pointerId);
  canvas.style.cursor = inRail(e.clientY) ? 'pointer' : overMoon(e.clientX, e.clientY) && brain.wantsBless ? 'pointer' : 'default';
  if (!d) return;
  if (d.rail) {
    const a = barAt(d.x), b = barAt(e.clientX), dir = Math.sign(b - a);
    for (let k = a + dir; dir && k !== b + dir; k += dir) press1(L.bars[k], e.pointerId);
  } else { // elsewhere the pointer is a comb through the air
    const dt = Math.max(8, e.timeStamp - (d.ts || e.timeStamp - 16)) / 1000;
    comb = { p: [S.ptr[0], S.ptr[1]], v: [clamp((e.clientX - d.x) / S.H / dt, -2.2, 2.2), clamp(-(e.clientY - d.y) / S.H / dt, -2.2, 2.2)], t: .09 };
  }
  d.x = e.clientX; d.y = e.clientY; d.ts = e.timeStamp;
});
const lift = e => { drag.delete(e.pointerId); release(e.pointerId); };
addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
addEventListener('blur', () => { for (const k of [...holds.keys()]) release(k); });
document.addEventListener('visibilitychange', () => { if (sound.on) document.hidden ? sound.ac.suspend() : sound.ac.resume(); });
let comb = null;
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'KeyM') { toggleSound(); return; }
  if ((e.code === 'Space' || e.code === 'Enter') && brain.wantsBless && e.target.tagName !== 'BUTTON') { e.preventDefault(); wake(); bless(); return; }
  const i = KEYS.indexOf(e.code);
  if (i < 0 || e.repeat) return;
  wake(); press1(i, e.code);
});
addEventListener('keyup', e => release(e.code));
const toggleSound = () => { sound.mute(!sound.muted); const b = $('#sound'); b.textContent = sound.muted ? 'sound off' : 'sound on'; b.setAttribute('aria-pressed', String(!sound.muted)); };
$('#sound').addEventListener('click', () => { sound.start(); toggleSound(); });
canvas.addEventListener('contextmenu', e => e.preventDefault());

const overMoon = (x, y) => { const p = [(x / S.W - .5) * L.asp, .5 - y / S.H]; return Math.hypot(p[0] - L.moon[0], p[1] - L.moon[1]) < L.moon[2]; };

// ---- words ----------------------------------------------------------------
const cap = $('#caption');
function caption(s) {
  const el = document.createElement('span');
  el.textContent = s.name;
  cap.querySelectorAll('span').forEach(o => o.classList.add('old'));
  const k = L.bars.indexOf(s.i); el.style.setProperty('--at', k < 0 ? .5 : (k / (L.bars.length - 1)).toFixed(3));
  cap.append(el);
  setTimeout(() => el.classList.add('old'), 1100); setTimeout(() => el.remove(), 2700);
  document.body.classList.add('played');
}
const note = $('#note');
function say(text, secs = 6) { note.querySelector('p').textContent = text; note.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => note.classList.remove('on'), secs * 1000); }
// the diagram: hats above, heads below, and a line from each hat to where it landed
function chart(from, on) {
  const x = k => 12 + k * 18, svg = note.querySelector('svg');
  const wires = on.map((to, h) => { const a = x(from[h]), b = x(to); return `<path class="under" d="M${a} 20C${a} 62 ${b} 52 ${b} 96"/><path style="--d:${h * .09}s" stroke="${BY.HATS[h][h === 0 || h === 5 ? 2 : 1]}" pathLength="1" d="M${a} 20C${a} 62 ${b} 52 ${b} 96"/>`; }).join('');
  const tops = on.map((_, h) => `<path fill="${BY.HATS[h][1]}" d="M${x(from[h]) - 7} 16h14v-3h-3l-1-9h-6l-1 9h-3z"/>`).join('');
  const heads = COATS.map((c, k) => `<circle cx="${x(k)}" cy="103" r="6" fill="${c}"/>`).join('');
  svg.innerHTML = wires + tops + heads;
}

// ---- ribbon: which ink left the bottle at which moment ----------------------
let band = { end: 0, c: null };
const px = new Uint8Array(RIB * 4);
function writeRibbon(t) {
  let a = Math.floor(S.rib), b = Math.floor(t / SPAN * RIB);
  if (b <= a) return;
  if (b - a > 512) a = b - 512;
  const n = b - a, out = S.burst > 0, on = out ? recent.map(i => SMELLS[i]) : SMELLS.filter(s => s.held > 0 || s.until > t);
  for (let k = 0; k < n; k++) {
    const tt = (a + k) / RIB * SPAN;
    if (tt >= band.end) {
      if (on.length) {
        const s = on[S.turn = ((S.turn || 0) + 1) % on.length], j = s.band++ % s.inks.length;
        band = { end: tt + (out ? .30 : 1) * s.len * (.035 + .10 * Math.pow(Math.random(), 1.6)) * (j % 2 ? .7 : 1.15), c: s.inks[j] };
      } else band = { end: tt + .01, c: null };
    }
    const c = band.c;
    px[k * 4] = c ? c[0] * 255 : 0; px[k * 4 + 1] = c ? c[1] * 255 : 0; px[k * 4 + 2] = c ? c[2] * 255 : 0; px[k * 4 + 3] = c ? 255 : 0;
  }
  gl.bindTexture(gl.TEXTURE_2D, ribbon.tex);
  const x = a % RIB, first = Math.min(n, RIB - x);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, x, 0, first, 1, gl.RGBA, gl.UNSIGNED_BYTE, px, 0);
  if (first < n) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n - first, 1, gl.RGBA, gl.UNSIGNED_BYTE, px, first * 4);
  gl.generateMipmap(gl.TEXTURE_2D);
  S.rib = b;
  if (on.length && !out) for (const s of on) emitted.push({ t, i: s.i, w: (n / RIB * SPAN) / on.length });
  while (emitted.length && emitted[0].t < t - 6) emitted.shift();
}
const emitted = [], recent = [9, 11, 13]; // the last few smells it took in come back out in the sneeze
const airAt = (t, w = .06) => emitted.some(e => Math.abs(e.t - t) < w);

// ---- twelve seas, twelve hats ----------------------------------------------
const derange = now => { // a fresh arrangement in which nothing stays where it is
  for (;;) { const p = now.slice(); for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } if (p.every((x, i) => x !== now[i])) return p; }
};
const seas = { at: BY.SEAS.map((_, i) => i), from: null, t: 9 };
const hats = { on: Array.from({ length: 12 }, (_, i) => i), fly: null }; // on[hat] = head
const slotR = i => { const s = BY.SEAS[i]; return Math.hypot(s[4], s[5]); };
function placeSeas(dt) {
  seas.t += dt;
  BY.SEAS.forEach((s, i) => {
    const a = seas.from ? BY.SEAS[seas.from[i]] : s, b = BY.SEAS[seas.at[i]];
    const k = seas.from ? ss(.1 + (i % 4) * .18, 2.5 + (i % 5) * .16, seas.t) : 1, mx = lerp(a[2], b[2], k), my = lerp(a[3], b[3], k);
    const dx = b[2] - a[2], dy = b[3] - a[3], bow = Math.sin(k * Math.PI) * .38 * (i % 2 ? 1 : -1);
    const fit = clamp(1.25 * slotR(seas.at[i]) / slotR(i), .72, 1.12), fit0 = seas.from ? clamp(1.25 * slotR(seas.from[i]) / slotR(i), .72, 1.12) : fit;
    const z = lerp(fit0, fit, k) * (1 - .30 * Math.sin(k * Math.PI));
    let x = mx - dy * bow, y = my + dx * bow; const r = Math.hypot(x, y); if (r > 1.02) { x *= 1.02 / r; y *= 1.02 / r; }
    moon.sea.set([x, y, s[4] * z, s[5] * z], i * 4);
    moon.seaRot[i] = s[6] + Math.sin(k * Math.PI) * 2;
  });
}
function hatPose(h, t) {
  const seat = i => { const q = L.people[i], b = bob(i); return { p: [q.p[0], q.p[1] + (1.728 * q.s) * b.sq, q.p[2]], s: q.s, yaw: q.yaw }; };
  const f = hats.fly, B = seat(hats.on[h]);
  if (!f) return { ...B, rx: -.05, rz: 0 };
  const A = seat(f.from[h]), d = f.dur[h], u = clamp((t - f.delay[h]) / d);
  if (u >= 1) { const q = t - f.delay[h] - d, bump = Math.exp(-q * 7) * Math.sin(q * 26) * .12; if (!f.landed[h]) { f.landed[h] = 1; sound.plop(B.p[0] / 5, h); L.people[hats.on[h]].hit = S.t; } return { ...B, p: [B.p[0], B.p[1] + Math.abs(bump) * .4, B.p[2]], rx: -.05 + bump, rz: bump * .7 }; }
  if (u <= 0) return { ...A, rx: -.05, rz: 0 };
  const e = u * u * (3 - 2 * u), up = Math.pow(Math.sin(Math.PI * Math.pow(u, .62)), 1.0), a = f.spin[h];
  return {
    p: [lerp(A.p[0], B.p[0], e) + Math.sin(u * Math.PI) * f.side[h] + Math.sin(u * 9 + h) * .35 * (1 - u), lerp(A.p[1], B.p[1], e) + up * f.high[h], lerp(A.p[2], B.p[2], e) + Math.sin(u * Math.PI) * f.near[h]],
    s: lerp(A.s, B.s, e), yaw: B.yaw + a[0] * (1 - u) * (1 - u), rx: a[1] * (1 - u) * Math.min(1, u * 5), rz: a[2] * (1 - u) * Math.min(1, u * 5),
  };
}
function bob(i) {
  const q = L.people[i], since = S.t - (S.sneezeAt || -99), duck = since > 0 && since < 2.4 ? Math.exp(-since * 1.6) * .16 : 0;
  const hit = q.hit ? Math.exp(-(S.t - q.hit) * 9) * .05 : 0;
  return { sq: 1 + Math.sin(S.t * (.7 + i * .043) + i * 2) * .004 - duck - hit };
}

// ---- the Moon's mind --------------------------------------------------------
const brain = { mode: 'asleep', t: 0, tickle: 0, mood: 0, wantsBless: false, sinceAir: 99, breath: 0, breathing: false, blink: 3, gaze: [0, 0], drowse: 0, arrived: 0 };
const face = moon.f, aim = { ...face };
const rate = { face: 1.5, lidL: 7, lidR: 7, brow: 5, frown: 5, sniff: 7, open: 7, smile: 3.5, puff: 6, blush: 1.6, gx: 6, gy: 6, yaw: 2.6, pitch: 4, roll: 2.5 };
const set = o => Object.assign(aim, o);
function mode(m) { brain.mode = m; brain.t = 0; brain.flags = {}; }
const once = (k, at) => brain.t >= at && !brain.flags[k] && (brain.flags[k] = 1);

function think(dt) {
  const b = brain, t = S.t;
  b.t += dt;
  // what is arriving at the nose now left the horn a flight ago
  let like = 0, tick = 0, amt = 0;
  for (const e of emitted) if (!e.eaten && e.t < t - DELAY - FLIGHT) { e.eaten = 1; amt += e.w; if (recent[recent.length - 1] !== e.i) { const k = recent.indexOf(e.i); if (k >= 0) recent.splice(k, 1); recent.push(e.i); if (recent.length > 5) recent.shift(); } like += SMELLS[e.i].like * e.w; tick += SMELLS[e.i].tickle * e.w; }
  if (amt > 0) { b.sinceAir = 0; b.mood += (like / amt - b.mood) * (1 - Math.exp(-amt * 4)); if (b.mode === 'awake') b.tickle += tick * .62; b.arrived += amt; } else b.sinceAir += dt;
  b.tickle = Math.max(0, b.tickle - dt * .006);

  const rot = [clamp((S.ptrS[0] - L.moon[0]) * .62, -.42, .42), clamp(-(S.ptrS[1] - L.moon[1]) * .55, -.26, .26)];
  const looking = t - (S.ptrT ?? -99) < 5;
  b.blink -= dt; if (b.blink < -.13) b.blink = 1.6 + Math.random() * 4.2;
  const lid = b.blink < 0 ? 1 : 0;

  switch (b.mode) {
    case 'asleep':
      set({ face: 0, lidL: 1, lidR: 1, brow: 0, frown: 0, sniff: 0, open: 0, smile: 0, puff: 0, blush: 0, gx: 0, gy: 0, yaw: 0, pitch: 0, roll: 0 });
      fluid.nose[2] = 0; fluid.gulp = 0;
      if (b.sinceAir < .2) { mode('waking'); }
      break;
    case 'waking': // the face comes up through the line, breathes in, then looks
      set({ face: 1, sniff: ss(.6, 1.5, b.t) * .9 });
      if (once('in', .7)) sound.breath(1.7, false, .5);
      pull(ss(.5, 1.2, b.t) * (1 - ss(2.1, 2.5, b.t)));
      if (b.t > 2.2) set({ lidL: .35 + lid, lidR: .5 + lid, sniff: .1, brow: .4 });
      if (b.t > 3.1) { b.breath = 2.4; mode('awake'); }
      break;
    case 'awake': {
      const smelling = b.sinceAir < .9;
      b.breath += dt;
      const cyc = 2.9;
      if (b.breath > cyc && smelling) { b.breath = 0; sound.breath(1.35, false, .4); b.hum = false; }
      const inn = smelling || b.breath < 1.5 ? ss(0, .35, b.breath) * (1 - ss(1.15, 1.6, b.breath)) : 0;
      pull(inn);
      if (b.breath > 1.7 && !b.hum && b.arrived > .25) { b.hum = true; b.arrived = 0; sound.hum(b.mood); b.feel = 1; }
      b.feel = Math.max(0, (b.feel || 0) - dt * .16);
      const m = b.mood, good = Math.max(0, m) * b.feel, bad = Math.max(0, -m) * b.feel, itch = ss(.55, 1, b.tickle);
      const g = looking ? [clamp((S.ptrS[0] - L.moon[0]) * 1.7, -1, 1), clamp((S.ptrS[1] - L.moon[1]) * 1.6, -1, 1)] : [Math.sin(t * .31) * .7 - .3, Math.sin(t * .43 + 1) * .4 - .2];
      set({
        face: 1, sniff: inn + .55 * itch * (.5 + .5 * Math.sin(t * 17)) + bad * .4,
        lidL: clamp(.16 + inn * .55 + good * .80 - bad * .05 + lid, 0, 1), lidR: clamp(.16 + inn * .55 + good * .80 + bad * .50 + lid, 0, 1),
        brow: .15 + inn * .6 + good * .5 - bad * .3 + itch * .5, frown: bad * 1.1 + itch * .35, smile: good * 1.05 - bad * 1.1, open: itch * .12, puff: bad * .25,
        gx: g[0], gy: g[1], yaw: rot[0] * (looking ? 1 : .3) - .10 * inn - bad * .18, pitch: rot[1] * (looking ? 1 : .3) - .10 * inn + .05 * bad, roll: good * .06 * Math.sin(t * 1.1) - bad * .06, blush: 0,
      });
      if (b.tickle >= 1) { mode('sneeze'); break; }
      if (b.sinceAir > 24) { b.drowse += dt; set({ lidL: 1, lidR: 1, smile: .3 }); if (b.drowse > 2.5) { b.drowse = 0; mode('asleep'); } } else b.drowse = 0;
      break;
    }
    case 'sneeze': {
      const q = b.t, tr = Math.sin(t * 47) * .02;
      if (once('ah1', 0)) sound.ah(false);
      if (q < .85) { set({ sniff: 1, brow: 1, open: .42, lidL: .55, lidR: .62, frown: .1, smile: 0, pitch: -.17, yaw: 0, roll: 0, gx: 0, gy: .3, puff: 0 }); pull(.7); }
      else if (q < 1.55) { set({ open: .10, brow: .5, lidL: .10, lidR: .10, sniff: .4, pitch: -.05, gx: Math.sin(q * 9) }); pull(0); }
      else if (q < 3.0) {
        if (once('ah2', 1.55)) sound.ah(true);
        const k = ss(1.55, 2.6, q);
        set({ open: .35 + .60 * k, brow: 1, frown: .4 * k, lidL: .3 + .62 * k, lidR: .3 + .62 * k, sniff: 1, pitch: -.12 - .24 * k + tr * k, roll: tr * k });
        pull(1.3 * k);
      } else {
        if (once('choo', 3.0)) sneeze();
        const k = q - 3;
        set({ open: k < .28 ? 1 : k < .6 ? .5 : .06, brow: k < .5 ? -.8 : .2, frown: k < .7 ? 1.2 : .2, lidL: k < 1.1 ? 1 : .35, lidR: k < 1.3 ? 1 : .5, sniff: k < .4 ? .8 : 0, pitch: k < .5 ? .36 : .06, roll: k < .5 ? .05 : -.03, smile: k < .7 ? -.6 : 0, puff: k < .15 ? .8 : 0, gx: Math.sin(k * 5) * .8, gy: 0 });
        fluid.nose[2] = 0; fluid.gulp = 0;
        if (k > 4) { mode('waiting'); b.wantsBless = true; document.body.classList.add('ask'); chart(b.hatsFrom, hats.on); say('Nobody has their own hat.', 16); }
      }
      break;
    }
    case 'waiting': { // it has manners and expects the same
      const late = ss(7, 10, b.t);
      set({ face: 1, open: 0, sniff: 0, puff: 0, frown: late * .7, brow: lerp(.75, -.2, late), smile: lerp(.12, -.7, late), lidL: .10 + late * .25 + lid, lidR: .10 + late * .35 + lid, gx: Math.sin(t * .8) * .10 + late * .8, gy: -.25, yaw: rot[0] * .5 - late * .22, pitch: .06, roll: .05 * Math.sin(t * .7) + late * .04 });
      if (b.t > 17) { b.wantsBless = false; document.body.classList.remove('ask'); b.mood = -1; b.feel = 1; b.arrived = 0; b.breath = 9; mode('awake'); b.sinceAir = 6; }
      break;
    }
    case 'blessed':
      set({ face: 1, smile: 1.1, blush: ss(.1, 1.2, b.t) * (1 - ss(5, 7, b.t)), lidL: b.t < .5 ? .1 : .92, lidR: b.t < .8 ? .1 : .92, brow: .7, frown: 0, open: 0, roll: .10 * Math.sin(b.t * 1.6), yaw: rot[0] * .5, pitch: .05, gx: 0, gy: 0 });
      if (once('hum', .5)) sound.hum(1);
      if (b.t > 7) { b.sinceAir = 4; b.breath = 9; b.arrived = 0; mode('awake'); }
      break;
  }
  const quick = b.mode === 'sneeze' && b.t > 3 && b.t < 3.4 ? 5 : 1;
  for (const k in rate) face[k] += (aim[k] - face[k]) * (1 - Math.exp(-dt * rate[k] * quick * (b.blink < 0 && k[0] === 'l' ? 3 : 1)));
}
const nosePos = () => { const R = L.moon[2]; return [L.moon[0] + (Math.sin(face.yaw) * 1.1) * R, L.moon[1] + (-.14 - Math.sin(face.pitch) * 1.1) * R]; };
function pull(k) {
  const n = nosePos();
  fluid.nose = [n[0] + L.asp / 2, n[1] + .5, 4.6 * k, L.moon[2] * 1.35];
  fluid.gulp = k * .35; fluid.gulpR = L.moon[2] * .22;
}
function sneeze() {
  sound.choo();
  const n = [L.moon[0], L.moon[1] - .46 * L.moon[2]], power = calm ? .35 : 1;
  S.burst = .55; S.burstIn = .10; S.burstAt = [n[0] + L.asp / 2, n[1] + .5]; S.power = power;
  for (const h of [...holds.keys()]) release(h);
  for (const s of SMELLS) s.until = -9;
  S.shock = 0; S.shockC = n; S.shake = power; S.sneezeAt = S.t; S.vaneV += 26; S.sneezes++;
  brain.tickle = 0; emitted.length = 0; brain.sinceAir = 9;
  seas.from = seas.at; seas.at = derange(seas.at); seas.t = 0;
  const from = brain.hatsFrom = hats.on, r = () => Math.random();
  hats.on = derange(from);
  const arr = f => Array.from({ length: 12 }, f);
  hats.fly = { t0: S.t, from, delay: arr(() => .12 + r() * .25), dur: arr(() => 2.5 + r() * 1.3), high: arr(() => (1.5 + r() * 2.6) * (L.tall ? 1.4 : 1)), side: arr(() => (r() - .65) * 2.4), near: arr(() => Math.pow(r(), 2.2) * 5 - .3), spin: arr(() => [(r() - .5) * 26, (r() - .5) * 24, (r() - .5) * 20]), landed: arr(() => 0) };
  dust.go();
}
function bless() {
  if (!brain.wantsBless) return;
  brain.wantsBless = false; document.body.classList.remove('ask');
  sound.bless(); mode('blessed');
  say(S.sneezes === 1 ? 'Twelve hats can all be wrong in 176,214,841 ways. That was one.' : `Sneeze ${S.sneezes}. Only ${(176214841 - S.sneezes).toLocaleString('en')} ways to go.`, 9);
}
$('#bless').addEventListener('click', () => { wake(); bless(); });
function pokeMoon() {
  if (brain.wantsBless) return bless();
  if (brain.mode === 'asleep') { emitted.push({ t: S.t - DELAY - FLIGHT - .1, i: 9, w: .02 }); }
}

// ---- moon dust, which smells of spent gunpowder ------------------------------
const dust = (() => {
  const N = 1300, d = new Float32Array(N * 4), v = new Float32Array(N * 3), buf = gl.createBuffer(), va = gl.createVertexArray();
  gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, d.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindVertexArray(vao);
  const prog = BY.program(gl, `layout(location=0) in vec4 a; uniform float uAsp,uPx; out float k; void main(){ k=a.w; gl_Position=vec4(a.x*2./uAsp,a.y*2.,0.,1.); gl_PointSize=max(1.,a.z*uPx); }`,
    `in float k; out vec4 o; void main(){ float r=length(gl_PointCoord-.5); float a=smoothstep(.5,.36,r); vec3 c=k<.5?vec3(.066,.050,.115):k<.8?vec3(.99,.88,.82):vec3(1.,.80,.22); o=vec4(c*a,a); }`);
  let live = 0;
  return {
    go() {
      live = 7;
      const [cx, cy] = S.shockC;
      for (let i = 0; i < N; i++) {
        const a = Math.random() * TAU, s = Math.pow(Math.random(), .7) * 3.4 + .1, r = Math.random() * .06;
        d.set([cx + Math.cos(a) * r, cy + Math.sin(a) * r, (1.1 + Math.pow(Math.random(), 6) * 15) / 900, Math.random()], i * 4);
        v.set([Math.cos(a) * s * 1.2, Math.sin(a) * s + .1, 1.6 + Math.random() * 2.2], i * 3);
      }
    },
    draw(dt) {
      if (live <= 0) return;
      live -= dt;
      for (let i = 0; i < N; i++) {
        const q = v[i * 3 + 2], k = Math.exp(-dt * q);
        v[i * 3] *= k; v[i * 3 + 1] = v[i * 3 + 1] * k - dt * .11;
        d[i * 4] += (v[i * 3] + Math.sin(S.t * 2 + i) * .012) * dt; d[i * 4 + 1] += v[i * 3 + 1] * dt;
      }
      gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      BY.use(gl, prog, { uAsp: L.asp, uPx: canvas.height * clamp(live) });
      gl.drawArrays(gl.POINTS, 0, N);
      gl.disable(gl.BLEND); gl.bindVertexArray(vao);
    },
  };
})();

// ---- opening: one line, then the sky, then the forge ---------------------------
const intro = { t: 0, end: 10.5, rush: false };

// ---- frame --------------------------------------------------------------------
function update(dt) {
  S.t += dt;
  intro.t += dt * (intro.rush && intro.t < intro.end ? 3.2 : 1);
  const t = S.t;
  for (let k = 0; k < 2; k++) S.ptrS[k] += (S.ptr[k] - S.ptrS[k]) * (1 - Math.exp(-dt * 3.2));
  // left alone, the wind plays
  if (intro.t > intro.end - 1.2 && t - S.lastTouch > (S.started ? 14 : 1.2) && t > (S.windAt || 0) && !brain.wantsBless && brain.mode !== 'sneeze') {
    const pool = [9, 11, 1, 13, 10, 6, 14, 3, 0, 8, 15], i = pool[(S.windN = (S.windN ?? -1) + 1) % pool.length];
    if (L.bars.includes(i)) strikeBar(i, .4, true);
    S.windAt = t + 3.4 + Math.random() * 1.8;
  }
  writeRibbon(t);
  for (const s of SMELLS) {
    s.heat = s.held > 0 || s.until > t ? Math.max(s.heat - dt * .8, .72) : s.heat * Math.exp(-dt * 2.2);
    const lit = s.heat > .5;
    if (lit !== s.lit && s.label) { s.lit = lit; s.label.style.color = lit ? s.css[s.i === 15 || s.i === 0 || s.i === 2 || s.i === 3 || s.i === 7 ? 1 : 0] : ''; }
    const speak = emitted.some(e => e.i === s.i && Math.abs(e.t - (t - DELAY)) < .05);
    if (speak !== s.speaking) { s.speaking = speak; sound.pipe(s.i, speak, -.45); }
  }
  for (const r of runs) r.t += dt;
  think(dt);
  placeSeas(dt);

  // camera leans a little with the pointer
  const lean = calm ? 0 : 1, open = 1 - ss(0, 7.5, intro.t);
  const eye = [L.eye[0] + S.ptrS[0] * .55 * lean, L.eye[1] + S.ptrS[1] * .35 * lean + open * .5, L.eye[2] + open * 1.2];
  const look = [S.ptrS[0] * .10 * lean, L.at[1] + open * .3, 0];
  S.eye = eye; S.vp = M.mul(L.proj, M.look(eye, look));
  const r0 = M.point(S.vp, [0, L.railY + .3, L.railW]);
  S.railShift = -r0[0];
  strip.style.transform = `translateX(${(r0[0] * S.W / 2).toFixed(1)}px)`;

  // the horn feeds the air
  const mouth = [tower.mouth[0] + L.towerX, tower.mouth[1], tower.mouth[2]], a = toScreen(mouth), b = toScreen(V.mad(mouth, tower.aim, .6));
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dir = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
  const n = nosePos(), to = [n[0] - a[0], n[1] - a[1]], tl = Math.hypot(...to), blow = airAt(t - DELAY) && S.shake < .3;
  const scale = 8.9 / (2 * Math.tan(L.fov / 2) * 15);
  S.jet = lerp(S.jet || 0, blow ? 1 : 0, 1 - Math.exp(-dt * 14));
  const sw = Math.sin(t * 2.3) * .30 + Math.sin(t * 5.1) * .22 + Math.sin(t * 9.7) * .10, j = [dir[0] * .25 + to[0] / tl * .75, dir[1] * .25 + to[1] / tl * .75], sp = (.62 + .1 * Math.sin(t * 7)) * clamp(tl / .62, .42, 1.1);
  const jv = [(j[0] - j[1] * sw) * sp, (j[1] + j[0] * sw) * sp];
  fluid.src.fill(0); fluid.srcR.fill(0);
  if (S.jet > .02) { fluid.src.set([a[0] + L.asp / 2, a[1] + .5, jv[0] * S.jet, jv[1] * S.jet], 0); fluid.srcR[0] = .046 * scale + .010; }
  if (S.jet > .02 && brain.mode !== 'sneeze') { // a draught towards the nose, stronger while it inhales
    const g = [(.18 + .30 * clamp(fluid.nose[2] / 4)) * clamp(tl / .5, .5, 1), .045 + .02 * scale];
    [.34, .66].forEach((f, k) => { const wv = Math.sin(t * 1.5 - k * 2.2) * .17, sd = Math.cos(t * 1.5 - k * 2.2) * .55, ux = to[0] / tl, uy = to[1] / tl; fluid.src.set([a[0] + to[0] * f + L.asp / 2 - to[1] * wv, a[1] + to[1] * f + .5 + to[0] * wv, (ux - uy * sd) * g[0], (uy + ux * sd) * g[0]], 8 + k * 4); fluid.srcR[2 + k] = g[1] * 1.4; });
  }
  fluid.jet = [a[0] + L.asp / 2, a[1] + .5, .040 * scale, blow ? 1 : 0]; fluid.jetDir = dir;
  if (comb) { fluid.src.set([comb.p[0] + L.asp / 2, comb.p[1] + .5, ...comb.v], 4); fluid.srcR[1] = .055; if ((comb.t -= dt) < 0) comb = null; }
  fluid.face = [L.moon[0] + L.asp / 2, L.moon[1] + .5, L.moon[2], .42 * face.face + 1.5 * ss(.7, 1.6, S.t - (S.sneezeAt ?? -99)) * (1 - ss(5, 7, S.t - (S.sneezeAt ?? -99)))];
  if (S.burst > 0 && (S.burstIn -= dt) < 0) {
    S.burst -= dt;
    const k = clamp(S.burst / .55);
    fluid.burst = [...S.burstAt, 95 * S.power * (.25 + .75 * k), .085 * (.7 + L.moon[2])];
    fluid.blast = [...S.burstAt, 26 * dt * S.power * k, .42];
  } else fluid.burst[2] = 0;
  const after = S.t - (S.sneezeAt ?? -99);
  fluid.damp = after > .6 && after < 4 ? 2.2 : .32;
  fluid.step(Math.min(dt, .033), t);

  if (S.shock >= 0) { S.shock += dt; if (S.shock > 2.2) S.shock = -1; }
  S.shake *= Math.exp(-dt * 2.4); if (S.shake < .004) S.shake = 0;
  const home = Math.round(S.vane / TAU) * TAU + .25 + Math.sin(t * .37) * .3;
  S.vaneV += ((home - S.vane) * (Math.abs(S.vaneV) < 5 ? 1.6 : 0) - S.vaneV * .7) * dt; S.vane += S.vaneV * dt;
}

const flat3 = a => new Float32Array(a.flat());
const HAT_TINT = BY.HATS.map(h => flat3([rgb(h[1]), rgb(h[2]), rgb(h[2]), rgb(h[3])]));
const COATS = ['#3a4a86', '#a8324a', '#4d7d52', '#e0a93c', '#5b3a78', '#c45a34', '#2f7f86', '#d77a94', '#46405e', '#6f9a3a', '#8a4b2e', '#38589c'];
const SKIN = ['#5a3423', '#e9b48e', '#a86a43', '#f0c4a0', '#3c2620', '#d99a6c', '#8a5232', '#f0c4a0', '#c98a5e', '#6b3f28', '#e9b48e', '#a86a43'];
const HAIR = ['#1f1722', '#c9692c', '#2a1a16', '#6b3a22', '#1f1722', '#e3b34a', '#efe6da', '#a33a1f', '#2a1a16', '#4a2a1c', '#cfc6cf', '#1f1722'];
const COAT_TINT = COATS.map((c, i) => flat3([rgb(c), rgb('#fbf4ea'), rgb(SKIN[i]), rgb(HAIR[i])]));
const DOG_TINT = flat3([rgb('#c98f55'), rgb('#8a5a3c'), rgb('#8a5a3c'), rgb('#c98f55')]);

const LIGHT = V.norm([-.50, .52, .69]);
function draw(dt) {
  const t = S.t, it = intro.t, grow = it > intro.end ? 99 : lerp(-1.4, 10.5, ss(3.2, 9.4, it));
  const light = LIGHT;
  moon.render(light);

  const sh = S.shake, tr = [Math.sin(t * 61) * sh * .012, Math.sin(t * 73 + 1) * sh * .012];
  const heatNone = { uHeat: 0, uRun: -99 }, tm = M.trs([L.towerX, 0, 0]);
  press.beginIron({
    uVP: S.vp, uEye: S.eye, uMoonDir: V.norm([.86, .30, -.18]), uTint: HAT_TINT[0], uRibbon: ribbon, uTime: t, uSpan: SPAN, uDelay: DELAY,
    uFlowEnd: tower.flowEnd, uGrow: grow, uHeat: 0, uGlow: 1, uRun: -99, uHeatCol: [1, .4, .1], uRunCol: [1, .4, .1], uBend: [0, 0, 0],
  });
  const since = S.t - (S.sneezeAt ?? -99), wob = Math.exp(-since * 1.1), bend = [-.9 * wob * Math.cos(since * 9), .35 * wob * Math.sin(since * 7), sh * Math.sin(t * 50) * .8];
  press.draw(tower.mesh, tm, { ...heatNone, uBend: bend });
  const vb = [L.towerX + .80 + bend[0] * 1.2, 7.60, .05 + bend[1] * 1.2], vg = it > 8.8 ? 99 : -1;
  press.draw(vane.base, M.trs([vb[0], 7.60, vb[2]], BY.VANE_YAW), { uBend: [0, 0, 0], uGrow: vg });
  press.draw(vane.nose, M.trs([vb[0], 7.88, vb[2]], S.vane), {});

  const cg = it > 7 ? 99 : -1, rise = ss(6.8, 9.2, it);
  L.people.forEach((q, i) => {
    const b = bob(i);
    press.draw(crowd.person, M.trs([q.p[0], q.p[1] - (1 - ss(0, 1, rise * 1.8 - i * .06)) * 2.4, q.p[2]], q.yaw, 0, 0, [q.s, q.s * b.sq, q.s]), { uTint: COAT_TINT[i], uGrow: cg });
  });
  press.draw(crowd.dog, M.trs([L.dog.p[0], L.dog.p[1] - (1 - rise) * 2, L.dog.p[2]], L.dog.yaw, 0, Math.sin(t * 9) * .006, L.dog.s), { uTint: DOG_TINT });
  for (let h = 0; h < 12; h++) {
    const q = hatPose(h, hats.fly ? t - hats.fly.t0 : 0);
    press.draw(crowd.hats[h], M.trs([q.p[0], q.p[1] - (1 - ss(0, 1, rise * 1.8 - h * .06)) * 2.4, q.p[2]], q.yaw, q.rx, q.rz, q.s), { uTint: HAT_TINT[h] });
  }
  if (hats.fly && t - hats.fly.t0 > 7) hats.fly = null;

  const rg = it > intro.end ? 99 : lerp(-.5, 9, ss(6.2, 9.8, it)), n = L.bars.length, sx = L.bay / BY.BAY;
  const jitter = k => sh * Math.sin(t * 80 + k * 5) * .012;
  const run = runs[runs.length - 1], runX = run && run.t < .5 ? run.x + (L.towerX * .4 - run.x) * ss(0, .5, run.t) : -99;
  const rc = run ? SMELLS[run.i].inks[1] : [1, 1, 1];
  for (let k = -1; k <= n; k++) press.draw(rail.bay, M.trs([(k - n / 2) * L.bay, L.railY + jitter(k) * .3, L.railW], 0, 0, 0, [sx, 1, 1]), { uGrow: rg, uHeat: 0, uRun: runX, uRunCol: rc });
  for (let k = -1; k <= n; k++) {
    if (k < 0 || k >= n) continue;
    const s = SMELLS[L.bars[k]], zing = s.heat > .5 ? Math.sin(t * 95) * (s.heat - .5) * .006 : 0;
    press.draw(rail.bars[s.i], M.trs([barX(k) + zing, L.railY + jitter(k), L.railW + .012], 0, 0, jitter(k + 3)), { uHeat: s.heat, uHeatCol: s.i === 15 || s.i === 0 ? s.inks[1] : s.inks[s.i === 3 || s.i === 2 || s.i === 7 ? 1 : 0], uRun: -99 });
  }
  press.endIron(vao);

  const R = L.moon[2] * (1 + S.shake * .05 * Math.sin(t * 24)), turns = Math.round(R * canvas.height / (L.pitch * S.dpr) / .98);
  press.print({
    uRes: [canvas.width, canvas.height], uDpr: S.dpr, uPitch: L.pitch, uTime: t, uSpan: SPAN, uSeed: 3, uMoonG: moon.G, uDye: fluid.dye.read, uRibbon: ribbon, uWarp: fluid.warp.read, uIron: press.plate,
    uMoon: [L.moon[0] - S.ptrS[0] * .012, L.moon[1] - S.ptrS[1] * .012, R], uTurns: turns, uDrawn: it > 6 ? 1e5 : turns * 1.5 * Math.pow(clamp(it / 6), 1.25), uSky: it > 7 ? 9 : ss(0, 1, (it - 2.6) / 4) * 1.7,
    uPlates: ss(4.6, 7.2, it), uFace: face.face, uPole: [0, -.0565], uHorizon: L.tall ? -.30 : -.245,
    uShock: S.shock >= 0 ? [...S.shockC, S.shock * 1.15, (calm ? .02 : .12) * Math.exp(-S.shock * 1.3)] : [0, 0, 9, 0], uShake: tr,
  });
  dust.draw(dt);
}

let last = 0, slow = 0, frames = 0;
function tick(now) {
  if (!BY.paused) {
    const dt = Math.min(.05, Math.max(.001, (now - last) / 1000 || .016)); last = now;
    update(dt); draw(dt);
    // step the resolution down once or twice if the machine is struggling
    frames++; if (frames > 40) { slow = slow * .96 + dt * .04; if (slow > .027 && S.quality > .55 && frames > 120) { S.quality *= .82; frames = 0; slow = .016; layout(); } }
  }
  requestAnimationFrame(tick);
}
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(layout, 120); });
layout();
Object.assign(BY, { S, L, layout, press, brain, intro, moon, SMELLS, hats, seas, sound, fluid, step(n, dt = 1 / 60) { for (let i = 0; i < n; i++) update(dt); draw(dt); }, press1, release, bless, wake });
document.body.classList.add('ready');
requestAnimationFrame(tick);
})();
