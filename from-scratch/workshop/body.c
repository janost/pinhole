// The body of a doodle: points joined by rods, on a round planet with its centre at 0,0. Four bodies of the same build run side by side, one in
// each SIMD lane, so four ways of moving can be tried at the cost of one. The page and the learning worker run this same file, so what
// is learned in one works in the other to the last bit.
// Build: see build.sh
#include <wasm_simd128.h>

#define NODES 72
#define RODS 260
#define BENDS 260
#define NERVES 24

typedef v128_t v;
#define S(f) wasm_f32x4_splat(f)
#define ADD wasm_f32x4_add
#define SUB wasm_f32x4_sub
#define MUL wasm_f32x4_mul
#define DIV wasm_f32x4_div
#define SQRT wasm_f32x4_sqrt
#define MIN wasm_f32x4_pmin
#define MAX wasm_f32x4_pmax

typedef struct {
  int nodes, rods, bends, nerves;
  float radius, gravity, friction, drag;           // of the planet
  float time, ramp, beat, spare;                   // seconds since the start, seconds until the muscles have full strength, strides per second
  // per node
  v x[NODES], y[NODES], u[NODES], w[NODES];        // place and speed
  v press[NODES];                                  // how hard it was pushed out of the ground in the last frame
  float restx[NODES], resty[NODES], mass[NODES];   // place in the drawing from its centre, y up; mass is the inverse
  // rods keep a distance
  int ra[RODS], rb[RODS]; float rlen[RODS], rsoft[RODS];
  // bends keep the angle at b between a-b and b-c; muscles move that angle
  int ba[BENDS], bb[BENDS], bc[BENDS], n0[BENDS], n1[BENDS]; float bcos[BENDS], bsin[BENDS], bsoft[BENDS], share[BENDS], reach[BENDS];
  // nerves: a cosine, a sine, a constant and a reflex to the lean for each of the four lanes
  v nc[NERVES], ns[NERVES], nb[NERVES], nr[NERVES];
  // read after a frame
  v cx, cy, tiltc, tilts, work, load;              // centre, cosine and sine of the lean, how fast it is thrashing about, how hard it is standing
} Body;

extern unsigned char __heap_base;
__attribute__((export_name("heap"))) unsigned char *heap(void) { return &__heap_base; }
__attribute__((export_name("size"))) int size(void) { return sizeof(Body); }
#define AT(name) __builtin_offsetof(Body, name)
static const int offsets[] = { AT(x), AT(y), AT(u), AT(w), AT(press), AT(restx), AT(resty), AT(mass), AT(ra), AT(rb), AT(rlen), AT(rsoft), AT(ba), AT(bb), AT(bc), AT(n0), AT(n1),
  AT(bcos), AT(bsin), AT(bsoft), AT(share), AT(reach), AT(nc), AT(ns), AT(nb), AT(nr), AT(cx), AT(cy), AT(tiltc), AT(tilts), AT(work), AT(load) };
__attribute__((export_name("offset"))) int offset(int k) { return offsets[k]; }

static float sine(float a) { // good to 1e-4 anywhere
  a *= .15915494f; a -= __builtin_floorf(a + .5f); float b = a < 0 ? -a : a; float p = a * (8.f - 16.f * b), q = p < 0 ? -p : p; return p * (.775f + .225f * q);
}

