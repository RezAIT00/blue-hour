"""72-76 Greene Street, the great front of the second block, from the survey and the photographs of both sides: 22.7 m wide, ten bays, the middle two a step forward with four
Corinthian columns, corner piers of rusticated blocks, square piers between, a small gable over the entrance and a great one in the main cornice. Everything painted is one
stuff ('iron', the paint in the corners), so the house costs two draws. u from the south edge, y above the middle of the road, o from the building line to the road. Owner: O3."""
import numpy as np
from patches import Patches
from front28 import BELT, MAIN, SCROLL, scaled, head, window

W, FOOT, STOOP = 22.7, 0.1284, 0.3
FLOORS = [FOOT, 5.43, 9.83, 14.03, 18.03, 21.73]
CREAM, SASH, DOOR, STEEL, BRASS = 0xdccfa6, 0x8d8468, 0x2a2622, 0x26282b, 0x8a6a35
PIER, COLUMN, GAP, LIGHT = 0.5, 0.42, 0.9, 1.696
BAYS = []; x = PIER
for n in (1, 8, 1):
    for i in range(n): BAYS.append((x, x + LIGHT)); x += LIGHT + COLUMN
    x += GAP - COLUMN
C = (BAYS[4][1] + BAYS[5][0]) / 2                                                       # the middle, where the two houses meet
COLS = [BAYS[4][0] - 0.21, C - 0.265, C + 0.265, BAYS[5][1] + 0.21]                     # the free columns
PIERS = [BAYS[i][1] + 0.21 for i in (1, 2, 3, 5, 6, 7)]; PIERS = [u for u in PIERS if min(abs(u - COLS[0]), abs(u - COLS[3])) > 0.1]
QUOINS = [(0.0, PIER), (BAYS[0][1], BAYS[1][0]), (BAYS[8][1], BAYS[9][0]), (W - PIER, W)]
STEP = 0.16; P0, P1 = COLS[0] - 0.3, COLS[3] + 0.3
DOORS = (0, 7); HALF = P1 - C

def ahead(u): return STEP if P0 < u < P1 else 0.0
def plan(o, wall=-0.35, ends=0.0): return [(ends, wall), (ends, o), (P0, o), (P0, o + STEP), (P1, o + STEP), (P1, o), (W - ends, o), (W - ends, wall)]
def thin(k, line, n=4): return line if k.lod == 2 else line[::n] + [line[-1]]

def field(k, u0, u1, y0, y1, o, w=0.035, high=0.014):
    """A flat field in a raised, rounded frame: sunk into a pier it would lie behind the pier's own face."""
    if k.lod < 2 or min(u1 - u0, y1 - y0) < 3 * w: return
    a = [(u0, y0), (u0, y1), (u1, y1), (u1, y0), (u0, y0)]; line = [(0, 0), (0.004, high * 0.75), (0.012, high), (w * 0.55, high), (w * 0.7, high * 0.45), (w, 0)]
    k.patch([[(u + (q if u == u0 else -q), y + (q if y == y0 else -q), o + z) for u, y in a] for q, z in line][::-1])

