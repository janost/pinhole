'use strict';
// Shared GLSL: hashing, noise, the sky, and the light that everything in the valley stands in.
JLT.GLSL = {};

JLT.GLSL.noise = `
uint hu(uint x){ x = x*747796405u + 2891336453u; x = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u; return (x >> 22u) ^ x; }
float h11(uint n){ return float(hu(n) >> 8u) / 16777216.; }
uint cell(ivec2 p){ return hu(uint(p.x) * 73856093u ^ uint(p.y) * 19349663u); }
float h21(ivec2 p){ return float(cell(p) >> 8u) / 16777216.; }
vec2 h22(ivec2 p){ uint a = cell(p); return vec2(float(a & 65535u), float(hu(a) & 65535u)) / 65535.; }
vec3 h33(uint n){ uint a = hu(n), b = hu(a), c = hu(b); return vec3(float(a>>8u), float(b>>8u), float(c>>8u)) / 16777216.; }
// Value noise with derivative: x value 0..1, yz gradient.
vec3 vnoised(vec2 p){
  ivec2 i = ivec2(floor(p)); vec2 f = fract(p);
  vec2 u = f*f*f*(f*(f*6.-15.)+10.), du = 30.*f*f*(f*(f-2.)+1.);
  float a = h21(i), b = h21(i+ivec2(1,0)), c = h21(i+ivec2(0,1)), d = h21(i+ivec2(1,1));
  float k0 = a, k1 = b-a, k2 = c-a, k4 = a-b-c+d;
  return vec3(k0 + k1*u.x + k2*u.y + k4*u.x*u.y, du*vec2(k1 + k4*u.y, k2 + k4*u.x));
}
float vnoise(vec2 p){ return vnoised(p).x; }
float fbm(vec2 p, int o){ float a = .5, s = 0.; for(int i=0;i<o;i++){ s += a*vnoise(p); p = mat2(.8,.6,-.6,.8)*p*2.03 + 17.3; a *= .5; } return s; }
`;

// Same functions read from a precomputed tile (64 x 64 cells, value and gradient). Mipmaps fade the
// detail out with distance, which the hashed version cannot do.
JLT.GLSL.tile = JLT.GLSL.noise.slice(0, JLT.GLSL.noise.indexOf('// Value noise')) + `
uniform sampler2D uTile;
vec3 vnoised(vec2 p){ return texture(uTile, p/64.).xyz; }
float vnoise(vec2 p){ return texture(uTile, p/64.).x; }
float fbm(vec2 p, int o){ float a = .5, s = 0.; for(int i=0;i<o;i++){ s += a*vnoise(p); p = mat2(.8,.6,-.6,.8)*p*2.03 + 17.3; a *= .5; } return s; }
`;

// Path of the avalanche down the face, shared by the terrain, the scar and (ported) the simulation.
JLT.GLSL.track = `
float trackS(float z){ return clamp((z + 1050.) / 1750., -0.2, 1.25); }
float trackX(float z){ float s = clamp(trackS(z), 0., 1.); return mix(60., 0., s) + 95.*sin(s*6.2832)*(1.-s); }
float trackW(float z){ float s = trackS(z); return mix(mix(225., 95., smoothstep(-.02, .3, s)), 270., smoothstep(.45, .95, s)); }
`;

