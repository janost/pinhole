// The loop, the pointer and the size of things.
import { gl, init } from './gl.js'; import { Stage, unpack } from './stage.js'; import { readSlots } from './man.js'; import { Show } from './show.js'; import { Sound } from './sound.js';
import { add, max, min } from './math.js';
const canvas = document.getElementById('c'), word = document.getElementById('word'), said = document.getElementById('said'), button = document.getElementById('sound');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sorry = s => { clearTimeout(late); word.textContent = s; }; let late = setTimeout(() => sorry('Laying the table'), 900);
async function start() {
  if (!init(canvas)) return sorry('He is painted with WebGL 2, and this browser hasn’t got any.');
  if (!('DecompressionStream' in window)) return sorry('He is packed in a way this browser cannot open. A newer one can.');
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; sorry('The graphics card has put him down. Reload to pick him up again.'); });
  let lost = false;
  const [larder] = await Promise.all([unpack('larder.pack'), document.fonts.load('40px Inscription').catch(() => 0), document.fonts.load('italic 40px "Inscription Italic"').catch(() => 0)]);
  const stage = new Stage(canvas, larder), sound = new Sound(), show = new Show(readSlots(larder.slots), sound); window.supper = { show, stage };
  show.calm = calm;
  /* size: as many pixels as the frame rate can pay for */
  let slow = 0, fast = 0, pace = 16, budget = 23, tried = 0, before = 0, frames = 0; const most = () => min(devicePixelRatio || 1, 2);
  const size = () => {
    const w = innerWidth, h = innerHeight, d = min(most(), Math.sqrt(2.4e6 / (w * h))), W = max(2, Math.round(w * d)), H = max(2, Math.round(h * d)); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const asp = w / h, half = max(2.66, 1.62 / asp), room = half * asp * .80, n = room > 2.6 ? 6 : room > 1.9 ? 5 : room > 1.15 ? 4 : 3; show.lay(n); show.gap = min(.80, room * 2 / n * 1.02); show.itemSize = min(.235, show.gap * .36); while (show.tray.length > n) show.tray.pop(); if (show.mode === 'sit' && show.tray.length && show.tray.length < n) show.refill(0);
  };
  addEventListener('resize', size); size(); stage.quality = min(.62, Math.sqrt(8.5e5 / (canvas.width * canvas.height))); const fixed = +new URLSearchParams(location.search).get('quality'); if (fixed) stage.quality = fixed; const least = min(.42, stage.quality), top = () => min(.95, Math.sqrt(1.35e6 / (canvas.width * canvas.height)));
  /* pointer: a ray from the seat through the glass */
  const ray = e => { const r = canvas.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = 1 - (e.clientY - r.top) / r.height * 2; return { xy: [x, y], x, y }; };
  const aim = p => { if (!stage.cam) return null; const c = stage.cam, d = add(add(stage.f, stage.r, p.x * c.th * stage.w / stage.h), stage.u, p.y * c.th), l = Math.hypot(...d); return { xy: p.xy, o: c.eye, d: d.map(v => v / l) }; };
  let at = null, touch = false;
  canvas.addEventListener('pointermove', e => { at = ray(e); touch = e.pointerType === 'touch'; });
  canvas.addEventListener('pointerdown', e => { if (e.button) return; at = ray(e); touch = e.pointerType === 'touch'; try { canvas.setPointerCapture(e.pointerId); } catch {} sound.wake(); show.touch = touch; const r = aim(at); if (r) { show.pointer = r; show.down(r); } });
  const up = e => { sound.wake(); show.up(); if (e.pointerType === 'touch') at = null; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', e => { if (!show.held) at = null; });
  addEventListener('keydown', e => { const n = +e.key, it = n ? show.tray[n - 1] : (e.key === ' ' || e.key === 'Enter') && document.activeElement !== button ? show.tray.find(x => x?.state === 'rest') : null; if (it?.state === 'rest') { sound.wake(); show.toMouth(it); show.idle = 0; e.preventDefault(); } });
  button.addEventListener('click', () => { sound.toggle(); button.setAttribute('aria-pressed', sound.on); });
  sound.changed = on => button.setAttribute('aria-pressed', on);
  let last = 0, spare = 0, wasTall = null;
  const frame = now => {
    if (lost) return; requestAnimationFrame(frame); if (document.hidden) { last = 0; return; }
    const gap = last ? now - last : 16.7; last = now; const dt = min(.05, gap / 1000);
    // Sharper while there is time to spare, softer when there isn't. If softer turns out no faster, the screen itself is slow, and that is that.
    if (gap < 200 && !fixed && ++frames > 30) {
      pace += (gap - pace) * .08; slow = pace > budget ? slow + 1 : 0; fast = pace < budget * .8 ? fast + 1 : 0;
      if (slow > 30 && stage.quality > least) { if (tried && pace > tried * .92) { budget = pace * 1.25; stage.quality = before; tried = 0; } else { tried = pace; before = stage.quality; stage.quality = max(least, stage.quality * .85); } slow = 0; spare = 900; }
      else if (fast > 150 && --spare < 0 && stage.quality < top()) { tried = 0; stage.quality = min(top(), stage.quality * 1.08); fast = 0; }
    }
    show.pointer = at ? aim(at) : null; show.hover = show.pointer && !touch && show.mode === 'sit' && !show.held ? show.pick(show.pointer) : null;
    show.update(dt); sound.frame(show, dt);
    const tall = canvas.width / canvas.height < .9; if (show.newLines || tall !== wasTall) { wasTall = tall; stage.write(show.lines[0].toUpperCase(), show.lines[1], tall); said.textContent = show.lines.join(', '); show.newLines = false; }
    canvas.className = show.mode === 'you' || show.mode === 'gullet' ? 'gone' : show.held ? 'has' : show.hover || show.nearMouth ? 'can' : '';
    stage.resize(canvas.width, canvas.height); show.draw(stage, { w: canvas.width, h: canvas.height });
  };
  show.title('You are what you eat', 'Feed him something.');
  const wait = () => { if (lost) return; if (stage.ready) { sorry(''); requestAnimationFrame(frame); } else setTimeout(wait, 30); }; wait();
}
start().catch(e => { console.error(e); sorry('Something has gone down the wrong way. Reload to try again.'); });
