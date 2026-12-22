// Colour from first principles. Light passes a polariser, then any number of birefringent
// sheets, then a second polariser. Each sheet turns the polarisation by an amount that depends on
// wavelength, so white light comes out coloured. We carry eight wavelengths and weigh them with
// the CIE colour matching functions, which is where every colour under the microscope comes from.
BU.light = (() => {
  const LAMBDA = [420, 455, 490, 525, 560, 595, 630, 665];
  const g = (x, m, a, b) => Math.exp(-0.5 * ((x - m) / (x < m ? a : b)) ** 2);
  const cmf = (l) => [ // Wyman, Sloan & Shirley 2013
    1.056 * g(l, 599.8, 37.9, 31.0) + 0.362 * g(l, 442.0, 16.0, 26.7) - 0.065 * g(l, 501.1, 20.4, 26.2),
    0.821 * g(l, 568.8, 46.9, 40.5) + 0.286 * g(l, 530.9, 16.3, 31.1),
    1.217 * g(l, 437.0, 11.8, 36.0) + 0.681 * g(l, 459.0, 26.0, 13.8),
  ];
  const M = [[3.2406, -1.5372, -0.4986], [-0.9689, 1.8758, 0.0415], [0.0557, -0.2040, 1.0570]];
  const rgb = LAMBDA.map((l) => {
    const xyz = [0, 0, 0];
    for (let d = -17; d <= 17; d++) cmf(l + d).forEach((v, i) => { xyz[i] += v; });
    return M.map((r) => r[0] * xyz[0] + r[1] * xyz[1] + r[2] * xyz[2]);
  });
  const sum = [0, 1, 2].map((c) => rgb.reduce((s, w) => s + w[c], 0));
  const W = rgb.map((w) => w.map((v, c) => v / sum[c]));
  const f = (x) => { const s = x.toFixed(5); return s; };
  const m43 = (a) => `mat4x3(${a.map((w) => w.map(f).join(',')).join(', ')})`;
  const v4 = (a) => `vec4(${a.map((l) => f((2 * Math.PI * 100) / l)).join(',')})`; // phase per 100 nm

  const GLSL = `
  const mat4x3 SPEC_A = ${m43(W.slice(0, 4))};
  const mat4x3 SPEC_B = ${m43(W.slice(4))};
  const vec4 WAVE_A = ${v4(LAMBDA.slice(0, 4))};
  const vec4 WAVE_B = ${v4(LAMBDA.slice(4))};
  // The state of polarised light, one Jones vector (complex x, complex y) per wavelength.
  struct Beam { vec4 xrA, xiA, yrA, yiA, xrB, xiB, yrB, yiB; };
  Beam polarise(float a){
    vec4 c = vec4(cos(a)), s = vec4(sin(a)), o = vec4(0.);
    return Beam(c,o,s,o, c,o,s,o);
  }
  // One sheet: axis2 = (cos 2a, sin 2a) of its slow axis, ret = retardance in units of 100 nm.
  void sheet(inout Beam b, vec2 axis2, float ret){
    vec4 dA = WAVE_A*ret*.5, dB = WAVE_B*ret*.5;
    vec4 cA = cos(dA), sA = sin(dA), cB = cos(dB), sB = sin(dB);
    vec4 xr = axis2.x*b.xrA + axis2.y*b.yrA, yr = axis2.y*b.xrA - axis2.x*b.yrA;
    vec4 xi = axis2.x*b.xiA + axis2.y*b.yiA, yi = axis2.y*b.xiA - axis2.x*b.yiA;
    b.xrA = cA*b.xrA - sA*xi; b.xiA = cA*b.xiA + sA*xr;
    b.yrA = cA*b.yrA - sA*yi; b.yiA = cA*b.yiA + sA*yr;
    xr = axis2.x*b.xrB + axis2.y*b.yrB; yr = axis2.y*b.xrB - axis2.x*b.yrB;
    xi = axis2.x*b.xiB + axis2.y*b.yiB; yi = axis2.y*b.xiB - axis2.x*b.yiB;
    b.xrB = cB*b.xrB - sB*xi; b.xiB = cB*b.xiB + sB*xr;
    b.yrB = cB*b.yrB - sB*yi; b.yiB = cB*b.yiB + sB*yr;
  }
  // Second polariser at angle a, then the eye.
  vec3 analyse(Beam b, float a){
    float c = cos(a), s = sin(a);
    vec4 rA = c*b.xrA + s*b.yrA, iA = c*b.xiA + s*b.yiA;
    vec4 rB = c*b.xrB + s*b.yrB, iB = c*b.xiB + s*b.yiB;
    return SPEC_A*(rA*rA + iA*iA) + SPEC_B*(rB*rB + iB*iB);
  }`;
  return { GLSL };
})();
