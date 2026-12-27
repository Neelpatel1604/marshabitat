"""Communications antenna: a 5 m dish that talks to Earth and to orbiters, and a mast for radio round the base. Our own design."""
from kit import *

VIEWS = [("whole", (0, 0, 3.8), (.75, 1, .2), 19), ("back", (0, 0, 3.8), (-.7, -1, .25), 19), ("dish", (0, .4, 4.6), (.5, 1, .15), 9), ("base", (0, 0, 1), (.8, 1, .35), 9)]
BUTTON = ("", (0, 0, 4), (.75, 1, .2), 19)


def antenna():
    from kit import antenna as whip
    mound(9, 9, .12, 21)
    g, i_ = grey(), iron()
    # Ground frame on four screw feet.
    for s in (-1, 1):
        box("Ground beam", (s * 1.45, 0, .42), (.22, 4.2, .28), g, .02)
        box("Ground beam", (0, s * 1.45, .42), (4.2, .22, .28), g, .02)
        for t in (-1, 1):
            c = Vector((s * 2.0, t * 2.0, 0))
            tube("Brace", (s * 1.45, t * 1.45, .42), c + Vector((0, 0, .5)), .07, g, 12)
            tube("Foot screw", c + Vector((0, 0, .05)), c + Vector((0, 0, .85)), .05, steel(), 14)
            along(c - Vector((0, 0, .3)), c + Vector((0, 0, .16)), [(0, .36), (.36, .36), (.42, .3), (.46, .12), (.46, 0)], [i_], 24)
            tube("Pedestal leg", (s * 1.35, t * 1.35, .5), (s * .36, t * .36, 2.35), .075, white(), 14)
    # Pedestal with the turning ring.
    along((0, 0, .5), (0, 0, 3.0), [(0, 0), (0, .62), (.10, .62), (.14, .48), (1.7, .40), (1.75, .56), (1.95, .56), (2.0, .50), (2.25, .50), (2.3, .42), (2.5, .42), (2.5, 0)], [white()], 40)
    bolts((0, 0, 2.45), (0, 0, 1), .53, 20, .02, .02)
    decal_round((0, 0, 0), .455, math.radians(60), 1.5, "danger", .22)
    for s in (-1, 1):                   # yoke
        prism("Yoke", [(s * .42, 2.75), (s * .62, 2.75), (s * .78, 3.9), (s * .60, 3.9)][::s], -.20, .20, white(), .02)
        tube("Yoke bearing", (s * .56, 0, 3.8), (s * .86, 0, 3.8), .24, i_, 24)
        bolts((s * .865, 0, 3.8), (s, 0, 0), .18, 8, .018, .02)
    tube("Tilt axle", (-.7, 0, 3.8), (.7, 0, 3.8), .11, steel(), 18)
    tube("Tilt ram", (.0, -.32, 2.9), (.0, -.75, 3.7), .06, steel(), 12)
    box("Drive case", (0, -.42, 2.86), (.5, .42, .40), pale(), .03)
    # The dish, on a hub that turns with it.
    r = 2.5
    dish((0, .42, 4.25), r, 0, -.62)
    box("Dish hub", (0, .05, 3.86), (.86, .55, .60), pale(), .05)
    # Radio cabinets with cooling, and cables up the pedestal.
    cabinet((1.42, -1.1, .56), (.75, .5, 1.45), white(), math.pi / 2)
    cabinet((1.42, -.3, .56), (.6, .5, 1.1), pale(), math.pi / 2)
    crate((-1.4, -.9, .56), (.7, 1.0, .62), sand(), 0, "PARTS")
    cable_run([(1.2, -.7, .62), (.7, -.62, .60), (.46, -.45, .7), (.44, -.40, 2.4)], 4, .02)
    # Mast for the base: three panel aerials, whips and a warning lamp.
    m = Vector((-1.75, 1.2, 0))
    tube("Mast", m + Vector((0, 0, .3)), m + Vector((0, 0, 8.4)), .075, white(), 16, .05)
    box("Mast foot", m + Vector((0, 0, .34)), (.55, .55, .10), i_, .02)
    for z in (3.2, 5.8):
        along(m + Vector((0, 0, z)), m + Vector((0, 0, z + .12)), [(0, .07), (0, .12), (.12, .12), (.12, .07)], [i_], 18)
    for k in range(3):
        a = TAU * k / 3 + .4
        with Group() as gp:
            box("Panel aerial", (0, .30, 7.0), (.26, .10, 1.25), shell(), .03)
            for z in (6.6, 7.4):
                tube("Panel arm", (0, .05, z), (0, .27, z), .025, i_, 10)
        place(gp.objs, m, a)
    for q in (-.35, .35):
        tube("Whip arm", m + Vector((0, 0, 8.05)), m + Vector((q, 0, 8.05)), .022, i_, 8)
        whip(m + Vector((q, 0, 8.05)), 1.0)
    along(m + Vector((0, 0, 8.4)), m + Vector((0, 0, 8.6)), [(0, 0), (0, .07), (.14, .07), (.2, .03), (.2, 0)], [redlamp()], 16)
    for a in (.5, 2.6, 4.7):            # guy wires
        q = m + Vector((math.cos(a) * 1.5, math.sin(a) * 1.5, .1))
        tube("Guy wire", m + Vector((0, 0, 5.86)), q, .010, steel(), 6)
        box("Wire anchor", q, (.22, .22, .16), i_, .02)
    light_mast((1.9, 1.6, 0), 3.6, (-1, -1))
