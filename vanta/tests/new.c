/* Plays Tomb of Khepri and Thunderhall billions of times.
   node tests/new-table.mjs > new.h && gcc -O3 -march=native -I. -o new tests/new.c -lm
   ./new tomb|storm <spins in millions> <seed> [buy] */
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "new.h"
static uint64_t s[4];
static inline uint64_t rotl(uint64_t x, int k) { return (x << k) | (x >> (64 - k)); }
static inline uint64_t next(void) { /* xoshiro256** */
  uint64_t r = rotl(s[1] * 5, 7) * 9, t = s[1] << 17;
  s[2] ^= s[0]; s[3] ^= s[1]; s[1] ^= s[2]; s[0] ^= s[3]; s[2] ^= t; s[3] = rotl(s[3], 45);
  return r;
}
/* alias tables: exact odds, one draw each */
typedef struct { int n; double cut[32]; int other[32]; } Alias;
static void alias(Alias *a, const double *w, int n) {
  double all = 0, p[32]; int small[32], big[32], ns = 0, nb = 0; a->n = n;
  for (int i = 0; i < n; i++) all += w[i];
  for (int i = 0; i < n; i++) { p[i] = w[i] / all * n; if (p[i] < 1) small[ns++] = i; else big[nb++] = i; }
  while (ns && nb) { int x = small[--ns], y = big[--nb]; a->cut[x] = p[x]; a->other[x] = y; p[y] -= 1 - p[x]; if (p[y] < 1) small[ns++] = y; else big[nb++] = y; }
  while (nb) { int y = big[--nb]; a->cut[y] = 1; a->other[y] = y; }
  while (ns) { int x = small[--ns]; a->cut[x] = 1; a->other[x] = x; }
}
static inline int draw(const Alias *a) {
  uint64_t r = next(); int i = (int)(((r >> 32) * (uint64_t)a->n) >> 32); return (r & 0xffffffff) * 0x1p-32 < a->cut[i] ? i : a->other[i];
}
static Alias A;
static double tomb_spin(int page, int *books) {
  int g[5][3]; *books = 0;
  for (int c = 0; c < 5; c++) for (int r = 0; r < 3; r++) *books += (g[c][r] = draw(&A)) == 0;
  double won = 0;
  for (int l = 0; l < TOMB_LINES; l++) {
    int w = 0; while (w < 5 && g[w][LINES[l][w]] == 0) w++;
    if (w == 5) continue;
    int sym = g[w][LINES[l][w]], n = w;
    while (n < 5 && (g[n][LINES[l][n]] == sym || g[n][LINES[l][n]] == 0)) n++;
    if (n >= 3) won += TOMB_P[sym][n - 3];
  }
  won /= TOMB_LINES;
  if (page) { int k = 0; for (int c = 0; c < 5; c++) k += g[c][0] == page || g[c][1] == page || g[c][2] == page; if (k >= 3) won += TOMB_P[page][k - 3]; }
  return won;
}
static double tomb(int buy, int *freed) {
  int b = TOMB_NEED; double t = buy ? 0 : tomb_spin(0, &b);
  if (b < TOMB_NEED) return t;
  *freed = 1; if (!buy) t += TOMB_GIFT[b > 5 ? 2 : b - 3];
  int page = 1 + (int)(((next() >> 32) * (uint64_t)(TOMB_SYMS - 1)) >> 32), left = TOMB_SPINS, given = TOMB_SPINS;
  while (left > 0 && t < CAP) {
    left--; t += tomb_spin(page, &b);
    if (b >= TOMB_NEED && given < TOMB_MOST) { int m = TOMB_MOST - given < TOMB_MORE ? TOMB_MOST - given : TOMB_MORE; left += m; given += m; }
  }
  return t;
}
static double storm_drop(double *held, int *ravens) {
  /* where symbols sit never matters here, only how many there are */
  int n[STORM_SYMS] = {0}; double won = 0;
  for (int i = 0; i < 30; i++) n[draw(&A)]++;
  for (;;) {
    int gone = 0;
    for (int k = 1; k < 9; k++) if (n[k] >= 8) { won += STORM_P[k][n[k] >= 12 ? 2 : n[k] >= 10 ? 1 : 0]; gone += n[k]; n[k] = 0; }
    if (!gone) break;
    while (gone--) n[draw(&A)]++;
  }
  *ravens = n[0]; double orbs = 0;
  for (int k = 9; k < STORM_SYMS; k++) orbs += n[k] * STORM_ORB[k];
  if (won > 0 && orbs > 0) { *held += orbs; won *= *held; }
  return won;
}
static double storm(int buy, int *freed) {
  int r = STORM_NEED; double held = 0, t = buy ? 0 : storm_drop(&held, &r);
  if (r < STORM_NEED) return t;
  *freed = 1; if (!buy) t += STORM_GIFT[r > 6 ? 2 : r - 4];
  int left = STORM_SPINS, given = STORM_SPINS; held = 0;
  while (left > 0 && t < CAP) {
    left--; t += storm_drop(&held, &r);
    if (r >= STORM_NEED - 1 && given < STORM_MOST) { int m = STORM_MOST - given < STORM_MORE ? STORM_MOST - given : STORM_MORE; left += m; given += m; }
  }
  return t;
}
int main(int argc, char **argv) {
  int is_tomb = !strcmp(argv[1], "tomb"), buy = argc > 4; uint64_t N = (uint64_t)(atof(argv[2]) * 1e6), z = strtoull(argv[3], 0, 10);
  for (int i = 0; i < 4; i++) { z += 0x9e3779b97f4a7c15ull; uint64_t x = z; x = (x ^ (x >> 30)) * 0xbf58476d1ce4e5b9ull; x = (x ^ (x >> 27)) * 0x94d049bb133111ebull; s[i] = x ^ (x >> 31); }
  alias(&A, is_tomb ? TOMB_W : STORM_W, is_tomb ? TOMB_SYMS : STORM_SYMS);
  double sum = 0, sq = 0, in_free = 0, top = 0, price = buy ? (is_tomb ? TOMB_BUY : STORM_BUY) : 1; uint64_t hits = 0, frees = 0, caps = 0;
  for (uint64_t i = 0; i < N; i++) {
    int f = 0; double t = is_tomb ? tomb(buy, &f) : storm(buy, &f);
    if (t >= CAP) { t = CAP; caps++; }
    if (t > top) top = t; if (f) { frees++; in_free += t; } hits += t > 0; t /= price; sum += t; sq += t * t;
  }
  double m = sum / N;
  printf("rtp %.4f%% +- %.4f%%  with free %.2f%%  hit %.2f%%  free 1 in %.0f  avg free %.1f  sd %.2f  top %.0f  caps 1 in %.0f\n", m * 100, sqrt((sq / N - m * m) / N) * 100, in_free / N / price * 100, 100. * hits / N, frees ? (double)N / frees : 0, frees ? in_free / frees : 0, sqrt(sq / N - m * m), top, caps ? (double)N / caps : 0);
}
