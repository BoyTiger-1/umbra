#!/usr/bin/env python3
"""Check Umbra's national pipeline against an independent source for Austin.

American Forests' Tree Equity Score publishes per-block-group canopy and surface-heat
for Austin. We fetch it live (it is not redistributed in this repo), join it to our
block groups spatially (TES centroid inside our polygon) and report how well the two
agree. Run after `national.py austin`:

    .venv/bin/python pipeline/validate_austin.py
"""
import json, os, sys
import numpy as np, requests
from shapely.geometry import shape, Point
from shapely.strtree import STRtree

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "raw", "austin_tes_raw.geojson")
URL = ("https://services.arcgis.com/0L95CJ0VTaxqcmED/ArcGIS/rest/services/tree_equity_score_austin/"
       "FeatureServer/0/query")
if not os.path.exists(RAW):
    os.makedirs(os.path.dirname(RAW), exist_ok=True)
    r = requests.get(URL, params=dict(where="1=1", outFields="GEOID,treecanopy,temp_diff,cbg_pop,holc_grade",
                                      outSR=4326, f="geojson"), timeout=120)
    open(RAW, "wb").write(r.content)
tes = json.load(open(RAW))["features"]
ours = json.load(open(os.path.join(HERE, "..", "app", "data", "cities", "austin.json")))["features"]
polys = [shape(f["geometry"]) for f in ours]
tree = STRtree(polys)
pairs = []
for t in tes:
    p = t["properties"]
    c = shape(t["geometry"]).representative_point()
    for k in tree.query(c):
        if polys[k].contains(c):
            pairs.append((p["treecanopy"], ours[k]["canopy"], p["temp_diff"], ours[k]["heat"]))
            break
a = np.array(pairs, dtype=float)
r_can = np.corrcoef(a[:, 0], a[:, 1])[0, 1]
r_heat = np.corrcoef(a[:, 2], a[:, 3])[0, 1]
rank = lambda x: np.argsort(np.argsort(x))
rho_can = np.corrcoef(rank(a[:, 0]), rank(a[:, 1]))[0, 1]
rho_heat = np.corrcoef(rank(a[:, 2]), rank(a[:, 3]))[0, 1]
slope = np.polyfit(a[:, 0], a[:, 1], 1)
res = dict(matched=len(pairs), tes_blocks=len(tes),
           canopy_pearson=round(r_can, 3), canopy_spearman=round(rho_can, 3),
           canopy_mean_tes=round(a[:, 0].mean(), 3), canopy_mean_ours=round(a[:, 1].mean(), 3),
           canopy_fit=[round(slope[0], 3), round(slope[1], 3)],
           heat_pearson=round(r_heat, 3), heat_spearman=round(rho_heat, 3),
           heat_sd_tes=round(a[:, 2].std(), 2), heat_sd_ours=round(a[:, 3].std(), 2))
print(json.dumps(res, indent=1))
json.dump(res, open(os.path.join(HERE, "..", "app", "data", "cities", "austin_validation.json"), "w"), indent=1)
