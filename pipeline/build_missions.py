"""Turn the collected mission data into what the app loads.

Reads ../mars-data/missions (see BRIEF.md there) and writes src/missions/data/*.json
and one picture file per named stop, plus small pictures for the other stops,
in public/tiles/missions.
"""
import hashlib
import io
import json
import os
import re
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image

from common import *

SRC = Path(os.environ.get("MISSIONS") or ROOT.parent / "mars-data" / "missions")
DATA = ROOT / "src" / "missions" / "data"
PICS = OUT / "missions"
ORDER = ["curiosity", "perseverance", "ingenuity", "opportunity", "spirit", "insight", "phoenix", "pathfinder", "viking1", "viking2"]
MOST = {"rover": 6, "helicopter": 6, "lander": 12}         # pictures kept for one named stop
NAMES = {"curiosity": "Curiosity", "ingenuity": "Ingenuity helicopter", "opportunity": "Opportunity", "spirit": "Spirit", "pathfinder": "Pathfinder and Sojourner", "viking1": "Viking 1", "viking2": "Viking 2", "schiaparelli": "Schiaparelli", "zhurong": "Zhurong"}
SMALL = 40                                               # drive stops that share one file
Image.MAX_IMAGE_PIXELS = None


def load(p, default=None):
    return json.loads(p.read_text(encoding="utf8")) if p.exists() else default


def shrink(job):
    path, wide, small = job
    im = Image.open(path).convert("RGB")
    if small:
        im.thumbnail((1400, 420) if im.width > 2 * im.height else (560, 560), Image.LANCZOS)
    elif wide:
        im.thumbnail((4096, 1100), Image.LANCZOS)
    else:
        im.thumbnail((1400, 1400), Image.LANCZOS)
    b = io.BytesIO()
    im.save(b, "JPEG", quality=68 if small else 76, optimize=True, progressive=True)
    return b.getvalue(), im.width, im.height


def tidy(t):
    return re.sub(r"[ \t]+", " ", t).strip() or None if t else None


def short(t, n=420):
    """Whole sentences only, up to about n letters."""
    t = tidy(t and t.replace("\n", " "))
    if not t or len(t) <= n:
        return t
    cut = max(t.rfind(e, 0, n) for e in (". ", "? ", "! "))
    return t[:cut + 1] if cut > 60 else t[:n].rsplit(" ", 1)[0] + "…"


def where(t):
    """How a position is known, without the file codes."""
    t = tidy(t) or ""
    log = re.search(r"\((-?[\d.]+) m north, (-?[\d.]+) m east\), (log|position)", t)
    if log:
        n, e = float(log[1]), float(log[2])
        how = "set by the team from the lander's pictures" if log[3] == "log" else "reported by the rover itself, counting its wheel turns"
        return f"{abs(n):g} m {'north' if n >= 0 else 'south'} and {abs(e):g} m {'east' if e >= 0 else 'west'} of the lander, {how}."
    if t.startswith("Mars Trek dot"):
        return "Position from NASA Mars Trek."
    table = re.search(r"(traverse|waypoint file|picture labels).*?site (\d+) drive (\d+)", t)
    if table:
        how = {"traverse": "Position from NASA's table of drives", "waypoint file": "Position from NASA's rover map"}.get(table[1], "Position worked out from the picture labels")
        return f"{how}, site {table[2]}, drive {table[3]}." + (" This is where the rover stood, not the place it looked at." if "not the feature" in t else "")
    rmc = re.search(r"RMC (\d+)_(\d+)", t)
    if not rmc:
        return t
    sol = re.search(r"by sol (\d+)", t)
    return f"Position from NASA's rover map, site {rmc[1]}, drive {rmc[2]}." + (f" The name was matched to it by Mars day {int(sol[1]):,}." if sol else "")