// One frame: 1/60 s in `steps` small steps.
__attribute__((export_name("frame"))) void frame(Body *o, int steps) {
  const float dt = 1.f / 60.f / steps; const v DT = S(dt), IDT = S(1.f / dt), G = S(-o->gravity * dt), ONE = S(1), ZERO = S(0), TINY = S(1e-9f), R = S(o->radius), MU = S(o->friction), KEEP = S(1.f - o->drag * dt);
  const float soften = 1.f / (dt * dt); const int n = o->nodes;
  v px[NODES], py[NODES], bc[BENDS], bs[BENDS], act[NERVES];
  for (int i = 0; i < n; i++) o->press[i] = ZERO;
  for (int s = 0; s < steps; s++) {
    if (!(s & 3)) { // the nerves
      const float t = o->time, a = 6.2831853f * o->beat * t; float k = o->ramp > 0 ? t / o->ramp : 1; k = k > 1 ? 1 : k < 0 ? 0 : k; k = k * k * (3 - 2 * k);
      const v C = S(sine(a + 1.5707963f) * k), Q = S(sine(a) * k), K = S(k);
      for (int i = 0; i < o->nerves; i++) act[i] = ADD(ADD(MUL(o->nc[i], C), MUL(o->ns[i], Q)), ADD(MUL(o->nb[i], K), MUL(o->nr[i], MUL(o->tilts, K))));
      for (int i = 0; i < o->bends; i++) {
        const v m = MUL(S(o->reach[i]), ADD(MUL(act[o->n0[i]], S(1 - o->share[i])), MUL(act[o->n1[i]], S(o->share[i])))), m2 = MUL(m, m);
        const v c = ADD(ONE, MUL(m2, ADD(S(-.5f), MUL(m2, ADD(S(.0416666f), MUL(m2, S(-.0013888f))))))), q = MUL(m, ADD(ONE, MUL(m2, ADD(S(-.1666666f), MUL(m2, ADD(S(.0083333f), MUL(m2, S(-.000198412f))))))));
        const v rc = S(o->bcos[i]), rs = S(o->bsin[i]); bc[i] = SUB(MUL(rc, c), MUL(rs, q)); bs[i] = ADD(MUL(rs, c), MUL(rc, q));
      }
    }
    for (int i = 0; i < n; i++) {
      const v x = o->x[i], y = o->y[i], g = DIV(G, SQRT(ADD(ADD(MUL(x, x), MUL(y, y)), TINY)));
      const v u = ADD(MUL(o->u[i], KEEP), MUL(x, g)), w = ADD(MUL(o->w[i], KEEP), MUL(y, g));
      px[i] = x; py[i] = y; o->x[i] = ADD(x, MUL(u, DT)); o->y[i] = ADD(y, MUL(w, DT));
    }
    for (int k = 0; k < o->bends; k++) {
      const int a = o->ba[k], b = o->bb[k], c = o->bc[k]; const float ma = o->mass[a], mb = o->mass[b], mc = o->mass[c];
      const v dx = SUB(o->x[b], o->x[a]), dy = SUB(o->y[b], o->y[a]), ex = SUB(o->x[c], o->x[b]), ey = SUB(o->y[c], o->y[b]);
      const v dd = ADD(ADD(MUL(dx, dx), MUL(dy, dy)), TINY), ee = ADD(ADD(MUL(ex, ex), MUL(ey, ey)), TINY), inv = DIV(ONE, SQRT(MUL(dd, ee)));
      const v cr = MUL(SUB(MUL(dx, ey), MUL(dy, ex)), inv), dt_ = MUL(ADD(MUL(dx, ex), MUL(dy, ey)), inv);
      // the sine of the error is enough while it is under a right angle, and past that it is as strong as it gets
      const v sn = SUB(MUL(cr, bc[k]), MUL(dt_, bs[k])), cs = ADD(MUL(dt_, bc[k]), MUL(cr, bs[k]));
      const v far = wasm_f32x4_lt(cs, ZERO), one = wasm_v128_or(wasm_v128_and(sn, S(-0.f)), ONE), err = wasm_v128_bitselect(one, sn, far);
      const v gax = DIV(wasm_f32x4_neg(dy), dd), gay = DIV(dx, dd), gcx = DIV(wasm_f32x4_neg(ey), ee), gcy = DIV(ex, ee), gbx = ADD(gax, gcx), gby = ADD(gay, gcy);
      const v den = ADD(ADD(MUL(S(ma), ADD(MUL(gax, gax), MUL(gay, gay))), MUL(S(mc), ADD(MUL(gcx, gcx), MUL(gcy, gcy)))), ADD(MUL(S(mb), ADD(MUL(gbx, gbx), MUL(gby, gby))), S(o->bsoft[k] * soften)));
      const v l = DIV(wasm_f32x4_neg(err), den), la = MUL(l, S(ma)), lb = MUL(l, S(mb)), lc = MUL(l, S(mc));
      o->x[a] = ADD(o->x[a], MUL(gax, la)); o->y[a] = ADD(o->y[a], MUL(gay, la)); o->x[c] = ADD(o->x[c], MUL(gcx, lc)); o->y[c] = ADD(o->y[c], MUL(gcy, lc));
      o->x[b] = SUB(o->x[b], MUL(gbx, lb)); o->y[b] = SUB(o->y[b], MUL(gby, lb));
    }
    for (int k = 0; k < o->rods; k++) {
      const int a = o->ra[k], b = o->rb[k]; const float ma = o->mass[a], mb = o->mass[b];
      const v dx = SUB(o->x[b], o->x[a]), dy = SUB(o->y[b], o->y[a]), d = SQRT(ADD(ADD(MUL(dx, dx), MUL(dy, dy)), TINY));
      const v l = DIV(SUB(d, S(o->rlen[k])), MUL(d, S(ma + mb + o->rsoft[k] * soften))), jx = MUL(dx, l), jy = MUL(dy, l);
      o->x[a] = ADD(o->x[a], MUL(jx, S(ma))); o->y[a] = ADD(o->y[a], MUL(jy, S(ma))); o->x[b] = SUB(o->x[b], MUL(jx, S(mb))); o->y[b] = SUB(o->y[b], MUL(jy, S(mb)));
    }
    for (int i = 0; i < n; i++) {
      v x = o->x[i], y = o->y[i]; const v r = SQRT(ADD(MUL(x, x), MUL(y, y))), nx = DIV(x, r), ny = DIV(y, r), deep = MAX(SUB(R, r), ZERO);
      x = ADD(x, MUL(nx, deep)); y = ADD(y, MUL(ny, deep));
      // friction takes back the sideways part of the step, up to a share of the push
      const v sx = SUB(x, px[i]), sy = SUB(y, py[i]), side = SUB(MUL(sy, nx), MUL(sx, ny)), most = MUL(deep, MU), back = MAX(wasm_f32x4_neg(most), MIN(most, side));
      x = ADD(x, MUL(ny, back)); y = SUB(y, MUL(nx, back));
      o->x[i] = x; o->y[i] = y; o->press[i] = ADD(o->press[i], deep);
      o->u[i] = MUL(SUB(x, px[i]), IDT); o->w[i] = MUL(SUB(y, py[i]), IDT);
    }
    o->time += dt;
  }
  v cx = ZERO, cy = ZERO, cu = ZERO, cw = ZERO, c = ZERO, q = ZERO, e = ZERO, f = ZERO; const v each = S(1.f / n);
  for (int i = 0; i < n; i++) { cx = ADD(cx, o->x[i]); cy = ADD(cy, o->y[i]); cu = ADD(cu, o->u[i]); cw = ADD(cw, o->w[i]); f = ADD(f, o->press[i]); }
  cx = MUL(cx, each); cy = MUL(cy, each); cu = MUL(cu, each); cw = MUL(cw, each);
  const v far = SQRT(ADD(ADD(MUL(cx, cx), MUL(cy, cy)), TINY)), ux = DIV(cx, far), uy = DIV(cy, far); // up
  for (int i = 0; i < n; i++) {
    const v dx = SUB(o->x[i], cx), dy = SUB(o->y[i], cy), lx = SUB(MUL(dx, uy), MUL(dy, ux)), ly = ADD(MUL(dx, ux), MUL(dy, uy)), a = S(o->restx[i]), b = S(o->resty[i]);
    c = ADD(c, ADD(MUL(lx, a), MUL(ly, b))); q = ADD(q, SUB(MUL(ly, a), MUL(lx, b)));
    const v du = SUB(o->u[i], cu), dw = SUB(o->w[i], cw); e = ADD(e, ADD(MUL(du, du), MUL(dw, dw)));
  }
  const v m = DIV(ONE, SQRT(ADD(ADD(MUL(c, c), MUL(q, q)), TINY)));
  o->cx = cx; o->cy = cy; o->tiltc = MUL(c, m); o->tilts = MUL(q, m); o->work = MUL(e, each); o->load = f;
}
