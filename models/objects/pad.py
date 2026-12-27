"""Landing pad, 60 m across. Our own design, after NASA and industry studies of sintered regolith pads.

Fused soil slabs with real gaps, soot from the engines, painted rings, sunken lamps, tie-down rings, drains,
a bank of soil and rocks that catches debris, and a drive-in ramp with masts, cameras and barriers.
"""
from kit import *
from objects.shared import bag

VIEWS = [("whole", (0, 0, 0), (.25, 1, .6), 88), ("ramp", (0, 25, 1), (.5, 1, .3), 24), ("edge", (-20, 6, .8), (.75, .5, .35), 12), ("wall", (20, 14, 1), (-1, -.2, .3), 16)]
BUTTON = ("", (0, 1, 0), (.25, 1, .62), 96)
TOP = .6
RINGS = [22, 18.2, 14.4, 10.6, 6.8, 3.2]


def soot(p):
    """Dark in the middle, with streaks blown outwards."""
    d, a = np.hypot(p[:, 0], p[:, 1]), np.arctan2(p[:, 1], p[:, 0])
    streak = .5 + .5 * np.sin(a * 23 + np.sin(a * 7) * 3) * np.sin(a * 11 + 1)
    burn = np.clip(1 - (d - 2.5) / (7 + 9 * streak), 0, 1)
    return np.clip(1 - .84 * burn ** .8, .1, 1)


def slab(r0, r1, a0, a1, z, mat):
    """One fused slab with rounded edges."""
    gap = .035
    nr, na = max(1, round((r1 - r0) / (.75, 1.9, 4)[Q.level])), max(1, round((a1 - a0) * r1 / (.9, 2.4, 6)[Q.level]))
    b = .05
    lim = [(0, -.10), (0, -.02), (b, 0)] if Q.level == 0 else [(0, 0)]
    us = [(gap + q, h) for q, h in lim] + [((r1 - r0) * i / nr, 0) for i in range(1, nr)] + [(r1 - r0 - gap - q, h) for q, h in lim[::-1]]
    v = []
    wide = a1 - a0
    for q, h in us:
        r = r0 + q
        ws = [(gap / max(r, .5) + e / max(r, .5), g) for e, g in lim] + [(wide * i / na, 0) for i in range(1, na)] + [(wide - gap / max(r, .5) - e / max(r, .5), g) for e, g in lim[::-1]]
        v += [(r * math.cos(a0 + w), r * math.sin(a0 + w), z + min(h, g)) for w, g in ws]
    n = len(ws)
    f = [(i * n + j, (i + 1) * n + j, (i + 1) * n + j + 1, i * n + j + 1) for i in range(len(us) - 1) for j in range(n - 1)]
    o = mesh("Slab", v, f, [mat], angle=40, uv=[[(v[k][0], v[k][1]) for k in q] for q in f])
    o.shade = soot


def painted(r0, r1, a0, a1, mat, n=None):
    """Paint on top of the slabs, worn thin in places by leaving gaps at the joints."""
    n = n or max(2, round((a1 - a0) * r1 / 1.2))
    v = [(r * math.cos(a0 + (a1 - a0) * i / n), r * math.sin(a0 + (a1 - a0) * i / n), TOP + .012) for i in range(n + 1) for r in (r0, r1)]
    o = mesh("Paint", v, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)], [mat], uv=[[(v[k][0], v[k][1]) for k in (2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2)] for i in range(n)])
    o.shade = lambda p: np.clip(soot(p) * 1.15, .12, 1)


def lamp_unit(t, r):
    """A lamp sunk into the slab edge, under a heavy steel ring."""
    x, y = r * math.cos(t), r * math.sin(t)
    lathe("Lamp ring", [(.30, TOP - .02), (.31, TOP + .04), (.24, TOP + .09), (.16, TOP + .10), (.15, TOP + .06)], [iron()], 20).location = (x, y, 0)
    lathe("Edge lamp", [(.15, TOP + .06), (.13, TOP + .12), (.07, TOP + .15), (.001, TOP + .16)], [lamp()], 14).location = (x, y, 0)
    bolts((x, y, TOP + .07), (0, 0, 1), .245, 6, .018, .03)


