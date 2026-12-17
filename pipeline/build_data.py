#!/usr/bin/env python3
"""Compact the raw Tree Equity Score GeoJSON into the slice Umbra's app loads.

Input : austin_tes_raw.geojson  (American Forests Tree Equity Score, Austin block groups, WGS84)
Output: app/data/austin.json

We keep only the fields the optimizer and map need, round coordinates to 5 d.p.
(~1 m precision — plenty for block-group polygons) and precompute a centroid per
block group for map labels. No modelling happens here; the cooling model lives in
the app so it stays inspectable and tunable.
"""
import json, sys, os

RAW = sys.argv[1] if len(sys.argv) > 1 else "austin_tes_raw.geojson"
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(
    os.path.dirname(__file__), "..", "app", "data", "austin.json")


def round_ring(ring):
    return [[round(x, 5), round(y, 5)] for x, y in ring]


def round_geom(geom):
    t = geom["type"]
    c = geom["coordinates"]
    if t == "Polygon":
        return {"type": "Polygon", "coordinates": [round_ring(r) for r in c]}
    if t == "MultiPolygon":
        return {"type": "MultiPolygon",
                "coordinates": [[round_ring(r) for r in poly] for poly in c]}
    raise ValueError(t)


def centroid(geom):
    """Area-weighted centroid of the largest ring (good enough for a label)."""
    def ring_centroid(ring):
        a = cx = cy = 0.0
        for i in range(len(ring) - 1):
            x0, y0 = ring[i]
            x1, y1 = ring[i + 1]
            cross = x0 * y1 - x1 * y0
            a += cross
            cx += (x0 + x1) * cross
            cy += (y0 + y1) * cross
        if a == 0:
            xs = [p[0] for p in ring]; ys = [p[1] for p in ring]
            return (sum(xs) / len(xs), sum(ys) / len(ys), 0.0)
        a *= 0.5
        return (cx / (6 * a), cy / (6 * a), abs(a))
    if geom["type"] == "Polygon":
        rings = [geom["coordinates"][0]]
    else:
        rings = [poly[0] for poly in geom["coordinates"]]
    best = max((ring_centroid(r) for r in rings), key=lambda t: t[2])
    return [round(best[0], 5), round(best[1], 5)]


NB = os.path.join(os.path.dirname(__file__), "austin_neighborhoods.geojson")


def nice_name(raw):
    """Title-case planning-area names but keep short acronyms (MLK, UT) and Mc-names."""
    words = []
    for w in raw.strip().split():
        if len(w) <= 3 and w.isupper() and w.isalpha() and w not in ("THE", "AND", "OAK", "DEL", "OLD", "AT"):
            words.append(w)
        else:
            t = w.title()
            if t.startswith("Mc") and len(t) > 2:
                t = "Mc" + t[2:].capitalize()
            words.append(t)
    out = " ".join(words).replace(" At ", " at ").replace("Mlk-", "MLK-")
    return {"Rmma": "RMMA"}.get(out, out)


def load_neighborhoods():
    """City of Austin Neighborhood Planning Areas (data.austintexas.gov, a7ap-j2yt)."""
    if not os.path.exists(NB):
        return []
    out = []
    for f in json.load(open(NB))["features"]:
        g = f["geometry"]
        polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
        name = nice_name(f["properties"].get("neighname") or "")
        xs = [p[0] for poly in polys for p in poly[0]]
        ys = [p[1] for poly in polys for p in poly[0]]
        out.append((name, polys, (min(xs), min(ys), max(xs), max(ys))))
    return out


def in_ring(x, y, ring):
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def name_for(pt, nbs):
    x, y = pt
    for name, polys, (x0, y0, x1, y1) in nbs:
        if not (x0 <= x <= x1 and y0 <= y <= y1):
            continue
        for poly in polys:
            if in_ring(x, y, poly[0]) and not any(in_ring(x, y, h) for h in poly[1:]):
                return name
    return None


def num(v, d=0.0):
    return float(v) if isinstance(v, (int, float)) else d


def main():
    data = json.load(open(RAW))
    nbs = load_neighborhoods()
    feats = []
    for f in data["features"]:
        p = f["properties"]
        geom = round_geom(f["geometry"])
        pop = int(num(p.get("cbg_pop")))
        if pop <= 0:
            # zero-population block groups (e.g. parks, airports) can't carry a
            # people-weighted benefit; skip them from the optimizer universe.
            continue
        feats.append({
            "id": p.get("GEOID"),
            "pop": pop,
            "canopy": round(num(p.get("treecanopy")), 4),       # current canopy fraction
            "goal": round(num(p.get("tc_goal")), 4),            # equity canopy goal
            "gap": round(num(p.get("tc_gap")), 4),              # goal - canopy (headroom)
            "heat": round(num(p.get("temp_diff")), 2),          # °F vs city mean (LST anomaly)
            "land_km2": round(num(p.get("land_area")), 4),   # km² (verified vs Shape__Area in ft²)
            "pov": round(num(p.get("pctpov")), 3),
            "poc": round(num(p.get("pctpoc")), 3),
            "child": round(num(p.get("child_perc")), 3),
            "senior": round(num(p.get("seniorperc")), 3),
            "dep": round(num(p.get("dep_ratio")), 3),
            "ej": 1 if str(p.get("ej_disadva", "")).strip().lower() == "yes" else 0,
            "holc": str(p.get("holc_grade", "")).strip() or None,  # A/B/C/D redlining grade
            "tes": round(num(p.get("tes")), 1),
            "c": centroid(geom),
            "nb": name_for(centroid(geom), nbs),
            "geometry": geom,
        })

    tot_pop = sum(f["pop"] for f in feats)
    out = {
        "city": "Austin, TX",
        "source": "American Forests — Tree Equity Score (block-group layer)",
        "source_url": "https://www.treeequityscore.org",
        "generated_fields": "heat = surface-temperature anomaly (°F) vs city mean; "
                            "gap = canopy goal minus current canopy",
        "n": len(feats),
        "total_pop": tot_pop,
        "features": feats,
    }
    os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
    json.dump(out, open(OUT, "w"), separators=(",", ":"))
    kb = os.path.getsize(OUT) / 1024
    named = sum(1 for f in feats if f["nb"])
    print(f"neighborhood names: {named}/{len(feats)} block groups inside a planning area")
    print(f"wrote {OUT}  ({len(feats)} block groups, {tot_pop:,} people, {kb:.0f} KB)")


if __name__ == "__main__":
    main()
