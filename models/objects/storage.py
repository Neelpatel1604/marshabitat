"""Storage yard. Our own design: cargo boxes, a covered shelf store, pallets under nets, bottles, drums and spare parts."""
from kit import *
from objects.shared import bottles

VIEWS = [("whole", (0, 0, 1.5), (.35, 1, .45), 40), ("shelves", (5.4, -3, 2), (.25, 1, .2), 15), ("boxes", (-7, 0, 2.2), (-.35, 1, .25), 16), ("pallets", (3.5, 6, 1), (.2, 1, .4), 9), ("roof", (5, -2, 4.6), (.8, .5, .7), 14)]
BUTTON = ("", (0, 0, 1.2), (.4, 1, .45), 42)


def pallet(x, y, turn=0.0, size=(1.5, 1.3)):
    w, d = size
    with Group() as g:
        for i in range(6):
            box("Deck board", (0, -d / 2 + (i + .5) * d / 6, .165), (w, d / 6 * .72, .025), alu(), .003)
        for s in (-1, 0, 1):
            box("Pallet runner", (s * (w / 2 - .06), 0, .09), (.10, d, .12), grey(), .008)
            box("Pallet foot", (s * (w / 2 - .06), 0, .02), (.10, d, .02), alu(), .003)
    place(g.objs, (x, y, .26), turn)


def net(x, y, z, size, turn):
    """Straps over a load, with ratchets."""
    w, d, h = size
    m = look("Load strap", (.55, .20, .02), "cloth")
    with Group() as g:
        for q in (-.28, .28):
            p = [(q * w - .025, d / 2 + .015, 0), (q * w - .025, d / 2 + .015, h + .012), (q * w - .025, -d / 2 - .015, h + .012), (q * w - .025, -d / 2 - .015, 0)]
            v = [k for a in p for k in (a, (a[0] + .05, a[1], a[2]))]
            mesh("Load strap", v, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2)[::-1] for i in range(3)], [m], smooth=False)
            box("Ratchet", (q * w, d / 2 + .035, h * .55), (.07, .04, .13), steel(), .005)
    place(g.objs, (x, y, z), turn)


def drum(x, y, z, mat, lying=False):
    r, h = .29, .88
    with Group() as g:
        lathe("Drum", [(r, 0), (r, h), (.001, h)] if Q.level == 2 else [(r * .92, .02), (r, .0), (r + .012, .012), (r, .03), (r, .27), (r + .014, .29), (r, .31), (r, .56), (r + .014, .58), (r, .60), (r, h - .03), (r + .012, h - .012), (r, h), (r * .93, h - .015), (.001, h - .015)], [mat], 28)
        tube("Bung", (.15, 0, h - .02), (.15, 0, h + .01), .03, steel(), 10)
        decal_round((0, 0, 0), r, math.pi / 2, .43, "code3", .14)
    place(g.objs, (x, y, z), 0, 0)


