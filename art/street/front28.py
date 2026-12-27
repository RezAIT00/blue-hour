"""28-30 Greene Street, measured from the 2021 and 2025 photographs (art/street/SURVEY.md). 15.0 m wide, six bays of 2.4 m, the middle a step forward.
u from the south edge, y above the middle of the road, o from the building line towards the road. Owner: O3."""
import numpy as np
from patches import Patches

W, FOOT, STOOP = 15.0, 0.1284, 0.9
FLOORS = [FOOT, 5.73, 10.53, 14.83, 18.93, 22.83]
BLUE, SASH, SLATE, BLACK, WOOD = 0x8c97a1, 0x56626d, 0x59616a, 0x26282b, 0x3b3026
PITCH = 2.4; COLS = [W / 2 + (i - 2) * PITCH for i in range(5)]           # five free columns
EDGE = [0.3] + COLS + [W - 0.3]                                             # pilasters at the ends
STEP = 0.13                                                                 # the middle stands this much forward
P0, P1 = COLS[1] - 0.36, COLS[3] + 0.36

def plan(o, wall=-0.35, ends=0.0):
    """Line of a moulding along the front with the step in the middle and returns at the ends."""
    return [(ends, wall), (ends, o), (P0, o), (P0, o + STEP), (P1, o + STEP), (P1, o), (W - ends, o), (W - ends, wall)]
def ahead(u): return STEP if P0 < u < P1 else 0.0

BELT = [(0, 0), (0.025, 0.012), (0.025, 0.05), (0.04, 0.058), (0.052, 0.085), (0.075, 0.115), (0.085, 0.12), (0.085, 0.14), (0.24, 0.15), (0.245, 0.155), (0.25, 0.235), (0.262, 0.24), (0.27, 0.262), (0.292, 0.295), (0.318, 0.312), (0.325, 0.318), (0.325, 0.34), (0.05, 0.375)]
MAIN = [(0, 0), (0.03, 0.02), (0.03, 0.07), (0.06, 0.12), (0.10, 0.15), (0.11, 0.155), (0.11, 0.20), (0.56, 0.215), (0.565, 0.22), (0.57, 0.36), (0.585, 0.366), (0.60, 0.40), (0.64, 0.455), (0.69, 0.485), (0.705, 0.49), (0.705, 0.53), (0.1, 0.60)]
SCROLL = [(0.03, 0.0), (0.075, 0.012), (0.105, 0.05), (0.10, 0.10), (0.075, 0.15), (0.08, 0.22), (0.12, 0.33), (0.20, 0.44), (0.29, 0.52), (0.345, 0.60), (0.355, 0.68), (0.33, 0.74), (0.33, 0.80)]
def scaled(line, o, y, so, sy): return [(o + a * so, y + b * sy) for a, b in line]

def head(u0, u1, y0, y1, r, n):
    """Opening with rounded upper corners, as a line up, over and down."""
    a = np.linspace(0, np.pi / 2, n + 1)
    left = [(u0 + r - r * np.cos(t), y1 - r + r * np.sin(t)) for t in a]; right = [(u1 - r + r * np.sin(t), y1 - r + r * np.cos(t)) for t in a]
    return [(u0, y0)] + left + right + [(u1, y0)]

def window(k, u0, u1, y0, y1, r, back, floor, seed, shop=False, iron=BLUE, sash=SASH, wood='sash'):
    """Iron surround with a round-cornered head, wooden sashes, glass. `back` is the plane of the surround."""
    n = k.arc if k.lod == 2 else 2; line = head(u0, u1, y0, y1, r, n)
    k.paint('iron', iron)
    if k.lod == 2: k.trim(line, [(0, back - 0.22), (0, back - 0.012), (0.004, back - 0.003), (0.012, back), (0.03, back), (0.036, back + 0.012), (0.05, back + 0.022), (0.066, back + 0.018), (0.074, back + 0.004), (0.09, back)])
    else: k.trim(line, [(0, back - 0.22), (0, back), (0.09, back)])
    # sash: outer frame, two sashes one before the other, a middle bar
    k.paint(wood, sash); s = back - 0.10; t = 0.055
    k.trim(line, [(-t, s - 0.05), (-t, s - 0.004), (-t + 0.004, s), (0.0, s)] if k.lod == 2 else [(-t, s - 0.05), (-t, s), (0, s)])
    m = (y0 + y1) / 2 if not shop else y1 - 0.95
    a, b = u0 + t, u1 - t
    if k.lod:
        k.block(a, b, y0, y0 + 0.09, s - 0.08, s - 0.012, 0.004); k.block(a, b, m - 0.028, m + 0.028, s - 0.08, s - 0.004, 0.005)
        for q0, q1, ya, yb, z in [(a, a + 0.045, y0 + 0.09, m, s - 0.045), (b - 0.045, b, y0 + 0.09, m, s - 0.045), (a, a + 0.045, m, y1, s - 0.02), (b - 0.045, b, m, y1, s - 0.02)]: k.block(q0, q1, ya, yb, s - 0.09, z, 0.004, top=False, bottom=False)
        k.trim([(u, y) for u, y in head(a, b, m, y1 - t, max(0.02, r - t), n)], [(-0.045, s - 0.09), (-0.045, s - 0.02), (0.004, s - 0.02)])
    pane = lambda y2, y3, z: k.face(a, b, y2, y3, z)
    k.paint('glass', 0xffffff, density=2); pane(y0 + 0.05, m, s - 0.066); pane(m, y1 - 0.02, s - 0.05)

