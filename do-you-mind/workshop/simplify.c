// Turns one measured neuron skeleton into a short list of branches: the longest path from the cell body first, then every side branch
// that is long enough to matter, each with the distance along the wire from the cell body.
// Build: cc -O3 -shared -fPIC -o libsimplify.so simplify.c -lm
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

typedef struct { float x, y, z; } P;
static float gap(P a, P b) { float x = a.x - b.x, y = a.y - b.y, z = a.z - b.z; return sqrtf(x * x + y * y + z * z); }

// Distance from p to the segment a-b.
static float off(P p, P a, P b) {
  float x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, l = x * x + y * y + z * z;
  float t = l > 0 ? ((p.x - a.x) * x + (p.y - a.y) * y + (p.z - a.z) * z) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  P q = { a.x + t * x, a.y + t * y, a.z + t * z }; return gap(p, q);
}

// verts in nm. soma may be NULL. Writes at most cap points (x, y, z, distance, in nm) and one count, one length and one thickness per branch.
// Returns the number of branches, or a negative number when there is no room or nothing to draw.
int simplify(int nv, int ne, const float *verts, const uint32_t *edges, const float *soma, float twig, float tol,
             int cap, float *out, int bcap, int32_t *counts, float *lengths, float *leaves, float *total) {
  const P *v = (const P *)verts; *total = 0; if (nv < 2 || ne < 1) return -1;
  int32_t *deg = calloc(nv + 1, 4), *adj = malloc(ne * 8), *order = malloc(nv * 4), *parent = malloc(nv * 4), *best = malloc(nv * 4), *path = malloc(nv * 4), *stack = malloc(nv * 8);
  float *dist = malloc(nv * 4), *height = calloc(nv, 4), *tips = calloc(nv, 4); uint8_t *keep = malloc(nv);
  for (int i = 0; i < ne; i++) { deg[edges[2 * i] + 1]++; deg[edges[2 * i + 1] + 1]++; }
  for (int i = 0; i < nv; i++) deg[i + 1] += deg[i];
  int32_t *at = malloc(nv * 4); memcpy(at, deg, nv * 4);
  for (int i = 0; i < ne; i++) { int a = edges[2 * i], b = edges[2 * i + 1]; adj[at[a]++] = b; adj[at[b]++] = a; }
  // The root is the node next to the cell body. Without one, it is the loose end farthest from the middle: that is where a nerve comes in.
  int root = 0; float bestd = -1; P mid = { 0, 0, 0 }; for (int i = 0; i < nv; i++) { mid.x += v[i].x / nv; mid.y += v[i].y / nv; mid.z += v[i].z / nv; }
  if (soma) { P s = { soma[0], soma[1], soma[2] }; bestd = 1e30f; for (int i = 0; i < nv; i++) { float d = gap(v[i], s); if (d < bestd) bestd = d, root = i; } }
  else for (int i = 0; i < nv; i++) if (deg[i + 1] - deg[i] == 1) { float d = gap(v[i], mid); if (d > bestd) bestd = d, root = i; }
  for (int i = 0; i < nv; i++) parent[i] = -2, best[i] = -1;
  int nb = 0, np = 0, seen = 0;
  for (int first = 1, r = root; r < nv; first = 0) {
    // One connected piece, breadth first. Loose crumbs are measured and skipped.
    int a = seen, z = seen; parent[r] = -1; dist[r] = 0; order[z++] = r;
    for (int i = a; i < z; i++) { int n = order[i]; for (int k = deg[n]; k < deg[n + 1]; k++) { int m = adj[k]; if (parent[m] == -2) { parent[m] = n; dist[m] = dist[n] + gap(v[n], v[m]); order[z++] = m; } } }
    for (int i = z - 1; i >= a; i--) { int n = order[i], p = parent[n]; if (tips[n] == 0) tips[n] = 1; if (p >= 0) { float l = dist[n] - dist[p]; *total += l; tips[p] += tips[n]; if (height[n] + l > height[p]) height[p] = height[n] + l, best[p] = n; } }
    seen = z;
    if (height[r] >= (first ? 0 : 4 * twig)) {
      int sp = 0; stack[sp++] = r; stack[sp++] = -1;
      while (sp) {
        int from = stack[--sp], n = stack[--sp], len = 0; // the branch starts at the node it grows from
        if (from >= 0) path[len++] = from;
        for (int m = n; m >= 0; m = best[m]) path[len++] = m;
        float start = dist[path[0]], length = dist[path[len - 1]] - start;
        memset(keep, 0, len); keep[0] = keep[len - 1] = 1;
        for (int i = from >= 0 ? 1 : 0; i < len; i++) { int m = path[i];
          for (int k = deg[m]; k < deg[m + 1]; k++) { int c = adj[k]; if (parent[c] != m || c == best[m]) continue; if (height[c] + dist[c] - dist[m] >= twig && sp + 2 < 2 * nv) stack[sp++] = c, stack[sp++] = m, keep[i] = 1; } }
        // Ramer-Douglas-Peucker between the points that have to stay
        for (int i = 0; i < len - 1;) { int j = i + 1; while (!keep[j]) j++;
          int top = i, lo = i; int32_t *todo = at; int tp = 0; todo[tp++] = j; (void)top;
          while (tp) { int hi = todo[tp - 1], far = -1; float d = tol; for (int k = lo + 1; k < hi; k++) { float e = off(v[path[k]], v[path[lo]], v[path[hi]]); if (e > d) d = e, far = k; }
            if (far >= 0) todo[tp++] = far; else { keep[hi] = 1; lo = hi; tp--; } }
          i = j; }
        if (nb >= bcap) { nb = -2; goto done; }
        int c0 = np; for (int i = 0; i < len; i++) if (keep[i]) { if (np >= cap) { nb = -3; goto done; } P p = v[path[i]]; out[4 * np] = p.x; out[4 * np + 1] = p.y; out[4 * np + 2] = p.z; out[4 * np + 3] = dist[path[i]]; np++; }
        counts[nb] = np - c0; lengths[nb] = length; leaves[nb] = tips[n]; nb++;
      }
    }
    for (r = 0; r < nv && parent[r] != -2; r++); if (seen >= nv) break;
  }
done:
  free(deg); free(adj); free(order); free(parent); free(best); free(path); free(stack); free(dist); free(height); free(tips); free(keep); free(at); return nb;
}
