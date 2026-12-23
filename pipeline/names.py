"""Fill missing neighbourhood names in an existing city file (names only; nothing the
model reads is touched).   .venv/bin/python pipeline/names.py seattle
"""
import json, os, sys
from shapely.geometry import shape
sys.path.insert(0, os.path.dirname(__file__))
from national import osm_names
P = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app/data/cities/{}.json")
for cid in sys.argv[1:]:
    d = json.load(open(P.format(cid))); F = d["features"]
    g = [shape(f["geometry"]).buffer(0) for f in F]
    xs = [x.bounds for x in g]
    b = (min(x[0] for x in xs), min(x[1] for x in xs), max(x[2] for x in xs), max(x[3] for x in xs))
    n = osm_names([(f["id"], q, None) for f, q in zip(F, g)], b)
    for f, name in zip(F, n): f["nb"] = f["nb"] or name
    json.dump(d, open(P.format(cid), "w"), separators=(",", ":"), ensure_ascii=False)
    print(cid, sum(1 for f in F if f["nb"]), "of", len(F), "named")
