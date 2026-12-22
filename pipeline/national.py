#!/usr/bin/env python3
"""Build an Umbra city file for any US city from free national open data.

    .venv/bin/python pipeline/national.py austin

Sources (all free, no API keys):
  * Block-group boundaries and the city limit: US Census TIGERweb (ACS 2023 vintage)
  * People: ACS 2023 5-year table-based summary files (B01003, B01001, B03002, C17002),
    downloaded once per state into pipeline/cache/acs by fetch_acs.sh
  * Tree canopy: ESA WorldCover 2021 (10 m), share of land classed "tree cover",
    read straight from cloud-optimised GeoTIFFs on Microsoft Planetary Computer
  * Heat: Landsat 8/9 Collection 2 Level-2 surface temperature (band ST_B10), clear
    summer scenes 2022-2025 with clouds and shadows masked by QA_PIXEL, also via
    Planetary Computer; each block's anomaly is its mean minus the city mean, median
    across scenes
  * Redlining: Mapping Inequality (University of Richmond) HOLC polygons
  * Neighbourhood labels: OpenStreetMap place=neighbourhood/suburb/quarter nodes (Overpass)

Output: app/data/cities/<id>.json and an updated app/data/cities/index.json.
Rasters are only ever read for the city's bounding box, so memory stays small.
"""
import json, math, os, sys, time, statistics as st
from collections import defaultdict

import numpy as np
import requests
import rasterio
from rasterio.features import rasterize
from rasterio.windows import from_bounds
from rasterio.warp import transform_bounds, transform_geom
from shapely.geometry import shape, mapping, box, Point
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CACHE = os.path.join(HERE, "cache")
OUTDIR = os.path.join(ROOT, "app", "data", "cities")
UA = {"User-Agent": "umbra-canopy-planner/1.0 (open-data research tool)"}

CITIES = {
    "austin":       dict(name="Austin", state="TX", place="4805000", holc="Austin", climate="hot-humid",
                         goal=0.40, goal_note="Umbra default (40%)"),
    "phoenix":      dict(name="Phoenix", state="AZ", place="0455000", holc="Phoenix", climate="hot-dry",
                         goal=0.25, goal_note="Phoenix 2010 Tree and Shade Master Plan: 25% tree and shade cover by 2030"),
    "houston":      dict(name="Houston", state="TX", place="4835000", holc="Houston", climate="hot-humid",
                         goal=0.40, goal_note="Umbra default (40%)"),
    "atlanta":      dict(name="Atlanta", state="GA", place="1304000", holc="Atlanta", climate="hot-humid",
                         goal=0.50, goal_note="Umbra default (50%; Atlanta averages about half canopy already)"),
    "philadelphia": dict(name="Philadelphia", state="PA", place="4260000", holc="Philadelphia", climate="mixed-humid",
                         goal=0.30, goal_note="Philadelphia Greenworks / Philly Tree Plan: 30% canopy in every neighborhood"),
    "seattle":      dict(name="Seattle", state="WA", place="5363000", holc="Seattle", climate="marine",
                         goal=0.30, goal_note="Seattle Urban Forest Management Plan: 30% canopy by 2037"),
}

TIGER = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/tigerWMS_ACS2023/MapServer"
STAC = "https://planetarycomputer.microsoft.com/api/stac/v1"
TOKEN = "https://planetarycomputer.microsoft.com/api/sas/v1/token/"
HOLC_URL = "https://dsl.richmond.edu/panorama/redlining/static/mappinginequality.json"
OVERPASS = os.environ.get("OVERPASS", "https://overpass-api.de/api/interpreter")


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


def get_json(url, method="GET", tries=4, **kw):
    for i in range(tries):
        try:
            r = requests.request(method, url, headers=UA, timeout=180, **kw)
            r.raise_for_status()
            return r.json()
        except Exception as e:  # network hiccups on free services are common
            if i == tries - 1:
                raise
            log("retry", url[:80], e)
            time.sleep(3 * (i + 1))


