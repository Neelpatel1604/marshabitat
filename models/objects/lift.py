"""The platform that brings cargo down from a Starship. It shares its origin with the ship and hangs on the ship's four ropes.

SpaceX has not shown how it will unload on Mars. This is our own design, sized so that the crew rover fits.
"""
from kit import *

VIEWS = [("whole", (0, 8, .9), (.8, 1, .45), 13), ("corner", (2.6, 10.6, .9), (.9, 1, .3), 4), ("under", (0, 8, .5), (.8, 1, -.1), 12)]
BUTTON = ("", (0, 8, .9), (.8, 1, .45), 13)

W, D, TOP = 5.2, 6.3, .62               # deck size and its height when it stands on the ground
MID = 4.72 + D / 2


def lift():
    y0, y1 = MID - D / 2, MID + D / 2
    y = yellow()
    walkway((0, MID, TOP), (W, D), 0, "", y)
    for s in (-1, 1):                   # tracks that carry wheels
        for k in (-1, 1):
            box("Wheel track", (s * 1.45 + k * .42, MID, TOP + .012), (.10, D - .2, .03), alu(), .004)
        for q in np.arange(y0 + .25, y1 - .1, .34) if Q.level == 0 else ():
            box("Track rung", (s * 1.45, q, TOP + .014), (.78, .05, .026), alu(), .004)
        box("Side beam", (s * (W / 2 + .03), MID, TOP - .12), (.14, D, .30), y, .015)
        railing([(s * (W / 2 - .02), y0 + .3, TOP + .02), (s * (W / 2 - .02), y1 - .3, TOP + .02)], 1.1)
        decal((s * (W / 2 + .102), MID, TOP - .12), (s, 0, 0), "stripes2", .20, wide=4.4)
        for r in (5.3, 10.6):           # guides that run on the ropes
            box("Rope guide", (s * 2.72, r, TOP + .45), (.26, .30, 1.3), iron(), .03)
            for z in (TOP + .02, TOP + .9):
                tube("Guide wheel", (s * 2.72 - .05, r + .19, z), (s * 2.72 + .05, r + .19, z), .11, rubber(), 16)
                tube("Guide wheel", (s * 2.72 - .05, r - .19, z), (s * 2.72 + .05, r - .19, z), .11, rubber(), 16)
            box("Lift lamp", (s * 2.72, r, TOP + 1.16), (.14, .14, .10), lamp(), .01)
        for r in (y0 + .5, y1 - .5):
            box("Lift foot", (s * 2.1, r, TOP - .36), (.30, .30, .42), iron(), .02)
            box("Foot pad", (s * 2.1, r, TOP - .59), (.52, .52, .07), iron(), .02)
    cabinet((2.30, y0 + .55, TOP), (.34, .30, 1.15), grey(), math.pi / 2)
    prism("Ramp", [(0, TOP), (0, TOP - .10), (1.7, -.06), (1.7, .02)], -2.35, 2.35, steel(), .01).matrix_world = Matrix.Translation((0, y1 + .04, 0)) @ Matrix.Rotation(math.pi / 2, 4, "Z")
    for q in np.linspace(.2, 1.55, 7) if Q.level < 2 else ():
        box("Ramp grip", (0, y1 + .04 + q, TOP - q * .352 + .012), (4.5, .05, .03), alu(), .005)
    decal((0, y1 + .035, TOP - .08), (0, 1, 0), "stripes2", .12, wide=4.4, lift=.012)
