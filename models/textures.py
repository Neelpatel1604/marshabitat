"""Makes the shared surface maps for all 3D objects. Everything is computed here, no photos are used.

Run: data/venv/Scripts/python.exe models/textures.py src/plan/models/surfaces [names]
Each surface has two pictures that repeat without a seam:
  <name>-c.webp  colour, where linear 0.5 leaves the object's own colour as it is, and alpha where it has holes
  <name>-n.webp  bumps in red and green, roughness in blue
The same pictures at half size or less go in small/, for the phone version.
"""
import math
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd

sys.path.insert(0, str(Path(__file__).parent))
sys.dont_write_bytecode = True
from atlas import SIZE, SPOTS  # noqa: E402

N = 1024
Y, X = np.mgrid[0:N, 0:N] / N
rng = np.random.default_rng(4)


def noise(beta=2.0, lo=1, hi=400, sx=1.0, sy=1.0, seed=0):
    """Seamless random pattern. beta sets how soft it is, sx and sy stretch it."""
    r = np.random.default_rng(seed)
    fx, fy = np.meshgrid(np.fft.fftfreq(N) * N * sx, np.fft.fftfreq(N) * N * sy)
    f = np.hypot(fx, fy)
    amp = np.where((f >= lo) & (f <= hi), 1 / np.maximum(f, 1) ** (beta / 2 + .5), 0)
    a = np.fft.ifft2(np.fft.fft2(r.standard_normal((N, N))) * amp).real
    return (a - a.mean()) / a.std()


def blur(a, s): return nd.gaussian_filter(a, s, mode="wrap")
def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def save(name, height, rough, colour=None, metres=1.0, alpha=None, quality=88):
    """height is in metres."""
    px = metres / N
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * px)
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / (2 * px)
    n = np.dstack([-dx, dy, np.ones_like(dx)])          # rows run down, v runs up
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    nr = np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, np.clip(rough * np.ones((N, N)), .02, 1)])
    write(f"{name}-n", nr, quality + 2)
    if colour is None:
        colour = np.ones((N, N))
    c = colour if colour.ndim == 3 else np.dstack([colour] * 3)
    c = np.clip(c * .5, 0, 1)
    c = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
    write(f"{name}-c", c if alpha is None else np.dstack([c, alpha]), quality)


