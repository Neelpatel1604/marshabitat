"""Reads windows of MESA, the 18 m height map of Mars by MIT (CC BY 4.0), and its 6 m photos, straight from the public store.

MESA's heights are estimated by a trained model from single orbit photos and fitted to laser heights. They are not measured.
scripts/mesa.gd does the same in the game. https://registry.opendata.aws/mesa-mars-dem/
"""
import zlib, urllib.request
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
import numpy as np

URL = "https://planetarydems.s3.us-west-2.amazonaws.com/mars/mesa/v1/"
K = np.pi / 180 * 3396190                       # metres in a degree
# Width and height in points, then where the lists of piece positions and piece sizes begin, for each coarser copy.
DEM = ("dem/mesa_mars_dem_18m_v1.tif", 4, [(1185494, 592747, 616, 21456040), (592747, 296373, 32185652, 37549508), (296373, 148186, 40231752, 41575032), (148186, 74093, 42246988, 42583388), (74093, 37046, 42751904, 42836584)])
PHOTO = ("ctx_image/mesa_ctx_image_6m_v1.tif", 1, [(3556482, 1778241, 616, 193071640), (1778241, 889120, 289608652, 337883356), (889120, 444560, 362021024, 374096648), (444560, 222280, 380134780, 383158900), (222280, 111140, 384671280, 385429920)])

def read(f, a, n):
    return urllib.request.urlopen(urllib.request.Request(URL + f, headers={"Range": f"bytes={a}-{a + n - 1}"}), timeout=40).read()

@lru_cache(None)
def piece(kind, k, col, row):
    f, size, copies = DEM if kind == "dem" else PHOTO
    w, h, places, sizes = copies[k]; n = row * -(-w // 512) + col
    a, b = int.from_bytes(read(f, places + n * 8, 8), "little"), int.from_bytes(read(f, sizes + n * 4, 4), "little")
    if not b: return np.zeros((512, 512), "f4")
    raw = np.frombuffer(zlib.decompress(read(f, a, b)), "u1").reshape(512, 512 * size)
    raw = np.cumsum(raw, 1, dtype="u1")
    if size == 1: return raw.astype("f4")
    return raw.reshape(512, 4, 512).transpose(0, 2, 1).copy().view(">f4")[..., 0].astype("f4")

def window(kind, k, x0, y1, x1, y0):
    """Points between these edges, in metres (longitude and latitude times K). Gives the points, the first one's middle, and the step."""
    w, h = (DEM if kind == "dem" else PHOTO)[2][k][:2]; sx, sy = 360 * K / w, 180 * K / h
    c0, c1, r0, r1 = int((x0 + 180 * K) / sx) - 2, int((x1 + 180 * K) / sx) + 3, int((90 * K - y1) / sy) - 2, int((90 * K - y0) / sy) + 3
    todo = [(c, r) for r in range(r0 // 512, r1 // 512 + 1) for c in range(c0 // 512, c1 // 512 + 1)]
    with ThreadPoolExecutor(8) as ex: got = dict(zip(todo, ex.map(lambda t: piece(kind, k, *t), todo)))
    a = np.block([[got[c, r] for c in range(c0 // 512, c1 // 512 + 1)] for r in range(r0 // 512, r1 // 512 + 1)])
    a = a[r0 - r0 // 512 * 512:][:r1 - r0, c0 - c0 // 512 * 512:][:, :c1 - c0]
    return a, ((c0 + .5) * sx - 180 * K, 90 * K - (r0 + .5) * sy), (sx, sy)