def column(k, u, o, foot, top, beam, r, rich, plinth=0.085):
    """Square plinth, turned base, a fluted third, a ring with beads, a smooth shaft that swells, a capital."""
    k.block(u - r * 1.5, u + r * 1.5, foot, foot + plinth, o - r * 1.5, o + r * 1.5, 0.006, bottom=False, back=True); s = foot + plinth; ring = s + (top - s) * 0.33
    base = [(1.42, 0), (1.48, 0.02), (1.48, 0.04), (1.40, 0.06), (1.22, 0.066), (1.17, 0.085), (1.22, 0.1), (1.31, 0.106), (1.34, 0.125), (1.29, 0.143), (1.1, 0.15), (1.04, 0.17)]
    k.lathe(u, o, [(r * a, s + b) for a, b in (base if k.lod == 2 else [(1.45, 0), (1.4, 0.1), (1.05, 0.17)])], 24)
    k.lathe(u, o, [(r * 1.04, s + 0.17), (r * 1.03, ring - 0.05)], 24, flutes=int(20 if k.turn > 0.8 else 14) if k.lod == 2 else 0, deep=0.012)
    k.lathe(u, o, [(r * a, ring + b) for a, b in [(1.03, -0.05), (1.10, -0.045), (1.17, -0.025), (1.19, 0), (1.17, 0.025), (1.08, 0.045), (0.99, 0.05)]], 24)
    if k.lod == 2 and k.turn > 0.8:
        for q in range(14):
            a = -np.pi * 0.7 + q * 1.4 * np.pi / 13; k.lathe(u + r * 1.2 * np.sin(a), o + r * 1.2 * np.cos(a), [(0.001, ring - 0.02), (0.016, ring - 0.01), (0.016, ring + 0.01), (0.001, ring + 0.02)], 5)
    h = top - ring; k.lathe(u, o, [(r * 0.99, ring + 0.05), (r * 0.985, ring + h * 0.4), (r * 0.94, ring + h * 0.75), (r * 0.875, top)], 24)
    k.capital(u, top, beam, o, r * 0.875, rich=rich)

def quoins(k, a, b, y0, y1, o, wall):
    """A pier of long and short blocks with open joints."""
    k.block(a, b, y0, y1, wall, o, 0, top=False, bottom=False)
    if not k.lod: return
    n = max(3, round((y1 - y0) / 0.46)); h = (y1 - y0) / n
    for q in range(n): e = 0.0 if q % 2 else 0.045; k.block(a + e if a > 0 else 0.0, b - e if b < W else W, y0 + q * h + 0.028, y0 + (q + 1) * h - 0.028, wall, o + 0.055, 0.018)

def pier(k, u, half, foot, beam, f, wall, tall):
    """Square pier: plinth, two sunken fields, a band, a small capital."""
    k.block(u - half, u + half, foot, beam, wall, f, 0.006, top=False, bottom=False); k.block(u - half - 0.03, u + half + 0.03, foot, foot + 0.2, wall, f + 0.035, 0.008, bottom=False); spring = beam - tall; m = foot + (spring - foot) * 0.33
    field(k, u - half + 0.05, u + half - 0.05, foot + 0.26, m - 0.03, f); field(k, u - half + 0.05, u + half - 0.05, m + 0.13, spring - 0.1, f)
    for y, dy, z in [(m + 0.02, 0.07, 0.045), (spring - 0.05, 0.05, 0.03), (spring + 0.07, 0.05, 0.035), (spring + 0.12, 0.09, 0.065)]: k.block(u - half - z * 0.7, u + half + z * 0.7, y, y + dy, wall, f + z, 0.012)

def gable(k, half, y, rise, o, back, big):
    """Raking mouldings over a flat field, `half` to each side of the middle."""
    for line in ([(C - half, y), (C, y + rise), (C + half, y)],):
        prof = [(-0.02, o - 0.06), (-0.02, o + 0.03), (0.03, o + 0.04), (0.04, o + 0.14), (0.10, o + 0.16), (0.12, o + 0.3), (0.15, o + 0.33), (0.2, o + 0.42), (0.24, o + 0.43), (0.24, back)] if big else [(-0.01, o - 0.03), (-0.01, o + 0.02), (0.03, o + 0.03), (0.04, o + 0.10), (0.08, o + 0.12), (0.1, o + 0.16), (0.13, o + 0.17), (0.13, back)]
        k.trim(line, prof if k.lod else [prof[0], prof[3], prof[-2], prof[-1]])
    k.patch([[(C - half, y, o), (C + half, y, o)], [(C - 0.01, y + rise, o), (C + 0.01, y + rise, o)]])

