"""The three machines of the workshop, each a mesh of its own on five joints: pack, both nozzles, both wheels. O4.
0 Halloran No. 1: two round steel housings. 1 Foundry Twin: sand cast, short and wide, fins and studs. 2 Paper Kite: a thin core and an open cage, one sees the wheels turn.
python engines.py [--look]     -> out/O4/work/engine{0,1,2}_full.glb; then node art/courier/pack.mjs <that> public/courier/engine<n>.glb"""
import os, sys, time
import numpy as np
import build, figure as fg, look, parts
from parts import aim, bolt, box, curve, grid, join, lathe, mirror, move, ring, rx, ry, rz, so, sweep, tube
JOINTS = ('pack', 'nozzleL', 'nozzleR', 'wheelL', 'wheelR'); TZ = parts.TZ; N = np.array(fg.CARRIED['nozzleR']); AX = (parts.TX, .140, parts.TX)
# What each part is made of in either finish (linear tint of the metal sheet): a colour, or heights with a colour each.
build.MESH.update(cast=('metal', (.40, .395, .38)), core=('metal', (.47, .43, .385)))

SECOND = [dict(turbineCase=(.085, .125, .215), turbineHot=(.80, .62, .55), turbineSteel=(.27, .27, .29), saddle=(.27, .27, .29), wheel=(.40, .39, .375)),
          dict(cast=(.030, .031, .034), studs=(.44, .43, .41), wheel=(.60, .43, .20)),
          dict(core=(.76, .36, .215), cage=(.13, .125, .12), wheel=(.62, .45, .21), pipeC=(1.0, .72, .55))]


def second(kind, name, mat, x):
    t = SECOND[kind].get(name, build.MESH[mat][1])
    return np.broadcast_to(np.asarray(t, float), (len(x), 3)) if not isinstance(t[0], tuple) else np.stack([np.interp(x[:, 1], [a for a, _ in t], [c[i] for _, c in t]) for i in range(3)], 1)


turns = lambda n: np.linspace(0, 2 * np.pi, n + 1)[:-1]
hoop = lambda r, y, k, n=40: sweep(so.curve([(r * np.cos(t), y, r * np.sin(t)) for t in turns(12)], n, True), ring(k, 6), None, True)


def wheel(n, r0, r1, y, high, thick, twist, hub, seg=24):
    """Blades on a hub, axis upright."""
    b = [move(move(box((thick, high, r1 - r0), .0004, 1), ry(0) @ rz(twist)), ry(t), ry(t) @ np.array([0, y, (r0 + r1) / 2])) for t in turns(n)]; return join(*b, lathe(hub, seg, .001))


def tail(ax, radii, end, ball, top=1.140, names='', weld=.0016):
    """Pipe from the hot end past the hip to the ball joint of the nozzle, with its welds."""
    line = curve([(ax, top, TZ), (ax + .004, top - .030, TZ + .001), (.162 + (ax - parts.TX) * .5, 1.078, TZ + .010), (N[0] - .010, 1.060, N[2] - .002), tuple(N + [0, .001, 0])], 26); rad = np.interp(np.linspace(0, 1, 26), [0, .3, 1], radii); t, b, n = so.frames(line); a = np.arange(28) / 28 * 2 * np.pi
    x = line[:, None] + rad[:, None, None] * (b[:, None] * np.cos(a)[None, :, None] + n[:, None] * np.sin(a)[None, :, None]); far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]; pipe = so.Part(x.reshape(-1, 3), grid(28, 26, True)[:, ::-1], so.grid_uv(np.linspace(0, 1, 29), far[::-1])[:, ::-1]); ribs = []
    for k in (3, 12, 23): r = sweep(line[k] + rad[k] * (b[k] * np.cos(a)[:, None] + n[k] * np.sin(a)[:, None]), ring(weld, 6), None, True); r.uv = np.stack([r.uv[..., 1] / r.uv[..., 1].max(), np.full(r.uv.shape[:2], far[-1] - far[k])], -1); ribs.append(r)
    return join(pipe, *ribs, move(lathe([(0, -.036)] + [(ball * np.cos(t), ball * np.sin(t)) for t in np.linspace(-1.1, 1.1, 9)] + [(0, .036)], 32, 0), None, N))


