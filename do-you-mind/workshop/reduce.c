// Second pass over the simplified skeletons: drops short twigs and thins each branch again, harder, for the dense repeated cell types.
#include <math.h>
#include <string.h>
typedef unsigned char u8;
static float off(const float *p, const float *a, const float *b) {
  float x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], l = x * x + y * y + z * z;
  float t = l > 0 ? ((p[0] - a[0]) * x + (p[1] - a[1]) * y + (p[2] - a[2]) * z) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  float dx = p[0] - a[0] - t * x, dy = p[1] - a[1] - t * y, dz = p[2] - a[2] - t * z; return sqrtf(dx * dx + dy * dy + dz * dz);
}
// Keeps points of one branch. Returns how many are kept; mask gets 1 for each kept point.
int thin(int n, const float *pts, float tol, u8 *mask, int *stack) {
  memset(mask, 0, n); if (n < 2) { if (n) mask[0] = 1; return n; }
  mask[0] = mask[n - 1] = 1; int sp = 0, lo = 0; stack[sp++] = n - 1; int kept = 2;
  while (sp) { int hi = stack[sp - 1], far = -1; float d = tol;
    for (int k = lo + 1; k < hi; k++) { float e = off(pts + 4 * k, pts + 4 * lo, pts + 4 * hi); if (e > d) d = e, far = k; }
    if (far >= 0) stack[sp++] = far; else { lo = hi; sp--; } }
  for (int i = 1; i < n - 1; i++) if (!mask[i]) { } // marks set below
  // rebuild: the walk above only tracked the stack, so redo it marking kept points
  memset(mask, 0, n); mask[0] = mask[n - 1] = 1; sp = 0; lo = 0; stack[sp++] = n - 1; kept = 2;
  while (sp) { int hi = stack[sp - 1], far = -1; float d = tol;
    for (int k = lo + 1; k < hi; k++) { float e = off(pts + 4 * k, pts + 4 * lo, pts + 4 * hi); if (e > d) d = e, far = k; }
    if (far >= 0) { stack[sp++] = far; mask[far] = 1; kept++; } else { lo = hi; sp--; } }
  return kept;
}
