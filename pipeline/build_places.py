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


# Mars Trek's dots about the land in Jezero, not about a rover stop: its name, ours, what it is, a note in our own
# words from Trek's text, and which of Trek's pictures shows it. Trek gives the northern channel the western one's
# page and picture by mistake, so that one points at the northern delta, whose picture shows the channel too.
LANDS = [
    ("Jezero Crater", "Jezero Crater", "Crater with an old lake", "A crater about 49 km across that once held a lake. Two rivers flowed in, one from the west and one from the north, and a third channel let water out in the east. The southwestern rim still stands more than 800 m above the floor.", "jezero_crater__jezero_crater_large"),
    ("Western Delta Deposit", "Jezero’s western delta", "Old river delta", "Mud and sand that the western river dropped where it met the lake. Its thin layers are well preserved and rich in clay, which made it a main target for Perseverance.", "western_delta_deposit__western_delta_large"),
    ("Northern Delta Deposit", "Jezero’s northern delta", "Old river delta", "Dropped by the northern river. Its shape is less clear than the western delta’s. It holds mostly magnesium carbonate, with olivine.", "northern_delta_deposit__northern_delta_large"),
    ("Western Breach", "Jezero’s Western Breach", "Gap in the crater rim", "A ravine more than 400 m deep, where the western river cut through the crater rim and filled the lake.", "western_breach__western_breach_large"),
    ("Western Inflow Channel", "Jezero’s western inflow channel", "Dry river channel", "This river drained a wide area of high ground west of the crater. Dunes of windblown sand now lie along its bed.", "western_inflow_channel__western_inflow_large"),
    ("Northern Inflow Channel", "Jezero’s northern inflow channel", "Dry river channel", "The river that entered the crater from the north and built the northern delta.", None),
    ("Outflow Channel", "Jezero’s outflow channel", "Dry river channel", "The clearest way out for the lake’s water, on the east side. It may have been cut by one flood within weeks, or have drained the lake over a long time. Nobody knows yet.", "outflow_channel__outflow_large"),
]
# Where two landers were aimed. No craft stood on these points.
TARGETS = [
    ("perseverance", "Perseverance Landing Ellipse", "Perseverance’s planned landing area", "The middle of the oval area that Perseverance was aimed at. This is a plan, not where it landed."),
    ("insight", "InSight Landing Site", "InSight’s planned landing area", "The point Mars Trek gives for InSight’s planned landing area, an oval about 130 km long and 27 km wide. This is a plan, not where it landed."),
]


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


def trek():
    """The land around Jezero, and two planned landing areas, from Mars Trek's dots."""
    dots = {d["name"]: d for d in json.loads((SRC / "missions" / "trek_dots.json").read_text(encoding="utf8"))}
    lands, targets = [], []
    for name, ours, line, note, picture in LANDS:
        d, key = dots[name], "land-" + name.lower().replace(" ", "-")
        page = dots["Northern Delta Deposit" if name == "Northern Inflow Channel" else name]["page"]
        lands.append({"id": key, "name": ours, "line": line, "note": note, "lon": east(d["lon"]), "lat": round(d["lat"], 4), "page": page})
        if picture:
            im = Image.open(SRC / "missions" / "perseverance" / "trek" / "pictures" / f"{picture}.jpg").convert("RGB")
            w, h = im.size  # the edges hold the buttons of Mars Trek's viewer
            (OUT / "lands").mkdir(parents=True, exist_ok=True)
            im.crop((round(w * 0.06), round(h * 0.03), round(w * 0.94), round(h * 0.91))).resize((720, 405), Image.LANCZOS).save(OUT / "lands" / f"{key}.webp", quality=78, method=6)
    for mission, name, ours, note in TARGETS:
        d = dots[name]
        targets.append({"id": f"target-{mission}", "name": ours, "line": "Planned, not where it landed", "note": note, "lon": east(d["lon"]), "lat": round(d["lat"], 4), "page": d["page"]})
    return lands, targets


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
    lands, targets = trek()
    data = {"names": names(), "zones": zones(), "ice": ice(), "glaciers": glaciers(), "stops": stops(), "covers": covers(), "lands": lands, "targets": targets}
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    (OUT / "places.json").write_text(text, encoding="utf8")
    print({k: len(v) for k, v in data.items()}, f"{len(text) / 1000:.0f} kB")
