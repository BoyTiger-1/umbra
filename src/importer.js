/* Import: turn a user's file into planting constraints, or into a whole new city.
   Pure functions (no DOM) so they can be unit-tested in Node.

   Planting sites / limits — accepted shapes
     CSV  geoid,max_trees[,min_trees][,exclude]      rules per block group
     CSV  lat,lon[,capacity]                          candidate planting sites
     GeoJSON Point features [capacity]                candidate planting sites
     GeoJSON Polygon features with exclude=true       no-plant zones
     GeoJSON Polygon features with capacity=N         a site area holding N trees
   Your own city — a GeoJSON FeatureCollection of polygons with, at minimum,
   population, tree canopy and surface temperature per zone. */

/* ── CSV ── */
export function parseCSV(text) {
  const rows = []; let row = [], cell = "", q = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === "," || c === "\t" || c === ";") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((x) => x.trim() !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell); if (row.some((x) => x.trim() !== "")) rows.push(row);
  if (!rows.length) return { header: [], rows: [] };
  const header = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  return { header, rows: rows.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? "").trim()]))) };
}

const pick = (header, names) => names.find((n) => header.includes(n));
const truthy = (v) => /^(1|true|yes|y|x)$/i.test(String(v ?? "").trim());
export const normGeoid = (v) => { const d = String(v ?? "").replace(/\D/g, ""); return d.length >= 11 && d.length <= 12 ? d.padStart(12, "0") : d; };

/* ── geometry ── */
function ringContains(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export function geomContains(geom, x, y) {
  const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.type === "MultiPolygon" ? geom.coordinates : [];
  return polys.some((p) => ringContains(x, y, p[0]) && !p.slice(1).some((h) => ringContains(x, y, h)));
}
export function bbox(geom) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
  for (const p of polys) for (const [x, y] of p[0]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return [x0, y0, x1, y1];
}
/* Planar area with a cos(lat) correction, in km² — accurate to <1% at city scale. */
export function areaKm2(geom) {
  const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
  let a = 0;
  for (const p of polys) p.forEach((ring, ri) => {
    let s = 0, lat = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { s += (ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1]); lat += ring[i][1]; }
    lat /= ring.length;
    const km = Math.abs(s / 2) * 111.32 * 111.32 * Math.cos((lat * Math.PI) / 180);
    a += ri === 0 ? km : -km;
  });
  return Math.max(0, a);
}
export function centroid(geom) {
  const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
  let best = null, bestA = -1;
  for (const p of polys) {
    const r = p[0]; let a = 0, cx = 0, cy = 0;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const c = r[j][0] * r[i][1] - r[i][0] * r[j][1]; a += c; cx += (r[j][0] + r[i][0]) * c; cy += (r[j][1] + r[i][1]) * c; }
    if (Math.abs(a) > bestA) { bestA = Math.abs(a); best = a ? [cx / (3 * a), cy / (3 * a)] : r[0]; }
  }
  return best;
}

export function locator(features) {
  const boxes = features.map((f) => bbox(f.geometry));
  return (x, y) => {
    for (let i = 0; i < features.length; i++) {
      const b = boxes[i];
      if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
      if (geomContains(features[i].geometry, x, y)) return i;
    }
    return -1;
  };
}