# ── geometry from TIGERweb ─────────────────────────────────────────────────
def city_boundary(place):
    d = get_json(f"{TIGER}/28/query", params=dict(
        where=f"GEOID='{place}'", outFields="GEOID,NAME", outSR=4326, f="geojson"))
    assert d["features"], f"place {place} not found"
    return unary_union([shape(f["geometry"]) for f in d["features"]])


def block_groups(city_geom):
    x0, y0, x1, y1 = city_geom.bounds
    feats, off = [], 0
    while True:
        d = get_json(f"{TIGER}/10/query", params=dict(
            geometry=f"{x0},{y0},{x1},{y1}", geometryType="esriGeometryEnvelope", inSR=4326,
            spatialRel="esriSpatialRelIntersects", outFields="GEOID,AREALAND,AREAWATER",
            outSR=4326, f="geojson", resultOffset=off, resultRecordCount=1000))
        fs = d.get("features", [])
        feats += fs
        if len(fs) < 1000:
            break
        off += 1000
    out = []
    for f in feats:
        g = shape(f["geometry"])
        if not g.is_valid:
            g = g.buffer(0)
        if f["properties"]["AREALAND"] in (0, None):
            continue
        inside = g.intersection(city_geom).area / g.area if g.area else 0
        if inside >= 0.5:          # keep block groups mostly inside the city limit
            out.append((f["properties"]["GEOID"], g, float(f["properties"]["AREALAND"])))
    return out


# ── ACS ─────────────────────────────────────────────────────────────────────
def load_acs(geoids):
    want = {"1500000US" + g for g in geoids}
    rows = defaultdict(dict)
    for t in ["b01003", "b01001", "b03002", "c17002"]:
        path = os.path.join(CACHE, "acs", f"{t}.psv")
        with open(path) as fh:
            head = fh.readline().rstrip("\n").split("|")
            for line in fh:
                if not line.startswith("1500000US"):
                    continue
                parts = line.rstrip("\n").split("|")
                if parts[0] in want:
                    rows[parts[0][9:]].update({h: parts[i] for i, h in enumerate(head) if "_E" in h})
    def v(r, k):
        try:
            x = float(r.get(k, "0"))
            return x if x >= 0 else 0.0
        except ValueError:
            return 0.0
    out = {}
    for g, r in rows.items():
        pop = v(r, "B01003_E001")
        kids = sum(v(r, f"B01001_E{n:03d}") for n in [3, 4, 5, 6, 27, 28, 29, 30])
        seniors = sum(v(r, f"B01001_E{n:03d}") for n in [20, 21, 22, 23, 24, 25, 44, 45, 46, 47, 48, 49])
        agetot = v(r, "B01001_E001") or pop
        working = max(agetot - kids - seniors, 1)
        povu = v(r, "C17002_E001")
        pov = (v(r, "C17002_E002") + v(r, "C17002_E003")) / povu if povu else 0.0
        rt = v(r, "B03002_E001")
        poc = 1 - v(r, "B03002_E003") / rt if rt else 0.0
        out[g] = dict(pop=int(pop), pov=pov, poc=poc,
                      child=kids / agetot if agetot else 0, senior=seniors / agetot if agetot else 0,
                      dep=(kids + seniors) / working)
    return out


# ── rasters (Planetary Computer) ───────────────────────────────────────────
_tokens = {}
def sign(href, collection):
    if collection not in _tokens or _tokens[collection][1] < time.time():
        t = get_json(TOKEN + collection)["token"]
        _tokens[collection] = (t, time.time() + 1800)
    return f"{href}?{_tokens[collection][0]}"


def stac_search(body):
    return get_json(f"{STAC}/search", method="POST", json=body)["features"]


def zonal(ds, bgs, bounds4326, read_fn):
    """Rasterise block groups onto the raster window covering the city and return
    the read array plus an index raster (0 = outside, k+1 = block group k)."""
    b = transform_bounds("EPSG:4326", ds.crs, *bounds4326, densify_pts=21)
    win = from_bounds(*b, transform=ds.transform).round_offsets().round_lengths()
    win = win.intersection(rasterio.windows.Window(0, 0, ds.width, ds.height))
    arr = read_fn(ds, win)
    tr = ds.window_transform(win)
    shapes = [(transform_geom("EPSG:4326", ds.crs, mapping(g)), k + 1) for k, (_, g, _) in enumerate(bgs)]
    idx = rasterize(shapes, out_shape=arr.shape[-2:], transform=tr, fill=0, dtype="int32", all_touched=False)
    return arr, idx


