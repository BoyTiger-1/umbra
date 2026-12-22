// Run: node --test tests/   (from app/)
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as M from "../src/model.js";

const D = new URL("../data/cities/", import.meta.url);
const INDEX = JSON.parse(fs.readFileSync(new URL("index.json", D)));
const CITY = Object.fromEntries(INDEX.map((c) => [c.id, JSON.parse(fs.readFileSync(new URL(`${c.id}.json`, D))).features]));
const BUDGETS = [1000, 5000, 20000, 100000, 500000];
const withGoal = (g, fn) => { M.resetParams(); M.setParams({ GOAL: g }); try { return fn(); } finally { M.resetParams(); } };

test("every shipped city has well-formed block groups", () => {
  assert.equal(INDEX.length, 6);
  for (const c of INDEX) {
    const F = CITY[c.id];
    assert.equal(F.length, c.n, c.id);
    for (const b of F) {
      assert.ok(b.pop > 0 && b.land_km2 > 0, `${c.id} ${b.id} pop/area`);
      assert.ok(b.canopy >= 0 && b.canopy <= 1, `${c.id} ${b.id} canopy`);
      assert.ok(Number.isFinite(b.heat) && Math.abs(b.heat) < 30, `${c.id} ${b.id} heat`);
      assert.match(b.id, /^\d{12}$/);
    }
  }
});

test("cooling curve is concave and stops at the canopy goal", () => withGoal(0.4, () => {
  for (const b of CITY.austin.filter((x) => M.maxSteps(x) > 2)) {
    let prev = Infinity;
    for (let k = 0; k < M.maxSteps(b); k++) {
      const d = M.coolingAt(b, (k + 1) * M.PARAMS.STEP) - M.coolingAt(b, k * M.PARAMS.STEP);
      assert.ok(d <= prev + 1e-12); prev = d;
    }
    assert.equal(M.coolingAt(b, M.gapOf(b) + 0.2), M.coolingAt(b, M.gapOf(b)));
  }
}));

test("plans never overspend and always respect the bound", () => {
  for (const c of INDEX) withGoal(c.goal, () => {
    const F = CITY[c.id];
    for (const B of BUDGETS) for (const lam of [0, 2]) {
      const g = M.chooseGreedy(F, B, lam), ub = M.upperBound(F, B, lam);
      assert.ok(g.trees <= B);
      assert.ok(M.chooseSpread(F, B, lam).trees <= B && M.chooseHottestFirst(F, B, lam).trees <= B);
      assert.ok(g.vulnPersonDegrees <= ub + 1e-6, `${c.id} bound`);
      assert.ok(g.vulnPersonDegrees / ub > 0.99, `${c.id} B=${B} λ=${lam} ratio ${g.vulnPersonDegrees / ub}`);
    }
  });
});

test("greedy beats both baselines in every city", () => {
  for (const c of INDEX) withGoal(c.goal, () => {
    const F = CITY[c.id];
    for (const B of [5000, 20000, 100000]) {
      const e = M.evaluate(F, B, 2);
      assert.ok(e.lift >= 1, `${c.id} ${B} lift ${e.lift}`);
    }
  });
});

test("equity weight moves trees toward the most vulnerable blocks", () => {
  for (const c of INDEX) withGoal(c.goal, () => {
    const F = CITY[c.id], v = F.map(M.vulnerability), cut = [...v].sort((a, b) => b - a)[Math.floor(v.length / 4)];
    const share = (r) => { let a = 0, t = 0; r.treesBG.forEach((n, i) => { t += n; if (v[i] >= cut) a += n; }); return a / t; };
    assert.ok(share(M.chooseGreedy(F, 20000, 3)) >= share(M.chooseGreedy(F, 20000, 0)), c.id);
  });
});

test("constraints: exclusions get nothing, caps hold, commitments are funded, bound still holds", () => withGoal(0.4, () => {
  const F = CITY.houston;
  const base = M.chooseGreedy(F, 30000, 2);
  const [a, b] = base.order;
  const c = F.findIndex((f, i) => M.maxSteps(f) > 6 && !base.steps[i]);
  const opts = { exclude: new Set([a]), cap: new Map([[b, 40]]), must: new Map([[c, 200]]) };
  const g = M.chooseGreedy(F, 30000, 2, opts);
  assert.equal(g.treesBG[a], 0);
  assert.ok(g.treesBG[b] <= 40);
  assert.ok(g.treesBG[c] >= 200);
  assert.ok(g.trees <= 30000);
  assert.ok(g.vulnPersonDegrees <= M.upperBound(F, 30000, 2, opts) + 1e-6);
  assert.ok(g.vulnPersonDegrees <= base.vulnPersonDegrees + 1e-6, "constraints can only cost relief");
}));

