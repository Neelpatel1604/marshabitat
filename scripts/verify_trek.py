"""Checks the rovers and landers in the app against NASA's own servers, from scratch. Takes about a minute.

    data/venv/Scripts/python.exe scripts/verify_trek.py [--pictures 80] [--seed 1]

1. Asks Mars Trek which landing sites it has, fetches every dot, pop-up picture and path, and looks for each in the app.
2. Fetches the archive's position tables and measures how far each stop in the app is from them.
3. Picks random pictures in the app and compares the place and Mars day in each one's own archive label with its stop.
Everything is written to data/verify/report.json, and the pictures compared to data/verify/*.jpg. See docs/verify-trek.md.
"""
import argparse
import csv
import difflib
import html
import io
import json
import math
import random
import re
import struct
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "verify"
TREK = "https://trek.nasa.gov/mars/"
SERVICE = TREK + "trekarcgis/rest/services"
JPL = "https://planetarydata.jpl.nasa.gov/img/data/"
WUSTL = "https://pds-geosciences.wustl.edu/"
NOTEBOOK = "https://an.rsl.wustl.edu/mera/AN/meri/MER/traverse/"
DEG = 59274.7                                            # metres in one degree on the Mars Trek sphere
# Which dots belong to which mission. The Martian (a novel) and Major Features are not missions.
DOTS = {"curiosity_waypoints": "curiosity", "InSight_waypoints": "insight", "mars2020_waypoints": "perseverance", "mastcam_z_waypoints": "perseverance", "opportunity_waypoints": "opportunity",
        "phoenix_waypoints": "phoenix", "sojourner_waypoints": "pathfinder", "spirit_waypoints": "spirit", "viking_waypoints": "viking1", "viking2_waypoints": "viking2"}
NOT_MISSIONS = {"martian_waypoints", "major_features"}
PATHS = {"curiosity_path": "curiosity", "Perseverance_Traverse_Path": "perseverance", "opportunity_path": "opportunity", "opportunity_path2": "opportunity",
         "opportunity_path3": "opportunity", "opportunityPath2": "opportunity", "spirit_path": "spirit", "spirit_path2": "spirit"}
DULL = set("the of and a crater hills landing site point view ridge valley poi interest deposit channel insight phoenix outcrop dunes dune delta".split())
Image.MAX_IMAGE_PIXELS = None
BEGAN = time.time()


def get(url, first=None):
    """Bytes of a public file, or None if it isn't there. Stops for good if a server refuses."""
    h = {"User-Agent": "mars-data-check"}
    if first:
        h["Range"] = f"bytes=0-{first}"
    for wait in (1, 3, None) if "nasa" in url or "wustl" in url else (None,):
        try:
            return urllib.request.urlopen(urllib.request.Request(urllib.parse.quote(url, safe=":/?&=%~,"), headers=h), timeout=30 if "nasa" in url or "wustl" in url else 8).read()
        except urllib.error.HTTPError as e:
            if e.code in (403, 429):
                raise SystemExit(f"{url} refused us ({e.code}), stopping")
            if e.code < 500 or not wait:
                return None
        except (OSError, TimeoutError):
            if not wait:
                return None
        time.sleep(wait)


def text(b):
    return (b or b"").decode("utf8", "replace")


def apart(a, b):
    return math.hypot(((a[0] - b[0] + 540) % 360 - 180) * math.cos(math.radians(b[1])), a[1] - b[1]) * DEG


def spot(s):
    return s["lon"], s["lat"]


def to_line(points, line):
    """Metres from each point to the nearest place on a line."""
    k = np.array([math.cos(math.radians(line[0][1])) * DEG, DEG])
    p, q = np.array(points) * k, np.array(line) * k
    a, d = q[:-1], np.diff(q, axis=0)
    n = np.maximum((d * d).sum(1), 1e-12)
    out = []
    for x in p:
        t = np.clip(((x - a) * d).sum(1) / n, 0, 1)
        out.append(np.sqrt(((a + d * t[:, None] - x) ** 2).sum(1).min()))
    return np.array(out)


