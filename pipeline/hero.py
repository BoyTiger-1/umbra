"""Cut the real data for the landing-page instrument: one Austin block group as
the satellite saw it on one July morning.

Reads, for a ~1.6 km box around the block group:
  * Landsat 9 Collection 2 L2 surface temperature (ST_B10, 30 m) for 18 July 2023
  * the QA_PIXEL mask for the same scene
  * ESA WorldCover 2021 tree pixels (10 m)
and writes app/data/hero.json in a local metric frame (metres east/north of the
block group's centroid). Nothing in that file is synthetic.

    .venv/bin/python -W ignore pipeline/hero.py
"""
import json, math, os, sys

import numpy as np
import rasterio
from rasterio.windows import from_bounds
from rasterio.warp import transform_bounds, transform as warp_xy
from shapely.geometry import shape, Point

sys.path.insert(0, os.path.dirname(__file__))
from national import sign, stac_search, log  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BG = "484530023152"                      # East Riverside - Oltorf, Austin
SCENE = "LC09_L2SP_027039_20230718_02_T1"
MARGIN_M = 520

city = json.load(open(os.path.join(ROOT, "app/data/cities/austin.json")))
feat = next(f for f in city["features"] if f["id"] == BG)
scene_meta = next(s for s in city["scenes"] if s["id"] == SCENE)
poly = shape(feat["geometry"])
lon0, lat0 = poly.centroid.x, poly.centroid.y
MX = 111320 * math.cos(math.radians(lat0))
MY = 110540


def to_local(lon, lat):
    return (lon - lon0) * MX, (lat - lat0) * MY


minx, miny, maxx, maxy = poly.bounds
half = max((maxx - minx) * MX, (maxy - miny) * MY) / 2 + MARGIN_M
bounds = (lon0 - half / MX, lat0 - half / MY, lon0 + half / MX, lat0 + half / MY)

# ── Landsat ──
item = stac_search({"collections": ["landsat-c2-l2"], "ids": [SCENE]})[0]
when = item["properties"]["datetime"]
with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR"):
    out = {}
    for band in ["lwir11", "qa_pixel"]:
        with rasterio.open(sign(item["assets"][band]["href"], "landsat-c2-l2")) as ds:
            b = transform_bounds("EPSG:4326", ds.crs, *bounds, densify_pts=21)
            win = from_bounds(*b, transform=ds.transform).round_offsets().round_lengths()
            out[band] = ds.read(1, window=win)
            tr, crs = ds.window_transform(win), ds.crs
st_, qa = out["lwir11"], out["qa_pixel"]
bad = (qa & ((1 << 1) | (1 << 2) | (1 << 3) | (1 << 4) | (1 << 5) | (1 << 7))) > 0
f = ((st_.astype("float64") * 0.00341802 + 149.0) - 273.15) * 9 / 5 + 32
f[bad | (st_ == 0)] = np.nan
ny, nx = f.shape
# pixel centres -> lon/lat -> local metres
cols, rows = np.meshgrid(np.arange(nx) + 0.5, np.arange(ny) + 0.5)
xs, ys = rasterio.transform.xy(tr, rows.ravel() - 0.5, cols.ravel() - 0.5, offset="center")
lons, lats = warp_xy(crs, "EPSG:4326", list(np.ravel(xs)), list(np.ravel(ys)))
px = [to_local(a, b) for a, b in zip(lons, lats)]
inside = np.array([poly.contains(Point(a, b)) for a, b in zip(lons, lats)]).reshape(ny, nx)
block_mean = float(np.nanmean(f[inside]))
log(f"landsat {SCENE} {when}: {nx}x{ny} px, block mean {block_mean:.1f}F, "
    f"city mean {scene_meta['city_mean_F']}F, {int(inside.sum())} px inside")

# ── WorldCover trees ──
wc = stac_search({"collections": ["esa-worldcover"], "bbox": list(bounds)})
wc = [it for it in wc if it["properties"].get("esa_worldcover:product_version", "2.0.0").startswith("2")] or wc
trees = []
with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR"):
    with rasterio.open(sign(wc[0]["assets"]["map"]["href"], "esa-worldcover")) as ds:
        win = from_bounds(*bounds, transform=ds.transform).round_offsets().round_lengths()
        arr = ds.read(1, window=win)
        wtr = ds.window_transform(win)
for r, c in zip(*np.nonzero(arr == 10)):
    lon, lat = rasterio.transform.xy(wtr, r, c, offset="center")
    trees.append([round(v, 1) for v in to_local(lon, lat)])
cell = (abs(wtr.a) * MX, abs(wtr.e) * MY)
log(f"worldcover: {len(trees)} tree cells of {arr.size}")

ring = [[round(v, 1) for v in to_local(a, b)] for a, b in poly.exterior.coords]
data = {
    "bg": BG, "nb": feat["nb"], "pop": feat["pop"], "canopy": feat["canopy"], "heat": feat["heat"],
    "land_km2": feat["land_km2"],
    "scene": {"id": SCENE, "datetime": when, "city_mean_F": scene_meta["city_mean_F"],
              "block_mean_F": round(block_mean, 1)},
    "half_m": round(half, 1),
    "ring": ring,
    "landsat": {"cell_m": 30, "px": [[round(x, 1), round(y, 1), (None if not np.isfinite(v) else round(float(v), 1))]
                                     for (x, y), v in zip(px, f.ravel())]},
    "worldcover": {"cell_m": [round(cell[0], 2), round(cell[1], 2)], "trees": trees},
    "credits": "Landsat 9 C2 L2 ST_B10 (USGS), ESA WorldCover 2021 v200 (CC BY 4.0), US Census TIGER/ACS 2023",
}
path = os.path.join(ROOT, "app/data/hero.json")
json.dump(data, open(path, "w"), separators=(",", ":"))
log("wrote", path, os.path.getsize(path) // 1024, "KB")
