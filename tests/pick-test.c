// cc -o /tmp/pick tests/pick-test.c -lm && /tmp/pick — вибір 16-го каналу з 32 і перерахунок до 16 кГц
#include <stdio.h>
#include <stdlib.h>
#include "../native/pick.h"
static double run(double rate, fmt_t f, int bytes, double hz, double other, int *count) {
  static uint8_t fr[32 * 4]; static int16_t o[40000]; resamp_t r; rs_init(&r, rate); int n = 0;
  for (int i = 0; i < rate * 2; i++) {
    for (int c = 0; c < 32; c++) {
      double v = c == 15 ? 0.25 * sin(2 * M_PI * hz * i / rate) : other * (rand() / (double)RAND_MAX - 0.5); uint8_t *p = fr + c * bytes;
      if (f == F32) { float x = v; memcpy(p, &x, 4); } else if (f == S16) { int16_t x = v * 32767; memcpy(p, &x, 2); } else { int32_t x = v * 2147483647.0; if (f == S24) memcpy(p, (uint8_t *)&x + 1, 3); else memcpy(p, &x, 4); }
    }
    n += rs_push(&r, pick(fr, bytes, f, 15), o + n, 40000 - n);
  }
  double s = 0; for (int i = 200; i < n; i++) s += (double)o[i] * o[i]; *count = n; return 20 * log10(sqrt(s / (n - 200)) / 32768 + 1e-9);
}
int main(void) {
  struct { double rate; fmt_t f; int b; double hz; int loud; } T[] = { {48000, F32, 4, 1000, 1}, {48000, S24, 3, 1000, 1}, {48000, S32, 4, 3000, 1}, {44100, S16, 2, 1000, 1}, {16000, F32, 4, 1000, 1}, {48000, F32, 4, 12000, 0} };
  int bad = 0; for (int i = 0; i < 6; i++) { int n; double d = run(T[i].rate, T[i].f, T[i].b, T[i].hz, 1.0, &n); int ok = abs(n - 32000) < 40 && (T[i].loud ? fabs(d + 15.05) < 0.5 : d < -60); bad += !ok; printf("%s %.0f Гц, формат %d, тон %.0f: %.1f дБ, %d відліків\n", ok ? "✅" : "❌", T[i].rate, T[i].f, T[i].hz, d, n); }
  return bad;
}
