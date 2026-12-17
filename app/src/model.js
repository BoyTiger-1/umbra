/* ───────────────────────────────────────────────────────────────────────────
   Umbra — canopy→cooling model and budget allocator.

   The question Umbra answers: given a fixed tree-planting budget (in trees),
   WHERE should a city plant to buy the most heat relief for the people who need
   it most? This file holds the math. It is deliberately separate from the UI so
   the assumptions stay inspectable and tunable.

   Units
   -----
   - canopy, goal, gap          : fraction of land area (0..1)
   - heat                       : surface-temperature anomaly, °F vs the city mean
   - step                       : one 0.5-percentage-point rise in a block group's canopy
   - benefit                    : "person-degrees" = people × °F of cooling delivered

   The cooling response is CONCAVE in added canopy (diminishing returns), so the
   total objective is a sum of concave functions — i.e. submodular over discrete
   planting steps. That is exactly the setting where a greedy allocator that always
   takes the highest marginal-benefit-per-tree step carries the classic
   (1 − 1/e) ≈ 63% worst-case optimality guarantee. See chooseGreedy().
   ─────────────────────────────────────────────────────────────────────────── */

export const PARAMS = {
  STEP: 0.005,          // canopy added per step (0.5 percentage point)
  TAU: 0.12,            // saturation scale of the cooling curve (canopy fraction)
  COOL_FLOOR: 1.0,      // °F of max cooling even in already-cool blocks
  COOL_PER_HEAT: 0.42,  // extra °F of max cooling per °F of positive heat anomaly
  COOL_CEIL: 6.0,       // cap on max achievable cooling in one block group (°F)
  CROWN_SQFT: 600,      // canopy footprint of one mature shade tree
  SQFT_PER_KM2: 10763910,
};

/* Maximum cooling a block group could reach if its canopy gap were fully closed.
   Hot, bare blocks have the most heat to shed and show the largest measured LST
   drops when greened, so Cmax scales with the current positive heat anomaly. */
export function maxCooling(bg) {
  const c = PARAMS.COOL_FLOOR + PARAMS.COOL_PER_HEAT * Math.max(bg.heat, 0);
  return Math.min(c, PARAMS.COOL_CEIL);
}

/* Cumulative cooling (°F) in a block group after adding `x` canopy fraction.
   Saturating exponential: fast early relief, diminishing as the block fills in. */
export function coolingAt(bg, x) {
  const cap = x >= bg.gap ? bg.gap : x;        // can't exceed the equity goal
  return maxCooling(bg) * (1 - Math.exp(-cap / PARAMS.TAU));
}

/* Trees needed to raise one block group's canopy by one STEP, from its area. */
export function treesPerStep(bg) {
  const sqft = PARAMS.STEP * bg.land_km2 * PARAMS.SQFT_PER_KM2;
  return Math.max(1, Math.round(sqft / PARAMS.CROWN_SQFT));
}

export function maxSteps(bg) {
  return Math.max(0, Math.floor(bg.gap / PARAMS.STEP + 1e-9));
}

/* ── Equity weighting ──────────────────────────────────────────────────────
   vuln ∈ [0,1] blends the data's vulnerability signals: economic hardship,
   age-based heat sensitivity (very young + elderly, via the dependency ratio),
   a formal environmental-justice disadvantage flag, and the legacy of redlining
   (HOLC grade D blocks are measurably hotter and less green today).
   weight = 1 + lambda·vuln. lambda = 0 turns equity off (pure people × cooling). */
/* Student-housing correction. The ACS counts off-campus college students living on
   little income as "in poverty", so block groups around a university read as 90–100%
   poor while having almost no children or seniors. Those blocks are real heat
   exposure but not the economic hardship the weight is meant to capture, so
   their poverty term counts at a quarter. In Austin this catches the blocks
   around UT and the student apartments off Riverside. */
export function studentLikely(bg) {
  return bg.pov >= 0.5 && bg.child < 0.05 && bg.senior < 0.05;
}

export function vulnerability(bg) {
  const dep = Math.min(bg.dep / 1.0, 1);            // dependency ratio, soft-capped
  const pov = studentLikely(bg) ? 0.25 * bg.pov : bg.pov;
  let v = 0.42 * pov + 0.24 * dep + 0.18 * bg.poc + 0.16 * bg.ej;
  if (bg.holc === "D") v += 0.15;                   // redlining legacy bump
  else if (bg.holc === "C") v += 0.07;
  return Math.max(0, Math.min(1, v));
}