def approach(hill):
    """Packed soil that carries the way in from the slabs down to the ground, with loose slopes on both sides."""
    step = (.6, 1.4, 3.0)[Q.level]
    x1, y0, y1 = 25.0, 22.4, 62.0
    nx, ny = round(2 * x1 / step), round((y1 - y0) / step)

    def height(x, y):
        a = abs(x)
        z = .40 - .06 * smoothstep(5.0, 5.6, a) - (max(0, y - 32.2) * .235 if y < 60 else 9)
        z -= .55 * smoothstep(5.4, 6.4, a) * (1 - smoothstep(32, 38, y))
        wide = lerp(10.2, 5.4, smoothstep(31.5, 40, y)) + hill(x * .3, y * .9) * .5
        d = max(0, a - wide)
        z -= (math.sqrt(d * d + 1) - 1) * .66
        if y > 32.4:                    # ruts, and lumps beside them
            z -= .07 * math.exp(-((a - 1.7) / .42) ** 2) * min(1, (y - 32.4) / 2)
            z += (hill(x * 1.4, y * 1.4) * .10 + hill(x * 4, y * 4) * .03) * smoothstep(2.2, 5, a) + hill(x * 1.2, y * 1.2 + 7) * .03
        return max(-9, z)
    v = [(-x1 + 2 * x1 * i / nx, y0 + (y1 - y0) * j / ny) for i in range(nx + 1) for j in range(ny + 1)]
    v = [(x, y, height(x, y)) for x, y in v]
    f = [(q, q + ny + 1, q + ny + 2, q + 1) for i in range(nx) for j in range(ny) for q in [i * (ny + 1) + j]]
    # Not under the bank, and not where it is below everything.
    f = [q for q in f if min(v[k][2] for k in q) > -8.9 and not (min(abs(v[k][0]) for k in q) > .24 * v[q[0]][1] + 2.5 and v[q[0]][1] < 30)]
    mesh("Way in", v, f, [soil(), soil2()], lambda i, c: 1 if abs(c.x) < 3.4 and c.y > 32 else 0, angle=80, uv=[[(v[k][0], v[k][1]) for k in q] for q in f])


def lerp(a, b, t):
    return a + (b - a) * t


