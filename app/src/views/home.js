import { cityIndex, loadCity } from "../data.js";
import { $, $$, fmt, pct, esc, loading, errorState } from "../ui.js";
import { evaluate, empiricalSlope, fullBuildTrees, gapOf, PARAMS } from "../model.js";
import { createStage } from "../stage.js";
import * as store from "../store.js";

const BUDGET = 20000, LAMBDA = 2;
const f1 = (v) => v.toFixed(1);

export default async function home(ctx = {}) {
  const view = $("#view");
  view.className = "view-page home";
  view.innerHTML = loading("Loading Austin");
  let idx, city, hero;
  try {
    [idx, city, hero] = await Promise.all([cityIndex(), loadCity("austin"),
      fetch("data/hero.json").then((r) => { if (!r.ok) throw new Error(`hero data ${r.status}`); return r.json(); })]);
  } catch (e) {
    view.innerHTML = errorState("Couldn't load the data", `${e.message}. If you opened the file directly, serve the folder over http (see RUN.md).`, `<p><button class="btn primary" onclick="location.reload()">Try again</button></p>`);
    return;
  }
  const plans = await store.all("plans");
  const builtin = idx.filter((c) => !c.custom), mine = idx.filter((c) => c.custom);
  const people = builtin.reduce((a, c) => a + c.pop, 0);
  const F = city.features;
  const ev = evaluate(F, BUDGET, LAMBDA);
  const slope = empiricalSlope(F);
  const hi = city.byId.get(hero.bg), bg = F[hi];
  const ourTrees = ev.g.treesBG[hi];
  const funded = ev.g.blocksFunded;
  const sc = hero.scene;
  const clock = new Date(sc.datetime).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" });
  const hotBlocks = F.filter((f) => f.heat > 3).length;
  const gapTrees = Math.round(gapOf(bg) * bg.land_km2 * PARAMS.SQFT_PER_KM2 / PARAMS.CROWN_SQFT);
  const within = ev.optimality >= 0.99995 ? "0.01%" : `${(100 - ev.optimality * 100).toFixed(2)}%`;

  view.innerHTML = `
  <div class="story">
    <div class="hstage">
      <canvas id="stage" role="img" aria-label="Landsat 9 surface temperature in 30 metre pixels around one East Riverside block group in Austin, ${clock} on 18 July 2023."></canvas>
      <div class="ptip" id="ptip" hidden></div>
    </div>

    <section class="step s-hero" data-mode="block">
      <div class="copy">
        <h1>${Math.round(sc.block_mean_F)}°F at noon.</h1>
        <p class="lede">The ground in one East Riverside block, measured by Landsat 9 on 18 July 2023 at ${clock}.
          Austin averaged ${f1(sc.city_mean_F)}°F at that moment. ${fmt(bg.pop)} people live here, and trees shade ${pct(bg.canopy)} of it.</p>
        <p class="dim">Every square is a real 30 m satellite pixel; the small teal marks are existing tree cover. Click inside the outline to plant 40 trees.</p>
      <div class="instrument" aria-live="polite">
        <dl class="stats">
          <div><dt>Trees planted</dt><dd id="iTrees">0</dd></div>
          <div><dt>Tree canopy</dt><dd id="iCanopy">${pct(bg.canopy)}</dd></div>
          <div><dt>Ground cooler by</dt><dd class="cool" id="iCool">0.0°F</dd></div>
        </dl>
        <p class="note" id="iNote">A range, from two estimates: Umbra's cooling curve for this block, and Austin's own ${fmt(F.length)} block groups,
          where each 10 points of canopy goes with ${f1(-slope / 10)}°F cooler ground. The map shows the middle. <a href="#/method">Method</a></p>
        <div class="btns">
          <button class="btn" id="iPlant">Plant 40 trees</button>
          <button class="btn" id="iAll">Close the gap: ${fmt(gapTrees)}</button>
          <button class="btn quiet" id="iReset" hidden>Reset</button>
        </div>
      </div>
      </div>
    </section>

    <section class="step s-city" data-mode="city">
      <div class="copy">
        <h2>Austin has ${fmt(F.length)} block groups.</h2>
        <p class="lede">${fmt(hotBlocks)} of them run more than 3°F hotter than the city at midday. Closing every canopy gap would take
          ${fmt(Math.round(fullBuildTrees(F) / 1000) * 1000)} trees. A strong year of planting is a few tens of thousands.</p>
        <p class="dim">Brighter means hotter: each block's median midday surface temperature against the city, from four Landsat passes, 2023 to 2025. The white outline is the block you just planted.</p>
      </div>
    </section>

    <section class="step s-plan" data-mode="plan">
      <div class="copy">
        <h2>Where do ${fmt(BUDGET)} trees go?</h2>
        <p class="lede">Umbra puts each tree where it buys the most cooling for the people least able to escape the heat.
          That is ${f1(ev.lift)}× the relief of the better of the two usual ways, planting evenly or hottest-first, and provably within ${within} of the best possible plan.</p>
        <p class="dim">${fmt(funded)} blocks are funded, in teal. The East Riverside block gets ${fmt(ourTrees)} trees.</p>
        <p class="ctas"><a class="btn primary big" id="sample" href="#/city/austin?b=${BUDGET}&l=${LAMBDA}">Open this plan</a>
          <a class="btn big" href="#/block">How hot is my block?</a></p>
        ${plans.length ? `<p class="dim">You have ${plans.length} saved plan${plans.length > 1 ? "s" : ""}. <a href="#/plans">Pick up where you left off</a>.</p>` : ""}
      </div>
    </section>
  </div>

  <section class="band cities" aria-labelledby="h-cities">
    <div class="bandhead"><h2 id="h-cities">${["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"][builtin.length] || builtin.length} cities, ${(people / 1e6).toFixed(1)} million people.</h2>
      <p class="dim">National open data: Census ACS, Landsat surface temperature, ESA WorldCover canopy, the 1930s HOLC maps.
        The same pipeline runs for any US city, or upload your own zones.</p></div>
    <table class="citytable">
      <thead><tr><th scope="col">City</th><th scope="col" class="num">People</th><th scope="col" class="num">Block groups</th><th scope="col" class="num">Canopy</th>
        <th scope="col" class="num">Heat spread</th><th scope="col" class="num">HOLC-graded</th><th scope="col" class="num">Goal</th><th><span class="sr">Open</span></th></tr></thead>
      <tbody>
        ${builtin.map((c) => `<tr data-href="#/city/${esc(c.id)}">
          <th scope="row"><a href="#/city/${esc(c.id)}">${esc(c.city)}</a></th>
          <td class="num mono">${(c.pop / 1e6).toFixed(2)}M</td><td class="num mono">${fmt(c.n)}</td><td class="num mono">${pct(c.canopy)}</td>
          <td class="num mono">${c.heat_spread}°F</td><td class="num mono">${c.holc ? fmt(c.holc) : "none"}</td><td class="num mono">${pct(c.goal)}</td>
          <td class="go" aria-hidden="true">→</td></tr>`).join("")}
        ${mine.map((c) => `<tr data-href="#/city/${esc(c.id)}"><th scope="row"><a href="#/city/${esc(c.id)}">${esc(c.city)}</a></th>
          <td class="num mono">${fmt(c.pop)}</td><td class="num mono">${fmt(c.n)}</td><td colspan="4" class="dim">your upload, kept in this browser</td><td class="go" aria-hidden="true">→</td></tr>`).join("")}
        <tr data-href="#/import?tab=city"><th scope="row"><a href="#/import?tab=city">Your city</a></th>
          <td colspan="6" class="dim">Any zones with population, canopy and surface temperature. Nothing leaves your browser.</td><td class="go" aria-hidden="true">→</td></tr>
      </tbody>
    </table>
  </section>

  <section class="band how" aria-labelledby="h-how">
    <h2 id="h-how">How it decides.</h2>
    <ol class="four">
      <li><span class="mono dim">01</span><h3>Measure</h3><p class="dim">For every block group: midday surface heat against the city, tree canopy, and who lives there.</p></li>
      <li><span class="mono dim">02</span><h3>Model</h3><p class="dim">A cooling curve per block. The first trees on a hot, bare block do the most; each extra tree does a little less.</p></li>
      <li><span class="mono dim">03</span><h3>Allocate</h3><p class="dim">A priority queue buys the planting step with the most relief per tree, weighted toward vulnerable residents if you choose.</p></li>
      <li><span class="mono dim">04</span><h3>Prove</h3><p class="dim">Every curve is concave, so Umbra can compute a hard upper bound on any plan and show how close it came.</p></li>
    </ol>
  </section>

  <section class="band trust">
    <p><b>Checked.</b> <span class="dim">In Austin, Umbra's canopy and heat agree with American Forests' Tree Equity Score at r = 0.94 and 0.91 across 598 block groups.
      Ours reads about 5 points more canopy and a flatter heat range. <a href="#/method#validation">Details</a></span></p>
    <p><b>Private.</b> <span class="dim">Plans, uploads and settings stay in your browser.</span></p>
    <p><b>Ready to hand over.</b> <span class="dim">Every plan exports as a ranked CSV with Census GEOIDs and a printable council report.</span></p>
  </section>
  <footer class="sitefoot"><span>Umbra</span><span class="dim">Built for GenHacks 2026. Landsat (USGS), ESA WorldCover (CC BY 4.0), Census ACS and TIGER,
    Mapping Inequality (CC BY-NC-SA 4.0), OpenStreetMap (ODbL). <a href="#/method">Credits and method</a></span></footer>`;

  const tip = $("#ptip");
  const st = createStage($("#stage"), hero, city, { trees: ev.g.treesBG, slope }, {
    onChange(c) {
      $("#iTrees").textContent = fmt(c.trees);
      $("#iCanopy").textContent = c.trees ? `${pct(bg.canopy)} → ${(c.canopy * 100).toFixed(1)}%` : pct(bg.canopy);
      $("#iCool").textContent = c.trees ? `${f1(c.lo)} to ${f1(c.hi)}°F` : "0.0°F";
      $("#iReset").hidden = !c.trees;
      $("#iPlant").disabled = $("#iAll").disabled = c.trees >= c.max;
    },
  });
  st.onHover = (h) => {
    if (!h) { tip.hidden = true; return; }
    tip.hidden = false;
    tip.style.transform = `translate(${Math.round(h.sx + 16)}px, ${Math.round(h.sy + 16)}px)`;
    tip.innerHTML = `<b class="mono">${f1(h.t)}°F</b><span>${h.cooled ? `modelled; measured ${f1(h.raw)}°F` : h.inside ? "measured, inside the block" : "measured"}</span>`;
  };
  st.onMiss = () => { const n = $("#iNote"); n.classList.remove("flash"); void n.offsetWidth; n.classList.add("flash"); };
  $("#iPlant").onclick = () => st.plantHottest(40);
  $("#iAll").onclick = () => st.plantAll();
  $("#iReset").onclick = () => st.reset();

  const io = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) { st.setMode(e.target.dataset.mode); view.dataset.scene = e.target.dataset.mode; }
  }, { rootMargin: "-45% 0px -45% 0px" });
  $$(".step", view).forEach((s) => io.observe(s));
  $$(".citytable tr[data-href]", view).forEach((tr) => tr.addEventListener("click", (e) => { if (!e.target.closest("a")) location.hash = tr.dataset.href; }));
  ctx.onLeave?.(() => { io.disconnect(); st.destroy(); });
}