def jet(k, mouth, act=True):
    """The nozzle that turns: collar and cone, k times as wide as the first one. Its mouth stays where it was."""
    cone = lathe([(.0405 * k, -.018), (.0440 * k, -.012), (.0440 * k, .012), (.0405 * k, .018)], 36, .001); out = lathe([(mouth - .005, -.100), (mouth, -.132), (mouth + .0015, -.132), (.0425 * k, -.050), (.0430 * k, -.016), (.0400 * k, -.010)], 40, .0008); inside = lathe([(mouth * .57, -.04), (mouth, -.131)], 40, 0); inside = (inside[0], inside[1][:, ::-1]); w = .012 + .0405 * k
    rod = join(tube([(-w, .010, .012), (-w + .005, -.030, .010), (-w + .011, -.066, .008)], .0035, 8, 8), move(lathe([(.0065, 0), (.0065, .030), (.003, .034), (.003, .05)], 12, .0006), None, (-w - .001, .004, .012))); return out, join(inside, cone, rod)


def halloran():
    a = parts.turbine(); case, hot, steel = (q[2] for q in a); return case, hot, steel


def machine(kind):
    """Parts of the right side in the reference pose: name, stuff, part, joint."""
    ax = AX[kind]; out = []; put = lambda p: move(p, None, (ax, 0, TZ))
    if kind == 0:
        wheel0 = join(*[move(move(box((.0012, .020, .031), .0005, 1), ry(0) @ rz(.55)), ry(t), ry(t) @ np.array([0, 1.388, .0365])) for t in turns(11)], lathe([(.0215, 1.376), (.0215, 1.392), (.0190, 1.408), (.0120, 1.420), (.0045, 1.4255), (0, 1.426)], 24, .001)); P = parts.turbine(False)
        out += [(n, mat, put(p), 'pack') for n, mat, p in P] + [('saddle', 'steel', join(*[put(lathe([(.0657, y - .010), (.0685, y - .010), (.0685, y + .010), (.0657, y + .010)], 44, .0006, 1)) for y in (1.284, 1.345)]), 'pack'), ('wheel', 'steel', put(wheel0), 'wheelR')]; o, i = jet(1., .0350); out += [('pipe', 'titanium', tail(ax, [.0490, .0430, .0400], .04, .0385), 'pack')]
    if kind == 1:
        fins = []
        for k in range(5): y = 1.252 + .0215 * k; fins += [(.0675, y - .0062), (.0795 - .0008 * abs(k - 2), y - .0042), (.0800 - .0008 * abs(k - 2), y + .0030), (.0675, y + .0052)]
        body = lathe([(.0540, 1.206), (.0790, 1.210), (.0810, 1.214), (.0810, 1.230), (.0780, 1.234), (.0690, 1.240)] + fins + [(.0690, 1.356), (.0780, 1.360), (.0820, 1.364), (.0820, 1.384), (.0790, 1.388), (.0740, 1.396), (.0775, 1.416), (.0850, 1.430), (.0862, 1.440), (.0835, 1.447), (.0760, 1.445), (.0655, 1.428), (.0600, 1.404), (.0590, 1.380), (0, 1.380)], 48, .0016)
        boss = [move(box((.020, .112, .020), .005, 2), ry(t), ry(t) @ np.array([0, 1.297, .0715])) for t in turns(3) + .5]; ear = [move(box((.030, .026, .016), .004, 2), ry(t), ry(t) @ np.array([0, 1.374, .0800])) for t in (2.2, 3.9)]
        studs = [move(tube([(0, 1.212, .0745), (0, 1.300, .0830), (0, 1.392, .0745)][::2], .0034, 8, 6), ry(t)) for t in turns(6)]; nuts = [bolt(ry(t) @ np.array([0, y, .0745]), (0, s, 0), .0052, .0050) for t in turns(6) for y, s in ((1.388, 1), (1.210, -1))]
        spokes = [tube([(np.cos(t) * .079, 1.443, np.sin(t) * .079), (np.cos(t) * .045, 1.458, np.sin(t) * .045), (0, 1.462, 0)], .0030, 8, 8) for t in turns(4) + .4]; mesh = join(*spokes, hoop(.046, 1.4575, .0016), hoop(.063, 1.4515, .0014), lathe([(.0095, 1.454), (.0095, 1.464), (.006, 1.468), (0, 1.468)], 16, .001))
        hot = lathe([(.0440, 1.122), (.0580, 1.146), (.0665, 1.166), (.0670, 1.186), (.0725, 1.190), (.0725, 1.200), (.0670, 1.206), (.0560, 1.208)], 48, .0014)
        out += [('cast', 'cast', put(join(body, *boss, *ear)), 'pack'), ('turbineHotB', 'titanium', put(hot), 'pack'), ('studs', 'steel', put(join(*studs, *nuts, mesh)), 'pack'), ('wheel', 'steel', put(wheel(9, .016, .0565, 1.398, .026, .0018, .62, [(.0250, 1.384), (.0250, 1.402), (.0215, 1.420), (.0130, 1.432), (0, 1.436)])), 'wheelR')]; o, i = jet(1.08, .0400); out += [('pipeB', 'titanium', tail(ax, [.0540, .0470, .0425], .0425, .0410, 1.136, weld=.0028), 'pack')]
    if kind == 2:
        core = lathe([(.0300, 1.118), (.0385, 1.142), (.0405, 1.158), (.0405, 1.232), (.0430, 1.235), (.0430, 1.243), (.0395, 1.246), (.0375, 1.290), (.0450, 1.300), (.0450, 1.308), (.0300, 1.311), (.0110, 1.316), (.0110, 1.330), (0, 1.330)], 44, .0012)
        rods = [tube([(np.cos(t) * .0425, 1.304, np.sin(t) * .0425), (np.cos(t + .10) * .0545, 1.330, np.sin(t + .10) * .0545), (np.cos(t + .42) * .0560, 1.392, np.sin(t + .42) * .0560), (np.cos(t + .74) * .0545, 1.452, np.sin(t + .74) * .0545)], .0021, 7, 14) for t in turns(6)]
        cage = join(*rods, hoop(.0556, 1.334, .0024), hoop(.0572, 1.392, .0020), hoop(.0556, 1.452, .0036), *[tube([(np.cos(t) * .0556, 1.452, np.sin(t) * .0556), (np.cos(t) * .028, 1.461, np.sin(t) * .028), (0, 1.463, 0)], .0016, 6, 8) for t in turns(3)], lathe([(.0070, 1.455), (.0070, 1.466), (0, 1.468)], 14, .0008))
        grip = join(*[lathe([(.0405, y - .006), (.0428, y - .006), (.0428, y + .006), (.0405, y + .006)], 36, .0004, 1) for y in (1.185, 1.215)], *[box((.050, .012, .010), .002, 2) for _ in ()], *[tube([(-.034, y, -.012), (-.056, y, -.045), (-.060, y, -.072)], .0050, 8, 8) for y in (1.185, 1.322)], tube([(-.0360, 1.292, .049), (-.030, 1.290, .040), (-.024, 1.288, .026)], .0042, 8, 6), tube([(-.0340, 1.350, .049), (-.034, 1.330, .040), (-.026, 1.306, .030)], .0036, 8, 6))
        blades = join(wheel(17, .012, .0500, 1.352, .017, .0009, .75, [(.0150, 1.336), (.0150, 1.360), (.0080, 1.366), (.0080, 1.392), (.0130, 1.398), (.0130, 1.420), (.0090, 1.436), (0, 1.446)]), wheel(13, .012, .0505, 1.411, .022, .0010, .60, [(.0110, 1.402), (.0110, 1.418), (0, 1.419)]))
        out += [('core', 'core', put(core), 'pack'), ('cage', 'steel', put(join(cage, grip)), 'pack'), ('wheel', 'core', put(blades), 'wheelR')]; o, i = jet(.82, .0290); out += [('pipeC', 'titanium', tail(ax, [.0330, .0320, .0325], .0325, .0315, 1.126, weld=.0012), 'pack')]
    return out + [('jet', 'titanium', move(o, None, N), 'nozzleR'), ('jetIn', 'steel', move(i, None, N), 'nozzleR')]


