// Small CPU rasteriser, so that shapes can be looked at without the render queue. A04.
#include <algorithm>
#include <cmath>
#include <cstring>
#include <vector>
#include <omp.h>
struct V { float x, y, z; };
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator*(V a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline V unit(V a) { float l = std::sqrt(dot(a, a)); return l > 0 ? a * (1 / l) : a; }

struct Buffer { int w, h; std::vector<float> z; std::vector<int> id; std::vector<float> b1, b2; };
/** m is a row-major 4x4 from world to clip space (depth 0..1, near small). */
static void raster(Buffer& b, int nv, const V* p, int nt, const int* tri, const float* m, int threads) {
  std::vector<V> s(nv); std::vector<float> iw(nv);
#pragma omp parallel for num_threads(threads)
  for (int i = 0; i < nv; i++) {
    float x = m[0] * p[i].x + m[1] * p[i].y + m[2] * p[i].z + m[3], y = m[4] * p[i].x + m[5] * p[i].y + m[6] * p[i].z + m[7];
    float z = m[8] * p[i].x + m[9] * p[i].y + m[10] * p[i].z + m[11], w = m[12] * p[i].x + m[13] * p[i].y + m[14] * p[i].z + m[15];
    iw[i] = w > 1e-6f ? 1 / w : -1;
    s[i] = {(x * iw[i] * 0.5f + 0.5f) * b.w, (0.5f - y * iw[i] * 0.5f) * b.h, z * iw[i]};
  }
  b.z.assign(b.w * b.h, 1e9f); b.id.assign(b.w * b.h, -1); b.b1.assign(b.w * b.h, 0); b.b2.assign(b.w * b.h, 0);
#pragma omp parallel num_threads(threads)
  {
    int me = omp_get_thread_num(), n = omp_get_num_threads();
    int y0 = b.h * me / n, y1 = b.h * (me + 1) / n;
    for (int t = 0; t < nt; t++) {
      int i0 = tri[t * 3], i1 = tri[t * 3 + 1], i2 = tri[t * 3 + 2];
      if (iw[i0] < 0 || iw[i1] < 0 || iw[i2] < 0) continue;
      V a = s[i0], c = s[i1], d = s[i2];
      int ya = std::max(y0, (int)std::floor(std::min({a.y, c.y, d.y}))), yb = std::min(y1 - 1, (int)std::ceil(std::max({a.y, c.y, d.y})));
      if (ya > yb) continue;
      int xa = std::max(0, (int)std::floor(std::min({a.x, c.x, d.x}))), xb = std::min(b.w - 1, (int)std::ceil(std::max({a.x, c.x, d.x})));
      float area = (c.x - a.x) * (d.y - a.y) - (c.y - a.y) * (d.x - a.x);
      if (std::fabs(area) < 1e-9f) continue;
      float ia = 1 / area;
      for (int y = ya; y <= yb; y++) for (int x = xa; x <= xb; x++) {
        float px = x + 0.5f, py = y + 0.5f;
        float u = ((px - a.x) * (d.y - a.y) - (py - a.y) * (d.x - a.x)) * ia;
        float v = ((c.x - a.x) * (py - a.y) - (c.y - a.y) * (px - a.x)) * ia;
        if (u < 0 || v < 0 || u + v > 1) continue;
        float z = a.z + (c.z - a.z) * u + (d.z - a.z) * v;
        int q = y * b.w + x;
        if (z < b.z[q]) {
          b.z[q] = z; b.id[q] = t;
          float w0 = (1 - u - v) * iw[i0], w1 = u * iw[i1], w2 = v * iw[i2], ws = 1 / (w0 + w1 + w2);
          b.b1[q] = w1 * ws; b.b2[q] = w2 * ws;
        }
      }
    }
  }
}
extern "C" {
/** Lit picture. colour rgb per vertex (linear), gloss per vertex 0..1. sunView is the light's world to clip matrix. */
__declspec(dllexport) void look(int w, int h, const float* view, const float* eye, int nv, const float* pos, const float* nrm, const float* col, const float* gloss,
                                int nt, const int* tri, const float* sunDir, const float* sunView, int sunSize, float* out, int threads) {
  Buffer b; b.w = w; b.h = h; raster(b, nv, (const V*)pos, nt, tri, view, threads);
  Buffer s; s.w = s.h = sunSize; raster(s, nv, (const V*)pos, nt, tri, sunView, threads);
  const V* P = (const V*)pos; const V* N = (const V*)nrm; const V* C = (const V*)col;
  V L = unit(*(const V*)sunDir), E = *(const V*)eye;
#pragma omp parallel for num_threads(threads)
  for (int q = 0; q < w * h; q++) {
    int t = b.id[q];
    if (t < 0) { float g = 0.34f + 0.2f * (q / w) / h; out[q * 3] = g * 0.95f; out[q * 3 + 1] = g; out[q * 3 + 2] = g * 1.08f; continue; }
    int i0 = tri[t * 3], i1 = tri[t * 3 + 1], i2 = tri[t * 3 + 2];
    float u = b.b1[q], v = b.b2[q], r = 1 - u - v;
    V p = P[i0] * r + P[i1] * u + P[i2] * v, n = unit(N[i0] * r + N[i1] * u + N[i2] * v), c = C[i0] * r + C[i1] * u + C[i2] * v;
    float gl = gloss[i0] * r + gloss[i1] * u + gloss[i2] * v;
    V e = unit(E - p);
    if (dot(n, e) < 0) { n = n * -1; if (dot(n, e) < 0.02f) n = unit(n + e * 0.05f); }
    V g = p + n * 0.003f + L * 0.003f;
    float sx = (sunView[0] * g.x + sunView[1] * g.y + sunView[2] * g.z + sunView[3]) * 0.5f + 0.5f, sy = 0.5f - (sunView[4] * g.x + sunView[5] * g.y + sunView[6] * g.z + sunView[7]) * 0.5f;
    float sz = sunView[8] * g.x + sunView[9] * g.y + sunView[10] * g.z + sunView[11];
    float lit = 0;
    for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
      int X = (int)(sx * sunSize) + dx, Y = (int)(sy * sunSize) + dy;
      lit += (X < 0 || Y < 0 || X >= sunSize || Y >= sunSize || s.z[Y * sunSize + X] > sz) ? 1.f / 9 : 0;
    }
    float nl = std::max(0.f, dot(n, L));
    V H = unit(L + e); float nh = std::max(0.f, dot(n, H));
    float power = 8 + 200 * gl * gl;
    float spec = std::pow(nh, power) * (power + 8) * 0.0398f * (0.04f + 0.3f * std::pow(1 - std::max(0.f, dot(n, e)), 5.f)) * nl;
    float sky = 0.55f + 0.45f * n.y;
    V sun{3.2f, 2.8f, 2.3f};
    out[q * 3] = c.x * (nl * lit * sun.x + sky * 0.62f) * 0.32f + spec * lit * sun.x * (0.3f + gl);
    out[q * 3 + 1] = c.y * (nl * lit * sun.y + sky * 0.70f) * 0.32f + spec * lit * sun.y * (0.3f + gl);
    out[q * 3 + 2] = c.z * (nl * lit * sun.z + sky * 0.85f) * 0.32f + spec * lit * sun.z * (0.3f + gl);
  }
}
/** Which triangle does each pixel show? -1: none. */
__declspec(dllexport) void which(int w, int h, const float* view, int nv, const float* pos, int nt, const int* tri, int* id, int threads) {
  Buffer b; b.w = w; b.h = h; raster(b, nv, (const V*)pos, nt, tri, view, threads);
  memcpy(id, b.id.data(), w * h * 4);
}
/** Rasterises triangles in UV space: triangle id and weights per texel, -1 outside. For baking. */
__declspec(dllexport) void uvraster(int w, int h, int nv, const float* uv, int nt, const int* tri, int* id, float* b1, float* b2, int threads) {
  std::vector<V> p(nv); for (int i = 0; i < nv; i++) p[i] = {uv[i * 2] * 2 - 1, 1 - uv[i * 2 + 1] * 2, 0.5f};
  float m[16] = {1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1};
  Buffer b; b.w = w; b.h = h; raster(b, nv, p.data(), nt, tri, m, threads);
  memcpy(id, b.id.data(), w * h * 4); memcpy(b1, b.b1.data(), w * h * 4); memcpy(b2, b.b2.data(), w * h * 4);
}
}

