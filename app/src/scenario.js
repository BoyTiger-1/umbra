/* A scenario = city + budget + equity weight + canopy goal + constraints.
   This module turns scenarios into results, URLs, saved plans and CSV, so every
   view (workspace, plans, compare, report) computes them the same way. */
import * as M from "./model.js";
import { toOpts } from "./importer.js";
import * as store from "./store.js";
import { label } from "./data.js";

export const BUDGET_MIN = 500, BUDGET_MAX = 500000;

/* Run fn with a plan's parameter snapshot, then restore the user's settings. */
export function withParams(p, fn) {
  const saved = { ...M.PARAMS };
  try { if (p) M.setParams(p); return fn(); } finally { Object.assign(M.PARAMS, saved); }
}

export function defaults(city) {
  return { budget: 20000, lambda: 2, goal: city.meta?.goal ?? city.goal ?? 0.4, years: 5, replant: true, siteSet: null, manual: { exclude: [], must: {} } };
}

/* URL query <-> scenario. Manual edits are encoded as feature indices in base36
   to keep links short: ex=1a.2f, mu=1a:300.2f:120 */
export function fromQuery(q, city) {
  const s = defaults(city);
  if (q.has("b")) s.budget = clamp(+q.get("b"), BUDGET_MIN, BUDGET_MAX) || s.budget;
  if (q.has("l")) s.lambda = clamp(+q.get("l"), 0, 4);
  if (q.has("g")) s.goal = clamp(+q.get("g"), 0.05, 0.9);
  if (q.has("sites")) s.siteSetId = q.get("sites");
  if (q.has("y")) s.years = clamp(Math.round(+q.get("y")), 1, 10) || 5;
  if (q.get("rp") === "0") s.replant = false;
  const F = city.features;
  const idx = (t) => { const i = parseInt(t, 36); return Number.isInteger(i) && F[i] ? F[i].id : null; };
  if (q.get("ex")) s.manual.exclude = q.get("ex").split(".").map(idx).filter(Boolean);
  if (q.get("mu")) for (const t of q.get("mu").split(".")) { const [a, n] = t.split(":"); const id = idx(a); if (id && +n > 0) s.manual.must[id] = Math.round(+n); }
  return s;
}
export function toQuery(s, city, extra = {}) {
  const q = { b: s.budget, l: +s.lambda.toFixed(1) };
  if (Math.abs(s.goal - (city.meta?.goal ?? 0.4)) > 1e-6) q.g = +s.goal.toFixed(3);
  if (s.siteSetId) q.sites = s.siteSetId;
  if (s.years !== 5) q.y = s.years;
  if (s.replant === false) q.rp = 0;
  const ex = s.manual.exclude.map((id) => city.byId.get(id)).filter((i) => i != null).map((i) => i.toString(36));
  if (ex.length) q.ex = ex.join(".");
  const mu = Object.entries(s.manual.must).map(([id, n]) => [city.byId.get(id), n]).filter(([i]) => i != null).map(([i, n]) => `${i.toString(36)}:${n}`);
  if (mu.length) q.mu = mu.join(".");
  return { ...q, ...extra };
}
const clamp = (x, a, b) => (Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : NaN);

export async function resolveSites(s) {
  if (s.siteSetId && !s.siteSet) s.siteSet = (await store.get("sites", s.siteSetId)) || null;
  return s.siteSet;
}

