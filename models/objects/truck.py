"""Cargo truck: 6.2 m long, 3.6 m wide, with an open deck and nobody on board. Our own design.

The wheels are the crew rover's, made smaller. It steers itself with cameras on a mast at the front.
"""
from kit import *
from objects.rover import wheel, tread

VIEWS = [("front", (0, .2, .9), (.75, 1, .35), 9.5), ("back", (0, -.2, .9), (-.75, -1, .4), 9.5), ("side", (0, 0, .9), (1, .05, .1), 9), ("nose", (0, 2.7, 1.3), (.5, 1, .25), 4.2), ("deck", (0, -.4, 1.2), (.4, -.6, 1), 8), ("wheel", (1.6, 1, .7), (1, .5, .15), 3.6)]
BUTTON = ("", (0, .1, .9), (.75, 1, .4), 9.8)

R_, W_, DECK = .60, .50, 1.36
def cream(): return look("Rover shell", (.70, .69, .665), "shell")


def truck():
    g, i_, y = grey(), iron(), yellow()
    for s in (-1, 1):
        box("Frame rail", (s * .62, 0, 1.06), (.13, 5.9, .26), g, .02)
        box("Deck rail", (s * 1.52, -.55, DECK - .08), (.12, 4.7, .16), y, .015)
        decal((s * 1.584, -.55, DECK - .08), (s, 0, 0), "stripes2", .11, wide=4.2)
    for q in np.linspace(-2.75, 2.75, 7):
        box("Cross beam", (0, q, 1.06), (1.2, .10, .16), g, .01)
    for q in np.linspace(-2.7, 1.6, 6):
        box("Deck beam", (0, q, DECK - .11), (3.0, .09, .12), g, .01)
    walkway((0, -.55, DECK), (3.0, 4.7), 0, "", g)
    for s in (-1, 1):                   # locks that hold a cargo box by its corners
        for q in (-.55 - 1.98, -.55 + 1.98):
            box("Box lock", (s * 1.18, q, DECK + .05), (.24, .24, .10), i_, .02)
            along((s * 1.18, q, DECK + .10), (s * 1.18, q, DECK + .18), [(0, 0), (0, .06), (.05, .05), (.08, .02), (.08, 0)], [steel()], 12)
        for q in np.linspace(-2.5, 1.4, 5):
            tube("Strap ring", (s * 1.60, q - .06, DECK - .16), (s * 1.60, q + .06, DECK - .16), .035, steel(), 10)
    # Batteries, electronics and pipes between the axles.
    box("Battery case", (0, -.2, .83), (1.08, 2.6, .30), alu(), .03)
    for q in np.linspace(-1.35, .95, 9) if Q.level < 2 else ():
        box("Battery rib", (0, q, .67), (1.0, .04, .03), alu(), .005)
    box("Pump case", (0, -2.35, .86), (.95, .8, .28), pale(), .025)
    for k, m in enumerate((steel(), brass(), rubber())):
        pipe([(.74 + k * .05, -2.6, .92), (.74 + k * .05, 2.2, .92)], .016, m, 8)
    # The front: a low shell with lamps, bumper, and the camera mast.
    loft_ = [(2.02, .02), (2.10, .0), (2.62, -.10), (2.92, -.30), (3.0, -.44)]
    for (a, da), (b, db) in zip(loft_, loft_[1:]):
        prism("Nose", [(a, .88), (b, .88), (b, 1.62 + db), (a, 1.62 + da)], -1.32, 1.32, cream(), .012).matrix_world = Matrix.Rotation(math.pi / 2, 4, "Z")
    box("Nose seam", (0, 2.08, 1.2), (2.68, .03, .66), dark(), .004)
    box("Bumper", (0, 3.06, .82), (2.7, .14, .26), i_, .04)
    decal((0, 3.132, .82), (0, 1, 0), "stripes2", .17, wide=2.3)
    for s in (-1, 1):
        box("Lamp frame", (s * .98, 3.0, 1.06), (.46, .10, .20), dark(), .02)
        for q in (-.10, .10):
            along((s * .98 + q, 3.04, 1.06), (s * .98 + q, 3.09, 1.06), [(0, .075), (.03, .07), (.03, 0)], [lamp()], 18)
        box("Back lamp", (s * 1.25, -2.96, 1.05), (.22, .05, .12), redlamp(), .01)
        tube("Tow hook", (s * .5, 3.12, .72), (s * .5, 3.2, .72), .05, steel(), 12)
    louvre((0, 2.55, 1.565), (1.1, .42), 6, (0, 0, 1)) if Q.level < 2 else None
    tube("Mast", (0, 2.30, 1.5), (0, 2.30, 2.75), .055, pale(), 14)
    box("Mast head", (0, 2.32, 2.82), (.62, .20, .20), white(), .03)
    for s in (-1, 1):
        camera((s * .2, 2.46, 2.82), 0, 0, .8)
    along((0, 2.30, 2.92), (0, 2.30, 3.08), [(0, 0), (0, .10), (.12, .10), (.16, .07), (.16, 0)], [dark()], 20)
    antenna((-.9, 2.2, 1.6), 1.0)
    box("Back beam", (0, -2.95, 1.02), (2.7, .12, .30), i_, .02)
    number((0, -3.015, 1.03), (0, -1, 0), "07", .2)
    box("Side box", (-1.36, 1.95, .98), (.34, .7, .5), pale(), .03)
    box("Side box", (1.36, 1.95, .98), (.34, .7, .5), pale(), .03)
    # Six wheels on swinging arms.
    with Group() as c:
        box("Upright", (1.18, 0, .78), (.12, .20, .50), i_, .03)
        along((1.12, 0, R_), (1.42, 0, R_), [(0, 0), (0, .14), (.03, .17), (.14, .17), (.16, .12), (.30, .12), (.30, 0)], [i_], 22)
        for q in (-1, 1):
            tube("Arm", (.62, q * .30, .92), (1.16, q * .04, .66), .042, g, 12, .034)
            tube("Arm bush", (.62, q * .30 - .06, .92), (.62, q * .30 + .06, .92), .06, i_, 12)
        tube("Damper", (1.08, .13, .70), (.74, .13, 1.18), .035, steel(), 12)
        tube("Damper sleeve", (.90, .13, .955), (.74, .13, 1.18), .055, rust(), 14)
        sweep(curve((.66, -.1, 1.1), (.95, -.2, 1.3), (1.14, -.2, 1.05), (1.16, -.08, .8), 12), .012, look("Orange cable", (.55, .16, .02), "rubber"), 7) if Q.level == 0 else None
    base = list(c.objs)
    ys = (-2.15, -.15, 1.85)
    copies(base, [Matrix.Translation((0, q, 0)) for q in ys[1:]])
    allc = PARTS[PARTS.index(base[0]):]
    move(base, Matrix.Translation((0, ys[0], 0)))
    mirror(allc)
    with Group() as w:
        wheel(R_, W_, 34, 9)
    rnd = random.Random(9)
    spots = []
    for s in (1, -1):
        for q in ys:
            m = Matrix.Translation((s * 1.54, q, R_)) @ Matrix.Rotation(rnd.uniform(0, 6), 4, "X")
            spots.append(m @ (Matrix() if s > 0 else Matrix.Rotation(math.pi, 4, "Z")))
    copies(w.objs, spots[1:])
    move(w.objs, spots[0])
