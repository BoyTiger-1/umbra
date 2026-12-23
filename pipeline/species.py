"""Street-tree list for the "Trees" step, straight from USDA PLANTS (public domain).

Input: the PLANTS trait archive republished by the Encyclopedia of Life
(https://zenodo.org/records/20646743, file usda_plant_traits.tar.gz), unpacked.
Nothing is filled in by hand: a species without PLANTS characteristics is left out.

    python3 pipeline/species.py /path/to/unpacked  >  app/data/species.json
"""
import csv, json, sys, os
from collections import defaultdict
csv.field_size_limit(10**9)
SRC = sys.argv[1]
# Common names are the PLANTS ones. Ashes are left out on purpose (emerald ash borer).
NAMES = {"QUVI": "Live oak", "QUSH": "Shumard oak", "QUMU": "Chinkapin oak", "QUBI": "Swamp white oak", "QUPH": "Willow oak",
  "QUMA2": "Bur oak", "QUGA4": "Oregon white oak", "QURU": "Northern red oak", "QUNI": "Water oak", "QULY": "Overcup oak",
  "ULCR": "Cedar elm", "ULAM": "American elm", "TADI2": "Bald cypress", "CAIL2": "Pecan", "CECA4": "Eastern redbud",
  "PLOC": "American sycamore", "PLWR2": "Arizona sycamore", "LIST2": "Sweetgum", "LITU": "Tuliptree", "NYSY": "Blackgum",
  "ACRU": "Red maple", "ACSA3": "Sugar maple", "MAGR4": "Southern magnolia", "ILVO": "Yaupon", "CHLI2": "Desert willow",
  "OLTE": "Desert ironwood", "CEOC": "Common hackberry", "CELA": "Sugarberry", "CELAR": "Netleaf hackberry", "GLTR": "Honeylocust",
  "GYDI": "Kentucky coffeetree", "AMLA": "Allegheny serviceberry", "BENI": "River birch", "ACMA3": "Bigleaf maple",
  "PSME": "Douglas-fir", "THPL": "Western redcedar", "ACCI": "Vine maple", "PITA": "Loblolly pine", "TIAM": "American basswood",
  "COFL2": "Flowering dogwood", "CONU4": "Pacific dogwood", "ARME": "Pacific madrone", "OSVI": "Hophornbeam", "CACA18": "American hornbeam"}
LEVEL = {"260413007": "none", "PATO_0002394": "low", "PATO_0000461": "medium", "PATO_0002393": "high",
         "Thesaurus.owl#C25227": "high", "Thesaurus.owl#C49507": "medium", "Thesaurus.owl#C54722": "low"}
LIFE = {"PATO_0001603": "long", "moderateLifeSpan": "moderate", "PATO_0001604": "short"}
SHAPE = {"PATO_0002021": "conical"}
STATES = {"austin": "Texas", "phoenix": "Arizona", "houston": "Texas", "atlanta": "Georgia", "philadelphia": "Pennsylvania", "seattle": "Washington"}

rows = lambda n: csv.DictReader(open(os.path.join(SRC, n), encoding="utf-8"), delimiter="\t", quoting=csv.QUOTE_NONE)
sci = {r["taxonID"]: r["scientificName"] for r in rows("taxon.tab") if r["taxonID"] in NAMES}
occ = {r["occurrenceID"]: r["taxonID"] for r in rows("occurrence_specific.tab") if r["taxonID"] in NAMES}
d, present = defaultdict(lambda: defaultdict(list)), defaultdict(set)
for r in rows("measurement_or_fact_specific.tab"):
    t = occ.get(r["occurrenceID"])
    if not t: continue
    k = r["measurementType"].split("/")[-1]
    if k == "Present": present[t].add(r["measurementRemarks"].strip() or r["measurementValue"])
    d[t][k].append((r["measurementValue"].split("/")[-1], r["statisticalMethod"].split("/")[-1]))


def val(t, k, stat=None):
    return next((v for v, s in d[t].get(k, []) if stat is None or s == stat), None)
def num(t, k, stat=None):
    v = val(t, k, stat); return round(float(v), 1) if v is not None else None
MIN, MAX, AVG = "SIO_001113", "SIO_001114", "SIO_001110"
out = []
for t, name in NAMES.items():
    if "MoistureUse" not in d[t]: continue
    p = present[t]
    out.append(dict(id=t, name=name, sci=" ".join(sci[t].split()[:2]) if t != "CELAR" else "Celtis laevigata var. reticulata",
        h20=num(t, "TO_0000207", MAX), hmax=num(t, "TO_0000207", AVG), water=LEVEL[val(t, "MoistureUse")],
        drought=LEVEL[val(t, "TO_0000276")], wet=LEVEL[val(t, "AnaerobicSoilTolerance")], lime=LEVEL.get(val(t, "CalcareousSoilTolerance")),
        salt=LEVEL[val(t, "TO_0006001")], shade=LEVEL[val(t, "ShadeTolerance")], ph=[num(t, "SoilPH", MIN), num(t, "SoilPH", MAX)],
        rain=[num(t, "PrecipitationTolerance", MIN), num(t, "PrecipitationTolerance", MAX)], root=num(t, "SoilDepth", MIN),
        tmin=num(t, "TemperatureTolerance", MIN), life=LIFE[val(t, "PATO_0000050")],
        evergreen=val(t, "PATO_0001729") == "PATO_0001733", shape=SHAPE.get(val(t, "PATO_0000052"), "round"),
        cities=[c for c, s in STATES.items() if s in p]))
json.dump({"source": "USDA NRCS, PLANTS Database characteristics (public domain), as archived by the Encyclopedia of Life, Zenodo 20646743",
           "note": "PLANTS describes its characteristics as approximations from field observation and the literature, not precise measurements.",
           "species": sorted(out, key=lambda s: s["name"])}, sys.stdout, indent=0)
print(len(out), {c: sum(c in s["cities"] for s in out) for c in STATES}, file=sys.stderr)
