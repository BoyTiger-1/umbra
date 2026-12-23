"""Street-level ground for the map: what the satellites saw between the block groups.

For each city already built by national.py this writes, into app/data/ground/:
  <city>.heat.gz    30 m midday surface-heat anomaly (°F vs the city mean), one byte per pixel
  <city>.trees.gz   10 m tree-cover mask from ESA WorldCover 2021, one bit per pixel
  <city>.json       grid definition, named streets and water (Census TIGER/Line 2023)

The heat pixels use the SAME scenes, masks and "median of (scene minus city mean)" as the
block-group numbers in national.py, so a street reading and its block's reading agree in
kind. Both grids are Web Mercator, so the browser can index them directly.

    .venv/bin/python -W ignore pipeline/ground.py austin phoenix ...
"""
import gzip, io, json, math, os, sys, tempfile, urllib.request, zipfile, struct
from collections import defaultdict

import numpy as np
import rasterio
from rasterio.transform import from_origin
from rasterio.warp import reproject, Resampling, transform_bounds
from rasterio.windows import from_bounds
from shapely.geometry import shape, LineString, MultiLineString, Polygon, box, Point
from shapely.ops import linemerge, unary_union
from shapely.strtree import STRtree
from shapely.prepared import prep

sys.path.insert(0, os.path.dirname(__file__))
from national import sign, stac_search, log  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "app/data/ground")
R = 6378137.0
COUNTIES = {"austin": ["48453", "48491", "48209"], "phoenix": ["04013"], "houston": ["48201", "48157", "48339"],
            "atlanta": ["13121", "13089"], "philadelphia": ["42101", "42045", "42091", "34007"], "seattle": ["53033"]}
MARGIN = 0.03
OFFSET, SCALE = 25.0, 4.0        # byte = round((anomaly + 25) * 4) + 1, 0 = no reading


def merc(lon, lat):
    return R * math.radians(lon), R * math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))


def grid(b, metres):
    """Web Mercator grid over lon/lat bounds whose cells are `metres` wide on the ground."""
    x0, y0 = merc(b[0], b[1]); x1, y1 = merc(b[2], b[3])
    res = metres / math.cos(math.radians((b[1] + b[3]) / 2))
    w, h = math.ceil((x1 - x0) / res), math.ceil((y1 - y0) / res)
    return dict(x0=round(x0, 2), y1=round(y1, 2), res=round(res, 5), w=w, h=h)


def onto(ds, g, b, resampling, nodata=0):
    """Read the part of a raster covering bounds b and warp it onto grid g."""
    bb = transform_bounds("EPSG:4326", ds.crs, *b, densify_pts=21)
    win = from_bounds(*bb, transform=ds.transform).round_offsets().round_lengths()
    win = win.intersection(rasterio.windows.Window(0, 0, ds.width, ds.height))
    src = ds.read(1, window=win)
    dst = np.zeros((g["h"], g["w"]), dtype=src.dtype)
    reproject(src, dst, src_transform=ds.window_transform(win), src_crs=ds.crs, src_nodata=nodata, dst_nodata=nodata,
              dst_transform=from_origin(g["x0"], g["y1"], g["res"], g["res"]), dst_crs="EPSG:3857", resampling=resampling, num_threads=2)
    return dst


def heat(city, g, b):
    stack = []
    for s in city["scenes"]:
        it = stac_search({"collections": ["landsat-c2-l2"], "ids": [s["id"]]})[0]
        with rasterio.open(sign(it["assets"]["lwir11"]["href"], "landsat-c2-l2")) as ds:
            st = onto(ds, g, b, Resampling.nearest)
        with rasterio.open(sign(it["assets"]["qa_pixel"]["href"], "landsat-c2-l2")) as ds:
            qa = onto(ds, g, b, Resampling.nearest)
        bad = (qa & ((1 << 1) | (1 << 2) | (1 << 3) | (1 << 4) | (1 << 5) | (1 << 7))) > 0
        f = ((st.astype("float32") * 0.00341802 + 149.0) - 273.15) * 9 / 5 + 32 - s["city_mean_F"]
        f[bad | (st == 0)] = np.nan
        stack.append(f); log("  scene", s["id"], "valid %.0f%%" % (100 * np.isfinite(f).mean()))
    a = np.nanmedian(np.stack(stack), axis=0)
    byte = np.where(np.isfinite(a), np.clip(np.round((a + OFFSET) * SCALE) + 1, 1, 255), 0).astype("uint8")
    return byte


def trees(g, b):
    items = stac_search({"collections": ["esa-worldcover"], "bbox": list(b),
                         "query": {"esa_worldcover:product_version": {"eq": "2.0.0"}}, "limit": 20})
    m = np.zeros((g["h"], g["w"]), dtype=bool)
    for it in items:
        with rasterio.open(sign(it["assets"]["map"]["href"], "esa-worldcover")) as ds:
            try: m |= onto(ds, g, b, Resampling.nearest) == 10
            except Exception as e: log("  tile skipped", e)
    return m


