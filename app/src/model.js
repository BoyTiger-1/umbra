/* ───────────────────────────────────────────────────────────────────────────
   Umbra — canopy→cooling model and budget allocator.

   The question: given a fixed tree-planting budget, WHERE should a city plant to
   buy the most heat relief for the people who need it most?

   Units
   -----
   canopy, goal, gap : fraction of land area (0..1)
   heat              : summer surface-temperature anomaly, °F vs the city mean
   step              : one 0.5-percentage-point rise in a block group's canopy
   relief            : "person-degrees" = people × °F of cooling delivered

   The cooling response is CONCAVE in added canopy, so the objective is a sum of
   concave functions over discrete planting steps. A greedy allocator that always
   buys the step with the most relief per tree is therefore near-optimal, and the
   continuous relaxation (all steps sorted by relief-per-tree, budget filled
   fractionally) is solved exactly — a hard upper bound no plan can beat.
   ─────────────────────────────────────────────────────────────────────────── */

export const DEFAULTS = Object.freeze({
  STEP: 0.005,          // canopy added per step (0.5 percentage point)
  TAU: 0.12,            // saturation scale of the cooling curve (canopy fraction)
  COOL_FLOOR: 1.0,      // °F of max cooling even in already-cool blocks
  COOL_PER_HEAT: 0.42,  // extra °F of max cooling per °F of positive heat anomaly
  COOL_CEIL: 6.0,       // cap on max achievable cooling in one block group (°F)
  CROWN_SQFT: 600,      // canopy footprint of one mature shade tree
  GOAL: 0.40,           // canopy goal used to compute each block's planting headroom
  COST_PER_TREE: 350,   // US$ to plant and establish one street tree (planning figure)
  SQFT_PER_KM2: 10763910,
});

export const PARAMS = { ...DEFAULTS };
export function setParams(p = {}) {
  for (const k of Object.keys(DEFAULTS)) if (p[k] !== "" && p[k] != null && Number.isFinite(+p[k])) PARAMS[k] = +p[k];
  return PARAMS;
}
export function resetParams() { Object.assign(PARAMS, DEFAULTS); return PARAMS; }

/* Planting headroom. A block's own goal (if the data carries one) wins over the
   city-wide setting; a block already above the goal has no headroom. */
export function gapOf(bg) {
  const goal = Number.isFinite(bg.goal) ? bg.goal : PARAMS.GOAL;
  return Math.max(0, goal - bg.canopy);
}

/* Maximum cooling a block group could reach if its canopy gap were fully closed.
   Hot, bare blocks have the most heat to shed, so Cmax grows with positive heat. */
export function maxCooling(bg) {
  const c = PARAMS.COOL_FLOOR + PARAMS.COOL_PER_HEAT * Math.max(bg.heat, 0);
  return Math.min(c, PARAMS.COOL_CEIL);
}

/* Cumulative cooling (°F) after adding `x` canopy fraction. Saturating exponential,
   capped at the block's headroom. */
export function coolingAt(bg, x) {
  const g = gapOf(bg);
  const cap = x >= g ? g : x;
  return maxCooling(bg) * (1 - Math.exp(-cap / PARAMS.TAU));
}

/* Trees needed to raise one block group's canopy by one STEP, from its land area. */
export function treesPerStep(bg) {
  const sqft = PARAMS.STEP * bg.land_km2 * PARAMS.SQFT_PER_KM2;
  return Math.max(1, Math.round(sqft / PARAMS.CROWN_SQFT));
}

export function maxSteps(bg) {
  return Math.max(0, Math.floor(gapOf(bg) / PARAMS.STEP + 1e-9));
}

/* ── vulnerability ──────────────────────────────────────────────────────────
   v ∈ [0,1] blends signals any US city has from the ACS: economic hardship,
   age-based heat sensitivity (young children + elderly via the dependency ratio)
   and race, plus the legacy of redlining where HOLC maps exist. An optional `ej`
   flag (custom data) adds a little.

   Student-housing correction: the ACS counts off-campus college students living on
   little income as "in poverty", so blocks around a university read as 90-100% poor
   with almost no children or seniors. Their poverty term counts at a quarter. */
export function studentLikely(bg) {
  return bg.pov >= 0.5 && bg.child < 0.05 && bg.senior < 0.05;
}

export function vulnParts(bg) {
  const pov = (studentLikely(bg) ? 0.25 : 1) * (bg.pov || 0);
  return [
    ["poverty", 0.45 * pov],
    ["age dependency", 0.30 * Math.min(bg.dep || 0, 1)],
    ["people of color", 0.25 * (bg.poc || 0)],
    ["redlining", bg.holc === "D" ? 0.15 : bg.holc === "C" ? 0.07 : 0],
    ["EJ flag", bg.ej ? 0.10 : 0],
  ];
}

