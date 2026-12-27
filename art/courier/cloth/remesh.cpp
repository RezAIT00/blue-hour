// Even triangles on any open surface: split, collapse, flip, relax, back onto the surface. Built into out/O4/bin/remesh.dll. O4.
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <unordered_map>
#include <vector>
using std::vector; using std::array;
struct V { double x, y, z; };
static V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static V operator*(V a, double s) { return {a.x * s, a.y * s, a.z * s}; }
static double dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static double len(V a) { return std::sqrt(dot(a, a)); }
typedef array<int, 3> T3;
static uint64_t key(int a, int b) { if (a > b) std::swap(a, b); return (uint64_t(a) << 32) | uint32_t(b); }

struct Surface { // nearest point of the first surface
  vector<V> p; vector<T3> t; double h; std::unordered_map<int64_t, vector<int>> grid;
  static int64_t cell(int i, int j, int k) { return (int64_t(i + 100000) << 40) ^ (int64_t(j + 100000) << 20) ^ int64_t(k + 100000); }
  void build(double size) { h = size; for (int i = 0; i < (int)t.size(); i++) { V a = p[t[i][0]], b = p[t[i][1]], c = p[t[i][2]]; int lo[3], hi[3]; double A[3] = {a.x, a.y, a.z}, B[3] = {b.x, b.y, b.z}, C[3] = {c.x, c.y, c.z};
      for (int k = 0; k < 3; k++) { lo[k] = (int)std::floor(std::min({A[k], B[k], C[k]}) / h); hi[k] = (int)std::floor(std::max({A[k], B[k], C[k]}) / h); }
      for (int x = lo[0]; x <= hi[0]; x++) for (int y = lo[1]; y <= hi[1]; y++) for (int z = lo[2]; z <= hi[2]; z++) grid[cell(x, y, z)].push_back(i); } }
  static V onTri(V q, V a, V b, V c, double* w) {
    V ab = b - a, ac = c - a, ap = q - a; double d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) { w[0] = 1; w[1] = w[2] = 0; return a; }
    V bp = q - b; double d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) { w[1] = 1; w[0] = w[2] = 0; return b; }
    double vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { double v = d1 / (d1 - d3); w[0] = 1 - v; w[1] = v; w[2] = 0; return a + ab * v; }
    V cp = q - c; double d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) { w[2] = 1; w[0] = w[1] = 0; return c; }
    double vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { double v = d2 / (d2 - d6); w[0] = 1 - v; w[2] = v; w[1] = 0; return a + ac * v; }
    double va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { double v = (d4 - d3) / ((d4 - d3) + (d5 - d6)); w[0] = 0; w[1] = 1 - v; w[2] = v; return b + (c - b) * v; }
    double den = 1 / (va + vb + vc), v = vb * den, u = vc * den; w[0] = 1 - v - u; w[1] = v; w[2] = u; return a + ab * v + ac * u; }
  // n: only where the surface looks the same way, so that a sleeve does not jump onto the trunk
  V nearest(V q, V n, int& tri, double* w) const {
    double best = 1e18; V at = q; tri = -1; int c[3] = {(int)std::floor(q.x / h), (int)std::floor(q.y / h), (int)std::floor(q.z / h)};
    for (int r = 0; r < 12; r++) { if (tri >= 0 && best < (r - 1) * h * (r - 1) * h) break;
      for (int x = -r; x <= r; x++) for (int y = -r; y <= r; y++) for (int z = -r; z <= r; z++) { if (std::max({std::abs(x), std::abs(y), std::abs(z)}) != r) continue; auto it = grid.find(cell(c[0] + x, c[1] + y, c[2] + z)); if (it == grid.end()) continue;
          for (int i : it->second) { double u[3]; V a = p[t[i][0]], b = p[t[i][1]], d = p[t[i][2]], m = cross(b - a, d - a); if (dot(m, n) < 0.0 * len(m)) continue; V o = onTri(q, a, b, d, u); double e = dot(o - q, o - q); if (e < best) { best = e; at = o; tri = i; w[0] = u[0]; w[1] = u[1]; w[2] = u[2]; } } } }
    return at; }
};

