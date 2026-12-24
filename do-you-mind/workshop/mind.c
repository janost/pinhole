// One fly's nervous system, cell by cell. Every cell is the same leaky integrate-and-fire cell, after Shiu et al., Nature 634 (2024):
// charge leaks away, arriving spikes add or take away charge depending on what the sending cell releases, and a cell that passes its
// threshold spikes, empties and rests. Two things are not theirs: a cell that has just fired tires for a while, and a synapse counts
// for more on a cell that has few of them (ear[], the square root of its share). Without the second, nothing the eye sees gets out of
// the eye. Who is wired to whom is measured; how hard they push is a setting.
// One step is one millisecond of fly time. Built by workshop/build.sh for WebAssembly.
typedef unsigned char u8; typedef unsigned short u16; typedef unsigned int u32; typedef int i32;
#define LATE 8          // how many milliseconds of delay the post can hold
#define QCAP 49152      // spikes in flight per millisecond; beyond this the rest wait for the next one
#define REST 3          // milliseconds a cell is deaf after it fires
#define LEAK .05f       // how fast charge moves towards what the inputs ask for
#define FADE .8187f     // what is left of an input after a millisecond (a 5 ms memory)
#define FLOOR -20.f

static int N; static u32 *start, *edge; static u8 *sign, *rest, *fired; static float *v, *g, *adapt, *drive, *ear;
static u32 *queue, *spikes; static int waiting[LATE]; static int clock_, nspikes, scap;
static float gain = .2f, damp = 1.f, tire = .04f, cool = .995f, hum = 0.f;
static u32 seed = 2463534242u;
static float chance(void) { seed ^= seed << 13; seed ^= seed >> 17; seed ^= seed << 5; return (float)(seed >> 8) * (1.f / 16777216.f); }

__attribute__((visibility("default"))) void wire(int n, int cap, u32 *st, u32 *ed, u8 *sg, float *vv, float *gg, float *ad, float *dr, u8 *rs, u8 *fr, u32 *q, u32 *sp, float *ea) {
  N = n; ear = ea; scap = cap; start = st; edge = ed; sign = sg; v = vv; g = gg; adapt = ad; drive = dr; rest = rs; fired = fr; queue = q; spikes = sp;
  clock_ = nspikes = 0; for (int i = 0; i < LATE; i++) waiting[i] = 0;
  for (int i = 0; i < n; i++) { v[i] = g[i] = adapt[i] = 0.f; rest[i] = 0; fired[i] = 0; }
}
extern unsigned char __heap_base;
__attribute__((visibility("default"))) unsigned int heap(void) { return (unsigned int)&__heap_base; }   // first byte the page may use
__attribute__((visibility("default"))) void tune(float a, float b, float c, float d, float e) { gain = a; damp = b; tire = c; cool = d; hum = e; }
__attribute__((visibility("default"))) int when(void) { return clock_; }
__attribute__((visibility("default"))) void calm(void) { for (int i = 0; i < N; i++) { v[i] = g[i] = adapt[i] = 0.f; rest[i] = 0; } for (int i = 0; i < LATE; i++) waiting[i] = 0; }

// Runs `ms` milliseconds. drive[i] is the chance per millisecond that the world outside makes cell i fire.
// Fills spikes[] with who fired (newest last, up to cap) and counts them in fired[]. Returns how many were written.
__attribute__((visibility("default"))) int step(int ms) {
  nspikes = 0;
  for (int s = 0; s < ms; s++) {
    int slot = clock_ & (LATE - 1), n = waiting[slot]; waiting[slot] = 0;
    for (int k = 0; k < n; k++) { u32 i = queue[slot * QCAP + k]; float w = sign[i] == 2 ? gain : sign[i] == 0 ? -gain * damp : 0.f;
      if (w != 0.f) for (u32 e = start[i], z = start[i + 1]; e < z; e++) { u32 t = edge[e]; g[t >> 8] += w * (float)(t & 255u); } }
    for (int i = 0; i < N; i++) {
      g[i] *= FADE; adapt[i] *= cool;
      if (rest[i]) { rest[i]--; continue; }
      v[i] += (g[i] * ear[i] - v[i]) * LEAK; if (v[i] < FLOOR) v[i] = FLOOR;
      if (v[i] > 7.f + adapt[i] || (drive[i] > 0.f && chance() < drive[i]) || (hum > 0.f && chance() < hum)) {
        v[i] = 0.f; g[i] = 0.f; rest[i] = REST; adapt[i] += tire;
        int l = (clock_ + 2) & (LATE - 1); if (waiting[l] < QCAP) queue[l * QCAP + waiting[l]++] = (u32)i;
        if (fired[i] < 255) fired[i]++; if (nspikes < scap) spikes[nspikes++] = (u32)i;
      }
    }
    clock_++;
  }
  return nspikes;
}