def storey(k, i):
    """Second to fifth storey: free Corinthian columns before panelled piers, arched heads, a belt cornice above."""
    y0, y1 = FLOORS[i], FLOORS[i + 1]; tall = y1 - y0; first = i == 1; rich = i < 4
    foot = y0 + (0.16 if not first else 0.24); belt = y1 - 0.335 if i < 4 else y1 - 0.10; beam = belt - 0.36; cap = 0.50 if i < 3 else 0.46
    k.paint('iron', BLUE)
    # base course: on the first belt pedestals with square panels, above only plinths
    if first:
        k.sweep(plan(0.06), [(0.05, y0 - 0.40), (0.05, y0 - 0.34), (0.02, y0 - 0.31), (0, y0 - 0.30), (0, foot - 0.06), (0.035, foot - 0.045), (0.05, foot - 0.02), (0.05, foot), (-0.35, foot + 0.004)])
    else: k.sweep(plan(0.02), [(0, y0), (0, foot - 0.012), (-0.012, foot), (-0.36, foot + 0.004)])
    for j, u in enumerate(COLS):
        o = 0.0 + ahead(u); r = 0.158 if i < 3 else 0.148
        if first: k.block(u - 0.27, u + 0.27, y0 - 0.34, foot + 0.004, o - 0.2, o + 0.27, 0.008); k.panel(u - 0.2, u + 0.2, y0 - 0.29, foot - 0.07, o + 0.2715, 0.03, 0.018)
        base = foot + 0.0
        k.block(u - 0.235, u + 0.235, base, base + 0.085, o - 0.235, o + 0.235, 0.006, bottom=False, back=True)
        top = beam - cap; s = base + 0.085; ring = s + (top - s) * 0.335
        torus = [(r * 1.42, s), (r * 1.48, s + 0.02), (r * 1.48, s + 0.04), (r * 1.40, s + 0.06), (r * 1.22, s + 0.066), (r * 1.17, s + 0.085), (r * 1.22, s + 0.1), (r * 1.31, s + 0.106), (r * 1.34, s + 0.125), (r * 1.29, s + 0.143), (r * 1.1, s + 0.15), (r * 1.04, s + 0.17)]
        k.lathe(u, o, torus if k.lod == 2 else [(r * 1.45, s), (r * 1.4, s + 0.1), (r * 1.05, s + 0.17)], 24)
        k.lathe(u, o, [(r * 1.04, s + 0.17), (r * 1.03, ring - 0.05)], 24, flutes=20 if k.lod == 2 else 0, deep=0.012)
        k.lathe(u, o, [(r * 1.03, ring - 0.05), (r * 1.10, ring - 0.045), (r * 1.17, ring - 0.025), (r * 1.19, ring), (r * 1.17, ring + 0.025), (r * 1.08, ring + 0.045), (r * 0.99, ring + 0.05)], 24)
        if k.lod == 2 and i < 3:   # beads round the ring
            for q in range(18):
                a = -np.pi * 0.72 + q * 1.44 * np.pi / 17; k.lathe(u + r * 1.2 * np.sin(a), o + r * 1.2 * np.cos(a), [(0.001, ring - 0.02), (0.014, ring - 0.013), (0.019, ring), (0.014, ring + 0.013), (0.001, ring + 0.02)], 6)
        h = top - ring; k.lathe(u, o, [(r * 0.99, ring + 0.05), (r * 0.985, ring + h * 0.4), (r * 0.94, ring + h * 0.75), (r * 0.875, top)], 24)
        k.capital(u, top, beam, o, r * 0.875, rich=2 if i == 1 else 1)
    # panelled piers behind the columns, with their own small capitals; end pilasters
    for j, u in enumerate(EDGE):
        end = j in (0, 6); half = 0.235 if not end else 0.27; f = -0.36 + ahead(u) if not end else 0.03
        a, b = (u - half, u + half) if not end else ((0.02, 0.56) if j == 0 else (W - 0.56, W - 0.02)); wall = f - 0.2
        spring = beam - 0.62
        k.paint('iron', BLUE); k.block(a, b, foot, beam, wall if not end else -0.62, f, 0.006, top=False, bottom=False)
        k.block(a - 0.03, b + 0.03, foot, foot + 0.2, wall, f + 0.035, 0.008, bottom=False)
        k.panel(a + 0.05, b - 0.05, foot + 0.26, foot + (spring - foot) * 0.33, f + 0.001, 0.025, 0.02); k.panel(a + 0.05, b - 0.05, foot + (spring - foot) * 0.33 + 0.12, spring - 0.12, f + 0.001, 0.025, 0.02)
        for yb, dy, z in [(foot + (spring - foot) * 0.33 + 0.02, 0.07, 0.045), (spring - 0.05, 0.05, 0.03), (spring + 0.06, 0.14, 0.06)]: k.block(a - z * 0.7, b + z * 0.7, yb, yb + dy, wall, f + z, 0.012)
        if end:   # a scroll plate high on the end pier, a bracket under the belt
            c = (a + b) / 2; k.console(c, 0.3, scaled(SCROLL, f, belt - 0.62, 0.9, 1.05), f - 0.02)
            if k.lod == 2: k.lathe(c, f - 0.03, [(0.02, spring - 0.5), (0.07, spring - 0.46), (0.085, spring - 0.38), (0.07, spring - 0.3), (0.02, spring - 0.26)], 12, half=True)
    # window heads and sashes
    for j in range(6):
        l, r_ = EDGE[j], EDGE[j + 1]; a = (l + 0.235) if j else 0.56; b = (r_ - 0.235) if j < 5 else W - 0.56; f = max(ahead(l), ahead(r_)) * (ahead(l) == ahead(r_)); back = -0.42 + f
        u0, u1, yb, yt = a + 0.09, b - 0.09, foot + 0.12, beam - 0.06
        k.paint('iron', BLUE); k.block(a, b, foot, yb, back - 0.3, back + 0.12, 0.008)
        # plate round the head up to the beam
        n = 8 if k.lod == 2 else 2; line = np.array(head(u0 - 0.09, u1 + 0.09, yb, yt + 0.09, 0.42, n)); outer = line.copy(); mid = len(line) // 2
        for q in range(1, len(line) - 1): outer[q] = [a if q < mid else b, line[q, 1]] if abs(line[q, 1] - (yt + 0.09)) > 0.13 else [line[q, 0], beam]
        k.patch(np.stack([np.c_[line, np.full(len(line), back)], np.c_[outer, np.full(len(line), back)]]))
        window(k, u0, u1, yb, yt, 0.36, back, i, j)
        if k.lod == 2: k.paint('iron', BLUE).console((u0 + u1) / 2, 0.15, [(back + 0.012, yt - 0.035), (back + 0.034, yt - 0.03), (back + 0.05, yt - 0.012), (back + 0.05, yt + 0.012), (back + 0.04, yt + 0.03), (back + 0.046, yt + 0.05), (back + 0.07, yt + 0.057)], back - 0.05)
    # beam on the columns, frieze, belt
    k.paint('iron', BLUE)
    k.sweep(plan(0.13), [(-0.75, beam), (-0.012, beam), (-0.003, beam + 0.003), (0, beam + 0.012), (0, beam + 0.10), (0.012, beam + 0.106), (0.012, beam + 0.2), (0.03, beam + 0.215), (0.035, beam + 0.235), (0.0, beam + 0.245), (0.0, belt)])
    if i < 4: k.sweep(plan(0.13), [(a, belt + b) for a, b in (BELT if k.lod == 2 else BELT[::4] + [BELT[-1]])]); k.sweep(plan(0.18), [(0, y1 + 0.04), (0, y1 + 0.05), (-0.4, y1 + 0.052)])

