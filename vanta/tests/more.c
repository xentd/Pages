/* Plays Fox Storm, Iron Rush and Wyrmhold many millions of times. Build:
     node tests/more-table.mjs > tests/more.h && gcc -O3 -march=native -o more tests/more.c -lm
     ./more <fox|rush|wyrm> <spins in millions> <seed> [buy]
   With `buy` every spin goes straight to the feature. */
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "more.h"
static uint64_t s[4];
static inline uint64_t rotl(uint64_t x, int k) { return (x << k) | (x >> (64 - k)); }
static inline uint64_t next(void) { /* xoshiro256** */
  uint64_t r = rotl(s[1] * 5, 7) * 9, t = s[1] << 17;
  s[2] ^= s[0]; s[3] ^= s[1]; s[1] ^= s[2]; s[0] ^= s[3]; s[2] ^= t; s[3] = rotl(s[3], 45);
  return r;
}
static inline double rnd(void) { return (next() >> 11) * 0x1p-53; }
static int pick(const double *w, int n, double sum) {
  double at = rnd() * sum;
  for (int i = 0; i < n; i++) if ((at -= w[i]) < 0) return i;
  return n - 1;
}
static double total(const double *w, int n) { double t = 0; for (int i = 0; i < n; i++) t += w[i]; return t; }
/* the same draw through a table, for the inner loops */
typedef struct { double p[16]; uint8_t a[16]; } Alias;
static void alias(Alias *A, const double *w, int n) {
  double sum = total(w, n), q[16]; int small[16], large[16], ns = 0, nl = 0;
  for (int i = 0; i < 16; i++) { q[i] = i < n ? w[i] / sum * 16 : 0; A->p[i] = 1; A->a[i] = i; if (q[i] < 1) small[ns++] = i; else large[nl++] = i; }
  while (ns && nl) { int a = small[--ns], b = large[--nl]; A->p[a] = q[a]; A->a[a] = b; q[b] -= 1 - q[a]; if (q[b] < 1) small[ns++] = b; else large[nl++] = b; }
}
static inline int draw(const Alias *A) { uint64_t r = next(); int i = r & 15; return (r >> 11) * 0x1p-53 < A->p[i] ? i : A->a[i]; }

static Alias FOX, RUSH, BOX, WYRM, WYRM1, TALL;
static double base, feature; static long opened;

