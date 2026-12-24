// The heap. Every thing is a disc with a weight, a spin and some friction. One unit is the width of an average thing; y points up and the floor is at 0.
// There are two heaps in here: the one on the screen, and one that runs ahead of it. The second starts as a copy of the first, and because they obey the
// same arithmetic it ends up the same way. That is how js/worker.js knows where a thing will come to rest while it is still in the air.
//
// Build with build.sh.

#define OUT __attribute__((visibility("default")))
#define CAP 22000
#define CELL 1.7f
#define CELLS 36000
#define HITS 64
#define SUBSTEPS 3
#define G 74.f
#define FASTEST 78.f
#define GRIP .8f        // between things
#define FLOOR_GRIP .9f
#define ROLL .2f        // how badly they roll
#define DEEP 3.f        // under this much of the heap, a thing stops moving for good
#define ABS __builtin_fabsf
#define SQRT __builtin_sqrtf
typedef unsigned u32; typedef unsigned char u8;
enum { GONE, LOOSE, STILL };
static const float H = 1.f / 60 / SUBSTEPS;

typedef struct {
  int count, loose, tick, floor, columns, rows, hits, hand; float width, hole, hx, hy, hr, due;
  int still_head[CELLS]; float top[512], hit[HITS * 4];
  float x[CAP], y[CAP], a[CAP], vx[CAP], vy[CAP], w[CAP], r[CAP], px[CAP], py[CAP], pa[CAP], ox[CAP], oy[CAP]; int list[CAP], still_next[CAP]; u8 state[CAP], slow[CAP];
} Heap;
static Heap heaps[2];
static int head[CELLS], next[CAP]; static u8 held[CAP], air[CAP]; // held: touched something in this step; air: too high up to touch the heap
#define HOT (CAP * 5)
static struct { int i, j; float nx, ny, v; } touch[HOT];

// A random number from 0 to 1 that belongs to a whole number: the n-th thing, the k-th question.
static float chance(u32 n, u32 k) {
  u32 h = (n + 1) * 0x9e3779b1u ^ (k + 7) * 0x85ebca6bu; h = (h ^ h >> 15) * 0x2c1b3c6du; h = (h ^ h >> 12) * 0x297a2d39u; return (float)((h ^ h >> 15) >> 8) / 16777216.f;
}
static int clampi(int v, int lo, int hi) { return v < lo ? lo : v > hi ? hi : v; }
static int cell_of(Heap *S, float x, float y) { return clampi((int)(y / CELL + 1), 0, S->rows - 1) * S->columns + clampi((int)(x / CELL + 1), 0, S->columns - 1); }
static int column(float x) { return clampi((int)x, 0, 511); }

OUT Heap *heap(int k) { return &heaps[k]; }
OUT int offset_of(int k) { Heap *S = 0; void *p[] = { S->x, S->y, S->a, S->r, S->state, S->top, S->hit, S->list, S->vx, S->vy }; return (int)(__SIZE_TYPE__)p[k]; }
OUT void start(int k, float width, float height) {
  Heap *S = &heaps[k]; S->count = S->loose = S->tick = S->hits = S->hand = 0; S->floor = 1; S->hole = 0; S->width = width; S->due = 0;
  S->columns = (int)(width / CELL) + 3; S->rows = clampi((int)(height * 2.3f / CELL) + 6, 8, CELLS / S->columns); for (int c = 0; c < CELLS; c++) S->still_head[c] = -1; for (int c = 0; c < 512; c++) S->top[c] = 0;
}
OUT void run_ahead_from_here(void) {
  Heap *A = &heaps[0], *B = &heaps[1]; int n = A->count; __builtin_memcpy(B, A, (char *)A->x - (char *)A);
#define COPY(f) __builtin_memcpy(B->f, A->f, n * sizeof *A->f);
  COPY(x) COPY(y) COPY(a) COPY(vx) COPY(vy) COPY(w) COPY(r) COPY(ox) COPY(oy) COPY(state) COPY(slow) COPY(still_next) __builtin_memcpy(B->list, A->list, A->loose * sizeof(int));
}
OUT int count(int k) { return heaps[k].count; }
OUT int loose(int k) { return heaps[k].loose; }
OUT int hits(int k) { return heaps[k].hits; }
OUT void open_floor(float hole) { heaps[0].floor = 0; heaps[0].hole = hole; }
OUT void hand(int on, float x, float y, float r) { Heap *S = &heaps[0]; S->hand = on; S->hx = x; S->hy = y; S->hr = r; }

