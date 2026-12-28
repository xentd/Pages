/* Plays Abyss billions of times. Build: gcc -O3 -march=native -o abyss abyss.c -lm && ./abyss <drops in millions> <seed>
   The numbers come from js/core/slots.js, printed as a header by `node tests/abyss-table.mjs > tests/abyss.h`. */
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "abyss.h"
static uint64_t s[4];
static inline uint64_t rotl(uint64_t x, int k) { return (x << k) | (x >> (64 - k)); }
static inline uint64_t next(void) { /* xoshiro256** */
  uint64_t r = rotl(s[1] * 5, 7) * 9, t = s[1] << 17;
  s[2] ^= s[0]; s[3] ^= s[1]; s[1] ^= s[2]; s[0] ^= s[3]; s[2] ^= t; s[3] = rotl(s[3], 45);
  return r;
}
static uint8_t look[65536];
static inline int cell(void) { return look[next() >> 48]; }
static int g[6][5];
typedef struct { double won; int pearls, end; } Drop;
static Drop drop(int deep) {
  int n[9] = {0};
  for (int c = 0; c < 6; c++) for (int r = 0; r < 5; r++) n[g[c][r] = cell()]++;
  Drop d = {0, 0, 0};
  for (;;) {
    int won = 0; double pay = 0;
    for (int k = 1; k < 9; k++) if (n[k] >= 8) { won |= 1 << k; pay += PAYS[k][n[k] >= 12 ? 2 : n[k] >= 10 ? 1 : 0]; }
    if (!won) break;
    d.won += pay * DEPTH[deep < DEPTHS - 1 ? deep : DEPTHS - 1];
    for (int k = 1; k < 9; k++) if (won >> k & 1) n[k] = 0;
    for (int c = 0; c < 6; c++) for (int r = 0; r < 5; r++) if (won >> g[c][r] & 1) n[g[c][r] = cell()]++;
    deep++;
  }
  d.pearls = n[0]; d.end = deep;
  return d;
}
int main(int argc, char **argv) {
  double millions = argc > 1 ? atof(argv[1]) : 100; uint64_t z = argc > 2 ? strtoull(argv[2], 0, 10) : 1; int bought = argc > 3; // a third word buys the free drops every time
  for (int i = 0; i < 4; i++) { z += 0x9e3779b97f4a7c15ull; uint64_t x = z; x = (x ^ (x >> 30)) * 0xbf58476d1ce4e5b9ull; x = (x ^ (x >> 27)) * 0x94d049bb133111ebull; s[i] = x ^ (x >> 31); }
  int all = 0; for (int k = 0; k < 9; k++) all += WEIGHT[k];
  double edge = 0; int at = 0;
  for (int k = 0; k < 9; k++) { edge += WEIGHT[k]; int to = (int)lround(edge / all * 65536); while (at < to) look[at++] = k; }
  uint64_t N = (uint64_t)(millions * 1e6), hits = 0, frees = 0, over = 0, caps = 0; double sum = 0, sq = 0, base = 0, top = 0;
  for (uint64_t i = 0; i < N; i++) {
    Drop f = {0, NEED, 0}; if (!bought) f = drop(0); double t = f.won; base += t;
    if (f.pearls >= NEED) {
      frees++; if (!bought) t += GIFT[f.pearls > 6 ? 2 : f.pearls - 4];
      int left = SPINS, given = SPINS, deep = 0;
      while (left > 0 && t < CAP) {
        left--; Drop d = drop(deep); deep = d.end < DEPTHS - 1 ? d.end : DEPTHS - 1;
        if (d.pearls >= NEED - 1 && given < MOST) { int m = MOST - given < MORE ? MOST - given : MORE; left += m; given += m; }
        t += d.won;
      }
    }
    if (t >= CAP) { t = CAP; caps++; }
    sum += t; sq += t * t; hits += t > 0; over += t > 1; if (t > top) top = t;
  }
  double m = sum / N, sd = sqrt(sq / N - m * m);
  printf("rtp %.4f%% +- %.4f%%  base %.3f%%  hit %.2f%%  over bet %.2f%%  free 1 in %.0f  sd %.2f  top %.0f  caps %llu\n", m * 100, sd / sqrt((double)N) * 100, base / N * 100, 100. * hits / N, 100. * over / N, (double)N / frees, sd, top, (unsigned long long)caps);
}
