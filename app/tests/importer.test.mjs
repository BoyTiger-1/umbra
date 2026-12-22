import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parseCSV, parseSites, toOpts, guessMapping, parseCity, areaKm2, normGeoid } from "../src/importer.js";
import * as S from "../src/scenario.js";

const F = JSON.parse(fs.readFileSync(new URL("../data/cities/austin.json", import.meta.url))).features;

test("CSV parser handles quotes, CRLF, BOM and blank lines", () => {
  const { header, rows } = parseCSV('\uFEFFName,Note\r\n"Smith, J","said ""hi"""\r\n\r\nB,x\n');
  assert.deepEqual(header, ["name", "note"]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].name, "Smith, J");
  assert.equal(rows[0].note, 'said "hi"');
});

test("GEOIDs are normalized", () => {
  assert.equal(normGeoid("48453000101 "), "048453000101");
  assert.ok(normGeoid("4.8453E+11").length < 11);   // spreadsheet-mangled IDs stay too short to match anything
});

test("site points land in the right block group and become caps", () => {
  const a = F[10], b = F[20];
  const csv = `lat,lon,capacity\n${a.c[1]},${a.c[0]},5\n${a.c[1]},${a.c[0]},7\n${b.c[1]},${b.c[0]},\n0,0,3\n`;
  const r = parseSites(csv, "sites.csv", F);
  assert.equal(r.kind, "sites");
  assert.equal(r.caps[a.id], 12);
  assert.equal(r.caps[b.id], 1);
  assert.equal(r.unmatched.length, 1);
  const o = toOpts(F, { ...r, sitesOnly: true });
  assert.equal(o.exclude.size, F.length - 2);
});

test("rules CSV caps, commits and excludes by GEOID, reports bad rows", () => {
  const csv = `GEOID,max_trees,min_trees,exclude\n${F[0].id},200,,\n${F[1].id},,150,\n${F[2].id},,,yes\n999999999999,5,,\n`;
  const r = parseSites(csv, "rules.csv", F);
  assert.equal(r.kind, "rules");
  assert.equal(r.caps[F[0].id], 200);
  assert.equal(r.must[F[1].id], 150);
  assert.deepEqual(r.exclude, [F[2].id]);
  assert.equal(r.unmatched.length, 1);
});

test("GeoJSON no-plant polygons exclude the blocks they cover", () => {
  const [x, y] = F[5].c, d = 0.0005;
  const gj = JSON.stringify({ type: "FeatureCollection", features: [{ type: "Feature", properties: { exclude: true },
    geometry: { type: "Polygon", coordinates: [[[x - d, y - d], [x + d, y - d], [x + d, y + d], [x - d, y + d], [x - d, y - d]]] } }] });
  const r = parseSites(gj, "zones.geojson", F);
  assert.ok(r.exclude.includes(F[5].id));
});

test("garbage files give clear errors, not crashes", () => {
  assert.ok(parseSites("hello,world\n1,2", "x.csv", F).errors.length);
  assert.ok(parseSites("{not json", "x.geojson", F).errors.length);
  assert.ok(parseSites("", "x.csv", F).errors.length);
});

test("uploaded city: guessing, % canopy, absolute temperatures, computed area", () => {
  const fc = { type: "FeatureCollection", features: F.slice(0, 30).map((f) => ({ type: "Feature", geometry: f.geometry,
    properties: { GEOID: f.id, Population: f.pop, tree_canopy_pct: 100 * f.canopy, surface_temp_f: 110 + f.heat } })) };
  const m = guessMapping(fc.features[0].properties);
  assert.equal(m.pop, "Population"); assert.equal(m.canopy, "tree_canopy_pct"); assert.equal(m.heat, "surface_temp_f");
  const r = parseCity(fc, m, { name: "t" });
  assert.equal(r.errors.length, 0);
  assert.equal(r.features.length, 30);
  assert.ok(r.features.every((f) => f.canopy <= 1));
  assert.ok(Math.abs(r.features.reduce((s, f) => s + f.heat * f.pop, 0) / r.features.reduce((s, f) => s + f.pop, 0)) < 0.05);
  const rel = r.features.map((f) => f.land_km2 / F.find((g) => g.id === f.id).land_km2);
  assert.ok(rel.every((x) => x > 0.8 && x < 1.25), "shape area close to Census land area");
});

test("missing required columns are reported", () => {
  const r = parseCity({ type: "FeatureCollection", features: [{ type: "Feature", properties: { a: 1 }, geometry: F[0].geometry }] }, { pop: "a" });
  assert.ok(r.errors.some((e) => /canopy/i.test(e)));
});

test("areaKm2 of a 0.01° square at 30°N is about 1.07 km²", () => {
  const g = { type: "Polygon", coordinates: [[[-97, 30], [-96.99, 30], [-96.99, 30.01], [-97, 30.01], [-97, 30]]] };
  assert.ok(Math.abs(areaKm2(g) - 1.0733) < 0.01);
});

test("share-link state round-trips through the URL", () => {
  const city = { features: F, byId: new Map(F.map((f, i) => [f.id, i])), meta: { goal: 0.4 } };
  const s = { budget: 35000, lambda: 1.5, goal: 0.33, siteSetId: "sites-x", manual: { exclude: [F[3].id, F[300].id], must: { [F[7].id]: 250 } } };
  const q = new URLSearchParams(Object.entries(S.toQuery(s, city)).map(([k, v]) => [k, String(v)]));
  const back = S.fromQuery(q, city);
  assert.equal(back.budget, 35000); assert.equal(back.lambda, 1.5); assert.equal(back.goal, 0.33); assert.equal(back.siteSetId, "sites-x");
  assert.deepEqual(back.manual.exclude, s.manual.exclude);
  assert.deepEqual(back.manual.must, s.manual.must);
});