export function weightOf(bg, lambda) {
  return 1 + lambda * vulnerability(bg);
}

/* Marginal benefit (person-degrees) of the next step in bg, given it already
   has `stepsDone` steps. Decreasing in stepsDone ⇒ concave ⇒ submodular. */
function marginalBenefit(bg, stepsDone, lambda) {
  const x0 = stepsDone * PARAMS.STEP;
  const x1 = x0 + PARAMS.STEP;
  const dCool = coolingAt(bg, x1) - coolingAt(bg, x0);
  return weightOf(bg, lambda) * bg.pop * dCool;
}

/* ── Greedy submodular allocator ───────────────────────────────────────────
   Repeatedly spend on the step with the best benefit-per-tree until the tree
   budget runs out. A binary max-heap keeps it O(S log n) for S steps taken. */
export function chooseGreedy(features, budgetTrees, lambda) {
  const steps = features.map(() => 0);
  const cost = features.map(treesPerStep);
  const cap = features.map(maxSteps);

  // heap of {ratio, benefit, i} — ratio = benefit per tree of each BG's next step
  const heap = [];
  const push = (n) => {
    heap.push(n); let i = heap.length - 1;
    while (i > 0) { const p = (i - 1) >> 1;
      if (heap[p].ratio >= heap[i].ratio) break;
      [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) { heap[0] = last; let i = 0;
      for (;;) { const l = 2*i+1, r = 2*i+2; let m = i;
        if (l < heap.length && heap[l].ratio > heap[m].ratio) m = l;
        if (r < heap.length && heap[r].ratio > heap[m].ratio) m = r;
        if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } }
    return top;
  };
  const node = (i) => {
    const b = marginalBenefit(features[i], steps[i], lambda);
    return { i, benefit: b, ratio: b / cost[i] };
  };
  features.forEach((f, i) => { if (cap[i] > 0) push(node(i)); });

  let spent = 0, benefit = 0, taken = 0;
  const order = [];                    // sequence of BG indices funded (for the reveal)
  while (heap.length && spent < budgetTrees) {
    const top = pop();
    const i = top.i;
    if (steps[i] >= cap[i]) continue;
    if (spent + cost[i] > budgetTrees) continue;   // skip steps we can't afford
    steps[i] += 1; spent += cost[i]; benefit += top.benefit; taken += 1;
    if (steps[i] === 1) order.push(i);
    if (steps[i] < cap[i]) push(node(i));
  }

  return summarize(features, steps, lambda, { spent, benefit, taken, order });
}

/* Baseline: pour the whole budget into the hottest blocks first (common instinct),
   ignoring population and equity, until it runs out. */
export function chooseHottestFirst(features, budgetTrees, lambda) {
  const idx = features.map((_, i) => i).sort((a, b) => features[b].heat - features[a].heat);
  return fillByOrder(features, idx, budgetTrees, lambda);
}

/* Baseline: "same share for everyone" — close every block's canopy gap by the
   same percentage, choosing the largest percentage the budget can pay for, then
   top up leftovers round-robin. This is the common fair-share instinct. */
export function chooseSpread(features, budgetTrees, lambda) {
  const cost = features.map(treesPerStep);
  const cap = features.map(maxSteps);
  const at = (f) => features.map((_, i) => Math.floor(f * cap[i]));
  const spend = (st) => st.reduce((s, k, i) => s + k * cost[i], 0);
  let lo = 0, hi = 1;
  for (let it = 0; it < 40; it++) {
    const mid = (lo + hi) / 2;
    if (spend(at(mid)) <= budgetTrees) lo = mid; else hi = mid;
  }
  const steps = at(lo);
  let spent = spend(steps), moved = true;
  while (moved) {                      // round-robin top-up with what's left
    moved = false;
    for (let i = 0; i < features.length; i++) {
      if (steps[i] < cap[i] && spent + cost[i] <= budgetTrees) {
        steps[i]++; spent += cost[i]; moved = true;
      }
    }
  }
  return summarize(features, steps, lambda, { spent, fraction: lo });
}

/* ── Optimality certificate ────────────────────────────────────────────────
   Each block's per-tree marginal returns only fall as it fills (concavity), so
   sorting EVERY possible step in the city by benefit-per-tree and filling the
   budget fractionally solves the continuous relaxation exactly. No integer plan
   can beat that value, so it is a hard upper bound; the UI reports how close the
   greedy plan gets to it. */
export function upperBound(features, budgetTrees, lambda) {
  const all = [];
  features.forEach((bg, i) => {
    const c = treesPerStep(bg), w = weightOf(bg, lambda), n = maxSteps(bg);
    for (let k = 0; k < n; k++) {
      const b = w * bg.pop * (coolingAt(bg, (k + 1) * PARAMS.STEP) - coolingAt(bg, k * PARAMS.STEP));
      all.push([b / c, b, c]);
    }
  });
  all.sort((a, b) => b[0] - a[0]);
  let left = budgetTrees, val = 0;
  for (const [, b, c] of all) {
    if (left <= 0) break;
    if (c <= left) { val += b; left -= c; }
    else { val += b * (left / c); left = 0; }
  }
  return val;
}

function fillByOrder(features, order, budgetTrees, lambda) {
  const steps = features.map(() => 0);
  const cost = features.map(treesPerStep);
  const cap = features.map(maxSteps);
  let spent = 0;
  for (const i of order) {
    while (steps[i] < cap[i] && spent + cost[i] <= budgetTrees) {
      steps[i]++; spent += cost[i];
    }
    if (spent >= budgetTrees) break;
  }
  return summarize(features, steps, lambda, { spent });
}

/* Roll an allocation up into the numbers the UI shows. */
export function summarize(features, steps, lambda, extra = {}) {
  let personDeg = 0, vulnPersonDeg = 0, treesTrue = 0, peopleReached = 0;
  const perBG = new Array(features.length).fill(0);   // °F cooling delivered per BG
  features.forEach((bg, i) => {
    if (steps[i] <= 0) return;
    const x = steps[i] * PARAMS.STEP;
    const cool = coolingAt(bg, x);
    perBG[i] = cool;
    personDeg += bg.pop * cool;
    vulnPersonDeg += weightOf(bg, lambda) * bg.pop * cool;
    treesTrue += steps[i] * treesPerStep(bg);
    peopleReached += bg.pop;
  });
  return {
    personDegrees: personDeg,
    vulnPersonDegrees: vulnPersonDeg,
    trees: treesTrue,
    peopleReached,
    blocksFunded: steps.filter((s) => s > 0).length,
    steps, perBG, lambda, ...extra,
  };
}

/* Total trees required to close every canopy gap in the city — the slider's max. */
export function fullBuildTrees(features) {
  return features.reduce((s, bg) => s + maxSteps(bg) * treesPerStep(bg), 0);
}

/* Marginal-benefit curve: person-degrees bought by each successive 1,000 trees,
   under the greedy plan. Shows the diminishing returns the model is built on. */
export function marginalCurve(features, budgetTrees, lambda, buckets = 40) {
  const cap = features.map(maxSteps);
  const cost = features.map(treesPerStep);
  const steps = features.map(() => 0);
  const bench = (i) => marginalBenefit(features[i], steps[i], lambda);
  // simple repeated-scan greedy (buckets are coarse; fine for a chart)
  const bucketSize = Math.max(1, budgetTrees / buckets);
  const pts = [{ trees: 0, personDeg: 0, marginal: 0 }];
  let spent = 0, cum = 0, nextMark = bucketSize, lastCum = 0, lastTrees = 0;
  // priority via linear scan is O(n) per step; cap steps for performance
  const totalStepsCap = 20000;
  let guard = 0;
  while (spent < budgetTrees && guard++ < totalStepsCap) {
    let best = -1, bestRatio = 0, bestBen = 0;
    for (let i = 0; i < features.length; i++) {
      if (steps[i] >= cap[i] || spent + cost[i] > budgetTrees) continue;
      const b = bench(i), r = b / cost[i];
      if (r > bestRatio) { bestRatio = r; best = i; bestBen = b; }
    }
    if (best < 0) break;
    steps[best]++; spent += cost[best]; cum += bestBen;
    if (spent >= nextMark) {
      pts.push({ trees: spent, personDeg: cum,
                 marginal: (cum - lastCum) / Math.max(1, spent - lastTrees) });
      lastCum = cum; lastTrees = spent; nextMark += bucketSize;
    }
  }
  if (pts[pts.length - 1].trees < spent)
    pts.push({ trees: spent, personDeg: cum,
               marginal: (cum - lastCum) / Math.max(1, spent - lastTrees) });
  return pts;
}
