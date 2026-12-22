import * as store from "../store.js";
import * as S from "../scenario.js";
import * as M from "../model.js";
import { loadCity, label } from "../data.js";
import { scheduleSVG, scheduleText, scheduleTable } from "../schedule.js";
import { $, fmt, pct, esc, money, signF, svgMap, planFill, download, toast, loading, errorState, optPct } from "../ui.js";

/* A printable, council-ready document for one saved plan. "Print / Save as PDF"
   uses the browser's own PDF output, styled by print.css. */
export default async function report({ params }) {
  const view = $("#view");
  view.className = "view-report";
  view.innerHTML = loading("Preparing the report");
  const p = await store.get("plans", params[0]);
  if (!p) { view.className = "view-page"; view.innerHTML = errorState("Plan not found", "This plan isn't saved in this browser.", `<p><a class="btn primary" href="#/plans">Saved plans</a></p>`); return; }
  let city;
  try { city = await loadCity(p.cityId); } catch (e) { view.className = "view-page"; view.innerHTML = errorState("Couldn't load city data", e.message); return; }
  const s = S.scenarioFromPlan(p); await S.resolveSites(s);
  const r = S.run(city, s, p.params);
  const F = city.features, P = { ...M.DEFAULTS, ...p.params }, slope = M.empiricalSlope(F);
  const v = city.validation, cityName = p.cityName;
  const top = r.ranked.slice(0, 30);
  const hot = F.filter((f) => f.heat > 3), hotFunded = r.ranked.filter(([i]) => F[i].heat > 3).length;
  const today = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const d = (a, b) => { const x = Math.round((a - b) * 100); return x === 0 ? "no change" : `${x > 0 ? "+" : "−"}${Math.abs(x)} points`; };

  view.innerHTML = `
  <div class="rtools noprint">
    <a class="btn ghost" href="#/city/${esc(p.cityId)}?plan=${esc(p.id)}">← Back to the plan</a>
    <button class="btn primary" id="print">Print / Save as PDF</button>
    <button class="btn" id="csv">Ranked list (CSV)</button>
    ${p.draft ? `<button class="btn" id="keep">Keep as saved plan</button>` : ""}
  </div>
  <article class="doc">
    <header class="dochead">
      <p class="eyebrow">Urban forestry · heat equity · ${esc(today)}</p>
      <h1>Where to plant ${fmt(r.g.trees)} trees in ${esc(cityName)}</h1>
      <p class="sub">${esc(p.name)} · prepared with Umbra · equity weight ${s.lambda.toFixed(1)} · canopy goal ${pct(s.goal)}${p.siteSetName ? ` · limited to planting sites in “${esc(p.siteSetName)}”` : ""}</p>
    </header>

    <section class="summary">
      <h2>Summary</h2>
      <p>This plan places <b>${fmt(r.g.trees)} trees</b> (about <b>${money(r.cost)}</b> at ${money(r.costPerTree)} each to plant and establish) across
      <b>${fmt(r.g.blocksFunded)} block groups</b> home to <b>${fmt(r.g.peopleReached)} people</b>. We estimate it delivers <b>${fmt(r.g.personDegrees)} person-degrees</b>
      of summer surface cooling, which is <b>${r.lift.toFixed(1)}×</b> the better of the two usual approaches: the same trees spread evenly, or planted hottest-blocks-first.
      ${hot.length ? `${fmt(hotFunded)} of the funded blocks are among the ${fmt(hot.length)} that run more than 3°F hotter than the city average.` : ""}
      It reaches <b>${optPct(r.optimality).replace("≥ ", "at least ")}</b> of a mathematical upper bound on any plan with the same budget and limits.</p>
    </section>

    <section class="kpis">
      <div><b class="mono">${fmt(r.g.trees)}</b><span>trees</span></div>
      <div><b class="mono">${money(r.cost)}</b><span>estimated cost</span></div>
      <div><b class="mono">${fmt(r.g.peopleReached)}</b><span>residents in funded blocks</span></div>
      <div><b class="mono">${fmt(r.g.personDegrees)}</b><span>person-°F of relief</span></div>
      <div><b class="mono">${pct(r.equity.topNow)}</b><span>of trees to the most vulnerable quarter of blocks</span></div>
      <div><b class="mono">${optPct(r.optimality)}</b><span>of the proven optimum</span></div>
    </section>

    <section class="mapfig">
      <h2>The plan on the map</h2>
      ${svgMap(F, (f, i) => planFill(f, r.g.perBG[i], true), { w: 760, h: 470, stroke: "#ffffff", sw: 0, cls: "light", pixel: 5, grid: "#ffffff" })}
      <p class="caption"><span class="key" style="background:#6fd4b6"></span>funded (darker = more cooling) &nbsp; <span class="key" style="background:rgba(200,120,90,.6)"></span>not funded, runs hot &nbsp;
        <span class="key" style="background:rgba(150,160,165,.5)"></span>not funded, runs cool</p>
    </section>

    <section>
      <h2>Why this allocation</h2>
      <table class="tbl"><thead><tr><th>Strategy, same ${fmt(s.budget)}-tree budget</th><th>Vulnerability-weighted relief</th><th>Relief (person-°F)</th><th>Blocks</th></tr></thead><tbody>
        <tr class="me"><td>Umbra plan</td><td class="mono">${fmt(r.g.vulnPersonDegrees)}</td><td class="mono">${fmt(r.g.personDegrees)}</td><td class="mono">${fmt(r.g.blocksFunded)}</td></tr>
        <tr><td>Close every gap by the same %</td><td class="mono">${fmt(r.s.vulnPersonDegrees)}</td><td class="mono">${fmt(r.s.personDegrees)}</td><td class="mono">${fmt(r.s.blocksFunded)}</td></tr>
        <tr><td>Hottest blocks first</td><td class="mono">${fmt(r.h.vulnPersonDegrees)}</td><td class="mono">${fmt(r.h.personDegrees)}</td><td class="mono">${fmt(r.h.blocksFunded)}</td></tr>
        <tr><td>Upper bound (no plan can exceed)</td><td class="mono">${fmt(r.ub)}</td><td></td><td></td></tr>
      </tbody></table>
      <p>With the equity weight at ${s.lambda.toFixed(1)}, ${pct(r.equity.topNow)} of trees go to the most vulnerable quarter of block groups
      (${d(r.equity.topNow, r.equity.top0)} compared with counting every resident equally)${r.equity.hasHolc ? `, and ${pct(r.equity.redNow)} go to neighborhoods the 1930s HOLC maps graded C or D (${d(r.equity.redNow, r.equity.red0)})` : ""}.</p>
    </section>

    <section>
      <h2>Planting schedule</h2>
      <p>${esc(scheduleText(r.sched).replace(/\s+/g, " "))}</p>
      ${scheduleSVG(r.sched, { w: 720, h: 220, light: true })}
      <p class="note">Band: low and high cases for crown growth (15 to 25 years to full size), street-tree survival (94.9% to 96.5% a year; Roman and Scatena 2011) and the cooling range. Dashed line: the plan's relief if every tree were full-grown at once.</p>
      ${scheduleTable(r.sched, F, label)}
    </section>

    <section class="pagebreak">
      <h2>Priority list</h2>
      <p class="note">Top ${top.length} of ${fmt(r.ranked.length)} funded block groups, in order of weighted relief. The full list is in the CSV.</p>
      <table class="tbl dense"><thead><tr><th>#</th><th>Neighborhood</th><th>GEOID</th><th>Trees</th><th>Cost</th><th>Canopy</th><th>Cooling</th><th>People</th><th>Heat</th><th>HOLC</th></tr></thead><tbody>
      ${top.map(([i, trees], k) => { const bg = F[i]; return `<tr><td class="mono">${k + 1}</td><td>${esc(label(bg))}</td><td class="mono">${esc(bg.id)}</td><td class="mono">${fmt(trees)}</td>
        <td class="mono">${money(trees * r.costPerTree)}</td><td class="mono">${pct(bg.canopy)} → ${pct(bg.canopy + r.g.steps[i] * P.STEP)}</td><td class="mono">${M.coolLabel(bg, r.g.steps[i] * P.STEP, slope)}</td>
        <td class="mono">${fmt(bg.pop)}</td><td class="mono">${signF(bg.heat)}</td><td>${bg.holc || ""}</td></tr>`; }).join("")}
      </tbody></table>
      ${Object.keys(s.manual.must).length || s.manual.exclude.length ? `<p class="note">Planner edits applied: ${s.manual.exclude.length} block group(s) excluded, ${Object.keys(s.manual.must).length} with committed plantings.</p>` : ""}
    </section>

    <section>
      <h2>Method and assumptions</h2>
      <p>Each block group's achievable cooling follows a saturating curve, C<sub>max</sub>·(1 − e<sup>−x/${P.TAU}</sup>), where <i>x</i> is canopy added
      (capped at the ${pct(s.goal)} goal) and C<sub>max</sub> = ${P.COOL_FLOOR} + ${P.COOL_PER_HEAT} × (heat above the city mean), at most ${P.COOL_CEIL}°F. Cooling for a single block is shown as a range: one end is that curve, the other is the city's own cross-sectional slope (${slope ? (-slope / 10).toFixed(1) : "n/a"}°F cooler ground per 10 points of canopy across its block groups). Relief counts people × °F,
      multiplied by 1 + ${s.lambda.toFixed(1)} × vulnerability (poverty, age dependency, race, HOLC grade; poverty is down-weighted in likely student housing).
      Trees per 0.5-point canopy step come from each block's land area at ${P.CROWN_SQFT} sq ft of mature crown per tree. A priority queue buys the step with the most relief per tree until the budget runs out.
      Because each block's returns diminish, sorting all possible steps by relief per tree and filling the budget fractionally gives an exact upper bound, reported above.</p>
      <p>These coefficients are planning estimates drawn from published canopy-versus-surface-temperature research, not a microclimate simulation.
      The plan doesn't know which specific lots are plantable unless planting sites were supplied, and it doesn't include maintenance or tree survival.</p>
    </section>

    <section>
      <h2>Data</h2>
      <ul class="sources">${Object.entries(city.sources || { data: "Uploaded by the user" }).map(([k, t]) => `<li><b>${esc(k)}</b>: ${esc(t)}</li>`).join("")}
        ${city.scenes?.length ? `<li><b>heat scenes</b>: Landsat passes on ${city.scenes.map((x) => esc(x.date)).join(", ")} (clouds and shadows masked; per-block anomaly is the median across passes)</li>` : ""}</ul>
      ${v ? `<p><b>Independent check.</b> For Austin, Umbra's canopy and heat estimates were compared with American Forests' Tree Equity Score over ${v.matched} block groups:
        canopy r = ${v.canopy_pearson}, heat r = ${v.heat_pearson}. Umbra's satellite canopy reads about ${Math.round(100 * (v.canopy_mean_ours - v.canopy_mean_tes))} points higher on average, and its heat anomalies are a little
        flatter (spread ${v.heat_sd_ours}°F against ${v.heat_sd_tes}°F) because they are a median of several passes.</p>` : `<p>This city has not been checked against an independent canopy or heat source. Spot-check the top blocks on the ground before committing funds.</p>`}
    </section>
    <footer class="docfoot">Generated by Umbra from saved plan “${esc(p.name)}” (${esc(p.id)}). Figures are estimates for prioritization, not engineering design.</footer>
  </article>`;

  $("#print").onclick = () => window.print();
  $("#csv").onclick = () => download(`umbra-${p.cityId}-${p.budget}-trees.csv`, S.csv(city, s, r), "text/csv");
  if ($("#keep")) $("#keep").onclick = async () => { p.draft = false; p.name = p.name.replace(/ \(draft\)$/, ""); await store.put("plans", p); toast("Saved to your plans."); $("#keep").remove(); };
  document.title = `${p.name} · Umbra report`;
}
