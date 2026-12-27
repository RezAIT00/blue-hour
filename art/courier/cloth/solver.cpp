// Cloth solver for Mara's outfit (A04). XPBD with small steps: one pass over all constraints per substep, many substeps.
// Built as a DLL and driven from cloth.py. Metres, kilograms, seconds. Deterministic for a fixed thread count.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <numeric>
#include <unordered_map>
#include <vector>
#include <omp.h>
#include <atomic>
#include <thread>
#include <immintrin.h>

typedef float R;
struct V { R x, y, z; };
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator*(V a, R s) { return {a.x * s, a.y * s, a.z * s}; }
static inline V& operator+=(V& a, V b) { a.x += b.x; a.y += b.y; a.z += b.z; return a; }
static inline V& operator-=(V& a, V b) { a.x -= b.x; a.y -= b.y; a.z -= b.z; return a; }
static inline R dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline R len(V a) { return std::sqrt(dot(a, a)); }
static inline V unit(V a) { R l = len(a); return l > 1e-12f ? a * (1 / l) : V{0, 0, 0}; }

struct Edge { int a, b; R rest, tension, compression; };           // compliances, m/N
struct Bend { int a, b, c, d; R rest, compliance; };               // a-b is the shared edge, c and d the far corners
struct Pin { int v; R compliance; V from, to; };

struct Params {
  R gravity[3];
  R wind[3];            // velocity of the air past her, m/s
  R airDensity;
  R lee;                // pressure factor on faces turned away from the wind
  R frontCp;            // pressure factor on faces turned into it
  R skinDrag;           // drag along the cloth
  R damping;            // 1/s, relative to the air at rest
  R bendDamping;        // 0..1 share of relative motion removed along bends per substep
  R edgeDamping;
  R thickness;          // distance kept from the body
  R bodyFriction;
  R selfDistance;
  R selfFriction;
  R maxSpeed;
  R capStiff;           // 0..1 per substep, how hard a strap presses the cloth down
  R turbulence;         // share of wind pressure that flutters
  R pressure;           // from inside, Pa. To blow out tangles before the cloth collides with itself
};

struct Sim {
  int nv = 0, nt = 0, threads = 4;
  std::vector<V> x, v, p, acc, tmp, push;     // push: extra acceleration per point
  std::vector<R> w, area;
  std::vector<int> tri;
  std::vector<uint8_t> outer;                 // per vertex: takes wind
  std::vector<Edge> edges; std::vector<int> edgeColour;
  std::vector<Bend> bends; std::vector<int> bendColour;
  std::vector<Pin> pins;
  std::vector<uint32_t> mask;                 // body parts this vertex collides with
  std::vector<R> offset;                      // extra distance from the body per vertex
  // body
  int bv = 0, bt = 0;
  std::vector<int> btri; std::vector<uint32_t> bpart; std::vector<R> bcap; // cap per body vertex, big = none
  std::vector<V> b0, b1, bNow, bPrev, bn;
  std::vector<int> near; std::vector<uint8_t> nearCount;
  // self
  std::vector<int> selfStart, selfList;
  std::vector<V> restPos; std::vector<int> restPanel;    // rest position in the flat pattern
  std::vector<int> skipStart, skipList;                  // sorted neighbours that never collide
  double time = 0;
  uint32_t seed = 1;
};

template <class T, class F> static void colour(std::vector<T>& items, std::vector<int>& starts, int nv, F ids) {
  std::vector<uint64_t> used(nv, 0);
  std::vector<int> col(items.size());
  int most = 0;
  for (size_t i = 0; i < items.size(); i++) {
    int id[4]; int n = ids(items[i], id);
    uint64_t u = 0;
    for (int k = 0; k < n; k++) u |= used[id[k]];
    int c = 0;
    while (c < 63 && (u >> c & 1)) c++;
    col[i] = c; most = std::max(most, c + 1);
    for (int k = 0; k < n; k++) used[id[k]] |= 1ull << c;
  }
  std::vector<int> order(items.size());
  std::iota(order.begin(), order.end(), 0);
  std::stable_sort(order.begin(), order.end(), [&](int a, int b) { return col[a] < col[b]; });
  std::vector<T> out; out.reserve(items.size());
  starts.assign(most + 1, 0);
  for (int i : order) { out.push_back(items[i]); starts[col[i] + 1]++; }
  for (int c = 0; c < most; c++) starts[c + 1] += starts[c];
  items.swap(out);
}

