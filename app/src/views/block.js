/* "Your block": a resident's view. Find your block group by address, location or
   a click, see how hot it runs and what trees would do, then take away a letter
   to your council member with every number sourced. */
import * as M from "../model.js";
import { withParams } from "../scenario.js";
import { cityIndex, loadCity, label } from "../data.js";
import { locator } from "../importer.js";
import { $, $$, fmt, pct, esc, money, svgMap, anomColor, toast, download, copy, loading, errorState } from "../ui.js";
import { go, setQuery } from "../router.js";

const PLAN_BUDGET = 20000, PLAN_LAMBDA = 2;
const f1 = (v) => v.toFixed(1);
const signed = (h) => `${h >= 0 ? "+" : "−"}${f1(Math.abs(h))}°F`;

export default async function block({ params, q, onLeave }) {
  const view = $("#view");
  view.className = "view-page blockpage";
  view.innerHTML = loading("Loading cities");
  let idx;
  try { idx = (await cityIndex()).filter((c) => !c.custom); }
  catch (e) { view.innerHTML = errorState("Couldn't load the city list", e.message); return; }
  const cid = params[0] && idx.some((c) => c.id === params[0]) ? params[0] : (localStorage.getItem("umbra.myCity") || "austin");
  let city;
  try { city = await loadCity(cid); } catch (e) { view.innerHTML = errorState("Couldn't load this city", e.message); return; }
  localStorage.setItem("umbra.myCity", cid);
  const F = city.features, find = locator(F), name = city.meta.city, short = name.split(",")[0];
  const slope = city.slope ??= M.empiricalSlope(F);
  const goal = city.meta.goal ?? 0.4;
  // the city plan, and the order in which a full build would reach every block
  const { g, reach } = withParams({ GOAL: goal }, () => {
    const g = M.chooseGreedy(F, PLAN_BUDGET, PLAN_LAMBDA);
    const all = M.chooseGreedy(F, M.fullBuildTrees(F), PLAN_LAMBDA);
    const reach = new Map(); let cum = 0;
    for (const i of all.log) { if (!reach.has(i)) reach.set(i, cum + M.treesPerStep(F[i])); cum += M.treesPerStep(F[i]); }
    return { g, reach };
  });
  const ranked = g.treesBG.map((t, i) => [i, t]).filter((x) => x[1] > 0)
    .sort((a, b) => b[1] * g.perBG[b[0]] * F[b[0]].pop * M.weightOf(F[b[0]], PLAN_LAMBDA) - a[1] * g.perBG[a[0]] * F[a[0]].pop * M.weightOf(F[a[0]], PLAN_LAMBDA));
  const sortedHeat = F.map((f) => f.heat).sort((a, b) => a - b);
  const holcMean = (gr) => { const h = F.filter((f) => f.holc === gr).map((f) => f.heat); return h.length ? h.reduce((a, b) => a + b, 0) / h.length : null; };

  view.innerHTML = `
  <div class="bp-grid">
    <div class="bp-map" id="bpMap" aria-label="Map of ${esc(name)} block groups by midday surface heat. Click one to choose it."></div>
    <div class="bp-side">
      <h1 class="bp-title">How hot is your block?</h1>
      <form class="bp-find" id="findForm" role="search">
        <label class="sr" for="addr">Street address</label>
        <input id="addr" type="text" placeholder="Street address in ${esc(name.split(",")[0])}" autocomplete="street-address">
        <button class="btn primary" type="submit">Find</button>
      </form>
      <div class="bp-alt">
        <select id="bpCity" aria-label="City">${idx.map((c) => `<option value="${esc(c.id)}" ${c.id === cid ? "selected" : ""}>${esc(c.city)}</option>`).join("")}</select>
        <button class="btn quiet" id="geo" type="button">Use my location</button>
        <span class="dim">or click the map</span>
      </div>
      <p class="bp-privacy dim">Address search goes to OpenStreetMap's Nominatim service. Your location, if you share it, stays in this browser.</p>
      <div id="result" aria-live="polite">
        <div class="bp-start"><p class="bp-lede">${esc(short)}'s midday ground temperature varies by ${city.meta.heat_spread}°F from its coolest block group to its hottest.
          Find yours, or start with one of the five hottest:</p>
          <ol class="bp-quick">${F.map((f, i) => [i, f.heat]).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([i]) =>
            `<li><button type="button" data-i="${i}"><span>${esc(label(F[i]))}</span><b class="mono">${signed(F[i].heat)}</b></button></li>`).join("")}</ol></div>
      </div>
    </div>
  </div>
  <section class="bp-letter" id="letterSec" hidden>
    <div class="bp-letter-head"><h2>Write to your council member</h2>
      <p class="dim">Every number below comes from the data above. Edit anything, then copy, download or print it.</p></div>
    <textarea id="letter" spellcheck="true" aria-label="Letter text"></textarea>
    <div class="btnrow"><button class="btn primary" id="lCopy">Copy letter</button><button class="btn" id="lDown">Download .txt</button>
      <button class="btn" id="lPrint">Print</button><button class="btn" id="lShare">Copy link to this block</button></div>
  </section>`;

  // map
  const W = 760, H = 640;
  $("#bpMap").innerHTML = svgMap(F, (f) => anomColor(f.heat), { w: W, h: H, pad: 8, sw: 0, pixel: 6 });
  const paths = $$("#bpMap path");
  paths.forEach((p, i) => { p.dataset.i = i; p.setAttribute("tabindex", "-1"); });
  let sel = -1;
  $("#bpMap svg").addEventListener("click", (e) => { const i = e.target.dataset?.i; if (i != null) pick(+i, "map"); });
  $("#bpMap svg").addEventListener("mousemove", (e) => {
    const i = e.target.dataset?.i; const tip = $("#bpTip") || Object.assign(document.createElement("div"), { id: "bpTip", className: "ptip" });
    if (!tip.parentNode) $("#bpMap").append(tip);
    if (i == null) { tip.hidden = true; return; }
    const r = $("#bpMap").getBoundingClientRect(); tip.hidden = false;
    tip.style.transform = `translate(${e.clientX - r.left + 14}px, ${e.clientY - r.top + 14}px)`;
    tip.innerHTML = `<b class="mono">${signed(F[i].heat)}</b><span>${esc(label(F[i]))}</span>`;
  });
  $("#bpMap svg").addEventListener("mouseleave", () => { const t = $("#bpTip"); if (t) t.hidden = true; });

  $$(".bp-quick button").forEach((b) => (b.onclick = () => pick(+b.dataset.i, "list")));
  $("#bpCity").onchange = (e) => go(`/block/${e.target.value}`);
  $("#findForm").onsubmit = async (e) => {
    e.preventDefault();
    const qv = $("#addr").value.trim(); if (!qv) return;
    const btn = e.submitter; btn.disabled = true; btn.textContent = "Finding…";
    try {
      const [x0, y0, x1, y1] = city.features.reduce((b, f) => { const c = f.c; return [Math.min(b[0], c[0]), Math.min(b[1], c[1]), Math.max(b[2], c[0]), Math.max(b[3], c[1])]; }, [180, 90, -180, -90]);
      const u = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=us&viewbox=${x0 - 0.05},${y1 + 0.05},${x1 + 0.05},${y0 - 0.05}&bounded=1&q=${encodeURIComponent(qv)}`;
      const res = await fetch(u, { headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error(`search service answered ${res.status}`);
      const hits = await res.json();
      if (!hits.length) { status(`No match for “${esc(qv)}” inside ${esc(name)}. Try adding a house number, or click your block on the map.`); return; }
      locate(+hits[0].lon, +hits[0].lat, hits[0].display_name);
    } catch (err) { status(`Address search isn't reachable right now (${esc(err.message)}). Click your block on the map instead.`); }
    finally { btn.disabled = false; btn.textContent = "Find"; }
  };
  $("#geo").onclick = () => {
    if (!navigator.geolocation) { status("This browser can't share a location. Type an address or click the map."); return; }
    navigator.geolocation.getCurrentPosition((p) => locate(p.coords.longitude, p.coords.latitude, "your location"),
      () => status("Location wasn't shared. Type an address or click the map."), { timeout: 10000 });
  };
  function status(html) { $("#result").innerHTML = `<p class="bp-status">${html}</p>`; }
  function locate(x, y, what) {
    const i = find(x, y);
    if (i < 0) { status(`${esc(what)} is outside the ${fmt(F.length)} block groups Umbra has for ${esc(name)}. If it's in another city, pick it above.`); return; }
    pick(i, "search");
  }

  function pick(i, how) {
    if (sel >= 0) paths[sel].classList.remove("me");
    sel = i; paths[i].classList.add("me"); paths[i].parentNode.append(paths[i]);
    const bb = paths[i].getBBox(), svg = $("#bpMap svg");
    svg.querySelector(".ring")?.remove();
    svg.insertAdjacentHTML("beforeend", `<circle class="ring" cx="${bb.x + bb.width / 2}" cy="${bb.y + bb.height / 2}" r="${Math.max(16, Math.max(bb.width, bb.height) / 2 + 10)}"/>`);
    setQuery({}, `/block/${cid}/${F[i].id}`);
    render(i);
    if (how !== "url" && matchMedia("(max-width: 900px)").matches) $("#result").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function render(i) {
    const bg = F[i];
    const hotter = sortedHeat.filter((h) => h < bg.heat).length / F.length;
    const gap = Math.max(0, goal - bg.canopy);
    const gapTrees = Math.round(gap * bg.land_km2 * M.PARAMS.SQFT_PER_KM2 / M.PARAMS.CROWN_SQFT);
    const [lo, hi] = M.coolingRange(bg, gap, slope);
    const rank = ranked.findIndex(([k]) => k === i), trees = g.treesBG[i];
    const need = reach.get(i);
    const hA = holcMean("A"), hD = holcMean("D");
    const strip = 120, mk = Math.round(hotter * (strip - 1));
    const bars = Array.from({ length: strip }, (_, k) => sortedHeat[Math.floor((k / strip) * sortedHeat.length)]);
    $("#result").innerHTML = `
      <p class="bp-where">${esc(label(bg))} · block group ${esc(bg.id)}</p>
      <p class="bp-big mono">${signed(bg.heat)}</p>
      <p class="bp-lede">At midday in summer, the ground here runs ${f1(Math.abs(bg.heat))}°F ${bg.heat >= 0 ? "hotter" : "cooler"} than the ${esc(short)} average.
        That's hotter than ${fmt(Math.round(hotter * F.length))} of the city's ${fmt(F.length)} block groups.</p>
      <div class="bp-strip" role="img" aria-label="All ${fmt(F.length)} block groups sorted from coolest to hottest; yours is marked">
        ${bars.map((h, k) => `<i style="background:${anomColor(h)}${k === mk ? ";outline:2px solid #f2ebe3;z-index:1" : ""}"></i>`).join("")}</div>
      <div class="bp-strip-ends"><span>coolest block</span><span>hottest</span></div>
      <dl class="bp-facts">
        <div><dt>Tree canopy</dt><dd class="mono">${pct(bg.canopy)}</dd><dd class="dim">city ${pct(city.meta.canopy)}, goal ${pct(goal)}</dd></div>
        <div><dt>People</dt><dd class="mono">${fmt(bg.pop)}</dd><dd class="dim">${pct(bg.pov)} in poverty</dd></div>
        <div><dt>Trees to reach ${pct(goal)}</dt><dd class="mono">${fmt(gapTrees)}</dd><dd class="dim">${gapTrees ? `about ${money(gapTrees * M.PARAMS.COST_PER_TREE)}` : "already there"}</dd></div>
        <div><dt>Ground cooler by</dt><dd class="mono cool">${gapTrees ? `${f1(lo)}-${f1(hi)}°F` : "—"}</dd><dd class="dim">once those trees are grown; a range, see <a href="#/method#range">why</a></dd></div>
      </dl>
      <p class="bp-plan">${trees > 0
        ? `In Umbra's equity-weighted plan for ${fmt(PLAN_BUDGET)} trees across ${esc(name)}, this block ranks <b>#${rank + 1}</b> and gets <b>${fmt(trees)}</b> trees.`
        : gapTrees ? `A ${fmt(PLAN_BUDGET)}-tree plan doesn't reach this block. Following the same priority order, the city would get here after planting about <b>${fmt(Math.round((need || 0) / 1000) * 1000)}</b> trees.`
        : `This block already meets the ${pct(goal)} canopy goal, so a plan sends its trees elsewhere.`}
        ${bg.holc ? ` It was graded <b>${bg.holc}</b> on the 1930s federal redlining map${hA != null && hD != null ? `; in ${esc(name)}, D blocks run ${f1(hD - hA)}°F hotter than A blocks today` : ""}.` : ""}
        <a href="#/city/${cid}?b=${PLAN_BUDGET}&l=${PLAN_LAMBDA}">See the city plan</a></p>`;
    $("#letterSec").hidden = false;
    $("#letter").value = letter(bg, { hotter, gap, gapTrees, lo, hi, rank, trees, need, hA, hD });
  }

  function letter(bg, d) {
    const scenes = (city.scenes || []).map((s) => s.date.slice(0, 4));
    const yrs = scenes.length ? `${Math.min(...scenes)}-${Math.max(...scenes)}` : "recent summers";
    return `Dear Council Member ____,

I live in ${label(bg)} in ${name} (Census block group ${bg.id}). I'm writing about summer heat on my block.

Satellite measurements from Landsat 8 and 9 (summers ${yrs}) show the ground here runs ${f1(Math.abs(bg.heat))}°F ${bg.heat >= 0 ? "hotter" : "cooler"} than the city average at midday, hotter than ${fmt(Math.round(d.hotter * F.length))} of ${short}'s ${fmt(F.length)} block groups. Trees shade ${pct(bg.canopy)} of it (ESA WorldCover), against ${pct(city.meta.canopy)} across the city. ${fmt(bg.pop)} people live here (Census ACS 2023).

${d.gapTrees ? `Reaching a ${pct(goal)} canopy goal here would take about ${fmt(d.gapTrees)} trees, roughly ${money(d.gapTrees * M.PARAMS.COST_PER_TREE)} at $${M.PARAMS.COST_PER_TREE} per tree planted and established. Once grown, they would make the ground an estimated ${f1(d.lo)} to ${f1(d.hi)}°F cooler. That range comes from two methods and neither is a guarantee.` : `My block already meets a ${pct(goal)} canopy goal; please keep its trees maintained.`}
${d.trees > 0 ? `\nIn an equity-weighted plan for ${fmt(PLAN_BUDGET)} new trees across ${name}, my block ranks #${d.rank + 1} and would receive ${fmt(d.trees)} trees.` : d.gapTrees ? `\nAt typical planting levels, a citywide plan ordered by need would not reach my block until about ${fmt(Math.round((d.need || 0) / 1000) * 1000)} trees had been planted.` : ""}${bg.holc ? `\nMy block was graded ${bg.holc} on the 1930s federal redlining map. In ${name}, blocks graded D run ${d.hA != null && d.hD != null ? f1(d.hD - d.hA) + "°F" : "measurably"} hotter than blocks graded A today.` : ""}

I'm asking you to include block group ${bg.id} in the next street-tree planting season, and to fund watering and replacement for the first years so the trees survive.

Thank you,
____
____ (address)

Sources: USGS Landsat 8/9 Collection 2 surface temperature; ESA WorldCover 2021; U.S. Census ACS 2023 5-year estimates and TIGER block groups${bg.holc ? "; Mapping Inequality (University of Richmond)" : ""}. Analysis: Umbra, ${location.origin}${location.pathname}#/block/${cid}/${bg.id}`;
  }

  $("#lCopy").onclick = () => copy($("#letter").value).then(() => toast("Letter copied"));
  $("#lDown").onclick = () => { download(`letter-${cid}-${F[sel]?.id || "block"}.txt`, $("#letter").value); };
  $("#lPrint").onclick = () => { document.body.classList.add("print-letter"); window.print(); setTimeout(() => document.body.classList.remove("print-letter"), 500); };
  $("#lShare").onclick = () => copy(location.href).then(() => toast("Link copied"));

  const want = params[1] && city.byId.get(params[1]);
  if (want != null) pick(want, "url");
  onLeave?.(() => {});
}
