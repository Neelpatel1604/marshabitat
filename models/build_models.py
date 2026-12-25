"""Makes the 3D objects for the planner, at real size in metres.

Run: blender --background --factory-startup --python-exit-code 1 --python models/build_models.py -- src/plan/models <preview folder or -> [names]
Each object stands on z = 0 and faces +Y (north on the map). Fixed objects reach
below zero, so that they still meet the ground on a slope.
"""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).parent))
sys.dont_write_bytecode = True
from kit import *  # noqa: E402,F403
from kit import TAU  # noqa: E402


# ---------------------------------------------------------------- Landing
def starship():
    """Published size: 52.1 m tall, 9 m wide. The legs and the cargo lift are our own design."""
    a, b = steel(), look("Steel band", (0.52, 0.53, 0.55), "metal")
    tile, tile2 = look("Heat tiles", (0.022, 0.022, 0.026)), look("Heat tiles 2", (0.040, 0.039, 0.042))
    r, base, top = 4.5, 2.2, 2.2 + 52.1
    nose = 13.5
    straight = top - nose
    prof = [(r, base + (straight - base) * i / 22) for i in range(23)]
    rho = (r * r + nose * nose) / (2 * r)
    for i in range(1, 15):
        h = nose * math.sin(i / 14 * math.pi / 2)
        prof.append((max(0.02, math.sqrt(rho * rho - h * h) + r - rho), straight + h))
    rnd = random.Random(2)
    patch = [rnd.random() < .22 for _ in range(4000)]

    def skin(i, c):
        ring, turn = i // 72, abs(math.degrees(math.atan2(c.x, -c.y)))   # 0 faces the belly
        if turn < (88 if c.z < straight else 100):
            return 3 if patch[i % 4000] else 2
        return ring % 2
    lathe("Hull", prof, [a, b, tile, tile2], 72, skin)
    for i in range(1, 22, 2):       # weld seams on the bare steel side
        z = prof[i][1]
        lathe("Weld", [(r + .004, z - .03), (r + .022, z), (r + .004, z + .03)], [b], 28, arc=(math.radians(4), math.radians(176)))
    lathe("Skirt inside", [(4.2, base + 3.2), (4.38, base)], [iron()], 48)
    lathe("Skirt rim", [(4.38, base), (4.5, base)], [iron()], 48)
    lathe("Bulkhead", [(4.2, base + 3.2), (0.01, base + 3.2)], [dark()], 48)
    for i in range(3):
        t = TAU * i / 3
        for rad, bell, at in ((1.25, 0.65, 0.0), (2.95, 1.12, TAU / 6)):
            x, y = rad * math.cos(t + at), rad * math.sin(t + at)
            o = lathe("Engine", [(bell * .94, base + .4), (bell, base + 0.35), (bell * 0.86, base + 1.1), (bell * 0.55, base + 2.0),
                                 (bell * 0.25, base + 2.7), (bell * 0.42, base + 2.8), (bell * 0.42, base + 3.2)], [iron()], 24)
            o.location = (x, y, 0)
    for s in (-1, 1):
        aft = [(4.3, base + 0.6), (8.4, base + 1.3), (8.5, base + 7.0), (4.3, base + 12.5)]
        fwd = [(3.6, straight + 2.2), (6.7, straight + 3.0), (6.4, straight + 6.4), (2.7, straight + 9.0)]
        for o in (aft, fwd):
            pts = [(s * x, z) for x, z in o]
            prism("Flap belly", pts, -0.42, -0.12, tile)
            prism("Flap back", pts, -0.12, 0.22, b)
            m = Vector((sum(p[0] for p in pts) / 4, sum(p[1] for p in pts) / 4))
            for q in (.35, .7):
                x0, x1 = pts[0][0] + (pts[1][0] - pts[0][0]) * q, pts[3][0] + (m.x - pts[3][0]) * q
                z0, z1 = pts[0][1] + (pts[1][1] - pts[0][1]) * q + .25, m.y + (pts[3][1] - m.y) * .35
                tube("Flap rib", (x0, .24, z0), (x1, .24, z1), .06, a, 6)
        tube("Hinge", (s * 4.35, 0, base + 0.6), (s * 4.35, 0, base + 12.4), 0.42, tile, 14)
        tube("Hinge", (s * 3.75, 0, straight + 2.4), (s * 2.95, 0, straight + 8.4), 0.32, tile, 12)
        for z in range(5):
            tube("Hinge ring", (s * 4.35, 0, base + 1.6 + z * 2.4), (s * 4.35, 0, base + 1.9 + z * 2.4), .47, b, 14)
        # Pipe covers up the steel side.
        t = math.radians(90 - s * 52)
        x, y = 4.55 * math.cos(t), 4.55 * math.sin(t)
        tube("Pipe cover", (x, y, base + 1), (x, y, straight - 1), .16, b, 8)
        for z in (base + 9, base + 20, straight - 3):
            tube("Vent", (x * .98, y * .98, z), (x * 1.08, y * 1.08, z), .22, iron(), 10)
    for z, n, rad in ((straight + 2.2, 9, 4.47), (straight + 4.6, 7, 4.12)):
        for i in range(n):
            t = math.radians(90 + (i - (n - 1) / 2) * 11)
            x, y = rad * math.cos(t), rad * math.sin(t)
            tube("Window rim", (x * .95, y * .95, z), (x * 1.012, y * 1.012, z + .02), .44, a, 16)
            tube("Window", (x * .95, y * .95, z), (x * 1.022, y * 1.022, z + .03), .34, glass(), 16)
    # Cargo door with its frame and a lift that runs down to the ground.
    lo, hi = straight - 9.5, straight - 3.5
    lathe("Door", [(4.53, lo), (4.53, hi)], [b], 10, arc=(math.radians(66), math.radians(114)))
    lathe("Opening", [(4.55, lo + .3), (4.55, hi - .6)], [dark()], 6, arc=(math.radians(78), math.radians(102)))
    for z in (lo, hi):
        lathe("Door edge", [(4.54, z - .09), (4.62, z - .05), (4.62, z + .05), (4.54, z + .09)], [iron()], 10, arc=(math.radians(66), math.radians(114)))
    for x in (-1.5, 1.5):
        tube("Lift arm", (x, 4.0, hi - .3), (x, 7.4, hi - .1), .12, iron(), 8)
        tube("Lift cable", (x, 7.2, hi - .15), (x, 7.2, 1.2), .03, dark(), 4, caps=False)
    tube("Lift beam", (-1.6, 7.2, hi - .15), (1.6, 7.2, hi - .15), .12, iron(), 8)
    box("Lift floor", (0, 6.4, .55), (3.6, 2.6, .18), grey(), .03)
    railing([(-1.7, 7.6, .62), (-1.7, 5.2, .62)])
    railing([(1.7, 7.6, .62), (1.7, 5.2, .62)])
    for i in range(6):
        t = TAU * (i + 0.5) / 6
        q, s = math.cos(t), math.sin(t)
        tube("Leg strut", (4.3 * q, 4.3 * s, base + 3.4), (5.3 * q, 5.3 * s, 1.95), 0.3, grey(), 12)
        tube("Leg piston", (5.2 * q, 5.2 * s, 2.1), (6.2 * q, 6.2 * s, 0.5), 0.19, alu(), 12)
        for w in (-.5, .5):
            tube("Leg brace", (4.35 * q - w * s, 4.35 * s + w * q, base + .3), (6.1 * q, 6.1 * s, .7), .1, grey(), 8)
        lathe("Foot", [(1.05, 0), (1.05, .12), (.7, .35), (.3, .55), (0.01, .55)], [grey()], 18).location = (6.2 * q, 6.2 * s, 0)
        tube("Foot post", (6.2 * q, 6.2 * s, -3.0), (6.2 * q, 6.2 * s, 0.1), 0.45, grey())