def storey(k, i):
    y0, y1 = FLOORS[i], FLOORS[i + 1]; first = i == 1; foot = y0 + (0.42 if first else 0.17); belt = y1 - 0.335 if i < 4 else y1 - 0.10; beam = belt - 0.31; cap = 0.47; r = 0.152 if i < 3 else 0.143; k.arc, k.turn = [(8, 1.0), (7, 0.85), (5, 0.6), (4, 0.5)][i - 1]
    k.paint('iron', CREAM)
    if first:   # a course of pedestals and fields with a lozenge on the belt
        k.sweep(plan(0.05), [(0.05, y0 - 0.02), (0.05, y0 + 0.05), (0.01, y0 + 0.07), (0, y0 + 0.08), (0, foot - 0.07), (0.035, foot - 0.05), (0.05, foot - 0.02), (0.05, foot), (-0.35, foot + 0.004)])
        for u in COLS[:1] + COLS[3:]: k.block(u - 0.27, u + 0.27, y0 + 0.0, foot + 0.004, 0, STEP + 0.29, 0.008); field(k, u - 0.2, u + 0.2, y0 + 0.09, foot - 0.06, STEP + 0.29)
        k.block(COLS[1] - 0.26, COLS[2] + 0.26, y0, foot + 0.004, 0, STEP + 0.29, 0.008)
        for a, b in ([BAYS[j] for j in range(10) if j not in (4, 5)] if k.lod else []):
            u, y = (a + b) / 2, (y0 + foot) / 2; ring = lambda t, o: [(u - 0.3 * t, y, o), (u, y + 0.11 * t, o), (u + 0.3 * t, y, o), (u, y - 0.11 * t, o), (u - 0.3 * t, y, o)]; k.patch([ring(0.02, 0.075), ring(0.6, 0.06), ring(0.72, 0.085), ring(0.9, 0.085), ring(1, 0.05)])
    else: k.sweep(plan(0.02), [(0, y0), (0, foot - 0.012), (-0.012, foot), (-0.36, foot + 0.004)])
    for u in COLS: column(k, u, STEP + 0.02, foot, beam - cap, beam, r, 1)
    for a, b in QUOINS: k.paint('iron', CREAM); quoins(k, a, b, foot, beam, 0.02, -0.62)
    for u in PIERS: pier(k, u, 0.21, foot, beam, 0.0, -0.62, 0.36)
    for u in COLS[:1] + [C] + COLS[3:]: pier(k, u, 0.21, foot, beam, -0.24, -0.62, 0.36)
    for j, (a, b) in enumerate(BAYS):
        back = -0.36; u0, u1, yb, yt = a + 0.07, b - 0.07, foot + 0.12, beam - 0.06
        k.paint('iron', CREAM); k.block(a, b, foot, yb, back - 0.26, back + 0.12, 0.008)
        n = k.arc if k.lod == 2 else 2; line = np.array(head(u0 - 0.09, u1 + 0.09, yb, yt + 0.09, 0.44, n)); outer = line.copy(); mid = len(line) // 2
        for q in range(1, len(line) - 1): outer[q] = [a - 0.02 if q < mid else b + 0.02, line[q, 1]] if abs(line[q, 1] - (yt + 0.09)) > 0.13 else [line[q, 0], beam]
        k.patch(np.stack([np.c_[line, np.full(len(line), back)], np.c_[outer, np.full(len(line), back)]]))
        window(k, u0, u1, yb, yt, 0.38, back, i, j, iron=CREAM, sash=SASH, wood='iron')
    k.paint('iron', CREAM)
    k.sweep(plan(0.12), [(-0.72, beam), (-0.012, beam), (-0.003, beam + 0.003), (0, beam + 0.012), (0, beam + 0.09), (0.012, beam + 0.096), (0.012, beam + 0.18), (0.035, beam + 0.2), (0.0, beam + 0.21), (0.0, belt)])
    if i < 4: k.sweep(plan(0.12), [(a, belt + b) for a, b in thin(k, BELT)]); k.sweep(plan(0.17), [(0, y1 + 0.02), (0, y1 + 0.03), (-0.4, y1 + 0.032)])