def top_cornice(k):
    y = FLOORS[5]; k.paint('iron', BLUE)
    k.sweep(plan(0.13), [(0, y - 0.10), (0, y - 0.02), (0.04, y), (0.04, y + 0.03)]); k.sweep(plan(0.13), [(a, y + 0.03 + b * 0.92) for a, b in (MAIN if k.lod == 2 else MAIN[::4] + [MAIN[-1]])])
    n = 34 if k.lod else 0
    for q in range(n):
        u = 0.22 + q * (W - 0.44) / (n - 1); o = 0.13 + ahead(u); k.console(u, 0.13, scaled([(0.02, 0), (0.12, 0.012), (0.17, 0.05), (0.24, 0.06), (0.34, 0.085), (0.42, 0.13), (0.44, 0.17), (0.44, 0.2)], o, y - 0.02, 1.0, 1.0), o - 0.02)

def roof(k):
    """Slated roof storey, a great dormer in the middle under a gable, one at each side."""
    y = FLOORS[5] + 0.58; high = 4.3
    k.paint('slate', SLATE)
    line = [(-0.32, 0), (-0.55, high * 0.25), (-0.78, high * 0.5), (-1.02, high * 0.75), (-1.25, high)]
    k.patch([[(0.05, y + b, a), (W - 0.05, y + b, a)] for a, b in line])
    for u, s in [(0.05, 1), (W - 0.05, -1)]:
        k.patch([[(u, y + b, -4.0), (u, y + b, a)][::s] for a, b in line])
    k.quad((0.05, y + high, -1.25), (W - 0.05, y + high, -1.25), (W - 0.05, y + high + 0.15, -9), (0.05, y + high + 0.15, -9))
    k.paint('iron', BLUE); k.sweep([(0.05, -4), (0.05, -1.25), (W - 0.05, -1.25), (W - 0.05, -4)], [(a * 0.7, y + high - 0.25 + b) for a, b in (BELT if k.lod == 2 else BELT[::5] + [BELT[-1]])])
    for c, half, tall, gable in [(W / 2, 1.95, 4.0, 1.25), (W / 2 - 5.1, 0.95, 3.3, 0.7), (W / 2 + 5.1, 0.95, 3.3, 0.7)]:
        o = 0.12 if half > 1 else 0.02; yt = y + tall; k.paint('iron', BLUE)
        k.block(c - half - 0.12, c + half + 0.12, y - 0.02, y + 0.5, -1.2, o + 0.05, 0.01)
        columns = [c - half + 0.22, c + half - 0.22] + ([c - 0.95, c + 0.95] if half > 1 else [])
        for u in columns:
            k.block(u - 0.2, u + 0.2, y + 0.5, yt, -1.6, o - 0.2, 0.008, bottom=False); r = 0.11
            k.lathe(u, o - 0.08, [(r * 1.4, y + 0.5), (r * 1.4, y + 0.6), (r, y + 0.66), (r, y + 1.5), (r * 1.2, y + 1.53), (r * 1.2, y + 1.58), (r * 0.98, y + 1.62), (r * 0.88, yt - 0.42)], 16); k.capital(u, yt - 0.42, yt, o - 0.08, r * 0.9)
        k.sweep([(c - half, -1.6), (c - half, o), (c + half, o), (c + half, -1.6)], [(-0.3, yt), (0, yt + 0.004), (0, yt + 0.25)] + [(a * 0.75, yt + 0.25 + b * 0.8) for a, b in BELT])
        yg, w = yt + 0.55, half + 0.24
        for s in (-1, 1):   # raking mouldings of the gable
            line = [(c - w, yg), (c, yg + gable)] if s < 0 else [(c, yg + gable), (c + w, yg)]
            k.trim(line, [(-0.02, o - 0.05), (-0.02, o + 0.12), (0.05, o + 0.14), (0.06, o + 0.22), (0.14, o + 0.24), (0.2, o + 0.3), (0.22, o + 0.3), (0.22, -1.8)])
        k.patch([[(c - w, yg, o), (c + w, yg, o)], [(c - 0.01, yg + gable, o), (c + 0.01, yg + gable, o)]])
        for u in ((c,) if half < 1 else (c - w + 0.1, c + w - 0.1, c)):
            t = yg + (gable + 0.2 if u == c else 0.1); k.lathe(u, o - 0.05, [(0.1, t), (0.1, t + 0.12), (0.05, t + 0.18), (0.09, t + 0.32), (0.05, t + 0.46), (0.02, t + 0.7), (0.002, t + 0.85)], 12)
        for u0, u1, r in ([(c - 0.72, c + 0.72, 0.7), (c - half + 0.45, c - 1.18, 0.12), (c + 1.18, c + half - 0.45, 0.12)] if half > 1 else [(c - half + 0.46, c + half - 0.46, 0.45)]):
            yb, y1 = y + 0.62, yt - 0.2; n = 8 if k.lod == 2 else 2; r = min(r, (u1 - u0) / 2 - 0.01); f = o - 0.32
            line = np.array(head(u0 - 0.09, u1 + 0.09, yb, y1 + 0.09, r + 0.05, n)); outer = line.copy()
            for q in range(1, len(line) - 1): outer[q] = [line[q, 0], yt]
            k.paint('iron', BLUE).patch(np.stack([np.c_[line, np.full(len(line), f)], np.c_[outer, np.full(len(line), f)]]))
            window(k, u0, u1, yb, y1, r, f, 5, 0)
        k.paint('slate', SLATE)
        for s in (-1, 1): k.quad(*([(c - half, y, -3.4), (c - half, y, o - 0.4), (c - half, yt, o - 0.4), (c - half, yt, -3.4)] if s < 0 else [(c + half, y, o - 0.4), (c + half, y, -3.4), (c + half, yt, -3.4), (c + half, yt, o - 0.4)]))
        k.quad((c - w, yg + 0.1, -4), (c - w, yg + 0.1, o), (c, yg + gable + 0.1, o), (c, yg + gable + 0.1, -4)); k.quad((c, yg + gable + 0.1, o), (c + w, yg + 0.1, o), (c + w, yg + 0.1, -4), (c, yg + gable + 0.1, -4))

