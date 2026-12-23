// Вибір одного каналу з кадрів WASAPI і перерахунок до 16 кГц моно s16. Без Windows-залежностей, щоб перевіряти окремо (tests/pick-test.c).
#include <math.h>
#include <stdint.h>
#include <string.h>
typedef enum { F32, S16, S24, S32 } fmt_t;

static float pick(const uint8_t *frame, int bytes, fmt_t f, int ch) {
  const uint8_t *p = frame + ch * bytes;
  if (f == F32) { float v; memcpy(&v, p, 4); return v; }
  if (f == S16) { int16_t v; memcpy(&v, p, 2); return v / 32768.f; }
  if (f == S24) return (float)((int32_t)((uint32_t)p[0] << 8 | (uint32_t)p[1] << 16 | (uint32_t)p[2] << 24) / 2147483648.0);
  int32_t v; memcpy(&v, p, 4); return (float)(v / 2147483648.0);
}

// Зрізаємо все вище ~7,2 кГц (sinc із вікном Ханна), щоб високі частоти не перетворились на шум
#define HALF 32
#define RING 256
typedef struct { double step, pos; float ring[RING]; int64_t n; } resamp_t;
static void rs_init(resamp_t *r, double rate) { memset(r, 0, sizeof *r); r->step = rate / 16000.0; }
// додає один відлік; пише готові у out, повертає скільки
static int rs_push(resamp_t *r, float x, int16_t *out, int cap) {
  int k = 0; r->ring[r->n++ % RING] = x;
  double fc = 0.45 / (r->step > 1 ? r->step : 1);
  while (k < cap && r->pos + HALF < r->n) {
    int64_t c = (int64_t)r->pos; double s = 0, w = 0;
    for (int64_t i = c - HALF + 1; i <= c + HALF; i++) {
      double d = r->pos - i, a = 2 * M_PI * fc * d, h = (fabs(d) < 1e-9 ? 1 : sin(a) / a) * (0.5 + 0.5 * cos(M_PI * d / (HALF + 1)));
      w += h; if (i >= 0) s += h * r->ring[i % RING];
    }
    double v = s / w * 32768; out[k++] = (int16_t)(v > 32767 ? 32767 : v < -32768 ? -32768 : lrint(v));
    r->pos += r->step;
  }
  return k;
}