/* ---- Fox Storm ---- */
static double foxDrop(int heat[7][7], int *gates) {
  int g[7][7]; double won = 0;
  for (int c = 0; c < 7; c++) for (int r = 0; r < 7; r++) g[c][r] = draw(&FOX);
  for (;;) {
    uint8_t seen[7][7] = {{0}}, gone[7][7] = {{0}}; int any = 0;
    for (int c = 0; c < 7; c++) for (int r = 0; r < 7; r++) {
      int k = g[c][r]; if (!k || seen[c][r]) continue;
      int q[49], n = 1; q[0] = c * 7 + r; seen[c][r] = 1;
      for (int i = 0; i < n; i++) {
        int a = q[i] / 7, b = q[i] % 7;
        const int D[4][2] = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};
        for (int d = 0; d < 4; d++) { int x = a + D[d][0], y = b + D[d][1]; if (x < 0 || y < 0 || x > 6 || y > 6 || seen[x][y] || g[x][y] != k) continue; seen[x][y] = 1; q[n++] = x * 7 + y; }
      }
      if (n < 5) continue;
      double m = 0; for (int i = 0; i < n; i++) { int h = heat[q[i] / 7][q[i] % 7]; if (h >= 2) m += 1 << (h - 1); gone[q[i] / 7][q[i] % 7] = 1; }
      won += FOX_P[k][(n > 15 ? 15 : n) - 5] * (m < 1 ? 1 : m); any = 1;
    }
    if (!any) break;
    for (int c = 0; c < 7; c++) { int w = 6; for (int r = 6; r >= 0; r--) { if (gone[c][r]) { if (heat[c][r] < FOX_HEAT) heat[c][r]++; } else g[c][w--] = g[c][r]; } while (w >= 0) g[c][w--] = draw(&FOX); }
  }
  *gates = 0; for (int c = 0; c < 7; c++) for (int r = 0; r < 7; r++) *gates += !g[c][r];
  return won;
}
static double fox(int bought) {
  int heat[7][7] = {{0}}, gates = 0; double won = bought ? 0 : foxDrop(heat, &gates); base += won;
  if (!bought && gates < FOX_NEED) return won;
  opened++;
  int k = bought ? 0 : gates - FOX_NEED; if (k >= FOX_LEN) k = FOX_LEN - 1;
  int left = FOX_SPINS[k], given = left; double at = won; memset(heat, 0, sizeof heat);
  while (left > 0 && won < CAP) { left--; won += foxDrop(heat, &gates); if (gates >= FOX_NEED && given < FOX_MOST) { int m = FOX_MORE < FOX_MOST - given ? FOX_MORE : FOX_MOST - given; left += m; given += m; } }
  if (won > CAP) won = CAP;
  feature += won - at; return won;
}
/* ---- Iron Rush ---- */
static double line(const int *run) {
  int wilds = 0; while (wilds < 5 && run[wilds] == 0) wilds++;
  double own = wilds >= 3 ? RUSH_P[0][wilds - 3] : 0, mixed = 0; int n = wilds;
  if (wilds < 5 && run[wilds] != 1) { int k = run[wilds]; while (n < 5 && (run[n] == k || run[n] == 0)) n++; if (n >= 3) mixed = RUSH_P[k][n - 3]; }
  return own > mixed ? own : mixed;
}
static double rush(int bought) {
  int g[5][3], boxes = 0; double won = 0;
  if (bought) boxes = HOLD_NEED;
  else {
    for (int c = 0; c < 5; c++) for (int r = 0; r < 3; r++) boxes += (g[c][r] = draw(&RUSH)) == 1;
    for (int l = 0; l < 20; l++) { int run[5]; for (int c = 0; c < 5; c++) run[c] = g[c][LINES[l][c]]; won += line(run) / 20; }
  }
  base += won;
  if (boxes < HOLD_NEED) return won;
  opened++;
  double pot = 0, at = won; for (int i = 0; i < boxes; i++) pot += BOX_V[draw(&BOX)];
  int left = GOES, held = boxes;
  while (left > 0 && held < 15) { left--; int add = 0; for (int i = held; i < 15; i++) { double a = rnd() * 1000; if (a >= P_BOX + P_TRAIN) continue; pot += a >= P_BOX ? pot : BOX_V[draw(&BOX)]; add++; } held += add; if (add) left = GOES; }
  if (held == 15) pot += GRAND;
  won += pot; if (won > CAP) won = CAP; feature += won - at; return won;
}
/* ---- Wyrmhold ---- */
static double wyrmDrop(int *mult, int climb, int *eggs) {
  int g[6][7], n[6]; double won = 0;
  for (int c = 0; c < 6; c++) { n[c] = TALL_V[draw(&TALL)]; for (int r = 0; r < n[c]; r++) g[c][r] = draw(c ? &WYRM : &WYRM1); }
  for (;;) {
    uint8_t gone[6][7] = {{0}}; int done = 0, any = 0; double pay = 0;
    for (int i = 0; i < n[0]; i++) {
      int k = g[0][i]; if (k == 1 || done >> k & 1) continue; done |= 1 << k;
      double ways = 1; int c = 0;
      for (; c < 6; c++) { int hit = 0; for (int r = 0; r < n[c]; r++) hit += g[c][r] == k || !g[c][r]; if (!hit) break; ways *= hit; }
      if (c < 3) continue;
      any = 1; pay += WYRM_P[k][c - 3] * ways;
      for (int x = 0; x < c; x++) for (int r = 0; r < n[x]; r++) if (g[x][r] == k || !g[x][r]) gone[x][r] = 1;
    }
    if (!any) break;
    won += pay * *mult; if (climb) ++*mult;
    for (int c = 0; c < 6; c++) { int w = n[c] - 1; for (int r = n[c] - 1; r >= 0; r--) if (!gone[c][r]) g[c][w--] = g[c][r]; while (w >= 0) g[c][w--] = draw(c ? &WYRM : &WYRM1); }
  }
  *eggs = 0; for (int c = 0; c < 6; c++) for (int r = 0; r < n[c]; r++) *eggs += g[c][r] == 1;
  return won;
}
static double wyrm(int bought) {
  int eggs = WYRM_NEED, mult = 1; double won = bought ? 0 : wyrmDrop(&mult, 0, &eggs); base += won;
  if (eggs < WYRM_NEED) return won;
  opened++;
  int left = WYRM_SPINS + (eggs - WYRM_NEED) * WYRM_EXTRA, given = left; double at = won; mult = 1;
  while (left > 0 && won < CAP) { left--; won += wyrmDrop(&mult, 1, &eggs); if (eggs >= WYRM_NEED - 1 && given < WYRM_MOST) { int m = WYRM_MORE < WYRM_MOST - given ? WYRM_MORE : WYRM_MOST - given; left += m; given += m; } }
  if (won > CAP) won = CAP;
  feature += won - at; return won;
}

int main(int argc, char **argv) {
  const char *id = argv[1]; long n = atof(argv[2]) * 1e6; uint64_t seed = strtoull(argc > 3 ? argv[3] : "1", 0, 10); int bought = argc > 4;
  for (int i = 0; i < 4; i++) { seed += 0x9e3779b97f4a7c15ull; uint64_t z = seed; z = (z ^ (z >> 30)) * 0xbf58476d1ce4e5b9ull; z = (z ^ (z >> 27)) * 0x94d049bb133111ebull; s[i] = z ^ (z >> 31); }
  double w1[10]; memcpy(w1, WYRM_W, sizeof w1); w1[0] = 0;
  alias(&FOX, FOX_W, 9); alias(&RUSH, RUSH_W, 10); alias(&BOX, BOX_W, BOXES); alias(&WYRM, WYRM_W, 10); alias(&WYRM1, w1, 10); alias(&TALL, TALL_W, TALLS);
  double (*play)(int) = *id == 'f' ? fox : *id == 'r' ? rush : wyrm, sum = 0, sq = 0, top = 0; long hits = 0, capped = 0, over = 0;
  for (long i = 0; i < n; i++) { double w = play(bought); sum += w; sq += w * w; hits += w > 0; over += w >= 1; capped += w >= CAP; if (w > top) top = w; }
  double m = sum / n; int price = *id == 'f' ? BUY_FOX : *id == 'r' ? BUY_RUSH : BUY_WYRM; if (!bought || !price) price = 1;
  printf("%s%s spins %ld return %.5f%% give or take %.5f%% | base %.4f feature %.4f | hit %.4f, bet back or more %.4f | feature 1 in %.1f worth %.2f | top %.0f capped %ld\n", id, bought ? " bought" : "", n, 100 * m / price, 100 * sqrt((sq / n - m * m) / n) / price, base / n, feature / n, (double)hits / n, (double)over / n, (double)n / opened, feature / opened, top, capped);
}