export function vulnerability(bg) {
  const v = vulnParts(bg).reduce((s, [, x]) => s + x, 0);
  return Math.max(0, Math.min(1, v));
}

export function weightOf(bg, lambda) {
  return 1 + lambda * vulnerability(bg);
}

/* ── constraints ────────────────────────────────────────────────────────────
   opts = { exclude: Set<index>, cap: Map<index, maxTrees>, must: Map<index, minTrees> }
   cap     — at most this many trees in a block (e.g. counted plantable sites)
   exclude — never plant here (cap 0)
   must    — commitments: at least this many trees, funded before optimisation   */
function limits(features, opts = {}) {
  const cost = features.map(treesPerStep);
  const cap = features.map((bg, i) => {
    if (opts.exclude?.has(i)) return 0;
    let s = maxSteps(bg);
    if (opts.cap?.has(i)) s = Math.min(s, Math.floor(opts.cap.get(i) / cost[i]));
    return Math.max(0, s);
  });
  return { cost, cap };
}

function seedMust(features, opts, cost, cap, steps, budget) {
  let spent = 0;
  if (!opts.must) return 0;
  for (const [i, trees] of opts.must) {
    const want = Math.min(cap[i], Math.ceil(trees / cost[i]));
    while (steps[i] < want && spent + cost[i] <= budget) { steps[i]++; spent += cost[i]; }
  }
  return spent;
}

function stepBenefit(bg, k, lambda) {
  return weightOf(bg, lambda) * bg.pop * (coolingAt(bg, (k + 1) * PARAMS.STEP) - coolingAt(bg, k * PARAMS.STEP));
}

/* ── greedy allocator (binary max-heap, O(S log n)) ────────────────────────── */
export function chooseGreedy(features, budgetTrees, lambda, opts = {}) {
  const { cost, cap } = limits(features, opts);
  const steps = features.map(() => 0);
  let spent = seedMust(features, opts, cost, cap, steps, budgetTrees);

  const heap = [];
  const push = (n) => {
    heap.push(n); let i = heap.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (heap[p].ratio >= heap[i].ratio) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) { heap[0] = last; let i = 0;
      for (;;) { const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < heap.length && heap[l].ratio > heap[m].ratio) m = l;
        if (r < heap.length && heap[r].ratio > heap[m].ratio) m = r;
        if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } }
    return top;
  };
  const node = (i) => { const b = stepBenefit(features[i], steps[i], lambda); return { i, ratio: b / cost[i] }; };
  features.forEach((_, i) => { if (steps[i] < cap[i]) push(node(i)); });

  const order = [], log = [];
  steps.forEach((s, i) => { if (s > 0) { order.push(i); for (let k = 0; k < s; k++) log.push(i); } });
  while (heap.length && spent < budgetTrees) {
    const { i } = pop();
    if (steps[i] >= cap[i] || spent + cost[i] > budgetTrees) continue;
    steps[i] += 1; spent += cost[i]; log.push(i);
    if (steps[i] === 1) order.push(i);
    if (steps[i] < cap[i]) push(node(i));
  }
  return summarize(features, steps, lambda, { spent, order, log });
}

/* Baseline: pour the budget into the hottest blocks first, ignoring people. */
export function chooseHottestFirst(features, budgetTrees, lambda, opts = {}) {
  const { cost, cap } = limits(features, opts);
  const steps = features.map(() => 0);
  let spent = seedMust(features, opts, cost, cap, steps, budgetTrees);
  const idx = features.map((_, i) => i).sort((a, b) => features[b].heat - features[a].heat);
  for (const i of idx) {
    while (steps[i] < cap[i] && spent + cost[i] <= budgetTrees) { steps[i]++; spent += cost[i]; }
    if (spent >= budgetTrees) break;
  }
  return summarize(features, steps, lambda, { spent });
}

/* Baseline: close every block's gap by the same percentage (fair-share instinct),
   the largest percentage the budget allows, then top up leftovers round-robin. */
export function chooseSpread(features, budgetTrees, lambda, opts = {}) {
  const { cost, cap } = limits(features, opts);
  const base = features.map(() => 0);
  seedMust(features, opts, cost, cap, base, budgetTrees);
  const at = (f) => base.map((b, i) => Math.max(b, Math.floor(f * cap[i])));
  const spend = (st) => st.reduce((s, k, i) => s + k * cost[i], 0);
  let lo = 0, hi = 1;
  for (let it = 0; it < 40; it++) { const mid = (lo + hi) / 2; if (spend(at(mid)) <= budgetTrees) lo = mid; else hi = mid; }
  const steps = at(lo);
  let spent = spend(steps), moved = true;
  while (moved) {
    moved = false;
    for (let i = 0; i < features.length; i++)
      if (steps[i] < cap[i] && spent + cost[i] <= budgetTrees) { steps[i]++; spent += cost[i]; moved = true; }
  }
  return summarize(features, steps, lambda, { spent, fraction: lo });
}

