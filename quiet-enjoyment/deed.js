'use strict';
// The lease the pudding is standing on. Body text runs round the dish; new clauses are written at the foot as they arise.

const Deed = {
  W: 2048, H: 2360, half: [2.0, 2.305], z: .72, turn: -.045,
  cv: null, g: null, tex: null, line: 0, no: 0, writing: null, queue: [], capQ: [], cap: null, capT: 0,

  init() {
    this.cv = document.createElement('canvas'); this.cv.width = this.W; this.cv.height = this.H;
    this.g = this.cv.getContext('2d');
    this.tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + UNITS.sDeed); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texStorage2D(gl.TEXTURE_2D, 11, gl.SRGB8_ALPHA8, this.W, this.H);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    this.reset();
  },
  reset() { this.line = 0; this.no = 0; this.writing = null; this.queue = []; this.capQ = []; this.page(); this.send(); },
  send() {
    gl.activeTexture(gl.TEXTURE0 + UNITS.sDeed); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.cv); gl.generateMipmap(gl.TEXTURE_2D);
  },
  px(x, z) { return [(x / this.half[0] * .5 + .5) * this.W, ((z - this.z) / this.half[1] * .5 + .5) * this.H]; },
  page() {
    const g = this.g, W = this.W;
    g.fillStyle = '#efe4cb'; g.fillRect(0, 0, W, this.H);
    g.fillStyle = '#2a1d16'; g.strokeStyle = '#7a2d22'; g.textBaseline = 'alphabetic';
    g.lineWidth = 3; g.strokeRect(58, 58, W - 116, this.H - 116); g.lineWidth = 1; g.strokeRect(70, 70, W - 140, this.H - 140);
    g.textAlign = 'left';
    const [cx, cy] = this.px(0, 0), rad = 1.17 / this.half[0] * W / 2;
    const body = `This Deed is made on a kitchen table between the person holding the torch (hereinafter ‘the Weather’) of the one part, and one hundred and forty-four residents of the pudding (hereinafter ‘the Tenants’) of the other part. ¶ Whereas the Tenants have lived on the sugar since it was sprinkled, and know no other country, and have laid it out as a desert with their own hands; ¶ And whereas the Tenants are small, being each about one and a half millimetres in height with the hat on; ¶ Now this Deed witnesses that the pudding (hereinafter ‘the Premises’) is let to the Tenants from this evening until it is eaten. ¶ The Tenants shall keep the Premises tidy. They shall not bring in spoons. They shall fit a handrail wherever a person could reasonably fall, and wherever a person could unreasonably fall, and shall pay for it themselves. ¶ The Weather may be warm. Where the Weather is very warm, sugar may become caramel, and caramel may become the view. No Tenant shall have a claim against the view. ¶ Any Tenant who is caramelized shall be deemed a monument for as long as he remains so, and a handrail shall be fitted round him if there is room. ¶ Loud noises from above are a matter between the spoon and the crust. The Tenants may write them down. ¶ Subject to the encumbrances listed below, the Tenants shall have quiet enjoyment of the Premises, which means that they may live there and not be bothered.`;
    const size = 31, lh = 38.5; g.font = size + 'px "Fell"'; g.fillStyle = '#33241b';
    // Two columns either side of the plate, as short as they can be made while still fitting.
    const words = body.split(' '), sp = g.measureText(' ').width;
    const set = (last, ink) => {
      let wi = 0, indent = 0;
      for (const side of [0, 1]) for (let y = 150; y <= last && wi < words.length; y += lh) {
        const dy = Math.max(0, Math.abs(y - 10 - cy) - 14), hw = Math.max(26, dy < rad ? Math.sqrt(rad * rad - dy * dy) + 18 : 0);
        const [x0, x1] = side ? [cx + hw, W - 104] : [104, cx - hw], row = []; let w = indent;
        while (wi < words.length) { if (words[wi] === '¶') { if (!row.length) { wi++; continue; } break; } const ww = g.measureText(words[wi]).width; if (w + ww > x1 - x0) break; row.push(words[wi++]); w += ww + sp; }
        const end = wi >= words.length || words[wi] === '¶', tot = row.reduce((s, t) => s + g.measureText(t).width, 0);
        const gap = end || row.length < 2 ? sp : (x1 - x0 - indent - tot) / (row.length - 1); let x = x0 + indent;
        if (ink) for (const t of row) { g.fillText(t, x, y); x += g.measureText(t).width + gap; }
        indent = 0; if (end) { wi++; indent = 34; }
      }
      return wi >= words.length;
    };
    let last = 700; while (last < cy + rad - 20 && !set(last, false)) last += lh;
    set(last, true);
    // The title sits under the dish like the caption of an engraving, with the directions below it.
    const ty = cy + rad + 84; g.textAlign = 'center'; g.fillStyle = '#2a1d16'; g.font = '132px "Fell DP SC"'; g.fillText('Quiet Enjoyment', W / 2, ty);
    g.fillStyle = '#7a2d22'; g.font = 'italic 41px "Fell"'; g.fillText('Hold to burn.  Tap to crack.  Scroll to go down among them.  Drag the table to look round.', W / 2, ty + 58);
    g.beginPath(); g.moveTo(W / 2 - 300, ty + 82); g.lineTo(W / 2 + 300, ty + 82); g.stroke();
    g.textAlign = 'left'; this.top = ty + 134; this.rows = 6; // as many as can be seen from above; older ones make way
    this.blank = g.getImageData(0, this.top - 40, W, this.H - this.top - 60); this.log = [];
  },
  // Record something that has happened. Shows under the scene and is written on the paper.
  say(text, record = true) {
    this.capQ.push({ text, record }); if (this.capQ.length > 3) this.capQ.splice(0, this.capQ.length - 3);
    if (record) this.queue.push(text);
  },
  update(dt) {
    const el = this.el || (this.el = document.getElementById('clause'));
    this.capT -= dt;
    if (this.cap && this.capT < 0) { el.classList.remove('on'); if (this.capT < -.7) this.cap = null; }
    if (!this.cap && this.capQ.length) { this.cap = this.capQ.shift().text; el.textContent = this.cap; el.classList.add('on'); this.capT = 2.2 + this.cap.length * .050; }
    // From the full view the paper can be read, so nothing is laid over it.
    const paper = Cam.intro < 0 && Cam.d > Cam.home().d * .72 && innerWidth > innerHeight;
    if (paper) { this.capQ = []; if (this.cap && this.capT > 0) this.capT = 0; }
    document.body.classList.toggle('cap', !!this.cap && this.capT > 0);
    if (this.cap && this.capQ.length && this.capT > 0) this.capT -= dt * .6;
    if (!this.writing && this.queue.length) {
      const g = this.g; g.font = 'italic 34px "Fell"'; this.no++;
      const words = (this.no + '.  ' + this.queue.shift()).split(' '), lines = ['']; for (const w of words) { const t = lines[lines.length - 1] + (lines[lines.length - 1] ? ' ' : '') + w; if (g.measureText(t).width > this.W - 260) lines.push('     ' + w); else lines[lines.length - 1] = t; }
      this.log.push(...lines);
      if (this.log.length > this.rows) { this.log.splice(0, this.log.length - this.rows); g.putImageData(this.blank, 0, this.top - 40); g.fillStyle = '#1c2a5c'; this.log.slice(0, -lines.length).forEach((t, i) => g.fillText(t, 124, this.top + i * 43)); this.line = this.log.length - lines.length; }
      this.writing = { lines, i: 0, n: 0, t: 0 };
    }
    const w = this.writing;
    if (w) {
      w.t += dt; const g = this.g, L = w.lines[w.i], n = Math.min(L.length, Math.floor(w.t * 42));
      if (n > w.n && (n - w.n > 4 || n === L.length)) {
        g.font = 'italic 34px "Fell"'; g.fillStyle = '#1c2a5c'; g.textAlign = 'left';
        g.fillText(L.slice(w.n, n), 124 + g.measureText(L.slice(0, w.n)).width, this.top + this.line * 43); w.n = n; this.send();
      }
      if (w.n >= L.length) { this.line++; w.i++; w.n = 0; w.t = 0; if (w.i >= w.lines.length) this.writing = null; }
    }
  },
};