def length(lines):
    return sum(apart(a, b) for l in lines for a, b in zip(l, l[1:])) / 1000


def words(t):
    return {w for w in re.findall(r"[a-z]{3,}", t.lower())} - DULL


def alike(a, b):
    """How many telling words two names share. Kimberly and Kimberley count as the same."""
    return sum(any(difflib.SequenceMatcher(None, x, y).ratio() > .85 for y in words(b)) for x in words(a))


# ---- the app's own data ----
def app():
    return {m["id"]: {**m, **json.loads((ROOT / f"src/missions/data/trip-{m['id']}.json").read_text(encoding="utf8"))}
            for m in json.loads((ROOT / "src/missions/data/missions.json").read_text(encoding="utf8"))}


def packed(name, at):
    with open(ROOT / f"public/tiles/missions/{name}.bin", "rb") as f:
        n = struct.unpack("<I", f.read(4))[0]
        off, size = json.loads(f.read(n))[str(at)][:2]
        f.seek(4 + n + off)
        return Image.open(io.BytesIO(f.read(size)))


def small(im):
    im.draft("L", (200, 200))                            # a small decode is enough, and much faster
    a = np.asarray(im.convert("L").resize((48, 48), Image.LANCZOS), float)
    return (a - a.mean()) / (a.std() + 1e-6)