def canopy_worldcover(bgs, bounds):
    items = stac_search({"collections": ["esa-worldcover"], "bbox": list(bounds),
                         "query": {"esa_worldcover:product_version": {"eq": "2.0.0"}}, "limit": 20})
    log(f"worldcover tiles: {len(items)}")
    tree = np.zeros(len(bgs)); land = np.zeros(len(bgs))
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY="4"):
        for it in items:
            with rasterio.open(sign(it["assets"]["map"]["href"], "esa-worldcover")) as ds:
                try:
                    arr, idx = zonal(ds, bgs, bounds, lambda d, w: d.read(1, window=w))
                except Exception as e:
                    log("worldcover tile skipped", e); continue
                valid = (idx > 0) & (arr != 80) & (arr != 0)     # 80 = permanent water
                ids = idx[valid] - 1
                land += np.bincount(ids, minlength=len(bgs))
                tree += np.bincount(ids, weights=(arr[valid] == 10), minlength=len(bgs))
    return np.where(land > 0, tree / np.maximum(land, 1), np.nan)


def heat_landsat(bgs, bounds, city_geom, max_scenes=4):
    cb = box(*bounds)
    items = []
    for yr in [2025, 2024, 2023, 2022]:
        items += stac_search({"collections": ["landsat-c2-l2"], "bbox": list(bounds),
                              "datetime": f"{yr}-06-01/{yr}-09-15",
                              "query": {"eo:cloud_cover": {"lt": 15}, "platform": {"in": ["landsat-8", "landsat-9"]}},
                              "limit": 50})
    # keep scenes whose footprint covers nearly the whole city, least cloudy first
    good = [it for it in items if shape(it["geometry"]).intersection(cb).area / cb.area > 0.97]
    good.sort(key=lambda it: it["properties"]["eo:cloud_cover"])
    log(f"landsat candidates: {len(items)}, full-coverage: {len(good)}")
    anoms, used = [], []
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY="4"):
        for it in good:
            if len(used) >= max_scenes:
                break
            try:
                with rasterio.open(sign(it["assets"]["lwir11"]["href"], "landsat-c2-l2")) as ds:
                    st_, idx = zonal(ds, bgs, bounds, lambda d, w: d.read(1, window=w))
                with rasterio.open(sign(it["assets"]["qa_pixel"]["href"], "landsat-c2-l2")) as ds:
                    qa, _ = zonal(ds, bgs, bounds, lambda d, w: d.read(1, window=w))
            except Exception as e:
                log("scene skipped", it["id"], e); continue
            # QA_PIXEL bits: 1 dilated cloud, 2 cirrus, 3 cloud, 4 cloud shadow, 5 snow, 7 water
            bad = (qa & ((1 << 1) | (1 << 2) | (1 << 3) | (1 << 4) | (1 << 5) | (1 << 7))) > 0
            ok = (idx > 0) & ~bad & (st_ > 0)
            kelvin = st_.astype("float64") * 0.00341802 + 149.0
            f = (kelvin - 273.15) * 9 / 5 + 32
            ids = idx[ok] - 1
            n = np.bincount(ids, minlength=len(bgs))
            tot = np.bincount(idx[idx > 0] - 1, minlength=len(bgs))
            s = np.bincount(ids, weights=f[ok], minlength=len(bgs))
            mean = np.where(n > 0, s / np.maximum(n, 1), np.nan)
            cover = np.where(tot > 0, n / np.maximum(tot, 1), 0)
            mean[cover < 0.5] = np.nan                      # too cloudy over this block
            if np.isfinite(mean).mean() < 0.85:
                log("scene too cloudy over city", it["id"]); continue
            city_mean = np.nansum(mean * n) / np.sum(n[np.isfinite(mean)])
            anoms.append(mean - city_mean)
            used.append(dict(id=it["id"], date=it["properties"]["datetime"][:10],
                             cloud=it["properties"]["eo:cloud_cover"], city_mean_F=round(float(city_mean), 1)))
            log("scene", it["id"], "city mean %.1f°F" % city_mean)
    if not anoms:
        raise SystemExit("no usable Landsat scene")
    with np.errstate(all="ignore"):
        return np.nanmedian(np.vstack(anoms), axis=0), used