/** Closest point on a triangle, with barycentric coordinates. */
static V closest(V p, V a, V b, V c, R& u, R& v, R& w) {
  V ab = b - a, ac = c - a, ap = p - a;
  R d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) { u = 1; v = w = 0; return a; }
  V bp = p - b; R d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) { v = 1; u = w = 0; return b; }
  R vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { v = d1 / (d1 - d3); u = 1 - v; w = 0; return a + ab * v; }
  V cp = p - c; R d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) { w = 1; u = v = 0; return c; }
  R vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { w = d2 / (d2 - d6); u = 1 - w; v = 0; return a + ac * w; }
  R va = d3 * d6 - d5 * d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) { w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); u = 0; v = 1 - w; return b + (c - b) * w; }
  R den = 1 / (va + vb + vc);
  v = vb * den; w = vc * den; u = 1 - v - w;
  return a + ab * v + ac * w;
}

static double clocks[8];
#define TICK(k) { double now_ = omp_get_wtime(); clocks[k] += now_ - last_; last_ = now_; }
struct Grid { // hash grid rebuilt from scratch, counting sort
  R cell; std::vector<int> start, item; uint32_t size;
  static inline uint32_t hash(int x, int y, int z) { return (uint32_t)(x * 92837111) ^ (uint32_t)(y * 689287499) ^ (uint32_t)(z * 283923481); }
  inline int at(R v) const { return (int)std::floor(v / cell); }
};

/** atan2 good to 0.0003 rad. */
static inline R arc(R y, R x) {
  R ax = std::fabs(x), ay = std::fabs(y), mx = std::max(ax, ay), mn = std::min(ax, ay);
  if (mx < 1e-30f) return 0;
  R a = mn / mx, q = a * a;
  R r = ((-0.0464964749f * q + 0.15931422f) * q - 0.327622764f) * q * a + a;
  if (ay > ax) r = 1.57079637f - r;
  if (x < 0) r = 3.14159274f - r;
  return y < 0 ? -r : r;
}
/** Meeting point for the threads of one substep. Much faster than an OpenMP barrier for loops of a few microseconds. */
struct Gate {
  std::atomic<int> waiting{0}, turn{0};
  int n = 1;
  void meet() {
    int t = turn.load(std::memory_order_relaxed);
    if (waiting.fetch_add(1, std::memory_order_acq_rel) == n - 1) { waiting.store(0, std::memory_order_relaxed); turn.store(t + 1, std::memory_order_release); return; }
    int spins = 0;
    while (turn.load(std::memory_order_acquire) == t) { _mm_pause(); if (++spins > 4000) { std::this_thread::yield(); } }
  }
};
static const int NEAR = 6;

static void bodyNormals(Sim& s) {
  std::fill(s.bn.begin(), s.bn.end(), V{0, 0, 0});
  for (int t = 0; t < s.bt; t++) {
    int a = s.btri[t * 3], b = s.btri[t * 3 + 1], c = s.btri[t * 3 + 2];
    V n = cross(s.bNow[b] - s.bNow[a], s.bNow[c] - s.bNow[a]);
    s.bn[a] += n; s.bn[b] += n; s.bn[c] += n;
  }
  for (auto& n : s.bn) n = unit(n);
}

