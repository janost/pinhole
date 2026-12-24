// Boot, the frame loop, the title, the light and the camera. The wood itself is in scene.js, the trick is in grain.js.
import { GL } from './gl.js';
import { Grain } from './grain.js';
import { Scene } from './scene.js';
import { Walker } from './walker.js';
import { Life } from './life.js';
import { Sound } from './sound.js';
import { Camera } from './photo.js';
import { min, max, sqrt, floor, ceil, clamp, mix, ramp } from './math.js';

const $ = s => document.querySelector(s), canvas = $('canvas'), body = document.body, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let stopped = false; canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); stopped = true; body.className = 'lost'; });
/* The two tones, through the night and round again. Only the coin says which grain gets which. Seconds, dark, light. */
const TONES = [[0, '#18251f', '#bccaa3'], [150, '#182031', '#b0bdd0'], [330, '#231c2c', '#d0b6b8'], [480, '#2c1f19', '#dabb8a'], [640, '#18251f', '#bccaa3']].map(([t, a, b]) => [t, ...[a, b].map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255))]);
const tones = t => { t %= 640; const i = TONES.findIndex(k => k[0] > t), a = TONES[i - 1], b = TONES[i], u = ramp(b[0] - 50, b[0], t); return [1, 2].map(k => a[k].map((x, j) => mix(x, b[k][j], u))); };

export function start() {
  const G = new GL(canvas), grain = new Grain(G), scene = new Scene(G), sound = new Sound(), all = scene.all; let W = 0, H = 0, size = 2, coarse = 1;
  const walker = new Walker(all, canvas, { onFoot: wet => sound.mine(wet), onInput: how => { if (t0 < DARK) t0 = DARK; body.classList.add('walked'); used += how === 'wheel' ? 1 : 3; } }), life = new Life(all, sound), camera = new Camera(canvas, $('#tray')); life.onThud = a => walker.thud(a); let used = 0;

  /* A grain is two pixels wide on an ordinary screen: whole pixels of the real screen, always, or it would blur. */
  const fit = () => { const d = devicePixelRatio || 1, w = innerWidth, h = innerHeight, small = min(w, h) < 600, css = max(small ? 1.3 : 2, sqrt(w * h / 520000)) * coarse, n = max(1, Math.round(css * d)); size = n / d; const W1 = ceil(w / size), H1 = ceil(h / size); if (W1 === W && H1 === H) return; W = W1; H = H1; canvas.width = W; canvas.height = H; canvas.style.width = W * size + 'px'; canvas.style.height = H * size + 'px'; grain.size(W, H); title(); }; addEventListener('resize', fit);

  /* The title is cut out of the grain in big letters. Green marks the words that stop first. */
  const LINES = { wide: [['Can’t see', 0], ['the wood', 1], ['for the trees', 0]], tall: [['Can’t', 0], ['see the', 0], ['wood', 1], ['for the', 0], ['trees', 0]] };
  function title() {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = W; c.height = H; const L = LINES[W > H * 1.1 ? 'wide' : 'tall'], font = s => `900 ${s}px Rubik, "Arial Black", sans-serif`; g.font = font(100); const widest = max(...L.map(l => g.measureText(l[0]).width)), s = min(W * .9 / widest * 100, H * .84 / L.length / .98); g.font = font(s); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    L.forEach(([l, green], i) => { g.fillStyle = green ? '#ff0' : '#f00'; g.fillText(l, W / 2, H / 2 + (i - (L.length - 1) / 2) * s * .98 + s * .33); }); scene.setMask(c); }

  const CALM = [1, 0, 0, 0], DARK = 5.6; let t0 = 0, last = 0, slow = 0, cam = null, gust = CALM, begun = false, ready = false, signed = 0;
  document.fonts.load('900 40px Rubik').catch(() => {}).then(() => { ready = true; });
  const wind = () => { const g = life.gust; return g ? [...g.d, g.amp, g.at] : CALM; };

  /** One step of everything, dt seconds long. */
  function step(dt) {
    t0 += dt; const res = [W, H], aspect = W / H;
    if (t0 < DARK) { const up = 62 * dt, a = t0 > .5 && t0 < 4.9, b = t0 > 1.1 && t0 < 4.0; cam = null; grain.step(() => scene.title(res, [0, a ? up : 0, 0, b ? -up : 0])); }
    else {
      const was = cam || walker.step(dt, aspect); if (t0 > DARK + 1.7 && walker.auto && !still) walker.auto.on = true; if (still && walker.auto) walker.auto = null; cam = walker.step(dt, aspect);
      const quiet = !!walker.auto; let g0 = gust; if (!quiet) life.step(dt, cam); else life.cam = cam; gust = wind(); const g1 = g0[2] === gust[2] ? gust : g0 = CALM;
      const bits = life.fill(scene.bitA, scene.bitB, scene.MOST, dt); grain.step(() => scene.draw(res, was, cam, { beasts: life.beasts, bits, gust0: g0, gust1: g1, time: t0 % 1000, dt }));
      
      // the sign goes up when you first stop, and comes down once you have walked a little or read it twice
      if (!quiet) { if (!signed) { signed = t0; body.classList.add('begun'); } body.classList.toggle('hint', t0 - signed > 1.2 && t0 - signed < (used > 40 ? 0 : 22)); }
    }
  }
  /* The plates and the buttons keep to the same two tones. */
  let dyed = -9; const css = c => `rgb(${c.map(x => Math.round(x * 255)).join(' ')})`, plates = ([a, b], now) => { if (now - dyed < 1) return; dyed = now; const st = document.documentElement.style; st.setProperty('--dark', css(a)); st.setProperty('--light', css(b)); };
  const shoot = () => { if (!begun || stopped) return; sound.begin(); sound.snap(); used = 99; camera.take(t0 < DARK ? 'The title' : life.label(), size); };
  $('#photo').addEventListener('click', shoot); const bell = $('#sound'), toggle = () => bell.setAttribute('aria-pressed', sound.toggle()); bell.addEventListener('click', toggle);
  addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return; if (e.code === 'KeyP') shoot(); else if (e.code === 'KeyM') toggle(); else sound.begin(); }); addEventListener('pointerdown', e => { if (!e.target.closest?.('#sound')) sound.begin(); }); document.addEventListener('visibilitychange', () => sound.level());
  const api = { G, grain, scene, walker, life, sound, step, paint: null, get W() { return W; }, get H() { return H; }, get t() { return t0; }, set t(v) { t0 = v; }, get cam() { return cam; }, held: false, fit };

  const frame = now => {
    if (stopped) return; requestAnimationFrame(frame); now /= 1000; const gap = now - last, dt = clamp(gap, 1 / 200, 1 / 22); last = now;
    if (!begun) { try { if (!G.ready() || !ready) return; fit(); } catch (e) { return fail(e); } begun = true; body.classList.add('ready'); return; }
    if (api.held) return;
    // fewer, larger grains for a machine that can't keep up
    if (gap < .3) { slow = mix(slow, gap, .02); if (slow > .042 && coarse < 1.9) { coarse += .4; slow = 0; fit(); } }
    step(dt); if (api.paint) api.paint(); else { const two = tones(max(0, t0 - DARK)); grain.paint(...two); plates(two, now); } sound.tick(life, cam);
  };
  requestAnimationFrame(frame); return api;
}
const fail = e => { console.error(e); body.className = 'sorry'; };
try { const api = start(); if (/^#eye/.test(location.hash)) import('../workshop/eye.js').then(m => m.open(api)); } catch (e) { fail(e); }