/* ── optimality certificate ────────────────────────────────────────────────
   Commitments are fixed first. Every remaining step's relief-per-tree falls as its
   block fills, so sorting all of them and filling the rest of the budget
   fractionally solves the relaxation exactly: an upper bound on any plan that
   honours the same constraints. */
export function upperBound(features, budgetTrees, lambda, opts = {}) {
  const { cost, cap } = limits(features, opts);
  const steps = features.map(() => 0);
  const spent = seedMust(features, opts, cost, cap, steps, budgetTrees);
  let val = 0;
  steps.forEach((k, i) => { for (let j = 0; j < k; j++) val += stepBenefit(features[i], j, lambda); });
  const all = [];
  features.forEach((bg, i) => {
    for (let k = steps[i]; k < cap[i]; k++) { const b = stepBenefit(bg, k, lambda); all.push([b / cost[i], b, cost[i]]); }
  });
  all.sort((a, b) => b[0] - a[0]);
  let left = budgetTrees - spent;
  for (const [, b, c] of all) {
    if (left <= 0) break;
    if (c <= left) { val += b; left -= c; } else { val += b * (left / c); left = 0; }
  }
  return val;
}

/* Cumulative relief vs trees for the relaxation (the concave curve the UI draws). */
export function reliefCurve(features, lambda, xmax, opts = {}) {
  const { cost, cap } = limits(features, opts);
  const all = [];
  features.forEach((bg, i) => { for (let k = 0; k < cap[i]; k++) { const b = stepBenefit(bg, k, lambda); all.push([b / cost[i], b, cost[i]]); } });
  all.sort((a, b) => b[0] - a[0]);
  const pts = [[0, 0]]; let t = 0, v = 0;
  for (const [, b, c] of all) { t += c; v += b; if (t > xmax) break; pts.push([t, v]); }
  return pts;
}

/* Roll an allocation up into the numbers the UI shows. */
export function summarize(features, steps, lambda, extra = {}) {
  let personDeg = 0, vulnPersonDeg = 0, trees = 0, peopleReached = 0;
  const perBG = new Array(features.length).fill(0);
  const treesBG = new Array(features.length).fill(0);
  features.forEach((bg, i) => {
    if (steps[i] <= 0) return;
    const cool = coolingAt(bg, steps[i] * PARAMS.STEP);
    perBG[i] = cool;
    treesBG[i] = steps[i] * treesPerStep(bg);
    personDeg += bg.pop * cool;
    vulnPersonDeg += weightOf(bg, lambda) * bg.pop * cool;
    trees += treesBG[i];
    peopleReached += bg.pop;
  });
  return { personDegrees: personDeg, vulnPersonDegrees: vulnPersonDeg, trees, peopleReached,
    blocksFunded: steps.filter((s) => s > 0).length, steps, perBG, treesBG, lambda, ...extra };
}

/* Trees required to close every canopy gap — the "finish the job" number. */
export function fullBuildTrees(features, opts = {}) {
  const { cost, cap } = limits(features, opts);
  return cap.reduce((s, k, i) => s + k * cost[i], 0);
}

/* Everything a view needs for one scenario, in one call. */
export function evaluate(features, budget, lambda, opts = {}) {
  const g = chooseGreedy(features, budget, lambda, opts);
  const s = chooseSpread(features, budget, lambda, opts);
  const h = chooseHottestFirst(features, budget, lambda, opts);
  const ub = upperBound(features, budget, lambda, opts);
  const g0 = lambda === 0 ? g : chooseGreedy(features, budget, 0, opts);
  return { g, s, h, ub, g0, optimality: ub > 0 ? g.vulnPersonDegrees / ub : 1,
    lift: g.vulnPersonDegrees / Math.max(1e-9, Math.max(s.vulnPersonDegrees, h.vulnPersonDegrees)) };
}

/* A second, data-only estimate to put next to the cooling curve: across a city's
   own block groups, how much cooler is the ground per extra canopy fraction?
   Ordinary least squares of heat on canopy. It is cross-sectional (shady blocks
   also tend to have less pavement), so we show it as the other end of a range,
   never as the answer. Returns °F per unit canopy fraction (negative). */