# ---- 1. Mars Trek ----
def trek(apps, pool):
    q = f"{TREK}TrekServices/ws/index/eq/searchItems?proj=urn:ogc:def:crs:EPSG::104905&start=0&rows=50&facetKeys=itemType&facetValues=bookmark"
    marks = json.loads(get(q))["response"]["docs"]
    listed = {w for b in marks for w in b.get("waypoints") or []}
    if listed - set(DOTS) - NOT_MISSIONS:
        print("NEW on Mars Trek, not checked here:", listed - set(DOTS) - NOT_MISSIONS)
    ask = lambda s: json.loads(get(f"{SERVICE}/{s}/MapServer/0/query?where=1%3D1&outFields=*&returnGeometry=true&f=json"))["features"]
    print("Mars Trek landing-site bookmarks:", len(marks))

    def page(job):
        m, service, f = job
        t = f["attributes"]["template"]
        h = text(get(urllib.parse.urljoin(TREK, t)))
        big = re.findall(r'(?is)<a[^>]+href="([^"]+\.(?:png|jpe?g|gif))"', h)
        stems = [Path(b).stem.replace("_large", "") for b in big]
        src = [s for s in re.findall(r'(?is)<img[^>]+src="([^"]+)"', h) if not any(Path(s).stem.split("_small")[0].split("_thumb")[0] in b or b in s for b in stems)]
        pics = []
        for u in dict.fromkeys(big or src):
            u = urllib.parse.urljoin(TREK if not t.startswith("http") else t, u)
            try:
                pics.append((u, Image.open(io.BytesIO(get(u) or b"")).convert("RGB")))
            except OSError:
                pics.append((u, None))
        for _, im in pics:
            if im:
                im.thumbnail((900, 900))
        return {"mission": m, "layer": service, "name": f["attributes"]["name"], "lon": f["geometry"]["x"], "lat": f["geometry"]["y"], "pics": pics,
                "text": re.sub(r"\s+", " ", html.unescape(re.sub(r"(?s)<(script|style).*?</\1>|<[^>]+>", " ", h))).strip()}
    services = sorted(listed & set(DOTS))
    dots = list(pool.map(page, [(DOTS[s], s, f) for s, fs in zip(services, pool.map(ask, services)) for f in fs]))
    print("dots:", len(dots), "pop-up pictures:", sum(len(d["pics"]) for d in dots), "dead links:", sum(im is None for d in dots for _, im in d["pics"]))

    print(f"{time.time() - BEGAN:.0f} s: read Mars Trek")
    known = {}
    for m in {d["mission"] for d in dots}:                # every picture the app shows at a named stop
        jobs = [(s, p) for s in apps[m]["stops"] if s["name"] for p in s["pictures"] if p["at"] is not None]
        known[m] = list(pool.map(lambda j: (*j, small(packed(j[0]["file"], j[1]["at"]))), jobs))
    rows = []
    for d in dots:
        stops = apps[d["mission"]]["stops"]
        near = min(stops, key=lambda s: apart(spot(d), spot(s)))
        same = [s for s in stops if s["name"] and apart(spot(d), spot(s)) < 1000 and alike(d["name"], s["name"])]
        same = min(same, key=lambda s: (-alike(d["name"], s["name"]), apart(spot(d), spot(s)))) if same else None
        r = {"mission": d["mission"], "layer": d["layer"], "dot": d["name"], "lon": d["lon"], "lat": d["lat"], "nearest": near["name"] or near["id"], "metres": round(apart(spot(d), spot(near)), 1),
             "sameName": same and same["name"], "sameNameMetres": same and round(apart(spot(d), spot(same)), 1), "text": d["text"][:300], "pictures": []}
        for u, im in d["pics"]:
            like = small(im) if im else None
            best = max(((float((like * x).mean()), s, p, x) for s, p, x in known[d["mission"]]), key=lambda v: v[0]) if im and known[d["mission"]] else None
            r["pictures"].append({"url": u, "works": im is not None, "likeness": best and round(best[0], 2), "stop": best and (best[1]["name"] or best[1]["id"]), "app": best and best[2]["url"]})
            if best:
                r["pictures"][-1]["pair"] = (im, packed(best[1]["file"], best[2]["at"]))
        rows.append(r)
    pairs = [(f"{r['mission']} {r['dot']}", p) for r in rows for p in r["pictures"] if "pair" in p]
    for n in range(0, len(pairs), 20):                   # Trek on the left, the app's most alike picture on the right
        sheet = Image.new("RGB", (1500, 1160), "white")
        for i, (name, p) in enumerate(pairs[n:n + 20]):
            x, y = i % 4 * 375, i // 4 * 232
            for k, im in enumerate(p["pair"]):
                im = im.convert("RGB")
                im.thumbnail((182, 205))
                sheet.paste(im, (x + k * 186, y + 24))
            ImageDraw.Draw(sheet).text((x + 2, y + 6), f"{name[:44]}  {p['likeness']}", fill="black")
        sheet.save(OUT / f"trek-pictures-{n // 20 + 1}.jpg", quality=88)
    for _, p in pairs:
        del p["pair"]

    print(f"{time.time() - BEGAN:.0f} s: compared the pictures")
    paths = []
    names = list(PATHS)
    for s, fs in zip(names, pool.map(ask, names)):
        lines = [l for f in fs for l in (f.get("geometry") or {}).get("paths", [])]
        pts = [tuple(p[:2]) for l in lines for p in l]
        off = to_line(pts, apps[PATHS[s]]["path"])
        paths.append({"mission": PATHS[s], "layer": s, "points": len(pts), "km": round(length(lines), 2), "middle": round(float(np.median(off)), 1), "p95": round(float(np.percentile(off, 95)), 1),
                      "worst": round(float(off.max()), 1), "within5m": round(float((off <= 5).mean() * 100), 1)})
    return rows, paths