/** Textured pictures: strand cards with coverage, cloth with baked relief. */
struct Mat { int kind; int w0, h0; const float* t0; int w1, h1; const float* t1; };   // kind 0 surface, 1 hair. t0 rgba: colour, or strand id / root to tip / depth / coverage. t1: slope u, slope v, roughness, occlusion
static inline void texel(const float* t, int w, int h, float u, float v, float* o) {
  u = (u - std::floor(u)) * w - 0.5f; v = (v - std::floor(v)) * h - 0.5f;
  int x = (int)std::floor(u), y = (int)std::floor(v); float fx = u - x, fy = v - y;
  int x0 = (x + w) % w, x1 = (x + 1) % w, y0 = (y + h) % h, y1 = (y + 1) % h;
  for (int k = 0; k < 4; k++) o[k] = (t[(y0 * w + x0) * 4 + k] * (1 - fx) + t[(y0 * w + x1) * 4 + k] * fx) * (1 - fy) + (t[(y1 * w + x0) * 4 + k] * (1 - fx) + t[(y1 * w + x1) * 4 + k] * fx) * fy;
}
static inline float grain(int x, int y) { float f = 52.9829189f * std::fmod(0.06711056f * x + 0.00583715f * y, 1.f); return f - std::floor(f); }
static void rasterCut(Buffer& b, int nv, const V* p, const float* uv, int nt, const int* tri, const int* mat, const Mat* mats, const float* m, int threads) {
  std::vector<V> s(nv); std::vector<float> iw(nv);
#pragma omp parallel for num_threads(threads)
  for (int i = 0; i < nv; i++) {
    float x = m[0] * p[i].x + m[1] * p[i].y + m[2] * p[i].z + m[3], y = m[4] * p[i].x + m[5] * p[i].y + m[6] * p[i].z + m[7];
    float z = m[8] * p[i].x + m[9] * p[i].y + m[10] * p[i].z + m[11], w = m[12] * p[i].x + m[13] * p[i].y + m[14] * p[i].z + m[15];
    iw[i] = w > 1e-6f ? 1 / w : -1;
    s[i] = {(x * iw[i] * 0.5f + 0.5f) * b.w, (0.5f - y * iw[i] * 0.5f) * b.h, z * iw[i]};
  }
  b.z.assign(b.w * b.h, 1e9f); b.id.assign(b.w * b.h, -1); b.b1.assign(b.w * b.h, 0); b.b2.assign(b.w * b.h, 0);
#pragma omp parallel num_threads(threads)
  {
    int me = omp_get_thread_num(), n = omp_get_num_threads();
    int y0 = b.h * me / n, y1 = b.h * (me + 1) / n;
    for (int t = 0; t < nt; t++) {
      int i0 = tri[t * 3], i1 = tri[t * 3 + 1], i2 = tri[t * 3 + 2];
      if (iw[i0] < 0 || iw[i1] < 0 || iw[i2] < 0) continue;
      V a = s[i0], c = s[i1], d = s[i2];
      int ya = std::max(y0, (int)std::floor(std::min({a.y, c.y, d.y}))), yb = std::min(y1 - 1, (int)std::ceil(std::max({a.y, c.y, d.y})));
      if (ya > yb) continue;
      int xa = std::max(0, (int)std::floor(std::min({a.x, c.x, d.x}))), xb = std::min(b.w - 1, (int)std::ceil(std::max({a.x, c.x, d.x})));
      float area = (c.x - a.x) * (d.y - a.y) - (c.y - a.y) * (d.x - a.x);
      if (std::fabs(area) < 1e-9f) continue;
      float ia = 1 / area; const Mat& M = mats[mat[t]]; bool cut = M.kind == 1 && M.t0;
      for (int y = ya; y <= yb; y++) for (int x = xa; x <= xb; x++) {
        float px = x + 0.5f, py = y + 0.5f;
        float u = ((px - a.x) * (d.y - a.y) - (py - a.y) * (d.x - a.x)) * ia, v = ((c.x - a.x) * (py - a.y) - (c.y - a.y) * (px - a.x)) * ia;
        if (u < 0 || v < 0 || u + v > 1) continue;
        float z = a.z + (c.z - a.z) * u + (d.z - a.z) * v; int q = y * b.w + x;
        if (z >= b.z[q]) continue;
        float w0 = (1 - u - v) * iw[i0], w1 = u * iw[i1], w2 = v * iw[i2], ws = 1 / (w0 + w1 + w2);
        w0 *= ws; w1 *= ws; w2 *= ws;
        if (cut) {
          float o[4]; texel(M.t0, M.w0, M.h0, uv[i0 * 2] * w0 + uv[i1 * 2] * w1 + uv[i2 * 2] * w2, uv[i0 * 2 + 1] * w0 + uv[i1 * 2 + 1] * w1 + uv[i2 * 2 + 1] * w2, o);
          // As in src/runner/outfit/index.ts: single strands nearly a fixed cut, fringe and roots as painted, the rest fuller.
          float at = uv[i0 * 2] * w0 + uv[i1 * 2] * w1 + uv[i2 * 2] * w2, g = grain(x, y);
          if (o[3] < (at > 0.870f ? 0.33f + 0.14f * g : at > 0.655f ? 0.04f + 0.96f * g : 0.10f + 0.58f * g)) continue;
        }
        b.z[q] = z; b.id[q] = t; b.b1[q] = w1; b.b2[q] = w2;
      }
    }
  }
}
extern "C" __declspec(dllexport) void look2(int w, int h, const float* view, const float* eye, int nv, const float* pos, const float* nrm, const float* tan, const float* uv, const float* col,
    const float* gloss, int nt, const int* tri, const int* mat, int nm, const int* kinds, const int* sizes, const float* const* maps, const float* sunDir, const float* sunView, int sunSize, float* out, int threads) {
  std::vector<Mat> M(nm);
  for (int i = 0; i < nm; i++) M[i] = {kinds[i], sizes[i * 4], sizes[i * 4 + 1], maps[i * 2], sizes[i * 4 + 2], sizes[i * 4 + 3], maps[i * 2 + 1]};
  const V* P = (const V*)pos; const V* N = (const V*)nrm; const V* C = (const V*)col; const V* T = (const V*)tan;
  Buffer b; b.w = w; b.h = h; rasterCut(b, nv, P, uv, nt, tri, mat, M.data(), view, threads);
  Buffer s; s.w = s.h = sunSize; rasterCut(s, nv, P, uv, nt, tri, mat, M.data(), sunView, threads);
  V L = unit(*(const V*)sunDir), E = *(const V*)eye; V sun{3.2f, 2.8f, 2.3f};
#pragma omp parallel for num_threads(threads) schedule(dynamic, 4096)
  for (int q = 0; q < w * h; q++) {
    int t = b.id[q];
    if (t < 0) { float g = 0.34f + 0.2f * (q / w) / h; out[q * 3] = g * 0.95f; out[q * 3 + 1] = g; out[q * 3 + 2] = g * 1.08f; continue; }
    int i0 = tri[t * 3], i1 = tri[t * 3 + 1], i2 = tri[t * 3 + 2]; float u = b.b1[q], v = b.b2[q], r = 1 - u - v;
    V p = P[i0] * r + P[i1] * u + P[i2] * v, n = unit(N[i0] * r + N[i1] * u + N[i2] * v), c = C[i0] * r + C[i1] * u + C[i2] * v, d = unit(T[i0] * r + T[i1] * u + T[i2] * v);
    float gl = gloss[i0] * r + gloss[i1] * u + gloss[i2] * v, tu = uv[i0 * 2] * r + uv[i1 * 2] * u + uv[i2 * 2] * v, tv = uv[i0 * 2 + 1] * r + uv[i1 * 2 + 1] * u + uv[i2 * 2 + 1] * v;
    const Mat& m = M[mat[t]]; V e = unit(E - p); float ao = 1; bool hair = m.kind == 1; float o[4] = {0.5f, 0.5f, 0, 1}, k[4];
    if (m.t0) texel(m.t0, m.w0, m.h0, tu, tv, o);
    if (dot(n, e) < 0) n = n * -1;
    if (!hair && m.t0) c = {o[0], o[1], o[2]};
    if (!hair && m.t1) {
      texel(m.t1, m.w1, m.h1, tu, tv, k);
      V ab = P[i1] - P[i0], ac = P[i2] - P[i0]; float u1 = uv[i1 * 2] - uv[i0 * 2], v1 = uv[i1 * 2 + 1] - uv[i0 * 2 + 1], u2 = uv[i2 * 2] - uv[i0 * 2], v2 = uv[i2 * 2 + 1] - uv[i0 * 2 + 1];
      float det = u1 * v2 - u2 * v1; if (std::fabs(det) > 1e-14f) { V du = unit((ab * v2 - ac * v1) * (1 / det)), dv = unit((ac * u1 - ab * u2) * (1 / det)); n = unit(n + du * k[0] + dv * k[1]); }
      gl = 1 - k[2]; ao = k[3];
    }
    V g = p + n * (hair ? 0.0015f : 0.003f) + L * (hair ? 0.002f : 0.003f);
    float sx = (sunView[0] * g.x + sunView[1] * g.y + sunView[2] * g.z + sunView[3]) * 0.5f + 0.5f, sy = 0.5f - (sunView[4] * g.x + sunView[5] * g.y + sunView[6] * g.z + sunView[7]) * 0.5f;
    float sz = sunView[8] * g.x + sunView[9] * g.y + sunView[10] * g.z + sunView[11], lit = 0;
    for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
      int X = (int)(sx * sunSize) + dx, Y = (int)(sy * sunSize) + dy;
      if (X < 0 || Y < 0 || X >= sunSize || Y >= sunSize) { lit += 1.f / 9; continue; }
      float gap = (sz - s.z[Y * sunSize + X]) * 7.9f;
      lit += (gap <= 0 ? 1.f : hair ? std::exp(-gap / 0.006f) : 0.f) / 9;
    }
    float sky = 0.55f + 0.45f * n.y;
    if (hair) {
      d = unit(d + n * ((o[0] - 0.5f) * 0.22f));
      float id = 1 + (o[0] - 0.5f) * 0.55f; ao = (1 - 0.75f * o[2]) * gl;                 // gloss carries the open sky per vertex
      float tl = dot(d, L), te = dot(d, e), sl = std::sqrt(std::max(0.f, 1 - tl * tl)), se = std::sqrt(std::max(0.f, 1 - te * te));
      float wrap = std::min(1.f, std::max(0.f, dot(n, L) * 0.7f + 0.3f));
      float a = std::asin(std::min(1.f, std::max(-1.f, tl))) + std::asin(std::min(1.f, std::max(-1.f, te)));
      auto lobe = [&](float shift, float wide) { float x = (a - shift) / wide; return std::exp(-0.5f * x * x) / wide; };
      float R = lobe(-0.07f, 0.13f) * 0.045f, TRT = lobe(0.10f, 0.24f) * 0.16f;
      V kd = c * id; kd = {std::sqrt(kd.x), std::sqrt(kd.y), std::sqrt(kd.z)}; kd = kd * 0.75f; float f = lit * wrap * sl * 0.42f; sky *= 0.42f;
      out[q * 3] = kd.x * (f * 0.55f * sun.x + sky * ao * 0.55f) * 0.9f + (R + TRT * std::sqrt(kd.x)) * f * sun.x * 0.6f + (0.02f + 0.1f * std::pow(se, 8.f) * kd.x) * sky * ao * 0.2f;
      out[q * 3 + 1] = kd.y * (f * 0.55f * sun.y + sky * ao * 0.62f) * 0.9f + (R + TRT * std::sqrt(kd.y) * 0.9f) * f * sun.y * 0.6f + (0.02f + 0.1f * std::pow(se, 8.f) * kd.y) * sky * ao * 0.22f;
      out[q * 3 + 2] = kd.z * (f * 0.55f * sun.z + sky * ao * 0.75f) * 0.9f + (R + TRT * std::sqrt(kd.z) * 0.8f) * f * sun.z * 0.6f + (0.02f + 0.1f * std::pow(se, 8.f) * kd.z) * sky * ao * 0.26f;
      continue;
    }
    float nl = std::max(0.f, dot(n, L)); V H = unit(L + e); float nh = std::max(0.f, dot(n, H)), power = 8 + 200 * gl * gl;
    float spec = std::pow(nh, power) * (power + 8) * 0.0398f * (0.04f + 0.3f * std::pow(1 - std::max(0.f, dot(n, e)), 5.f)) * nl;
    out[q * 3] = c.x * (nl * lit * sun.x + sky * ao * 0.62f) * 0.32f + spec * lit * sun.x * (0.3f + gl);
    out[q * 3 + 1] = c.y * (nl * lit * sun.y + sky * ao * 0.70f) * 0.32f + spec * lit * sun.y * (0.3f + gl);
    out[q * 3 + 2] = c.z * (nl * lit * sun.z + sky * ao * 0.85f) * 0.32f + spec * lit * sun.z * (0.3f + gl);
  }
}
/** Depth picture alone, 1e9 where nothing is. */
extern "C" __declspec(dllexport) void depth(int w, int h, int nv, const float* pos, int nt, const int* tri, const float* m, float* z, int threads) {
  Buffer b; b.w = w; b.h = h; raster(b, nv, (const V*)pos, nt, tri, m, threads); memcpy(z, b.z.data(), w * h * 4);
}
