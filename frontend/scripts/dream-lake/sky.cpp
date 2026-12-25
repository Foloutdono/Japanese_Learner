// 夢の湖 — Dream lake's sky (plan 360): the air's colour at noon and at
// night, and the stars. The clouds on it are photographed ones (clouds.py);
// the place under it is scene.py's, which looks from the same camera, so
// what the water mirrors is what stands over it.
//
//   sky env  OUT W H day key=value ...      the whole dome, as an equirect
//                                           map (scene.py lights by it)
//   sky view OUT W H day key=value ...      the camera's own frame, sharp
//   sky air  OUT W H day key=value ...      the same with no star
//   sky star OUT W H day key=value ...      one star in three (hand=0, 1, 2)
//
// Keys: f (focal length over the frame's height), hz (the horizon's place
// down the frame), sx sy (the disc's place in it: the air is lit from
// there), ar (the frame's shape), down (how much of it to draw). It writes
// two ints and linear floats, bottom row last. x right, y up, z forward.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>
using namespace std;

struct V { float x, y, z; V(float a = 0) : x(a), y(a), z(a) {} V(float a, float b, float c) : x(a), y(b), z(c) {} };
static V operator+(V a, V b) { return V(a.x + b.x, a.y + b.y, a.z + b.z); }
static V operator-(V a, V b) { return V(a.x - b.x, a.y - b.y, a.z - b.z); }
static V operator*(V a, float s) { return V(a.x * s, a.y * s, a.z * s); }
static float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static V norm(V a) { return a * (1 / sqrtf(dot(a, a))); }
static float cl(float x, float a = 0, float b = 1) { return x < a ? a : x > b ? b : x; }
static float ss(float a, float b, float x) { float t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); }
static V mix(V a, V b, float t) { return a * (1 - t) + b * t; }
static float fr(float x) { return x - floorf(x); }
static V hex(int c) {
  auto f = [](int v) { float x = v / 255.f; return x <= .04045f ? x / 12.92f : powf((x + .055f) / 1.055f, 2.4f); };
  return V(f(c >> 16 & 255), f(c >> 8 & 255), f(c & 255));
}

// ── noise ──
static unsigned hu(unsigned x) { x ^= x >> 16; x *= 0x7feb352d; x ^= x >> 15; x *= 0x846ca68b; x ^= x >> 16; return x; }
static float h3(int x, int y, int z) { return (hu(x * 73856093u ^ hu(y * 19349663u ^ hu(z * 83492791u))) & 0xffffff) / 16777215.f; }

static bool day = false;
static V disc;            // the dial's
static int hand = -1;     // which of the stars: all of them

// ── the air ──
static V air(V d) {
  float e = cl(d.y, 0, 1);
  V c;
  if (day) {
    c = mix(hex(0xe4f8ff), hex(0xa6e0fb), ss(0, .13, e));
    c = mix(c, hex(0x4aabf0), ss(.08, .42, e));
    c = mix(c, hex(0x1a6fd2), ss(.38, .92, e));
  } else {
    c = mix(hex(0xf0b8a6), hex(0x86cfd4), ss(0, .075, e));
    c = mix(c, hex(0x2f8dbc), ss(.045, .17, e));
    c = mix(c, hex(0x164fa4), ss(.13, .34, e));
    c = mix(c, hex(0x0b2478), ss(.28, .50, e));
    c = mix(c, hex(0x040c34), ss(.42, .74, e));
  }
  // The disc's own light in it. The disc is the dial's, drawn over this.
  float an = acosf(cl(dot(d, disc), -1, 1));
  return c + (day ? V(1, .98f, .92f) * (.30f * expf(-an * 6.f)) : hex(0x3f86ff) * (.26f * expf(-an * 5.f)));
}
static V stars(V d) {
  if (day || d.y < .12f) return V(0);
  float az = atan2f(d.x, d.z) * 150, el = asinf(d.y) * 150;
  int i = floorf(az), j = floorf(el);
  if (h3(i, j, 3) < .974f || (hand >= 0 && int(h3(i, j, 12) * 3) != hand)) return V(0);
  float u = fr(az) - .5f - (h3(i, j, 5) - .5f) * .6f, v = fr(el) - .5f - (h3(i, j, 6) - .5f) * .6f;
  float b = expf(-(u * u + v * v) * 90) * (.35f + 2.6f * h3(i, j, 8) * h3(i, j, 9));
  return hex(0xd9f4ff) * (b * ss(.12, .4, d.y));
}
int main(int ac, char **av) {
  string as = av[1];
  bool env = as == "env", star = as == "star";
  int W = atoi(av[3]), H = atoi(av[4]);
  day = atoi(av[5]);
  float f = .5, hz = .66, sx = .5, sy = .267, ar = .462f, down = 1;
  for (int i = 6; i < ac; i++) {
    string s = av[i];
    size_t e = s.find('=');
    string k = s.substr(0, e);
    float v = atof(s.c_str() + e + 1);
    if (k == "f") f = v; if (k == "hz") hz = v; if (k == "sx") sx = v; if (k == "sy") sy = v;
    if (k == "ar") ar = v; if (k == "hand") hand = v; if (k == "down") down = v;
  }
  disc = norm(V((sx - .5f) * ar / f, (hz - sy) / f, 1));
  vector<float> I(W * H * 3);
  const float PI = 3.14159265f, RIM = 1.05f;
  #pragma omp parallel for schedule(dynamic, 4)
  for (int j = 0; j < H; j++) for (int i = 0; i < W; i++) {
    V c;
    if (star) {
      const int n = 2;
      for (int s = 0; s < n * n; s++) c = c + stars(norm(V(((i + (s % n + .5f) / n) / W - .5f) * ar / f, max((hz - (j + (s / n + .5f) / n) / H * down) / f, 0.f), 1))) * (1.f / (n * n));
    } else if (env) {
      // Blender's own unrolling, seen with y forward; behind the camera the
      // front is folded back, so the light all round is of one place.
      float az = PI / 2 - (.5f - (i + .5f) / W) * 2 * PI, el = (.5f - (j + .5f) / H) * PI;
      az = atan2f(sinf(az), cosf(az));
      float q = fabsf(fr(az / (4 * RIM) + .25f) * 2 - 1) * -2 * RIM + RIM;
      el = max(el, 0.f);
      c = air(V(sinf(q) * cosf(el), sinf(el), cosf(q) * cosf(el)));
    } else {
      const int n = 2;
      for (int s = 0; s < n * n; s++) {
        float x = (i + (s % n + .5f) / n) / W, y = (j + (s / n + .5f) / n) / H;
        V d = norm(V((x - .5f) * W / H / f, max((hz - y) / f, 0.f), 1));
        c = c + (as == "view" ? air(d) + stars(d) : air(d)) * (1.f / (n * n));
      }
    }
    float *q = &I[(j * W + i) * 3];
    q[0] = c.x; q[1] = c.y; q[2] = c.z;
  }
  FILE *o = fopen(av[2], "wb");
  int wh[2] = {W, H};
  fwrite(wh, 4, 2, o);
  fwrite(I.data(), 4, I.size(), o);
  fclose(o);
  return 0;
}