def ground_floor(k):
    """Shop: tall Corinthian columns on the platform, glass set back behind them, doors in two bays."""
    y0 = FOOT + STOOP; y1 = FLOORS[1] - 0.40; belt = y1 - 0.38; beam = belt - 0.42; cap = 0.62; r = 0.185
    k.paint('iron', BLUE)
    k.block(0.02, W - 0.02, -0.12, y0, -0.9, 0.1, 0.01, bottom=False)
    for j, u in enumerate(COLS):
        o = -0.08 + ahead(u); k.block(u - 0.29, u + 0.29, y0, y0 + 0.62, o - 0.29, o + 0.29, 0.008, bottom=False, back=True); k.panel(u - 0.22, u + 0.22, y0 + 0.1, y0 + 0.5, o + 0.2915, 0.035, 0.02)
        k.block(u - 0.32, u + 0.32, y0 + 0.56, y0 + 0.64, o - 0.32, o + 0.32, 0.014); s = y0 + 0.64; top = beam - cap; ring = s + (top - s) * 0.3
        k.lathe(u, o, [(r * 1.42, s), (r * 1.48, s + 0.02), (r * 1.48, s + 0.05), (r * 1.38, s + 0.07), (r * 1.18, s + 0.08), (r * 1.15, s + 0.1), (r * 1.3, s + 0.12), (r * 1.33, s + 0.145), (r * 1.25, s + 0.17), (r * 1.05, s + 0.19)], 28)
        k.lathe(u, o, [(r * 1.04, s + 0.19), (r * 1.03, ring - 0.05)], 28, flutes=22 if k.lod == 2 else 0, deep=0.013)
        k.lathe(u, o, [(r * 1.03, ring - 0.05), (r * 1.12, ring - 0.04), (r * 1.19, ring - 0.015), (r * 1.19, ring + 0.015), (r * 1.1, ring + 0.04), (r, ring + 0.05)], 28)
        h = top - ring; k.lathe(u, o, [(r, ring + 0.05), (r * 0.995, ring + h * 0.35), (r * 0.95, ring + h * 0.7), (r * 0.88, top)], 28); k.capital(u, top, beam, o, r * 0.88, rich=2)
    for j in (0, 6):
        a, b = (0.02, 0.6) if j == 0 else (W - 0.6, W - 0.02); f = 0.06
        k.paint('iron', BLUE).block(a, b, y0, beam, -0.9, f, 0.008, top=False, bottom=False); k.block(a - 0.0, b + 0.0, y0, y0 + 0.6, -0.9, f + 0.05, 0.01, bottom=False)
        for q in range(3): ya = y0 + 0.72 + q * 1.02; k.panel(a + 0.07, b - 0.07, ya, ya + 0.92, f + 0.0012, 0.03, 0.022)
        k.block(a - 0.0, b + 0.0, beam - 0.16, beam, -0.9, f + 0.06, 0.014); k.console((a + b) / 2, 0.36, scaled(SCROLL, f, belt - 0.72, 1.05, 1.25), f - 0.02)
    # shop windows
    back = -0.62; k.paint('sash', SASH)
    for j in range(6):
        a = (EDGE[j] + 0.12) if j else 0.6; b = (EDGE[j + 1] - 0.12) if j < 5 else W - 0.6; door = j in (1, 4); trans = beam - 1.05; low = y0 + (0.02 if door else 0.62)
        k.paint('sash', SASH)
        for u0, u1 in [(a, a + 0.09), (b - 0.09, b)]: k.block(u0, u1, y0, beam, back - 0.12, back, 0.006, top=False, bottom=False)
        k.block(a, b, trans - 0.06, trans + 0.06, back - 0.12, back + 0.015, 0.008); k.block(a, b, beam - 0.09, beam, back - 0.12, back, 0.006)
        if not door:
            k.block(a, b, y0, low, back - 0.12, back + 0.02, 0.008); k.panel(a + 0.12, b - 0.12, y0 + 0.08, low - 0.08, back + 0.0215, 0.04, 0.02); k.block(a, b, low - 0.02, low + 0.05, back - 0.12, back + 0.05, 0.01)
        else:
            m = (a + b) / 2
            for u0, u1 in [(a + 0.09, m - 0.004), (m + 0.004, b - 0.09)]:
                z = back - 0.03; k.block(u0, u0 + 0.1, y0 + 0.02, trans - 0.06, z - 0.05, z, 0.005); k.block(u1 - 0.1, u1, y0 + 0.02, trans - 0.06, z - 0.05, z, 0.005)
                k.block(u0 + 0.1, u1 - 0.1, y0 + 0.02, y0 + 0.75, z - 0.05, z - 0.004, 0.004); k.panel(u0 + 0.14, u1 - 0.14, y0 + 0.12, y0 + 0.66, z - 0.0025, 0.03, 0.016); k.block(u0 + 0.1, u1 - 0.1, trans - 0.18, trans - 0.06, z - 0.05, z, 0.005)
            k.paint('brass', 0xb08a4a).lathe(m - 0.055, back + 0.03, [(0.004, y0 + 0.95), (0.012, y0 + 0.96), (0.012, y0 + 1.3), (0.004, y0 + 1.31)], 10); k.lathe(m + 0.055, back + 0.03, [(0.004, y0 + 0.95), (0.012, y0 + 0.96), (0.012, y0 + 1.3), (0.004, y0 + 1.31)], 10)
        k.paint('glass', 0xffffff, density=2).face(a + 0.09, b - 0.09, low + (0.7 if door else 0.05), trans - 0.06, back - 0.06); k.face(a + 0.09, b - 0.09, trans + 0.06, beam - 0.09, back - 0.06)
    k.paint('iron', BLUE)
    k.sweep(plan(0.10), [(-1.1, beam), (-0.012, beam), (0, beam + 0.012), (0, beam + 0.12), (0.014, beam + 0.127), (0.014, beam + 0.24), (0.035, beam + 0.26), (0.04, beam + 0.285), (0, beam + 0.3), (0, belt)])
    k.sweep(plan(0.10), [(a * 1.2, belt + b) for a, b in (BELT if k.lod == 2 else BELT[::4] + [BELT[-1]])]); k.sweep(plan(0.12), [(0.06, y1 - 0.01), (0, y1 - 0.005), (0, y1 + 0.02)])
    n = 40 if k.lod == 2 else 0
    for q in range(n):
        u = 0.75 + q * (W - 1.5) / (n - 1); o = 0.10 + ahead(u); k.block(u - 0.05, u + 0.05, belt + 0.02, belt + 0.13, o - 0.02, o + 0.2, 0.006, top=False)