# ── redlining and names ────────────────────────────────────────────────────
def holc_grades(bgs, city):
    path = os.path.join(CACHE, "mappinginequality.json")
    if not os.path.exists(path):
        log("downloading Mapping Inequality")
        with open(path, "wb") as fh:
            fh.write(requests.get(HOLC_URL, headers=UA, timeout=300).content)
    data = json.load(open(path))
    polys = [(f["properties"].get("grade"), shape(f["geometry"]).buffer(0))
             for f in data["features"]
             if f.get("geometry") and f["properties"].get("city") == city and (f["properties"].get("grade") or "") in ("A", "B", "C", "D")]
    log(f"HOLC polygons for {city}: {len(polys)}")
    out = []
    for _, g, _ in bgs:
        best, share = None, 0.0
        for grade, p in polys:
            if p.bounds[0] > g.bounds[2] or p.bounds[2] < g.bounds[0] or p.bounds[1] > g.bounds[3] or p.bounds[3] < g.bounds[1]:
                continue
            a = p.intersection(g).area / g.area
            if a > share:
                best, share = grade, a
        out.append(best if share >= 0.3 else None)
    return out


def osm_names(bgs, bounds):
    x0, y0, x1, y1 = bounds
    q = f"""[out:json][timeout:120];
    (node["place"~"^(neighbourhood|suburb|quarter)$"]({y0},{x0},{y1},{x1}););out body;"""
    try:
        d = get_json(OVERPASS, method="POST", data={"data": q})
    except Exception as e:
        log("overpass failed, no names", e)
        return [None] * len(bgs)
    pts = [(el["tags"].get("name"), Point(el["lon"], el["lat"])) for el in d["elements"] if el.get("tags", {}).get("name")]
    log(f"OSM neighbourhood points: {len(pts)}")
    out = []
    for _, g, _ in bgs:
        inside = [n for n, p in pts if g.contains(p)]
        if inside:
            out.append(inside[0]); continue
        c = g.representative_point()
        best = min(pts, key=lambda t: t[1].distance(c), default=None)
        # ~1.2 km in degrees at mid-latitudes
        out.append(best[0] if best and best[1].distance(c) < 0.012 else None)
    return out


# ── assemble ───────────────────────────────────────────────────────────────
def rnd_geom(g, tol=0.00008):
    g = g.simplify(tol, preserve_topology=True)
    m = mapping(g)
    def r(c):
        return [round(c[0], 5), round(c[1], 5)]
    if m["type"] == "Polygon":
        return {"type": "Polygon", "coordinates": [[r(c) for c in ring] for ring in m["coordinates"]]}
    return {"type": "MultiPolygon", "coordinates": [[[r(c) for c in ring] for ring in poly] for poly in m["coordinates"]]}