struct Net {
  vector<V> p; vector<T3> t; vector<char> rim;
  struct E { int a, b, n; int f[2]; }; std::unordered_map<uint64_t, int> at; vector<E> e;
  void edges() { at.clear(); e.clear(); at.reserve(t.size() * 2); for (int i = 0; i < (int)t.size(); i++) for (int k = 0; k < 3; k++) { int a = t[i][k], b = t[i][(k + 1) % 3]; auto r = at.emplace(key(a, b), (int)e.size()); if (r.second) e.push_back({a, b, 1, {i, -1}}); else { E& q = e[r.first->second]; if (q.n < 2) q.f[q.n] = i; q.n++; } }
    rim.assign(p.size(), 0); for (auto& q : e) if (q.n == 1) rim[q.a] = rim[q.b] = 1; }
  void tidy() { vector<int> to(p.size(), -1); vector<V> q; for (auto& f : t) for (int& v : f) { if (to[v] < 0) { to[v] = (int)q.size(); q.push_back(p[v]); } v = to[v]; } p.swap(q); }
  bool split(double L) { edges(); vector<int> o; for (int i = 0; i < (int)e.size(); i++) if (len(p[e[i].a] - p[e[i].b]) > L) o.push_back(i); std::sort(o.begin(), o.end(), [&](int a, int b) { return len(p[e[a].a] - p[e[a].b]) > len(p[e[b].a] - p[e[b].b]); });
    vector<char> used(t.size(), 0); bool any = false; for (int i : o) { E q = e[i]; if (used[q.f[0]] || (q.n > 1 && used[q.f[1]])) continue; int m = (int)p.size(); p.push_back((p[q.a] + p[q.b]) * .5); any = true;
      for (int k = 0; k < std::min(q.n, 2); k++) { int f = q.f[k]; used[f] = 1; T3 s = t[f]; for (int j = 0; j < 3; j++) { int a = s[j], b = s[(j + 1) % 3], c = s[(j + 2) % 3]; if ((a == q.a && b == q.b) || (a == q.b && b == q.a)) { t[f] = {a, m, c}; t.push_back({m, b, c}); used.push_back(1); break; } } } }
    return any; }
  vector<vector<int>> fan() { vector<vector<int>> v(p.size()); for (int i = 0; i < (int)t.size(); i++) for (int k : t[i]) v[k].push_back(i); return v; }
  bool collapse(double S, double L) { edges(); auto v = fan(); vector<int> o; for (int i = 0; i < (int)e.size(); i++) if (len(p[e[i].a] - p[e[i].b]) < S) o.push_back(i); std::sort(o.begin(), o.end(), [&](int a, int b) { return len(p[e[a].a] - p[e[a].b]) < len(p[e[b].a] - p[e[b].b]); });
    vector<char> hot(p.size(), 0), dead(t.size(), 0); bool any = false; for (int i : o) { E q = e[i]; int a = q.a, b = q.b; if (hot[a] || hot[b]) continue; bool ra = rim[a], rb = rim[b]; if (ra && rb && q.n != 1) continue;
      V m = ra == rb ? (p[a] + p[b]) * .5 : ra ? p[a] : p[b]; vector<int> na, nb; for (int f : v[a]) for (int k : t[f]) if (k != a) na.push_back(k); for (int f : v[b]) for (int k : t[f]) if (k != b) nb.push_back(k);
      std::sort(na.begin(), na.end()); na.erase(std::unique(na.begin(), na.end()), na.end()); std::sort(nb.begin(), nb.end()); nb.erase(std::unique(nb.begin(), nb.end()), nb.end()); vector<int> c; std::set_intersection(na.begin(), na.end(), nb.begin(), nb.end(), std::back_inserter(c)); if ((int)c.size() != q.n) continue;
      bool ok = true; for (int k : na) if (hot[k] || (k != b && len(p[k] - m) > L)) ok = false; for (int k : nb) if (hot[k] || (k != a && len(p[k] - m) > L)) ok = false;
      auto bad = [&](int c0, int other) { for (int f : v[c0]) { T3 s = t[f]; if (s[0] == other || s[1] == other || s[2] == other) continue; V u[3], w[3]; for (int k = 0; k < 3; k++) { u[k] = p[s[k]]; w[k] = s[k] == c0 ? m : p[s[k]]; } V n0 = cross(u[1] - u[0], u[2] - u[0]), n1 = cross(w[1] - w[0], w[2] - w[0]); if (dot(n0, n1) < .5 * len(n0) * len(n1)) return true; } return false; };
      if (!ok || bad(a, b) || bad(b, a)) continue; p[a] = m; for (int f : v[b]) { T3& s = t[f]; if (s[0] == a || s[1] == a || s[2] == a) dead[f] = 1; else for (int& k : s) if (k == b) k = a; } any = true; hot[a] = hot[b] = 1; for (int k : na) hot[k] = 1; for (int k : nb) hot[k] = 1; }
    vector<T3> r; for (int i = 0; i < (int)t.size(); i++) if (!dead[i]) r.push_back(t[i]); t.swap(r); tidy(); return any; }
  void flip() { edges(); vector<int> d(p.size(), 0); for (auto& q : e) { d[q.a]++; d[q.b]++; } vector<char> used(t.size(), 0); std::unordered_map<uint64_t, char> fresh; auto want = [&](int v) { return rim[v] ? 4 : 6; };
    for (auto& q : e) { if (q.n != 2 || used[q.f[0]] || used[q.f[1]]) continue; int a = q.a, b = q.b, c = -1, g = -1; T3 s0 = t[q.f[0]], s1 = t[q.f[1]]; for (int k : s0) if (k != a && k != b) c = k; for (int k : s1) if (k != a && k != b) g = k; if (c < 0 || g < 0 || c == g || at.count(key(c, g)) || fresh.count(key(c, g))) continue;
      auto sq = [](int v) { return v * v; }; int now = sq(d[a] - want(a)) + sq(d[b] - want(b)) + sq(d[c] - want(c)) + sq(d[g] - want(g)), then = sq(d[a] - 1 - want(a)) + sq(d[b] - 1 - want(b)) + sq(d[c] + 1 - want(c)) + sq(d[g] + 1 - want(g)); if (then >= now) continue;
      bool fwd = false; for (int k = 0; k < 3; k++) if (s0[k] == a && s0[(k + 1) % 3] == b) fwd = true; int A = fwd ? a : b, B = fwd ? b : a; T3 r0 = {c, A, g}, r1 = {g, B, c}; V n = cross(p[s0[1]] - p[s0[0]], p[s0[2]] - p[s0[0]]), m = cross(p[s1[1]] - p[s1[0]], p[s1[2]] - p[s1[0]]), n0 = cross(p[A] - p[c], p[g] - p[c]), n1 = cross(p[B] - p[g], p[c] - p[g]); V sum = n * (1 / len(n)) + m * (1 / len(m)); if (dot(n0, sum) < .6 * len(n0) * len(sum) || dot(n1, sum) < .6 * len(n1) * len(sum)) continue;
      t[q.f[0]] = r0; t[q.f[1]] = r1; used[q.f[0]] = used[q.f[1]] = 1; fresh[key(c, g)] = 1; d[a]--; d[b]--; d[c]++; d[g]++; } }
  vector<V> normals() { vector<V> n(p.size(), V{0, 0, 0}); for (auto& f : t) { V m = cross(p[f[1]] - p[f[0]], p[f[2]] - p[f[0]]); for (int k : f) n[k] = n[k] + m; } for (auto& m : n) { double l = len(m); if (l > 0) m = m * (1 / l); } return n; }
  void relax(const Surface& s) { edges(); auto n = normals(); vector<V> sum(p.size(), V{0, 0, 0}); vector<int> c(p.size(), 0); for (auto& q : e) { if (rim[q.a] && q.n != 1) {} else { sum[q.a] = sum[q.a] + p[q.b]; c[q.a]++; } if (rim[q.b] && q.n != 1) {} else { sum[q.b] = sum[q.b] + p[q.a]; c[q.b]++; } }
    vector<V> r = p; 
#pragma omp parallel for schedule(dynamic, 256) num_threads(6)
    for (int i = 0; i < (int)p.size(); i++) { if (!c[i]) continue; V d = sum[i] * (1.0 / c[i]) - p[i]; if (rim[i]) { d = d * .3; } else d = d - n[i] * dot(d, n[i]); V q = p[i] + d * .6; int f; double w[3]; r[i] = s.nearest(q, n[i], f, w); if (f < 0) r[i] = p[i]; }
    p.swap(r); }
};
// Returns the number of points; ow and of say where each lies on the first surface.
extern "C" __declspec(dllexport) int remesh(int nv, const double* x, int nt, const int* t, double L, int times, int maxv, double* ox, int* of, double* ow, int maxt, int* ot, int* ntout) {
  Surface s; for (int i = 0; i < nv; i++) s.p.push_back({x[i * 3], x[i * 3 + 1], x[i * 3 + 2]}); for (int i = 0; i < nt; i++) s.t.push_back({t[i * 3], t[i * 3 + 1], t[i * 3 + 2]}); s.build(L * 1.2); Net m; m.p = s.p; m.t = s.t;
  for (int k = 0; k < times; k++) { for (int j = 0; j < 6 && m.split(L * 1.34); j++) {} for (int j = 0; j < 8 && m.collapse(L * .76, L * 1.34); j++) {} m.flip(); m.flip(); m.relax(s); m.relax(s); }
  for (int j = 0; j < 4; j++) { m.flip(); m.relax(s); } m.tidy(); if ((int)m.p.size() > maxv || (int)m.t.size() > maxt) return -(int)m.p.size(); auto n = m.normals();
  for (int i = 0; i < (int)m.p.size(); i++) { int f; double w[3] = {1, 0, 0}; V q = s.nearest(m.p[i], n[i], f, w); if (f < 0) f = 0; ox[i * 3] = q.x; ox[i * 3 + 1] = q.y; ox[i * 3 + 2] = q.z; of[i] = f; for (int k = 0; k < 3; k++) ow[i * 3 + k] = w[k]; }
  for (int i = 0; i < (int)m.t.size(); i++) for (int k = 0; k < 3; k++) ot[i * 3 + k] = m.t[i][k]; *ntout = (int)m.t.size(); return (int)m.p.size(); }
