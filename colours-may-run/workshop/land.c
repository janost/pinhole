// The land is a real crumpled sheet: a square of cloth, repeating in both directions, that is too big for the space it lies in.
// It buckles, falls on a few soft heaps, and settles. Writes a 512 x 512 height map with sky openness and sunlight.
//   gcc -O3 -march=native -ffast-math -fopenmp land.c -o land -lm && ./land land.bin
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define P 96.0f
#define OUT 512
typedef struct { float x, y, z; } V;
static int N; static V *p, *q, *v;
static float sx = .13f, sy = .10f;
static inline int I(int i, int j) { return ((j + N) % N) * N + (i + N) % N; }
static float hash(int n) { unsigned x = n * 374761393u + 668265263u; x = (x ^ (x >> 13)) * 1274126177u; return ((x ^ (x >> 16)) & 0xffffff) / 16777216.f; }
// periodic noise: a few plane waves with whole numbers of periods
static float waves(float x, float y, int seed, int lo, int hi, float slope) {
  float s = 0, n = 0; for (int a = -hi; a <= hi; a++) for (int b = 0; b <= hi; b++) { float k = sqrtf(a * a + b * b); if (k < lo || k > hi || (b == 0 && a <= 0)) continue;
    float w = powf(k, -slope); s += w * cosf(6.2831853f * ((a * x + b * y) / P + hash(seed + a * 57 + b * 131))); n += w * w; } return s / sqrtf(n * .5f); }
static float ground(float x, float y) { float s = waves(x, y, 5, 1, 3, 1.3f); return 2.2f * s + 2.2f; }
static float *G; static float groundAt(float x, float y) { x = x / P * 256; y = y / P * 256; float fx = floorf(x), fy = floorf(y); int i = (int)fx & 255, j = (int)fy & 255; x -= fx; y -= fy; int i1 = (i + 1) & 255, j1 = (j + 1) & 255;
  return (G[j * 256 + i] * (1 - x) + G[j * 256 + i1] * x) * (1 - y) + (G[j1 * 256 + i] * (1 - x) + G[j1 * 256 + i1] * x) * y; }
static inline void link(int a, int b, float ox, float oy, float rest, float k) {
  float dx = p[b].x + ox - p[a].x, dy = p[b].y + oy - p[a].y, dz = p[b].z - p[a].z, l = sqrtf(dx * dx + dy * dy + dz * dz) + 1e-9f, s = k * .5f * (l - rest) / l;
  p[a].x += dx * s; p[a].y += dy * s; p[a].z += dz * s; p[b].x -= dx * s; p[b].y -= dy * s; p[b].z -= dz * s; }
static void all(int di, int dj, float e, float k) { // springs from every point to its neighbour at (di, dj), in stripes that never share a point
  float c = P / N, rx = di * c * (1 + e * sx), ry = dj * c * (1 + e * sy);
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) { int a = i + di, b = j + dj; float ox = a >= N ? P : a < 0 ? -P : 0, oy = b >= N ? P : 0;
    link(I(i, j), I(a, b), ox, oy, sqrtf(rx * rx + ry * ry), k); } }
static void steps(int n, float e0, float e1, float bend) {
  float dt = .02f, g = 9.8f; for (int t = 0; t < n; t++) { float e = e0 + (e1 - e0) * fminf(1, t / (n * .6f));
    for (int k = 0; k < N * N; k++) { q[k] = p[k]; v[k].z -= g * dt; p[k].x += v[k].x * dt; p[k].y += v[k].y * dt; p[k].z += v[k].z * dt; }
    for (int it = 0; it < 14; it++) { all(1, 0, e, 1); all(0, 1, e, 1); all(1, 1, e, .35f); all(-1, 1, e, .35f); int w = N / 48; if (w > 1) { all(w, 0, e, bend); all(0, w, e, bend); } all(2, 0, e, bend); all(0, 2, e, bend); }
    for (int k = 0; k < N * N; k++) { float f = groundAt(p[k].x, p[k].y); if (p[k].z < f) { p[k].z = f; p[k].x += (q[k].x - p[k].x) * .5f; p[k].y += (q[k].y - p[k].y) * .5f; }
      float d = .975f / dt; v[k].x = (p[k].x - q[k].x) * d; v[k].y = (p[k].y - q[k].y) * d; v[k].z = (p[k].z - q[k].z) * d; } } }
static void finer(void) { int M = N; V *o = p; N *= 2; p = malloc(sizeof(V) * N * N); q = realloc(q, sizeof(V) * N * N); v = realloc(v, sizeof(V) * N * N); memset(v, 0, sizeof(V) * N * N);
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) { V r = { 0, 0, 0 }; for (int b = 0; b < 2; b++) for (int a = 0; a < 2; a++) { int x = i / 2 + a * (i & 1), y = j / 2 + b * (j & 1); V s = o[(y % M) * M + x % M]; r.x += .25f * (s.x + (x >= M ? P : 0)); r.y += .25f * (s.y + (y >= M ? P : 0)); r.z += .25f * s.z; } p[j * N + i] = r; } free(o); }
static float *H; static float hAt(float x, float y) { x -= floorf(x / OUT) * OUT; y -= floorf(y / OUT) * OUT; int i = (int)x % OUT, j = (int)y % OUT; x -= (int)x; y -= (int)y; int i1 = (i + 1) % OUT, j1 = (j + 1) % OUT;
  return (H[j * OUT + i] * (1 - x) + H[j * OUT + i1] * x) * (1 - y) + (H[j1 * OUT + i] * (1 - x) + H[j1 * OUT + i1] * x) * y; }
