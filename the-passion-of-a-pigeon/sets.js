// Rooms and props. Each set is a function (stage, uniforms, shadowPass) that the stage calls once per pass.
'use strict';

class Sets {
  constructor(gpu) {
    this.gpu = gpu;
    const mesh = fn => { const b = new MeshBuilder(); fn(b); return { vao: b.vao(gpu), n: b.count }; };
    const y = PERCH_Y;

    this.wall = mesh(b => b.grid(1, 1, (u, v) => [-30 + 60 * v, -9 + 34 * u, -4], 5, 1));

    // The dock: a post far too grand for its occupant.
    this.dock = mesh(b => {
      const tier = (w, y0, y1) => b.box(-0.18 - w, y0, -w, -0.18 + w, y1, w, 4);
      tier(0.82, y - 0.11, y); tier(0.74, y - 0.2, y - 0.11); tier(0.66, y - 0.27, y - 0.2); tier(0.54, y - 2.6, y - 0.27);
      tier(0.62, y - 2.72, y - 2.6); tier(0.72, y - 2.95, y - 2.72); tier(0.6, y - 9, y - 2.95);
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x = -0.18 - 0.39 + i * 0.26; b.tube([[x, y - 0.3, s * 0.55], [x, y - 1.4, s * 0.57], [x, y - 2.55, s * 0.55]], [0.07, 0.085, 0.07], 4, 14, 14, 0); }
    });

    // Exhibit B: a cushion, and on it the stick.
    this.cushion = mesh(b => {
      const sq = (a, e) => { const c = Math.cos(a), s2 = Math.sin(a), k = Math.pow(Math.pow(Math.abs(c), e) + Math.pow(Math.abs(s2), e), -1 / e); return [c * k, s2 * k]; };
      b.grid(48, 96, (u, v) => {
        const [r, h] = sq((u - 0.5) * Math.PI, 2.7), [cx, cz] = sq(v * 2 * Math.PI, 4.2), x = r * cx * 0.86, z = r * cz * 0.62;
        const dent = 0.09 * smooth(0.5, 0.8, u) * Math.exp(-(x * x + z * z * 2) * 5);
        return [x, y + 0.2 + h * 0.2 * (1 - 0.25 * Math.pow(Math.abs(x) / 0.86, 3)) - dent, z];
      }, 9, -1);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        b.tube([[sx * 0.82, y + 0.2, sz * 0.58], [sx * 0.9, y + 0.19, sz * 0.64], [sx * 0.94, y + 0.1, sz * 0.67], [sx * 0.95, y + 0.012, sz * 0.68]], [0.02, 0.034, 0.028, 0.05], 12, 14, 12, 5);
      }
    });
    this.stick = mesh(b => {
      b.tube([[-0.62, 0.0, 0.05], [-0.38, 0.035, 0.0], [-0.1, 0.02, 0.03], [0.14, 0.05, -0.01], [0.4, 0.035, 0.03], [0.66, 0.075, -0.02]], [0.027, 0.031, 0.026, 0.028, 0.02, 0.012], 8, 40, 12, 7);
      b.tube([[0.12, 0.05, -0.01], [0.24, 0.13, 0.05], [0.30, 0.20, 0.07]], [0.018, 0.014, 0.006], 8, 12, 10, 3);
      b.tube([[-0.24, 0.025, 0.015], [-0.30, 0.09, -0.05]], [0.014, 0.005], 8, 6, 8, 0);
    });

    // The ledge, with two places worn in the snow.
    this.ledge = mesh(b => {
      b.box(-14, y - 0.34, -0.62, 14, y - 0.02, 0.62, 6); b.box(-14, y - 0.56, -0.48, 14, y - 0.34, 0.5, 6); b.box(-14, y - 6, -0.34, 14, y - 0.56, 0.36, 6);
      for (let x = -13.6; x < 14; x += 0.8) b.box(x, y - 0.74, 0.3, x + 0.36, y - 0.56, 0.5, 6);
    });
    const place = (x, z, cx) => { const d = Math.hypot((x - cx) / 0.62, (z + 0.02) / 0.58) + 0.09 * Math.sin(Math.atan2(z, x - cx) * 5 + cx * 3); return smooth(0.78, 1.18, d); };
    this.snow = mesh(b => b.grid(34, 420, (u, v) => {
      const x = -9 + 18 * v, z = -0.66 + 1.32 * u, edge = Math.min(1, Math.min(u, 1 - u) * 9), n = 0.5 + 0.5 * Math.sin(x * 2.3 + Math.sin(x * 5.1)) * Math.cos(z * 4 + x);
      const h = (0.115 + 0.05 * n) * Math.sqrt(Math.max(0, edge * (2 - edge))) * place(x, z, -0.78) * place(x, z, 0.78);
      return [x, y - 0.035 + h, z];
    }, 7, 1));
  }

  court(b = {}) {
    return (st, u, shadow) => {
      st.drawMesh(this.dock, u, shadow);
      if (b.stick) { st.drawMesh(this.cushion, u, shadow); st.drawMesh(this.stick, u, shadow, chain(M.trs(0.0, PERCH_Y + 0.345, 0.05), M.ry(b.turn ?? 0.3))); }
      if (b.stickBeside) st.drawMesh(this.stick, u, shadow, chain(M.trs(0.02, PERCH_Y + 0.03, 0.5), M.ry(0.06)));
      if (!shadow) st.drawMesh(this.wall, { ...u, uBenchT: b.benchT || [-9.5, -0.6, 19, 11.9], uBenchAmt: b.benchAmt ?? 0.86, uPool: b.pool || [0.5, 3, 5, 0.12] }, false, null, st.pWall);
    };
  }

  roof() {
    return (st, u, shadow) => { st.drawMesh(this.ledge, u, shadow); st.drawMesh(this.snow, u, shadow); };
  }

  city(o) {
    return (st, u) => {
      const gl = this.gpu.gl;
      gl.depthFunc(gl.LEQUAL);
      this.gpu.use(st.pCity, { uInv: M.inv(st.vp), uRes: [st.w, st.h], uTime: o.t, uWarm: o.warm || 0 });
      gl.bindVertexArray(this.gpu.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.depthFunc(gl.LESS);
    };
  }

  // near: the flakes between the lens and the ledge, drawn after focusing so they stay crisp.
  flurry(o, near) {
    return (st, u) => {
      const gl = this.gpu.gl;
      if (!this.quad) this.quad = this.gpu.vao([{ data: new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), stride: 2, layout: [[0, 2, 0]] }]);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      this.gpu.use(st.pFlake, { ...u, uTime: o.t, uPxl: st.h / st.w, uBox: near ? [9, 6, 5.6] : [16, 8, 9], uOrg: near ? [-4.5, -0.8, 1.1] : [-8, -1, -9], uSize: near ? 0.9 : 1.6 });
      gl.bindVertexArray(this.quad); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, near ? 420 : 900);
      gl.depthMask(true); gl.disable(gl.BLEND);
    };
  }
}