def crown(k):
    """Main cornice on scroll brackets, the great gable with brackets of its own that climb with it."""
    y = FLOORS[5]; k.paint('iron', CREAM); top = y + 0.03 + 0.60 * 0.92
    k.sweep(plan(0.12), [(0, y - 0.10), (0, y - 0.02), (0.04, y), (0.04, y + 0.03)]); k.sweep(plan(0.12), [(a, y + 0.03 + b * 0.92) for a, b in thin(k, MAIN)])
    big = scaled([(0.02, 0), (0.13, 0.05), (0.14, 0.2), (0.24, 0.4), (0.38, 0.5), (0.44, 0.62)], 0.12, y - 0.44, 1.0, 1.0)
    if k.lod:
        for q in range(48):
            u = 0.2 + q * (W - 0.4) / 47; k.console(u, 0.15 if q % 2 else 0.2, [(a + ahead(u), b) for a, b in big], 0.1 + ahead(u))
    rise, half = 1.75, HALF + 0.75; o = STEP + 0.16; y2 = top - 0.02
    gable(k, half, y2 + 0.1, rise, o + 0.28, -0.6, True); k.block(C - half, C + half, y2 - 0.02, y2 + 0.11, -0.5, o + 0.62, 0.012)
    if k.lod:
        for s in (-1, 1):
            for q in range(7): t = (q + 0.7) / 7.6; u = C + s * half * (1 - t); yy = y2 + 0.1 + rise * t - 0.36; k.console(u, 0.13, [(o + 0.28 + a * 0.75, yy + b * 0.5) for a, b in [(0.02, 0), (0.12, 0.06), (0.12, 0.2), (0.24, 0.42), (0.34, 0.54), (0.34, 0.62)]], o + 0.26) if yy > y2 + 0.12 else None
        # a wreath of leaves and a shield in the field
        k.lathe(C, o + 0.2, [(0.05, y2 + 0.34), (0.24, y2 + 0.42), (0.32, y2 + 0.68), (0.26, y2 + 0.95), (0.05, y2 + 1.04)], 16, half=True)
        for s in (-1, 1):
            for q in range(11): t = q / 10; w = 0.115 - 0.07 * t + 0.012 * (q % 2); u = C + s * (0.42 + 1.55 * t); yy = y2 + 0.62 - 0.55 * t + 0.42 * (t - 0.45) ** 2; k.lathe(u, o + 0.28, [(0.01, yy - w), (w * 0.8, yy - w * 0.6), (w, yy), (w * 0.8, yy + w * 0.6), (0.01, yy + w)], 8, half=True)
    # parapet and what one sees of the roof from above
    k.paint('iron', 0x6a675e); k.quad((0, top - 0.02, 0.0), (W, top - 0.02, 0.0), (W, top - 0.02, -1.2), (0, top - 0.02, -1.2)); k.quad((C - half, y2 + 0.1, -0.6), (C + half, y2 + 0.1, -0.6), (C + 0.01, y2 + 0.1 + rise, -0.6), (C - 0.01, y2 + 0.1 + rise, -0.6))