def shelter():
    """An open steel frame with folded roof sheets, gutters, bracing and hanging lamps."""
    for x in (.2, 5.4, 10.6):
        for y in (-7, 1.6):
            z1 = 4.37 - (y + 2.6) * .03      # up to the roof beam
            for s in (-1, 1):           # posts are real I-beams
                box("Post flange", (x, y + s * .10, .3 + z1 / 2), (.20, .022, z1 - .3), grey(), .003)
            box("Post web", (x, y, .3 + z1 / 2), (.02, .18, z1 - .3), grey(), 0)
            box("Post foot", (x, y, .30), (.5, .5, .04), iron(), .006)
            for a in (-.18, .18):
                for b in (-.18, .18):
                    bolt((x + a, y + b, .32), (0, 0, 1), .022)
            box("Post guard", (x, y, .75), (.28, .30, .8), yellow(), .02)
        for s in (-1, 1):
            o = box("Roof beam", (0, 0, s * .12), (.16, 10.2, .022), grey(), .003)
            place([o], (x, -2.6, 4.50), 0, -.03)
        place([box("Roof beam web", (0, 0, 0), (.016, 10.2, .24), grey(), 0)], (x, -2.6, 4.50), 0, -.03)
        tube("Brace", (x, 1.5, 3.4), (x, .2, 4.5), .045, grey(), 10)
        tube("Brace", (x, -6.9, 3.4), (x, -5.6, 4.6), .045, grey(), 10)
    for x0, x1 in ((.2, 5.4), (5.4, 10.6)):  # crossed rods in the back wall
        for a, b in ((.5, 4.4), (4.4, .5)):
            tube("Tie rod", (x0, -7.12, a), (x1, -7.12, b), .014, steel(), 6, caps=False)
    for y in np.linspace(-7.3, 2.1, 7):
        box("Purlin", (5.4, y, 4.83 - (y + 7.6) * .03), (11.2, .07, .10), pale(), .004)
    # One folded sheet per metre, with rounded ribs.
    n = 12
    wide = 11.6 / n
    prof = [(0, 0), (.10, 0), (.14, .045), (.22, .045), (.26, 0), (.60, 0), (.64, .045), (.72, .045), (.76, 0), (1, 0)] if Q.level == 0 else [(0, 0), (1, 0)]
    for i in range(n):
        v = [(-.4 + (i + a) * wide + .003, y, 4.915 + h - (y + 7.6) * .03 + (i % 2) * .004) for y in (-7.95, 2.75) for a, h in prof]
        k = len(prof)
        f = [(j, j + 1, k + j + 1, k + j) for j in range(k - 1)]
        mesh("Roof sheet", v, f, [alu()], angle=30)
        mesh("Roof sheet", [(a, b, c - .012) for a, b, c in v], [q[::-1] for q in f], [alu()], angle=30)
    pipe([(-.35, 2.8, 4.5), (11.1, 2.8, 4.5)], .06, pale(), 10)
    for x in (2.8, 8.0):
        for y in (-4.8, .4):
            tube("Lamp wire", (x, y, 4.7), (x, y, 4.2), .008, dark(), 5)
            lathe("Lamp shade", [(.24, 4.02), (.25, 4.04), (.10, 4.18), (.05, 4.24), (.001, 4.24)], [grey()], 20).location = (x, y, 0)
            lathe("Hanging lamp", [(.001, 4.05), (.20, 4.05)], [lamp()], 16).location = (x, y, 0)