def pad():
    rnd = random.Random(5)
    tone = [look(f"Sintered {i}", q, "sinter") for i, q in enumerate(((.262, .165, .118), (.232, .146, .105), (.205, .130, .096), (.285, .182, .130)))]
    paint, mark = look("Pad paint", (.70, .67, .60)), look("Pad paint 2", (.62, .26, .03))
    lathe("Slab side", [(22.05, -9), (22.05, TOP - .06), (21.95, TOP - .02)], [tone[1]], 96)
    lathe("Under the joints", [(22, TOP - .09), (.01, TOP - .09)], [look("Joint", (.07, .045, .035), "sinter")], 72)
    for k, (r1, r0) in enumerate(zip(RINGS, RINGS[1:])):
        n = (24, 20, 16, 12, 8)[k]
        off = rnd.random()
        for i in range(n):
            slab(r0, r1, TAU * (i + off) / n, TAU * (i + 1 + off) / n, TOP + rnd.uniform(-.008, .008), rnd.choice(tone))
    o = lathe("Centre plate", [(3.16, TOP - .05), (3.12, TOP + .01), (1.2, TOP + .02), (.01, TOP + .02)], [iron()], 48)
    o.shade = lambda p: np.full(len(p), .45)
    bolts((0, 0, TOP + .01), (0, 0, 1), 2.85, 24, .05, .03)
    painted(10.1, 10.75, 0, TAU, paint, 72)
    painted(19.6, 20.1, 0, TAU, paint, 96)
    for i in range(4):
        t = TAU * i / 4
        w = .35
        painted(12, 18.6, t - w / 15, t + w / 15, paint, 2)
    for i in range(24):                 # a broken outer line
        t = TAU * i / 24
        painted(20.9, 21.2, t, t + TAU / 48, mark, 3)
    if Q.level < 2:
        number((5.2, 14.4, TOP + .014), (0, 0, 1), "1", 4.2, (0, -1, 0))
        for i in range(16):             # rings that hold cargo and hoses down
            t, r = TAU * (i + .5) / 16, 16.3
            x, y = r * math.cos(t), r * math.sin(t)
            box("Tie plate", (x, y, TOP + .012), (.42, .42, .03), iron(), .006)
            m = 12
            sweep([(x + .11 * math.cos(math.pi * j / m), y, TOP + .02 + .11 * math.sin(math.pi * j / m)) for j in range(m + 1)], .018, steel(), 7)
    for i in range(24):
        lamp_unit(math.pi / 2 + TAU * (i + .5) / 24, 21.45)
    # The bank: loose soil, finer than the slabs, with rocks and rows of soil bags on its inner foot.
    prof = [(44, -9), (39.6, -6.1), (36.9, -4.2), (34.8, -2.75), (33.1, -1.55), (31.6, -.45), (30.2, .6), (29.3, 1.3), (28.4, 1.9), (27.5, 2.4), (26.8, 2.6), (26.0, 2.5), (25.2, 2.0), (24.4, 1.35), (23.7, .75), (23.0, .25), (22.6, .1), (22.5, -9)]
    seg = (220, 90, 44)[Q.level]
    gap = math.radians(13)
    if Q.level == 2:
        prof = prof[::3] + [prof[-1]]
    hill = bumps(21)

    def lump(k, i):
        r, z = prof[k]
        if z < -8 or r < 23.2:
            return 0, 0
        ends = min(1, min(i, seg - i) * TAU * 28 / seg / 2.5)       # the cut ends stay as they are
        a = gap + (TAU - 2 * gap) * i / seg
        x, y = r * math.cos(a), r * math.sin(a)
        return hill(x * .9, y * .9) * .55 * ends, (hill(x * 1.5 + 30, y * 1.5) * .34 + hill(x * 5, y * 5 + 9) * .07) * ends
    lathe("Debris bank", prof, [soil(), soil2()], seg, lambda i, _: 1 if prof[i // seg][1] > 1.5 else 0, (math.pi / 2 + gap, math.pi / 2 + TAU - gap), lump, 80)
    height = lambda r: float(np.interp(-r, [-q for q, _ in prof], [z for _, z in prof]))
    for s in (-1, 1):                   # bags hold the ends of the bank beside the ramp
        t = math.pi / 2 + s * gap
        # Cut into small faces, so that the soft shade near the ground does not darken all of it.
        down = (0, .3, .7, 1.3, 2.2, 3.4, 9)
        v = [(q * math.cos(t), q * math.sin(t), max(-9, z - e)) for q, z in prof[4:-1] for e in down]
        m = len(down)
        f = [(i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1) for i in range(len(prof) - 6) for j in range(m - 1)]
        mesh("Bank end", v, f if s > 0 else [q[::-1] for q in f], [soil2()], smooth=False)
        if Q.level < 2:
            for row in range(7):
                z = .0 + row * .36
                r = 23.0 + (row % 2) * .4
                while r < 32.5:
                    if height(r) > z - .1:
                        q = t - s * (.34 - row * .05) / r       # each row leans a little further back into the bank
                        bag((r * math.cos(q), r * math.sin(q), z + .1), (.98, .62, .42), q + rnd.uniform(-.07, .07), row * 97 + int(r * 10) + (s > 0) * 7)
                    r += .92
    for i in range((190, 60, 0)[Q.level]):
        t, r = math.pi / 2 + rnd.uniform(gap + .03, TAU - gap - .03), rnd.uniform(23.2, 31.5)
        rock((r * math.cos(t), r * math.sin(t), height(r) - .08), rnd.choice((.10, .14, .18, .22, .3, .42, .6)), i + 300)
    for i in range((60, 0, 0)[Q.level]):    # small stones blown back onto the edge
        t, r = rnd.uniform(0, TAU), 21.9 - abs(rnd.gauss(0, 1.3))
        rock((r * math.cos(t), r * math.sin(t), TOP - .01), rnd.uniform(.02, .06), i + 700)
    # Ramp of fused slabs with a cross pattern for grip.
    prism("Ramp", [(-5.2, -.9), (5.2, -.9), (5.2, TOP - .06), (-5.2, TOP - .06)], 20.9, 32, tone[1], .03)
    approach(hill)
    for i in range(6):
        for j in range(3):
            o = box("Ramp slab", (-3.45 + j * 3.45, 22.2 + i * 1.83, TOP - .045), (3.38, 1.76, .09), rnd.choice(tone), .03)
            if Q.level == 0:
                for q in (-.55, 0, .55):
                    box("Grip bar", (-3.45 + j * 3.45, 22.2 + i * 1.83 + q, TOP + .006), (3.0, .07, .03), tone[2], .008)
    for s in (-1, 1):
        box("Ramp line", (s * 5.0, 26.6, TOP + .004), (.18, 10.6, .012), paint, 0)
        box("Kerb", (s * 5.32, 26.5, TOP + .02), (.22, 10.9, .34), look("Kerb", (.34, .30, .27), "sinter"), .03)
        for y in (22.5, 25.2, 27.9, 30.6):  # reflecting posts
            tube("Marker post", (s * 5.32, y, TOP), (s * 5.32, y, TOP + .95), .05, yellow(), 12)
            tube("Marker band", (s * 5.32, y, TOP + .62), (s * 5.32, y, TOP + .76), .053, white(), 12)
            tube("Marker lamp", (s * 5.32, y, TOP + .95), (s * 5.32, y, TOP + 1.03), .045, lamp(), 12)
        light_mast((s * 8.2, 31.5, -.4), 8, (0, -1))
        tube("Mast post", (s * 8.2, 31.5, -9), (s * 8.2, 31.5, -.38), .34, pale(), 16)
        camera((s * 8.2, 31.3, 6.0), math.pi, -.45, 1.3)
        # A barrier arm, standing open.
        box("Barrier post", (s * 5.9, 31.0, TOP + .45), (.34, .34, 1.1), yellow(), .03)
        tube("Barrier arm", (s * 5.9, 31.2, TOP + .9), (s * 5.5, 31.2, TOP + 5.2), .05, white(), 10)
        for q in (.2, .45, .7):
            a, b = Vector((s * 5.9, 31.2, TOP + .9)), Vector((s * 5.5, 31.2, TOP + 5.2))
            tube("Barrier band", a.lerp(b, q), a.lerp(b, q + .12), .053, red(), 10)
        decal((s * 5.9, 31.175, TOP + .55), (0, 1, 0), "danger", .16)
    box("Sign", (7.1, 31.9, 1.25), (1.7, .06, .55), dark(), .012)
    decal((7.1, 31.935, 1.25), (0, 1, 0), "KEEP CLEAR", .32)
    for x in (6.5, 7.7):
        tube("Sign post", (x, 31.86, -6), (x, 31.86, 1.5), .035, steel(), 10)
    cabinet((-7.2, 31.6, -.2), (1.2, .6, 1.5), sand())
    tube("Cabinet post", (-7.2, 31.6, -9), (-7.2, 31.6, -.15), .3, pale(), 10)
    cable_run([(-7.2, 31.2, .05), (-7.2, 30.4, .1), (-5.6, 30.2, TOP + .1), (-5.6, 22.6, TOP + .1)], 3, .03)
