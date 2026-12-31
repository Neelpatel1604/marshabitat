"""Cuts the driving area out of the measured PM-1 heights and orbit photos.

Usage: python tools/ground.py [folder with the source files]      (default ../../mars-data/close)
Writes ground/: heights.bin and far.bin (float32 metres, north row first), photo.png, far.png, ground.json.
Source: HiRISE stereo heights DTEEC_059507_2155_058795_2155_A01 with its orthophoto, and the 25 cm
photo ESP_059507_2155 (NASA/JPL/University of Arizona). Nothing is drawn in. What is changed: heights are
smoothed over about 1 m to calm stereo noise, and the photo's own sunlight is taken out, as the game has its own sun.
The photo is black and white: one ground colour is put over it, taken from pictures by the rovers.
"""
import json, math, sys, time
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent.parent / "mars-data" / "close"
OUT = ROOT / "ground"; OUT.mkdir(exist_ok=True)
R, SIZE, FAR = 3396190.0, 2048, 6144
CX, CY = 9718194.0, 2087241.0                       # middle of the area, in the files' own metres
LAT, LON = math.degrees(CY / R), math.degrees(CX / R)
K = math.cos(math.radians(LAT))                     # the files stretch east-west by 1/K

def cut(name, size, step, move=None):
    """A true-scale square round the middle, one value per step metres (at cell middles, or on corners if move is None)."""
    im = Image.open(SRC / name); t = im.tag_v2
    r, (x0, y0) = t[33550][0], t[33922][3:5]
    c, l, w, h = (CX - x0) / r, (y0 - CY) / r, size / 2 / K / r + 250 / r, size / 2 / r + 250 / r
    box = (max(0, int(c - w)), max(0, int(l - h)), min(im.width, int(c + w)), min(im.height, int(l + h)))
    a = np.asarray(im.crop(box)).astype(np.float32)
    if im.mode == "F": a[a < -1e5] = np.nan
    n = int(size / step)
    q = (np.arange(n + 1) * step if move is None else (np.arange(n) + .5) * step) - size / 2
    e, s = np.meshgrid(q, q)
    if move is not None and np.ndim(move): e, s = e + move[0], s + move[1]
    a = cv2.GaussianBlur(a, (0, 0), max(.01, .45 * step / r)) if step > 1.5 * r else a
    return cv2.remap(a, (c + e / K / r - box[0] - .5).astype(np.float32), (l + s / r - box[1] - .5).astype(np.float32), cv2.INTER_CUBIC if step < 4 else cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)

def even(a, s):
    m = cv2.GaussianBlur(a, (0, 0), s); d = np.sqrt(cv2.GaussianBlur((a - m) ** 2, (0, 0), s)) + 1e-3
    return np.clip((a - m) / d * 40 + 128, 0, 255).astype(np.uint8)

def lined_up(name, ortho):
    """How far a photo is from the orthophoto at each metre. The plain photos lean on slopes, so this varies."""
    f = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); f.setFinestScale(0)
    a, whole = even(ortho, 12), [0.0, 0.0]
    for _ in range(2):                  # first the shift of the whole photo, so that every place has its match
        b = even(cut(name, SIZE, 1, np.zeros((2, SIZE, SIZE)) + np.array(whole)[:, None, None]), 12)
        (dx, dy), _ = cv2.phaseCorrelate(a.astype(np.float32), b.astype(np.float32), cv2.createHanningWindow(a.shape[::-1], cv2.CV_32F))
        whole = [whole[0] + dx, whole[1] + dy]
    b = even(cut(name, SIZE, 1, np.zeros((2, SIZE, SIZE)) + np.array(whole)[:, None, None]), 12); dx, dy = whole
    fl = f.calc(a, b, None)
    fl = np.dstack([cv2.GaussianBlur(cv2.medianBlur(fl[..., i], 5), (0, 0), 8) for i in (0, 1)])
    y, x = np.mgrid[:SIZE, :SIZE].astype(np.float32)
    c = cv2.remap(b, x + fl[..., 0], y + fl[..., 1], cv2.INTER_LINEAR)
    print(f"{name}: moved {dx:.1f}, {dy:.1f} m; match {np.corrcoef(a.ravel(), b.ravel())[0, 1]:.2f} -> {np.corrcoef(a.ravel(), c.ravel())[0, 1]:.2f}", flush=True)
    return fl + np.array(whole, np.float32)