# ---- 2. the archive's position tables ----
def tables(apps, pool):
    """Finds the longitude and latitude NASA gives for a rover's own site and drive numbers."""
    want = {"curiosity": JPL + "msl/msl_places/data_localizations/localized_interp.csv", "perseverance": WUSTL + "m2020/urn-nasa-pds-mars2020_rover_places/data_localizations/best_interp.csv",
            "opportunity": NOTEBOOK + "MERB_traverse_5130.csv", "spirit": NOTEBOOK + "MERA_traverse.csv"}
    place = {}
    for m, b in zip(want, pool.map(get, want.values())):
        rows, t = csv.DictReader(io.StringIO(text(b))), {}
        for r in rows:
            if m in ("curiosity", "perseverance"):
                p, k = (float(r["longitude"]), float(r["planetocentric_latitude"])), (int(r["site"]), int(r["drive"]))
                if r["frame"] == "ROVER":
                    t[k] = p
                else:                                    # where a new site begins, before its first drive
                    t.setdefault((k[0], 0), p)
            else:
                x, y = float(r["CORRECTED_X"]), float(r["CORRECTED_Y"])
                if m == "opportunity":                   # metres from the landing point
                    p = -5.5255204 + x / DEG, -1.9481726 + y / DEG
                else:                                    # moved onto Mars Trek's path, see ../mars-data/missions/spirit/notes.md
                    x, y = x + 1432.26, y + 863385.06
                    p = 175.47848 + (1.015801 * x - .005341 * y + 1.91) / (DEG * math.cos(math.radians(14.59))), -14.571893 + (-.000516 * x + 1.000965 * y + .01) / DEG
                t[int(r["SITE"]), int(r["DRIVE"])] = p
        place[m] = t
    out = []
    for m, t in place.items():
        off, none, worst = [], 0, None
        for s in apps[m]["stops"]:
            k = counters(m, s)
            if k not in t:
                none += 1
                continue
            off.append(apart(t[k], spot(s)))
            if off[-1] == max(off):
                worst = s["name"] or s["id"]
        out.append({"mission": m, "stops": len(apps[m]["stops"]), "found": len(off), "notInTable": none, "middle": round(float(np.median(off)), 2), "p95": round(float(np.percentile(off, 95)), 2), "worst": round(max(off), 1), "worstStop": worst})
    return place, out


def counters(m, s):
    """The rover's own site and drive numbers of a stop in the app."""
    k = re.search(r"site (\d+), drive (\d+)", s["from"]) or re.fullmatch(r"(?:msl|m20)-(\d+)[_-](\d+)", s["id"])
    return k and (int(k[1]), int(k[2]))


# ---- 3. pictures against their own labels ----
def code(c):
    """Two letters or digits to a number, as in Spirit's and Opportunity's file names."""
    c = c.upper()
    v = lambda x: int(x) if x.isdigit() else ord(x) - 55
    return int(c) if c.isdigit() else 100 + 36 * (ord(c[0]) - 65) + v(c[1]) if c[0].isalpha() else 1036 + 26 * int(c[0]) + ord(c[1]) - 65