# ── TIGER/Line shapefiles, read directly (shp + dbf) ──
def tiger(kind, fips):
    cache = os.path.join(ROOT, "pipeline/cache/tiger"); os.makedirs(cache, exist_ok=True)
    p = os.path.join(cache, f"{kind}_{fips}.zip")
    if not os.path.exists(p):
        u = f"https://www2.census.gov/geo/tiger/TIGER2023/{kind.upper()}/tl_2023_{fips}_{kind}.zip"
        log("  get", u); urllib.request.urlretrieve(u, p)
    z = zipfile.ZipFile(p); base = [n for n in z.namelist() if n.endswith(".shp")][0][:-4]
    dbf = z.read(base + ".dbf"); n, hl, rl = struct.unpack("<IHH", dbf[4:12])
    fields, o, pos = [], 32, 1
    while dbf[o] != 0x0D:
        fields.append((dbf[o:o + 11].split(b"\0")[0].decode(), pos, dbf[o + 16])); pos += dbf[o + 16]; o += 32
    shp = z.read(base + ".shp"); o, i = 100, 0
    while o < len(shp):
        ln = struct.unpack(">I", shp[o + 4:o + 8])[0] * 2; rec = shp[o + 8:o + 8 + ln]; o += 8 + ln
        row = dbf[hl + i * rl: hl + (i + 1) * rl]; i += 1
        if struct.unpack("<I", rec[:4])[0] == 0: continue
        np_, nv = struct.unpack("<II", rec[36:44])
        parts = list(struct.unpack(f"<{np_}I", rec[44:44 + 4 * np_])) + [nv]
        xy = np.frombuffer(rec, "<f8", nv * 2, 44 + 4 * np_).reshape(-1, 2)
        yield {k: row[a:a + w].decode("latin1").strip() for k, a, w in fields}, [xy[parts[k]:parts[k + 1]] for k in range(np_)]


CLS = {"S1100": 1, "S1200": 2, "S1400": 3, "S1630": 4}


def delta(coords, ox, oy):
    """Integer 1e-5 degree deltas from (ox, oy): short to store, exact to about a metre."""
    out, px, py = [], 0, 0
    for x, y in coords:
        X, Y = round((x - ox) * 1e5), round((y - oy) * 1e5)
        if out and X == px and Y == py: continue
        out += [X - px, Y - py]; px, py = X, Y
    return out


def streets(cid, b, zone):
    frame, near, by = box(*b), prep(zone.buffer(0.004)), defaultdict(list)
    seen = set()
    for fips in COUNTIES[cid]:
        for a, parts in tiger("roads", fips):
            c = CLS.get(a["MTFCC"])
            if not c or a["LINEARID"] in seen: continue
            seen.add(a["LINEARID"])
            for p in parts:
                l = LineString(p)
                if not l.intersects(frame) or (c >= 3 and not near.intersects(l)): continue
                by[(a["FULLNAME"], c)].append(l)
    out, inz = [], prep(zone)
    for (name, c), ls in by.items():
        # one record per real street: pieces with the same name that nearly touch
        g = unary_union([l.buffer(0.0011) for l in ls]) if name else None
        blobs = [ls] if g is None else [[l for l in ls if p.intersects(l)] for p in (g.geoms if hasattr(g, "geoms") else [g])]
        for group in blobs:
            u = unary_union(group); m = linemerge(u) if u.geom_type != "LineString" else u
            lines = [l.simplify(0.00003) for l in (m.geoms if hasattr(m, "geoms") else [m])]
            deg = sum(l.length for l in lines)
            hit = 1 if name and any(inz.intersects(l) for l in lines) else 0
            out.append([name, c, hit, [delta(l.coords, b[0], b[1]) for l in lines]])
    out.sort(key=lambda r: (r[0] == "", r[0], r[1]))
    return out


def water(cid, b):
    frame, polys = box(*b), []
    for fips in COUNTIES[cid]:
        for a, parts in tiger("areawater", fips):
            for p in [Polygon(q) for q in parts if len(q) > 3]:
                if not p.is_valid: p = p.buffer(0)
                if p.area < 4e-7 or not p.intersects(frame): continue
                q = p.intersection(frame).simplify(0.00006)
                polys += [x for x in (q.geoms if hasattr(q, "geoms") else [q]) if x.geom_type == "Polygon" and x.area > 4e-7]
    return [delta(p.exterior.coords, b[0], b[1]) for p in polys]


def gz(name, raw):
    p = os.path.join(OUT, name)
    with open(p, "wb") as fh, gzip.GzipFile(fileobj=fh, mode="wb", compresslevel=9, mtime=0) as z: z.write(raw)
    log("  wrote", name, os.path.getsize(p) // 1024, "KB")


def build(cid):
    os.makedirs(OUT, exist_ok=True)
    city = json.load(open(os.path.join(ROOT, f"app/data/cities/{cid}.json")))
    geoms = [shape(f["geometry"]).buffer(0) for f in city["features"]]
    zone = unary_union(geoms); x0, y0, x1, y1 = zone.bounds
    b = [round(x0 - MARGIN, 5), round(y0 - MARGIN, 5), round(x1 + MARGIN, 5), round(y1 + MARGIN, 5)]
    log(cid, b)
    s = streets(cid, b, zone); w = water(cid, b)
    log("  streets", len(s), "in city", sum(r[2] for r in s), "water", len(w))
    gh, gt = grid(b, 30), grid(b, 10)
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY="4"):
        h = heat(city, gh, b); gz(f"{cid}.heat.gz", h.tobytes()); del h
        t = trees(gt, b); log("  tree share %.3f" % t.mean()); gz(f"{cid}.trees.gz", np.packbits(t, axis=1).tobytes())
    meta = {"id": cid, "bounds": b, "origin": b[:2], "heat": {**gh, "offset": OFFSET, "scale": SCALE}, "trees": gt,
            "scenes": [x["date"] for x in city["scenes"]], "streets": s, "water": w,
            "credits": "Landsat 8/9 C2 L2 (USGS, public domain); ESA WorldCover 2021 v200 (CC BY 4.0); streets and water: US Census Bureau TIGER/Line 2023 (public domain)"}
    p = os.path.join(OUT, f"{cid}.json"); json.dump(meta, open(p, "w"), separators=(",", ":"), ensure_ascii=False)
    log("  wrote", p, os.path.getsize(p) // 1024, "KB")


if __name__ == "__main__":
    for c in sys.argv[1:] or list(COUNTIES): build(c)
