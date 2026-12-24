// 夢の湖 — Dream lake's sky (plan 360): the air's colour at noon and at
// night, the stars, and towers of cloud marched through a grid of puffs.
// The place under it is scene.py's; both look from the same camera, so
// what the water mirrors is what stands over it.
//
//   sky env  OUT W H day key=value ...      the whole dome, as an equirect
//                                           map (scene.py lights by it)
//   sky view OUT W H day key=value ...      the camera's own frame, sharp
//   sky air  OUT W H day key=value ...      the same with no cloud and no star
//   sky star OUT W H day key=value ...      one star in three (hand=0, 1, 2)
//   sky bank OUT W H day key=value ...      the clouds alone, with their alpha,
//                                           on a strip that joins its own end
//
// Keys: f (focal length over the frame's height), hz (the horizon's place
// down the frame), sx sy (the disc's place in it: the light comes from
// there), cw (how far apart the clouds stand), cx (their shift), cl (how
// tall those left of the middle are, of their own height), cloud (how much of
// them there is: a breath, in a dome whose clouds are the app's to move). It
// writes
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
static float mixf(float a, float b, float t) { return a + (b - a) * t; }
static V mix(V a, V b, float t) { return a * (1 - t) + b * t; }
static float fr(float x) { return x - floorf(x); }
static V hex(int c) {
  auto f = [](int v) { float x = v / 255.f; return x <= .04045f ? x / 12.92f : powf((x + .055f) / 1.055f, 2.4f); };
  return V(f(c >> 16 & 255), f(c >> 8 & 255), f(c & 255));
}

// ── noise ──
static unsigned hu(unsigned x) { x ^= x >> 16; x *= 0x7feb352d; x ^= x >> 15; x *= 0x846ca68b; x ^= x >> 16; return x; }
static float h3(int x, int y, int z) { return (hu(x * 73856093u ^ hu(y * 19349663u ^ hu(z * 83492791u))) & 0xffffff) / 16777215.f; }
static float vn(V p) {
  float fx = floorf(p.x), fy = floorf(p.y), fz = floorf(p.z);
  int x = fx, y = fy, z = fz;
  float u = p.x - fx, v = p.y - fy, w = p.z - fz;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  auto L = mixf;
  return L(L(L(h3(x, y, z), h3(x + 1, y, z), u), L(h3(x, y + 1, z), h3(x + 1, y + 1, z), u), v),
           L(L(h3(x, y, z + 1), h3(x + 1, y, z + 1), u), L(h3(x, y + 1, z + 1), h3(x + 1, y + 1, z + 1), u), v), w);
}
static float fbm(V p, int o) {
  float a = .5f, s = 0, n = 0;
  for (int i = 0; i < o; i++) { s += a * vn(p); n += a; p = p * 2.03f + V(17.1f, 3.7f, 9.2f); a *= .5f; }
  return s / n;
}
// Billows: the crease between two puffs is where the noise folds.
static float billow(V p, int o) {
  float a = .5f, s = 0, n = 0;
  for (int i = 0; i < o; i++) { s += a * (1 - fabsf(vn(p) * 2 - 1)); n += a; p = p * 2.13f + V(7.3f, 21.7f, 3.1f); a *= .52f; }
  return s / n;
}

static bool day = false;
static V light, disc;   // what lights the clouds; the dial's disc
static float cloudW = 1, cloudX = 0, cloudL = 1;
static bool cloudy = true, bank = false;
static float faint = 1;
static int hand = -1;
// Where the bank is in its own turning, 0 to 1: its billows rise through it,
// and come back to where they were.
static float turn = 0;
// The strip: the app draws it across the sky, so it is as long as it takes
// to come round, in the clouds' own units, and nothing stands at its ends.
// Seen from 220 away, a unit of it is f / DEEP of the frame's height.
const float LOOP = 640, FROM = -290;

// ── the clouds ──
const int GX = 385, GY = 130, GZ = 60;
const float X0 = -300, X1 = 380, Y0 = -8, Y1 = 185, Z0 = 150, Z1 = 290;
static vector<float> G;
struct Puff { V c; float r; };
static float rnd(unsigned &s) { s = hu(s + 0x9e3779b9); return (s & 0xffffff) / 16777216.f; }