def record(m, p):
    """What the archive itself says about a picture: (how, site, drive, day, extra)."""
    u, name = p["url"], Path(p["url"]).name
    pick = lambda t, r: (re.search(r, t, re.S) or [None, None])[1]
    if "planetarydata" in u and m == "curiosity":
        if "/EXTRAS/" in u:
            base = u.replace("/EXTRAS/RDR/SURFACE/FULL/", "/DATA/RDR/SURFACE/").replace("/EXTRAS/FULL/", "/DATA/").rsplit(".", 1)[0]
            t = next((t for t in (text(get(b + ".LBL")) for b in dict.fromkeys((base, base.replace("_DRCL", "_DRCX"), base.replace("_DRCL", "_DRXX")))) if t), "")
        else:
            t = text(get(u, 30000))
        k = re.search(r"ROVER_MOTION_COUNTER\s*=\s*\(\s*(\d+)\s*,\s*(\d+)", t) or re.search(r"SOURCE_PRODUCT_ID.{0,40}?EDR_\w(\d{3})(\d{4})", t, re.S)
        return "archive label", k and int(k[1]), k and int(k[2]), pick(t, r"PLANET_DAY_NUMBER\s*=\s*(\d+)"), None
    if "/mer1om_" in u:                                  # a joined picture: day from its label, place from its coded name
        t = text(get(u.replace("/browse/", "/data/").removesuffix(".jpg"), 9000))
        return "archive label and file name", int(pick(u, r"site(\d{4})")), code(name[14:16]), pick(t, r"PLANET_DAY_NUMBER\s*=\s*(\d+)"), None
    if "/mer1no_" in u or "/mer2no_" in u:
        t = text(get(u.replace("/browse/", "/data/").removesuffix(".jpg"), 9000))
        k = re.search(r"ROVER_MOTION_COUNTER\s*=\s*\((\d+),(\d+)", t)
        return "archive label", k and int(k[1]), k and int(k[2]), pick(t, r"PLANET_DAY_NUMBER\s*=\s*(\d+)"), None
    if "pancam" in u:
        t = text(get(u.removesuffix(".tif") + ".lbl"))
        k = re.search(r"SOURCE_PRODUCT_ID.{0,20}?1P\d{9}\w{3}(\w\w)(\w\w)", t, re.S)
        return "archive label", k and code(k[1]), k and code(k[2]), pick(name, r"sol(\d+)"), None
    if "mars2020_navcam" in u:
        t = text(get(u.replace("/browse/", "/data/").removesuffix(".png") + ".xml"))
        i = dict(reversed(re.findall(r"<geom:index_id>(SITE|DRIVE)</geom:index_id>\s*<geom:index_value_number>(\d+)<", t)))
        n = re.search(r"_(\d{3})(\d{4})_CYL", name)         # some labels leave the drive out, the name has it
        i = {**({"SITE": n[1], "DRIVE": n[2]} if n else {}), **i}
        return "archive label", int(i["SITE"]) if "SITE" in i else None, int(i["DRIVE"]) if "DRIVE" in i else None, pick(t, r"sol_number>(\d+)<") or pick(t, r"Sol[ -](\d+)") or pick(u, r"/sol/(\d+)/"), None
    if "/mprv_0001/" in u:
        t = text(get(u, 6000))
        k = re.search(r"ROVER_POSITION\s*=\s*\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)", t)
        return "archive label", None, None, pick(t, r"PLANET_DAY_NUMBER\s*=\s*(\d+)"), k and (float(k[1]), float(k[2]))
    k = re.search(r"(?:^|_)(\d{4})_\d{10}_\w{6}_N(\d{3})(\d{4})", name)
    if k:                                                # its server refuses programs, but the name holds the numbers
        return "file name only", int(k[2]), int(k[3]), k[1], None
    pia = re.search(r"PIA\d{5}", u)
    if pia:
        found = json.loads(get(f"https://images-api.nasa.gov/search?nasa_id={pia[0]}") or b"{}").get("collection", {}).get("items", [])
        if found:
            return "NASA caption", None, None, None, found[0]["data"][0]
    return "not checked", None, None, None, None


def judge(m, info, s, p, place):
    how, site, drive, day, extra = record(m, p)
    r = {"mission": m, "stop": s["name"] or s["id"], "id": s["id"], "stopDays": [s["sol"], s["solEnd"]], "picture": p["url"], "how": how, "site": site, "drive": drive, "day": day and int(day), "says": p["sol"]}
    if how == "NASA caption":
        t = f"{extra.get('title', '')} {extra.get('description', '')}"
        sols = [int(x.replace(",", "")) for x in re.findall(r"(\d[\d,]*)(?:st|nd|rd|th) (?:Martian day|sol)|(?:[Ss]ols? )(\d[\d,]*)", t) for x in x if x]
        r.update(title=extra.get("title"), captionDays=sols)
        same = difflib.SequenceMatcher(None, re.sub(r"\W", "", (p["title"] or "").lower()), re.sub(r"\W", "", (extra.get("title") or "").lower())).ratio() > .6
        inside = not sols or s["sol"] is None or any(s["sol"] <= x <= (s["solEnd"] or 1e9) for x in sols)
        r["result"] = "agrees" if same and sols and inside else "title agrees, no day in caption" if same and not sols else "look"
    elif extra:
        r["metres"] = round(apart((info["lon"] + extra[1] / (DEG * math.cos(math.radians(info["lat"]))), info["lat"] + extra[0] / DEG), spot(s)), 1)
        r["result"] = "agrees" if r["metres"] < 1.5 and (s["sol"] or 0) <= int(day) <= (s["solEnd"] or 0) else "look"
    elif site is not None and drive is not None:
        mine, at = counters(m, s), place[m].get((site, drive))
        r["stopSiteDrive"] = mine
        r["metres"] = 0.0 if mine == (site, drive) else at and round(apart(at, spot(s)), 1)
        days = s["sol"] is None or day is None or s["sol"] <= int(day) <= (s["solEnd"] or s["sol"])
        r["result"] = "look" if r["metres"] is None or r["metres"] > 40 or (p["sol"] is not None and day is not None and int(day) != p["sol"]) or not days else "agrees"
    else:
        r["result"] = "not checked"
    return r


