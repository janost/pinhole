// Walks through all the windows that can be seen, from the front of the pile to the back, and lists them for the graphics chip. A window that lies entirely
// behind windows that came before is left out, with everything on it. Build with build.sh.

#define DEEP 200
#define MOST 9
#define CAP 170000
#define BIG 16000
#define MASK 200
#define PUT(to) { float *p = (to); p[0] = n->a; p[1] = n->b; p[2] = n->c; p[3] = n->d; p[4] = n->e; p[5] = n->f; p[6] = n->hue; }
#define EXPORT(name) __attribute__((export_name(#name)))

typedef struct { double a, b, c, d, e, f, hue, px; int slot, next; } Node;
static double sqrt_(double x) { return __builtin_sqrt(x); }
static double max_(double x, double y) { return x > y ? x : y; }

double maps[DEEP * MOST * 6], view[6], steps[MOST];       // in: every window as seen at each depth, the view in px, the step round the colours
int order[MOST];                                          // in: from the bottom of the pile to the top
float big[BIG * 10], small[CAP * 8], arrows[BIG * 10], pen0[4000], pen1[40000], pen2[BIG * 10];
int counts[8];                                            // out: windows, big, small, arrows, three sizes for the pen
static Node stack[DEEP]; static unsigned char mask[MASK * MASK];

EXPORT(at) void *at(int n) { void *p[] = { maps, view, steps, order, big, small, arrows, pen0, pen1, pen2, counts }; return p[n]; }

/** Marks the tiles that a window covers altogether: for each row of them, the stretch between its slanting sides. */
static void cover(const Node *n, double wide, double bar, double tile, int cols, int rows) {
  double w = wide * .985, h = 1 + bar * .95, l = .985, p[8] = { n->e - n->a * w - n->c * h, n->f - n->b * w - n->d * h, n->e + n->a * w - n->c * h, n->f + n->b * w - n->d * h, n->e + n->a * w + n->c * l, n->f + n->b * w + n->d * l, n->e - n->a * w + n->c * l, n->f - n->b * w + n->d * l };
  double lo = 1e9, hi = -1e9; for (int i = 1; i < 8; i += 2) { if (p[i] < lo) lo = p[i]; if (p[i] > hi) hi = p[i]; }
  if (hi < 0 || lo > rows * tile) return; int first = lo < 0 ? 0 : (int)(lo / tile) + 1, end = hi > rows * tile ? rows : (int)(hi / tile);
  for (int y = first; y < end; y++) {
    double from = -1e9, to = 1e9;
    for (int k = 0; k < 2; k++) {
      double Y = (y + k) * tile, a = 1e9, b = -1e9;
      for (int i = 0; i < 8; i += 2) { double y0 = p[i + 1], y1 = p[(i + 3) & 7]; if ((y0 <= Y) == (y1 <= Y)) continue; double x = p[i] + (p[(i + 2) & 7] - p[i]) * (Y - y0) / (y1 - y0); if (x < a) a = x; if (x > b) b = x; }
      if (a > from) from = a; if (b < to) to = b;
    }
    if (to <= 0 || from >= cols * tile) continue; int x0 = from <= 0 ? 0 : (int)(from / tile) + 1, x1 = to >= cols * tile ? cols : (int)(to / tile);
    for (int x = x0; x < x1; x++) mask[y * MASK + x] = 1;
  }
}

EXPORT(walk) void walk(int top, double width, double height, double wide, double bar, double reach, double thr, double large, int solid, int bare, double hue) {
  double tile = max_(10, height / 80 > width / 190 ? height / 80 : width / 190); int cols = (int)(width / tile), rows = (int)(height / tile), k = 0, b = 0, s = CAP, a = 0, l0 = 0, l1 = 0, l2 = 0, d = 0, fresh = 1;
  for (int i = 0; i < rows * MASK; i++) mask[i] = 0;
  const double Z = .9 / (2 * CAP);
  stack[0] = (Node){ view[0], view[1], view[2], view[3], view[4], view[5], hue, 1e9, -1, 0 };
  while (d >= 0) {
    Node *n = &stack[d];
    if (fresh) { // its pointer lies in front of everything on it
      fresh = 0; n->next = d < DEEP - 1 && k < CAP * 3 / 2 ? top : 0;
      if (n->px >= large && a < BIG) { PUT(arrows + a * 10); arrows[a * 10 + 7] = .05 + Z * ++k; arrows[a * 10 + 8] = d; arrows[a * 10 + 9] = 0; a++; }
    }
    if (!n->next) { // everything on it is done, so now the window itself (the desktop is no more than the background)
      float z = .05 + Z * ++k;
      if (n->px >= large) {
        if (d && (!bare || d < 2) && b < BIG) { float *q = big + b++ * 10; PUT(q); q[7] = z; q[8] = d; q[9] = n->slot; }
        float *q = 0; if (n->px > 200) { if (l0 < 400) q = pen0 + l0++ * 10; } else if (n->px > 40) { if (l1 < 4000) q = pen1 + l1++ * 10; } else if (l2 < BIG) q = pen2 + l2++ * 10;
        if (q) { PUT(q); q[7] = z; q[8] = d; q[9] = n->slot; }
        if (solid && n->px > tile * 2.2) cover(n, wide, bar, tile, cols, rows);
      } else if (s > 0) { float *q = small + --s * 8; PUT(q); q[7] = z; }
      d--; continue;
    }
    int slot = order[--n->next]; const double *m = maps + (d * MOST + slot) * 6;
    double px = sqrt_(__builtin_fabs((n->a * n->d - n->b * n->c) * (m[0] * m[3] - m[1] * m[2]))) * 2; if (px < thr) continue;
    double A = n->a * m[0] + n->c * m[1], B = n->b * m[0] + n->d * m[1], C = n->a * m[2] + n->c * m[3], D = n->b * m[2] + n->d * m[3], x = n->a * m[4] + n->c * m[5] + n->e, y = n->b * m[4] + n->d * m[5] + n->f, r = reach * sqrt_(max_(A * A + B * B, C * C + D * D));
    if (x + r < 0 || y + r < 0 || x - r > width || y - r > height) continue;
    if (solid) {
      int x0 = x - r < 0 ? 0 : (int)((x - r) / tile), x1 = x + r >= cols * tile ? cols - 1 : (int)((x + r) / tile), y0 = y - r < 0 ? 0 : (int)((y - r) / tile), y1 = y + r >= rows * tile ? rows - 1 : (int)((y + r) / tile), hidden = 1;
      for (int v = y0; v <= y1 && hidden; v++) for (const unsigned char *q = mask + v * MASK + x0, *e = mask + v * MASK + x1; q <= e; q++) if (!*q) { hidden = 0; break; }
      if (hidden) continue;
    }
    stack[++d] = (Node){ A, B, C, D, x, y, n->hue + steps[slot], px, slot, 0 }; fresh = 1;
  }
  counts[0] = k; counts[1] = b; counts[2] = s; counts[3] = a; counts[4] = l0; counts[5] = l1; counts[6] = l2;
}
