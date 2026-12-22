import { cityIndex, loadCity } from "../data.js";
import { DEFAULTS, empiricalSlope } from "../model.js";
import { $, $$, fmt, pct, esc, anomColor } from "../ui.js";

export default async function method() {
  const view = $("#view");
  view.className = "view-page prose";
  const idx = await cityIndex().catch(() => []);
  const v = await loadCity("austin").then((c) => c.validation).catch(() => null);
  const sl = await Promise.all(idx.filter((c) => !c.custom).map((c) => loadCity(c.id).then((d) => [c.city, empiricalSlope(d.features), d.features, c.id]).catch(() => null)));
  const slopes = sl.filter((x) => x && x[1] != null).map(([n, b]) => `${esc(n)} ${(-b / 10).toFixed(1)}°F`).join(", ") ;
  const slopesTxt = slopes ? `Per 10 points of canopy, ground is cooler by: ${slopes}.` : "";
  view.innerHTML = `
  <div class="pagehead"><h1>How Umbra decides</h1>
    <p class="lede">Umbra answers one planning question: with only so many trees, which blocks should get them so that people who are hot and vulnerable get the most cooling?</p></div>
  <figure class="m-fig">
    <div class="m-tabs" role="tablist">${sl.filter(Boolean).map(([n, , , id], k) => `<button role="tab" class="${k ? "" : "on"}" data-k="${k}">${esc(n.split(",")[0])}</button>`).join("")}</div>
    <div id="scatter"></div>
    <figcaption>Every dot is a block group: its tree canopy against how much hotter or cooler its ground runs than the city at midday.
      The line is the least-squares slope, which is one end of every cooling range Umbra shows. Shady blocks run cooler, but they also tend to have less pavement, so the slope is a pattern, not a measured effect of planting.</figcaption>
  </figure>

  <section><h2>1 · What we measure, per block group</h2>
    <dl class="defs">
      <dt>Who lives there</dt><dd>Population, share below the poverty line, share under 18 and over 65, and share who are people of color, from the Census Bureau's ACS 2023 5-year summary files (tables B01003, B01001, B03002, C17002).</dd>
      <dt>How hot it gets</dt><dd>Landsat 8 and 9 Collection 2 surface temperature (band ST_B10) from clear summer passes in 2022–2025. Clouds, shadows, snow and water are masked with the QA_PIXEL band. Each block's mean is compared with the city mean for that pass, and the median across passes becomes its <i>heat anomaly</i> in °F.</dd>
      <dt>How much shade it has</dt><dd>The share of land classed as tree cover in ESA WorldCover 2021 (10 m).</dd>
      <dt>Redlining history</dt><dd>The HOLC grade covering at least 30% of the block, from the University of Richmond's Mapping Inequality.</dd>
      <dt>Boundaries and names</dt><dd>Census TIGERweb block groups (at least half inside the city limit) and OpenStreetMap neighborhood names.</dd>
    </dl>
    <p>Every raster is read straight from cloud-optimized GeoTIFFs on Microsoft Planetary Computer, for the city's bounding box only. No accounts or API keys are needed, so the same pipeline (<code>pipeline/national.py</code>) works for any US city.</p></section>

  <section id="validation"><h2>2 · Does it match an independent source?</h2>
    ${v ? `<p>American Forests' Tree Equity Score publishes its own canopy and heat figures for Austin, built from different inputs (high-resolution canopy and its own Landsat processing). Matching the two datasets by block group:</p>
    <table class="tbl"><thead><tr><th></th><th>Pearson r</th><th>Spearman ρ</th><th>Mean / spread</th></tr></thead><tbody>
      <tr><th scope="row">Tree canopy</th><td class="mono">${v.canopy_pearson}</td><td class="mono">${v.canopy_spearman}</td><td>Umbra ${pct(v.canopy_mean_ours)} vs TES ${pct(v.canopy_mean_tes)}</td></tr>
      <tr><th scope="row">Heat anomaly</th><td class="mono">${v.heat_pearson}</td><td class="mono">${v.heat_spearman}</td><td>spread ${v.heat_sd_ours}°F vs ${v.heat_sd_tes}°F</td></tr>
    </tbody></table>
    <p>That's ${v.matched} of ${v.tes_blocks} block groups matched. The rankings agree closely, and the ranking is what drives the allocation. Two differences are worth knowing.
      WorldCover counts a 10 m pixel as "tree" when most of it is canopy, so Umbra's canopy reads about ${Math.round(100 * (v.canopy_mean_ours - v.canopy_mean_tes))} points higher on average.
      And Umbra's heat anomalies are a little flatter because they're a median over several passes. Other cities haven't been cross-checked yet, so the report says that.</p>` : `<p>Validation data not available.</p>`}
  </section>

  <section><h2>3 · The cooling model</h2>
    <p>Adding canopy <i>x</i> to a block cools it by <span class="mono">C<sub>max</sub> · (1 − e<sup>−x/${DEFAULTS.TAU}</sup>)</span>, with <i>x</i> capped at the canopy goal.
      Hot, bare blocks have the most heat to shed, so <span class="mono">C<sub>max</sub> = ${DEFAULTS.COOL_FLOOR} + ${DEFAULTS.COOL_PER_HEAT} × max(heat anomaly, 0)</span>, at most ${DEFAULTS.COOL_CEIL}°F.
      The curve is concave: the first trees on a bare block do the most.</p>
    <p>Relief is people × °F, multiplied by <span class="mono">1 + λ·v</span>. The vulnerability <i>v</i> is 0.45·poverty + 0.30·age dependency + 0.25·people of color, plus 0.15 for HOLC D and 0.07 for HOLC C.
      Blocks that look like student housing (at least half "in poverty" but under 5% children and under 5% seniors) count poverty at a quarter, because the ACS counts off-campus students on little income as poor.</p>
    <p>One step adds 0.5 points of canopy, and its cost in trees comes from land area at ${DEFAULTS.CROWN_SQFT} sq ft of mature crown per tree. All of these are named constants you can change on the <a href="#/settings">settings</a> page.</p></section>

  <section id="range"><h2>3b · Why cooling is shown as a range</h2>
    <p>The curve above is a planning model, not a measurement of what a new tree will do. So wherever Umbra shows a temperature drop for one block
      (the landing page, the block card, the ranked list, the report) it shows two numbers. One is the curve. The other comes from the city's own data:
      a least-squares fit of each block group's surface heat on its canopy. ${slopesTxt}</p>
    <p>That fit is cross-sectional. Shady blocks also tend to have less pavement and more irrigated yards, so it is not a causal estimate either, and it
      ignores the extra relief Umbra expects on very hot, bare blocks. Treat the two as brackets on a plausible answer. The allocation itself uses the curve;
      the range is there so nobody mistakes a model output for a promise.</p>
    <p>The pixels on the landing page are Landsat 9 Collection 2 Level 2 surface temperature (band ST_B10, scene LC09_L2SP_027039_20230718_02_T1, 30 m),
      with cloud and water pixels removed, and ESA WorldCover 2021 tree cells at 10 m. When you plant there, the block's pixels shift by the middle of the range and are labelled as modelled.</p></section>

  <section id="years"><h2>3c · Planting over several years</h2>
    <p>A plan is a priority order, so a multi-year programme plants it front to back: year 1 gets the first slice, and so on. New trees start as saplings.
      Umbra assumes a crown grows roughly linearly to full size over 15 to 25 years (a planning assumption for a mid-size shade tree) and never counts for less than 5% of it.
      Each year some trees die: a meta-analysis of street-tree studies found annual survival of 94.9% to 96.5% (Roman and Scatena, 2011, <i>Urban Forestry &amp; Urban Greening</i> 10:269-274).
      The low case pairs slow growth, low survival and the low end of the cooling range; the high case pairs the opposite ends. With "Replant trees that die" on, every lost tree is replaced the next year as a sapling, and the extra trees are counted.</p>
    <p>The practical lesson is in the chart: a tree budget buys most of its cooling a decade or more after planting, and without replacement a programme loses a large share of its trees by year 20. Watering and replacement budgets matter as much as the planting count.</p></section>

  <section><h2>4 · The allocation, and the proof</h2>
    <p>A binary max-heap holds each block's next step, keyed by relief per tree. Umbra keeps buying the top step until the budget runs out. Your limits are honoured throughout: excluded blocks get nothing, caps stop a block at its site capacity, and commitments are funded first.</p>
    <p>Because every block's returns only fall, sorting every possible step in the city by relief per tree and filling the remaining budget fractionally solves the relaxed problem exactly. No real plan can beat that number. "Of the proven optimum" is the plan's relief divided by that bound.</p>
    <p>The comparisons use the same budget and limits: <i>same % everywhere</i> closes every block's gap by an equal share; <i>hottest blocks first</i> fills the hottest blocks until money runs out.</p></section>

  <section><h2>5 · Limits</h2>
    <p>This is a prioritization tool, not a microclimate simulation. Without a planting-site file it doesn't know which lots can take a tree. It ignores maintenance, watering and survival, and it uses daytime surface temperature, which isn't the same as the air temperature people feel. Treat the output as a ranked shortlist for a forestry team to check on the ground.</p></section>

  <section><h2>Cities and data credits</h2>
    <table class="tbl"><thead><tr><th>City</th><th>Block groups</th><th>People</th><th>Landsat passes</th><th>Canopy goal</th></tr></thead><tbody>
    ${idx.filter((c) => !c.custom).map((c) => `<tr><td>${esc(c.city)}</td><td class="mono">${fmt(c.n)}</td><td class="mono">${fmt(c.pop)}</td><td class="mono">${c.scenes.join(", ")}</td><td>${pct(c.goal)}<span class="sub">${esc(c.goal_note)}</span></td></tr>`).join("")}
    </tbody></table>
    <p class="note">US Census Bureau (ACS, TIGERweb) and USGS Landsat: public domain. ESA WorldCover: CC BY 4.0. Mapping Inequality, University of Richmond Digital Scholarship Lab: CC BY-NC-SA 4.0.
      Neighborhood names © OpenStreetMap contributors, ODbL. Validation reference: American Forests Tree Equity Score, fetched at build time and not redistributed. Map library: Leaflet (BSD-2).</p></section>`;
  if (location.hash.includes("#validation")) setTimeout(() => document.getElementById("validation")?.scrollIntoView(), 50);
  const draw = (k) => {
    const [, b, F] = sl.filter(Boolean)[k];
    const W = 1100, H = 430, P = { l: 56, r: 60, t: 16, b: 40 };
    const X = (c) => P.l + (W - P.l - P.r) * Math.min(1, c / 0.8), Y = (h) => P.t + (H - P.t - P.b) * (1 - (Math.max(-15, Math.min(15, h)) + 15) / 30);
    const mx = F.reduce((a, f) => a + f.canopy, 0) / F.length, my = F.reduce((a, f) => a + f.heat, 0) / F.length;
    const y0 = my - b * mx;
    $("#scatter").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Canopy against heat for every block group">
      ${[-10, -5, 0, 5, 10].map((h) => `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(h)}" y2="${Y(h)}" class="gl"/><text x="${P.l - 8}" y="${Y(h) + 4}" text-anchor="end">${h > 0 ? "+" : ""}${h}°F</text>`).join("")}
      ${[0, 0.2, 0.4, 0.6, 0.8].map((c) => `<text x="${X(c)}" y="${H - 12}" text-anchor="middle">${c * 100}% canopy</text>`).join("")}
      ${F.map((f) => `<rect x="${(X(f.canopy) - 3).toFixed(1)}" y="${(Y(f.heat) - 3).toFixed(1)}" width="6" height="6" fill="${anomColor(f.heat)}"/>`).join("")}
      <line x1="${X(0)}" y1="${Y(y0)}" x2="${X(0.8)}" y2="${Y(y0 + b * 0.8)}" class="fit"/>
      <text x="${W - P.r}" y="${P.t + 14}" text-anchor="end" class="fitlab">Line: ${(-b / 10).toFixed(1)}°F cooler per 10 points of canopy</text></svg>`;
  };
  if (sl.some(Boolean)) {
    draw(0);
    $$(".m-tabs button").forEach((bt) => (bt.onclick = () => { $$(".m-tabs button").forEach((x) => x.classList.toggle("on", x === bt)); draw(+bt.dataset.k); }));
  }
}