static void buildClouds() {
  G.assign(GX * GY * GZ, -1);
  vector<Puff> P;
  unsigned s = 11;
  // A tower to the left, one far right, and low banks along the horizon.
  struct Bank { float x, z, w, h; int n; };
  vector<Bank> B = {{-96, 215, 62, 96, 60}, {-44, 235, 46, 40, 34}, {112, 230, 58, 58, 40}, {30, 262, 60, 14, 26},
                    {-176, 215, 64, 62, 42}, {190, 220, 74, 100, 60}, {-10, 270, 150, 9, 44}};
  // The strip's own, for what the frame has not seen yet.
  if (bank) B[0].w = 78, B[0].h = 90;
  if (bank) for (Bank b : vector<Bank>{{298, 225, 44, 44, 34}, {262, 250, 60, 16, 22}, {-232, 240, 40, 22, 20}}) B.push_back(b);
  for (auto &b : B) if (b.x < 0) b.h *= cloudL;
  // Seen straight on, a tower comes to a point: on the strip it keeps its
  // shoulders.
  const float taper = bank ? .58f : .76f, crown = bank ? 11.f : 7.5f;
  for (auto &b : B) for (int i = 0; i < b.n; i++) {
    float t = powf(rnd(s), 1.3f), half = b.w * (1 - taper * t) * .62f;
    float x = b.x + (rnd(s) * 2 - 1) * half + sinf(t * 5 + b.x) * 5;
    float r = mixf(17, crown, t) * (.55f + .75f * rnd(s)) * (b.h > 50 ? 1.1f : b.h > 20 ? .8f : .55f);
    P.push_back({V(x * cloudW + cloudX, -2 + t * b.h, b.z + (rnd(s) * 2 - 1) * 18), r});
  }
  // A gap the seed left in the right bank, closed.
  for (V c : {V(168, 28, 222), V(182, 34, 226), V(158, 20, 224)}) P.push_back({V(c.x * cloudW + cloudX, c.y, c.z), 15});
  #pragma omp parallel for schedule(dynamic)
  for (int k = 0; k < GZ; k++) for (int j = 0; j < GY; j++) for (int i = 0; i < GX; i++) {
    V p(mixf(X0, X1, (i + .5f) / GX), mixf(Y0, Y1, (j + .5f) / GY), mixf(Z0, Z1, (k + .5f) / GZ));
    float m = -1;
    for (auto &q : P) { V d = p - q.c; m = max(m, 1 - sqrtf(dot(d, d)) / q.r); }
    G[(k * GY + j) * GX + i] = m;
  }
}
static float grid(V p) {
  float x = (p.x - X0) / (X1 - X0) * GX - .5f, y = (p.y - Y0) / (Y1 - Y0) * GY - .5f, z = (p.z - Z0) / (Z1 - Z0) * GZ - .5f;
  if (x < 0 || y < 0 || z < 0 || x >= GX - 1 || y >= GY - 1 || z >= GZ - 1) return -1;
  int i = x, j = y, k = z;
  float u = x - i, v = y - j, w = z - k;
  auto g = [&](int a, int b, int c) { return G[(c * GY + b) * GX + a]; };
  auto L = mixf;
  return L(L(L(g(i, j, k), g(i + 1, j, k), u), L(g(i, j + 1, k), g(i + 1, j + 1, k), u), v),
           L(L(g(i, j, k + 1), g(i + 1, j, k + 1), u), L(g(i, j + 1, k + 1), g(i + 1, j + 1, k + 1), u), v), w);
}
// Gradients on a lattice that comes round: down y every UP cells, and along x
// every OVER, so that what moves through them loops. No grain shows in it, as
// one does in the plain kind once a light rakes it.
static float gn(V p, int up, int over) {
  float fx = floorf(p.x), fy = floorf(p.y), fz = floorf(p.z);
  int x = fx, y = fy, z = fz;
  float u = p.x - fx, v = p.y - fy, w = p.z - fz;
  auto m = [](int a, int n) { return n ? ((a % n) + n) % n : a; };
  auto g = [&](int i, int j, int k) {
    unsigned h = hu(unsigned(m(x + i, over)) * 73856093u ^ hu(unsigned(m(y + j, up)) * 19349663u ^ hu(unsigned(z + k) * 83492791u)));
    float t = (h & 0xffff) / 65536.f * 6.2831853f, c = (h >> 16) / 65536.f * 2 - 1, r = sqrtf(max(0.f, 1 - c * c));
    return r * cosf(t) * (u - i) + c * (v - j) + r * sinf(t) * (w - k);
  };
  auto e = [](float t) { return t * t * t * (t * (t * 6 - 15) + 10); };
  float a = e(u), b = e(v), c = e(w);
  auto L = mixf;
  return L(L(L(g(0, 0, 0), g(1, 0, 0), a), L(g(0, 1, 0), g(1, 1, 0), a), b),
           L(L(g(0, 0, 1), g(1, 0, 1), a), L(g(0, 1, 1), g(1, 1, 1), a), b), c) * 1.55f;
}
// Each finer kind is turned about the way it moves, or their creases line up.
static float boil(V p, int o, int up) {
  float a = .5f, s = 0, n = 0;
  for (int i = 0; i < o; i++) { s += a * (1 - fabsf(gn(p, up << i, 0)) * 1.5f); n += a; p = V(p.x * 1.6f - p.z * 1.2f + 7.3f, p.y * 2, p.x * 1.2f + p.z * 1.6f + 3.1f); a *= .52f; }
  return s / n;
}
static float drift(V p, int o, int over) {
  float a = .5f, s = 0, n = 0;
  for (int i = 0; i < o; i++) { s += a * gn(p, 0, over << i); n += a; p = V(p.x * 2, p.y * 1.6f - p.z * 1.2f + 3.7f, p.y * 1.2f + p.z * 1.6f + 9.2f); a *= .5f; }
  return .5f + .5f * s / n;
}
static float dens(V p, int o) {
  float g = grid(p);
  if (g < -.75f) return 0;
  // What it is made of rises through it, and what eats at it goes by faster:
  // it is never the same cloud twice, and never leaves where it stands.
  V up = V(p.x, p.y - turn * 3 / .062f, p.z), by = V(p.x - turn * 24 / .05f, p.y, p.z);
  float d = g + (boil(up * .062f, o, 3) - .60f) * .95f + (drift(V(by.x * .05f, by.y * .05f + 5, by.z * .05f + 5), 2, 24) - .5f) * .62f;
  // Its edge is not a skin: it thins out in threads, drawn along the wind.
  if (o > 3 && d < .34f) d -= (1 - ss(-.05f, .34f, d)) * drift(V((p.x - turn * 48 / .11f) * .11f, p.y * .26f, p.z * .2f), 4, 48) * .42f - .10f;
  return cl(d * 2.3f);
}
// One ray through the bank: its light, and how much it hides.
static void march(V d, float jit, V &C, float &A, V from = V(0)) {
  C = V(0); A = 0;
  if (!cloudy || d.z < .2f || d.y < -.02f) return;
  float t0 = Z0 / d.z, t1 = Z1 / d.z;
  int N = 120;
  float dt = (t1 - t0) / N, T = 1, t = t0 + dt * jit;
  for (int s = 0; s < N && T > .01f; s++, t += dt) {
    V p = from + d * t;
    if (p.y > Y1) break;
    float ro = dens(p, 5);
    if (ro <= .001f) continue;
    float sh = 0;
    for (int k = 1; k <= 5; k++) sh += dens(p + light * (k * k * 1.3f), 3) * k * 1.1f;
    // Twice the light: straight through, and what the puffs hand on.
    float li = .74f * expf(-sh * .50f) + .26f * expf(-sh * .13f), pw = 1 - expf(-ro * 3.2f);
    float up = cl(p.y / 95.f), ph = 1.3f;
    V amb, sun, warm;
    if (day) {
      amb = mix(hex(0x9cc4ee), hex(0xb4d6f8), up) * .66f;
      sun = V(1.03f, 1.f, .95f) * .80f;
      warm = hex(0xffe9dc) * (.20f * (1 - up));
    } else {
      amb = mix(hex(0x3d6fb4), hex(0x2a4fb0), up) * .40f;
      sun = hex(0xc4e0ff) * .66f;
      warm = hex(0xff9f94) * (.50f * expf(-up * 4.2f));
    }
    V c = amb * (.55f + .45f * pw) + sun * (li * ph) + warm;
    // What is far down the air takes its colour.
    V air = day ? hex(0xcdeeff) : hex(0x7fb9cf);
    c = mix(c, air, .55f * expf(-cl(p.y, 0, 200) * .055f));
    float a = 1 - expf(-ro * dt * .7f);
    C = C + c * (a * T);
    T *= 1 - a;
  }
  A = 1 - T;
}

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
static V look(V d, float jit, bool lit) {
  V c = air(d), cc;
  float a;
  if (lit) c = c + stars(d);
  march(d, jit, cc, a);
  return c * (1 - a * faint) + cc * faint;
}

