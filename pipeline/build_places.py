"""Pack the places that Explore can find: names, landing zones, icy craters and glacier-like shapes.

Reads ../mars-data (lists saved from NASA's Mars Trek) and src/missions/data,
and writes src/explore/places.json and one small picture per mission in src/explore/covers.
"""
import io
import json
import re
import struct

from PIL import Image

from common import OUT as TILES, ROOT

SRC = ROOT.parent / "mars-data"
FEATURES = SRC / "landing-site" / "features"
DATA = ROOT / "src" / "missions" / "data"
OUT = ROOT / "src" / "explore"
# The IAU's kinds of feature, in groups with plain names.
KINDS = {"crater": ["AA"], "mountain": ["MO", "TH", "PE", "CO"], "valley": ["VA", "CM", "FO", "LB", "CB", "FL", "CA"],
         "plain": ["PL", "PM", "VS", "TA", "PA", "SU", "UN"], "other": ["DO", "MN", "CH", "RU", "SC", "LA", "LN", "AL", "SE"]}
GROUP = {code: g for g, codes in KINDS.items() for code in codes}
# In NASA's list these two names look swapped: each point lies in the other place.
SWAPPED = {1011.1, 1011.2}
# One picture that shows each mission best: its stop, the picture's title, and where to crop from left to right.
COVERS = {
    "curiosity": ("msl-87_792", "Curiosity's Selfie at Mont Mercou", 0.5),
    "perseverance": ("m20-56-0", "Perseverance's Selfie With 'Cheyava Falls'", 0.5),
    "ingenuity": ("heli-7", "Ingenuity at Airfield D", 0.5),
    "opportunity": ("sol-5000", "Opportunity's First Selfie", 0.5),
    "spirit": ("everest", "NASA’s Mars Rover Spirit’s View Southward from Husband Hill", 0.5),
    "insight": (None, "InSight's First Selfie", 0.5),
    "phoenix": (None, "Composite View of Phoenix Trenches", 0.5),
    "pathfinder": (None, "Color Mosaic of Rover & Terrain", 0.5),
    "viking1": (None, "First Color Image From Viking Lander 1", 0.5),
    "viking2": (None, "First Color Image of the Viking Lander 2 Site", 0.5),
    "beagle2": (None, "Beagle 2 Lander on Mars, With Panels Deployed", 0.5),
    "schiaparelli": (None, "Schiaparelli Impact Site on Mars, in Color", 0.5),
}


def features(name):
    return json.loads((FEATURES / f"{name}.geojson").read_text(encoding="utf8"))["features"]


def east(lon):
    return round((lon + 180) % 360 - 180, 4)


def broken(s):
    return any(c == "\ufffd" or 0x7F < ord(c) < 0xA0 or 0x300 <= ord(c) < 0x370 for c in s)


def names():
    out, bad = [], []
    for f in features("place_names_whole_planet"):
        p = f["properties"]
        if p["approval"] != "Adopted by IAU":
            continue
        name = p["name"] if p["name"].isascii() else p["clean_name"]
        if not name.isascii():
            bad.append(name)
            continue
        origin = " ".join(p["origin"].split())
        out.append([name, p["code"], east(p["center_lon"]), round(p["center_lat"], 4), round(p["diameter"], 1), "" if broken(origin) else origin])
    print(len(out), "names, left out because their letters were damaged:", bad)
    return sorted(out, key=lambda n: -n[4])


def zones():
    who = {f["properties"]["abstract"]: f["properties"]["proposer"] for f in features("exploration_zones_habitat_zones")}
    out = []
    for f in features("exploration_zones_centres"):
        p = f["properties"]
        if not p["lat"] and not p["lon"]:
            continue  # talks about a method, with no place
        name = re.sub(r"^\(.*?\)\s*", "", p["name"]).replace("Vallis Marineris", "Valles Marineris").replace("Erberus", "Erebus")
        out.append({"id": f"zone-{p['abstract']}", "name": name, "lon": east(p["lon"]), "lat": p["lat"], "page": p["abstract_l"], "swapped": p["abstract"] in SWAPPED})
    print(len(out), "zones", len(who))
    return sorted(out, key=lambda z: z["name"])


def ice():
    return [[east(p["LON_east"]), round(p["LAT_oc"], 4)] for p in (f["properties"] for f in features("new_and_icy_craters")) if p["Type"] == "icy impact site"]


def glaciers():
    return [[round(p["Longitude"], 3), round(p["Latitude"], 3), round(p["glf_length"], 1)] for p in (f["properties"] for f in features("glacier_like_forms"))]


def stops():
    """Named places along each rover's path, so that search can find them."""
    out = []
    for m in json.loads((DATA / "missions.json").read_text(encoding="utf8")):
        trip = json.loads((DATA / f"trip-{m['id']}.json").read_text(encoding="utf8"))
        out += [[m["id"], s["id"], s["name"]] for s in trip["stops"] if s["name"]]
    return out


def covers():
    """A small picture for each mission, and which picture it is, so that its credit can be shown."""
    out = {}
    for m in json.loads((DATA / "missions.json").read_text(encoding="utf8")):
        stops = json.loads((DATA / f"trip-{m['id']}.json").read_text(encoding="utf8"))["stops"]
        if m["id"] in ("mars3", "mars-polar-lander"):
            continue  # sheets of tiny search pictures, which say nothing at this size
        stop, title, across = COVERS.get(m["id"], (None, None, 0.5))
        found = [(s, p) for s in stops for p in s["pictures"] if p["at"] is not None and (not stop or s["id"] == stop) and (not title or p["title"] == title)]
        if not found:
            print("no cover for", m["id"])
            continue
        s, p = found[0]
        buf = (TILES / "missions" / f"{s['file']}.bin").read_bytes()
        size = struct.unpack("<I", buf[:4])[0]
        at, length = json.loads(buf[4:4 + size])[str(p["at"])][:2]
        im = Image.open(io.BytesIO(buf[4 + size + at:4 + size + at + length])).convert("RGB")
        w, h = min(im.width, im.height * 4 / 3), min(im.height, im.width * 3 / 4)
        x, y = (im.width - w) * across, (im.height - h) / 2
        (OUT / "covers").mkdir(parents=True, exist_ok=True)
        im.crop((round(x), round(y), round(x + w), round(y + h))).resize((480, 360), Image.LANCZOS).save(OUT / "covers" / f"{m['id']}.webp", quality=78, method=6)
        out[m["id"]] = [s["id"], p["title"], p["credit"]]
    return out


if __name__ == "__main__":
    data = {"names": names(), "zones": zones(), "ice": ice(), "glaciers": glaciers(), "stops": stops(), "covers": covers()}
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    (OUT / "places.json").write_text(text, encoding="utf8")
    print({k: len(v) for k, v in data.items()}, f"{len(text) / 1000:.0f} kB")