static float size_of(u32 n, u32 seed) { float c = chance(n, 11 + seed); return n < 26 ? .52f + .2f * c : .34f + .2f * c + (chance(n, 12 + seed) > .86f ? .24f * chance(n, 13 + seed) : 0); }

// Things come in from above the top of what can be seen, `rate` of them a second, over `spread` units around x.
OUT void pour(int k, float rate, float x, float spread, float y, float speed, u32 seed) {
  Heap *S = &heaps[k]; S->due += rate / 60;
  while (S->due >= 1 && S->count < CAP) {
    S->due -= 1; int n = S->count++; float r = size_of(n, seed), bx = 0, by = 0, best = -1;
    for (u32 t = 0; t < 5; t++) { // the emptiest of a few places
      float tx = x + (chance(n, 20 + t + seed) + chance(n, 30 + t + seed) - 1) * spread, ty = y + chance(n, 40 + t + seed) * (rate > 60 ? 3.f : .2f), near = 9;
      if (tx < r) tx = r + chance(n, 50 + t) * spread * .5f; if (tx > S->width - r) tx = S->width - r - chance(n, 50 + t) * spread * .5f;
      if (tx < r) tx = r;
      for (int q = S->loose - 1; q >= 0 && q > S->loose - 120; q--) { int j = S->list[q]; float dx = S->x[j] - tx, dy = S->y[j] - ty, d = dx * dx + dy * dy; if (d < near) near = d; }
      if (near > best) { best = near; bx = tx; by = ty; }
    }
    S->x[n] = bx; S->y[n] = by; S->vx[n] = (chance(n, 5 + seed) - .5f) * 5; S->vy[n] = -speed; S->w[n] = (chance(n, 6 + seed) - .5f) * (n < 26 ? 9 : 16); S->a[n] = chance(n, 3 + seed) * 6.2831853f; S->r[n] = r; S->ox[n] = S->oy[n] = -99; S->state[n] = LOOSE; S->slow[n] = 0; S->list[S->loose++] = n;
  }
}

static void rest(Heap *S, int i) { int c = cell_of(S, S->x[i], S->y[i]); S->state[i] = STILL; S->vx[i] = S->vy[i] = S->w[i] = 0; S->still_next[i] = S->still_head[c]; S->still_head[c] = i; }
static void wake(Heap *S, int i) {
  if (S->state[i] != STILL) return; int *k = &S->still_head[cell_of(S, S->x[i], S->y[i])]; while (*k != i) k = &S->still_next[*k]; *k = S->still_next[i];
  S->state[i] = LOOSE; S->slow[i] = 0; S->list[S->loose++] = i;
}
OUT void wake_all(void) { for (int i = 0; i < heaps[0].count; i++) wake(&heaps[0], i); }
// Whatever was lying on something that moves has to be able to fall: a cone that opens upwards.
static void wake_above(Heap *S, float x, float y, float r) {
  for (int i = 0; i < S->count; i++) if (S->state[i] == STILL) { float up = S->y[i] - y; if (up > -r && ABS(S->x[i] - x) < r + (up > 0 ? up * .7f : 0)) wake(S, i); }
}
// One thing gets knocked out of its place, and so does what was leaning on it.
static void knock(Heap *S, int k) {
  float X = S->x[k], Y = S->y[k]; int c0 = clampi((int)(X / CELL), 0, S->columns - 1), r0 = clampi((int)(Y / CELL + 1), 0, S->rows - 1); wake(S, k);
  for (int gy = r0; gy <= r0 + 1 && gy < S->rows; gy++) for (int gx = c0; gx <= c0 + 2 && gx < S->columns; gx++) for (int j = S->still_head[gy * S->columns + gx]; j >= 0;) {
    int n = S->still_next[j]; float dx = S->x[j] - X, dy = S->y[j] - Y; if (dy > 0 && dx * dx + dy * dy < 2.4f) wake(S, j); j = n;
  }
}