static void findBody(Sim& s, R reach) {
  if (!s.bt) return;
  Grid g; g.cell = reach; g.size = 1;
  while (g.size < (uint32_t)s.bt * 4) g.size <<= 1;
  uint32_t m = g.size - 1;
  std::vector<std::pair<uint32_t, int>> put; put.reserve(s.bt * 8);
  for (int t = 0; t < s.bt; t++) {
    V a = s.bNow[s.btri[t * 3]], b = s.bNow[s.btri[t * 3 + 1]], c = s.bNow[s.btri[t * 3 + 2]];
    int x0 = g.at(std::min({a.x, b.x, c.x})), x1 = g.at(std::max({a.x, b.x, c.x}));
    int y0 = g.at(std::min({a.y, b.y, c.y})), y1 = g.at(std::max({a.y, b.y, c.y}));
    int z0 = g.at(std::min({a.z, b.z, c.z})), z1 = g.at(std::max({a.z, b.z, c.z}));
    for (int x = x0; x <= x1; x++) for (int y = y0; y <= y1; y++) for (int z = z0; z <= z1; z++) put.push_back({Grid::hash(x, y, z) & m, t});
  }
  std::vector<V> mid(s.bt); std::vector<R> rad(s.bt);
  for (int t = 0; t < s.bt; t++) {
    V a = s.bNow[s.btri[t * 3]], b = s.bNow[s.btri[t * 3 + 1]], c = s.bNow[s.btri[t * 3 + 2]];
    mid[t] = (a + b + c) * (1 / 3.f); rad[t] = std::max({len(a - mid[t]), len(b - mid[t]), len(c - mid[t])});
  }
  g.start.assign(g.size + 1, 0);
  for (auto& q : put) g.start[q.first + 1]++;
  for (uint32_t i = 0; i < g.size; i++) g.start[i + 1] += g.start[i];
  g.item.resize(put.size());
  { std::vector<int> at(g.start.begin(), g.start.end() - 1); for (auto& q : put) g.item[at[q.first]++] = q.second; }
#pragma omp parallel for num_threads(s.threads) schedule(dynamic, 256)
  for (int i = 0; i < s.nv; i++) {
    V p = s.x[i];
    int cx = g.at(p.x), cy = g.at(p.y), cz = g.at(p.z);
    int best[NEAR]; R dist[NEAR]; int n = 0;
    for (int x = cx - 1; x <= cx + 1; x++) for (int y = cy - 1; y <= cy + 1; y++) for (int z = cz - 1; z <= cz + 1; z++) {
      uint32_t h = Grid::hash(x, y, z) & m;
      for (int k = g.start[h]; k < g.start[h + 1]; k++) {
        int t = g.item[k];
        if (!(s.bpart[t] & s.mask[i])) continue;
        { R lim = (n < NEAR ? reach : std::sqrt(dist[NEAR - 1])) + rad[t]; V o = p - mid[t]; if (dot(o, o) > lim * lim) continue; }
        bool seen = false;
        for (int j = 0; j < n; j++) if (best[j] == t) { seen = true; break; }
        if (seen) continue;
        R u, v, w;
        V c = closest(p, s.bNow[s.btri[t * 3]], s.bNow[s.btri[t * 3 + 1]], s.bNow[s.btri[t * 3 + 2]], u, v, w);
        R d = dot(p - c, p - c);
        if (d > reach * reach) continue;
        if (n < NEAR) { int j = n++; while (j > 0 && dist[j - 1] > d) { dist[j] = dist[j - 1]; best[j] = best[j - 1]; j--; } dist[j] = d; best[j] = t; }
        else if (d < dist[NEAR - 1]) { int j = NEAR - 1; while (j > 0 && dist[j - 1] > d) { dist[j] = dist[j - 1]; best[j] = best[j - 1]; j--; } dist[j] = d; best[j] = t; }
      }
    }
    s.nearCount[i] = (uint8_t)n;
    for (int j = 0; j < n; j++) s.near[i * NEAR + j] = best[j];
  }
}

