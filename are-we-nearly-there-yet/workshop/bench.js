// Test bench, loaded only with ?lab. Nothing runs by itself: a script jumps to a depth, or plays the piece at a fixed frame time.
export function bench(p) {
  const { state, drive, survey, gl } = p;
  const bake = n => { const t = drive.at(p.depthOf(n)); survey.begin(n, p.sheetPlace(n), p.R0 * 2 ** -n, t ? t.house : p.NOWHERE); while (!survey.work()) { gl.finish(); survey.fence = null; } };
  window.lab = { ...p,
    async pick(x, y, r = .05, seed = 11) { return p.setOff(typeof x === 'bigint' ? x : p.fix(x), typeof y === 'bigint' ? y : p.fix(y), r, seed); },
    /** The middle of the view, and how wide it is. */
    somewhere() { const c = drive.centre(state.u); return [c.x, c.y]; }, scale: () => p.scaleAt(state.u),
    jump(u, set = {}, frames = 6) {
      if (u < state.u) { survey.sheets.clear(); survey.filed.clear(); } survey.job = null; survey.fence = null;
      for (let n = Math.max(0, p.finestAt(u) - 14); n <= Math.max(2, p.finestAt(u)); n++) if (!survey.filed.has(n)) bake(n);
      state.u = u; Object.assign(state, set); state.need = drive.house ? Math.max(...[0, .5, 1].map(a => p.clearance(Math.min(drive.end, u + a), drive.yaw(u) + state.lookX, .44))) : 0;
      for (const s of survey.sheets.values()) s.born = -1e4;
      for (let k = 0; k < frames; k++) { state.time += .033; p.draw(.033); } gl.finish(); p.root.add('ready'); p.place();
    },
    /** Plays the piece for some seconds at so many frames a second, waiting for the survey if it falls behind. */
    play(seconds, fps = 10, draw = true) { for (let i = 0; i < seconds * fps; i++) { survey.fence = null; for (let k = 0; k < 30; k++) { p.order(1); gl.finish(); survey.fence = null; } p.step(1 / fps); if (draw && i % 3 === 0) p.draw(1 / fps); } p.draw(1 / fps); gl.finish(); p.root.add('ready'); },
  };
}