def platform(k):
    """Iron platform with chequered plates, steps, rails."""
    y = FOOT + STOOP; a, b, o1 = 0.25, W - 0.25, 1.17; k.paint('steel', BLACK)
    n = 5 if k.lod else 1
    for q in range(n): w = (b - a) / n; k.block(a + q * w + 0.003, a + (q + 1) * w - 0.003, y - 0.014, y, 0.1, o1, 0.002)
    k.block(a, b, y - 0.17, y - 0.016, o1 - 0.05, o1 - 0.012, 0.003); k.block(a, b, -0.02, y - 0.17, o1 - 0.16, o1 - 0.13, 0.0, top=False, bottom=False)
    for q in range(8 if k.lod else 0): u = a + 0.1 + q * (b - a - 0.2) / 7; k.block(u - 0.04, u + 0.04, 0.0, y - 0.016, o1 - 0.13, o1 - 0.05, 0.004, top=False)
    c = W / 2; m = 4
    for q in range(1, m + 1): ys = y - q * STOOP / (m + 1); k.block(c - 0.85, c + 0.85, ys - 0.03, ys, o1 - 0.02 + (q - 1) * 0.28, o1 + q * 0.28 + 0.02, 0.004)
    for s in (-1, 1): u = c + s * 0.87; k.patch([[(u - 0.02, y - 0.28 - q * 0.19 + dy, o1 + q * 0.29), (u + 0.02, y - 0.28 - q * 0.19 + dy, o1 + q * 0.29)][::1] for q, dy in [(4, 0.0), (4, 0.2), (0, 0.27)]]); k.quad(*[(u + s * 0.02, yy, oo) for yy, oo in ([(y - 0.28, o1), (y - 1.04, o1 + 1.16), (y - 0.84, o1 + 1.16), (y - 0.01, o1)] if s < 0 else [(y - 1.04, o1 + 1.16), (y - 0.28, o1), (y - 0.01, o1), (y - 0.84, o1 + 1.16)])])
    if not k.lod: return
    posts = [a + 0.04 + q * (c - 0.95 - a - 0.04) / 4 for q in range(5)] + [c + 0.95 + q * (b - 0.04 - c - 0.95) / 4 for q in range(5)]
    for u in posts: k.lathe(u, o1 - 0.05, [(0.02, y), (0.02, y + 0.93), (0.028, y + 0.94), (0.03, y + 0.97), (0.018, y + 1.0), (0.001, y + 1.005)], 10)
    for u0, u1 in [(posts[0], posts[4]), (posts[5], posts[9])]:
        for h, r in [(0.92, 0.021), (0.5, 0.013), (0.14, 0.013)]:
            t = np.linspace(-np.pi, np.pi, 9); k.patch(np.stack([np.stack([np.full(9, u), y + h + r * np.sin(t), o1 - 0.05 + r * np.cos(t)], 1) for u in (u1, u0)]))

