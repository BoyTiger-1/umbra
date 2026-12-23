import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import * as G from "../src/core/ground.js";
import * as P from "../src/core/project.js";
import * as C from "../src/core/care.js";
import * as T from "../src/core/species.js";
import * as M from "../src/model.js";

const D = new URL("../data/", import.meta.url), J = (p) => JSON.parse(readFileSync(new URL(p, D)));
const index = J("cities/index.json"), climate = J("climate.json").cities, species = J("species.json").species;
const city = (id) => { const d = J(`cities/${id}.json`); return { ...d, meta: index.find((c) => c.id === id) }; };
const ground = (id) => { const g = G.decodeMeta(J(`ground/${id}.json`)); g.hbytes = gunzipSync(readFileSync(new URL(`ground/${id}.heat.gz`, D))); g.tbits = gunzipSync(readFileSync(new URL(`ground/${id}.trees.gz`, D))); return g; };
const austin = city("austin"), ga = ground("austin");
const street = (name) => ga.streets.find((s) => s.name === name);
const streetArea = (name) => ({ kind: "street", street: name, lines: G.chain(street(name).lines) });

test("street pixels agree with the block-group numbers the model uses", () => {
  // mean of the heat pixels inside each block should track the published block anomaly
  const find = P.locate(austin.features), sum = new Float64Array(austin.features.length), n = new Int32Array(sum.length), tr = new Float64Array(sum.length);
  const g = ga.heat;
  for (let r = 0; r < g.h; r += 3) for (let c = 0; c < g.w; c += 3) {
    const h = G.heatCell(ga, c, r); if (h == null) continue;
    const [lon, lat] = G.unmerc(g.x0 + (c + 0.5) * g.res, g.y1 - (r + 0.5) * g.res), i = find(lon, lat); if (i < 0) continue;
    sum[i] += h; n[i]++; tr[i] += G.treeAt(ga, lon, lat);
  }
  const X = [], Y = [], A = [], B = []; austin.features.forEach((f, i) => { if (n[i] > 12) { X.push(sum[i] / n[i]); Y.push(f.heat); A.push(tr[i] / n[i]); B.push(f.canopy); } });
  const r = (x, y) => { const m = (a) => a.reduce((s, v) => s + v, 0) / a.length, mx = m(x), my = m(y); let a = 0, b = 0, c = 0; x.forEach((v, i) => { a += (v - mx) * (y[i] - my); b += (v - mx) ** 2; c += (y[i] - my) ** 2; }); return a / Math.sqrt(b * c); };
  assert.ok(X.length > 400); assert.ok(r(X, Y) > 0.97, `heat r ${r(X, Y)}`); assert.ok(r(A, B) > 0.95, `canopy r ${r(A, B)}`);
});

test("street search: full words, abbreviations, house numbers, typing slips, nonsense", () => {
  const top = (q) => G.searchStreets(ga, q).hits[0]?.name;
  assert.equal(top("Congress Avenue"), "Congress Ave"); assert.match(top("south congress"), /^(S Congress Ave|Congress Ave S)$/);
  assert.equal(G.searchStreets(ga, "2201 Willow Creek Drive, Austin").house, "2201"); assert.equal(top("2201 Willow Creek Drive"), "Willow Creek Dr");
  assert.equal(top("wilow creek"), "Willow Creek Dr"); assert.equal(G.searchStreets(ga, "zzqx").hits.length, 0); assert.equal(G.searchStreets(ga, "   ").hits.length, 0);
});
test("every shipped city has searchable streets, heat and shade", () => {
  for (const c of index) {
    const g = c.id === "austin" ? ga : ground(c.id), cc = c.id === "austin" ? austin : city(c.id), r = G.rankStreets(g);
    assert.ok(r.rows.length > 2000, c.id); assert.equal(g.hbytes.length, g.heat.w * g.heat.h); assert.equal(g.tbits.length, ((g.trees.w + 7) >> 3) * g.trees.h);
    const find = P.locate(cc.features), s = G.starters(g, (x, y) => cc.features[find(x, y)]); assert.ok(s.length >= 3, `${c.id} starters ${s.length}`); assert.ok(s[0].heat > 2);
  }
});
test("a street profile is ordered, complete and finds its hottest stretch", () => {
  const s = street("E Riverside Dr"), p = G.profile(ga, s.lines); assert.ok(p.length > 3000);
  for (let i = 1; i < p.pts.length; i++) assert.ok(p.pts[i].d > p.pts[i - 1].d);
  const w = G.hotStretch(p, 800), st = G.windowStats(p, w); assert.ok(st.heat - 6 * st.shade >= p.heat - 6 * p.shade - 0.5); assert.ok(Math.abs(w[1] - w[0] - 800) < 1);
});

