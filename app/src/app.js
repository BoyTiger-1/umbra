import * as M from "./model.js";

const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n).toLocaleString("en-US");
const pct = (n, d = 0) => `${(n * 100).toFixed(d)}%`;

/* ── colour ramps (perceptually ordered; heat is diverging around the city mean) ── */
const lerp = (a, b, t) => a + (b - a) * t;
function ramp(stops) {
  return (t) => {
    t = Math.max(0, Math.min(1, t));
    const k = t * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(k)), f = k - i;
    const a = stops[i], b = stops[i + 1];
    return `rgb(${Math.round(lerp(a[0], b[0], f))},${Math.round(lerp(a[1], b[1], f))},${Math.round(lerp(a[2], b[2], f))})`;
  };
}
const HEAT = ramp([[44, 92, 140], [79, 134, 184], [58, 64, 68], [240, 162, 74], [232, 85, 58], [176, 36, 40]]);
const SEQ = ramp([[30, 36, 40], [96, 74, 52], [190, 116, 58], [240, 162, 74], [248, 222, 160]]);
const VULN = ramp([[30, 36, 40], [72, 62, 92], [150, 78, 110], [222, 110, 98], [248, 196, 140]]);
const SHADE = ramp([[47, 138, 115], [111, 212, 182], [196, 245, 226]]);
const HOLC = { A: "#6f9e6b", B: "#5d8fb0", C: "#cdb25a", D: "#c25a4d" };
const heatT = (h) => (h + 10) / 20;

const state = { layer: "plan", budget: 20000, lambda: 2, res: null, sel: null, playing: false };

/* ── load ─────────────────────────────────────────── */
const data = await (await fetch("data/austin.json")).json();
const F = data.features;
$("city").textContent = data.city;
$("nbg").textContent = F.length;
const FULL = M.fullBuildTrees(F);
const label = (bg) => bg.nb || "Unnamed block group";

/* ── map ──────────────────────────────────────────── */
const map = L.map("map", { zoomControl: true, attributionControl: true, preferCanvas: true, zoomSnap: 0.25 });
map.attributionControl.setPrefix(false);
map.attributionControl.addAttribution('Tree Equity Score © American Forests · Neighborhoods: City of Austin');
const renderer = L.canvas({ padding: 0.3 });
const layers = F.map((bg, i) => {
  const lyr = L.geoJSON(bg.geometry, { renderer, style: () => ({ weight: 0.5, color: "#0d1012", fillOpacity: 1 }) });
  lyr.on("click", () => select(i));
  lyr.on("mouseover", (e) => e.layer.setStyle({ weight: 2, color: "#ece6d8" }));
  lyr.on("mouseout", (e) => e.layer.setStyle({ weight: i === state.sel ? 2 : 0.5, color: i === state.sel ? "#ece6d8" : "#0d1012" }));
  lyr.addTo(map);
  return lyr;
});
const all = L.featureGroup(layers);
map.fitBounds(all.getBounds(), { padding: [30, 30] });

function fillFor(i, override) {
  const bg = F[i];
  switch (state.layer) {
    case "heat": return HEAT(heatT(bg.heat));
    case "gap": return SEQ(bg.gap / 0.5);
    case "vuln": return VULN(M.vulnerability(bg));
    case "holc": return bg.holc ? HOLC[bg.holc] : "#22292d";
    default: {
      const cool = override ?? state.res?.perBG[i] ?? 0;
      if (cool > 0) return SHADE(Math.min(1, cool / 3));
      // unfunded: a dim, desaturated version of the heat map so you can see what was skipped
      const h = heatT(bg.heat);
      return h > 0.5 ? `rgba(120,70,52,${0.35 + (h - 0.5)})` : `rgba(48,60,70,${0.55})`;
    }
  }
}
function paint(override) {
  layers.forEach((l, i) => l.setStyle({ fillColor: fillFor(i, override ? override[i] : undefined) }));
}

