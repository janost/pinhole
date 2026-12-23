import { renderer } from './render.js';
import { sheet } from './land.js';
import { painter } from './paint.js';
import { crowd, spray } from './crowd.js';
import { wardrobe, labelling, signs } from './shirt.js';
import { story } from './story.js';
import { player } from './sound.js';
import { add, norm, min, max, sqrt, round, clamp } from './gl.js';

const $ = s => document.querySelector(s), canvas = $('canvas'), sorry = text => { if (text) $('#sorry').textContent = text; document.body.classList.add('sorry'); };
const hash = new URLSearchParams(location.hash.slice(1)); // at=act, size=0.7: for trying things out
const SAYS = { soak: ['Do not soak', 0], alone: ['Wash alone', 1], chase: ['Do not chase', 2], shrink: ['Some shrinkage may occur', 3], alike: ['Wash with like colours', 1], stretch: ['May stretch with wear', 4], tumble: ['Do not tumble', 5], wring: ['Do not wring', 6], line: ['Line dry', 7] };

let R = null; try { R = renderer(canvas); } catch (e) { console.warn(e.message); sorry(); }
if (R) begin().catch(e => { console.error(e); sorry('Something has gone wrong in the wash.'); });

async function begin() {
  const small = min(innerWidth, innerHeight) < 600, fixed = +hash.get('size') || 0, button = $('#sound'), tag = $('#tag'), sound = player(() => button.setAttribute('aria-pressed', sound.heard)); let stopped = false, aspect = 1;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); stopped = true; sorry('The graphics card has let go of the washing. Reload the page to hang it out again.'); });
  await Promise.all([document.fonts.load('700 40px Label'), document.fonts.load('500 40px Label')]).catch(() => {});
  const land = await sheet(R.G), paint = painter(R.G, small ? 1024 : 1536), many = crowd(land, paint, small ? 560 : 1000), drops = spray(land, paint), shirt = wardrobe(R.G, labelling()); many.drops = drops;
  await new Promise((done, no) => { const look = () => { if (stopped) return; try { R.ready() ? done() : setTimeout(look, 30); } catch (e) { no(e); } }; look(); });
  const fit = () => { const w = innerWidth, h = innerHeight, d = min(devicePixelRatio || 1, 2, sqrt(2.2e6 / (w * h))); aspect = w / h; R.resize(max(2, round(w * d)), max(2, round(h * d))); };
  R.size = fixed || .62; fit(); addEventListener('resize', fit);
  R.warm(); paint.clean(); shirt.dye([2.9, 4, 34, 1.5], [0, 0, 2.6, 0], [7, 0, 1, 2, 3, 4, 5, 6], paint.dye.now);
  const S = story({ land, paint, crowd: many, spray: drops, shirt, render: R }), jobs = Array.from({ length: shirt.layers }, (_, k) => () => shirt.hang(k, paint.dye.now));
  S.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; if (hash.get('at')) S.jump(hash.get('at'));

  /* hands: your finger goes under the sheet, and a tap flicks it */
  let ray = null, held = null; const aim = e => { const c = S.cam; if (!c) return; ray = [(e.clientX / innerWidth * 2 - 1) * c.w, (1 - e.clientY / innerHeight * 2) * c.h]; S.fresh = 1; S.busy = max(S.busy, 5); };
  const point = () => { if (!ray || !S.cam) return null; const c = S.cam, d = norm(add(add(c.x.map(v => v * ray[0]), c.y, ray[1]), c.z, -1)); S.ray = [c.eye, d]; return S.runners ? land.hit(c.eye, d) : null; };
  const flick = () => { const p = point(); if (p) S.flick(...p); };
  canvas.addEventListener('pointermove', aim); canvas.addEventListener('pointerleave', () => { if (held == null) ray = null; });
  canvas.addEventListener('pointerdown', e => { if (e.button || held != null) return; sound.begin(); held = e.pointerId; aim(e); S.press = true; try { canvas.setPointerCapture(e.pointerId); } catch {} flick(); });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => { if (e.pointerId !== held) return; held = null; S.press = false; if (e.pointerType !== 'mouse') ray = null; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('keydown', e => { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === 'm' || e.key === 'M') sound.toggle(); else if (e.key === ' ' && e.target !== button) { e.preventDefault(); sound.begin(); const was = ray; ray ||= [0, -.12 * S.cam.h]; flick(); ray = was; } });

  /* sound: at once if the browser allows it, otherwise with the first touch */
  button.addEventListener('click', () => sound.toggle()); if (navigator.userActivation?.hasBeenActive) sound.begin(); document.addEventListener('visibilitychange', () => sound.rest(document.hidden));

  let said = '', sayFor = 0; const say = dt => { if (S.said !== said) { said = S.said; const w = SAYS[said]; sayFor = w ? 6.5 : 0; if (w) { $('#tag path').setAttribute('d', signs[w[1]].d.join(' ')); $('#tag span').textContent = w[0]; $('#said').textContent = w[0]; } } sayFor -= dt; tag.classList.toggle('up', sayFor > 0 && sayFor < 6.2); };

  /* the loop. The picture begins small and grows for as long as the frames keep coming on time */
  let last = performance.now(), slow = 16.7, wait = 0; const best = small ? .9 : 1;
  const settle = dt => { wait += dt; if (fixed || wait < 2.2) return; const to = slow > 21.5 ? max(.42, R.size * .86) : slow < 17.8 && R.size < best ? min(best, R.size * 1.09) : R.size; if (to !== R.size) { if (to > R.size && R.failed && to > R.failed * .97 && S.t < R.until) return; if (to < R.size) { R.failed = R.size; R.until = S.t + 45; } R.size = to; R.fit(); } wait = 0; };
  const loop = now => {
    if (stopped) return; requestAnimationFrame(loop); const gap = now - last; last = now; if (document.hidden) return; const dt = clamp(gap / 1000, .001, .05); slow += (min(gap, 80) - slow) * .04;
    S.pointer = point(); paint.step(dt, land); S.frame(dt, aspect); R.draw({ ...S, land, landOn: S.land, shirt, shirtOn: S.shirt }); if (jobs.length) jobs.shift()(); sound.tick(S); say(dt); settle(dt);
  };
  document.body.classList.add('on'); requestAnimationFrame(loop); if (hash.size) globalThis.wash = { S, R, land, paint, many, shirt, drops, sound };
}