static void findSelf(Sim& s, R d, R margin) {
  s.selfStart.assign(s.nv + 1, 0); s.selfList.clear();
  if (d <= 0) return;
  R reach = d + margin;
  Grid g; g.cell = reach; g.size = 1;
  while (g.size < (uint32_t)s.nv * 2) g.size <<= 1;
  uint32_t m = g.size - 1;
  std::vector<uint32_t> h(s.nv);
  g.start.assign(g.size + 1, 0);
  for (int i = 0; i < s.nv; i++) { h[i] = Grid::hash(g.at(s.x[i].x), g.at(s.x[i].y), g.at(s.x[i].z)) & m; g.start[h[i] + 1]++; }
  for (uint32_t i = 0; i < g.size; i++) g.start[i + 1] += g.start[i];
  g.item.resize(s.nv);
  { std::vector<int> at(g.start.begin(), g.start.end() - 1); for (int i = 0; i < s.nv; i++) g.item[at[h[i]]++] = i; }
  std::vector<std::vector<int>> lists(s.threads);
  std::vector<int> count(s.nv, 0);
  std::vector<int> owner(s.nv, 0);
#pragma omp parallel num_threads(s.threads)
  {
    int me = omp_get_thread_num();
    auto& out = lists[me];
#pragma omp for schedule(static)
    for (int i = 0; i < s.nv; i++) {
      V p = s.x[i];
      int cx = g.at(p.x), cy = g.at(p.y), cz = g.at(p.z);
      uint32_t seen[27]; int ns = 0;
      for (int x = cx - 1; x <= cx + 1; x++) for (int y = cy - 1; y <= cy + 1; y++) for (int z = cz - 1; z <= cz + 1; z++) {
        uint32_t q = Grid::hash(x, y, z) & m;
        bool dup = false; for (int k = 0; k < ns; k++) if (seen[k] == q) dup = true;
        if (dup) continue; seen[ns++] = q;
        for (int k = g.start[q]; k < g.start[q + 1]; k++) {
          int j = g.item[k];
          if (j == i) continue;
          V e = s.x[j] - p;
          if (dot(e, e) > reach * reach) continue;
          // Neighbours in the flat pattern may be close: they are the same bit of cloth.
          if (s.restPanel[i] == s.restPanel[j]) { V r = s.restPos[i] - s.restPos[j]; if (dot(r, r) < 2.6f * d * d) continue; }
          if (!s.skipStart.empty() && std::binary_search(s.skipList.begin() + s.skipStart[i], s.skipList.begin() + s.skipStart[i + 1], j)) continue;
          out.push_back(j); count[i]++;
        }
      }
    }
  }
  for (int i = 0; i < s.nv; i++) s.selfStart[i + 1] = s.selfStart[i] + count[i];
  s.selfList.reserve(s.selfStart[s.nv]);
  for (auto& l : lists) s.selfList.insert(s.selfList.end(), l.begin(), l.end());
}

static void windForces(Sim& s, const Params& P) {
  if (s.push.empty()) std::fill(s.acc.begin(), s.acc.end(), V{0, 0, 0}); else s.acc = s.push;
  V wind{P.wind[0], P.wind[1], P.wind[2]};
  for (int t = 0; t < s.nt; t++) {
    int a = s.tri[t * 3], b = s.tri[t * 3 + 1], c = s.tri[t * 3 + 2];
    if (!(s.outer[a] | s.outer[b] | s.outer[c])) continue;
    V n = cross(s.x[b] - s.x[a], s.x[c] - s.x[a]);
    R twice = len(n); if (twice < 1e-12f) continue;
    n = n * (1 / twice);
    V vel = wind - (s.v[a] + s.v[b] + s.v[c]) * (1 / 3.f);
    R sp = len(vel);
    if (P.pressure != 0) { V f = n * (P.pressure * twice / 6); s.acc[a] += f * s.w[a]; s.acc[b] += f * s.w[b]; s.acc[c] += f * s.w[c]; }
    if (sp < 1e-4f) continue;
    R cosA = dot(n, vel) / sp;                                   // below 0: the outside faces the wind
    R q = 0.5f * P.airDensity * sp * sp;
    // Outside pressure: a push on the windward side, suction on the sides and in the wake.
    R cp = cosA < 0 ? P.frontCp * cosA * cosA + P.lee * (1 + cosA) : P.lee * (1 - 0.35f * cosA);
    V m = (s.x[a] + s.x[b] + s.x[c]) * (1 / 3.f);
    R tt = (R)s.time;
    R flutter = 1 + P.turbulence * (std::sin(m.x * 31 + m.y * 17 - tt * 61) * 0.5f + std::sin(m.y * 43 - m.z * 29 + tt * 97) * 0.5f);
    V f = n * (-cp * q * twice * 0.5f * flutter);
    f += (vel - n * dot(n, vel)) * (P.skinDrag * 0.5f * P.airDensity * sp * twice * 0.5f);
    f = f * (1 / 3.f);
    s.acc[a] += f * s.w[a]; s.acc[b] += f * s.w[b]; s.acc[c] += f * s.w[c];
  }
}