test("student-housing correction damps poverty only where it should", () => {
  const ut = CITY.austin.filter(M.studentLikely);
  assert.ok(ut.length >= 5, `found ${ut.length}`);
  for (const b of ut) assert.ok(b.child < 0.05 && b.senior < 0.05 && b.pov >= 0.5);
  assert.equal(M.studentLikely({ pov: 0.6, child: 0.3, senior: 0.1 }), false);
  const s = { pov: 0.9, child: 0.01, senior: 0.01, dep: 0.02, poc: 0.3 }, f = { ...s, child: 0.3 };
  assert.ok(M.vulnerability(s) < M.vulnerability(f));
});

test("redlining shows up in the data: D blocks run hotter than A blocks in every graded city", () => {
  for (const c of INDEX) {
    const F = CITY[c.id], m = (g) => { const x = F.filter((b) => b.holc === g); return x.reduce((s, b) => s + b.heat, 0) / x.length; };
    if (F.filter((b) => b.holc === "A").length >= 3 && F.filter((b) => b.holc === "D").length >= 3) assert.ok(m("D") > m("A"), c.id);
  }
});

test("cooling is reported as a range bracketing curve and the city's own slope", async () => {
  const M = await import("../src/model.js");
  const fs = await import("node:fs");
  const F = JSON.parse(fs.readFileSync(new URL("../data/cities/austin.json", import.meta.url))).features;
  const slope = M.empiricalSlope(F);
  assert.ok(slope < -5 && slope > -40, `slope ${slope}`);
  const bg = F.find((f) => f.id === "484530023152");
  const [lo, hi] = M.coolingRange(bg, 0.1, slope);
  assert.ok(lo < hi && lo > 0);
  assert.ok(Math.abs(lo - -slope * 0.1) < 1e-9 || Math.abs(hi - -slope * 0.1) < 1e-9);
  assert.ok(Math.abs(hi - M.coolingAt(bg, 0.1)) < 1e-9 || Math.abs(lo - M.coolingAt(bg, 0.1)) < 1e-9);
  assert.match(M.coolLabel(bg, 0.1, slope), /^−\d\.\d to \d\.\d°F$/);
});

test("hero data is real and internally consistent", async () => {
  const fs = await import("node:fs");
  const h = JSON.parse(fs.readFileSync(new URL("../data/hero.json", import.meta.url)));
  assert.equal(h.scene.id, "LC09_L2SP_027039_20230718_02_T1");
  const vals = h.landsat.px.map((p) => p[2]).filter((v) => v != null);
  assert.ok(vals.length > 2000);
  assert.ok(Math.min(...vals) > 80 && Math.max(...vals) < 170);
  assert.ok(h.scene.block_mean_F > h.scene.city_mean_F + 5);
});

test("multi-year schedule: spends the plan in order, grows, and brackets the full-grown value", () => {
  const F = CITY.austin, slope = M.empiricalSlope(F);
  const g = withGoal(0.4, () => M.chooseGreedy(F, 20000, 2));
  const sch = withGoal(0.4, () => M.schedule(F, g, 5, slope, false));
  assert.equal(sch.rows.length, 5);
  assert.equal(sch.rows.reduce((a, r) => a + r.trees, 0), g.trees);
  for (const p of sch.curve) assert.ok(p.lo <= p.hi + 1e-6);
  assert.ok(sch.curve[10].hi > sch.curve[1].hi, "relief grows as crowns grow");
  assert.ok(sch.curve[0].hi < 0.1 * sch.fullGrown, "saplings start small");
  const rep = withGoal(0.4, () => M.schedule(F, g, 5, slope, true));
  assert.ok(rep.curve[25].lo >= sch.curve[25].lo, "replanting never loses relief");
  assert.ok(Math.abs(rep.curve[25].alive_lo - g.trees) < 1, "replanting keeps the stock constant");
});
