import { renderer } from './render.js';
import { story } from './story.js';
import { lettering, inscription } from './words.js';
import { player } from './sound.js';

const $ = s => document.querySelector(s), canvas = $('canvas'), sorry = text => { $('#sorry').textContent = text; document.body.classList.add('sorry'); };
const settings = new URLSearchParams(location.hash.slice(1)); // at=form, size=0.7, still
const R = renderer(canvas);
if (!R) sorry('The angel came, but this browser can’t draw it. It needs WebGL 2.');
else begin().catch(e => { console.error(e); sorry('Something went wrong with the angel. It is very sorry.'); });

async function begin() {
  const button = $('#sound'), sound = player(() => show.music, () => button.setAttribute('aria-pressed', sound.heard)), show = story({ say: (t, k) => letters.say(t, k), sound }), S = show.S, letters = lettering(R, t => { $('#aloud').textContent = t; });
  S.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let dpr = 1, wide = 1, stopped = false;
  const fit = () => { const w = innerWidth, h = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.6e6 / (w * h))); wide = w / h; R.resize(Math.max(2, Math.round(w * dpr)), Math.max(2, Math.round(h * dpr))); letters.resize(canvas.width, canvas.height, dpr); S.grass = w < 700 ? 9000 : 16000; S.motes = w < 700 ? 2500 : 4500; };
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); stopped = true; sorry('The graphics card has let go of the angel. Reload the page to see it again.'); });
  await Promise.all([document.fonts.load('40px Uncial'), document.fonts.load('40px Almendra')]).catch(() => {});
  await new Promise(done => { const look = () => R.ready() ? done() : setTimeout(look, 30); look(); });
  R.finish(); fit(); R.engrave(inscription()); if (settings.get('size')) R.size = +settings.get('size'); if (settings.get('at')) show.jump(settings.get('at'));

  /* sound: at once if the browser allows it, otherwise with the first touch */
  button.addEventListener('click', () => sound.toggle());
  if (navigator.userActivation?.hasBeenActive) sound.begin();
  document.addEventListener('visibilitychange', () => sound.rest(document.hidden));

  /* hands */
  const point = e => { S.pointer = [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2]; S.touching = true; };
  canvas.addEventListener('pointermove', point); canvas.addEventListener('pointerleave', () => { S.touching = false; });
  canvas.addEventListener('pointerdown', e => { if (e.button) return; sound.begin(); point(e); try { canvas.setPointerCapture(e.pointerId); } catch {} show.hold(); });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => { show.release(); if (e.pointerType === 'touch') S.touching = false; });
  addEventListener('keydown', e => { if (e.key === 'm' || e.key === 'M') sound.toggle(); else if ((e.key === ' ' || e.key === 'Enter') && e.target === canvas || e.key === ' ' && e.target === document.body) { e.preventDefault(); if (!e.repeat) { sound.begin(); show.hold(); } } }); addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') show.release(); });
  addEventListener('blur', show.release); canvas.addEventListener('contextmenu', e => e.preventDefault()); addEventListener('resize', () => { fit(); });

  /* the loop */
  const F = show.forms, road = [F.asItIs, F.oneEye, F.theSheep, F.flower, F.small, F.asItIs], ahead = road.slice(1).flatMap((f, i) => [[f, f], [road[i], f]]); // sent to the card one at a time, while it is still dark
  let before = performance.now(), t = 0, frame = 16;
  const loop = now => {
    if (stopped) return; requestAnimationFrame(loop); const gap = now - before; before = now; if (document.hidden) return; frame += (Math.min(gap, 100) - frame) * .06; const dt = Math.min(.05, Math.max(0, gap / 1000)); t += dt;
    const s = show.frame(t, dt, wide), said = letters.step(dt); s.post.uSay = [...said, 0, 0]; R.draw(s); sound.tick(); if (!settings.get('size') && S.lid < .01) R.settle(frame, S.day > .5); if (ahead.length && t > .5) R.warm(...ahead.shift());
  };
  document.body.classList.add('on'); requestAnimationFrame(loop); if (settings.size) globalThis.angel = { S, R, show, sound };
}