def pictures(apps, place, pool, count, seed):
    pick, out = random.Random(seed), []
    share = {"curiosity": .27, "perseverance": .18, "opportunity": .2, "spirit": .14, "pathfinder": .07, "ingenuity": .04, "insight": .04, "phoenix": .03, "viking1": .02, "viking2": .01}
    jobs = []
    for m, f in share.items():
        every = [(s, p) for s in apps[m]["stops"] for p in s["pictures"]]
        jobs += [(m, apps[m], s, p, place) for s, p in pick.sample(every, max(1, round(f * count)))]
    out = list(pool.map(lambda j: judge(*j), jobs))
    tiles = [(j, r) for j, r in zip(jobs, out) if j[3]["at"] is not None]
    sheet = Image.new("RGB", (1500, 190 * math.ceil(len(tiles) / 8)), "white")
    for i, ((m, _, s, p, _), r) in enumerate(tiles):
        im = packed(s["file"], p["at"]).convert("RGB")
        im.thumbnail((182, 160))
        sheet.paste(im, (i % 8 * 187, i // 8 * 190 + 26))
        ImageDraw.Draw(sheet).text((i % 8 * 187, i // 8 * 190 + 2), f"{m[:6]} {(s['name'] or s['id'])[:20]}\nday {p['sol']} {p['camera'][:20]}", fill="black")
    sheet.save(OUT / "picture-sample.jpg", quality=88)
    return out


if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--pictures", type=int, default=80, help="how many random pictures to check")
    a.add_argument("--seed", type=int, default=1, help="change it to check other pictures")
    a = a.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    apps = app()
    with ThreadPoolExecutor(4) as pool:                  # at most four requests at once
        dots, paths = trek(apps, pool)
        print(f"\n{'mission':13}{'Mars Trek dot':34}{'nearest stop in the app':38}{'m':>8}  same name in the app")
        for r in dots:
            print(f"{r['mission']:13}{r['dot'][:32]:34}{r['nearest'][:36]:38}{r['metres']:8.1f}  {r['sameName'] or '-'}{'' if r['sameNameMetres'] is None else ' (' + format(r['sameNameMetres'], '.0f') + ' m)'}"
                  f"  pictures {[p['likeness'] if p['works'] else 'dead link' for p in r['pictures']]}")
        print("\nMars Trek paths: metres from each point to the app's path")
        for p in paths:
            print(f"{p['mission']:13}{p['layer']:28}{p['points']:6} points {p['km']:6} km  middle {p['middle']}, 95% under {p['p95']}, worst {p['worst']}")
        place, stops = tables(apps, pool)
        print(f"\n{time.time() - BEGAN:.0f} s: read the archive's tables")
        print("\nNASA position tables: metres from each stop in the app")
        for p in stops:
            print(f"{p['mission']:13}{p['found']} of {p['stops']} stops in the table, middle {p['middle']}, 95% under {p['p95']}, worst {p['worst']} ({p['worstStop']})")
        shots = pictures(apps, place, pool, a.pictures, a.seed)
    print(f"\nRandom pictures: {len(shots)}")
    for k, n in Counter((r["how"], r["result"]) for r in shots).most_common():
        print(f"  {n:3} {k[0]}: {k[1]}")
    for r in shots:
        if r["result"] in ("look", "not checked"):
            print("  ", {k: v for k, v in r.items() if k != "how"})
    (OUT / "report.json").write_text(json.dumps({"dots": dots, "paths": paths, "stops": stops, "pictures": shots}, indent=1, ensure_ascii=False), encoding="utf8")
    print(f"\n{time.time() - BEGAN:.0f} seconds, written to {OUT}")