def write(name, a, quality):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    im.save(OUT / f"{name}.webp", quality=quality, method=6, use_sharp_yuv=True)
    im.resize((im.width // 2, im.height // 2), Image.LANCZOS).save(OUT / "small" / f"{name}.webp", quality=quality - 12, method=6, use_sharp_yuv=True)
    print(name, (OUT / f"{name}.webp").stat().st_size // 1000, "KB,", (OUT / "small" / f"{name}.webp").stat().st_size // 1000, "KB small", flush=True)


def scratches(count, long, seed, width=1.2, curve=.15):
    """Thin random lines, seamless."""
    r = random.Random(seed)
    im = Image.new("L", (3 * N, 3 * N))
    d = ImageDraw.Draw(im)
    for _ in range(count):
        x, y, a, q = r.uniform(0, N), r.uniform(0, N), r.uniform(0, math.tau), r.uniform(.2, 1) * long * N
        b = a + r.uniform(-curve, curve)
        p = [(x, y), (x + q * math.cos(a) / 2, y + q * math.sin(a) / 2), (x + q * (math.cos(a) + math.cos(b)) / 2, y + q * (math.sin(a) + math.sin(b)) / 2)]
        v = r.randint(60, 255)
        for ox in range(3):
            for oy in range(3):
                d.line([(px + ox * N, py + oy * N) for px, py in p], fill=v, width=max(1, round(width * r.uniform(.5, 1.6))))
    return np.asarray(im, float)[N:2 * N, N:2 * N] / 255


def cells(count, seed, jitter=1.0):
    """Distance to the nearest and second nearest of many random points, seamless, and which point it was."""
    from scipy.spatial import cKDTree
    r = np.random.default_rng(seed)
    p = r.random((count, 2))
    q = np.concatenate([p + (i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)])
    d, k = cKDTree(q).query(np.dstack([X, Y]).reshape(-1, 2), k=2)
    return d[:, 0].reshape(N, N), d[:, 1].reshape(N, N), (k[:, 0] % count).reshape(N, N)


# --------------------------------------------------------------- Surfaces
def hull():
    """Rolled stainless steel: slightly wavy, with fine rolling lines, water marks and heat stains."""
    wave = noise(3.2, 2, 14, seed=1) * .0011 + noise(2.5, 6, 40, sx=.5, seed=2) * .00016
    fine = noise(.6, 40, 480, sx=.03, sy=1, seed=3)
    streak = noise(1.6, 2, 300, sx=1, sy=.05, seed=4)
    spots = step(1.2, 2.6, noise(1.4, 6, 90, seed=5))
    save("hull", wave + fine * .0000045, .27 + .035 * fine + .05 * noise(2, 2, 60, seed=6) + .05 * step(.4, 2, streak) + .1 * spots,
         np.dstack([1 - .07 * step(0, 2, streak) - .10 * spots + .02 * fine + .035 * noise(2.4, 1, 20, seed=7)] * 3) * np.array([1.01, 1, .98]), 3.0)


def tiles():
    """Black hexagon heat tiles, 29 cm across, each a little different from the next."""
    nx, ny = 14, 16
    px, py = X * nx, Y * ny
    best = np.full((N, N), 9.0)
    second = np.full((N, N), 9.0)
    ident = np.zeros((N, N), int)
    s = math.sqrt(3) / 2
    for r in range(-1, ny + 2):
        off = .5 * (r % 2)
        for c in range(-1, nx + 2):
            dx, dy = px - c - off, (py - r) * s
            m = np.abs(dx) < 1.3
            d = np.where(m, np.maximum(np.abs(dx), np.maximum(np.abs(dx * .5 + dy * s), np.abs(dx * .5 - dy * s))), 9)
            new = d < best
            second = np.where(new, best, np.minimum(second, d))
            best = np.where(new, d, best)
            ident = np.where(new, (r % ny) * nx + (c % nx), ident)
    r = np.random.default_rng(8)
    k = nx * ny
    tone, tx, ty, lift, gloss = r.normal(0, 1, k), r.normal(0, 1, k), r.normal(0, 1, k), r.normal(0, 1, k), r.normal(0, 1, k)
    edge = .5 - best
    gap = 1 - step(.008, .030, edge)
    rim = (1 - step(.03, .10, edge)) * (1 - gap)
    cx, cy = (px - np.round(px)), (py - np.round(py))
    h = -gap * .010 - rim * .0016 + (tx[ident] * cx + ty[ident] * cy) * .0011 * (1 - gap) + lift[ident] * .0006 * (1 - gap)
    h = h + noise(1.2, 60, 480, seed=9) * .00004
    odd = r.random(k)
    t = 1 + .16 * tone[ident] + .9 * (odd[ident] > .985) - .3 * (odd[ident] < .04)
    chips = step(1.7, 2.4, noise(1.0, 20, 200, seed=10)) * rim
    c = t * (1 - .82 * gap) * (1 + .10 * noise(1.6, 4, 200, seed=11)) + chips * 3.5 + rim * .35
    save("tiles", h, .50 + .07 * gloss[ident] + .35 * gap + .08 * rim + .05 * noise(1.5, 4, 200, seed=12), np.clip(c, .1, 6), 4.06)


def metal():
    """Machined and rolled metal, with lines along one direction and small dents."""
    fine = noise(.3, 20, 500, sx=.02, sy=1, seed=20)
    s = scratches(220, .25, 21)
    blot = noise(1.8, 2, 120, seed=22)
    save("metal", fine * .000006 + noise(2.6, 3, 30, seed=23) * .00012 - s * .00004, .36 + .06 * fine + .06 * blot - .1 * s,
         1 + .05 * fine + .06 * blot + .18 * s, .6)


def paint():
    """Sprayed paint: faint orange peel, hairline scratches, rubbed patches."""
    peel = noise(.6, 60, 260, seed=30)
    s = scratches(110, .18, 31, 1)
    blot = noise(2, 1, 60, seed=32)
    save("paint", peel * .00003 + noise(2.8, 2, 12, seed=33) * .0004 - s * .00012, .52 + .05 * blot + .03 * peel + .12 * s,
         1 + .035 * blot + .012 * noise(.5, 100, 500, seed=34) - .10 * s, 1.0)


def cloth():
    """The outside of an inflated module: flat woven straps that pass over and under each other."""
    n = 14
    u, v = X * n, Y * n
    iu, iv = np.floor(u).astype(int), np.floor(v).astype(int)
    fu, fv = u - iu - .5, v - iv - .5
    over = (iu + iv) % 2 == 0
    along, across = np.where(over, fu, fv), np.where(over, fv, fu)
    edge = step(.5, .40, np.abs(across))
    hump = np.cos(np.pi * along) * .0022
    thread = np.sin(across * math.tau * 9) * .5 + .5
    ribs = np.sin(along * math.tau * 16 + thread * 2)
    r = np.random.default_rng(40)
    tone = r.normal(0, 1, (2, n))
    strap = np.where(over, tone[0][iv % n], tone[1][iu % n])
    stitch = (np.abs(np.abs(across) - .33) < .02) & ((along * 12) % 1 < .6)
    save("cloth", hump * edge + thread * .00012 * edge + ribs * .00004 - (1 - edge) * .0012 + noise(2.6, 1, 10, seed=41) * .0012, .86 + .05 * thread,
         1 + .045 * strap - .42 * (1 - edge) + .035 * ribs + .05 * noise(1.8, 2, 80, seed=42) - .16 * stitch, .7)


def quilt():
    """Stitched thermal blanket: soft wrinkles pulled in at the seams and at each tie."""
    n = 4
    u, v = X * n, Y * n
    fu, fv = np.abs(u - np.round(u)), np.abs(v - np.round(v))
    seam = np.minimum(fu, fv)
    puff = np.sqrt(np.clip(fu * fv * 4, 0, 1))
    folds = 1 - np.abs(noise(2.3, 4, 60, seed=50))
    folds2 = 1 - np.abs(noise(2.0, 10, 140, seed=51))
    stitch = (seam < .012) & ((np.where(fu < fv, v, u) * 22) % 1 < .62)
    tie = np.hypot(u - np.floor(u) - .5, v - np.floor(v) - .5)
    h = puff * .010 + folds * .0016 + folds2 * .0006 - step(.10, 0, tie) * .006 - step(.02, 0, seam) * .002
    save("quilt", h, .72 + .06 * noise(1.5, 3, 80, seed=52),
         1 + .05 * folds + .03 * noise(1.5, 2, 60, seed=53) - .22 * step(.03, 0, seam) - .3 * stitch - .35 * step(.035, .015, tie), 1.0)


def foil():
    """Crinkled foil: many flat facets with sharp folds."""
    h = np.zeros((N, N))
    for count, high, seed in ((60, .010, 60), (260, .0042, 61), (1100, .0016, 62)):
        a, b, k = cells(count, seed)
        r = np.random.default_rng(seed)
        h += high * (a * math.sqrt(count) + r.normal(0, .22, count)[k] * 0) * 1.0
    save("foil", blur(h, 1.1), .20 + .06 * noise(1.5, 3, 80, seed=63), 1 + .06 * noise(1.5, 3, 60, seed=64), .8)


def rubber():
    save("rubber", noise(1.0, 20, 400, seed=70) * .00006 - scratches(160, .1, 71) * .0001, .80 + .06 * noise(1.5, 3, 100, seed=72), 1 + .14 * noise(1.6, 3, 200, seed=73) + .4 * scratches(60, .12, 74, 1), .4)


def cell():
    """Solar cells of 16.6 cm with clipped corners, fine silver fingers and five bus bars."""
    n = 6
    u, v = X * n, Y * n
    fu, fv = u - np.floor(u) - .5, v - np.floor(v) - .5
    inside = np.maximum(np.abs(fu), np.abs(fv)) < .487
    inside &= np.abs(fu) + np.abs(fv) < .90
    bar = (np.abs(((fu + .5) * 5) % 1 - .5) < .032) & inside
    finger = (np.sin(v * math.tau * 26) > .80) & inside
    r = np.random.default_rng(80)
    tone = r.normal(0, 1, (n, n))[np.floor(v).astype(int) % n, np.floor(u).astype(int) % n]
    blue = np.array([.013, .030, .085]) * (1 + .16 * tone + .05 * noise(1.4, 3, 90, seed=81))[..., None]
    c = np.where(inside[..., None], blue, np.array([.055, .06, .07]))
    c = np.where(finger[..., None], c + np.array([.018, .022, .03]), c)
    c = np.where(bar[..., None], np.array([.42, .43, .45]), c)
    save("cell", bar * .0002 + tone * 0, np.where(bar, .35, np.where(inside, .11, .24)) + .02 * noise(1.8, 2, 40, seed=82), c * 1.0, 1.0, quality=90)


def soil():
    """Graded Mars soil: sand, grit and small stones."""
    c = 1 + .09 * noise(1.9, 1, 40, seed=90) + .09 * noise(.6, 40, 500, seed=91)
    h = noise(2.2, 2, 60, seed=92) * .010 + noise(1.0, 40, 480, seed=93) * .0011
    hue = noise(2, 1, 20, seed=94)
    for count, size, seed in ((120, .0095, 95), (900, .0046, 96), (4500, .0022, 97)):
        a, b, k = cells(count, seed)
        r = np.random.default_rng(seed)
        big = size * r.lognormal(-.25, .45, count)[k] * (r.random(count)[k] < .75)
        a = a * (1 + .10 * noise(1.6, 12, 200, seed=seed + 40))
        lump = np.sqrt(np.clip(1 - (a / np.maximum(big, 1e-6)) ** 2, 0, 1)) * step(0, .5, (b - a) / np.maximum(big, 1e-6))
        h += lump * big * 4.0 * .55
        c = np.where(lump > .05, c * (r.normal(.92, .20, count)[k]), c * (1 - .28 * np.exp(-np.clip(a - big, 0, 1) / (size * .35)) * (big > 0)))
    col = np.dstack([c, c * (1 + .03 * hue), c * (1 + .05 * hue)])
    save("soil", h, .97, np.clip(col, .3, 2), 4.0)


def sinter():
    """Paving made by melting soil: slabs of 50 cm with rounded edges and a glassy, pitted top."""
    n = 6
    u, v = X * n, Y * n
    iu, iv = np.floor(u).astype(int), np.floor(v).astype(int)
    e = .5 - np.maximum(np.abs(u - iu - .5), np.abs(v - iv - .5))
    r = np.random.default_rng(100)
    k = (iv % n) * n + iu % n
    tone, tx, ty = r.normal(0, 1, n * n)[k], r.normal(0, 1, n * n)[k], r.normal(0, 1, n * n)[k]
    joint = step(.022, .008, e)
    pits = step(1.5, 2.5, noise(.9, 30, 260, seed=101))
    crack = step(.05, .0, np.abs(noise(2.0, 2, 90, seed=102))) * step(.8, 1.8, noise(2, 1, 10, seed=103))
    h = -joint * .012 - step(.06, .02, e) * .003 + (tx * (u - iu - .5) + ty * (v - iv - .5)) * .003 - pits * .0018 - crack * .003 + noise(1.4, 10, 400, seed=104) * .0004
    save("sinter", h, .74 + .07 * tone + .15 * joint - .06 * noise(1.8, 2, 50, seed=105),
         (1 + .10 * tone + .08 * noise(1.8, 2, 200, seed=106)) * (1 - .45 * joint) * (1 - .3 * pits) * (1 - .4 * crack), 3.0)


def grate():
    """Open steel floor grating: you can see through it."""
    u, v = (X * 10) % 1, (Y * 4) % 1
    bar, cross = np.abs(u - .5) < .11, np.abs(v - .5) < .055
    solid = bar | cross
    h = np.where(bar, .004, np.where(cross, .002, 0))
    save("grate", blur(h.astype(float), 1.5), .45 + .06 * noise(1.5, 3, 90, seed=110), (1 + .08 * noise(1.5, 3, 90, seed=111)), .3, solid.astype(float), 84)


def knit():
    """Fine dark knitted fabric over robot joints."""
    n = 20
    u, v = X * n, Y * n * 1.5
    v = v + .28 * np.abs(((u) % 1) - .5) * 2
    loop = np.abs(np.sin(u * math.pi)) ** .6 * (.6 + .4 * np.abs(np.sin(v * math.pi)))
    save("knit", loop * .0006 + noise(2.4, 1, 8, seed=120) * .0007, .88, .55 + .6 * loop + .05 * noise(1.4, 3, 90, seed=121), .06)


def grunge():
    """Used by every surface: clouds in red, rain-like streaks in green, fine specks in blue."""
    q = lambda a: np.clip(.5 + a / 5, 0, 1)
    write("grunge", np.dstack([q(noise(1.5, 2, 400, seed=130)), q(noise(1.3, 2, 400, sx=1, sy=.06, seed=131)), q(noise(.7, 16, 500, seed=132))]), 86)


# ------------------------------------------------------------------ Plants
def leaf():
    """Four kinds of leaves on a clear background, each filling a quarter of the picture, stem at the bottom middle."""
    S = 2048
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    hh = Image.new("L", (S, S), 128)
    d, dh = ImageDraw.Draw(im), ImageDraw.Draw(hh)
    r = random.Random(7)

    def blade(x, y, ang, long, wide, col, wavy=0.0, veins=7, tip=1.0):
        """One leaf from its stem, as an outline round a slightly bent middle line."""
        n = 40
        mid, L, R = [], [], []
        bend = r.uniform(-.25, .25)
        px, py = x, y
        for i in range(n + 1):
            t = i / n
            a = ang + bend * t
            if i:
                px += math.cos(a) * long / n
                py -= math.sin(a) * long / n
            w = wide * math.sin(math.pi * min(1, t ** .75 * .98 + .01)) ** (.8 * tip) * (1 + wavy * math.sin(t * 38 + r.uniform(0, .6)))
            mid.append((px, py))
            L.append((px - math.sin(a) * w, py - math.cos(a) * w))
            R.append((px + math.sin(a) * w, py + math.cos(a) * w))
        d.polygon(L + R[::-1], fill=(*col, 255))
        dark = tuple(int(c * .72) for c in col)
        half = [((a[0] + m[0]) / 2, (a[1] + m[1]) / 2) for a, m in zip(L, mid)]
        d.polygon(half + mid[::-1], fill=(*[min(255, int(c * 1.09)) for c in col], 255))
        light = tuple(min(255, int(c * 1.35 + 14)) for c in col)
        for k in range(1, veins):
            i = int(n * k / veins * .9)
            j = min(n, i + 5)
            for side in (L, R):
                q = (mid[i][0] * .12 + side[j][0] * .88, mid[i][1] * .12 + side[j][1] * .88)
                d.line([mid[i], q], fill=(*light, 255), width=3)
                dh.line([mid[i], q], fill=90, width=8)
        d.line(mid, fill=(*light, 255), width=8)
        dh.line(mid, fill=70, width=16)
        d.line(L, fill=(*dark, 255), width=3)
        return mid
    H = S // 2
    # Lettuce: one broad crinkled leaf
    for i, a in enumerate((60, 120, 75, 105, 90)):
        blade(H / 2, H - 20, math.radians(a), H * (.80 + .03 * i), H * (.17 + .012 * i), (74 + 9 * i, 122 + 9 * i, 38 + 5 * i), .16, 9, .55)
    # Tomato: a stem with side leaves
    ox = H
    d.line([(ox + H / 2, H - 10), (ox + H / 2 + 14, 120)], fill=(84, 116, 52, 255), width=16)
    for i in range(6):
        y = H - 170 - i * 125
        for s in (-1, 1):
            blade(ox + H / 2 + 6, y, math.radians(90 - s * (62 - i * 3)), H * (.40 - .035 * i), H * .062, (46 + r.randint(0, 16), 88 + r.randint(0, 20), 30), .20, 6)
    blade(ox + H / 2 + 12, 260, math.radians(88), 235, 52, (62, 108, 38), .18, 6)
    # Soy and potato: three broad leaves
    oy = H
    d.line([(H / 2, oy + H - 6), (H / 2, oy + 520)], fill=(98, 128, 60, 255), width=18)
    for a, q in ((28, .47), (152, .47), (90, .54)):
        blade(H / 2, oy + 560, math.radians(a), H * q, H * .15, (52 + r.randint(0, 14), 106 + r.randint(0, 14), 36), .03, 8, .8)
    # Wheat: thin blades and ears
    for i in range(15):
        a = 90 + r.uniform(-20, 20)
        m = blade(ox + H / 2 + r.uniform(-60, 60), oy + H - 6, math.radians(a), H * r.uniform(.55, .85), 13, (116 + r.randint(0, 40), 132 + r.randint(0, 24), 52), 0, 1)
        if i % 3 == 0:
            for k in range(12):
                x, y = m[-1][0], m[-1][1] - k * 13 + 10
                for s in (-1, 1):
                    d.ellipse([x + s * 11 - 9, y - 15, x + s * 11 + 9, y + 11], fill=(190, 160, 84, 255))
    a = np.asarray(im.resize((N, N), Image.LANCZOS), float) / 255
    solid = a[..., 3]
    # Colour bleeds outwards, so that no dark rim shows when the picture shrinks.
    rgb = a[..., :3].copy()
    near = nd.distance_transform_edt(solid < .6, return_indices=True)[1]
    rgb = rgb[near[0], near[1]]
    lin = np.where(rgb <= .04045, rgb / 12.92, ((rgb + .055) / 1.055) ** 2.4) * 2
    lin *= (1 + .10 * noise(1.5, 6, 200, seed=140))[..., None]
    h = np.asarray(hh.resize((N, N), Image.LANCZOS), float) / 255
    save("leaf", blur(h, 1) * .004 + noise(1.8, 10, 120, seed=141) * .0008, .55, np.clip(lin, 0, 2), .6, solid, 84)


# ------------------------------------------------------------------ Labels
def decal():
    im = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    fonts = Path("C:/Windows/Fonts")
    f = lambda size, name="bahnschrift.ttf": ImageFont.truetype(str(fonts / name), size)
    INK, PAPER, YEL, RED, BLU, GRN = (26, 27, 30, 255), (232, 230, 222, 255), (240, 180, 20, 255), (178, 40, 24, 255), (22, 78, 150, 255), (28, 116, 72, 255)

    def text(box, s, col, size, dy=0, font="bahnschrift.ttf"):
        x, y, w, h = box
        q = f(size, font)
        while d.textlength(s, q) > w * .92:
            size -= 2
            q = f(size, font)
        d.text((x + w / 2, y + h / 2 + dy), s, col, q, anchor="mm", stroke_width=max(0, size // 40), stroke_fill=col)

    def plate(k, back, edge=None, r=14):
        x, y, w, h = SPOTS[k]
        d.rounded_rectangle([x + 3, y + 3, x + w - 4, y + h - 4], r, back, edge or INK, 5)
        return x, y, w, h
    for k in "0123456789S-":
        box = SPOTS[k]
        text(box, k, INK, 230, 4)
        if k in "0468S":            # stencil bridges
            x, y, w, h = box
            d.rectangle([x + w / 2 - 6, y, x + w / 2 + 6, y + h], (0, 0, 0, 0))
    for k, wide in (("stripes", 56), ("stripes2", 28)):
        x, y, w, h = SPOTS[k]
        s = Image.new("RGBA", (w, h), YEL)
        q = ImageDraw.Draw(s)
        for i in range(-4, w // wide + 4):
            if i % 2 == 0:
                q.polygon([(i * wide, h), ((i + 1) * wide, h), ((i + 1) * wide + h, 0), (i * wide + h, 0)], INK)
        im.paste(s, (x, y))
    x, y, w, h = plate("danger", YEL)
    d.polygon([(x + 28, y + 140), (x + 88, y + 36), (x + 148, y + 140)], INK)
    d.polygon([(x + 48, y + 129), (x + 88, y + 58), (x + 128, y + 129)], YEL)
    d.text((x + 88, y + 102), "!", INK, f(62), anchor="mm")
    text((x + 150, y, w - 160, h), "CAUTION", INK, 52, -26)
    for i in range(3):
        d.rectangle([x + 166, y + 96 + i * 18, x + 166 + (142, 128, 96)[i], y + 103 + i * 18], INK)

    def tri(k):
        x, y, w, h = SPOTS[k]
        d.polygon([(x + 6, y + h - 14), (x + w / 2, y + 8), (x + w - 6, y + h - 14)], INK)
        d.polygon([(x + 20, y + h - 22), (x + w / 2, y + 26), (x + w - 20, y + h - 22)], YEL)
        return x + w / 2, y + h * .62
    cx, cy = tri("volts")
    d.polygon([(cx + 14, cy - 52), (cx - 24, cy + 8), (cx - 3, cy + 6), (cx - 14, cy + 46), (cx + 26, cy - 14), (cx + 4, cy - 12)], INK)
    cx, cy = tri("nuclear")
    cy += 6
    for a in (90, 210, 330):
        d.pieslice([cx - 40, cy - 40, cx + 40, cy + 40], -a - 30, -a + 30, INK)
    d.ellipse([cx - 13, cy - 13, cx + 13, cy + 13], YEL)
    d.ellipse([cx - 8, cy - 8, cx + 8, cy + 8], INK)

    def disc(k, col):
        x, y, w, h = SPOTS[k]
        d.polygon([(x + w / 2, y + 4), (x + w - 4, y + h / 2), (x + w / 2, y + h - 4), (x + 4, y + h / 2)], col, PAPER, 5)
        return x + w / 2, y + h / 2
    cx, cy = tri("cold")
    for a in range(0, 180, 60):
        dx, dy = 42 * math.cos(math.radians(a + 30)), 42 * math.sin(math.radians(a + 30))
        d.line([(cx - dx, cy - dy + 4), (cx + dx, cy + dy + 4)], INK, 9)
    cx, cy = disc("fire", RED)
    d.polygon([(cx - 26, cy + 40), (cx - 34, cy + 6), (cx - 14, cy - 10), (cx - 4, cy - 48), (cx + 18, cy - 14), (cx + 24, cy - 26), (cx + 34, cy + 10), (cx + 24, cy + 40)], PAPER)
    cx, cy = disc("oxygen", (220, 170, 20, 255))
    d.ellipse([cx - 28, cy - 10, cx + 28, cy + 44], None, INK, 9)
    d.polygon([(cx - 16, cy - 12), (cx - 8, cy - 46), (cx + 8, cy - 22), (cx + 18, cy - 12)], INK)
    cx, cy = disc("gas", GRN)
    d.rounded_rectangle([cx - 15, cy - 30, cx + 15, cy + 46], 12, PAPER)
    d.rectangle([cx - 7, cy - 46, cx + 7, cy - 28], PAPER)
    cx, cy = tri("hot")
    for i in range(3):
        d.line([(cx - 26 + i * 26 + 7 * math.sin(t / 5), cy + 30 - t) for t in range(0, 64, 3)], INK, 8)
    x, y, w, h = plate("robot", BLU, PAPER)
    d.rounded_rectangle([x + 50, y + 36, x + 126, y + 96], 14, PAPER)
    d.ellipse([x + 64, y + 56, x + 80, y + 72], BLU); d.ellipse([x + 96, y + 56, x + 112, y + 72], BLU)
    d.rounded_rectangle([x + 38, y + 104, x + 138, y + 146], 12, PAPER)
    x, y, w, h = plate("suit", BLU, PAPER)
    d.ellipse([x + 54, y + 28, x + 122, y + 92], PAPER); d.rounded_rectangle([x + 64, y + 44, x + 112, y + 76], 12, BLU)
    d.rounded_rectangle([x + 44, y + 96, x + 132, y + 150], 18, PAPER)
    for k, a, b, col in (("LO2", "LO\u2082", "LIQUID OXYGEN", BLU), ("LCH4", "LCH\u2084", "LIQUID METHANE", RED)):
        x, y, w, h = plate(k, PAPER, col)
        d.rectangle([x + 8, y + 116, x + w - 9, y + h - 9], col)
        text((x, y, w, 118), a, col, 104, 4, "segoeuib.ttf")
        text((x, y + 116, w, h - 124), b, PAPER, 40)
    for k, back, ink in (("WATER", BLU, PAPER), ("AIRLOCK", INK, PAPER), ("NO STEP", None, RED), ("RESCUE", RED, PAPER), ("BAY 1", None, PAPER), ("BAY 2", None, PAPER),
                         ("FOOD", None, INK), ("PARTS", None, INK), ("TOOLS", None, INK), ("MEDICAL", None, RED), ("HABITAT", None, INK), ("GREENHOUSE", None, INK), ("KEEP CLEAR", None, PAPER)):
        box = plate(k, back, ink) if back else SPOTS[k]
        text(box, k, ink, int(box[3] * (.62 if back else .86)), 3)
    x, y, w, h = SPOTS["LIFT"]
    d.polygon([(x + 100, y + 8), (x + 150, y + 62), (x + 118, y + 62), (x + 118, y + 88), (x + 82, y + 88), (x + 82, y + 62), (x + 50, y + 62)], INK)
    text((x, y + 86, w, 44), "LIFT HERE", INK, 36)
    x, y, w, h = SPOTS["EARTH"]
    d.line([(x + 100, y + 10), (x + 100, y + 52)], GRN, 8)
    for i, q in enumerate((56, 38, 18)):
        d.line([(x + 100 - q, y + 54 + i * 14), (x + 100 + q, y + 54 + i * 14)], GRN, 8)
    text((x, y + 92, w, 34), "GROUND", GRN, 30)
    r = random.Random(3)
    for k in ("code1", "code2", "code3", "code4"):      # square codes for robot cameras
        x, y, w, h = SPOTS[k]
        d.rectangle([x, y, x + w - 1, y + h - 1], PAPER)
        d.rectangle([x + 14, y + 14, x + w - 15, y + h - 15], INK)
        c = (w - 28) / 8
        for i in range(1, 7):
            for j in range(1, 7):
                if r.random() < .5:
                    d.rectangle([x + 14 + i * c, y + 14 + j * c, x + 13 + (i + 1) * c, y + 13 + (j + 1) * c], PAPER)
    for k, head in (("plate1", "MODEL 04-M"), ("plate2", "PRESSURE 101 kPa")):
        x, y, w, h = plate(k, (176, 178, 180, 255), (90, 92, 95, 255), 8)
        for cx in (x + 16, x + w - 17):
            for cy in (y + 16, y + h - 17):
                d.ellipse([cx - 6, cy - 6, cx + 6, cy + 6], (90, 92, 95, 255))
        text((x + 20, y + 14, w - 40, 40), head, INK, 34)
        for i in range(5):
            d.rectangle([x + 34, y + 66 + i * 19, x + 34 + r.randint(90, 250), y + 73 + i * 19], (70, 72, 76, 255))
        d.rectangle([x + w - 90, y + 70, x + w - 34, y + 126], None, (70, 72, 76, 255), 4)
    x, y, w, h = SPOTS["gauge"]
    d.ellipse([x + 2, y + 2, x + w - 3, y + h - 3], PAPER, INK, 8)
    for i in range(21):
        a = math.radians(225 - i * 13.5)
        q = 58 if i % 5 else 48
        d.line([(x + 88 + q * math.cos(a), y + 88 - q * math.sin(a)), (x + 88 + 70 * math.cos(a), y + 88 - 70 * math.sin(a))], RED if i > 16 else INK, 6 if i % 5 == 0 else 3)
    d.line([(x + 76, y + 104), (x + 120, y + 42)], RED, 7)
    d.ellipse([x + 78, y + 78, x + 98, y + 98], INK)
    x, y, w, h = SPOTS["arrow"]
    d.polygon([(x + 8, y + 64), (x + 100, y + 64), (x + 100, y + 24), (x + 168, y + 88), (x + 100, y + 152), (x + 100, y + 112), (x + 8, y + 112)], PAPER)
    x, y, w, h = plate("cross", PAPER, RED)
    d.rectangle([x + 72, y + 36, x + 104, y + 140], RED); d.rectangle([x + 36, y + 72, x + 140, y + 104], RED)
    # Lit screens
    CY, OR, GR, BG = (90, 215, 240, 255), (250, 170, 60, 255), (110, 230, 140, 255), (8, 16, 24, 255)
    for k in ("screen1", "screen2", "screen3"):
        x, y, w, h = SPOTS[k]
        d.rectangle([x, y, x + w - 1, y + h - 1], BG)
        d.rectangle([x + 12, y + 12, x + w - 13, y + 44], (20, 48, 66, 255))
        d.text((x + 24, y + 28), {"screen1": "POWER", "screen2": "AIR AND WATER", "screen3": "DRIVE"}[k], CY, f(26), anchor="lm")
        d.ellipse([x + w - 40, y + 19, x + w - 22, y + 37], GR)
        if k == "screen1":
            for i in range(9):
                q = r.uniform(.25, 1) * 170
                d.rectangle([x + 26 + i * 48, y + 290 - q, x + 58 + i * 48, y + 290], OR if i == 6 else CY)
        elif k == "screen2":
            for j, col in enumerate((CY, GR, OR)):
                d.line([(x + 20 + i * 7, y + 100 + j * 70 + 24 * math.sin(i / (6 + j * 3) + j) + r.uniform(-4, 4)) for i in range(63)], col, 4)
            for i in range(5):
                d.line([(x + 16, y + 70 + i * 55), (x + w - 16, y + 70 + i * 55)], (24, 50, 62, 255), 2)
        else:
            for i in range(9):      # a map with contour lines
                d.ellipse([x + 60 + i * 13, y + 66 + i * 12, x + 330 - i * 13, y + 300 - i * 11], None, (40, 110, 120, 255), 3)
            d.line([(x + 40, y + 290), (x + 120, y + 220), (x + 180, y + 230), (x + 250, y + 120), (x + 300, y + 90)], OR, 6)
            for i in range(5):
                d.rectangle([x + 360, y + 70 + i * 46, x + 360 + r.randint(30, 96), y + 92 + i * 46], CY)
    x, y, w, h = SPOTS["lights"]
    d.rectangle([x, y, x + w - 1, y + h - 1], (30, 32, 36, 255))
    for i in range(12):
        for j in range(8):
            d.rounded_rectangle([x + 14 + i * 38, y + 14 + j * 38, x + 40 + i * 38, y + 38 + j * 38], 5, r.choice((CY, OR, GR, (70, 74, 80, 255), (70, 74, 80, 255), (200, 60, 40, 255))))
    x, y, w, h = SPOTS["fibre"]
    d.rectangle([x, y, x + w, y + h], (200, 200, 200, 255))
    a = np.asarray(im, float) / 255
    solid = a[..., 3]
    near = nd.distance_transform_edt(solid < .5, return_indices=True)[1]
    rgb = a[..., :3][near[0], near[1]]
    # Printed labels are worn: small specks are missing.
    big = np.kron(noise(1.0, 10, 300, seed=150), np.ones((2, 2)))
    y0 = SPOTS["screen1"][1]
    wear = 1 - step(2.0, 2.7, big) * .85
    wear[y0:y0 + 328] = 1
    Image.fromarray((np.dstack([rgb, solid * wear]) * 255 + .5).astype(np.uint8)).save(OUT / "decal-c.webp", quality=84, method=6)
    Image.fromarray((np.dstack([rgb, solid * wear]) * 255 + .5).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save(OUT / "small" / "decal-c.webp", quality=76, method=6)
    print("decal-c", (OUT / "decal-c.webp").stat().st_size // 1000, "KB", (OUT / "small" / "decal-c.webp").stat().st_size // 1000, "KB small")


ALL = (hull, tiles, metal, paint, cloth, quilt, foil, rubber, cell, soil, sinter, grate, knit, grunge, leaf, decal)
OUT = Path(sys.argv[1]).resolve()
(OUT / "small").mkdir(parents=True, exist_ok=True)
for make in ALL:
    if len(sys.argv) < 3 or make.__name__ in sys.argv[2:]:
        make()
