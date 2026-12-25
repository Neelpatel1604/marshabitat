"""Cut the 25 cm HiRISE photo of the site into 512 px tiles, levels 11 to 16."""
import io
import json
import os
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import rasterio
from PIL import Image

from common import *

SRC = ROOT / "data" / "red_a.npy"
PX = 512


def geo():
    with rasterio.open(RAW / "site_red_a.jp2") as d:
        cs = d.crs.to_dict()
        m = np.pi / 180 * (cs.get("R") or cs.get("a"))
        k = m * np.cos(np.radians(cs["lat_ts"]))
        w = cs["lon_0"] + d.bounds.left / k - 360
        return w, d.bounds.top / m, d.res[0] / k, d.res[1] / m, d.width, d.height


def unpack():
    if SRC.exists():
        return
    with rasterio.Env(GDAL_NUM_THREADS="ALL_CPUS"), rasterio.open(RAW / "site_red_a.jp2") as d:
        out = np.lib.format.open_memmap(SRC, "w+", "u1", (d.height, d.width))
        for r in range(0, d.height, 4096):
            h = min(4096, d.height - r)
            out[r:r + h] = d.read(1, window=((r, r + h), (0, d.width)))
        out.flush()


def shrink(a, n):
    h, w = a.shape[0] // n * n, a.shape[1] // n * n
    b = a[:h, :w].reshape(h // n, n, w // n, n)
    out = b.mean((1, 3))
    out[(b == 0).any((1, 3))] = 0                        # keep missing areas missing
    return out.astype(np.uint8)


def job(a):
    name, keys, (lo, hi) = a
    w0, n0, dx, dy, W, H = geo()
    blobs = {}
    for z, x, y in keys:
        s = width(z) / PX
        n = 1
        while n * 2 * dy < s * 1.01:
            n *= 2
        src = np.load(SRC if n == 1 else ROOT / "data" / f"red_{n}.npy", mmap_mode="r")
        c = (-180 + x * width(z) + (np.arange(PX) + .5) * s - w0) / (dx * n) - .5
        r = (n0 - (90 - y * width(z) - (np.arange(PX) + .5) * s)) / (dy * n) - .5
        c0, r0 = np.floor(c).astype(int), np.floor(r).astype(int)
        inside = np.outer((r0 >= 0) & (r0 < src.shape[0] - 1), (c0 >= 0) & (c0 < src.shape[1] - 1))
        if not inside.any():
            continue
        cc, rr = np.clip(c0, 0, src.shape[1] - 2), np.clip(r0, 0, src.shape[0] - 2)
        win = np.asarray(src[rr[0]:rr[-1] + 2, cc[0]:cc[-1] + 2]).astype(np.float32)
        ri, ci = rr - rr[0], cc - cc[0]
        fr, fc = (r - r0)[:, None], (c - c0)[None, :]
        q = [win[np.ix_(ri + i, ci + j)] for i in (0, 1) for j in (0, 1)]
        v = (q[0] * (1 - fc) + q[1] * fc) * (1 - fr) + (q[2] * (1 - fc) + q[3] * fc) * fr
        ok = inside & np.logical_and.reduce([t > 0 for t in q])
        if not ok.any():
            continue
        v = np.where(ok, np.clip(48 + (v - lo) / (hi - lo) * 200, 40, 255), 0).astype(np.uint8)
        f = io.BytesIO()
        Image.fromarray(v).save(f, "JPEG", quality=80)
        blobs[f"{z}/{x}/{y}"] = (f.getvalue(), [])
    if blobs:
        write_pack(OUT / "detail" / f"{name}.bin", blobs)
    return (name, len(blobs)) if blobs else None


if __name__ == "__main__":
    unpack()
    full = np.load(SRC, mmap_mode="r")
    n, prev = 2, full
    while n <= 64:
        p = ROOT / "data" / f"red_{n}.npy"
        if not p.exists():
            rows = [shrink(np.asarray(prev[r:r + 4096]), 2) for r in range(0, prev.shape[0] - 1, 4096)]
            np.save(p, np.concatenate(rows))
        prev = np.load(p, mmap_mode="r")
        n *= 2
    s = np.load(ROOT / "data" / "red_16.npy")
    s = s[s > 0]
    lo, hi = np.percentile(s, [.5, 99.5])
    mean = float(np.clip(48 + (s - lo) / (hi - lo) * 200, 40, 255).mean() / 255)
    w0, n0, dx, dy, W, H = geo()
    box = (w0, n0 - H * dy, w0 + W * dx, n0)
    jobs = defaultdict(list)
    for z in range(11, 17):
        x0, y0, x1, y1 = tile_range(z, *box)
        for y in range(y0, y1):
            for x in range(x0, x1):
                jobs[pack_name(DETAIL_BANDS, z, x, y)].append((z, x, y))
    with ProcessPoolExecutor(max(1, os.cpu_count() // 2)) as ex:
        done = [r for r in ex.map(job, [(k, v, (lo, hi)) for k, v in jobs.items()]) if r]
    (OUT / "detail.json").write_text(json.dumps({
        "bands": DETAIL_BANDS, "packs": sorted(d[0] for d in done), "mean": round(mean, 4)}))
    mb = sum(p.stat().st_size for p in (OUT / "detail").glob("*.bin")) / 1e6
    print("tiles", sum(d[1] for d in done), "packs", len(done), "MB", round(mb, 1), "mean", round(mean, 3))
