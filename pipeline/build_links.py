"""Adds the source of every fact to the app's lists. Run it after build_missions.py and build_places.py.

Reads ../mars-data and changes src/missions/data/*.json and src/explore/places.json in place. Running it again is safe.
"""
import json

from common import ROOT

SRC = ROOT.parent / "mars-data"
DATA = ROOT / "src" / "missions" / "data"
PLACES = ROOT / "src" / "explore" / "places.json"
PIA = "https://photojournal.jpl.nasa.gov/catalog/PIA"
NASA = "https://science.nasa.gov/mission/"
OLD = "https://web.archive.org/web/2023/https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id="
# NASA's rover map shows the same positions as its raw lists, in a form people can read.
READABLE = {"https://mars.nasa.gov/mmgis-maps/M20/": "https://mars.nasa.gov/maps/location/?mission=M20"}
# What each mission's own page says, then where the advice for a base comes from. Compared with these pages on 27 December 2026.
MISSIONS = {
    "curiosity": ([NASA + "msl-curiosity/", "https://mars.nasa.gov/maps/location/?mission=Curiosity"], ["https://www.nasa.gov/solar-system/curiositys-sam-instrument-finds-water-and-more-in-surface-sample/", "https://science.nasa.gov/blog/sol-2204-curiosity-science-is-baaaack/"]),
    "perseverance": ([NASA + "mars-2020-perseverance/", "https://mars.nasa.gov/maps/location/?mission=M20"], ["https://science.nasa.gov/photojournal/perseverance-views-slippery-terrain/", PIA + "25406"]),
    "ingenuity": (["https://science.nasa.gov/mission/mars-2020-perseverance/ingenuity-mars-helicopter/", "https://mars.nasa.gov/maps/location/?mission=M20"], ["https://mars.nasa.gov/maps/location/?mission=M20"]),
    "opportunity": ([NASA + "mer-opportunity/", PIA + "23178"], [PIA + "07216", PIA + "22929", PIA + "15033", PIA + "16703"]),
    "spirit": ([NASA + "mer-spirit/", "https://an.rsl.wustl.edu/mera/AN/meri/MER/traverse/MERA_traverse.csv"], [PIA + "09491", PIA + "12473", PIA + "16440"]),
    "insight": (["https://www.nasa.gov/missions/insight/nasa-retires-insight-mars-lander-mission-after-years-of-science/", "https://pmc.ncbi.nlm.nih.gov/articles/PMC7583488/"], ["https://science.nasa.gov/resource/insights-power-generation-after-landing-and-spring-2022", "https://doi.org/10.1029/2022GL100747", "https://doi.org/10.1126/science.abq7704"]),
    "phoenix": (["https://www.uahirise.org/PSP_008591_2485", PIA + "13158", PIA + "11200"], ["https://doi.org/10.1029/2009JE003417", "https://www-robotics.jpl.nasa.gov/media/documents/2009JE003408.pdf"]),
    "pathfinder": ([NASA + "mars-pathfinder/", "https://trek.nasa.gov/mars/jpl/assets/features/sojourner/rover.html"], ["https://planetarydata.jpl.nasa.gov/img/data/mpf/rover/mprv_0001/document/rovevent.asc"]),
    "viking1": ([NASA + "viking-1/", "https://www.uahirise.org/PSP_001521_2025"], [PIA + "00390", PIA + "00529"]),
    "viking2": ([NASA + "viking-2/", "https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1975-083C"], [PIA + "00571", NASA + "viking-2/"]),
    "mars2": ([OLD + "1971-045D", "https://en.wikipedia.org/wiki/Mars_2"], []),
    "mars3": ([OLD + "1971-049F", PIA + "16920"], [OLD + "1971-049F"]),
    "mars6": ([OLD + "1973-052A"], []),
    "mars-polar-lander": ([PIA + "02349", PIA + "04016"], []),
    "beagle2": (["https://pmc.ncbi.nlm.nih.gov/articles/PMC5666264/", PIA + "19106"], ["https://pmc.ncbi.nlm.nih.gov/articles/PMC5666264/"]),
    "schiaparelli": (["https://www.esa.int/Science_Exploration/Human_and_Robotic_Exploration/Exploration/ExoMars/Mars_Reconnaissance_Orbiter_views_Schiaparelli_landing_site", PIA + "21131"], []),
    "zhurong": (["https://doi.org/10.1038/s41561-022-00905-6", "https://www.eurekalert.org/multimedia/985986", "https://en.wikipedia.org/wiki/Zhurong_(rover)"], ["https://en.wikipedia.org/wiki/Zhurong_(rover)"]),
}
# Wording that a source did not support, or where sources disagree.
WORDS = {
    "mars2": ("summary", " Nobody knows the exact spot: some sources say 45° S, 47° E, which is shown here, and NASA’s archive says near 4° N, 47° W.", None),
    "perseverance": ("lesson", "NASA also photographed ground near the delta that was proposed as a landing place for a sample return craft.", "NASA also photographed flat ground near the delta as a possible landing place for a sample return craft."),
    "insight": ("lesson", "in three and a half years, so", "in three and a half years, about 0.2% a day at first, so"),
}


