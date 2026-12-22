// Hands and eyes: input, hints, the frame loop, and keeping up with whatever GPU this is.
(() => {
  if (!BU.render) return;
  const $ = (id) => document.getElementById(id), body = document.body;

  // ---- hints: one at a time, gone once you have done the thing ---------------------------------------------------
  let shown = '';
  function hint(text, at) {
    const el = $('hint');
    if (at) { el.style.left = `${at[0] * 100}%`; el.style.top = `${Math.min(at[1] * 100, 92)}%`; el.style.bottom = 'auto'; }
    if (text === shown) return; shown = text;
    el.classList.remove('on');
    if (text) setTimeout(() => { if (shown !== text) return; if (!at) el.style.left = el.style.top = el.style.bottom = ''; el.innerHTML = BU.neon.svg(text); el.setAttribute('aria-label', text); el.classList.add('on'); }, 500);
  }
  const did = { sink: 0, seed: false };
  const touch = matchMedia('(pointer: coarse)').matches;
  function hints() {
    if (!BU.worn) return body.classList.contains('worn') ? hint('', BU.restOnScreen()) : hint(BU.time > 2.2 ? 'put them on' : '', BU.restOnScreen());
    const u = BU.depth % 1;
    if (did.sink < 0.12) return hint(touch ? 'drag up to sink' : 'scroll to sink');
    if (!did.seed && BU.depth < 1 && u > BU.U_BAR + 0.10 && u < 0.86) return hint(touch ? 'tap to start a crystal' : 'click to start a crystal');
    hint('');
  }

  // ---- input -----------------------------------------------------------------------------------------------------
  const wear = () => { if (!BU.loaded || !BU.wear()) return; body.classList.add('worn'); BU.sound?.start(); BU.sound?.unfold(); $('sound').classList.add('on'); };
  $('wear').onclick = wear;
  setInterval(() => { if (BU.time > 25) wear(); }, 1000); // nobody at the controls: put them on anyway
  const push = (d) => { if (!BU.ready) return wear(); did.sink += Math.abs(d) * 0.4; BU.push(d); };
  addEventListener('wheel', (e) => { e.preventDefault(); const px = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1); push(Math.max(-240, Math.min(240, px)) * 0.00058); }, { passive: false });
  let drag = null;
  addEventListener('pointermove', (e) => {
    BU.mouse.x = (e.clientX / innerWidth) * 2 - 1; BU.mouse.y = 1 - (e.clientY / innerHeight) * 2; awake();
    if (!drag || !BU.ready) return;
    if (e.pointerType === 'touch') { const dy = drag.y - e.clientY; drag.y = e.clientY; drag.far += Math.abs(dy); push(dy * 0.0022); return; }
    drag.far += Math.hypot(e.movementX, e.movementY);
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 90) { drag.sx = e.clientX; drag.sy = e.clientY; tap(e); }
  });
  addEventListener('pointerdown', (e) => { if (e.target === $('sound')) return; drag = { y: e.clientY, sx: e.clientX, sy: e.clientY, far: 0 }; if (e.pointerType !== 'touch' && BU.ready) tap(e); });
  addEventListener('pointerup', (e) => { if (drag && e.pointerType === 'touch' && drag.far < 9 && BU.ready) tap(e); drag = null; });
  addEventListener('pointercancel', () => { drag = null; });
  function tap(e) {
    const x = (e.clientX / innerWidth) * 2 - 1, y = 1 - (e.clientY / innerHeight) * 2;
    const hit = BU.seedAt(x, y);
    if (hit) { did.seed = true; BU.sound?.seed(x, y); if (hit === 'nod') BU.sound?.mutter(false); } else BU.sound?.clink(x);
  }
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const d = { ArrowDown: 0.07, PageDown: 0.16, ' ': 0.12, ArrowUp: -0.07, PageUp: -0.16 }[e.key];
    if (d && !(e.key === ' ' && e.target.tagName === 'BUTTON')) { e.preventDefault(); push(d); }
    else if (e.key === 'm') $('sound').click();
  });
  const sound = $('sound');
  const label = () => { const on = sound.getAttribute('aria-pressed') === 'true'; sound.innerHTML = BU.neon.svg(on ? 'sound on' : 'sound off'); };
  sound.onclick = () => { const on = sound.getAttribute('aria-pressed') !== 'true'; sound.setAttribute('aria-pressed', on); BU.sound?.mute(!on); label(); };
  label();
  let sleeper; const awake = () => { body.classList.remove('still'); clearTimeout(sleeper); sleeper = setTimeout(() => body.classList.add('still'), 2500); };

  // ---- loop ------------------------------------------------------------------------------------------------------
  // Drops resolution when frames run late, and tries going back up only while that keeps working.
  const ladder = [1, 0.85, 0.72, 0.6, 0.5, 0.42]; let rung = 0, slow = 0, quick = 0, cap = 0, raisedAt = -99;
  function pace(dt, busy) {
    if (busy || document.hidden || dt > 0.2) return;
    slow = dt > 0.0215 ? slow + 1 : Math.max(0, slow - 0.5); quick = dt < 0.0185 ? quick + 1 : 0;
    if (slow > 24 && rung < ladder.length - 1) { if (BU.time - raisedAt < 6) cap = rung + 1; rung++; BU.scale = ladder[rung]; slow = quick = 0; }
    else if (quick > 260 && rung > cap) { rung--; raisedAt = BU.time; BU.scale = ladder[rung]; slow = quick = 0; }
  }
  addEventListener('resize', () => BU.resize());
  BU.resize();
  hint('pouring'); // only ever seen if the first round takes more than half a second
  let last = 0;
  function loop(now) {
    const dt = Math.min((now - last) / 1000 || 0.016, 0.1); last = now;
    const first = !BU.loaded;
    BU.tend(first ? 24 : 0); // once running, one small slice per frame
    if (BU.loaded) { BU.step(dt); BU.render(); BU.sound?.update(); hints(); pace(dt, !BU.rounds.has(Math.floor(BU.depth) + 1)); }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