int main(int ac, char **av) {
  string as = av[1];
  bool env = as == "env", star = as == "star";
  bank = as == "bank";
  cloudy = env || bank || as == "view";
  int W = atoi(av[3]), H = atoi(av[4]);
  day = atoi(av[5]);
  float f = .5, hz = .66, sx = .5, sy = .267, ar = .462f, down = 1;
  for (int i = 6; i < ac; i++) {
    string s = av[i];
    size_t e = s.find('=');
    string k = s.substr(0, e);
    float v = atof(s.c_str() + e + 1);
    if (k == "f") f = v; if (k == "hz") hz = v; if (k == "sx") sx = v; if (k == "sy") sy = v;
    if (k == "cw") cloudW = v; if (k == "cx") cloudX = v; if (k == "cl") cloudL = v; if (k == "ar") ar = v;
    if (k == "cloud") cloudy = v > 0, faint = v; if (k == "hand") hand = v; if (k == "down") down = v; if (k == "turn") turn = v;
  }
  disc = norm(V((sx - .5f) * ar / f, (hz - sy) / f, 1));
  // The key, which scene.py lights the place by too: up on our right, so that
  // every puff has its bright side and its shade.
  light = norm(V(.80f, .56f, -.12f));
  buildClouds();
  const int D = bank ? 4 : 3;
  vector<float> I(W * H * D);
  const float PI = 3.14159265f, RIM = 1.05f;
  #pragma omp parallel for schedule(dynamic, 4)
  for (int j = 0; j < H; j++) for (int i = 0; i < W; i++) {
    V c;
    float a = 0;
    if (bank) {
      // Each ray looks straight ahead from where it is, so the strip is the
      // same cloud wherever the app has carried it, and one strip does for
      // every frame: W is the loop, H what it holds over the horizon, both in
      // the clouds' own units.
      const int n = 2;
      for (int s = 0; s < n * n; s++) {
        float x = FROM + (i + (s % n + .5f) / n) / W * LOOP, y = (1 - (j + (s / n + .5f) / n) / H) * LOOP * H / W;
        V q; float b;
        march(V(0, 0, 1), h3(i, j, s), q, b, V(x, y, 0));
        c = c + q * (1.f / (n * n)); a += b / (n * n);
      }
    } else if (star) {
      const int n = 2;
      for (int s = 0; s < n * n; s++) c = c + stars(norm(V(((i + (s % n + .5f) / n) / W - .5f) * ar / f, max((hz - (j + (s / n + .5f) / n) / H * down) / f, 0.f), 1))) * (1.f / (n * n));
    } else if (env) {
      // Blender's own unrolling, seen with y forward; behind the camera the
      // front is folded back, so the light all round is of one place.
      float az = PI / 2 - (.5f - (i + .5f) / W) * 2 * PI, el = (.5f - (j + .5f) / H) * PI;
      az = atan2f(sinf(az), cosf(az));
      float q = fabsf(fr(az / (4 * RIM) + .25f) * 2 - 1) * -2 * RIM + RIM;
      el = max(el, 0.f);
      c = look(V(sinf(q) * cosf(el), sinf(el), cosf(q) * cosf(el)), .5f, false);
    } else {
      const int n = 2;
      for (int s = 0; s < n * n; s++) {
        float x = (i + (s % n + .5f) / n) / W, y = (j + (s / n + .5f) / n) / H;
        c = c + look(norm(V((x - .5f) * W / H / f, max((hz - y) / f, 0.f), 1)), h3(i, j, s), as == "view") * (1.f / (n * n));
      }
    }
    float *q = &I[(j * W + i) * D];
    q[0] = c.x; q[1] = c.y; q[2] = c.z;
    if (bank) q[3] = a;
  }
  FILE *o = fopen(av[2], "wb");
  int wh[2] = {W, H};
  fwrite(wh, 4, 2, o);
  fwrite(I.data(), 4, I.size(), o);
  fclose(o);
  return 0;
}
