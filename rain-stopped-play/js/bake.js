// The slow pictures, painted once in tiles so that nothing stalls: three panoramas, the match's backdrop and the shadows.
import { gl, program, target, fullscreen, FULL_VS } from './gl.js';
import { PANO_FS, SHADOW_FS, EYE, EYE_B } from './world.js';
import { LENS_GLSL, LENS_CAM } from './match.js';

export const TOWER = [-16.2, 14.6, -78.2];   // eye level with the bell, just outside

export class Bake {
  constructor(noise, small) {
    this.noise = noise; this.pano = program('pano', FULL_VS, PANO_FS.replace('//LENS//', LENS_GLSL)); this.shadow = program('shadow', FULL_VS, SHADOW_FS);
    const k = small ? .5 : 1, wrap = { mips: true, wrapS: gl.REPEAT };
    this.ground = target(512, 512, { format: 'rgba8' });
    this.storm = target(4096 * k, 1024 * k, wrap); this.fair = target(2048 * k, 1024 * k, wrap); this.tower = target(3072 * k, 1024 * k, wrap);
    this.plate = target(1280 * k, 1280 * k);
    this.jobs = [
      ...this.tiles(this.ground, this.shadow, { uEye: EYE, uDay: 0 }, 2, 2),
      ...this.tiles(this.storm, this.pano, { uEye: EYE, uDay: 0, uChurch: 0 }, 8, 6),
    ];
    this.first = this.jobs.length;
    this.jobs.push(
      ...this.tiles(this.fair, this.pano, { uEye: EYE_B, uDay: 1, uChurch: 1 }, 6, 6),
      ...this.tiles(this.plate, this.pano, { uEye: EYE_B, uDay: 1, uChurch: 1, uLens: 1, uCam: LENS_CAM }, 6, 8),
      ...this.tiles(this.tower, this.pano, { uEye: TOWER, uDay: 0, uChurch: 0 }, 8, 8),
    );
    this.total = this.jobs.length; this.fairDone = false;
  }
  tiles(t, prog, u, nx, ny) {
    const out = [];
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) out.push({ t, prog, u, box: [x * t.w / nx, y * t.h / ny, (x + 1) * t.w / nx, (y + 1) * t.h / ny].map(Math.round), last: x === nx - 1 && y === ny - 1 });
    return out;
  }
  get left() { return this.jobs.length; }
  /** Paints one tile. */
  step() {
    const j = this.jobs.shift(); if (!j) return false;
    const [x0, y0, x1, y1] = j.box;
    j.t.bind(); gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, y0, x1 - x0, y1 - y0);
    j.prog.use({ tNoise: this.noise, tGround: this.ground, uCam: LENS_CAM, uLens: 0, ...j.u }); fullscreen(); gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (j.last && j.t !== this.ground && j.t !== this.plate) j.t.mip();
    if (j.last && j.t === this.fair) this.fairDone = true;
    return true;
  }
}
