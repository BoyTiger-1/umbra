import { cityIndex, loadCity } from "../data.js";
import { $, $$, fmt, pct, esc, svgMap, HEAT, heatT, loading, errorState } from "../ui.js";
import * as store from "../store.js";

export default async function home() {
  const view = $("#view");
  view.className = "view-page home";
  view.innerHTML = loading("Loading cities");
  let idx;
  try { idx = await cityIndex(); }
  catch (e) { view.innerHTML = errorState("Couldn't load the city list", `${e.message}. If you opened the file directly, serve the folder over http (see RUN.md).`, `<p><button class="btn primary" onclick="location.reload()">Try again</button></p>`); return; }
  const plans = await store.all("plans");
  const builtin = idx.filter((c) => !c.custom), mine = idx.filter((c) => c.custom);
  const people = builtin.reduce((a, c) => a + c.pop, 0);

  view.innerHTML = `
  <section class="hero">
    <div class="hero-copy">
      <p class="eyebrow">Heat-equity planning for urban forestry</p>
      <h1>Plant where heat<br><em>hurts most.</em></h1>
      <p class="lede">Every city has a tree budget, and it's never enough. Umbra tells you which blocks to plant first so the hottest,
        most vulnerable residents get the most cooling per tree. You also get a proof that the plan is close to the best one possible.</p>
      <div class="btnrow">
        <a class="btn primary big" href="#/city/austin?b=20000&l=2" id="sample">Open the Austin sample</a>
        <a class="btn big" href="#/import">Use your own data</a>
      </div>
      ${plans.length ? `<p class="resume">You have ${plans.length} saved plan${plans.length > 1 ? "s" : ""}. <a href="#/plans">Pick up where you left off</a>.</p>` : ""}
    </div>
    <dl class="hero-stats">
      <div><dt>Cities ready to plan</dt><dd class="mono">${builtin.length}</dd></div>
      <div><dt>Residents covered</dt><dd class="mono">${(people / 1e6).toFixed(1)}M</dd></div>
      <div><dt>Block groups</dt><dd class="mono">${fmt(builtin.reduce((a, c) => a + c.n, 0))}</dd></div>
      <div><dt>Keys or sign-ups needed</dt><dd class="mono">0</dd></div>
    </dl>
  </section>

  <section class="cities" aria-labelledby="h-cities">
    <h2 id="h-cities">Choose a city</h2>
    <p class="note">Each one is built from national open data: Census ACS, Landsat summer surface temperature, ESA WorldCover canopy and the 1930s HOLC maps.
      The same pipeline works for any US city.</p>
    <div class="grid">
      ${builtin.map((c) => `
      <a class="citycard" href="#/city/${esc(c.id)}" data-id="${esc(c.id)}">
        <div class="thumb" aria-hidden="true"><span class="spinner"></span></div>
        <div class="cc-body">
          <h3>${esc(c.city)}</h3>
          <dl>
            <div><dt>People</dt><dd class="mono">${(c.pop / 1e6).toFixed(2)}M</dd></div>
            <div><dt>Canopy</dt><dd class="mono">${pct(c.canopy)}</dd></div>
            <div><dt>Heat spread</dt><dd class="mono">${c.heat_spread}°F</dd></div>
          </dl>
          <p class="cc-note">${c.holc ? `${fmt(c.holc)} blocks on 1930s HOLC maps` : "No HOLC map"} · goal ${pct(c.goal)}</p>
        </div>
      </a>`).join("")}
      ${mine.map((c) => `<a class="citycard mine" href="#/city/${esc(c.id)}"><div class="thumb"></div><div class="cc-body"><h3>${esc(c.city)}</h3><p class="cc-note">Your upload · ${fmt(c.n)} zones · ${fmt(c.pop)} people</p></div></a>`).join("")}
      <a class="citycard add" href="#/import?tab=city"><div class="cc-body"><h3>Your city</h3><p class="cc-note">Upload block groups or any zones with population, canopy and surface temperature. It stays in your browser.</p><span class="plus" aria-hidden="true">+</span></div></a>
    </div>
  </section>

  <section class="how" aria-labelledby="h-how">
    <h2 id="h-how">How it works</h2>
    <ol>
      <li><b>Measure.</b> For every block group: how hot it runs in summer compared with the city average, how much tree canopy it has, and who lives there.</li>
      <li><b>Model.</b> Each block gets a cooling curve. The first trees on a hot, bare block do the most, and each extra tree there does a little less.</li>
      <li><b>Allocate.</b> A priority queue keeps buying the planting step with the most relief per tree. You can weight it toward the most vulnerable residents, add your own planting sites, or rule blocks out.</li>
      <li><b>Prove.</b> Because every curve is concave, Umbra can compute a hard upper bound on any plan. It shows how close it got, usually above 99.9%.</li>
    </ol>
  </section>

  <section class="trust">
    <div><h3>Checked against an independent source</h3><p>In Austin, Umbra's canopy and heat numbers line up with American Forests' Tree Equity Score
      at r = 0.94 and r = 0.91 across 598 block groups. <a href="#/method#validation">Details</a></p></div>
    <div><h3>Private by default</h3><p>Plans, uploads and settings stay in your browser's storage. Nothing is sent anywhere.</p></div>
    <div><h3>Made to be handed over</h3><p>Every plan exports as a ranked CSV with Census GEOIDs and as a printable council report.</p></div>
  </section>
  <footer class="sitefoot">Umbra · built for GenHacks 2026 · data credits on the <a href="#/method">method page</a></footer>`;

  // thumbnails load after the page is up
  for (const card of $$(".citycard[data-id]", view)) {
    loadCity(card.dataset.id).then((city) => {
      card.querySelector(".thumb").innerHTML = svgMap(city.features, (f) => HEAT(heatT(f.heat)), { w: 360, h: 220, pad: 8, sw: 0.15 });
    }).catch(() => { card.querySelector(".thumb").innerHTML = `<p class="note">Preview unavailable</p>`; });
  }
}