def load(p):
    return json.loads(p.read_text(encoding="utf8"))


def tidy(url):
    for start, page in READABLE.items():
        if url.startswith(start):
            return page
    return url.replace("http://", "https://").replace("https://hirise.lpl.arizona.edu/", "https://www.uahirise.org/")


def trips():
    others = {o["id"]: o["sources"] for o in load(SRC / "missions" / "others" / "mission.json")}
    for m in MISSIONS:
        f = DATA / f"trip-{m}.json"
        trip = load(f)
        own = {} if m in others else {s["id"]: s["sources"] for s in load(SRC / "missions" / m / "stops.json")}
        refs = {}
        for s in trip["stops"]:
            found = list(dict.fromkeys(tidy(u) for u in own.get(s["id"], MISSIONS[m][0])))
            assert found, (m, s["id"])
            s["refs"] = [refs.setdefault(u, len(refs)) for u in found]
        trip["refs"] = list(refs)
        f.write_text(json.dumps(trip, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
        print(m, len(trip["stops"]), "stops,", len(refs), "sources")


def missions():
    f = DATA / "missions.json"
    out = load(f)
    for m in out:
        m["refs"], m["lessonRefs"] = MISSIONS[m["id"]]
        if m["id"] in WORDS:
            field, new, old = WORDS[m["id"]]
            if new not in m[field]:
                assert old is None or old in m[field], m["id"]
                m[field] = m[field] + new if old is None else m[field].replace(old, new)
    f.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf8")


def places():
    """The number of each place's own record in NASA's lists."""
    def rows(name):
        return [f["properties"] for f in load(SRC / "landing-site" / "features" / f"{name}.geojson")["features"]]
    east = lambda lon: round((lon + 180) % 360 - 180, 4)
    d = load(PLACES)
    ids = {(p["code"], east(p["center_lon"]), round(p["center_lat"], 4)): p["FID"] for p in rows("place_names_whole_planet")}
    d["names"] = [n[:6] + [ids[n[1], n[2], n[3]]] for n in d["names"]]
    icy = [p for p in rows("new_and_icy_craters") if p["Type"] == "icy impact site"]
    assert [[east(p["LON_east"]), round(p["LAT_oc"], 4)] for p in icy] == [i[:2] for i in d["ice"]]
    d["ice"] = [i[:2] + [p["FID"]] for i, p in zip(d["ice"], icy)]
    forms = rows("glacier_like_forms")
    assert all(g[0] == round(p["Longitude"], 3) and g[1] == round(p["Latitude"], 3) for g, p in zip(d["glaciers"], forms, strict=True))
    d["glaciers"] = [g[:3] + [p["FID"]] for g, p in zip(d["glaciers"], forms)]
    for z in d["zones"]:
        z["page"] = z["page"].replace("http://", "https://")
        if z["id"] == "zone-1056":  # NASA's own list says that this one has no file, and the address is empty
            z["page"] = "https://trek.nasa.gov/mars/trekarcgis/rest/services/EZMars/MapServer/0/query?where=abstract%3D1056&outFields=*&returnGeometry=false&f=html"
    for m, c in d["covers"].items():
        stops = load(DATA / f"trip-{m}.json")["stops"]
        p = next(p for s in stops if s["id"] == c[0] for p in s["pictures"] if p["title"] == c[1])
        d["covers"][m] = c[:3] + [p["page"] or p["url"]]
    PLACES.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf8")


if __name__ == "__main__":
    trips()
    missions()
    places()
