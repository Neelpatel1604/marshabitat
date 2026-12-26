"""Planet heights and a sheet of height tiles, shared by the base and the mission sites."""
import numpy as np
from scipy import ndimage as nd

from common import *

_mola = None


def sample_mola(lons, lats, order=1):
    global _mola
    if _mola is None:
        a = np.fromfile(RAW / "megt32.img", ">i2").reshape(5760, 11520).astype(np.float32)
        a = np.roll(a, 5760, axis=1)                     # 0..360E -> -180..180
        _mola = np.pad(np.pad(a, ((4, 4), (0, 0)), mode="edge"), ((0, 0), (4, 4)), mode="wrap")
    c = (lons + 180) * 32 - 0.5 + 4
    r = np.clip((90 - lats) * 32 - 0.5, -0.5, 5759.5) + 4
    c0, r0 = max(int(c.min()) - 6, 0), max(int(r.min()) - 6, 0)
    win = _mola[r0:int(r.max()) + 8, c0:int(c.max()) + 8]
    rr, cc = np.meshgrid(r - r0, c - c0, indexing="ij")
    return nd.map_coordinates(win, [rr, cc], order=order, mode="nearest", output=np.float32)


class Grid:
    """Samples on tile corners for tiles x0..x1, y0..y1 at level z, plus a border."""

    def __init__(self, z, x0, y0, x1, y1):
        self.z, self.x0, self.y0, self.x1, self.y1 = z, x0, y0, x1, y1
        s = width(z) / CELLS
        self.lons = -180 + x0 * width(z) + s * np.arange(-1, (x1 - x0) * CELLS + 2)
        self.lats = 90 - y0 * width(z) - s * np.arange(-1, (y1 - y0) * CELLS + 2)
        self.v = None

    def half(self):
        g = Grid(self.z - 1, self.x0 // 2, self.y0 // 2, (self.x1 + 1) // 2, (self.y1 + 1) // 2)
        assert self.x0 % 2 == 0 and self.y0 % 2 == 0
        b = nd.convolve1d(self.v, [.25, .5, .25], axis=0, mode="nearest")
        b = nd.convolve1d(b, [.25, .5, .25], axis=1, mode="nearest")
        p = np.pad(b, 1, mode="edge")                    # adds the coarser border
        g.v = p[::2, ::2][: len(g.lats), : len(g.lons)]
        return g

    def tiles(self, keep=lambda *b: True):
        w = width(self.z)
        for y in range(self.y0, self.y1):
            for x in range(self.x0, self.x1):
                if keep(-180 + x * w, 90 - (y + 1) * w, -180 + (x + 1) * w, 90 - y * w):
                    r, c = (y - self.y0) * CELLS, (x - self.x0) * CELLS
                    yield x, y, self.v[r:r + SIDE, c:c + SIDE]


def packed_heights(t):
    """One tile as 16-bit steps between its lowest and highest point."""
    assert t.shape == (SIDE, SIDE), t.shape
    lo, hi = float(t.min()), float(t.max())
    sc = max((hi - lo) / 65535, 1e-6)
    return np.round((t - lo) / sc).astype("<u2").tobytes(), [round(lo, 4), sc]