def collect(kind):
    P = []
    for n, mat, p, joint in machine(kind):
        for s in (1, -1):
            q = p if s > 0 else mirror(p)
            if s < 0 and n == 'turbineCase' and getattr(q, 'uv', None) is not None: q.uv = q.uv * [-1, 1] + [1, 0]      # the plate stays readable
            W = np.zeros((len(q[0]), len(JOINTS) + 3)); W[:, len(JOINTS):] = second(kind, n, mat, q[0]); W[:, JOINTS.index(joint if s > 0 else joint.replace('R', 'L'))] = 1; P.append((f'{n}{s}', mat, q[0], q[1], W, getattr(q, 'uv', None), ()))
    return P


if __name__ == '__main__':
    t0 = time.time(); at = [np.array(fg.CARRIED[j]) if j in fg.CARRIED else None for j in JOINTS]; shown = []
    for k in range(3):
        rest = [at[0], at[1], at[2], np.array([-AX[k], 1.39, TZ]), np.array([AX[k], 1.39, TZ])]; bones = [(j, None if i == 0 else 0, r - (0 if i == 0 else rest[0]), (np.eye(3), r)) for i, (j, r) in enumerate(zip(JOINTS, rest))]; m = build.assemble(collect(k)); assert list(m) == ['metal'], list(m); m = {'engine': m['metal']}; e = m['engine']; e['tint2'] = e['W'][:, len(JOINTS):]; e['W'] = e['W'][:, :len(JOINTS)]; f = os.path.join(look.OUT, f'work/engine{k}_full.glb'); build.write(f, None, None, m, bones); print(k, len(m['engine']['t']), 'triangles'); shown.append(m['engine'])
    if '--look' in sys.argv:
        g = fg.build(); shown = [dict(m, x=m['x'] + [(k - 1) * .75 - .02, 0, 0]) for k, m in enumerate(shown)]; shown += [dict(m, x=m['x'] + [0, -.62, 0], tint=m['tint2']) for m in shown]; Q = [(np.concatenate([m['x'] for k, m in enumerate(shown)]), np.concatenate([m['t'] + o for m, o in zip(shown, np.cumsum([0] + [len(m['x']) for m in shown]))]), np.concatenate([build.sampled('metal', m) for m in shown]), .4, np.concatenate([m['n'] for m in shown]))]
        rest = parts.pack(g); x = [p for p in rest if p[0] in ('tank', 'cap', 'bands', 'frame', 'fuel', 'nuts', 'gauge')]
        for p in x: tint = np.array(build.MESH[p[1]][1]) * (.45 if p[0] != 'tank' else np.array([.10, .13, .11])); Q += [(p[2][0] + [(k - 1) * .75 - .02, -.62 * r, 0], p[2][1], tint, .4, look.normals(*p[2][:2])) for k in range(3) for r in range(2)]
        look.sheet(Q, 'work/engines.png', target=(0, .93, .25), mm=50, size=(1400, 860), views=((0, 1.3, 3.4),), sun=(-.5, .7, .5), radius=1.5)
    print(f'{time.time() - t0:.0f} s')