OUT void step(int which) {
  Heap *S = &heaps[which]; float *x = S->x, *y = S->y, *a = S->a, *vx = S->vx, *vy = S->vy, *w = S->w, *r = S->r, *px = S->px, *py = S->py, *pa = S->pa, W = S->width; int *list = S->list, columns = S->columns, rows = S->rows, cells = columns * rows;
  S->hits = 0; S->tick++; __builtin_memset(held, 0, S->count); if (S->hand) wake_above(S, S->hx, S->hy, S->hr + 1.4f);
  // What is still falling passes in front of what is bouncing back up. Nobody can tell, and it halves the work.
  for (int q = 0; q < S->loose; q++) { int i = list[q], c = column(x[i]); float t = S->top[c]; if (c && S->top[c - 1] > t) t = S->top[c - 1]; if (c < 511 && S->top[c + 1] > t) t = S->top[c + 1]; air[i] = y[i] > t + 3.2f && !S->hand; }
  for (int s = 0; s < SUBSTEPS; s++) {
    int hot = 0, n = S->loose; __builtin_memset(head, 255, cells * sizeof(int));
    for (int q = 0; q < n; q++) {
      int i = list[q]; vy[i] -= G * H; if (vy[i] < -FASTEST) vy[i] = -FASTEST; px[i] = x[i]; py[i] = y[i]; pa[i] = a[i]; x[i] += vx[i] * H; y[i] += vy[i] * H; a[i] += w[i] * H;
      if (air[i]) continue; int c = cell_of(S, x[i], y[i]); next[i] = head[c]; head[c] = i;
    }
    for (int q = 0; q < n; q++) {
      int i = list[q]; if (air[i] && x[i] > 1 && x[i] < W - 1) continue; float ri = r[i], im = 1 / (ri * ri), xi = x[i], yi = y[i]; int cx = clampi((int)(xi / CELL + 1), 0, columns - 1), cy = clampi((int)(yi / CELL + 1), 0, rows - 1);
      int x0 = cx ? cx - 1 : 0, x1 = cx + 1 < columns ? cx + 1 : cx, y0 = cy ? cy - 1 : 0, y1 = cy + 1 < rows ? cy + 1 : cy;
      for (int gy = y0; gy <= y1; gy++) for (int gx = x0; gx <= x1; gx++) for (int still = 0, c = gy * columns + gx; still < 2; still++)
        for (int j = still ? S->still_head[c] : head[c]; j >= 0; j = still ? S->still_next[j] : next[j]) {
          if (!still && j >= i) continue;
          float dx = xi - x[j], dy = yi - y[j], reach = ri + r[j], d2 = dx * dx + dy * dy; if (d2 >= reach * reach || d2 < 1e-9f) continue;
          float d = SQRT(d2), nx = dx / d, ny = dy / d, jm = still ? 0 : 1 / (r[j] * r[j]), push = (reach - d) / (im + jm);
          // how far the two skins have slid past each other, and how much of that friction can take back
          float tx = -ny, ty = nx, slide = (xi - px[i]) * tx + (yi - py[i]) * ty - (a[i] - pa[i]) * ri; if (!still) slide -= (x[j] - px[j]) * tx + (y[j] - py[j]) * ty + (a[j] - pa[j]) * r[j];
          float grab = slide / (3 * (im + jm)), most = GRIP * push; if (grab > most) grab = most; else if (grab < -most) grab = -most;
          if (hot < HOT) { touch[hot].i = i; touch[hot].j = still ? -1 - j : j; touch[hot].nx = nx; touch[hot].ny = ny; touch[hot++].v = (vx[i] - (still ? 0 : vx[j])) * nx + (vy[i] - (still ? 0 : vy[j])) * ny; }
          float fx = nx * push - tx * grab, fy = ny * push - ty * grab; xi += fx * im; yi += fy * im; a[i] += grab * im * 2 / ri;
          if (!still) { x[j] -= fx * jm; y[j] -= fy * jm; a[j] += grab * jm * 2 / r[j]; }
        }
      // the floor, unless it has a hole in it, and the sides of the window
      if (yi < ri && yi > -1.5f && (S->floor || ABS(xi - W / 2) > S->hole)) {
        float deep = ri - yi, slide = xi - px[i] + (a[i] - pa[i]) * ri, grab = slide / 3, most = FLOOR_GRIP * deep; if (grab > most) grab = most; else if (grab < -most) grab = -most;
        if (hot < HOT) { touch[hot].i = i; touch[hot].j = CAP; touch[hot].nx = 0; touch[hot].ny = 1; touch[hot++].v = vy[i]; }
        yi = ri; xi -= grab; a[i] -= grab * 2 / ri;
      }
      if (xi < ri) xi = ri; else if (xi > W - ri) xi = W - ri;
      if (S->hand) { float dx = xi - S->hx, dy = yi - S->hy, reach = S->hr + ri, d2 = dx * dx + dy * dy; if (d2 < reach * reach && d2 > 1e-9f) { float d = SQRT(d2), k = reach - d; if (k > .4f) k = .4f; xi += dx / d * k; yi += dy / d * k; } }
      x[i] = xi; y[i] = yi;
    }
    for (int q = 0; q < n; q++) { int i = list[q]; vx[i] = (x[i] - px[i]) / H; vy[i] = (y[i] - py[i]) / H; w[i] = (a[i] - pa[i]) / H; if (!S->floor) { if (vy[i] > 0) vy[i] *= .1f; vx[i] *= .996f; } } // when the floor goes, nothing jumps for joy
    // Bounce, and what the corners of a thing that isn't really round do to its rolling
    for (int q = 0; q < hot; q++) {
      int i = touch[q].i, j = touch[q].j, both = j >= 0 && j < CAP; float nx = touch[q].nx, ny = touch[q].ny, before = touch[q].v, im = 1 / (r[i] * r[i]), jm = both ? 1 / (r[j] * r[j]) : 0;
      w[i] *= 1 - ROLL; held[i] = 1; if (both) { w[j] *= 1 - ROLL; held[j] = 1; } if (before > -5 || !S->floor) continue;
      float now = (vx[i] - (both ? vx[j] : 0)) * nx + (vy[i] - (both ? vy[j] : 0)) * ny, k = (-before * (j == CAP ? .36f : .24f) - now) / (im + jm); if (k <= 0) continue;
      vx[i] += nx * k * im; vy[i] += ny * k * im; if (both) { vx[j] -= nx * k * jm; vy[j] -= ny * k * jm; }
      if (before < -9) { float kick = (chance(i, S->tick) - .5f) * before * .2f; w[i] += kick / r[i]; vx[i] += kick * .22f; if (S->hits < HITS) { float *h = S->hit + S->hits++ * 4; h[0] = i; h[1] = x[i]; h[2] = y[i]; h[3] = -before; } }
      if (j < 0 && before < -16 && S->top[column(x[i])] - y[-1 - j] < 2.2f) knock(S, -1 - j);
    }
  }
  // Things that have come to rest are left alone from then on, until something hits them hard. That is what makes thousands of them affordable.
  int m = 0, n = S->loose;
  for (int q = 0; q < n; q++) {
    int i = list[q]; if (y[i] < -5) { S->state[i] = GONE; y[i] = -1000; continue; }
    float v2 = vx[i] * vx[i] + vy[i] * vy[i]; int buried = S->top[column(x[i])] - y[i] > DEEP, slow = S->slow[i];
    if (v2 > (buried ? 40.f : 1.6f)) slow = 0; else if (slow < 240) slow += buried ? 4 : 1; S->slow[i] = slow;
    // shivering on the spot counts as resting too: every half a second, look how far it really got
    if ((S->tick + i) % 32 == 0) { float mx = x[i] - S->ox[i], my = y[i] - S->oy[i]; if (held[i] && mx * mx + my * my < .05f) slow = 99; S->ox[i] = x[i]; S->oy[i] = y[i]; }
    if (slow > 30 && S->floor && !S->hand) { rest(S, i); continue; }
    list[m++] = i;
  }
  S->loose = m; int wide = column(W) + 1; for (int c = 0; c < wide; c++) S->top[c] = 0;
  for (int i = 0; i < S->count; i++) if (S->state[i] == STILL || S->state[i] == LOOSE && held[i] && vx[i] * vx[i] + vy[i] * vy[i] < 200) { int c = column(x[i]); if (y[i] + r[i] > S->top[c]) S->top[c] = y[i] + r[i]; }
}
