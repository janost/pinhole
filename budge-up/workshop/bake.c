// Path tracer for the hotel's lighting. bake <scene.bin> <out.bin> <samples>
// scene: int nt, float bulb[3], float bulbR, nt × {float p[9], n[3], albedo, kind}   kind: 0 surface, 1 lampshade, 2 window, 3 thin cloth or leaf
//        int np, np × {float p[3], n[3]}
// out:   np × {lamp straight from the bulb and shade, lamp after bouncing, the night outside, share of rays that hit a back face}
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <stdint.h>
typedef struct { float x, y, z; } v3;
static inline v3 V(float x, float y, float z) { return (v3){x, y, z}; }
static inline v3 add(v3 a, v3 b) { return V(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline v3 sub(v3 a, v3 b) { return V(a.x - b.x, a.y - b.y, a.z - b.z); }
static inline v3 mul(v3 a, float k) { return V(a.x * k, a.y * k, a.z * k); }
static inline float dot(v3 a, v3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline v3 cross(v3 a, v3 b) { return V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
static inline v3 norm(v3 a) { return mul(a, 1 / sqrtf(dot(a, a) + 1e-20f)); }
typedef struct { v3 a, e1, e2, n; float alb; int kind; } tri;
typedef struct { v3 lo, hi; int l, n; } node;
static tri *T; static int nt; static node *B; static int nb; static v3 *C;
static v3 bulb; static float bulbR; static int *S; static float *SA; static int ns; static float area;
static v3 vmin(v3 a, v3 b) { return V(fminf(a.x, b.x), fminf(a.y, b.y), fminf(a.z, b.z)); }
static v3 vmax(v3 a, v3 b) { return V(fmaxf(a.x, b.x), fmaxf(a.y, b.y), fmaxf(a.z, b.z)); }
static int ax; static float key(tri *t) { v3 c = add(t->a, mul(add(t->e1, t->e2), 1 / 3.f)); return ax == 0 ? c.x : ax == 1 ? c.y : c.z; }
static int cmp(const void *a, const void *b) { float d = key((tri *)a) - key((tri *)b); return d < 0 ? -1 : d > 0; }
static void bounds(int s, int n, v3 *lo, v3 *hi) { *lo = V(1e9, 1e9, 1e9); *hi = V(-1e9, -1e9, -1e9); for (int i = s; i < s + n; i++) { v3 p[3] = {T[i].a, add(T[i].a, T[i].e1), add(T[i].a, T[i].e2)}; for (int k = 0; k < 3; k++) { *lo = vmin(*lo, p[k]); *hi = vmax(*hi, p[k]); } } }
static float sa(v3 a, v3 b) { v3 d = sub(b, a); return d.x * d.y + d.y * d.z + d.z * d.x; }
static void build(int me, int s, int n) {
  bounds(s, n, &B[me].lo, &B[me].hi); if (n <= 4) { B[me].l = s; B[me].n = n; return; }
  float best = 1e30; int ba = 0, bs = n / 2; float *R = malloc(sizeof(float) * (n + 1));
  for (ax = 0; ax < 3; ax++) { qsort(T + s, n, sizeof(tri), cmp); v3 lo = V(1e9, 1e9, 1e9), hi = V(-1e9, -1e9, -1e9), a, b;
    for (int i = n - 1; i > 0; i--) { bounds(s + i, 1, &a, &b); lo = vmin(lo, a); hi = vmax(hi, b); R[i] = sa(lo, hi) * (n - i); } lo = V(1e9, 1e9, 1e9); hi = V(-1e9, -1e9, -1e9);
    for (int i = 1; i < n; i++) { bounds(s + i - 1, 1, &a, &b); lo = vmin(lo, a); hi = vmax(hi, b); float c = sa(lo, hi) * i + R[i]; if (c < best) { best = c; ba = ax; bs = i; } } }
  free(R); ax = ba; qsort(T + s, n, sizeof(tri), cmp); int l = nb; nb += 2; B[me].l = l; B[me].n = 0; build(l, s, bs); build(l + 1, s + bs, n - bs);
}
static int hit(v3 o, v3 d, float tmax, int any, float *tt) {
  v3 inv = V(1 / (fabsf(d.x) < 1e-9f ? 1e-9f : d.x), 1 / (fabsf(d.y) < 1e-9f ? 1e-9f : d.y), 1 / (fabsf(d.z) < 1e-9f ? 1e-9f : d.z)); int st[64], sp = 0, best = -1; st[sp++] = 0;
  while (sp) { node *b = &B[st[--sp]];
    float x0 = (b->lo.x - o.x) * inv.x, x1 = (b->hi.x - o.x) * inv.x, y0 = (b->lo.y - o.y) * inv.y, y1 = (b->hi.y - o.y) * inv.y, z0 = (b->lo.z - o.z) * inv.z, z1 = (b->hi.z - o.z) * inv.z;
    float n = fmaxf(fmaxf(fminf(x0, x1), fminf(y0, y1)), fmaxf(fminf(z0, z1), 0)), f = fminf(fminf(fmaxf(x0, x1), fmaxf(y0, y1)), fminf(fmaxf(z0, z1), tmax)); if (n > f * 1.00001f) continue;
    if (!b->n) { float *dd = (float *)&d; v3 c0 = add(B[b->l].lo, B[b->l].hi), c1 = add(B[b->l + 1].lo, B[b->l + 1].hi); (void)dd; int far = dot(sub(c1, c0), d) > 0; st[sp++] = b->l + far; st[sp++] = b->l + !far; continue; }
    for (int i = b->l; i < b->l + b->n; i++) { tri *t = &T[i]; v3 p = cross(d, t->e2); float det = dot(t->e1, p); if (fabsf(det) < 1e-12f) continue; float id = 1 / det; v3 s = sub(o, t->a); float u = dot(s, p) * id; if (u < 0 || u > 1) continue; v3 q = cross(s, t->e1); float v = dot(d, q) * id; if (v < 0 || u + v > 1) continue; float h = dot(t->e2, q) * id; if (h > 1e-4f && h < tmax) { tmax = h; best = i; if (any) return i; } } }
  *tt = tmax; return best;
}
static __thread uint32_t rs; static inline float rnd() { rs ^= rs << 13; rs ^= rs >> 17; rs ^= rs << 5; return (rs >> 8) * (1.f / 16777216.f); }
// light arriving at p from the bulb and from the glowing shade
static float direct(v3 p, v3 n) {
  float r = 0, t; float z = 1 - 2 * rnd(), a = 6.2831853f * rnd(), q = sqrtf(1 - z * z); v3 b = add(bulb, mul(V(q * cosf(a), z, q * sinf(a)), bulbR)), d = sub(b, p); float l2 = dot(d, d), l = sqrtf(l2); d = mul(d, 1 / l); float c = dot(d, n);
  if (c > 0 && hit(p, d, l - bulbR * .5f, 1, &t) < 0) r += .8f * c / (l2 + .03f);
  if (ns) { float k = rnd() * area; int i = 0; while (i < ns - 1 && k > SA[i]) i++; tri *s = &T[S[i]]; float u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } b = add(s->a, add(mul(s->e1, u), mul(s->e2, v))); d = sub(b, p); l2 = dot(d, d); l = sqrtf(l2); d = mul(d, 1 / l); c = dot(d, n); float cs = fabsf(dot(d, s->n));
    if (c > 0 && hit(p, d, l - .002f, 1, &t) < 0) r += .5f * c * cs * area * 11.f / (l2 + .03f); }
  return r;
}
int main(int argc, char **argv) {
  FILE *f = fopen(argv[1], "rb"); float h[4]; if (!fread(&nt, 4, 1, f) || !fread(h, 4, 4, f)) return 1; bulb = V(h[0], h[1], h[2]); bulbR = h[3]; T = malloc(sizeof(tri) * nt);
  for (int i = 0; i < nt; i++) { float q[14]; if (!fread(q, 4, 14, f)) return 1; v3 a = V(q[0], q[1], q[2]), b = V(q[3], q[4], q[5]), c = V(q[6], q[7], q[8]), m = V(q[9], q[10], q[11]); tri *t = &T[i]; t->a = a; t->e1 = sub(b, a); t->e2 = sub(c, a); t->n = norm(cross(t->e1, t->e2)); if (dot(t->n, m) < 0) t->n = mul(t->n, -1); t->alb = q[12]; t->kind = (int)q[13]; }
  int np; if (!fread(&np, 4, 1, f)) return 1; float *P = malloc(np * 24), *O = calloc(np, 16); if (!fread(P, 24, np, f)) return 1; fclose(f); int spp = atoi(argv[3]);
  B = malloc(sizeof(node) * 2 * nt); nb = 1; build(0, 0, nt); S = malloc(4 * nt); SA = malloc(4 * nt); for (int i = 0; i < nt; i++) if (T[i].kind == 1) { v3 c = cross(T[i].e1, T[i].e2); area += .5f * sqrtf(dot(c, c)); S[ns] = i; SA[ns++] = area; }
#pragma omp parallel for schedule(dynamic, 64)
  for (int i = 0; i < np; i++) {
    v3 n0 = V(P[i * 6 + 3], P[i * 6 + 4], P[i * 6 + 5]), p0 = add(V(P[i * 6], P[i * 6 + 1], P[i * 6 + 2]), mul(n0, .004f)); double dd = 0, in = 0, am = 0; int back = 0; rs = (i + 1) * 2654435761u | 1; for (int k = 0; k < 8; k++) rnd();
    for (int s = 0; s < spp; s++) { v3 p = p0, n = n0; float w = 1; dd += direct(p, n);
      for (int b = 0; b < 5; b++) { float u = rnd(), a = 6.2831853f * rnd(), r = sqrtf(u), t; if (b == 0) { u = (s + u) / spp; r = sqrtf(u); } v3 x = fabsf(n.x) > .6f ? V(0, 1, 0) : V(1, 0, 0), tx = norm(cross(n, x)), ty = cross(n, tx), d = norm(add(add(mul(tx, r * cosf(a)), mul(ty, r * sinf(a))), mul(n, sqrtf(1 - u) + 1e-4f)));
        int k = hit(p, d, 1e9, 0, &t); if (k < 0) { if (d.z > 0) am += w * (.35f + .65f * fmaxf(0, d.y * .5f + .7f)); break; } tri *q = &T[k]; float c = dot(d, q->n);
        if (q->kind == 2) { am += w * 1.6f; break; } if (q->kind == 1) { if (b == 0 && c > 0) back += 0; break; }
        if (c > 0 && q->kind != 3) { if (b == 0 && t < .5f) back++; break; }
        n = c > 0 ? mul(q->n, -1) : q->n; p = add(add(p, mul(d, t)), mul(n, .002f)); w *= q->alb; in += w * direct(p, n) / 3.14159f * 1.0f; if (b > 1) { if (rnd() > .7f) break; w /= .7f; } } }
    O[i * 4] = dd / spp; O[i * 4 + 1] = in / spp; O[i * 4 + 2] = am / spp; O[i * 4 + 3] = (float)back / spp; }
  f = fopen(argv[2], "wb"); fwrite(O, 16, np, f); fclose(f); return 0;
}