def remark(t):
    """The part of a picture's matching note that helps a reader."""
    out = []
    for s in re.split(r"(?<=[.;])\s+(?=[A-Z])", tidy(t) or ""):
        if "-8888" in s:                                 # the archive's code for "not known"
            continue
        az = re.search(r"compass azimuth (\d+)", s)
        if az:
            out.append("Camera pointed " + "north north-east east south-east south south-west west north-west".split()[round(int(az[1]) / 45) % 8] + ".")
        elif not re.search(r"not tested|not looked up|label|archive record|site and drive|in the file name|file name|equals this stop|site \d+, drive|rover arrived|drove on later this sol|picture record", s, re.I):
            out.append(s)
    return short(" ".join(out), 160)


def drive_line(d, path):
    """Where Curiosity's wheels went. Its path list only joins the stops, and cuts corners by up to 33 m."""
    f = d.parent.parent / "curiosity" / "path" / "curiosity_traverse_nasa_latest.json"
    if d.name != "curiosity" or not f.exists():
        return path
    pts = []
    for x in load(f)["features"]:
        g = x["geometry"]
        for line in [g["coordinates"]] if g["type"] == "LineString" else g["coordinates"]:
            pts += [p[:2] for p in line if not pts or p[:2] != pts[-1]]
    a = np.array(pts) * [np.cos(np.radians(pts[0][1])) * 59274.7, 59274.7]
    keep, todo = {0, len(a) - 1}, [(0, len(a) - 1)]
    while todo:                                          # leave out points that lie within 2 m of the line without them
        i, j = todo.pop()
        if j - i < 2:
            continue
        v, w = a[j] - a[i], a[i + 1:j] - a[i]
        t = np.clip(w @ v / max(v @ v, 1e-9), 0, 1)
        off = np.hypot(*(w - t[:, None] * v).T)
        k = int(off.argmax())
        if off[k] > 2:
            keep.add(i + 1 + k)
            todo += [(i, i + 1 + k), (i + 1 + k, j)]
    return [pts[i] for i in sorted(keep)]


def craft(o):
    """One of the other craft, as a mission with a single stop."""
    stop = {"id": o["id"], "name": "Landing point" if o["outcome"].startswith(("Landed", "Soft", "Success")) else "Where it came down", "lon": o["lon"], "lat": o["lat"], "date": o["landed"], "position_source": f"{o['position_source']}. {o['position_uncertainty']}"}
    return {**o, "kind": "lander"}, [stop], [{**p, "stop": o["id"], "camera": "Seen from orbit" if p.get("view") == "orbit" else p.get("camera")} for p in o["pictures"]], []


