"""Building outlines (OpenStreetMap, ODbL) around one starter street per city, so the map
can stand up in 3D where the guided flight and the first screen look.

    .venv/bin/python pipeline/buildings.py [city ...]
Starter block: the hottest well-populated, low-canopy, compact block group in the city
(Austin keeps the block in hero.json). The choice is a rule, not a hand-picked case.
"""
import json, math, os, sys, time, urllib.parse, urllib.request
sys.path.insert(0, os.path.dirname(__file__))
from ground import delta
from shapely.geometry import Polygon
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "app/data/ground")
API = "https://overpass-api.de/api/interpreter"
HALF = 1000


def height(t):
    try: return round(float(t["height"].split()[0].replace("m", "")), 1)
    except Exception: pass
    try: return round(float(t["building:levels"]) * 3.2, 1)
    except Exception: return 0


for cid in sys.argv[1:] or ["austin", "phoenix", "houston", "atlanta", "philadelphia", "seattle"]:
    F = json.load(open(f"{ROOT}/app/data/cities/{cid}.json"))["features"]
    ok = [f for f in F if f["pop"] >= 900 and f["land_km2"] < 0.6 and f["canopy"] < (0.05 if cid == "phoenix" else 0.2) and not (f["pov"] >= .5 and f["child"] < .05)]
    s = max(ok, key=lambda f: f["heat"]) if cid != "austin" else next(f for f in F if f["id"] == "484530023152")
    lon, lat = s["c"]; dy = HALF / 110540; dx = HALF * 1.4 / (111320 * math.cos(math.radians(lat)))
    b = [lon - dx, lat - dy, lon + dx, lat + dy]
    q = f'[out:json][timeout:90];way["building"]({b[1]},{b[0]},{b[3]},{b[2]});out tags geom;'
    for k in range(4):
        try:
            r = urllib.request.Request(API, data=urllib.parse.urlencode({"data": q}).encode(), headers={"User-Agent": "umbra-map-build/1.0"})
            d = json.load(urllib.request.urlopen(r, timeout=120)); break
        except Exception as e: print("  retry", e); time.sleep(15 * (k + 1))
    else: raise SystemExit("overpass failed for " + cid)
    ways = []
    for w in d["elements"]:
        ring = [(p["lon"], p["lat"]) for p in w["geometry"]]
        if len(ring) < 4: continue
        p = Polygon(ring).buffer(0)
        if p.is_empty: continue
        p = max(p.geoms, key=lambda g: g.area) if hasattr(p, "geoms") else p
        p = p.simplify(0.000008)
        ways.append([height(w["tags"]), delta(p.exterior.coords, b[0], b[1])])
    json.dump({"block": s["id"], "c": s["c"], "origin": b[:2], "bounds": b, "b": ways, "credits": "Buildings © OpenStreetMap contributors (ODbL)",
               "asof": d["osm3s"]["timestamp_osm_base"][:10]}, open(f"{OUT}/{cid}.buildings.json", "w"), separators=(",", ":"))
    print(cid, s["id"], s["nb"], s["heat"], s["pop"], len(ways), os.path.getsize(f"{OUT}/{cid}.buildings.json") // 1024, "KB", sum(1 for w in ways if w[0]), "with height")
    time.sleep(4)