test("areas: a street, a drawn shape and the whole city", () => {
  const F = austin.features, s = P.areaShares(F, streetArea("Willow Creek Dr")); assert.ok(s.size >= 1 && s.size < 12); for (const v of s.values()) assert.ok(v > 0 && v < 1);
  const f = F[10], b = f.geometry.type === "Polygon" ? f.geometry.coordinates[0] : f.geometry.coordinates[0][0];
  const own = P.areaShares(F, { kind: "poly", ring: b.slice(0, -1) }); assert.ok(own.get(10) > 0.9, String(own.get(10)));
  assert.equal(P.areaShares(F, { kind: "city" }).size, F.length);
});
const proj = (area, over = {}) => ({ ...P.newProject("austin", area, "Test"), ...over });
test("small budgets: finer steps, never over budget, never over the room there is", () => {
  const area = streetArea("Willow Creek Dr");
  for (const way of ["relief", "even", "hot"]) for (const trees of [10, 40, 150]) {
    const p = proj(area), r = P.evaluate(austin, p, { id: "a", way, trees }); assert.ok(r.g.trees <= trees && r.g.trees >= trees * 0.6, `${way} ${trees} → ${r.g.trees}`); assert.ok(r.cool[0] <= r.cool[1]); assert.ok(r.optimality <= 1.0000001);
    assert.equal(r.g.log.length, r.g.steps.reduce((a, b) => a + b, 0));
  }
  const p = proj(area), a = P.evaluate(austin, p, { way: "relief", trees: 60 }), h = P.evaluate(austin, p, { way: "hot", trees: 60 }); assert.ok(a.g.vulnPersonDegrees >= h.g.vulnPersonDegrees * 0.98);
  assert.equal(M.PARAMS.STEP, M.DEFAULTS.STEP, "settings are restored");
});
test("a whole-city project gives exactly the published city plan", () => {
  const p = proj({ kind: "city" }), r = P.evaluate(austin, p, { way: "relief", trees: 20000 });
  const g = M.chooseGreedy(austin.features, 20000, 2); assert.equal(r.g.trees, g.trees); assert.equal(r.g.vulnPersonDegrees, g.vulnPersonDegrees); assert.ok(r.optimality > 0.9999);
});
test("stops: right number, on bare ground, inside planned blocks, grouped and routed", () => {
  const p = proj(streetArea("Willow Creek Dr")), r = P.evaluate(austin, p, { way: "relief", trees: 40 }), m = P.makeStops(ga, austin, p, r), find = P.locate(austin.features);
  assert.equal(m.placed + m.short, r.g.trees); assert.ok(m.placed >= 30, `placed ${m.placed}`);
  const plan = new Set([...r.alloc.keys()].map((i) => austin.features[i].id));
  for (const s of m.stops) { assert.ok(plan.has(s.block)); assert.ok(s.trees.length <= P.PER_STOP); for (const t of s.trees) { assert.equal(G.treeAt(ga, ...t.ll), 0); assert.equal(austin.features[find(...t.ll)].id, s.block); } }
  const again = P.makeStops(ga, austin, p, r); assert.deepEqual(again.stops, m.stops);
  const days = P.crewDays(m.stops, 20); assert.equal(days.reduce((a, d) => a + d.trees, 0), m.placed);
  const mixed = P.assignSpecies(m.stops, [{ id: "QUVI", share: 50 }, { id: "ULCR", share: 50 }]).flatMap((s) => s.trees), q = mixed.filter((t) => t.sp === "QUVI").length; assert.ok(Math.abs(q - mixed.length / 2) <= 1);
});
test("2-opt never makes the walk longer than visiting in the given order", () => {
  const S = Array.from({ length: 30 }, (_, i) => ({ trees: [{ ll: [-97.7 + ((i * 37) % 30) * 0.001, 30.2 + ((i * 17) % 30) * 0.001] }] }));
  const r = P.route(S); assert.equal(new Set(r).size, 30); assert.ok(P.routeLength(r) < P.routeLength(S) * 0.6);
});

test("species: every city has a list, derived reasons, and a mix of different genera", () => {
  for (const c of index) { const l = T.listFor(species, c.id, climate[c.id]); assert.ok(l.length >= 5, c.id); const m = T.starterMix(l); assert.ok(m.length >= 2); assert.equal(m.reduce((a, x) => a + x.share, 0), m.length === 3 ? 100 : 70); assert.ok(l.filter((s) => s.fit.fails.length).length >= l.length - 2, c.id); }
  assert.ok(!species.some((s) => /Fraxinus/.test(s.sci)));
  const ph = T.listFor(species, "phoenix", climate.phoenix); assert.ok(["OLTE", "CHLI2"].includes(ph[0].id)); assert.ok(ph.find((s) => s.id === "PSME").fit.short);
});