def rooms(k):
    """Rooms behind the glass: plaster, boards, things to see, lamps. Returns the lamps."""
    lamps = []; low = [(FOOT + STOOP, FLOORS[1] - 0.25, -0.76, -11.0)] + [(FLOORS[i] + 0.1, FLOORS[i + 1] - 0.25, -0.72, -6.5) for i in range(1, 5)]
    for i, (y0, y1, near, far) in enumerate(low):
        split = [(0.3, W - 0.3)] if i == 0 else [(0.3, W / 2 - 0.05), (W / 2 + 0.05, W - 0.3)] if i % 2 else [(0.3, EDGE[2]), (EDGE[2] + 0.1, W - 0.3)]
        for part, (a, b) in enumerate(split):
            lit = i == 0 or (i * 5 + part * 3) % 4 == 1; k.paint('room', 0xe6dfd0 if i == 0 else [0xd8cbb0, 0xcfd2cf, 0xdac3a4][(i + part) % 3], density=12)
            k.cells((a, y0, far), (b, y0, far), (b, y1, far), (a, y1, far)); k.cells((a, y0, near), (a, y0, far), (a, y1, far), (a, y1, near)); k.cells((b, y0, far), (b, y0, near), (b, y1, near), (b, y1, far)); k.cells((a, y1, far), (b, y1, far), (b, y1, near), (a, y1, near))
            k.paint('room', 0x6b4a30, density=12).cells((a, y0, near), (b, y0, near), (b, y0, far), (a, y0, far)); mark = len(lamps)
            deep = near - far
            for q in range(2 if i == 0 else 1):
                for u in np.arange(a + 2.4, b - 1, 4.8 if i else 2.4 * 2): k.paint('room', 0xe0d8c8, density=12).lathe(u, near - deep * (0.35 + 0.35 * q), [(0.16, y0), (0.13, y0 + 0.1), (0.12, y1 - 0.4), (0.2, y1 - 0.1), (0.22, y1)], 12)
            if i == 0:
                k.paint('room', 0x4a3626, density=16)
                for q, (u, o, w, h, d) in enumerate([(2.2, -3.0, 1.8, 0.85, 0.8), (5.6, -4.2, 2.2, 0.9, 0.9), (9.8, -3.2, 1.6, 0.8, 0.8), (12.6, -4.4, 1.9, 0.95, 0.7), (7.6, -8.6, 4.2, 1.05, 0.7)]): k.block(u - w / 2, u + w / 2, y0, y0 + h, o - d / 2, o + d / 2, 0.01, bottom=False, back=True)
                for q in range(7):   # shelves on the back wall
                    k.block(0.6 + q * 2.0, 2.3 + q * 2.0, y0 + 0.4, y0 + 2.5, far, far + 0.32, 0.01)
                for q, (u, o, col) in enumerate([(2.0, -2.9, 0x8c3b2a), (2.6, -3.1, 0x2f5a58), (5.2, -4.1, 0xc7a13c), (6.0, -4.3, 0x31415c), (9.6, -3.1, 0x7d8f5b), (10.1, -3.3, 0xb8603a), (12.3, -4.4, 0xe0d6c0)]): k.paint('room', col, density=20).block(u - 0.16, u + 0.16, y0 + 0.8, y0 + 1.1 + 0.05 * (q % 3), o - 0.13, o + 0.13, 0.02, back=True)
                for u in np.arange(1.7, W - 1, 2.35):
                    for o in (-2.3, -5.2): lamps.append(dict(kind='shade', u=float(u), y=y1 - 1.15, o=o, r=0.17, nits=3000, kelvin=2850)); k.paint('steel', BLACK).block(u - 0.006, u + 0.006, y1 - 1.05, y1, o - 0.006, o + 0.006, 0, top=False, bottom=False)
            elif lit:
                c = (a + b) / 2; lamps.append(dict(kind='shade', u=float(c), y=y1 - 0.75, o=near - 2.4, r=0.24, nits=2600, kelvin=2700)); lamps.append(dict(kind='shade', u=float(a + 1.0), y=y0 + 1.5, o=near - 1.6, r=0.17, nits=2000, kelvin=2600))
                for w in np.arange(3): k.paint('room', [0x6a2f28, 0x2c4a4c, 0x8b7a4b][w], density=12).block(b - 1.4 - w * 1.1, b - 0.7 - w * 1.1, y0 + 1.3, y0 + 2.2, far, far + 0.05, 0.01)
            for l in lamps[mark:]: l.update(a=a, b=b, y0=y0, y1=y1)
    for l in lamps:
        k.paint('lamp', 0xffffff, density=2).lathe(l['u'], l['o'], [(0.001, l['y'] - 0.6 * l['r']), (l['r'] * 0.75, l['y'] - 0.5 * l['r']), (l['r'], l['y']), (l['r'] * 0.6, l['y'] + 0.6 * l['r']), (0.001, l['y'] + 0.7 * l['r'])], 16)
    return lamps

