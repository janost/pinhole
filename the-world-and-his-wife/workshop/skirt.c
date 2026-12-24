/* The skirt: a sheet of N x M points on springs that do not stretch (position based dynamics), hung from her waist, bumping into four legs and the floor.
   usage: skirt in.bin out.bin   in: int32 N,M,F,loops,sub  float g,dt  then rest[M][N][3], pin[F][PIN][N][3], caps[F][C][8] (a.xyz ra b.xyz rb), axis[F][4] (x,z,yaw speed,top y) */
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#define PIN 3
#define CAPS 11
typedef float f; typedef struct { int a, b; f len, k; } Edge;
static f *load(FILE *h, long n) { f *p = malloc(n * 4); if (fread(p, 4, n, h) != (size_t)n) exit(1); return p; }
int main(int c, char **v) {
  FILE *h = fopen(v[1], "rb"); int H[5]; f G[2]; if (fread(H, 4, 5, h) != 5 || fread(G, 4, 2, h) != 2) return 1; int N = H[0], M = H[1], F = H[2], loops = H[3], sub = H[4], V = N * M, extra = 40; f g = G[0], dt = G[1] / sub;
  f *rest = load(h, V * 3L), *pin = load(h, (long)F * PIN * N * 3), *caps = load(h, (long)F * CAPS * 8), *axis = load(h, (long)F * 4); fclose(h);
  f *x = malloc(V * 12), *p = malloc(V * 12), *u = calloc(V * 3, 4); memcpy(x, rest, V * 12); f *init = pin;
  Edge *E = malloc(sizeof(Edge) * V * 8); int ne = 0; 
#define ID(i, j) ((i) * N + ((j) + N) % N)
#define ADD(q, w, kk) { int a_ = q, b_ = w; f d0 = rest[a_*3]-rest[b_*3], d1 = rest[a_*3+1]-rest[b_*3+1], d2 = rest[a_*3+2]-rest[b_*3+2]; E[ne++] = (Edge){a_, b_, sqrtf(d0*d0+d1*d1+d2*d2), kk}; }
  for (int o = 0; o < 2; o++) for (int i = 0; i < M; i++) for (int j = o; j < N; j += 2) ADD(ID(i, j), ID(i, j + 1), 1.f)
  for (int o = 0; o < 2; o++) for (int i = o; i < M - 1; i += 2) for (int j = 0; j < N; j++) ADD(ID(i, j), ID(i + 1, j), 1.f)
  for (int i = 0; i < M - 1; i++) for (int j = 0; j < N; j++) { ADD(ID(i, j), ID(i + 1, j + 1), .22f) ADD(ID(i, j + 1), ID(i + 1, j), .22f) }
  int nb = ne; for (int i = 1; i < M; i++) for (int j = 0; j < N; j++) ADD(ID(i, j), ID(i, j + 2), .05f)
  for (int i = 0; i < M - 2; i++) for (int j = 0; j < N; j++) ADD(ID(i, j), ID(i + 2, j), .10f)
  for (int i = 3; i < M; i++) for (int j = 0; j < N; j++) ADD(ID(i, j), ID(i, j + 5), .012f)
  f *down0 = malloc(M * 4); for (int i = 0; i < M; i++) down0[i] = rest[1] - rest[i*N*3+1];
  /* start: the rest shape carried to the first frame's waist */
  f cx = axis[0], cz = axis[1]; for (int i = 0; i < V; i++) { x[i*3] += cx; x[i*3+2] += cz; }
  FILE *o = fopen(v[2], "wb"); int total = F * loops + extra; 
  for (int fr = 0; fr < total; fr++) {
    int a = fr % F, b = (fr + 1) % F;
    for (int s = 1; s <= sub; s++) {
      f t = (f)s / sub; f ax = axis[a*4] + (axis[b*4] - axis[a*4]) * t, az = axis[a*4+1] + (axis[b*4+1] - axis[a*4+1]) * t, ty = axis[a*4+3] + (axis[b*4+3] - axis[a*4+3]) * t;
      for (int i = PIN * N; i < V; i++) { int k = i * 3; f fall = 1.f - .55f * dt; /* air */ u[k] *= fall; u[k+1] = u[k+1] * fall - g * dt; u[k+2] *= fall; p[k] = x[k] + u[k] * dt; p[k+1] = x[k+1] + u[k+1] * dt; p[k+2] = x[k+2] + u[k+2] * dt; }
      for (int i = 0; i < PIN * N * 3; i++) p[i] = pin[(long)a*PIN*N*3 + i] * (1 - t) + pin[(long)b*PIN*N*3 + i] * t;
      f cp[CAPS][8]; for (int q = 0; q < CAPS; q++) for (int e = 0; e < 8; e++) cp[q][e] = caps[(a*CAPS+q)*8+e] * (1 - t) + caps[(b*CAPS+q)*8+e] * t;
      for (int it = 0; it < 3; it++) {
        for (int e = 0; e < ne; e++) { Edge q = E[e]; f *A = p + q.a*3, *B = p + q.b*3; f wa = q.a >= PIN*N, wb = q.b >= PIN*N; if (wa + wb == 0) continue; f dx = B[0]-A[0], dy = B[1]-A[1], dz = B[2]-A[2], L = sqrtf(dx*dx+dy*dy+dz*dz) + 1e-9f; f k = (L - q.len) / L * q.k / (wa + wb); if (e >= nb && L > q.len) k *= .3f; dx *= k; dy *= k; dz *= k; if (wa) { A[0] += dx; A[1] += dy; A[2] += dz; } if (wb) { B[0] -= dx; B[1] -= dy; B[2] -= dz; } }
        for (int i = PIN * N; i < V; i++) { f *P = p + i*3;
          /* petticoats: they push, softly */
          f rx = P[0]-ax, rz = P[2]-az, r = sqrtf(rx*rx+rz*rz) + 1e-6f, down = (ty - P[1]) / 1.0f; f want = down < .26f ? .0f : .17f + .31f * (down - .26f); if (r < want) { f k = (want - r) / r * .10f; P[0] += rx*k; P[2] += rz*k; }
          /* and they are heavy: a ring of the skirt can swing up by a third of its drop, not more */
          f most = rest[i*3+1] + .33f * down0[i / N]; if (P[1] > most) P[1] += (most - P[1]) * .35f;
          for (int q = 0; q < CAPS; q++) { f *K = cp[q]; f bx = K[4]-K[0], by = K[5]-K[1], bz = K[6]-K[2], qx = P[0]-K[0], qy = P[1]-K[1], qz = P[2]-K[2]; f tt = (qx*bx+qy*by+qz*bz) / (bx*bx+by*by+bz*bz+1e-9f); tt = tt < 0 ? 0 : tt > 1 ? 1 : tt; f R = K[3] + (K[7]-K[3]) * tt; qx -= bx*tt; qy -= by*tt; qz -= bz*tt; f d2 = qx*qx+qy*qy+qz*qz; if (d2 < R*R) { f d = sqrtf(d2) + 1e-6f; f push = (R - d) / d;
              if (q >= 5) { /* his: the cloth goes back towards her, not round behind him */ f nx = ax - (K[0] + bx*tt), nz = az - (K[2] + bz*tt), nl = sqrtf(nx*nx+nz*nz) + 1e-6f; nx /= nl; nz /= nl; f side = (qx*nx + qz*nz); if (side < 0) { P[0] += nx * (R - side) * .5f; P[2] += nz * (R - side) * .5f; continue; } }
              P[0] += qx*push; P[1] += qy*push; P[2] += qz*push; } }
          if (P[1] < .012f) { P[1] = .012f; P[0] += (x[i*3] - P[0]) * .12f; P[2] += (x[i*3+2] - P[2]) * .12f; } }
      }
      for (int i = 0; i < V * 3; i++) { u[i] = (p[i] - x[i]) / dt; if (u[i] > 6) u[i] = 6; if (u[i] < -6) u[i] = -6; x[i] = p[i]; }
      /* a little inner friction */
      for (int i = PIN; i < M - 1; i++) for (int j = 0; j < N; j++) { int k = ID(i, j)*3, l = ID(i, j+1)*3, m = ID(i+1, j)*3; for (int e = 0; e < 3; e++) { f av = (u[k+e]*2 + u[l+e] + u[m+e]) * .25f; u[k+e] += (av - u[k+e]) * .06f; } }
    }
    if (fr >= F * (loops - 1)) fwrite(x, 12, V, o);
  }
  fclose(o); return 0;
}