export function empiricalSlope(features) {
  const pts = features.filter((f) => Number.isFinite(f.heat) && Number.isFinite(f.canopy));
  const n = pts.length; if (n < 10) return null;
  const mx = pts.reduce((a, f) => a + f.canopy, 0) / n, my = pts.reduce((a, f) => a + f.heat, 0) / n;
  let sxy = 0, sxx = 0;
  for (const f of pts) { sxy += (f.canopy - mx) * (f.heat - my); sxx += (f.canopy - mx) ** 2; }
  return sxx > 0 ? sxy / sxx : null;
}

/* Cooling range for adding canopy x to one block: [low, high] of the curve and
   the city's empirical slope (capped at the block's headroom like the curve). */
export function coolingRange(bg, x, slope) {
  const a = coolingAt(bg, x);
  if (slope == null || !(slope < 0)) return [a, a];
  const b = -slope * Math.min(x, gapOf(bg));
  return [Math.min(a, b), Math.max(a, b)];
}

export function coolLabel(bg, x, slope) {
  const [lo, hi] = coolingRange(bg, x, slope);
  return hi - lo < 0.05 ? `−${lo.toFixed(1)}°F` : `−${lo.toFixed(1)} to ${hi.toFixed(1)}°F`;
}


/* ── Planting over several years, with growth and survival ──────────────────
   The greedy plan is a priority order, so a multi-year programme simply plants
   it front to back: year 1 gets the first slice of steps, and so on.

   New trees are saplings. We assume a crown grows roughly linearly to full size
   over MATURE years and never counts for less than 5% of it, and that each year
   a share of trees dies. Survival: Roman & Scatena (2011), a meta-analysis of
   street-tree studies, Urban Forestry & Urban Greening 10:269-274, found annual
   survival of 94.9-96.5%. Maturity of 15-25 years is a planning assumption for
   a mid-size shade tree. The low and high cases pair the pessimistic and
   optimistic end of every range, so the band is deliberately wide. With
   `replace`, every tree that dies is replanted the next year as a sapling. */
export const SCHED = Object.freeze({ SURV: [0.949, 0.965], MATURE: [25, 15], HORIZON: 25 });

/* `surv` lets a project use the yearly survival its own check-ups have shown. */
export function schedule(features, g, years, slope, replace = false, surv = SCHED.SURV) {
  years = Math.max(1, Math.min(10, Math.round(years) || 1));
  const per = features.map(treesPerStep);
  const total = g.log.reduce((a, i) => a + per[i], 0);
  const annual = total / years;
  const cohorts = features.map(() => new Map());       // block -> year -> steps
  const rows = Array.from({ length: years }, (_, k) => ({ year: k + 1, trees: 0, blocks: new Set(), started: [] }));
  let cum = 0;
  const seen = new Set();
  for (const i of g.log) {
    const y = Math.min(years, Math.floor((cum + 1e-9) / annual) + 1);
    cum += per[i];
    const m = cohorts[i]; m.set(y, (m.get(y) || 0) + 1);
    const r = rows[y - 1]; r.trees += per[i]; r.blocks.add(i);
    if (!seen.has(i)) { seen.add(i); r.started.push(i); }
  }
  // simulate each case year by year; optionally replant every tree that dies
  const curve = Array.from({ length: SCHED.HORIZON + 1 }, (_, t) => ({ t }));
  for (const [key, k] of [["lo", 0], ["hi", 1]]) {
    const sv = surv[k], M = SCHED.MATURE[k];
    const live = features.map(() => []);               // block -> [{age, n}]
    let replanted = 0;
    for (let t = 0; t <= SCHED.HORIZON; t++) {
      let pd = 0, alive = 0;
      cohorts.forEach((m, i) => {
        const L = live[i];
        const add = m.get(t + 1); if (add) L.push({ age: 0, n: add });
        if (!L.length) return;
        let x = 0;
        for (const c of L) { x += c.n * PARAMS.STEP * Math.max(0.05, Math.min(1, c.age / M)); alive += c.n * per[i]; }
        const [lo, hi] = coolingRange(features[i], x, slope);
        pd += features[i].pop * (k ? hi : lo);
        // a year passes
        let dead = 0;
        for (const c of L) { dead += c.n * (1 - sv); c.n *= sv; c.age++; }
        if (replace && dead > 0) { L.push({ age: 0, n: dead }); replanted += dead * per[i]; }
      });
      curve[t][key] = pd; curve[t]["alive_" + key] = alive;
    }
    curve[0]["replanted_" + key] = replanted;
  }
  return { years, annual, total, rows: rows.map((r) => ({ ...r, blocks: r.blocks.size })), curve, fullGrown: g.personDegrees,
    replanted: [curve[0].replanted_lo, curve[0].replanted_hi], replace };
}