/* ── planting sites / limits ── */
export function parseSites(text, filename, features) {
  const out = { kind: "", caps: {}, must: {}, exclude: [], sitesOnly: false, matched: 0, sites: 0, unmatched: [], errors: [] };
  const byId = new Map(features.map((f, i) => [f.id, i]));
  const where = locator(features);
  const addSite = (x, y, cap, row) => {
    out.sites++;
    if (!Number.isFinite(x) || !Number.isFinite(y)) { out.unmatched.push({ row, reason: "missing or non-numeric coordinates" }); return; }
    if (Math.abs(x) <= 90 && Math.abs(y) > 90) [x, y] = [y, x];   // tolerate swapped lat/lon
    const i = where(x, y);
    if (i < 0) { out.unmatched.push({ row, reason: "outside the city's block groups" }); return; }
    const id = features[i].id;
    out.caps[id] = (out.caps[id] || 0) + cap;
    out.matched++;
  };
  const isJSON = /\.(geo)?json$/i.test(filename) || /^\s*\{/.test(text);
  if (isJSON) {
    let gj;
    try { gj = JSON.parse(text); } catch (e) { out.errors.push(`Not valid JSON: ${e.message}`); return out; }
    const fs = gj.type === "FeatureCollection" ? gj.features : gj.type === "Feature" ? [gj] : null;
    if (!fs) { out.errors.push("Expected a GeoJSON FeatureCollection."); return out; }
    out.kind = "geojson";
    fs.forEach((f, n) => {
      const g = f?.geometry, p = f?.properties || {};
      if (!g) { out.unmatched.push({ row: n + 1, reason: "feature has no geometry" }); return; }
      const cap = Math.max(1, Math.round(+(p.capacity ?? p.trees ?? p.max_trees ?? 1)) || 1);
      if (g.type === "Point") { out.sitesOnly = true; addSite(+g.coordinates[0], +g.coordinates[1], cap, n + 1); }
      else if (g.type === "MultiPoint") { out.sitesOnly = true; g.coordinates.forEach((c) => addSite(+c[0], +c[1], cap, n + 1)); }
      else if (g.type === "Polygon" || g.type === "MultiPolygon") {
        if (truthy(p.exclude) || /no.?plant|exclude/i.test(p.type || p.kind || "")) {
          let hit = 0;
          features.forEach((bg) => { if (geomContains(g, bg.c[0], bg.c[1])) { out.exclude.push(bg.id); hit++; } });
          if (hit) out.matched++; else out.unmatched.push({ row: n + 1, reason: "no-plant zone covers no block-group centre" });
        } else { out.sitesOnly = true; const c = centroid(g); addSite(c[0], c[1], cap, n + 1); }
      } else out.unmatched.push({ row: n + 1, reason: `unsupported geometry ${g.type}` });
    });
  } else {
    const { header, rows } = parseCSV(text);
    if (!rows.length) { out.errors.push("The file has no data rows."); return out; }
    const gcol = pick(header, ["geoid", "geo_id", "block_group", "blockgroup", "bg", "id", "geoid20", "geoid10"]);
    const lat = pick(header, ["lat", "latitude", "y"]), lon = pick(header, ["lon", "lng", "long", "longitude", "x"]);
    if (gcol) {
      out.kind = "rules";
      const capc = pick(header, ["max_trees", "cap", "capacity", "max", "sites", "plantable_sites"]);
      const mustc = pick(header, ["min_trees", "must", "commit", "committed", "min"]);
      const exc = pick(header, ["exclude", "excluded", "skip", "no_plant"]);
      if (!capc && !mustc && !exc) { out.errors.push(`Found a "${gcol}" column but no max_trees, min_trees or exclude column.`); return out; }
      rows.forEach((r, n) => {
        const id = normGeoid(r[gcol]);
        if (!byId.has(id)) { out.unmatched.push({ row: n + 2, reason: `GEOID ${r[gcol] || "(blank)"} isn't a block group in this city` }); return; }
        let used = false;
        if (exc && truthy(r[exc])) { out.exclude.push(id); used = true; }
        if (capc && r[capc] !== "" && Number.isFinite(+r[capc])) { out.caps[id] = Math.max(0, Math.round(+r[capc])); used = true; }
        if (mustc && r[mustc] !== "" && Number.isFinite(+r[mustc]) && +r[mustc] > 0) { out.must[id] = Math.round(+r[mustc]); used = true; }
        if (used) out.matched++; else out.unmatched.push({ row: n + 2, reason: "no usable value in this row" });
      });
    } else if (lat && lon) {
      out.kind = "sites"; out.sitesOnly = true;
      const capc = pick(header, ["capacity", "trees", "max_trees", "count", "n"]);
      rows.forEach((r, n) => addSite(+r[lon], +r[lat], capc && Number.isFinite(+r[capc]) && +r[capc] > 0 ? Math.round(+r[capc]) : 1, n + 2));
    } else {
      out.errors.push("Couldn't find a geoid column or lat/lon columns. See the templates on this page.");
    }
  }
  out.exclude = [...new Set(out.exclude)];
  if (!out.errors.length && !out.matched) out.errors.push("Nothing in the file matched this city's block groups.");
  return out;
}

/* Planting-site set + manual edits → model constraint options (indices). */
export function toOpts(features, set, manual = {}) {
  const byId = new Map(features.map((f, i) => [f.id, i]));
  const exclude = new Set(), cap = new Map(), must = new Map();
  if (set) {
    if (set.sitesOnly) features.forEach((f, i) => { if (!(f.id in set.caps)) exclude.add(i); });
    for (const [id, n] of Object.entries(set.caps || {})) if (byId.has(id)) cap.set(byId.get(id), n);
    for (const [id, n] of Object.entries(set.must || {})) if (byId.has(id)) must.set(byId.get(id), n);
    for (const id of set.exclude || []) if (byId.has(id)) exclude.add(byId.get(id));
  }
  for (const id of manual.exclude || []) if (byId.has(id)) exclude.add(byId.get(id));
  for (const [id, n] of Object.entries(manual.must || {})) if (byId.has(id)) { must.set(byId.get(id), n); exclude.delete(byId.get(id)); }
  return { exclude, cap, must };
}

/* ── your own city ── */
export const CITY_FIELDS = [
  ["pop", "Population", true, ["pop", "population", "total_pop", "cbg_pop", "acs_pop", "b01003_001e", "people", "residents"]],
  ["canopy", "Tree canopy (share or %)", true, ["canopy", "treecanopy", "tree_canopy", "tc", "canopy_pct", "pct_canopy", "trees"]],
  ["heat", "Surface temperature or anomaly", true, ["heat", "temp_diff", "lst", "temp", "temperature", "surface_temp", "heat_anomaly", "uhi"]],
  ["land_km2", "Land area km² (blank = from shape)", false, ["land_km2", "area_km2", "land_area", "aland_km2"]],
  ["pov", "Share in poverty", false, ["pov", "pctpov", "poverty", "pct_poverty", "poverty_rate"]],
  ["poc", "Share people of color", false, ["poc", "pctpoc", "minority", "pct_minority"]],
  ["child", "Share under 18", false, ["child", "child_perc", "pct_under18", "under18"]],
  ["senior", "Share 65+", false, ["senior", "seniorperc", "pct_65plus", "over65", "elderly"]],
  ["dep", "Age dependency ratio", false, ["dep", "dep_ratio", "dependency"]],
  ["holc", "HOLC grade (A–D)", false, ["holc", "holc_grade", "grade"]],
  ["nb", "Name", false, ["name", "nb", "neighborhood", "neighbourhood", "label", "namelsad"]],
  ["id", "ID (blank = row number)", false, ["geoid", "id", "geo_id", "fid", "objectid"]],
];

export function guessMapping(props) {
  const keys = Object.keys(props || {});
  const low = new Map(keys.map((k) => [k.toLowerCase(), k]));
  const m = {};
  const fuzzy = { pop: /pop|resident/, canopy: /canopy|tree/, heat: /temp|lst|heat|uhi/, pov: /pov/, poc: /poc|minority|nonwhite/, child: /child|under.?18|kids/,
    senior: /senior|65|elder/, holc: /holc|grade/, nb: /name|neigh/, land_km2: /area.*km|km2/ };
  const used = new Set();
  for (const [f, , , names] of CITY_FIELDS) {
    let n = names.find((x) => low.has(x));
    let k = n ? low.get(n) : "";
    if (!k && fuzzy[f]) k = keys.find((x) => fuzzy[f].test(x.toLowerCase()) && !used.has(x)) || "";
    if (k) used.add(k);
    m[f] = k;
  }
  return m;
}

export function parseCity(gj, mapping, { name = "My city", absoluteHeat = "auto" } = {}) {
  const errors = [], warnings = [];
  const fs = gj?.type === "FeatureCollection" ? gj.features : null;
  if (!fs?.length) return { errors: ["Expected a GeoJSON FeatureCollection with polygon features."], warnings, features: [] };
  for (const [f, lab, req] of CITY_FIELDS) if (req && !mapping[f]) errors.push(`Choose which property holds "${lab}".`);
  if (errors.length) return { errors, warnings, features: [] };
  const num = (v) => (v === "" || v == null ? NaN : +v);
  const share = (v) => { const x = num(v); return !Number.isFinite(x) ? NaN : x > 1.0001 ? x / 100 : x; };
  const out = []; let skipped = 0;
  fs.forEach((f, n) => {
    const g = f.geometry, p = f.properties || {};
    if (!g || !/Polygon/.test(g.type)) { skipped++; return; }
    const pop = num(p[mapping.pop]), canopy = share(p[mapping.canopy]), heat = num(p[mapping.heat]);
    if (!(pop > 0) || !Number.isFinite(canopy) || !Number.isFinite(heat)) { skipped++; return; }
    const area = mapping.land_km2 && Number.isFinite(num(p[mapping.land_km2])) ? num(p[mapping.land_km2]) : areaKm2(g);
    const s = (k) => (mapping[k] ? share(p[mapping[k]]) : NaN);
    const child = s("child"), senior = s("senior");
    const dep = mapping.dep ? num(p[mapping.dep]) : Number.isFinite(child) && Number.isFinite(senior) ? (child + senior) / Math.max(0.05, 1 - child - senior) : 0;
    const grade = mapping.holc ? String(p[mapping.holc] ?? "").trim().toUpperCase() : "";
    out.push({
      id: mapping.id && p[mapping.id] != null ? String(p[mapping.id]) : `z${n + 1}`, pop: Math.round(pop),
      canopy: Math.min(1, Math.max(0, canopy)), heat, land_km2: Math.max(0.0005, area),
      pov: Number.isFinite(s("pov")) ? s("pov") : 0, poc: Number.isFinite(s("poc")) ? s("poc") : 0,
      child: Number.isFinite(child) ? child : 0.2, senior: Number.isFinite(senior) ? senior : 0.12, dep: Number.isFinite(dep) ? dep : 0,
      holc: /^[ABCD]$/.test(grade) ? grade : null, nb: mapping.nb ? String(p[mapping.nb] ?? "") || null : null,
      c: centroid(g), geometry: g,
    });
  });
  if (!out.length) return { errors: ["No usable zones: every feature was missing population, canopy or temperature."], warnings, features: [] };
  if (skipped) warnings.push(`${skipped} feature${skipped > 1 ? "s were" : " was"} skipped (no polygon, zero population, or missing canopy/temperature).`);
  // Absolute temperatures (e.g. 95–130 °F, or 30–55 °C) become anomalies vs the population-weighted mean.
  const mean = out.reduce((a, f) => a + f.heat * f.pop, 0) / out.reduce((a, f) => a + f.pop, 0);
  const looksAbsolute = absoluteHeat === "auto" ? Math.abs(mean) > 15 : !!absoluteHeat;
  if (looksAbsolute) { out.forEach((f) => (f.heat = +(f.heat - mean).toFixed(2))); warnings.push(`Temperatures looked absolute (mean ${mean.toFixed(1)}), so each zone is shown relative to that mean.`); }
  const ids = new Set(); out.forEach((f, i) => { if (ids.has(f.id)) f.id = `${f.id}-${i}`; ids.add(f.id); });
  return { errors, warnings, features: out, name };
}