def build(cid):
    cfg = CITIES[cid]
    log(f"== {cfg['name']}, {cfg['state']}")
    city = city_boundary(cfg["place"])
    bgs = block_groups(city)
    log(f"block groups inside city: {len(bgs)}")
    acs = load_acs([g for g, _, _ in bgs])
    bgs = [b for b in bgs if acs.get(b[0], {}).get("pop", 0) > 0]
    log(f"populated: {len(bgs)}")
    bounds = unary_union([g for _, g, _ in bgs]).bounds
    rc = os.path.join(CACHE, f"{cid}_rasters.json")
    ids = [g for g, _, _ in bgs]
    cached = json.load(open(rc)) if os.path.exists(rc) else None
    if cached and cached["ids"] == ids:
        log("using cached raster stats")
        canopy = np.array(cached["canopy"], dtype=float); heat = np.array(cached["heat"], dtype=float)
        scenes = cached["scenes"]
    else:
        canopy = canopy_worldcover(bgs, bounds)
        heat, scenes = heat_landsat(bgs, bounds, city)
        json.dump(dict(ids=ids, canopy=[None if not np.isfinite(x) else float(x) for x in canopy],
                       heat=[None if not np.isfinite(x) else float(x) for x in heat], scenes=scenes), open(rc, "w"))
        canopy = np.array([np.nan if x is None else x for x in json.load(open(rc))["canopy"]], dtype=float)
        heat = np.array([np.nan if x is None else x for x in json.load(open(rc))["heat"]], dtype=float)
    holc = holc_grades(bgs, cfg["holc"])
    names = osm_names(bgs, bounds)

    feats = []
    for k, (gid, g, aland) in enumerate(bgs):
        if not (np.isfinite(canopy[k]) and np.isfinite(heat[k])):
            continue
        a = acs[gid]
        c = g.representative_point()
        feats.append(dict(
            id=gid, pop=a["pop"], canopy=round(float(canopy[k]), 4), heat=round(float(heat[k]), 2),
            land_km2=round(aland / 1e6, 4), pov=round(a["pov"], 3), poc=round(a["poc"], 3),
            child=round(a["child"], 3), senior=round(a["senior"], 3), dep=round(a["dep"], 3),
            holc=holc[k], nb=names[k], c=[round(c.x, 5), round(c.y, 5)], geometry=rnd_geom(g)))
    pop = sum(f["pop"] for f in feats)
    out = dict(
        id=cid, city=f"{cfg['name']}, {cfg['state']}", climate=cfg["climate"], n=len(feats), total_pop=pop,
        built=time.strftime("%Y-%m-%d"),
        sources=dict(
            people="US Census Bureau, ACS 2023 5-year (B01003, B01001, B03002, C17002)",
            boundaries="US Census Bureau TIGERweb, ACS 2023 vintage",
            canopy="ESA WorldCover 2021 v200 (10 m), tree-cover class, via Microsoft Planetary Computer",
            heat="USGS Landsat 8/9 Collection 2 Level-2 surface temperature, via Microsoft Planetary Computer",
            redlining="Mapping Inequality, University of Richmond Digital Scholarship Lab (CC BY-NC-SA 4.0)",
            names="OpenStreetMap contributors (ODbL)"),
        scenes=scenes, features=feats)
    os.makedirs(OUTDIR, exist_ok=True)
    path = os.path.join(OUTDIR, f"{cid}.json")
    json.dump(out, open(path, "w"), separators=(",", ":"))
    log(f"wrote {path}: {len(feats)} block groups, {pop:,} people, {os.path.getsize(path)/1024:.0f} KB")
    update_index()


def update_index():
    idx = []
    for cid in CITIES:
        p = os.path.join(OUTDIR, f"{cid}.json")
        if not os.path.exists(p):
            continue
        d = json.load(open(p))
        F = d["features"]
        pw = lambda k: sum(f[k] * f["pop"] for f in F) / d["total_pop"]
        hot = sorted(F, key=lambda f: -f["heat"])
        cfg = CITIES[cid]
        idx.append(dict(id=cid, city=d["city"], climate=d["climate"], n=d["n"], pop=d["total_pop"],
                        goal=cfg["goal"], goal_note=cfg["goal_note"],
                        canopy=round(pw("canopy"), 3),
                        heat_spread=round(st.mean(f["heat"] for f in hot[: max(1, len(F) // 10)])
                                          - st.mean(f["heat"] for f in hot[-max(1, len(F) // 10):]), 1),
                        holc=sum(1 for f in F if f["holc"]), scenes=[s["date"] for s in d["scenes"]],
                        center=[round(st.mean(f["c"][0] for f in F), 4), round(st.mean(f["c"][1] for f in F), 4)]))
    json.dump(idx, open(os.path.join(OUTDIR, "index.json"), "w"), indent=1)
    log("index:", [c["id"] for c in idx])


if __name__ == "__main__":
    if sys.argv[1:] == ["--index"]:
        update_index(); sys.exit()
    for cid in sys.argv[1:] or ["austin"]:
        build(cid)