extern "C" {
__declspec(dllexport) Sim* sim_new(int nv, const R* x, const R* w, int nt, const int* tri, const uint8_t* outer, const uint32_t* mask,
                                   const R* rest2, const int* panel, int threads) {
  Sim* s = new Sim; s->nv = nv; s->nt = nt; s->threads = threads;
  s->x.assign((V*)x, (V*)x + nv); s->p = s->x; s->tmp = s->x; s->v.assign(nv, {0, 0, 0}); s->acc = s->v;
  s->w.assign(w, w + nv); s->tri.assign(tri, tri + nt * 3); s->outer.assign(outer, outer + nv); s->mask.assign(mask, mask + nv);
  s->restPos.resize(nv); s->restPanel.assign(panel, panel + nv);
  for (int i = 0; i < nv; i++) s->restPos[i] = {rest2[i * 2], rest2[i * 2 + 1], 0};
  s->near.assign(nv * NEAR, 0); s->nearCount.assign(nv, 0); s->offset.assign(nv, 0); s->selfStart.assign(nv + 1, 0);
  return s;
}
__declspec(dllexport) void sim_free(Sim* s) { delete s; }
__declspec(dllexport) void sim_edges(Sim* s, int n, const int* ab, const R* rest, const R* tension, const R* compression) {
  s->edges.clear();
  for (int i = 0; i < n; i++) s->edges.push_back({ab[i * 2], ab[i * 2 + 1], rest[i], tension[i], compression[i]});
  colour(s->edges, s->edgeColour, s->nv, [](const Edge& e, int* id) { id[0] = e.a; id[1] = e.b; return 2; });
}
__declspec(dllexport) void sim_bends(Sim* s, int n, const int* abcd, const R* rest, const R* compliance) {
  s->bends.clear();
  for (int i = 0; i < n; i++) s->bends.push_back({abcd[i * 4], abcd[i * 4 + 1], abcd[i * 4 + 2], abcd[i * 4 + 3], rest[i], compliance[i]});
  colour(s->bends, s->bendColour, s->nv, [](const Bend& e, int* id) { id[0] = e.a; id[1] = e.b; id[2] = e.c; id[3] = e.d; return 4; });
}
__declspec(dllexport) void sim_pins(Sim* s, int n, const int* v, const R* from, const R* to, const R* compliance) {
  s->pins.clear();
  for (int i = 0; i < n; i++) s->pins.push_back({v[i], compliance[i], ((const V*)from)[i], ((const V*)to)[i]});
}
__declspec(dllexport) void sim_body(Sim* s, int nv, int nt, const int* tri, const uint32_t* part, const R* cap) {
  s->bv = nv; s->bt = nt; s->btri.assign(tri, tri + nt * 3); s->bpart.assign(part, part + nt); s->bcap.assign(cap, cap + nv);
  s->b0.resize(nv); s->b1.resize(nv); s->bNow.resize(nv); s->bPrev.resize(nv); s->bn.resize(nv);
}
__declspec(dllexport) void sim_mask(Sim* s, const uint32_t* mask) { s->mask.assign(mask, mask + s->nv); }
__declspec(dllexport) void sim_skip(Sim* s, const int* start, const int* list) {
  s->skipStart.assign(start, start + s->nv + 1); s->skipList.assign(list, list + start[s->nv]);
}
__declspec(dllexport) void sim_push(Sim* s, const R* a) { if (a) s->push.assign((const V*)a, (const V*)a + s->nv); else s->push.clear(); }
__declspec(dllexport) void sim_offset(Sim* s, const R* offset) { s->offset.assign(offset, offset + s->nv); }
__declspec(dllexport) void sim_get(Sim* s, R* x, R* v) { memcpy(x, s->x.data(), s->nv * 12); if (v) memcpy(v, s->v.data(), s->nv * 12); }
__declspec(dllexport) void sim_set(Sim* s, const R* x, const R* v) { memcpy(s->x.data(), x, s->nv * 12); if (v) memcpy(s->v.data(), v, s->nv * 12); else std::fill(s->v.begin(), s->v.end(), V{0, 0, 0}); }

/** One frame of `dt` seconds. The body moves in a straight line from `from` to `to`. Returns the mean stretch of all edges. */
__declspec(dllexport) R sim_step(Sim* sp, const Params* pp, const R* from, const R* to, R dt, int substeps, int queries) {
  Sim& s = *sp; const Params& P = *pp;
  const R h = dt / substeps, ih = 1 / h, ih2 = ih * ih;
  if (s.bv) {
    memcpy(s.b0.data(), from, s.bv * 12); memcpy(s.b1.data(), to, s.bv * 12);
    s.bNow = s.b0; bodyNormals(s);
  }
  const int every = std::max(1, substeps / std::max(1, queries));
  const V g{P.gravity[0], P.gravity[1], P.gravity[2]};
  const R keep = std::exp(-P.damping * h);
  Gate gate; gate.n = s.threads;
  s.bPrev = s.bNow;
  for (int first = 0; first < substeps; first += every) {
    double last_ = omp_get_wtime();
    findBody(s, 0.03f);
    findSelf(s, P.selfDistance, 0.004f);
    TICK(0)
    const int stop = std::min(substeps, first + every);
#pragma omp parallel num_threads(s.threads)
    {
      const int me = omp_get_thread_num(), T = omp_get_num_threads();
#pragma omp single
      gate.n = T;
      double last_ = omp_get_wtime();
#define CLOCK(k) if (me == 0) TICK(k)
#define SHARE(n, lo, hi) const int lo = (int)((long long)(n) * me / T), hi = (int)((long long)(n) * (me + 1) / T);
      for (int step = first; step < stop; step++) {
        const R a1 = (step + 1) / (R)substeps;
        if (me == 0) {
          if (step % 12 == 0) windForces(s, P);
          s.time += h;
          if (s.bv) s.bPrev.swap(s.bNow);
        }
        gate.meet();
        CLOCK(1)
        if (s.bv) { SHARE(s.bv, lo, hi) for (int i = lo; i < hi; i++) s.bNow[i] = s.b0[i] + (s.b1[i] - s.b0[i]) * a1; }
        {
          SHARE(s.nv, lo, hi)
          for (int i = lo; i < hi; i++) {
            s.p[i] = s.x[i];
            if (s.w[i] == 0) continue;
            s.v[i] = (s.v[i] + (g + s.acc[i]) * h) * keep;
            R fast = len(s.v[i]); if (fast > P.maxSpeed) s.v[i] = s.v[i] * (P.maxSpeed / fast);
            s.x[i] += s.v[i] * h;
          }
        }
        gate.meet();
        if (s.bv && step % 10 == 0) { if (me == 0) bodyNormals(s); gate.meet(); }
        CLOCK(2)
        // Length of every edge.
        for (size_t c = 0; c + 1 < s.edgeColour.size(); c++) {
          const int from_ = s.edgeColour[c], n = s.edgeColour[c + 1] - from_;
          SHARE(n, lo, hi)
          for (int k = from_ + lo; k < from_ + hi; k++) {
            const Edge& e = s.edges[k];
            R wa = s.w[e.a], wb = s.w[e.b], ws = wa + wb; if (ws == 0) continue;
            V d = s.x[e.b] - s.x[e.a]; R l = len(d); if (l < 1e-9f) continue;
            R C = l - e.rest;
            R al = (C > 0 ? e.tension : e.compression) * ih2;
            V nn = d * (1 / l);
            R rel = dot((s.x[e.b] - s.p[e.b]) - (s.x[e.a] - s.p[e.a]), nn) * P.edgeDamping;
            R lam = (C + rel) / (ws + al);
            s.x[e.a] += nn * (lam * wa); s.x[e.b] -= nn * (lam * wb);
          }
          gate.meet();
        }
        CLOCK(3)
        // Angle across every inner edge.
        for (size_t c = 0; c + 1 < s.bendColour.size(); c++) {
          const int from_ = s.bendColour[c], n = s.bendColour[c + 1] - from_;
          SHARE(n, lo, hi)
          for (int k = from_ + lo; k < from_ + hi; k++) {
            const Bend& q = s.bends[k];
            V x0 = s.x[q.a], x1 = s.x[q.b], x2 = s.x[q.c], x3 = s.x[q.d];
            V e = x1 - x0; R el = len(e); if (el < 1e-9f) continue;
            V n1 = cross(x0 - x2, x1 - x2), n2 = cross(x1 - x3, x0 - x3);
            R s1 = dot(n1, n1), s2 = dot(n2, n2); if (s1 < 1e-18f || s2 < 1e-18f) continue;
            n1 = n1 * (1 / s1); n2 = n2 * (1 / s2);                      // unit normal over twice the area
            V g2 = n1 * el, g3 = n2 * el;
            R ie = 1 / el;
            V g0 = n1 * (dot(x2 - x1, e) * ie) + n2 * (dot(x3 - x1, e) * ie);
            V g1 = n1 * (dot(x0 - x2, e) * ie) + n2 * (dot(x0 - x3, e) * ie);
            V nx = cross(n1, n2);
            R angle = -arc(dot(nx, e) * ie, dot(n1, n2));
            R C = angle - q.rest;
            if (C > 2.5f) C = 2.5f; if (C < -2.5f) C = -2.5f;
            R w0 = s.w[q.a], w1 = s.w[q.b], w2 = s.w[q.c], w3 = s.w[q.d];
            R den = w0 * dot(g0, g0) + w1 * dot(g1, g1) + w2 * dot(g2, g2) + w3 * dot(g3, g3);
            if (den < 1e-12f) continue;
            R rate = dot(g0, x0 - s.p[q.a]) + dot(g1, x1 - s.p[q.b]) + dot(g2, x2 - s.p[q.c]) + dot(g3, x3 - s.p[q.d]);
            R al = q.compliance * ih2;
            R lam = -C / (den + al) - rate * P.bendDamping / den;
            s.x[q.a] += g0 * (lam * w0); s.x[q.b] += g1 * (lam * w1); s.x[q.c] += g2 * (lam * w2); s.x[q.d] += g3 * (lam * w3);
          }
          gate.meet();
        }
        CLOCK(4)
        // Pins.
        if (me == 0) {
          for (const Pin& q : s.pins) {
            V target = q.from + (q.to - q.from) * a1;
            if (s.w[q.v] == 0) { s.x[q.v] = target; continue; }
            R al = q.compliance * ih2;
            s.x[q.v] += (target - s.x[q.v]) * (s.w[q.v] / (s.w[q.v] + al));
          }
        }
        gate.meet();
        SHARE(s.nv, lo, hi)
        // Cloth against cloth.
        if (P.selfDistance > 0) {
          for (int i = lo; i < hi; i++) s.tmp[i] = s.x[i];
          gate.meet();
          const R d = P.selfDistance;
          for (int i = lo; i < hi; i++) {
            if (s.w[i] == 0) continue;
            V sum{0, 0, 0}; int n = 0;
            for (int k = s.selfStart[i]; k < s.selfStart[i + 1]; k++) {
              int j = s.selfList[k];
              V e = s.tmp[i] - s.tmp[j]; R l2 = dot(e, e);
              if (l2 >= d * d || l2 < 1e-14f) continue;
              R l = std::sqrt(l2), depth = d - l;
              R share = s.w[i] / (s.w[i] + s.w[j]);
              V nn = e * (1 / l);
              V c = nn * (depth * share);
              V rel = (s.tmp[i] - s.p[i]) - (s.tmp[j] - s.p[j]);
              V t = rel - nn * dot(rel, nn);
              R tl = len(t);
              if (tl > 1e-12f) c -= t * (std::min((R)0.5f, P.selfFriction * depth * share / tl));
              sum += c; n++;
            }
            if (n) s.x[i] += sum * (1 / std::sqrt((R)n));
          }
          gate.meet();
        }
        CLOCK(5)
        // Cloth against the body, then the new velocities.
        for (int i = lo; i < hi; i++) {
          int n = s.bt ? s.nearCount[i] : 0;
          if (n && s.w[i] != 0) {
            V p = s.x[i];
            R best = 1e9f; int bt = -1; R bu = 0, bvv = 0, bw = 0; V bc{0, 0, 0};
            for (int j = 0; j < n; j++) {
              int t = s.near[i * NEAR + j]; R u, v, w;
              V c = closest(p, s.bNow[s.btri[t * 3]], s.bNow[s.btri[t * 3 + 1]], s.bNow[s.btri[t * 3 + 2]], u, v, w);
              R d = dot(p - c, p - c);
              if (d < best) { best = d; bt = t; bu = u; bvv = v; bw = w; bc = c; }
            }
            int a = s.btri[bt * 3], b = s.btri[bt * 3 + 1], c = s.btri[bt * 3 + 2];
            V nrm = unit(s.bn[a] * bu + s.bn[b] * bvv + s.bn[c] * bw);
            R sd = dot(p - bc, nrm);
            R want = P.thickness + s.offset[i];
            R cap = s.bcap[a] * bu + s.bcap[b] * bvv + s.bcap[c] * bw;
            R depth = 0; bool touch = false;
            if (sd < want) { depth = want - sd; touch = true; if (depth > 0.004f) depth = 0.004f; p += nrm * depth; }
            else if (cap < 0.5f && sd > cap && !(s.mask[i] >> 31)) { R pull = (sd - cap) * P.capStiff; if (pull > 0.002f) pull = 0.002f; p -= nrm * pull; depth = pull; touch = true; }
            if (touch) {
              V was = s.bPrev[a] * bu + s.bPrev[b] * bvv + s.bPrev[c] * bw;
              V rel = (p - s.p[i]) - (bc - was);
              V t = rel - nrm * dot(rel, nrm);
              R tl = len(t);
              if (tl > 1e-12f) p -= t * std::min((R)1, P.bodyFriction * depth / tl);
              s.x[i] = p;
            }
          }
          s.v[i] = (s.x[i] - s.p[i]) * ih;
        }
        gate.meet();
        CLOCK(6)
      }
    }
  }
  double stretch = 0;
  for (auto& e : s.edges) if (e.rest > 1e-6f) stretch += std::max(0.f, len(s.x[e.b] - s.x[e.a]) / e.rest - 1);
  return (R)(stretch / std::max<size_t>(1, s.edges.size()));
}
/** Seconds spent since the last call: search, wind, move, edges, bends, self, body. */
__declspec(dllexport) void sim_clocks(double* out) { memcpy(out, clocks, 7 * 8); memset(clocks, 0, sizeof clocks); }
/** Angle and gradient of one hinge, to test the solver. */
__declspec(dllexport) R sim_angle(const R* q) {
  const V* x = (const V*)q; V e = x[1] - x[0];
  V u1 = unit(cross(x[0] - x[2], x[1] - x[2])), u2 = unit(cross(x[1] - x[3], x[0] - x[3]));
  R a = std::acos(std::min(1.f, std::max(-1.f, dot(u1, u2))));
  return dot(cross(u1, u2), e) > 0 ? -a : a;
}
/** Signed distance of points to the body, positive outside. Also the triangle and the weights in it. */
__declspec(dllexport) void sim_distance(int n, const R* pts, int bv, const R* body, int bt, const int* tri, R reach, R* sd, int* hit, R* bary, int threads) {
  Sim s; s.threads = threads; s.nv = n; s.bv = bv; s.bt = bt;
  s.x.assign((V*)pts, (V*)pts + n); s.bNow.assign((V*)body, (V*)body + bv); s.btri.assign(tri, tri + bt * 3); s.bn.resize(bv);
  s.bpart.assign(bt, 1); s.mask.assign(n, 1); s.near.assign(n * NEAR, 0); s.nearCount.assign(n, 0);
  bodyNormals(s); findBody(s, reach);
#pragma omp parallel for num_threads(threads)
  for (int i = 0; i < n; i++) {
    if (!s.nearCount[i]) { sd[i] = 1e3f; hit[i] = -1; continue; }
    int t = s.near[i * NEAR]; R u, v, w;
    int a = tri[t * 3], b = tri[t * 3 + 1], c = tri[t * 3 + 2];
    V cp = closest(s.x[i], s.bNow[a], s.bNow[b], s.bNow[c], u, v, w);
    V nrm = unit(s.bn[a] * u + s.bn[b] * v + s.bn[c] * w);
    V e = s.x[i] - cp; R d = len(e);
    sd[i] = dot(e, nrm) < 0 ? -d : d; hit[i] = t; bary[i * 3] = u; bary[i * 3 + 1] = v; bary[i * 3 + 2] = w;
  }
}
}
