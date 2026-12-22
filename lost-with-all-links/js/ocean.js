'use strict';
// The Atlantic: a JONSWAP spectrum evolved in time and inverse-FFT'd on the GPU every frame.
// Two patches of different size are summed so the repeat never lines up.

const OCEAN = { N: 256, L: [250, 37], KC: 1.55, CHOP: 1.15, HS: 5.6 };

const GLSL_FFT = {
  vs: `void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`,

  // Spectrum at time t. Eight real fields packed as four complex ones.
  evolve: `
uniform sampler2D uH0; uniform float uT,uL; uniform int uN;
layout(location=0) out vec4 a; layout(location=1) out vec4 b;
vec2 mul(vec2 x,vec2 y){return vec2(x.x*y.x-x.y*y.y,x.x*y.y+x.y*y.x);}
vec2 pack(vec2 x,vec2 y){return vec2(x.x-y.y,x.y+y.x);}
void main(){
  ivec2 c=ivec2(gl_FragCoord.xy); ivec2 n=ivec2(c.x<uN/2?c.x:c.x-uN,c.y<uN/2?c.y:c.y-uN);
  vec2 k=6.2831853*vec2(n)/uL; float kl=length(k);
  vec4 h0=texelFetch(uH0,c,0);
  float w=sqrt(9.81*kl)*uT; vec2 e=vec2(cos(w),-sin(w));
  vec2 h=mul(h0.xy,e)+mul(h0.zw,vec2(e.x,-e.y));
  vec2 ih=vec2(-h.y,h.x);
  vec2 u=kl>0.?k/kl:vec2(0.);
  vec2 dx=ih*u.x, dz=ih*u.y;              // horizontal displacement, pulls crests together
  vec2 sx=ih*k.x, sz=ih*k.y;              // slopes
  vec2 dxx=-h*k.x*u.x, dzz=-h*k.y*u.y, dzx=-h*k.y*u.x;
  a=vec4(pack(h,dx),pack(dz,dzx));
  b=vec4(pack(sx,sz),pack(dxx,dzz));
}`,

  butterfly: `
uniform sampler2D uA,uB; uniform int uN,uS,uV;
layout(location=0) out vec4 a; layout(location=1) out vec4 b;
vec2 mul(vec2 x,vec2 y){return vec2(x.x*y.x-x.y*y.y,x.x*y.y+x.y*y.x);}
void main(){
  ivec2 c=ivec2(gl_FragCoord.xy); int i=uV==1?c.y:c.x, h=uS/2;
  int e=(i/uS)*h+i%h, o=e+uN/2;
  ivec2 ce=uV==1?ivec2(c.x,e):ivec2(e,c.y), co=uV==1?ivec2(c.x,o):ivec2(o,c.y);
  float g=6.2831853*float(i)/float(uS); vec2 w=vec2(cos(g),sin(g));
  vec4 a0=texelFetch(uA,ce,0),a1=texelFetch(uA,co,0),b0=texelFetch(uB,ce,0),b1=texelFetch(uB,co,0);
  a=a0+vec4(mul(w,a1.xy),mul(w,a1.zw));
  b=b0+vec4(mul(w,b1.xy),mul(w,b1.zw));
}`,

  merge: `
uniform sampler2D uA,uB,uPrev; uniform float uChop,uAmp,uDt;
layout(location=0) out vec4 disp; layout(location=1) out vec4 der;
void main(){
  ivec2 c=ivec2(gl_FragCoord.xy); vec4 a=texelFetch(uA,c,0)*uAmp,b=texelFetch(uB,c,0)*uAmp;
  float J=(1.+uChop*b.z)*(1.+uChop*b.w)-uChop*uChop*a.w*a.w;
  float prev=texelFetch(uPrev,c,0).w;
  float foam=max(prev*exp(-uDt*.45),clamp((.72-J)*1.6,0.,1.3));
  disp=vec4(uChop*a.y,a.x,uChop*a.z,foam);
  der=vec4(b.x,b.y,uChop*b.z,uChop*b.w);
}`,
};

