// Run: node --test tests/   (from app/)
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as M from "../src/model.js";

const F = JSON.parse(fs.readFileSync(new URL("../data/austin.json", import.meta.url))).features;
const BUDGETS = [1000, 5000, 20000, 100000, 500000];

test("data slice is what the app expects", () => {
  assert.equal(F.length, 641);
  for (const b of F) {
    assert.ok(b.pop > 0 && b.land_km2 > 0);
    assert.ok(b.gap >= 0 && b.gap <= 0.5);
    assert.ok(b.canopy >= 0 && b.canopy <= 1);
  }
});

test("cooling curve is concave and stops at the canopy goal", () => {
  for (const b of F.filter((x) => M.maxSteps(x) > 2)) {
    let prev = Infinity;
    for (let k = 0; k < M.maxSteps(b); k++) {
      const d = M.coolingAt(b, (k + 1) * M.PARAMS.STEP) - M.coolingAt(b, k * M.PARAMS.STEP);
      assert.ok(d <= prev + 1e-12, "marginal cooling must not rise");
      prev = d;
    }
    assert.equal(M.coolingAt(b, b.gap + 0.2), M.coolingAt(b, b.gap));
  }
});

test("no plan ever spends more trees than the budget", () => {
  for (const B of BUDGETS) for (const lam of [0, 2]) {
    for (const r of [M.chooseGreedy(F, B, lam), M.chooseSpread(F, B, lam), M.chooseHottestFirst(F, B, lam)])
      assert.ok(r.trees <= B, `${r.trees} > ${B}`);
  }
});

test("greedy sits under the relaxation bound and within 0.5% of it", () => {
  for (const B of BUDGETS) for (const lam of [0, 1, 2, 4]) {
    const g = M.chooseGreedy(F, B, lam).vulnPersonDegrees, ub = M.upperBound(F, B, lam);
    assert.ok(g <= ub + 1e-6, "bound must hold");
    assert.ok(g / ub > 0.995, `gap too large at B=${B} λ=${lam}: ${g / ub}`);
  }
});

test("greedy beats both baselines at every budget", () => {
  for (const B of BUDGETS) for (const lam of [0, 2]) {
    const g = M.chooseGreedy(F, B, lam).vulnPersonDegrees;
    assert.ok(g >= M.chooseSpread(F, B, lam).vulnPersonDegrees);
    assert.ok(g >= M.chooseHottestFirst(F, B, lam).vulnPersonDegrees);
  }
});

test("equity weight moves trees toward EJ-flagged blocks", () => {
  const share = (r) => { let a = 0, t = 0; r.steps.forEach((k, i) => { const n = k * M.treesPerStep(F[i]); t += n; if (F[i].ej) a += n; }); return a / t; };
  for (const B of [5000, 20000, 100000])
    assert.ok(share(M.chooseGreedy(F, B, 2)) > share(M.chooseGreedy(F, B, 0)));
});

test("student-housing correction damps poverty only where it should", () => {
  const ut = F.filter(M.studentLikely);
  assert.ok(ut.length >= 15 && ut.length <= 40, `unexpected count ${ut.length}`);
  for (const b of ut) assert.ok(b.child < 0.05 && b.senior < 0.05 && b.pov >= 0.5);
  const fam = { pov: 0.6, child: 0.3, senior: 0.1, dep: 0.6, poc: 0.5, ej: 1, holc: "D" };
  assert.equal(M.studentLikely(fam), false);
});