test("care calendar: three years, intervals as published, valid iCalendar", () => {
  const p = proj(streetArea("Willow Creek Dr"), { date: "2027-01-09" }), ev = C.calendar(p, climate.austin, { trees: 40, days: [20, 20], texas: true });
  assert.equal(ev.filter((e) => e.kind === "plant").length, 2);
  const w = ev.filter((e) => e.kind === "water"); assert.equal(C.dates(w[0]).length, 14); assert.equal(w[0].every, 1); assert.equal(w[1].every, 3);
  assert.ok(ev.every((e) => e.date <= C.addMonths(p.date, 36)) && ev.at(-1).title === "Year 3 check-up"); assert.match(w[0].note, /4 to 8 gallons a tree, 160 to 320 in all/);
  const ics = C.toICS(p, ev, new Date(0)); assert.ok(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)); assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, (ics.match(/END:VEVENT/g) || []).length); assert.match(ics, /RRULE:FREQ=DAILY;INTERVAL=7;UNTIL=/);
  assert.deepEqual(C.plantingMonths(climate.austin), [0, 1, 2, 10, 11]); for (const c of Object.values(climate)) assert.ok(C.plantingMonths(c).length);
  assert.ok(C.plantingMonths(climate.austin).includes(new Date(C.suggestDate(climate.austin, "2027-06-01")).getUTCMonth()));
  assert.equal(C.addMonths("2027-01-31", 1), "2027-02-28");
});
test("survival is learned only from check-ups, with a range, and is held back until there is enough", () => {
  assert.equal(C.survival([{ planted: "2026-01-01" }]).ready, false);
  const t = (dead) => ({ planted: "2026-01-01", checks: [{ d: "2027-01-01", s: dead ? "dead" : "ok" }] });
  const few = C.survival([t(0), t(0), t(1)]); assert.equal(few.ready, false);
  const s = C.survival([...Array(90).fill(t(0)), ...Array(10).fill(t(1))]); assert.ok(s.ready); assert.ok(Math.abs(s.rate - 0.905) < 0.01); assert.ok(s.range[0] < s.rate && s.rate < s.range[1] && s.range[0] > 0.8 && s.range[1] < 0.96);
  const p = proj(streetArea("Willow Creek Dr")), o = { way: "relief", trees: 40 }, base = P.evaluate(austin, p, o), mine = P.evaluate(austin, p, o, { survival: [0.8, 0.85] }); assert.ok(mine.sched.replanted[0] > base.sched.replanted[0]);
});

test("links and files: round trip, long projects shrink, damaged input is refused", async () => {
  const p = proj(streetArea("Willow Creek Dr"), { choice: "a", date: "2027-01-09", species: [{ id: "QUVI", share: 60 }] }), r = P.evaluate(austin, p, p.options[0]);
  p.stops = P.assignSpecies(P.makeStops(ga, austin, p, r).stops, p.species); p.stops[0].trees[0].planted = "2027-01-09"; p.stops[0].trees[0].checks = [{ d: "2027-02-09", s: "weak" }];
  const l = await P.toLink(p, 1e6), q = await P.fromLink(l.data); assert.deepEqual(q.stops, p.stops); assert.deepEqual(q.area, p.area); assert.equal(q.choice, "a");
  const small = await P.toLink(p, 300); assert.ok(small.dropped); assert.equal((await P.fromLink(small.data)).stops, null);
  assert.throws(() => P.check({ v: 2 })); assert.throws(() => P.check({ v: 1, area: { kind: "poly", ring: [[1, 2]] } })); await assert.rejects(P.fromLink("not-a-link"));
  const evil = P.check({ v: 1, area: { kind: "city" }, options: [{ way: "relief", trees: 1e12 }], name: "x".repeat(500), date: "tomorrow", id: "<img>" }); assert.equal(evil.options[0].trees, 500000); assert.equal(evil.name.length, 80); assert.equal(evil.date, null); assert.equal(evil.id, "img");
});

test("a street plan never promises more trees than the street has open places", () => {
  for (const name of ["Anken Dr", "Burton Dr", "Duval St"]) {
    const p = P.newProject("austin", streetArea(name), name, { options: [{ id: "a", way: "relief", trees: 400 }] }), spots = P.spotsAlong(ga, austin, p), total = [...spots.values()].reduce((a, b) => a + b, 0);
    const r = P.evaluate(austin, p, p.options[0], { spots }), d = P.makeStops(ga, austin, p, r);
    assert.ok(total > 0 && r.g.trees <= total, `${name}: ${r.g.trees} of ${total}`); assert.equal(d.short, 0); assert.equal(d.placed, r.g.trees); assert.ok(r.room <= total);
  }
});