int main(int c, char **a) {
  G = malloc(4 * 256 * 256); for (int j = 0; j < 256; j++) for (int i = 0; i < 256; i++) G[j * 256 + i] = ground(i * P / 256, j * P / 256);
  float scale = c > 2 ? atof(a[2]) : .55f, bend = c > 3 ? atof(a[3]) : .12f; sx *= scale; sy *= scale;
  N = 96; p = malloc(sizeof(V) * N * N); q = malloc(sizeof(V) * N * N); v = calloc(N * N, sizeof(V));
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) { float x = i * P / N, y = j * P / N; p[j * N + i] = (V){ x, y, groundAt(x, y) + .5f + .35f * waves(x, y, 91, 2, 12, .4f) }; }
  steps(900, 0, 1, bend); finer(); steps(420, 1, 1, bend); finer(); steps(260, 1, 1, bend); fprintf(stderr, "settled\n");
  // lay the triangles over a regular grid; where the cloth folds over itself the top layer wins
  H = malloc(4 * OUT * OUT); for (int k = 0; k < OUT * OUT; k++) H[k] = -99; float s = OUT / P;
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) for (int t = 0; t < 2; t++) { int id[3][2] = { { i + t, j + t }, { i + 1, j }, { i, j + 1 } }; float X[3], Y[3], Z[3];
    for (int k = 0; k < 3; k++) { int u = id[k][0], w = id[k][1]; V r = p[I(u, w)]; X[k] = (r.x + (u >= N ? P : 0)) * s; Y[k] = (r.y + (w >= N ? P : 0)) * s; Z[k] = r.z; }
    float d = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (fabsf(d) < 1e-6f) continue;
    for (int y = floorf(fminf(Y[0], fminf(Y[1], Y[2]))); y <= ceilf(fmaxf(Y[0], fmaxf(Y[1], Y[2]))); y++) for (int x = floorf(fminf(X[0], fminf(X[1], X[2]))); x <= ceilf(fmaxf(X[0], fmaxf(X[1], X[2]))); x++) {
      float u = ((x - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (y - Y[0])) / d, w = ((X[1] - X[0]) * (y - Y[0]) - (x - X[0]) * (Y[1] - Y[0])) / d; if (u < -.01f || w < -.01f || u + w > 1.01f) continue;
      float z = Z[0] + u * (Z[1] - Z[0]) + w * (Z[2] - Z[0]); int k = ((y % OUT + OUT) % OUT) * OUT + (x % OUT + OUT) % OUT; if (z > H[k]) H[k] = z; } }
  float lo = 99, hi = -99; for (int k = 0; k < OUT * OUT; k++) { lo = fminf(lo, H[k]); hi = fmaxf(hi, H[k]); } fprintf(stderr, "height %g to %g\n", lo, hi);
  for (int pass = 0; pass < 14; pass++) { float *o = malloc(4 * OUT * OUT); for (int y = 0; y < OUT; y++) for (int x = 0; x < OUT; x++) o[y * OUT + x] = .5f * H[y * OUT + x] + .125f * (H[y * OUT + (x + 1) % OUT] + H[y * OUT + (x + 511) % OUT] + H[(y + 1) % OUT * OUT + x] + H[(y + 511) % OUT * OUT + x]); memcpy(H, o, 4 * OUT * OUT); free(o); }
  FILE *f = fopen(a[1], "wb"); float r[2] = { lo, hi }; fwrite(r, 4, 2, f);
  unsigned char *b = malloc(OUT * OUT * 4); float sunAz = -1.974f, sunEl = .47f;
  #pragma omp parallel for schedule(dynamic)
  for (int y = 0; y < OUT; y++) for (int x = 0; x < OUT; x++) { int k = y * OUT + x, h = (H[k] - lo) / (hi - lo) * 65535 + .5f; h = h < 0 ? 0 : h > 65535 ? 65535 : h; b[k * 4] = h >> 8; b[k * 4 + 1] = h & 255;
    float open = 0; for (int d = 0; d < 24; d++) { float t = d * 6.2831853f / 24, m = 0; for (float l = 1; l < 90; l *= 1.16f) m = fmaxf(m, (hAt(x + cosf(t) * l, y + sinf(t) * l) - H[k] - .02f) / (l / s)); open += 1 - m / sqrtf(1 + m * m); } b[k * 4 + 2] = 255 * powf(open / 24, 1) + .5f;
    float lit = 0; for (int d = 0; d < 7; d++) { float t = sunAz + (d - 3) * .022f, m = -9; for (float l = 1.5f; l < 150; l += .5f + l * .02f) m = fmaxf(m, atanf((hAt(x + cosf(t) * l, y + sinf(t) * l) - H[k]) / (l / s))); lit += fminf(1, fmaxf(0, (sunEl - m) / .07f + .5f)); } b[k * 4 + 3] = 255 * lit / 7 + .5f; }
  fwrite(b, 1, OUT * OUT * 4, f); fclose(f); return 0; }