t0 = time.time()
h = cv2.GaussianBlur(cut("pm1-1m_dtm.tif", SIZE, 1), (0, 0), .9)
far = cut("pm1-1m_dtm.tif", FAR, 12)
bad = ~np.isfinite(far)
print("heights", h.min(), h.max(), "missing", np.isnan(h).sum(), bad.sum())
if bad.any(): far = cv2.inpaint(np.nan_to_num(far, nan=float(np.nanmean(far))), bad.astype(np.uint8), 3, cv2.INPAINT_NS)
base = float(h[SIZE // 2, SIZE // 2])
(h - base).astype("<f4").tofile(OUT / "heights.bin"); (far - base).astype("<f4").tofile(OUT / "far.bin")

ortho = cut("pm1-1m_orthoimage.tif", SIZE, 1, 0)
def big(m, n): return cv2.resize(m, (n, n), interpolation=cv2.INTER_LINEAR)
N = SIZE * 4
fl = lined_up("pm1-059507-core.tif", ortho)
grey = cut("pm1-059507-core.tif", SIZE, .25, (big(fl[..., 0], N), big(fl[..., 1], N)))

# Take the photo's sunlight out: fit brightness to the slope of the ground, then divide by that fit.
gy, gx = np.gradient(cv2.GaussianBlur(h, (0, 0), 1.2)); nz = 1 / np.sqrt(1 + gx**2 + gy**2)
mid = lambda a: (a[1:, 1:] + a[:-1, :-1] + a[1:, :-1] + a[:-1, 1:]) / 4
n = [mid(nz), mid(-gx * nz), mid(-gy * nz)]
g1 = cv2.resize(grey, (SIZE, SIZE), interpolation=cv2.INTER_AREA)
A = np.stack([v.ravel()[::7] for v in n], 1); k, *_ = np.linalg.lstsq(A, g1.ravel()[::7], rcond=None)
sun = np.maximum(sum(q * v for q, v in zip(k, n)), .35 * k[0])
print("sunlight fit", np.round(k, 1), "explains", round(float(np.corrcoef(sun.ravel(), g1.ravel())[0, 1]), 2))
flat = grey / big(sun, N)
lo, hi = np.percentile(flat[::9, ::9], [.5, 99.5]); print("range left", lo, hi)
TONE = np.array([.50, .285, .165], np.float32)      # average ground colour, linear light
lin = np.clip(flat, .3, 2.2)[..., None] * TONE
save = lambda f, a: cv2.imwrite(str(OUT / f), (np.clip(a, 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8)[..., ::-1], [cv2.IMWRITE_PNG_COMPRESSION, 4])
save("photo.png", lin)
fo = cut("pm1-1m_orthoimage.tif", FAR, 3, 0); gy, gx = np.gradient(cv2.resize(far, (FAR // 3, FAR // 3), interpolation=cv2.INTER_CUBIC), 3)
nz = 1 / np.sqrt(1 + gx**2 + gy**2); fs = np.maximum(k[0] * nz - k[1] * gx * nz - k[2] * gy * nz, .35 * k[0])
ok = fo > 0; fv = np.where(ok, fo * g1.mean() / ortho.mean() / fs, 1)
save("far.png", np.clip(fv, .3, 2.2)[..., None] * TONE)
(OUT / "ground.json").write_text(json.dumps(dict(size=SIZE, far=FAR, far_step=12, lat=round(LAT, 4), lon=round(LON, 4), base=round(base, 1), low=float(h.min() - base), high=float(h.max() - base)), indent=1))
print(f"{time.time() - t0:.0f} s")