/* ── legend ───────────────────────────────────────── */
function gradientCSS(fn) { return `linear-gradient(90deg, ${[0, .25, .5, .75, 1].map(fn).join(",")})`; }
function legend() {
  const L_ = $("legend");
  const g = {
    plan: `<h3>The plan</h3><div class="ramp" style="background:${gradientCSS(SHADE)}"></div>
      <div class="ends"><span>funded, small cooling</span><span>≥3°F</span></div>
      <div class="sw" style="margin-top:8px"><i style="background:rgba(160,85,60,.8)"></i>skipped, runs hot</div>
      <div class="sw"><i style="background:rgba(48,60,70,.55)"></i>skipped, runs cool</div>`,
    heat: `<h3>Surface heat vs city mean</h3><div class="ramp" style="background:${gradientCSS(HEAT)}"></div>
      <div class="ends"><span>−10°F</span><span>0</span><span>+10°F</span></div>`,
    gap: `<h3>Canopy gap to goal</h3><div class="ramp" style="background:${gradientCSS(SEQ)}"></div>
      <div class="ends"><span>at goal</span><span>50 points short</span></div>`,
    vuln: `<h3>Heat vulnerability</h3><div class="ramp" style="background:${gradientCSS(VULN)}"></div>
      <div class="ends"><span>low</span><span>high</span></div>`,
    holc: `<h3>1930s HOLC grade</h3>` + Object.entries(HOLC).map(([k, c]) =>
      `<div class="sw"><i style="background:${c}"></i>${k} · ${{ A: "“best”", B: "“still desirable”", C: "“declining”", D: "“hazardous”, redlined" }[k]}</div>`).join("") +
      `<div class="sw"><i style="background:#22292d"></i>not graded</div>` + holcFact(),
  }[state.layer];
  L_.innerHTML = g;
}

/* Redlining legacy, straight from the data: mean surface heat and canopy per 1930s grade. */
function holcFact() {
  const m = (g, k) => { const xs = F.filter((b) => b.holc === g); return xs.reduce((s, b) => s + b[k], 0) / xs.length; };
  const dA = m("A", "heat"), dD = m("D", "heat");
  return `<p class="fact">Blocks graded A in the 1930s now run <b>${(dD - dA).toFixed(1)}°F cooler</b> than D blocks
    and keep <b>${Math.round(100 * m("A", "canopy"))}%</b> canopy against <b>${Math.round(100 * m("D", "canopy"))}%</b>.</p>`;
}

/* ── compute ──────────────────────────────────────── */
const ubCache = new Map();
function compute() {
  const { budget, lambda } = state;
  const g = M.chooseGreedy(F, budget, lambda);
  const s = M.chooseSpread(F, budget, lambda);
  const h = M.chooseHottestFirst(F, budget, lambda);
  const key = `${budget}|${lambda}`;
  if (!ubCache.has(key)) ubCache.set(key, M.upperBound(F, budget, lambda));
  const ub = ubCache.get(key);
  const g0 = lambda === 0 ? g : M.chooseGreedy(F, budget, 0);
  state.res = g;
  return { g, s, h, ub, g0 };
}

function shareOf(res, pred) {
  let t = 0, all_ = 0;
  res.steps.forEach((k, i) => { const tr = k * M.treesPerStep(F[i]); all_ += tr; if (pred(F[i])) t += tr; });
  return all_ ? t / all_ : 0;
}

function render() {
  const { g, s, h, ub, g0 } = compute();
  $("budgetOut").textContent = fmt(state.budget);
  $("lamOut").textContent = state.lambda.toFixed(1);
  $("pdeg").textContent = fmt(g.personDegrees);
  $("people").textContent = fmt(g.peopleReached);
  $("blocks").textContent = fmt(g.blocksFunded);
  const ratio = ub > 0 ? 100 * g.vulnPersonDegrees / ub : 0;
  $("opt").textContent = ub <= 0 ? "—" : ratio >= 99.995 ? "≥ 99.99%" : `${ratio.toFixed(2)}%`;

  // baselines, scored with the same equity weighting
  const rows = [["Umbra", g, true], ["Same % everywhere", s], ["Hottest blocks first", h]];
  const mx = Math.max(...rows.map((r) => r[1].vulnPersonDegrees), 1);
  const best = Math.max(s.vulnPersonDegrees, h.vulnPersonDegrees);
  $("bars").innerHTML = rows.map(([n, r, me]) =>
    `<div class="row ${me ? "me" : ""}"><span class="lab">${n}</span><span class="track"><span class="fill" style="width:${(100 * r.vulnPersonDegrees / mx).toFixed(1)}%"></span></span><span class="val">${fmt(r.vulnPersonDegrees)}</span></div>`).join("") +
    (best > 0 ? `<div class="mult"><b>${(g.vulnPersonDegrees / best).toFixed(1)}×</b> the relief of the better of the two, for the same trees.</div>` : "");

  // equity shift
  const ejNow = shareOf(g, (b) => b.ej), ej0 = shareOf(g0, (b) => b.ej);
  const rdNow = shareOf(g, (b) => b.holc === "C" || b.holc === "D"), rd0 = shareOf(g0, (b) => b.holc === "C" || b.holc === "D");
  const d = (a, b) => { const x = Math.round((a - b) * 100); return x === 0 ? "no change" : `${x > 0 ? "+" : "−"}${Math.abs(x)} pts`; };
  $("shift").innerHTML = `
    <div class="cell"><div class="k">Trees to EJ-flagged blocks</div><div class="v">${pct(ejNow)}</div>
      <div class="d">${state.lambda > 0 ? `<b>${d(ejNow, ej0)}</b> vs. counting heads only` : "equity weight is off"}</div></div>
    <div class="cell"><div class="k">Trees to redlined C/D blocks</div><div class="v">${pct(rdNow)}</div>
      <div class="d">${state.lambda > 0 ? `<b>${d(rdNow, rd0)}</b> vs. counting heads only` : "equity weight is off"}</div></div>`;

  curve();
  planList(g);
  if (!state.playing) paint();
  if (state.sel != null) card(state.sel);
}