def light(p, n, lamps):
    """What the lamps of a room give each spot, 1 = 100 cd/m2 of a white wall. Until the bake has done it properly."""
    e = np.full(len(p), 0.035)
    for l in lamps:
        same = (p[:, 0] > l['a'] - 0.05) & (p[:, 0] < l['b'] + 0.05) & (p[:, 1] > l['y0'] - 0.1) & (p[:, 1] < l['y1'] + 0.05); d = np.array([l['u'], l['y'], l['o']]) - p; d2 = (d ** 2).sum(1) + 0.12
        e += same * (l['nits'] / 3000 * 1.25 * (l['r'] / 0.17) ** 1.2) * (np.maximum(0, (d * n).sum(1) / np.sqrt(d2)) * 0.8 + 0.13) / d2
    return np.minimum(e, 2.4)
def build(lod):
    k = Patches(lod); ground_floor(k)
    for i in range(1, 5): storey(k, i)
    top_cornice(k); roof(k); platform(k)
    lamps = rooms(k) if lod else []
    return k, lamps
if __name__ == '__main__':
    import time
    for lod in (2, 1, 0):
        t = time.time(); k, lamps = build(lod); tri = {}
        for s, P, *_ in k.items: tri[s] = tri.get(s, 0) + 2 * (P.shape[0] - 1) * (P.shape[1] - 1)
        scale = k.pack(lambda y: 60 if y < 5.7 else 30, 2048); print(lod, sum(tri.values()), tri, 'charts', len(k.items), 'scale %.2f' % scale, 'lamps', len(lamps), '%.1f s' % (time.time() - t))