def build(m, ex, other=None):
    d = SRC / ("others" if other else m)
    if other:
        info, stops, pics, path = craft(other)
    else:
        info, stops, pics = load(d / "mission.json"), load(d / "stops.json", []), load(d / "pictures.json", [])
        path = drive_line(d, (load(d / "path.json") or {}).get("points", []))
    drive = load(d / "drive.json", {})                   # one picture per drive stop, fetched afterwards
    for p in pics:
        if not p.get("file") and p["url"] in drive:
            p["file"] = drive[p["url"]]
        if (p.get("file") or "").startswith("missions/"):  # some lists count from the top folder
            p["file"] = p["file"].split("/", 2)[2]
    of = {}
    for p in pics:
        of.setdefault(p["stop"], []).append(p)
    out, jobs, files = [], [], {}
    small = 0
    for s in stops:
        have = [p for p in of.get(s["id"], [])]
        local = [p for p in have if p.get("file") and (d / p["file"]).exists()]
        named = bool(s.get("name"))
        if named:
            seen, keep = set(), []
            for p in local:
                h = hashlib.md5((d / p["file"]).read_bytes()).hexdigest()
                if h not in seen:
                    seen.add(h)
                    keep.append(p)
            # One wide view goes first when there is one, then the rest in their own order.
            keep.sort(key=lambda p: not p.get("panorama"))
            keep = keep[:MOST[info["kind"]]]
            file = f"{m}-{re.sub(r'[^a-z0-9]+', '-', s['id'].lower()).strip('-')}" if keep else None
            rest = []
        else:
            keep = local[:1]
            file = f"{m}-drive-{small // SMALL}" if keep else None
            small += bool(keep)
            rest = [p for p in have if p not in keep][:1 if keep else 2]
        rows = []
        for k, p in enumerate(keep + rest):
            at = None
            if p in keep:
                at = k if named else f"{s['id']}"
                jobs.append((file, at, (d / p["file"], bool(p.get("panorama")), not named), len(out), k))
            row = {"at": at, "title": tidy(p.get("title")), "caption": short(p.get("caption")), "camera": tidy(p.get("camera")) or "Camera not recorded",
                   "sol": p.get("sol"), "date": (p.get("date") or None) and p["date"][:10], "credit": tidy(p.get("credit")) or "NASA/JPL-Caltech",
                   "url": p["url"].replace("http://", "https://"), "page": p.get("page"), "w": p.get("width") or 0, "h": p.get("height") or 0}
            if p.get("panorama"):
                row["wide"] = True
                if p.get("az_min") is not None and p.get("az_max") is not None:
                    row["az"] = [round(p["az_min"], 1), round(p["az_max"], 1)]
            if remark(p.get("match_note")):
                row["note"] = remark(p["match_note"])
            rows.append(row)
        out.append({"id": s["id"], "name": s.get("name"), "lon": round(s["lon"], 7), "lat": round(s["lat"], 7), "elev": s.get("elev_m") if s.get("elev_m") is None else round(s["elev_m"], 1),
                    "sol": s.get("sol"), "solEnd": s.get("sol_end"), "date": (s.get("date") or None) and s["date"][:10], "km": s.get("km") if s.get("km") is None else round(s["km"], 3),
                    "text": s.get("text"), "from": where(s.get("position_source")), "pictures": rows, "file": file})
    for (file, at, _, i, k), (b, w, h) in zip(jobs, ex.map(shrink, [j[2] for j in jobs], chunksize=8)):
        files.setdefault(file, {})[str(at)] = (b, [])
        out[i]["pictures"][k].update(w=w, h=h)
    for name, blobs in files.items():
        write_pack(PICS / f"{name}.bin", blobs)
    (DATA / f"trip-{m}.json").write_text(json.dumps({"path": [[round(p[0], 6), round(p[1], 6)] for p in path], "stops": out}, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
    mb = sum(len(b) for f in files.values() for b, _ in f.values()) / 1e6
    print(m, "stops", len(out), "named", sum(bool(s["name"]) for s in out), "pictures", sum(len(s["pictures"]) for s in out), "in app", len(jobs), "files", len(files), "MB", round(mb, 1), flush=True)
    return {"id": m, "name": NAMES.get(m, info["name"]), "kind": info["kind"], "landed": info["landed"][:10], "ended": (info.get("ended") or None) and info["ended"][:10], "status": info["status"],
            "lon": info["lon"], "lat": info["lat"], "km": info.get("distance_km"), "summary": info["summary"], "lesson": info["what_it_means_for_a_base"], "other": bool(other),
            "named": sum(bool(s["name"]) for s in out), "stops": len(out), "pictures": sum(len(s["pictures"]) for s in out)}


if __name__ == "__main__":
    only = sys.argv[1:]
    DATA.mkdir(parents=True, exist_ok=True)
    PICS.mkdir(parents=True, exist_ok=True)
    known = {m["id"]: m for m in load(DATA / "missions.json", [])}
    with ProcessPoolExecutor(6) as ex:
        for m in ORDER:
            if (not only or m in only) and (SRC / m / "mission.json").exists() and (SRC / m / "stops.json").exists():
                for old in PICS.glob(f"{m}-*.bin"):
                    old.unlink()
                known[m] = build(m, ex)
        others = load(SRC / "others" / "mission.json", [])
        for o in others:
            if not only or "others" in only:
                known[o["id"]] = build(o["id"], ex, o)
    ORDER += [o["id"] for o in others]
    (DATA / "missions.json").write_text(json.dumps([known[m] for m in ORDER if m in known], ensure_ascii=False, indent=1), encoding="utf8")