def storage():
    mound(27, 20, .25, 8, tracks=[(-2, 9, -2, -8), (-1, 8, 8, 8)])
    a, b, c, d = sand(), white(), rust(), blue()
    for x, y, up, m, s, tag in ((-9.8, -3.4, 0, a, c, "FOOD"), (-6.9, -3.4, 0, b, d, "PARTS"), (-4.0, -3.4, 0, look("Green box", (.06, .16, .09)), b, "TOOLS"), (-9.8, -3.4, 1, b, c, "MEDICAL"), (-6.9, -3.4, 1, c, b, "FOOD")):
        container((x, y, .27 + up * 2.62), (2.45, 6.1, 2.6), m, 0, s, tag)
    container((-8.6, 5.3, .27), (2.45, 6.1, 2.6), d, math.pi / 2, b, "PARTS", "plate2")
    ladder((-4.0, -.24, .28), 2.5, (0, 1))
    shelter()
    colours = [a, b, c, d, pale(), look("Green box", (.06, .16, .09))]
    for y in (-6.3, -3.2) if Q.level < 2 else (-3.2,):      # the back row hides behind the front one
        for k, z in enumerate((.52, 1.80, 3.08)):
            for s in (-1, 1):
                box("Shelf beam", (5.4, y + s * .66, z - .02), (9.6, .05, .12), rust(), .006)
            mesh("Shelf deck", [(.6, y - .64, z + .04), (10.2, y - .64, z + .04), (10.2, y + .64, z + .04), (.6, y + .64, z + .04)], [(0, 1, 2, 3)], [grate()])
            rnd = random.Random(k * 7 + int(y * 3))
            x = .85
            while x < 9.4:
                w = rnd.choice((.7, .9, 1.15))
                if x + w > 10.0:
                    break
                p = rnd.random()
                if p < .72:
                    h = rnd.choice((.5, .72, .92))
                    crate((x + w / 2, y + rnd.uniform(-.05, .05), z + .07), (w, 1.05, h), rnd.choice(colours), rnd.uniform(-.03, .03), rnd.choice((None, "PARTS", "TOOLS", "FOOD")))
                elif p < .86:
                    for q in (-.3, .3):
                        drum(x + w / 2, y + q, z + .045, rnd.choice((d, c, grey())))
                x += w + .14
        for x in (.6, 3.8, 7.0, 10.2):
            for s in (-.66, .66):
                box("Upright", (x, y + s, 1.95), (.09, .08, 3.4), blue(), .008)
                box("Upright foot", (x, y + s, .27), (.18, .18, .02), iron(), .003)
                if Q.level == 0:
                    for z in np.arange(.5, 3.6, .32):
                        box("Slot", (x, y + s * 1.062, z), (.02, .005, .07), dark(), 0)
            for z0, z1 in ((.4, 1.4), (1.6, 2.6), (2.7, 3.6)):
                tube("Rack brace", (x, y - .64, z0), (x, y + .64, z1), .015, pale(), 6, caps=False)
    for x, y, t, m, tag in ((2.0, 4.7, .1, a, "PARTS"), (3.9, 4.8, -.08, b, "MEDICAL"), (2.2, 6.8, .25, d, "TOOLS"), (7.4, 5.2, .05, a, "FOOD")):
        pallet(x, y, t)
        crate((x, y, .45), (1.3, 1.1, 1.0), m, t, tag)
        net(x, y, .45, (1.3, 1.1, 1.0), t)
    pallet(4.2, 7.0, -.1)
    for i in range(4):
        drum(4.2 + (i % 2 - .5) * .64, 7.0 + (i // 2 - .5) * .62, .44, (d, d, c, grey())[i])
    pallet(7.4, 7.2, 0, (2.4, 1.2))     # spare rover wheels and pipes
    for i in range(7):
        q, k = (i % 4, 0) if i < 4 else (i - 4 + .5, 1)
        tube("Spare pipe", (6.25, 6.8 + q * .24, .56 + k * .2), (8.55, 6.8 + q * .24, .56 + k * .2), .11, steel(), 16)
        tube("Pipe bore", (8.551, 6.8 + q * .24, .56 + k * .2), (8.556, 6.8 + q * .24, .56 + k * .2), .092, dark(), 14)
    bottles((10.6, 4.7, .26), 6, 0, alu(), "oxygen")
    bottles((10.6, 6.0, .26), 6, 0, look("Red bottle", (.42, .05, .03)), "gas")
    # A cable drum on its side stand.
    for s in (-1, 1):
        along((-1.0 + s * .42, 5.6, .98), (0, 5.6, .98), [(-.02, .0), (-.02, .70), (.03, .70), (.03, .0)], [pale()], 32)
        bolts((-1.0 + s * .43, 5.6, .98), (1, 0, 0), .5, 8, .016, .04)
        box("Drum stand", (-1.0 + s * .55, 5.6, .5), (.07, .8, .5), yellow(), .01)
    along((-1.40, 5.6, .98), (0, 5.6, .98), [(q, .50 + (.03 if i % 2 else 0)) for i, q in enumerate(np.linspace(0, .8, 27))], [rubber()], 32)
    box("Sign", (-2.4, 8.9, 1.5), (1.7, .05, .55), dark(), .01)
    decal((-2.4, 8.927, 1.5), (0, 1, 0), "KEEP CLEAR", .30)
    for s in (-1, 1):
        tube("Sign post", (-2.4 + s * .6, 8.85, .2), (-2.4 + s * .6, 8.85, 1.8), .03, steel(), 8)
    light_mast((-2.0, 7.4, .24), 6, (0, -1))
    light_mast((12.4, 2.6, .24), 6, (-.8, .3))