function makeOcean(G) {
  const { gl } = G, N = OCEAN.N, r = rng(1858);
  const gauss = () => { const u = Math.max(r(), 1e-9), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v); };

  // Directional JONSWAP. The swell runs down the page, from its top edge to its foot.
  const wind = 17, fetch = 62000, g = 9.81;
  const wp = 22 * Math.pow(g * g / (wind * fetch), 1 / 3), alpha = .076 * Math.pow(wind * wind / (fetch * g), .22);
  const dir = Math.atan2(1, .22);
  const S = (kx, kz) => {
    const k = Math.hypot(kx, kz); if (k < 1e-6) return 0;
    const w = Math.sqrt(g * k), s = w <= wp ? .07 : .09, ex = Math.exp(-((w - wp) ** 2) / (2 * s * s * wp * wp));
    const Sw = alpha * g * g / w ** 5 * Math.exp(-1.25 * (wp / w) ** 4) * 3.3 ** ex;
    const th = Math.atan2(kz, kx) - dir, c = Math.cos(th / 2), sp = w < wp ? 12 : 12 * Math.pow(w / wp, -1.4) + 1.2;
    return Sw * .5 * Math.sqrt(g / k) / k * Math.pow(Math.abs(c), 2 * sp) * Math.sqrt(sp) * Math.exp(-((k * .035) ** 2));
  };
  const cascades = OCEAN.L.map((L, ci) => {
    const dk = TAU / L, h = new Float32Array(N * N * 2);
    let m0 = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const nx = x < N / 2 ? x : x - N, ny = y < N / 2 ? y : y - N, kx = nx * dk, kz = ny * dk, k = Math.hypot(kx, kz);
      const gr = gauss(), gi = gauss();
      const inBand = nx !== -N / 2 && ny !== -N / 2 && (ci === 0 ? k < OCEAN.KC : k >= OCEAN.KC);
      const P = inBand ? S(kx, kz) * dk * dk / 2 : 0, a = Math.sqrt(P / 2);
      h[(y * N + x) * 2] = gr * a; h[(y * N + x) * 2 + 1] = gi * a; m0 += 2 * P;
    }
    return { L, h, m0 };
  });
  const gain = OCEAN.HS / (4 * Math.sqrt(cascades.reduce((s, c) => s + c.m0, 0)));
  for (const c of cascades) {
    const d = new Float32Array(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, j = ((N - y) % N) * N + (N - x) % N;
      d[i * 4] = c.h[i * 2] * gain; d[i * 4 + 1] = c.h[i * 2 + 1] * gain; d[i * 4 + 2] = c.h[j * 2] * gain; d[i * 4 + 3] = -c.h[j * 2 + 1] * gain;
    }
    c.h0 = G.texture(N, N, gl.RGBA32F, gl.RGBA, gl.FLOAT, { filter: gl.NEAREST, data: d });
    const pair = () => G.target([0, 1].map(() => G.texture(N, N, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, { wrap: gl.REPEAT, mips: true, an: 8 })));
    c.out = [pair(), pair()]; c.i = 0; delete c.h;
  }
  const work = [0, 1].map(() => G.target([0, 1].map(() => G.texture(N, N, gl.RGBA32F, gl.RGBA, gl.FLOAT, { filter: gl.NEAREST }))));
  const P = { evolve: G.program('evolve', GLSL_FFT.vs, GLSL_FFT.evolve), butterfly: G.program('butterfly', GLSL_FFT.vs, GLSL_FFT.butterfly), merge: G.program('merge', GLSL_FFT.vs, GLSL_FFT.merge) };

  return {
    cascades, P,
    /** Advance to absolute time t. amp scales the sea state, 0 is a mirror. */
    step(t, dt, amp) {
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      for (const c of cascades) {
        let w = 0;
        G.bind(work[0]); P.evolve.use({ uH0: c.h0, uT: t, uL: c.L, uN: N }); G.quad();
        for (let v = 0; v < 2; v++) for (let s = 2; s <= N; s *= 2) {
          G.bind(work[1 - w]); P.butterfly.use({ uA: work[w].colors[0], uB: work[w].colors[1], uN: N, uS: s, uV: v }); G.quad(); w = 1 - w;
        }
        const prev = c.out[c.i]; c.i = 1 - c.i;
        G.bind(c.out[c.i]); P.merge.use({ uA: work[w].colors[0], uB: work[w].colors[1], uPrev: prev.colors[0], uChop: OCEAN.CHOP, uAmp: amp, uDt: dt }); G.quad();
        for (const t of c.out[c.i].colors) { gl.bindTexture(gl.TEXTURE_2D, t.t); gl.generateMipmap(gl.TEXTURE_2D); }
      }
    },
    uniforms: () => ({ uD0: cascades[0].out[cascades[0].i].colors[0], uD1: cascades[1].out[cascades[1].i].colors[0], uS0: cascades[0].out[cascades[0].i].colors[1], uS1: cascades[1].out[cascades[1].i].colors[1] }),
  };
}
