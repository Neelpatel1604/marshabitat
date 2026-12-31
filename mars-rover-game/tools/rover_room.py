"""How far each wheel can steer and move before it or its guard cuts into the body or the next wheel. Run: python tools/rover_room.py"""
import json, struct
from pathlib import Path
import numpy as np
raw = (Path(__file__).resolve().parent.parent / "rover/rover.bin").read_bytes()
n = struct.unpack("<I", raw[:4])[0]; head = json.loads(raw[4:4 + n]); at = 4 + n; P = {}
rnd = np.random.default_rng(1)
for name, pieces in head["groups"].items():
    out = []
    for kind, v, c in pieces:
        p = np.frombuffer(raw, "<f4", v * 3, at).reshape(-1, 3); at += v * 52
        t = p[np.frombuffer(raw, "<u4", c, at).reshape(-1, 3)]; at += c * 4
        area = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) / 2
        k = rnd.choice(len(t), int(area.sum() * 2500) + 1, p=area / area.sum()); u = rnd.random((len(k), 2)); u[u.sum(1) > 1] = 1 - u[u.sum(1) > 1]
        out.append(t[k, 0] + (t[k, 1] - t[k, 0]) * u[:, :1] + (t[k, 2] - t[k, 0]) * u[:, 1:])
    P[name] = np.concatenate(out)
def local(p, z, lift, a):
    "points as the right-hand knuckle at z sees them; a > 0 is left"
    q = p - [1.7, lift, z]; c, s = np.cos(a), np.sin(a)
    return np.stack([q[:, 0] * c - q[:, 2] * s + 1.7 - 2.2, q[:, 1] - .85, q[:, 0] * s + q[:, 2] * c], 1)
def hits(p, z, lift, a):
    q = local(p, z, lift, a); r = np.hypot(q[:, 1], q[:, 2]); up = np.degrees(np.arctan2(q[:, 1], np.abs(q[:, 2])))
    return int(((abs(q[:, 0]) < .36) & (r < .90)).sum()), int(((abs(q[:, 0]) < .40) & (r > .96) & (r < 1.02) & (up > 27)).sum())
body = P["body"][P["body"][:, 0] > .3]
for z in (-2, 0, 2):
    print("wheel at", z)
    for lift in (-.3, 0, .15, .2, .25, .3, .35):
        print(f"  travel {lift:+.2f}:", " ".join(f"{d}:{'ok' if sum(h := hits(body, z, lift, np.radians(d))) < 4 else h}" for d in (-42, -35, -30, -25, -20, -10, 0, 10, 20, 25, 30, 35, 42)))
print("front wheel against the middle one (middle straight, both at rest / front .3 lower / .3 higher)")
mid = np.concatenate([P["knuckle3"], P["wheel"] + [2.2, .85, 0]])
for d in (-42, -35, -30, -20, 0, 20, 30, 35, 42): print(" ", d, [hits(mid, -2, l, np.radians(d)) for l in (0, -.3, .3)])
print("crab: both turned"); 
for d in (-42, -35, -25, 25, 35, 42):
    a = np.radians(d); q = mid - [1.7, 0, 0]; c, s = np.cos(a), np.sin(a)
    m = np.stack([q[:, 0] * c + q[:, 2] * s + 1.7, q[:, 1], -q[:, 0] * s + q[:, 2] * c], 1); print(" ", d, hits(m, -2, 0, a))