/* ── cumulative-relief curve (the concavity the whole method rests on) ── */
let curveCache = { lambda: null, pts: null };
function curvePoints(lambda) {
  if (curveCache.lambda === lambda) return curveCache.pts;
  const steps = [];
  F.forEach((bg, i) => {
    const c = M.treesPerStep(bg), w = M.weightOf(bg, lambda), n = M.maxSteps(bg);
    for (let k = 0; k < n; k++) {
      const b = w * bg.pop * (M.coolingAt(bg, (k + 1) * M.PARAMS.STEP) - M.coolingAt(bg, k * M.PARAMS.STEP));
      steps.push([b / c, b, c]);
    }
  });
  steps.sort((a, b) => b[0] - a[0]);
  const pts = [[0, 0]]; let t = 0, v = 0;
  const XMAX = 500000;
  for (const [, b, c] of steps) { t += c; v += b; if (t > XMAX) break; pts.push([t, v]); }
  curveCache = { lambda, pts };
  return pts;
}
function curve() {
  const pts = curvePoints(state.lambda);
  const W = 392, H = 150, P = { l: 6, r: 8, t: 8, b: 20 };
  const xm = 500000, ym = pts[pts.length - 1][1] || 1;
  // x is shown on a sqrt scale so the steep early part is readable
  const X = (t) => P.l + (W - P.l - P.r) * Math.sqrt(t / xm), Y = (v) => H - P.b - (H - P.t - P.b) * (v / ym);
  const thin = pts.filter((_, i) => i % Math.max(1, Math.floor(pts.length / 300)) === 0).concat([pts[pts.length - 1]]);
  const d = thin.map(([t, v], i) => `${i ? "L" : "M"}${X(t).toFixed(1)},${Y(v).toFixed(1)}`).join("");
  const bx = X(Math.min(state.budget, xm));
  let bv = 0; for (const [t, v] of pts) { if (t > state.budget) break; bv = v; }
  const ticks = [1000, 10000, 50000, 100000, 250000, 500000];
  $("curve").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Cumulative weighted relief versus trees planted">
    <path class="area" d="${d}L${X(thin[thin.length - 1][0]).toFixed(1)},${H - P.b}L${P.l},${H - P.b}Z"/>
    <path class="ln" d="${d}"/>
    <line class="axis" x1="${P.l}" x2="${W - P.r}" y1="${H - P.b}" y2="${H - P.b}"/>
    ${ticks.map((t) => `<text x="${X(t)}" y="${H - 6}" text-anchor="middle">${t >= 1000 ? t / 1000 + "k" : t}</text>`).join("")}
    <line class="now" x1="${bx}" x2="${bx}" y1="${P.t}" y2="${H - P.b}"/>
    <circle cx="${bx}" cy="${Y(bv)}" r="3.5" fill="#f0a24a"/>
    <text class="nowlab" x="${Math.min(bx + 6, W - 120)}" y="${Math.max(Y(bv) - 8, 16)}">${Math.round(100 * bv / ym)}% of the reachable relief</text>
  </svg>`;
}

/* ── ranked plan ──────────────────────────────────── */
function planList(g) {
  const idx = g.steps.map((k, i) => [i, k * M.treesPerStep(F[i]), g.perBG[i] * F[i].pop * M.weightOf(F[i], state.lambda)])
    .filter((r) => r[1] > 0).sort((a, b) => b[2] - a[2]).slice(0, 8);
  $("plan").innerHTML = idx.map(([i, trees]) => {
    const bg = F[i];
    return `<li data-i="${i}"><span><span class="nm">${label(bg)}</span>
      <span class="sub">${bg.heat >= 0 ? "+" : "−"}${Math.abs(bg.heat).toFixed(1)}°F · ${pct(bg.canopy)} canopy · ${fmt(bg.pop)} people${bg.holc ? ` · HOLC ${bg.holc}` : ""}</span></span>
      <span class="tr">${fmt(trees)} trees<br><b>−${g.perBG[i].toFixed(1)}°F</b></span></li>`;
  }).join("") || `<li style="cursor:default"><span></span><span class="sub">Raise the budget to fund blocks.</span></li>`;
  $("plan").querySelectorAll("li[data-i]").forEach((li) => li.onclick = () => { const i = +li.dataset.i; select(i); map.fitBounds(layers[i].getBounds(), { maxZoom: 14, padding: [80, 80] }); });
}

/* ── detail card ──────────────────────────────────── */
function select(i) {
  if (state.sel != null) layers[state.sel].setStyle({ weight: 0.5, color: "#0d1012" });
  state.sel = i;
  layers[i].setStyle({ weight: 2, color: "#ece6d8" }); layers[i].bringToFront();
  card(i);
}
function card(i) {
  const bg = F[i], g = state.res, c = $("card");
  const steps = g.steps[i], trees = steps * M.treesPerStep(bg), cool = g.perBG[i];
  const parts = [
    ["poverty", 0.42 * (M.studentLikely(bg) ? 0.25 : 1) * bg.pov, "#de6e62"], ["age dependency", 0.24 * Math.min(bg.dep, 1), "#f0a24a"],
    ["people of color", 0.18 * bg.poc, "#9a6fb0"], ["EJ flag", 0.16 * bg.ej, "#5d8fb0"],
    ["redlining", bg.holc === "D" ? 0.15 : bg.holc === "C" ? 0.07 : 0, "#c25a4d"],
  ];
  c.hidden = false;
  c.innerHTML = `<button class="x" aria-label="Close">×</button>
    <h3>${label(bg)}</h3><div class="gid">Block group ${bg.id}${bg.holc ? ` · HOLC grade ${bg.holc}` : ""}${bg.ej ? " · EJ-disadvantaged" : ""}</div>
    <dl>
      <div><dt>Surface heat</dt><dd>${bg.heat >= 0 ? "+" : "−"}${Math.abs(bg.heat).toFixed(1)}°F</dd></div>
      <div><dt>People</dt><dd>${fmt(bg.pop)}</dd></div>
      <div><dt>Canopy now</dt><dd>${pct(bg.canopy)}</dd></div>
      <div><dt>Goal</dt><dd>${pct(bg.goal)}</dd></div>
      <div><dt>In poverty</dt><dd>${pct(bg.pov)}</dd></div>
      <div><dt>Vulnerability</dt><dd>${M.vulnerability(bg).toFixed(2)}</dd></div>
    </dl>
    <div class="vbar">${parts.map(([, v, col]) => `<span style="width:${(100 * v).toFixed(1)}%;background:${col}"></span>`).join("")}</div>
    <div class="vkey">${parts.filter((p) => p[1] > 0).map(([n, , col]) => `<span><i style="background:${col}"></i>${n}</span>`).join("")}</div>
    ${M.studentLikely(bg) ? `<p class="flag">Student-heavy block: the census counts off-campus students on little income as "in poverty", so poverty counts at a quarter weight here.</p>` : ""}
    <div class="alloc">${trees > 0
      ? `Plan: <b>${fmt(trees)}</b> trees, canopy ${pct(bg.canopy)} → ${pct(bg.canopy + steps * M.PARAMS.STEP, 1)}, est. <b>−${cool.toFixed(1)}°F</b> for ${fmt(bg.pop)} people.`
      : bg.gap <= 0 ? `Already at its canopy goal — nothing to plant.`
      : `Not funded at this budget. Each tree here buys less relief than in the funded blocks.`}</div>`;
  c.querySelector(".x").onclick = () => { c.hidden = true; layers[i].setStyle({ weight: 0.5, color: "#0d1012" }); state.sel = null; };
}

/* ── replay: blocks light up in the order the optimizer funds them ── */
async function play() {
  if (state.playing) return;
  state.playing = true;
  setLayer("plan");
  const g = state.res, order = g.order, cool = new Array(F.length).fill(0);
  paint(cool);
  const tk = $("ticker"); tk.classList.add("on");
  const dur = 4200, t0 = performance.now();
  let shown = 0, people = 0;
  await new Promise((done) => {
    const frame = (now) => {
      const k = Math.min(order.length, Math.ceil(order.length * Math.min(1, (now - t0) / dur)));
      for (; shown < k; shown++) { const i = order[shown]; cool[i] = g.perBG[i]; people += F[i].pop; layers[i].setStyle({ fillColor: fillFor(i, cool[i]) }); }
      tk.innerHTML = `block <b>${shown}</b> / ${order.length} · ${fmt(people)} people shaded`;
      if (k < order.length) requestAnimationFrame(frame); else done();
    };
    requestAnimationFrame(frame);
  });
  setTimeout(() => tk.classList.remove("on"), 2200);
  state.playing = false;
  paint();
}

/* ── CSV export of the plan ───────────────────────── */
function exportCSV() {
  const g = state.res;
  const rows = [["rank", "geoid", "neighborhood", "trees", "canopy_now_pct", "canopy_after_pct", "est_cooling_F", "people", "heat_anomaly_F", "vulnerability", "holc", "ej"]];
  g.steps.map((k, i) => [i, k]).filter(([, k]) => k > 0)
    .sort((a, b) => g.perBG[b[0]] * F[b[0]].pop * M.weightOf(F[b[0]], state.lambda) - g.perBG[a[0]] * F[a[0]].pop * M.weightOf(F[a[0]], state.lambda))
    .forEach(([i, k], r) => {
      const bg = F[i];
      rows.push([r + 1, bg.id, `"${label(bg)}"`, k * M.treesPerStep(bg), (100 * bg.canopy).toFixed(1), (100 * (bg.canopy + k * M.PARAMS.STEP)).toFixed(1),
        g.perBG[i].toFixed(2), bg.pop, bg.heat, M.vulnerability(bg).toFixed(3), bg.holc || "", bg.ej]);
    });
  const blob = new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `umbra-plan-${state.budget}-trees.csv` });
  a.click(); URL.revokeObjectURL(a.href);
}

/* ── controls ─────────────────────────────────────── */
// slider position 0..1000 → 1,000..500,000 trees on a log scale, rounded to a readable step
const toTrees = (v) => { const t = 1000 * Math.pow(500, v / 1000); const s = t < 10000 ? 100 : t < 100000 ? 500 : 5000; return Math.round(t / s) * s; };
const fromTrees = (t) => Math.round(1000 * Math.log(t / 1000) / Math.log(500));
function setLayer(name) {
  state.layer = name;
  document.querySelectorAll(".layers button").forEach((b) => b.classList.toggle("on", b.dataset.layer === name));
  legend(); paint();
}
let raf = 0;
const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(render); };
$("budget").addEventListener("input", (e) => { state.budget = toTrees(+e.target.value); schedule(); });
$("lambda").addEventListener("input", (e) => { state.lambda = +e.target.value / 10; schedule(); });
document.querySelectorAll(".layers button").forEach((b) => b.onclick = () => setLayer(b.dataset.layer));
$("play").onclick = play;
$("csv").onclick = exportCSV;
$("methodLink").onclick = (e) => { e.preventDefault(); $("method").showModal(); };

// deep-linkable state: ?budget=20000&lambda=2&layer=heat
const q = new URLSearchParams(location.search);
if (q.has("budget")) state.budget = Math.max(1000, Math.min(500000, +q.get("budget")));
if (q.has("lambda")) state.lambda = Math.max(0, Math.min(4, +q.get("lambda")));
$("budget").value = fromTrees(state.budget);
$("lambda").value = Math.round(state.lambda * 10);
if (q.has("layer")) state.layer = q.get("layer");
setLayer(state.layer);
render();
if (q.has("select")) { const i = F.findIndex((b) => b.id === q.get("select")); if (i >= 0) select(i); }
window.__umbra = { state, F, M, render, play };
