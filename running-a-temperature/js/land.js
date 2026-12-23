// The shape of the bed, and of what it turns into. One patch of the quilt is one unit. x runs across the bed, v runs from the foot to the
// pillows. LAND is the GLSL; the functions below it are the few lines of the same thing that the camera and the pointer need.
export const BED = 14, HALF = 5.2;

export const LAND = `
uniform vec4 uS;    // land (0 bed, 1 country), sea, curl, breath
uniform vec4 uV;    // camera v, v of the pillows, scale of everything by the pillows, time
uniform float uBed;  // where the foot of the bed was when the country came
uniform vec4 uHand[6]; // x, v, weight, radius
float wander(float v) { return uS.x * (3. * sin(v * .06) + 1.6 * sin(v * .023 + 1.)); }
float bump(vec2 d, vec2 r) { d /= r; return exp(-dot(d, d)); }
float ground(vec2 p) {
  float land = uS.x, t = uV.w, y = 0.;
  if (land < 1.) { // somebody's knees
    vec2 q = p; p.y -= uBed;
    float ridge = exp(-pow(abs(p.x) / 2.5, 3.)) * smoothstep(1.6, 3.6, p.y) * (.62 + .3 * smoothstep(8., 11.5, p.y) * (1. + .12 * uS.w));
    y += (1. - land) * (ridge + 1.35 * bump(p - vec2(.35, 6.3), vec2(1.7, 1.25)) + .75 * bump(p - vec2(-1.1, 5.6), vec2(1.2, 1.1)) + .5 * bump(p - vec2(.85, 2.5), vec2(.7, .6)) + .5 * bump(p - vec2(-.8, 2.6), vec2(.7, .6))
      + .10 * sin(p.x * 1.3 + 2. * sin(p.y * .5)) * smoothstep(0., 3., abs(p.x))); p = q;
  }
  if (land > 0.) {
    float side = smoothstep(1.5, 12., abs(p.x)), a = sin(p.x * .23 + 1.3 * sin(p.y * .11)) * .5 + .5, b = sin(p.y * .19 + p.x * .07 + 2.) * .5 + .5, c = sin(p.x * .41 - p.y * .33) * .5 + .5;
    y += land * (side * (.8 + 5.8 * a * b + 1.5 * c) * (1. + .06 * uS.w) + .4 * sin(p.y * .45 + sin(p.x * .3)) + .3 * sin(p.x * .7 + p.y * .21)) * mix(1., .4, uS.z) * (1. - .72 * uS.y) * (1. - uS.z * smoothstep(16., 29., abs(p.x)));
  }
  if (uS.y > 0.) y += uS.y * (1.15 * sin(p.y * .55 + t * 1.3 + .6 * sin(p.x * .2)) + .7 * sin(p.x * .5 - p.y * .3 + t * 1.7) + .28 * sin(p.x * .9 + p.y * .8 - t * 2.3));
  y += uV.z * .7 * (1. - uS.z) * smoothstep(uV.y - 5. * uV.z, uV.y - 1.2 * uV.z, p.y) * exp(-pow(p.x / (3.4 * uV.z), 4.));
  for (int i = 0; i < 6; i++) if (uHand[i].z > 0.) { vec2 d = p - uHand[i].xy; y -= uHand[i].z * .42 * exp(-dot(d, d) / (uHand[i].w * uHand[i].w)); }
  return y;
}
// Flat quilt coordinates to the world: over the edge of the bed, or round into a tunnel.
vec3 place(vec2 p, float h) {
  float d = p.y - uV.x, X = p.x, Y = h, bed = 1. - uS.x;
  float s = abs(p.x) - ${HALF}; if (s > 0. && bed > 0.) {
    float top = bed * 1.45, a = min(s / .7, top), rest = max(0., s - .7 * top), fold = sin(p.y * 2.1 + sin(p.y * .7) * 2.) * .22 * smoothstep(0., 2.2, rest) * bed;
    X = sign(p.x) * (${HALF} + .7 * sin(a) + rest * cos(top) + fold * sin(top)); Y = h * mix(1., .25, bed * smoothstep(0., 1., s)) - .7 * (1. - cos(a)) - rest * sin(top);
  }
  float k = uS.z / 9.5493, f = X * k + uS.z * uS.z * d * .035, c = cos(f), n = sin(f), centre = wander(p.y) - wander(uV.x);
  if (k < 1e-4) return vec3(X + centre, Y, -d);
  float R = 1. / k; return vec3(centre + n * (R - Y), R - c * (R - Y), -d);
}
float lean(vec2 p) { return p.x * uS.z / 9.5493 + uS.z * uS.z * (p.y - uV.x) * .035; }
`;

export const wander = (v, land) => land * (3 * Math.sin(v * .06) + 1.6 * Math.sin(v * .023 + 1));
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const bump = (x, y, a, b) => Math.exp(-(x * x / (a * a) + y * y / (b * b)));
export function ground(x, v, s) {
  let y = 0; const b = v - s.bed;
  if (s.land < 1) y += (1 - s.land) * (Math.exp(-((Math.abs(x) / 2.5) ** 3)) * smooth(1.6, 3.6, b) * (.62 + .3 * smooth(8, 11.5, b)) + 1.35 * bump(x - .35, b - 6.3, 1.7, 1.25) + .75 * bump(x + 1.1, b - 5.6, 1.2, 1.1));
  if (s.land > 0) { const side = smooth(1.5, 12, Math.abs(x)), a = Math.sin(x * .23 + 1.3 * Math.sin(v * .11)) * .5 + .5, b = Math.sin(v * .19 + x * .07 + 2) * .5 + .5, c = Math.sin(x * .41 - v * .33) * .5 + .5;
    y += s.land * (side * (.8 + 5.8 * a * b + 1.5 * c) + .4 * Math.sin(v * .45 + Math.sin(x * .3)) + .3 * Math.sin(x * .7 + v * .21)) * (1 - .6 * s.curl) * (1 - .72 * s.sea); }
  if (s.sea > 0) y += s.sea * (1.15 * Math.sin(v * .55 + s.time * 1.3 + .6 * Math.sin(x * .2)) + .7 * Math.sin(x * .5 - v * .3 + s.time * 1.7) + .28 * Math.sin(x * .9 + v * .8 - s.time * 2.3));
  return y;
}