export function run(city, s, params) {
  return withParams({ ...(params || {}), GOAL: s.goal }, () => {
    const opts = toOpts(city.features, s.siteSet, s.manual);
    const r = M.evaluate(city.features, s.budget, s.lambda, opts);
    r.opts = opts;
    r.fullBuild = M.fullBuildTrees(city.features, opts);
    r.cost = r.g.trees * M.PARAMS.COST_PER_TREE;
    r.costPerTree = M.PARAMS.COST_PER_TREE;
    r.curve = M.reliefCurve(city.features, s.lambda, BUDGET_MAX, opts);
    // equity shift: share of trees to the most vulnerable quarter, and to redlined C/D blocks
    const v = city.features.map(M.vulnerability), cut = [...v].sort((a, b) => b - a)[Math.floor(v.length / 4)] ?? 1;
    const share = (res, pred) => { let t = 0, a = 0; res.treesBG.forEach((n, i) => { t += n; if (pred(city.features[i], i)) a += n; }); return t ? a / t : 0; };
    const top = (f, i) => v[i] >= cut, red = (f) => f.holc === "C" || f.holc === "D";
    r.equity = { topNow: share(r.g, top), top0: share(r.g0, top), redNow: share(r.g, red), red0: share(r.g0, red),
      hasHolc: city.features.some((f) => f.holc) };
    r.slope = city.slope ??= M.empiricalSlope(city.features);
    r.sched = M.schedule(city.features, r.g, s.years ?? 5, r.slope, s.replant !== false);
    r.ranked = r.g.treesBG.map((t, i) => [i, t, r.g.perBG[i] * city.features[i].pop * M.weightOf(city.features[i], s.lambda)])
      .filter((x) => x[1] > 0).sort((a, b) => b[2] - a[2]);
    return r;
  });
}

export function planRecord(city, s, r, name, existing) {
  const alloc = {};
  r.g.treesBG.forEach((t, i) => { if (t > 0) alloc[city.features[i].id] = t; });
  const now = Date.now();
  return {
    id: existing?.id || store.uid("plan"), name: name || existing?.name || `${city.meta?.city || city.city} · ${s.budget.toLocaleString()} trees`,
    cityId: city.id, cityName: city.meta?.city || city.city, budget: s.budget, lambda: s.lambda, goal: s.goal, years: s.years ?? 5, replant: s.replant !== false,
    siteSetId: s.siteSetId || null, siteSetName: s.siteSet?.name || null, manual: s.manual,
    params: { ...M.PARAMS, GOAL: s.goal }, created: existing?.created || now, updated: now,
    summary: { personDegrees: r.g.personDegrees, vulnPersonDegrees: r.g.vulnPersonDegrees, trees: r.g.trees,
      people: r.g.peopleReached, blocks: r.g.blocksFunded, optimality: r.optimality, lift: r.lift, cost: r.cost,
      topShare: r.equity.topNow, redShare: r.equity.redNow },
    alloc,
  };
}

export function scenarioFromPlan(p) {
  return { budget: p.budget, lambda: p.lambda, goal: p.goal, years: p.years ?? 5, replant: p.replant !== false, siteSetId: p.siteSetId, siteSet: null,
    manual: { exclude: [...(p.manual?.exclude || [])], must: { ...(p.manual?.must || {}) } } };
}

export function csv(city, s, r) {
  return withParams({ GOAL: s.goal }, () => {
    const rows = [["rank", "geoid", "neighborhood", "trees", "est_cost_usd", "canopy_now_pct", "canopy_after_pct", "est_cooling_F_low", "est_cooling_F_high", "first_planting_year", "people", "heat_anomaly_F", "vulnerability", "holc"]];
    const firstYear = new Map();
    r.sched?.rows.forEach((row) => row.started.forEach((i) => firstYear.set(i, row.year)));
    r.ranked.forEach(([i, trees], k) => {
      const bg = city.features[i], steps = r.g.steps[i];
      rows.push([k + 1, bg.id, `"${label(bg).replace(/"/g, "'")}"`, trees, Math.round(trees * r.costPerTree), (100 * bg.canopy).toFixed(1),
        (100 * Math.min(bg.canopy + steps * M.PARAMS.STEP, Math.max(bg.canopy, s.goal))).toFixed(1),
        ...M.coolingRange(bg, steps * M.PARAMS.STEP, r.slope).map((v) => v.toFixed(2)), firstYear.get(i) ?? "", bg.pop, bg.heat,
        M.vulnerability(bg).toFixed(3), bg.holc || ""]);
    });
    return rows.map((x) => x.join(",")).join("\n");
  });
}