JLT.GLSL.env = `
uniform vec3 uSunDir, uSunCol, uCam;
uniform float uDay, uMelt, uTime, uLine;
uniform sampler2D uShadow, uFog;
const vec4 LAND = vec4(-2048., -2560., 4096., 4096.); // x0, z0, size
vec2 landUV(vec2 p){ return (p - LAND.xy) / LAND.zw; }

vec3 skyColor(vec3 d){
  float e = d.y;
  float az = dot(normalize(d.xz + 1e-5), normalize(uSunDir.xz + 1e-5)); // 1 toward the sun, -1 opposite
  float anti = smoothstep(.55, -.9, az), pro = smoothstep(-.1, 1., az);
  // Dawn, looking away from the sun: earth shadow, belt of Venus, then night.
  vec3 zen = vec3(.030, .070, .200), mid = vec3(.115, .205, .420);
  vec3 c = mix(mid, zen, smoothstep(.16, .85, e));
  float belt = exp(-pow((e - .205) / .105, 2.));
  c = mix(c, vec3(.80, .43, .475), belt * .74 * mix(.35, 1., anti));
  vec3 shade = vec3(.185, .265, .445);
  c = mix(c, shade, smoothstep(.17, .02, e) * anti);
  c += vec3(1.35, .55, .20) * pro * exp(-max(e, 0.) * 7.) * 1.1;
  c += vec3(.9, .42, .25) * exp(-max(e, 0.) * 3.) * pro * .5;
  // Full day.
  vec3 day = mix(vec3(.50, .70, .96), vec3(.085, .24, .62), pow(clamp(e, 0., 1.), .48));
  day += vec3(1., .9, .7) * pow(max(dot(d, uSunDir), 0.), 24.) * .35;
  c = mix(c, day * 1.25, uDay);
  return max(c, 0.);
}
// Light arriving from the whole sky on a surface facing n.
vec3 skyAmbient(vec3 n){
  vec3 up = mix(vec3(.115, .190, .390), vec3(.36, .52, .82), uDay);
  vec3 side = mix(vec3(.340, .270, .360), vec3(.55, .66, .82), uDay);
  vec3 down = mix(vec3(.070, .095, .160), mix(vec3(.42, .47, .55), vec3(.13, .17, .08), uMelt), uDay);
  vec3 c = mix(side, up, smoothstep(-.1, .9, n.y));
  c = mix(c, down, smoothstep(.1, -.8, n.y));
  float pro = dot(normalize(n + 1e-4), normalize(vec3(uSunDir.x, .1, uSunDir.z)));
  c += mix(vec3(.17, .075, .03), vec3(.06), uDay) * max(pro, 0.);
  return c;
}
// Sun visibility from the baked shadow ceiling; works for points in the air too.
float sunVis(vec3 p){
  vec2 uv = landUV(p.xz);
  float s = texture(uShadow, clamp(uv, .004, .996)).r;
  float soft = mix(38., 14., uDay);
  vec2 o = abs(uv - .5);
  s = mix(s, -500., smoothstep(.470, .495, max(o.x, o.y)));
  float inside = smoothstep(s - soft*.35, s + soft, p.y);
  // Ranges beyond the map keep the valley in shade until the sun clears them.
  float gen = smoothstep(uLine - 90., uLine + 120., p.y + p.x*.035);
  return inside * gen;
}
// Haze toward p, coloured by the sky behind it. The sky's rim is baked into a small disc each frame.
vec3 aerial(vec3 col, vec3 p){
  vec3 v = p - uCam; float d = length(v); v /= max(d, 1e-3);
  float hAvg = max(.5*(p.y + uCam.y), 0.);
  float dens = mix(1.25e-4, .62e-4, uDay) * exp(-hAvg / 900.);
  dens += mix(.55e-4, .1e-4, uDay) * exp(-hAvg / 130.);
  float f = 1. - exp(-d * dens);
  vec2 h = v.xz / max(length(v.xz), 1e-4);
  vec3 fc = textureLod(uFog, h * (1. - clamp(v.y, 0., .9)) * .5 + .5, 0.).rgb;
  return mix(col, fc, f);
}
`;

JLT.GLSL.fogBake = `
in vec2 uv; out vec4 o;
void main(){ vec2 q = uv*2.-1.; float r = max(length(q), 1e-3); float y = clamp(1. - r, 0., .9); vec2 h = q/r;
  o = vec4(skyColor(normalize(vec3(h.x, y*.35 + .035, h.y))) * mix(.92, .85, uDay), 1.); }
`;