def pad():
    """Our own design: a hardened slab with a debris wall and a gap for vehicles."""
    slabs = [look(f"Sintered {i}", q) for i, q in enumerate(((.235, .16, .12), (.205, .137, .102), (.18, .12, .09), (.10, .072, .06)))]
    paint = look("Pad paint", (0.78, 0.74, 0.66))
    top = 0.6
    lathe("Slab side", [(22, -9), (22, top - .12), (21.9, top)], [slabs[1]], 72)
    rs = [22, 19, 16, 13, 10, 7, 4, .01]
    rnd = random.Random(5)
    tone = [rnd.choice((0, 0, 1, 1, 2)) for _ in range(400)]

    def slab(i, _):
        ring, cell = i // 72, (i % 72) // (6 if i // 72 < 3 else 9)
        return 3 if ring >= 6 else (2 if ring == 5 else tone[ring * 13 + cell])
    lathe("Slab top", [(q, top) for q in rs], slabs, 72, slab)
    for ring in range(1, 6):        # joints between the slabs
        lathe("Joint", [(rs[ring] + .06, top + .012), (rs[ring] - .06, top + .012)], [dark()], 72)
    for ring in range(5):
        n = 12 if ring < 3 else 8
        for i in range(n):
            t = TAU * i / n
            p = lambda d, w: (d * math.cos(t) - w * math.sin(t), d * math.sin(t) + w * math.cos(t), top + .012)
            mesh("Joint", [p(rs[ring + 1], -.05), p(rs[ring], -.05), p(rs[ring], .05), p(rs[ring + 1], .05)], [(0, 1, 2, 3)], [dark()], smooth=False)
    for q, w in ((10.2, 10.9), (19.4, 20.0)):
        lathe("Ring", [(w, top + .03), (q, top + .03)], [paint], 72)
    for i in range(4):
        t = TAU * i / 4
        p = lambda d, w: (d * math.cos(t) - w * math.sin(t), d * math.sin(t) + w * math.cos(t), top + .035)
        mesh("Mark", [p(11.5, -.35), p(18.8, -.35), p(18.8, .35), p(11.5, .35)], [(0, 1, 2, 3)], [paint], smooth=False)
    prof = [(35, -9), (32.4, -1.5), (31, -.1), (29.6, .9), (28.5, 1.7), (27.4, 2.5), (26.4, 2.6), (25.4, 1.9), (24.2, .9), (23.1, .25), (23.0, -9)]
    seg = 168
    bump = [[(rnd.uniform(-.3, .3), rnd.uniform(-.22, .22)) for _ in range(seg + 1)] for _ in prof]
    gap = math.radians(13)
    lathe("Debris wall", prof, [soil(), soil2()], seg, lambda i, _: 1 if i // seg in (4, 5, 6) else 0,
          (math.pi / 2 + gap, math.pi / 2 + TAU - gap), lambda k, i: bump[k][i] if 2 <= k <= 8 else (0, 0), 80)
    for s in (-1, 1):
        t = math.pi / 2 + s * gap
        v = [(q * math.cos(t), q * math.sin(t), z) for q, z in prof]
        f = tuple(range(len(v)))
        mesh("Wall end", v, [f if s > 0 else f[::-1]], [soil2()], smooth=False)
    for _ in range(70):             # loose rocks on the wall
        t, q = math.pi / 2 + rnd.uniform(gap + .05, TAU - gap - .05), rnd.uniform(24.5, 30)
        z = next(z0 + (z1 - z0) * (q - q0) / (q1 - q0) for (q1, z1), (q0, z0) in zip(prof, prof[1:]) if q0 <= q <= q1)
        w = rnd.uniform(.16, .48)
        lathe("Rock", [(w * .8, -w * .3), (w, w * .2), (w * .6, w * .65), (.01, w * .75)], [soil2()], 6, angle=10).location = (q * math.cos(t), q * math.sin(t), z)
    prism("Ramp", [(-5.2, -9), (5.2, -9), (5.2, top - .03), (-5.2, top - .03)], 20.9, 32, slabs[1])
    for s in (-1, 1):
        box("Ramp line", (s * 4.7, 26.5, top - .01), (.25, 10.5, .03), paint)
    for i in range(18):
        t = math.pi / 2 + TAU * (i + .5) / 18
        x, y = 21.3 * math.cos(t), 21.3 * math.sin(t)
        tube("Edge light", (x, y, top), (x, y, top + .22), .24, grey(), 10, .17)
        tube("Edge lamp", (x, y, top + .22), (x, y, top + .36), .13, lamp(), 8)
    for x in (-8.2, 8.2):
        light_mast((x, 31.5, -.4), 7, (0, -1))
        tube("Mast post", (x, 31.5, -9), (x, 31.5, -.3), .3, grey(), 8)


# ----------------------------------------------------------------- Living
def heap(x0, x1, y0, y1, high, seed, mat=None):
    """Soil piled over the back of a module, thickest at the front lip."""
    rnd = random.Random(seed)
    nx, ny = 16, 9
    v, f = [], []
    for i in range(nx + 1):
        x = x0 + (x1 - x0) * i / nx
        e = min(1, (i + .4) / 2, (nx - i) / 4.2) ** .5
        for j in range(ny + 1):
            t = j / ny
            h = (.1 + (high - .1) * math.sin(min(1, t * 1.12) * math.pi / 2) ** .9) * e
            edge = i in (0, nx) or j in (0, ny)
            v.append((x, y0 + (y1 - y0) * t, h + .2 + (0 if edge else rnd.uniform(-.13, .13))))
    f = [(q, q + ny + 1, q + ny + 2, q + 1) for i in range(nx) for j in range(ny) for q in [i * (ny + 1) + j]]
    if x1 < x0:
        f = [q[::-1] for q in f]
    mesh("Soil cover", v, f, [mat or soil()], angle=80)
    lip = [v[i * (ny + 1) + ny] for i in range(nx + 1)]
    w = lip + [(x, y + .05, max(.2, z - .55)) for x, y, z in lip]
    q = [(i, i + 1, nx + 2 + i, nx + 1 + i) for i in range(nx)]
    mesh("Soil lip", w, q if x1 > x0 else [t[::-1] for t in q], [soil2()], smooth=False)


def airlock(at, turn=0.0):
    with Group() as g:
        prism("Airlock", [(-1.5, 0), (1.5, 0), (1.5, 2.3), (1.0, 2.8), (-1.0, 2.8), (-1.5, 2.3)], -2.6, 0, white(), .05)
        for y in (-1.9, -1.0, -.12):
            prism("Airlock rib", [(-1.56, 0), (1.56, 0), (1.56, 2.34), (1.04, 2.87), (-1.04, 2.87), (-1.56, 2.34)], y - .06, y + .06, grey())
        prism("Door frame", [(-.92, .05), (.92, .05), (.92, 2.0), (.62, 2.38), (-.62, 2.38), (-.92, 2.0)], 0, .09, rust())
        prism("Door", [(-.75, .15), (.75, .15), (.75, 1.95), (.5, 2.25), (-.5, 2.25), (-.75, 1.95)], .09, .14, grey(), .02)
        porthole((0, .1, 1.55), (0, 1, 0), .2)
        tube("Handle", (-.45, .2, .95), (.45, .2, .95), .03, steel(), 6)
        box("Door lamp", (0, .1, 2.58), (.6, .1, .1), lamp())
        box("Step", (0, 1.0, -.02), (2.6, 2.0, .16), grey(), .03)
        railing([(-1.25, 2.0, .05), (-1.25, .1, .05)])
        railing([(1.25, 2.0, .05), (1.25, .1, .05)])
    place(g.objs, at, turn)