def ground_floor(k):
    y0 = FOOT + STOOP; y1 = FLOORS[1]; belt = y1 - 0.40; beam = belt - 0.40; r = 0.195; back = -0.66
    k.paint('iron', CREAM); k.sweep([(0.0, -0.9), (0.0, 0.17), (P0 - 0.06, 0.17), (P0 - 0.06, STEP + 0.31), (P1 + 0.06, STEP + 0.31), (P1 + 0.06, 0.17), (W, 0.17), (W, -0.9)], [(0, -0.12), (0, y0 - 0.02), (-0.02, y0), (-0.95, y0 + 0.001)])
    for u in COLS:
        k.block(u - 0.29 if u != COLS[2] else u - 0.24, u + 0.29 if u != COLS[1] else u + 0.24, y0, y0 + 0.5, STEP - 0.29, STEP + 0.27, 0.008, bottom=False, back=True); field(k, u - 0.19, u + 0.19, y0 + 0.09, y0 + 0.4, STEP + 0.27)
        column(k, u, STEP - 0.02, y0 + 0.5, beam - 0.6, beam, r, 2, 0.07)
    for u in PIERS:   # plain round columns between the shops
        rr = 0.17; k.block(u - 0.23, u + 0.23, y0, y0 + 0.3, -0.31, 0.15, 0.01, bottom=False, back=True)
        k.lathe(u, -0.08, [(rr * a, y0 + 0.3 + b) for a, b in [(1.3, 0), (1.36, 0.03), (1.3, 0.07), (1.12, 0.09), (1.03, 0.13)]], 20); k.lathe(u, -0.08, [(rr * 1.03, y0 + 0.43), (rr, y0 + 1.8), (rr * 0.88, beam - 0.36)], 20)
        k.lathe(u, -0.08, [(rr * a, beam - 0.36 + b) for a, b in [(0.88, 0), (1.0, 0.02), (1.0, 0.05), (0.88, 0.07), (0.88, 0.16), (1.02, 0.19), (1.3, 0.25)]], 20); k.block(u - 0.25, u + 0.25, beam - 0.11, beam, -0.33, 0.17, 0.01, back=True)
    for u, half in [(u, 0.17) for u in PIERS + [COLS[0], COLS[3]]] + [(C, 0.17)]:
        k.block(u - half, u + half, y0, beam, back - 0.7, back + 0.03, 0.008, top=False, bottom=False); field(k, u - half + 0.04, u + half - 0.04, y0 + 0.6, beam - 1.1, back + 0.03)
    for a, b in QUOINS: quoins(k, a, b, y0, beam - 0.16, 0.03, -0.9); k.block(a, b, beam - 0.16, beam, -0.9, 0.1, 0.014)
    for j, (a, b) in enumerate(BAYS):
        a, b = a - 0.05, b + 0.05; trans = beam - 0.95
        if j in DOORS:   # a deep black way to the stairs: cheeks, a pair of leaves with fields, a light over them
            deep = -1.35; k.paint('iron', CREAM); k.quad((a, y0, back + 0.1), (a, y0, deep), (a, beam, deep), (a, beam, back + 0.1)); k.quad((b, y0, deep), (b, y0, back + 0.1), (b, beam, back + 0.1), (b, beam, deep)); k.quad((a, beam, deep), (b, beam, deep), (b, beam, back + 0.1), (a, beam, back + 0.1))
            k.paint('iron', 0x6b6860); k.quad((a, y0, back + 0.1), (b, y0, back + 0.1), (b, y0, deep), (a, y0, deep)); m = (a + b) / 2; k.paint('iron', DOOR)
            for u0, u1 in [(a, a + 0.12), (b - 0.12, b)]: k.block(u0, u1, y0, beam, deep - 0.05, deep + 0.1, 0.006, top=False, bottom=False)
            k.block(a, b, trans - 0.35, trans - 0.23, deep - 0.05, deep + 0.11, 0.008)
            for u0, u1 in [(a + 0.12, m - 0.004), (m + 0.004, b - 0.12)]:
                k.face(u0, u1, y0, trans - 0.35, deep + 0.03)
                for v0, v1 in [(0.12, 0.85), (0.98, 1.25), (1.38, trans - 0.47 - y0)]: field(k, u0 + 0.06, u1 - 0.06, y0 + v0, y0 + v1, deep + 0.03, 0.05, 0.022)
            k.paint('iron', BRASS); k.lathe(m - 0.06, deep + 0.07, [(0.004, y0 + 1.0), (0.026, y0 + 1.02), (0.026, y0 + 1.06), (0.004, y0 + 1.08)], 10); k.paint('glass', 0xffffff, density=2).face(a + 0.12, b - 0.12, trans - 0.23, beam, deep + 0.02); continue
        enter = j in (3, 4); low = y0 + (0.03 if enter else 0.55); z = back; k.paint('iron', CREAM if not 4 <= j <= 6 else 0x33453a)
        for u0, u1 in [(a, a + 0.085), (b - 0.085, b)]: k.block(u0, u1, y0, beam, z - 0.2, z, 0.006, top=False, bottom=False)
        k.block(a, b, trans - 0.05, trans + 0.05, z - 0.1, z + 0.02, 0.008); k.block(a, b, beam - 0.08, beam, z - 0.1, z, 0.006)
        if not enter: k.block(a, b, y0, low, z - 0.2, z + 0.02, 0.008); field(k, a + 0.1, b - 0.1, y0 + 0.08, low - 0.07, z + 0.02); k.block(a, b, low - 0.02, low + 0.05, z - 0.1, z + 0.055, 0.01)
        else:
            m = (a + b) / 2; k.block(a, b, y0 - 0.01, y0 + 0.026, z - 0.24, z + 0.05, 0.008)   # the threshold
            for u0, u1 in [(a + 0.085, m - 0.004), (m + 0.004, b - 0.085)]:
                q = z - 0.03; k.block(u0, u0 + 0.095, y0 + 0.02, trans - 0.05, q - 0.05, q, 0.005); k.block(u1 - 0.095, u1, y0 + 0.02, trans - 0.05, q - 0.05, q, 0.005); k.block(u0 + 0.095, u1 - 0.095, y0 + 0.02, y0 + 0.7, q - 0.05, q - 0.004, 0.004)
                field(k, u0 + 0.13, u1 - 0.13, y0 + 0.12, y0 + 0.6, q - 0.004); k.block(u0 + 0.095, u1 - 0.095, trans - 0.17, trans - 0.05, q - 0.05, q, 0.005)
            for s in (-1, 1): k.paint('iron', BRASS).lathe(m + s * 0.05, z + 0.03, [(0.004, y0 + 0.95), (0.012, y0 + 0.96), (0.012, y0 + 1.3), (0.004, y0 + 1.31)], 10)
        k.paint('glass', 0xffffff, density=2).face(a + 0.085, b - 0.085, low + (0.68 if enter else 0.05), trans - 0.05, z - 0.06); k.face(a + 0.085, b - 0.085, trans + 0.05, beam - 0.08, z - 0.06)
    k.paint('iron', CREAM)
    k.sweep(plan(0.10), [(-1.3, beam), (-0.012, beam), (0, beam + 0.012), (0, beam + 0.11), (0.014, beam + 0.117), (0.014, beam + 0.22), (0.035, beam + 0.24), (0.04, beam + 0.265), (0, beam + 0.28), (0, belt)])
    k.sweep(plan(0.10), [(a * 1.2, belt + b) for a, b in thin(k, BELT)]); k.sweep(plan(0.12), [(0.06, y1 - 0.06), (0, y1 - 0.055), (0, y1)])
    if k.lod == 2:
        for q in range(76): u = 0.3 + q * (W - 0.6) / 75; o = 0.10 + ahead(u); k.block(u - 0.045, u + 0.045, belt + 0.02, belt + 0.12, o - 0.02, o + 0.19, 0.005, top=False)
    # the small gable over the entrance, a ball on a foot on its top
    gable(k, HALF + 0.35, y1 - 0.03, 0.62, STEP + 0.3, 0.05, False); t = y1 + 0.66
    k.lathe(C, STEP + 0.2, [(0.12, t - 0.06), (0.12, t + 0.04), (0.05, t + 0.08), (0.07, t + 0.14), (0.17, t + 0.26), (0.19, t + 0.34), (0.14, t + 0.4), (0.05, t + 0.43), (0.06, t + 0.48), (0.001, t + 0.53)], 16)

def build(lod):
    k = Patches(lod); ground_floor(k)
    for i in range(1, 5): storey(k, i)
    crown(k)
    return k
if __name__ == '__main__':
    import time
    print('bays', [tuple(round(v, 3) for v in b) for b in BAYS], 'columns', np.round(COLS, 2), 'piers', np.round(PIERS, 2))
    for lod in (2, 1, 0):
        t = time.time(); k = build(lod); tri = {}
        for s, P, *_ in k.items: tri[s] = tri.get(s, 0) + 2 * (P.shape[0] - 1) * (P.shape[1] - 1)
        scale = k.pack(lambda y: 60 if y < 5.7 else 30, 2048); print(lod, sum(tri.values()), tri, 'charts', len(k.items), 'scale %.2f' % scale, '%.1f s' % (time.time() - t))
