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


PLANET = ROOT.parent / "mars-data" / "close" / "planet"
_sheets = {}


def _sheet(z, x, y):
    """One 512-cell sheet of the joined Mars Express and MOLA heights, or a piece of a coarser one where it is damaged."""
    if (z, x, y) not in _sheets:
        f, a = PLANET / f"{z}-{x}-{y}.f32", None
        if f.exists():
            a = np.fromfile(f, "<f4").reshape(513, 513)
            i = np.arange(0, 513, 8)
            m = sample_mola(-180 + (x + i / 512) * width(z), 90 - (y + i / 512) * width(z))
            if np.sqrt(((a[np.ix_(i, i)] - m) ** 2).mean()) > 90 + .5 * m.std():
                print("  heights of another place in sheet", z, x, y)
                a = None
        if a is None:
            assert z > 3, f"no good heights for {z} {x} {y}, run pipeline/get_planet_heights.mjs"
            r, c = np.meshgrid(np.arange(513) / 2 + (y & 1) * 256, np.arange(513) / 2 + (x & 1) * 256, indexing="ij")
            a = nd.map_coordinates(_sheet(z - 1, x >> 1, y >> 1), [r, c], order=3, mode="nearest", output=np.float32)
        _sheets[z, x, y] = a
    return _sheets[z, x, y]


def sample_planet(lons, lats):
    """Planet heights about every 163 m, the same ones that the app shows everywhere else."""
    w = width(7)
    c, r = (lons + 180) / w * 512, (90 - lats) / w * 512
    c0, r0 = int(np.floor(c.min())) - 2, int(np.floor(r.min())) - 2
    c1, r1 = int(np.ceil(c.max())) + 3, int(np.ceil(r.max())) + 3
    win = np.empty((r1 - r0, c1 - c0), np.float32)
    for y in range(r0 >> 9, ((r1 - 1) >> 9) + 1):
        for x in range(c0 >> 9, ((c1 - 1) >> 9) + 1):
            i0, i1, j0, j1 = max(r0, y * 512), min(r1, y * 512 + 512), max(c0, x * 512), min(c1, x * 512 + 512)
            win[i0 - r0:i1 - r0, j0 - c0:j1 - c0] = _sheet(7, x % 256, y)[i0 - y * 512:i1 - y * 512, j0 - x * 512:j1 - x * 512]
    win = nd.gaussian_filter(win, .7)                    # the source holds whole metres, which would show as terraces
    rr, cc = np.meshgrid(r - r0, c - c0, indexing="ij")
    return nd.map_coordinates(win, [rr, cc], order=3, mode="nearest", output=np.float32)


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