def habitat():
    """Our own design for 4 people: a two-floor core with two side modules under soil."""
    mound(31, 19, .25, 3)
    w, r, g = white(), rust(), grey()
    dome = [(4.0 * math.cos(t), 6.6 + 1.9 * math.sin(t)) for t in [i / 8 * math.pi / 2 for i in range(1, 8)]] + [(0.01, 8.5)]
    lathe("Core", [(4.15, .2), (4.15, .55), (4, .6), (4, 3.2), (4.07, 3.22), (4.07, 3.78), (4, 3.8), (4, 6.6)] + dome, [w, r, g], 48,
          lambda i, c: 2 if i // 48 < 2 else 1 if i // 48 in (3, 4, 5) else 0)
    for i in range(12):             # outer ribs and dome seams
        t = TAU * (i + .5) / 12
        x, y = math.cos(t), math.sin(t)
        if y < .75:
            tube("Rib", (4.02 * x, 4.02 * y, .6), (4.02 * x, 4.02 * y, 6.6), .07, g, 6, caps=False)
        for a, b in zip([(4.0, 6.6)] + dome[:6], dome[:6]):
            tube("Seam", (a[0] * x, a[0] * y, a[1]), (b[0] * x, b[0] * y, b[1]), .035, g, 5, caps=False)
    lathe("Hatch", [(1.35, 8.0), (1.35, 8.75), (1.2, 8.85), (.01, 8.9)], [g], 24)
    for z, off in ((2.1, 0), (5.2, .5)):
        for i in range(12):
            t = TAU * (i + off) / 12
            x, y = math.cos(t), math.sin(t)
            if z < 3 and (abs(y) < 0.6 or y > 0.9):
                continue
            porthole((4 * x, 4 * y, z), (x, y, 0))
    railing([(1.9 * math.cos(TAU * i / 8), 1.9 * math.sin(TAU * i / 8), 8.15) for i in range(9)], .9)
    ladder((2.4, 3.45, .3), 6.6, (.55, .83))
    for s in (-1, 1):
        vessel((s * 3.4, 0, 2.7), (s * 12.7, 0, 2.7), 2.6, [w, r], 36, [(.12, .16), (.6, .64)], rib=.05)
        tube("Joint collar", (s * 3.7, 0, 2.7), (s * 4.5, 0, 2.7), 2.72, g, 36)
        for x in (5.9, 7.6, 10.0):
            porthole((s * x, 2.52, 3.35), (0, 1, .22), .38)
        for x in (5.6, 8.4, 11.2):  # saddles that carry the module
            prism("Saddle", [(s * x - .2, .2), (s * x + .2, .2), (s * x + .2, 1.2), (s * x - .2, 1.2)], -1.9, 1.9, g)
        heap(s * 4.3, s * 14.2, -7.2, .65, 6.0, 9 + s)
        pipe([(s * 4.4, 2.9, .55), (s * 8.8, 2.9, .55), (s * 8.8, 2.4, .55), (s * 8.8, 2.4, 1.6)], .09, steel())
        crate((s * 6.6, 5.0, .25), (1.3, 1.0, .9), cloth(), .2 * s)
    airlock((0, 6.4, .3))
    crate((8.2, 4.8, .25), (1.0, .9, .7), blue(), .5)
    # Air and heat equipment beside the entrance.
    box("Heat unit", (-9.6, 4.7, .95), (2.2, 1.2, 1.4), cloth(), .06)
    for x in (-10.1, -9.1):
        tube("Fan", (x, 4.7, 1.64), (x, 4.7, 1.76), .42, dark(), 18)
        tube("Fan hub", (x, 4.7, 1.7), (x, 4.7, 1.82), .12, steel(), 8)
    tube("Mast", (2.4, -1.5, 7.2), (2.4, -1.5, 12.0), .07, g, 8)
    for z in (9.4, 10.6):
        tube("Mast arm", (1.8, -1.5, z), (3.0, -1.5, z), .03, g, 5)
    dish((2.4, -1.35, 10.1), .8, .5)
    tube("Beacon", (2.4, -1.5, 12), (2.4, -1.5, 12.2), .08, lamp(), 8)
    light_mast((-3.2, 8.3, .2), 4.2, (0, 1))


def greenhouse():
    """Our own design: three pressurised tunnels, joined by a work room."""
    mound(31, 34, .25, 6)
    g, w = grey(), white()
    clear = look("Cover", (.80, .88, .90), "clear")
    leaf = [look(f"Leaf {i}", q) for i, q in enumerate(((.10, .30, .05), (.17, .38, .07), (.07, .23, .06)))]
    bed = look("Bed", (.55, .55, .52))
    pink = look("Grow light", (1.0, .50, .72), glow=1.6)
    rnd = random.Random(3)
    r, y0, y1 = 3.6, -15, 7.5
    n = 14
    arc = [(r * math.cos(math.pi * i / n), .35 + r * math.sin(math.pi * i / n)) for i in range(n + 1)]
    for cx in (-9.4, 0, 9.4):
        v = [(cx + x, y, z) for y in (y0, y1) for x, z in arc]
        mesh("Cover", v, [(i, i + 1, n + 2 + i, n + 1 + i) for i in range(n)], [clear])
        for y, flip in ((y0, 1), (y1, 0)):
            f = tuple(range(n + 1))
            mesh("End wall", [(cx + x, y, z) for x, z in arc], [f if flip else f[::-1]], [w], smooth=False)
        for k in range(9):          # hoops
            y = y0 + (y1 - y0) * k / 8
            for (xa, za), (xb, zb) in zip(arc, arc[1:]):
                tube("Hoop", (cx + xa * 1.01, y, za), (cx + xb * 1.01, y, zb), .085 if k in (0, 8) else .055, g, 5, caps=False)
        for i in (2, 5, 7, 9, 12):
            tube("Runner", (cx + arc[i][0], y0, arc[i][1]), (cx + arc[i][0], y1, arc[i][1]), .035, g, 5, caps=False)
        for s in (-1, 1):
            box("Curb", (cx + s * r, (y0 + y1) / 2, .4), (.3, y1 - y0, .5), g, .04)
        box("Floor", (cx, (y0 + y1) / 2, .28), (2 * r, y1 - y0, .08), g)
        for x in (-2.55, -.95, .95, 2.55):
            box("Bed", (cx + x, (y0 + y1) / 2, .75), (1.15, y1 - y0 - 1.4, .3), bed, .03)
            for y in (-13, -6, 1, 6):
                box("Bed leg", (cx + x, y, .45), (.9, .08, .5), g)
            kind = rnd.choice((0, 1, 2))
            for k in range(20):
                h, q = rnd.uniform(.35, .75) * (.75 if abs(x) > 2 else 1), rnd.uniform(.4, .58)
                y = y0 + 1.3 + k * (y1 - y0 - 2.6) / 19
                o = lathe("Plant", [(q * .35, 0), (q, h * .45), (q * .7, h * .85), (.01, h)], [leaf[(kind + (k % 5 == 0)) % 3]], 6,
                          wobble=lambda a, b: (rnd.uniform(-.12, .1), rnd.uniform(-.06, .08)), angle=20)
                o.location = (cx + x + rnd.uniform(-.06, .06), y, .88)
        for x in (-1.6, 1.6):
            box("Grow light", (cx + x, (y0 + y1) / 2, 2.72), (.14, y1 - y0 - 1.6, .06), pink)
            box("Light rail", (cx + x, (y0 + y1) / 2, 2.8), (.2, y1 - y0 - 1.4, .1), g)
        vessel((cx, 7.3, 1.75), (cx, 10.6, 1.75), 1.4, [w, rust()], 24, [(.4, .55)], .4)
    vessel((-13.4, 11.8, 2.1), (13.4, 11.8, 2.1), 1.95, [w, rust()], 32, [(.2, .22), (.49, .51), (.78, .8)], rib=.05)
    for x in (-11, -7, -4, 4, 7, 11):
        porthole((x, 13.7, 2.5), (0, 1, .2), .36)
    for x in (-9.4, 0, 9.4):
        prism("Saddle", [(x - .9, .2), (x + .9, .2), (x + .7, .9), (x - .7, .9)], 10.4, 13.2, g)
    airlock((0, 15.4, .3))
    for s in (-1, 1):               # water tanks and pipes behind
        vessel((s * 4.7, -15.6, .3), (s * 4.7, -15.6, 3.4), .85, [blue(), w], 20, [(.4, .6)])
        pipe([(s * 4.7, -15.6, 1), (s * 4.7, -14, 1), (s * 4.7, -14, .6), (s * 4.7, 9.6, .6)], .07, steel())


def storage():
    """Our own design: cargo boxes on levelled ground, with a covered shelf area."""
    mound(27, 20, .25, 8)
    c = [cloth(), white(), rust(), blue()]
    spots = [(-9.6, -3.4, 0, 0), (-6.6, -3.4, 0, 1), (-3.6, -3.4, 0, 0), (-9.6, -3.4, 1, 1), (-6.6, -3.4, 1, 2)]
    for x, y, up, i in spots:
        container((x, y, .27 + up * 2.62), (2.45, 6.1, 2.6), c[i], 0, rust() if i < 2 else white())
    container((-8.6, 5.3, .27), (2.45, 6.1, 2.6), c[3], math.pi / 2, white())
    # Open shelter with shelves.
    for x in (.2, 5.4, 10.6):
        for y in (-7, 1.6):
            box("Post", (x, y, 2.4), (.22, .22, 4.3), grey())
            box("Post foot", (x, y, .35), (.6, .6, .2), grey(), .03)
        tube("Beam", (x, -7.6, 4.75), (x, 2.4, 4.45), .1, grey(), 8)
        tube("Brace", (x, 1.6, 3.2), (x, -.2, 4.5), .06, grey(), 6)
    for i in range(30):
        x = -.25 + i * 11.3 / 29
        o = box("Roof sheet", (0, 0, 0), (.40, 10.5, .07 if i % 2 else .13), alu())
        place([o], (x, -2.6, 4.72), 0, -.03)
    for y in (-6.3, -3.2):
        for z in (.5, 1.75, 3.0):
            box("Shelf", (5.4, y, z), (9.6, 1.4, .08), grey())
            rnd = random.Random(int(z * 10) + int(y))
            x = 1.1
            while x < 9.7:
                w = rnd.choice((.7, .9, 1.2))
                if rnd.random() < .82:
                    crate((x + w / 2, y, z + .04), (w, 1.05, rnd.choice((.55, .8, .95))), rnd.choice(c))
                x += w + .16
        for x in (.65, 3.8, 7.0, 10.15):
            for s in (-.66, .66):
                box("Upright", (x, y + s, 1.9), (.09, .09, 3.3), yellow())
    for x, y, t, m in ((2, 4.6, .1, 0), (3.6, 4.8, -.1, 1), (2.1, 6.6, .3, 3), (7.6, 5.6, .05, 0)):
        box("Pallet", (x, y, .33), (1.5, 1.3, .14), grey())
        crate((x, y, .4), (1.3, 1.1, 1.0), c[m], t)
    for i in range(5):              # gas bottles in a rack
        vessel((10.4 + (i % 3) * .55, 4.6 + (i // 3) * .6, .28), (10.4 + (i % 3) * .55, 4.6 + (i // 3) * .6, 2.1), .22, [alu(), rust()], 12, [(.75, .9)])
    light_mast((-2.0, 7.6, .2), 6, (0, -1))


# ------------------------------------------------------------------ Power
def solar():
    """One table of 14 m by 6 m, tilted south. The planner sets 12 of them in rows."""
    cell, frame = look("Solar cell", (.018, .035, .095), "gloss"), alu()
    tilt = math.radians(28)
    with Group() as g:
        for i in range(7):
            for j in range(3):
                x, y = -6 + i * 2, -2 + j * 2
                box("Panel", (x, y, 0), (1.95, 1.95, .05), cell)
                for q in (-.33, .33):
                    box("Cell line", (x + q, y, .027), (.018, 1.9, .004), frame)
                    box("Cell line", (x, y + q, .027), (1.9, .018, .004), frame)
        for y in (-3, -1, 1, 3):
            box("Edge", (0, y, -.01), (14.05, .06, .09), frame)
        for i in range(8):
            box("Edge", (-7 + i * 2, 0, -.01), (.06, 6.05, .09), frame)
        for y in (-1.7, 1.7):
            box("Rail", (0, y, -.13), (13.6, .12, .16), grey())
        for x in (-5, 0, 5):
            box("Rafter", (x, 0, -.27), (.12, 5.2, .14), grey())
    place(g.objs, (0, 0, 2.2), 0, tilt)
    for x in (-5, 0, 5):
        for y in (-1.9, 1.9):
            z = 2.2 + y * math.sin(tilt) - .3
            tube("Leg", (x, y * math.cos(tilt), -4), (x, y * math.cos(tilt), z), .09, grey(), 8)
            lathe("Foot", [(.4, -.3), (.4, .08), (.12, .16)], [grey()], 10).location = (x, y * math.cos(tilt), 0)
        tube("Brace", (x, -1.6, .2), (x, 1.65, 2.6), .045, grey(), 6)
    box("Inverter", (6.0, 1.2, 1.0), (.8, .4, 1.1), cloth(), .04)
    pipe([(6.0, 1.2, .5), (6.0, 1.2, .1), (6.0, -2.6, .1)], .04, dark(), 6)


def reactor():
    """Follows a NASA lunar design: 40 kW, 17.6 m tall, with a folding radiator of about 134 m2."""
    s, g = steel(), grey()
    # The radiator: 8 folding panels on each side of a box truss.
    for side in (-1, 1):
        for k in range(8):
            z0 = 1.65 + k * 1.98
            lean = .16 if k % 2 else -.16
            x0, x1 = side * .28, side * 4.45
            a, b = -lean, lean
            v = [(x0, a, z0), (x1, a, z0), (x1, b, z0 + 1.94), (x0, b, z0 + 1.94)]
            v += [(x, y + .05, z) for x, y, z in v]
            fix_normals(mesh("Radiator", v, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], [white()], smooth=False))
            for i in range(9):      # heat pipes on both faces
                x = x0 + (x1 - x0) * (i + .5) / 9
                for off in (-.012, .062):
                    tube("Heat pipe", (x, a + off, z0 + .05), (x, b + off, z0 + 1.89), .024, alu(), 5, caps=False)
            tube("Fold", (x0, a + .025, z0), (x1, a + .025, z0), .05, g, 6)
        tube("Fold", (side * .28, -.13, 17.5), (side * 4.45, -.13, 17.5), .06, g, 6)
    for x in (-.22, .22):
        for y in (-.24, .28):
            tube("Truss", (x, y, 1.6), (x, y, 17.6), .035, s, 6)
    for k in range(16):
        z, f = 1.65 + k * .99, 1 if k % 2 else -1
        for y in (-.24, .28):
            tube("Truss brace", (-.22 * f, y, z), (.22 * f, y, z + .99), .018, s, 4, caps=False)
        for x in (-.22, .22):
            tube("Truss brace", (x, -.24 * f + .02, z), (x, .26 * f + .02, z + .99), .018, s, 4, caps=False)
    # Sled with the shielded reactor lying at one end and the engines beside it.
    box("Sled", (0, 0, .75), (1.6, 5.4, .3), g, .04)
    for x in (-.75, .75):
        box("Sled beam", (x, 0, .98), (.12, 5.4, .2), s)
    vessel((0, -2.9, 1.65), (0, -.9, 1.65), .68, [gold(), g], 28, [(.0, .1), (.9, 1)], .3)
    tube("Shield", (0, -.95, 1.65), (0, -.35, 1.65), .8, g, 28)
    for i in range(8):
        t = TAU * i / 8
        tube("Control drum", (.5 * math.cos(t), -3.1, 1.65 + .5 * math.sin(t)), (.5 * math.cos(t), -2.7, 1.65 + .5 * math.sin(t)), .1, s, 8)
    for x in (-.45, .45):
        for y in (.75, 1.75):
            tube("Engine", (x, y - .4, 1.4), (x, y + .4, 1.4), .24, s, 16)
            tube("Engine flange", (x, y - .06, 1.4), (x, y + .06, 1.4), .31, iron(), 16)
        pipe([(x, .3, 1.75), (x, 2.4, 1.75), (x * .5, 2.4, 1.75), (x * .5, .4, 2.3)], .05, gold(), 6)
    box("Electronics", (0, 2.45, 1.3), (1.2, .45, .75), cloth(), .04)
    for x in (-1, 1):               # legs and outriggers, 3.2 m wide in all
        for y in (-2.4, 2.4):
            tube("Outrigger", (x * .75, y, .85), (x * 1.6, y * 1.12, .25), .09, s, 8)
            tube("Outrigger post", (x * 1.6, y * 1.12, -4), (x * 1.6, y * 1.12, .3), .1, g, 8)
            lathe("Foot", [(.36, 0), (.36, .08), (.12, .18), (.01, .18)], [g], 14).location = (x * 1.6, y * 1.12, 0)
            tube("Leg", (x * .7, y * .85, -4), (x * .7, y * .85, .7), .09, g, 8)
        tube("Stay", (x * 1.6, 2.69, .25), (x * .25, .25, 9.6), .015, dark(), 4, caps=False)
        tube("Stay", (x * 1.6, -2.69, .25), (x * .25, -.22, 9.6), .015, dark(), 4, caps=False)
    for i in range(10):             # warning posts
        t = TAU * i / 10
        x, y = 6.0 * math.cos(t), 6.0 * math.sin(t)
        tube("Warning post", (x, y, -3), (x, y, 1.1), .05, yellow(), 6)
        tube("Warning tip", (x, y, 1.1), (x, y, 1.25), .07, lamp(), 6)


# --------------------------------------------------------------- Supplies
def frame_tower(w, h, levels, mat, top=None):
    top = top or w
    q = lambda k, sx, sy: ((sx * (w + (top - w) * k / levels) / 2), (sy * (w + (top - w) * k / levels) / 2), h * k / levels)
    for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1)):
        tube("Tower leg", q(0, sx, sy), q(levels, sx, sy), .08, mat, 8)
    ring = [(1, 1), (-1, 1), (-1, -1), (1, -1), (1, 1)]
    for k in range(levels):
        for a, b in zip(ring, ring[1:]):
            tube("Tower bar", q(k + 1, *a), q(k + 1, *b), .045, mat, 6, caps=False)
            tube("Tower brace", q(k, *(a if k % 2 else b)), q(k + 1, *(b if k % 2 else a)), .035, mat, 5, caps=False)


def well():
    """Our own design for a NASA-studied method: drill to buried ice, melt it, and pump the water up."""
    mound(20, 17, .25, 11)
    y, g = yellow(), grey()
    with Group() as t:
        frame_tower(3.4, 10.5, 6, y, 1.3)
        box("Crown", (0, 0, 10.6), (1.6, 1.6, .25), g, .03)
        for x in (-.35, .35):
            tube("Pulley", (x - .06, 0, 11), (x + .06, 0, 11), .35, iron(), 16)
        tube("Cable", (0, .1, 10.7), (0, .1, 6.8), .02, dark(), 4)
        box("Drill motor", (0, 0, 6.3), (.75, .65, 1.1), rust(), .06)
        tube("Drill pipe", (0, 0, 5.8), (0, 0, .2), .11, steel(), 12)
        for z in (1.6, 3.1, 4.6):
            tube("Pipe joint", (0, 0, z), (0, 0, z + .22), .16, iron(), 12)
        for x in (-.6, .6):
            tube("Guide", (x, 0, .3), (x * .75, 0, 10.5), .05, steel(), 6)
        lathe("Well head", [(1.1, 0), (1.1, .5), (.75, .6), (.75, 1.1), (.4, 1.2), (.2, 1.2)], [g], 24)
        for i in range(8):
            q = TAU * i / 8
            tube("Bolt", (.93 * math.cos(q), .93 * math.sin(q), .5), (.93 * math.cos(q), .93 * math.sin(q), .62), .06, steel(), 6)
    place(t.objs, (-4.4, 0, .25))
    ladder((-4.4, 1.62, .3), 9.8, (0, 1))
    for i in range(7):              # spare drill pipes on a rack
        tube("Spare pipe", (-8.6 + (i % 4) * .27 + (i // 4) * .13, -3.4, .72 + (i // 4) * .24), (-8.6 + (i % 4) * .27 + (i // 4) * .13, 3.0, .72 + (i // 4) * .24), .11, steel(), 10)
    for q in (-2.6, 2.2):
        box("Rack", (-8.2, q, .45), (1.5, .15, .3), g)
    vessel((1.4, -4.2, 2.1), (8.6, -4.2, 2.1), 1.55, [white(), blue()], 32, [(.1, .16), (.84, .9)], rib=.04)
    for x in (3, 7):
        prism("Saddle", [(x - .25, .2), (x + .25, .2), (x + .25, 1.3), (x - .25, 1.3)], -5.5, -2.9, g)
    railing([(2.6, -4.7, 3.55), (7.4, -4.7, 3.55)], .9)
    railing([(2.6, -3.7, 3.55), (7.4, -3.7, 3.55)], .9)
    box("Walkway", (5, -4.2, 3.62), (5, 1.0, .06), g)
    ladder((8.75, -4.2, .3), 4.2, (1, 0))
    container((5.0, 2.6, .27), (2.6, 6.4, 2.6), white(), math.pi / 2, blue())
    box("Air unit", (3.4, 2.6, 3.15), (1.4, 1.3, .6), cloth(), .05)
    tube("Fan", (3.4, 2.6, 3.42), (3.4, 2.6, 3.52), .5, dark(), 20)
    for z, off in ((.75, 0), (.5, .35)):
        pipe([(-3.4, -.4 - off, z), (0, -.4 - off, z), (0, -4.2 + off, z), (1.6, -4.2 + off, z + .7)], .1, gold() if off else steel())
    for x in (-2.4, -1.0):
        box("Pipe stand", (x, -.6, .4), (.12, .8, .4), g)
    box("Pump", (-1.6, 2.6, .75), (1.4, .9, .9), blue(), .06)
    tube("Pump motor", (-1.6, 3.0, .95), (-1.6, 4.0, .95), .32, g, 16)
    light_mast((9.0, 6.6, .2), 6, (-.7, -.7))


def fuel():
    """Our own design: takes in Mars air and water, and makes methane and oxygen."""
    mound(34, 24, .25, 14)
    s, g, w = steel(), grey(), white()
    # Air intakes with fans and filters.
    for i in range(3):
        x = -12.6 + i * 3.4
        box("Intake", (x, -6.8, 2.0), (3.0, 3.4, 3.4), cloth(), .08)
        for q in range(9):
            box("Slat", (x, -5.05, .75 + q * .3), (2.6, .12, .07), g)
        for sy in (-7.6, -6.0):
            lathe("Fan ring", [(.78, 3.7), (.78, 4.0), (.68, 4.0), (.68, 3.72)], [g], 24).location = (x, sy, 0)
            tube("Fan dark", (x, sy, 3.7), (x, sy, 3.76), .68, dark(), 24)
            for b in range(5):
                o = box("Blade", (.34, 0, 0), (.62, .2, .03), s)
                place([o], (x, sy, 3.86), TAU * b / 5, .35)
        pipe([(x, -5.0, .7), (x, -3.2, .7), (x, -3.2, 3.9)], .22, s, 12)
    # Reaction columns inside a steel frame with walkways.
    for x, h, r in ((-1.2, 9.2, .75), (1.4, 7.6, .95), (4.2, 10.4, .6)):
        vessel((x, -5.6, .4), (x, -5.6, h), r, [s, gold()], 24, [(.3, .5)], .6, .05)
        for z in (2.6, 5.4):
            tube("Flange", (x, -5.6, z), (x, -5.6, z + .16), r + .14, iron(), 24)
        pipe([(x, -5.6, h - .1), (x, -5.6, h + .5), (x, -3.4, h + .5), (x, -3.4, 3.95)], .12, s)
    for z in (3.2, 6.2):
        box("Walkway", (1.5, -4.0, z), (8.2, 1.2, .08), g)
        railing([(-2.6, -3.45, z), (5.6, -3.45, z)])
    for x in (-2.6, 1.5, 5.6):
        for y in (-7.0, -3.4):
            box("Frame post", (x, y, 3.9), (.18, .18, 7.3), yellow())
        for z in (3.1, 6.1, 7.5):
            box("Frame beam", (x, -5.2, z), (.14, 3.7, .16), yellow())
    for y in (-7.0, -3.4):
        for z in (3.1, 6.1, 7.5):
            box("Frame beam", (1.5, y, z), (8.3, .14, .16), yellow())
    ladder((5.95, -3.9, .3), 6.9, (1, 0))
    # Water splitters: rows of stacked cells.
    for i in range(3):
        x = 9.2 + i * 2.7
        box("Splitter base", (x, -5.4, .5), (2.1, 5.0, .4), g, .04)
        for k in range(14):
            box("Cell plate", (x, -7.5 + k * .31, 1.55), (1.5, .2, 1.6), blue() if k % 2 else alu())
        for sx in (-.55, .55):
            for z in (1.0, 2.1):
                tube("Tie rod", (x + sx, -7.9, z), (x + sx, -2.9, z), .05, s, 6)
        pipe([(x, -3.0, 1.55), (x, -2.4, 1.55), (x, -2.4, 3.9)], .12, s)
    # Pipe rack along the middle.
    for x in range(-14, 16, 4):
        for y in (-3.0, -1.0):
            box("Rack post", (x, y, 2.0), (.16, .16, 3.6), g)
        box("Rack beam", (x, -2, 3.75), (.16, 2.3, .16), g)
    for k, m in enumerate((s, gold(), s, blue(), s)):
        tube("Rack pipe", (-14.4, -2.8 + k * .4, 3.95), (14.6, -2.8 + k * .4, 3.95), .13 if k % 2 else .16, m, 10)
    # Cooling plant with its radiators, and a control room.
    for i in range(2):
        container((-11.6 + i * 6.6, 4.6, .27), (2.6, 6.1, 2.7), w if i else cloth(), math.pi / 2, rust())
        pipe([(-11.6 + i * 6.6, 2.9, 2.0), (-11.6 + i * 6.6, 1.0, 2.0), (-11.6 + i * 6.6, 1.0, 3.95), (-11.6 + i * 6.6, -1.2, 3.95)], .13, s)
    for i in range(6):
        x = 1.0 + i * 1.5
        box("Radiator", (x, 5.0, 2.5), (.09, 5.6, 3.6), w)
        for z in (1.2, 2.5, 3.8):
            tube("Radiator pipe", (x + .07, 2.3, z), (x + .07, 7.7, z), .04, s, 5)
    for y in (2.6, 7.4):
        tube("Header", (.6, y, .75), (9.0, y, .75), .14, s, 10)
    vessel((13.0, 2.0, .3), (13.0, 2.0, 5.2), 1.25, [w, blue()], 28, [(.35, .5)], rib=.04)
    vessel((13.0, 6.0, .3), (13.0, 6.0, 5.2), 1.25, [w, rust()], 28, [(.35, .5)], rib=.04)
    light_mast((-15.4, 9.6, .2), 7, (.6, -.8))
    light_mast((10.4, 10.4, .2), 7, (0, -1))


def tanks():
    """Our own design: two oxygen tanks and two methane tanks, with cooling and pipes."""
    mound(25, 21, .25, 17)
    s, g, w = steel(), grey(), white()
    for x, y, m in ((-6, -4.4, blue()), (6, -4.4, rust()), (-6, 4.4, blue()), (6, 4.4, rust())):
        with Group() as q:
            vessel((0, 0, 1.1), (0, 0, 12.4), 2.75, [w, m], 40, [(.55, .72)], .5, .045)
            lathe("Skirt", [(2.3, .2), (2.55, 2.3)], [g], 32)
            for i in range(8):
                t = TAU * i / 8
                box("Skirt foot", (2.45 * math.cos(t), 2.45 * math.sin(t), .32), (.5, .5, .2), g, .02)
            ring = [(2.05 * math.cos(TAU * i / 12), 2.05 * math.sin(TAU * i / 12), 11.55) for i in range(13)]
            railing(ring, 1.0)
            tube("Relief valve", (0, 0, 12.3), (0, 0, 13.0), .16, s, 10)
            tube("Valve wheel", (-.35, 0, 12.75), (.35, 0, 12.75), .07, rust(), 8)
        place(q.objs, (x, y, 0))
        f = 1 if y > 0 else -1
        ladder((x, y + f * 2.95, .3), 12.2, (0, f))
        for z in (3, 5, 7, 9):      # safety cage around the ladder
            for i in range(6):
                a, b = math.pi * i / 6, math.pi * (i + 1) / 6
                tube("Cage", (x + .42 * math.cos(a), y + f * (3 + .62 * math.sin(a)), z), (x + .42 * math.cos(b), y + f * (3 + .62 * math.sin(b)), z), .022, yellow(), 4, caps=False)
        side = -1 if x > 0 else 1
        pipe([(x + side * 2.6, y, 2.2), (x + side * 3.6, y, 2.2), (x + side * 3.6, y, .7), (x + side * 3.6, 0, .7), (side * -.9, 0, .7)], .14, s, 10)
        tube("Valve", (x + side * 3.6, y * .5 - .25, .7), (x + side * 3.6, y * .5 + .25, .7), .26, m, 12)
    box("Pump house", (0, -3.4, 1.3), (2.6, 3.4, 2.1), cloth(), .06)
    for i in range(6):
        box("Vent", (0, -1.67, .7 + i * .22), (1.6, .06, .1), dark())
    for i in range(5):
        box("Cooler", (-1.0 + i * .5, 3.8, 1.4), (.07, 3.2, 2.0), w)
    tube("Cooler pipe", (-1.2, 2.4, .6), (1.2, 2.4, .6), .1, s, 8)
    tube("Cooler pipe", (-1.2, 5.2, .6), (1.2, 5.2, .6), .1, s, 8)
    for x in (-.6, .6):             # filling hoses
        pipe([(x, 0, .7), (x, 8.6, .7), (x, 8.6, 1.5)], .12, s, 10)
        tube("Coupling", (x, 8.6, 1.5), (x, 9.0, 1.7), .2, iron(), 12)
    light_mast((0, 9.6, .2), 7, (0, -1))


# ----------------------------------------------------------------- Robots
def rover():
    """Our own design, about 6 m long, 5.2 m wide and 3.8 m tall, like Toyota's moon rover plan."""
    w, g = white(), grey()
    side = [(-2.7, 1.25), (2.35, 1.25), (2.95, 1.9), (2.95, 2.35), (2.25, 3.45), (-2.3, 3.6), (-2.85, 3.1), (-2.85, 1.7)]
    # prism pushes an (x, z) outline along y, so build it sideways and turn it.
    with Group() as q:
        prism("Cabin", side, -1.55, 1.55, w, .14)
        prism("Belt", [(-2.88, 1.8), (2.9, 1.8), (2.98, 2.02), (-2.88, 2.02)], -1.6, 1.6, rust())
        for x in (-1.5, -.1, 1.3):
            prism("Hull rib", [(x - .05, 1.22), (x + .05, 1.22), (x + .05, 3.62), (x - .05, 3.62)], -1.6, 1.6, g)
        v = [(2.93, -1.25, 2.45), (2.93, 1.25, 2.45), (2.34, 1.15, 3.36), (2.34, -1.15, 3.36)]
        mesh("Windscreen", [(x + .04, y, z + .03) for x, y, z in v], [(0, 1, 2, 3)], [glass()], smooth=False)
        tube("Screen bar", (2.99, 0, 2.45), (2.4, 0, 3.4), .05, g, 6)
        for s in (-1, 1):
            box("Side window", (1.75, s * 1.58, 2.72), (.75, .05, .6), glass(), .02)
            porthole((-.8, s * 1.56, 2.65), (0, s, 0), .27)
            box("Side box", (-.8, s * 1.72, 1.55), (2.6, .36, .45), g, .05)
            for x in (-2.0, 0, 2.0):
                box("Fender", (x, s * 2.15, 1.45), (1.5, .85, .06), g, .02)
        prism("Back door frame", [(-2.95, 1.45), (-2.85, 1.45), (-2.85, 3.05), (-2.95, 3.05)], -.62, .62, rust())
        box("Back door", (-2.98, 0, 2.25), (.08, 1.0, 1.4), g, .02)
        box("Radiator", (-.6, 0, 3.68), (2.6, 2.3, .07), alu())
        for i in range(9):
            box("Radiator fin", (-1.75 + i * .29, 0, 3.74), (.04, 2.2, .07), w)
        for s in (-1, 1):
            tube("Roof rail", (-2.1, s * 1.35, 3.68), (1.9, s * 1.35, 3.62), .035, g, 6)
            for i in range(3):
                box("Headlight", (3.0, s * (.5 + i * .3), 2.12), (.1, .2, .16), lamp())
        tube("Camera mast", (1.5, -.9, 3.5), (1.5, -.9, 3.78), .05, g, 6)
        box("Camera", (1.55, -.9, 3.78), (.22, .34, .16), dark(), .03)
        for x in (-2.0, 0, 2.0):
            tube("Axle", (x, -1.7, .85), (x, 1.7, .85), .1, iron(), 10)
            for s in (-1, 1):
                tube("Arm", (x, s * 1.2, 1.3), (x, s * 1.75, .85), .09, iron(), 8)
                tube("Spring", (x + .25, s * 1.3, 1.5), (x + .1, s * 1.7, .9), .07, gold(), 8)
        box("Frame", (0, 0, 1.15), (5.2, 1.9, .28), iron(), .04)
        for z in (.55, .85, 1.15):
            box("Rear step", (-3.05, 0, z), (.3, .9, .05), g)
        for s in (-1, 1):
            tube("Step side", (-3.05, s * .45, .5), (-2.85, s * .45, 1.45), .03, g, 5)
    place(q.objs, (0, 0, 0), math.pi / 2)
    for y in (-2.0, 0, 2.0):
        for s in (-1, 1):
            wheel((s * 2.2, y, .85), .85, .72)


def digger():
    """Our own design, with two digging drums that balance each other, like NASA's RASSOR."""
    g, y = grey(), yellow()
    box("Body", (0, 0, 1.0), (1.25, 1.9, .5), y, .07)
    box("Top cover", (0, 0, 1.3), (1.0, 1.4, .14), cloth(), .03)
    box("Battery", (0, -.35, 1.45), (.7, .5, .2), g, .03)
    for i in range(5):
        box("Vent", (0, .2 + i * .09, 1.39), (.7, .04, .03), dark())
    tube("Mast", (.35, .55, 1.3), (.35, .55, 2.2), .035, g, 6)
    box("Camera", (.35, .6, 2.25), (.34, .16, .16), white(), .03)
    for s in (-1, 1):
        tube("Eye", (.35 + s * .09, .68, 2.25), (.35 + s * .09, .7, 2.25), .05, glass(), 10)
        box("Headlight", (s * .45, .97, 1.08), (.2, .05, .1), lamp())
        for q in (-.62, .62):
            wheel((s * .9, q, .5), .5, .34, 5)
        box("Track frame", (s * .7, 0, .62), (.1, 1.7, .22), g, .02)
    for f in (-1, 1):
        for s in (-1, 1):
            tube("Digging arm", (s * .5, f * .85, 1.05), (s * .5, f * 1.95, .78), .07, iron(), 8)
            tube("Piston", (s * .4, f * .9, 1.25), (s * .42, f * 1.5, .98), .04, alu(), 6)
        along((-.72, f * 1.95, .72), (.72, f * 1.95, .72), [(0, 0), (0, .4), (.03, .45), (.69, .45), (.72, .4), (.75, .45), (1.41, .45), (1.44, .4), (1.44, 0)], [iron()], 24)
        for i in range(10):         # scoops around the drum
            with Group() as k:
                for x in (-.36, .36):
                    prism("Scoop", [(x - .28, .43), (x + .28, .43), (x + .24, .57), (x - .24, .57)], -.03, .03, steel())
            place(k.objs, (0, f * 1.95, .72), 0, TAU * i / 10)


def robot():
    """Our own design at 1.73 m, the height reported for Tesla's Optimus."""
    w, d, g = white(), dark(), iron()
    j = lambda p, r=.05: along(Vector(p) - Vector((r, 0, 0)), Vector(p) + Vector((r, 0, 0)), [(0, 0), (r * .3, r * .8), (r, r), (r * 1.7, r * .8), (2 * r, 0)], [d], 12)
    def limb(a, b, r0, r1, m):
        n = (Vector(b) - Vector(a)).length
        along(a, b, [(0, 0), (.01, r0 * .75), (n * .25, r0), (n * .75, (r0 + r1) / 2), (n - .01, r1 * .8), (n, 0)], [m], 14)
    # Body
    def loft(rings, m, seg=20):
        v = [(cx + a * math.copysign(abs(math.cos(TAU * i / seg)) ** .7, math.cos(TAU * i / seg)), cy + b * math.copysign(abs(math.sin(TAU * i / seg)) ** .7, math.sin(TAU * i / seg)), z)
             for z, a, b, cx, cy in rings for i in range(seg)]
        f = [(k * seg + i, k * seg + (i + 1) % seg, (k + 1) * seg + (i + 1) % seg, (k + 1) * seg + i) for k in range(len(rings) - 1) for i in range(seg)]
        f += [tuple(reversed(range(seg))), tuple(range((len(rings) - 1) * seg, len(rings) * seg))]
        mesh("Body", v, f, [m], angle=50)
    loft([(.90, .12, .085, 0, 0), (.95, .155, .10, 0, 0), (1.02, .145, .095, 0, 0)], d)
    loft([(1.02, .115, .08, 0, 0), (1.10, .12, .08, 0, 0)], g)
    loft([(1.09, .13, .09, 0, 0), (1.18, .165, .108, 0, .008), (1.32, .195, .118, 0, .01), (1.40, .185, .105, 0, 0), (1.44, .10, .075, 0, 0)], w)
    box("Chest panel", (0, .118, 1.28), (.20, .03, .13), d, .01)
    box("Chest light", (0, .136, 1.31), (.07, .008, .012), lamp())
    box("Back pack", (0, -.135, 1.25), (.25, .09, .28), g, .02)
    tube("Neck", (0, 0, 1.42), (0, .005, 1.52), .045, d, 12)
    loft([(1.50, .055, .065, 0, .01), (1.54, .075, .09, 0, .012), (1.62, .082, .098, 0, .012), (1.69, .07, .085, 0, .008), (1.73, .03, .04, 0, 0)], w)
    loft([(1.535, .058, .05, 0, .062), (1.61, .066, .055, 0, .062), (1.665, .052, .045, 0, .055)], glass())
    for s in (-1, 1):
        f = s * .07                 # a small step, so it doesn't stand stiffly
        j((s * .095, 0, .92), .06)
        limb((s * .095, 0, .92), (s * .10, f * .6, .50), .078, .055, w)
        j((s * .10, f * .6, .49), .052)
        limb((s * .10, f * .6, .48), (s * .10, f * .6 - .04, .09), .055, .036, w)
        j((s * .10, f * .6 - .04, .08), .035)
        box("Foot", (s * .10, f * .6 + .015, .032), (.09, .25, .06), d, .015)
        j((s * .215, 0, 1.375), .06)
        limb((s * .225, 0, 1.37), (s * .255, -.02, 1.10), .05, .04, w)
        j((s * .255, -.02, 1.09), .04)
        limb((s * .255, -.02, 1.08), (s * .235, .16, .90), .04, .028, w)
        box("Hand", (s * .232, .20, .865), (.05, .09, .07), d, .012)
        for q in range(4):
            tube("Finger", (s * .232 + (q - 1.5) * .014, .235, .85), (s * .232 + (q - 1.5) * .014, .285, .815), .008, g, 5)
        tube("Thumb", (s * .21, .20, .85), (s * .20, .25, .84), .009, g, 5)


def garage():
    """Our own design: a shelter with tools and chargers for rovers and robots."""
    mound(24, 26, .25, 20)
    g, w = grey(), cloth()
    r, y0, y1, n = 6.6, -10.5, 4.5, 22
    out = [(r * math.cos(math.pi * i / n), .3 + r * .92 * math.sin(math.pi * i / n)) for i in range(n + 1)]
    ins = [(x * .965, .3 + (z - .3) * .965) for x, z in out]
    m = n + 1
    for k in range(5):              # cloth panels between arches
        a, b = y0 + 3 * k, y0 + 3 * (k + 1)
        v = [(x, y, z) for y in (a, b) for x, z in out] + [(x, y, z) for y in (a, b) for x, z in ins]
        mesh("Cover", v, [(i, i + 1, m + 1 + i, m + i) for i in range(n)] + [(3 * m + i, 3 * m + 1 + i, 2 * m + 1 + i, 2 * m + i) for i in range(n)], [w if k % 2 else white()])
    for k in range(6):
        y = y0 + 3 * k
        for (xa, za), (xb, zb) in zip(out, out[1:]):
            tube("Arch", (xa * 1.01, y, za), (xb * 1.01, y, zb), .13, g, 6, caps=False)
    f = tuple(range(m))
    mesh("Back wall", [(x, y0 + .05, z) for x, z in out], [f], [w], smooth=False)
    mesh("Back wall", [(x, y0 + .12, z) for x, z in ins], [f[::-1]], [w], smooth=False)
    box("Floor", (0, -3, .32), (12.4, 15, .1), g)
    for x in (-3.1, 3.1):
        for s in (-1, 1):
            box("Bay line", (x + s * 2.7, -2.5, .38), (.14, 11, .02), yellow())
    for y in (-8, -4, 0, 3):
        box("Ceiling lamp", (0, y, 5.9), (2.6, .3, .08), lamp())
    for i in range(3):              # tool benches at the back
        x = -3.8 + i * 3.8
        box("Bench", (x, -9.5, 1.2), (3.2, 1.0, .1), alu())
        box("Drawers", (x, -9.5, .75), (2.9, .9, .8), rust() if i % 2 else blue(), .03)
        box("Tool wall", (x, -10.2, 2.5), (3.0, .08, 1.7), dark())
        for q in range(6):
            box("Tool", (x - 1.2 + q * .48, -10.1, 2.4 + .3 * (q % 2)), (.1, .06, .6), steel())
    for s in (-1, 1):               # robot charging stands along the sides
        for q in range(3):
            y = -6.4 + q * 1.7
            box("Robot stand", (s * 5.5, y, .5), (.7, .9, .3), g, .03)
            box("Robot dock", (s * 5.75, y, 1.5), (.16, .7, 1.9), white(), .03)
            box("Dock light", (s * 5.64, y, 2.2), (.05, .4, .06), lamp())
    for x in (-8.4, 8.4):           # rover chargers outside
        for y in (6.2, 9.4):
            box("Charger", (x, y, 1.2), (.7, .5, 1.9), white(), .06)
            box("Charger screen", (x - math.copysign(.36, x), y, 1.6), (.03, .3, .3), lamp())
            pipe([(x, y + .3, 1.5), (x, y + .7, 1.1), (x, y + .8, .5), (x, y + .3, .6)], .045, dark(), 6)
    crate((-7.9, 1.5, .25), (1.4, 1.1, 1), blue(), .15)
    crate((-8.0, 1.5, 1.27), (1.0, .9, .7), cloth(), -.1)
    for i in range(3):
        with Group() as q:
            wheel((0, 0, 0), .85, .6)
        place(q.objs, (8.4, -1.5 + i * .02, .57 + i * .62))
        for o in q.objs:
            o.matrix_world = Matrix.Translation((8.4, -1.5, .57 + i * .62)) @ Matrix.Rotation(math.pi / 2, 4, "Y") @ Matrix.Translation((-8.4, 1.5 - i * .02, -.57 - i * .62)) @ o.matrix_world


MAKE = {"starship": starship, "pad": pad, "habitat": habitat, "greenhouse": greenhouse, "storage": storage, "solar": solar, "reactor": reactor,
        "well": well, "fuel": fuel, "tanks": tanks, "garage": garage, "rover": rover, "digger": digger, "robot": robot}
MOVING = ("rover", "digger", "robot")


def finish(name):
    objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply()
    bpy.ops.object.join()
    o = bpy.context.object
    o.name = o.data.name = name
    tris = bake(o, 0 if name in (*MOVING, "starship", "solar", "reactor") else -9)
    v = o.data.vertices
    high = max(q.co.z for q in v)
    reach = max(math.hypot(q.co.x, q.co.y) for q in v if q.co.z > -.2)
    p = OUT / f"{name}.glb"
    bpy.ops.export_scene.gltf(filepath=str(p), export_format="GLB", export_yup=True, export_texcoords=False, export_vertex_color="ACTIVE",
                              export_draco_mesh_compression_enable=False, export_animations=False)
    print(f"MODEL {name}: {high:.1f} m tall, reach {reach:.1f} m, {tris} triangles, {len(o.data.materials)} materials, {p.stat().st_size / 1000:.0f} KB", flush=True)
    if PREVIEW:
        preview(name, high, reach)


def preview(name, high, reach):
    """Pictures for checking, and the small picture used on the Build buttons."""
    s = bpy.context.scene
    s.render.engine = "BLENDER_WORKBENCH"
    s.display.shading.color_type = "VERTEX"
    s.display.shading.light = "STUDIO"
    s.view_settings.view_transform = "Standard"
    s.render.film_transparent = True
    s.render.image_settings.color_mode = "RGBA"
    s.render.resolution_x, s.render.resolution_y = 640, 480
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    s.collection.objects.link(cam)
    s.camera = cam
    d = max(high * 1.25, reach * 1.5) * (1.9 if name != "starship" else 2.3)
    cam.data.clip_end = 1000
    for tag, a, up in (("front", 62, .42), ("back", 235, .6)):
        aim = Vector((0, 0, high * .42))
        cam.location = aim + Vector((math.cos(math.radians(a)), math.sin(math.radians(a)), up)).normalized() * d
        cam.rotation_euler = (aim - cam.location).to_track_quat("-Z", "Y").to_euler()
        s.render.filepath = str(PREVIEW / f"{name}-{tag}.png")
        bpy.ops.render.render(write_still=True)


args = sys.argv[sys.argv.index("--") + 1:]
OUT = Path(args[0]).resolve()
PREVIEW = Path(args[1]).resolve() if len(args) > 1 and args[1] != "-" else None
OUT.mkdir(parents=True, exist_ok=True)
for name in args[2:] or MAKE:
    reset()
    MAKE[name]()
    finish(name)
