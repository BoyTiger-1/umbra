import * as M from "../model.js";
import * as S from "../scenario.js";
import * as store from "../store.js";
import { loadCity, cityIndex, label } from "../data.js";
import { setQuery, go, href } from "../router.js";
import { scheduleSVG, scheduleText } from "../schedule.js";
import { $, $$, fmt, pct, signF, esc, money, anomColor, HEAT, SEQ, VULN, SHADE, HOLC, heatT, gradientCSS, planFill, toast, download, copy, loading, errorState } from "../ui.js";

const toTrees = (v) => { const t = S.BUDGET_MIN * Math.pow(S.BUDGET_MAX / S.BUDGET_MIN, v / 1000); const s = t < 10000 ? 100 : t < 100000 ? 500 : 5000; return Math.max(S.BUDGET_MIN, Math.round(t / s) * s); };
const fromTrees = (t) => Math.round((1000 * Math.log(t / S.BUDGET_MIN)) / Math.log(S.BUDGET_MAX / S.BUDGET_MIN));

export default async function workspace({ params, q, onLeave }) {
  const view = $("#view");
  view.className = "view-ws";
  view.innerHTML = loading("Loading city data");
  let city, index;
  try { [city, index] = await Promise.all([loadCity(params[0]), cityIndex()]); }
  catch (e) {
    view.className = "view-page";
    view.innerHTML = errorState("Couldn't open this city", e.message, `<p><a class="btn primary" href="#/">Choose a city</a></p>`);
    return;
  }
  const F = city.features;

  // scenario: a saved plan in ?plan=, else the URL query
  let plan = null, s;
  if (q.get("plan")) {
    plan = await store.get("plans", q.get("plan"));
    if (plan && plan.cityId === city.id) { s = S.scenarioFromPlan(plan); if (plan.params) M.setParams({ ...plan.params }); }
    else plan = null;
  }
  if (!s) s = S.fromQuery(q, city);
  await S.resolveSites(s);
  if (s.siteSetId && !s.siteSet) { toast("That planting-site file isn't saved in this browser, so it was left out.", "warn"); s.siteSetId = null; }

  const st = { layer: q.get("layer") || "plan", sel: null, playing: false, r: null };
  const meta = city.meta || {};
  const v = city.validation;

  view.innerHTML = `
  <div class="ws">
  <aside class="rail" id="rail" aria-label="Plan controls">
    <div class="cityhead">
      <label class="citypick"><span class="sr">City</span>
        <select id="cityPick">${index.map((c) => `<option value="${esc(c.id)}" ${c.id === city.id ? "selected" : ""}>${esc(c.city)}${c.custom ? " (yours)" : ""}</option>`).join("")}</select>
      </label>
      <p class="kicker">${fmt(F.length)} block groups · ${fmt(F.reduce((a, f) => a + f.pop, 0))} people${meta.scenes?.length ? ` · heat from ${meta.scenes.length} Landsat pass${meta.scenes.length > 1 ? "es" : ""}` : ""}</p>
      ${v ? `<a class="badge ok" href="#/method#validation" title="Checked against American Forests' Tree Equity Score">Cross-checked: canopy r = ${v.canopy_pearson.toFixed(2)}, heat r = ${v.heat_pearson.toFixed(2)}</a>` : ""}
      ${city.custom ? `<span class="badge">Your uploaded data</span>` : ""}
      ${plan ? `<p class="planname">Plan: <b>${esc(plan.name)}</b></p>` : ""}
    </div>
    <div id="siteChip"></div>

    <section class="controls">
      <label class="ctl" id="tourBudget">
        <span class="ctl-h">Planting budget <span><b class="mono" id="budgetOut"></b> trees</span></span>
        <input type="range" id="budget" min="0" max="1000" aria-label="Planting budget in trees">
        <span class="ticks mono"><i>500</i><i>5k</i><i>50k</i><i>500k</i></span>
        <span class="sub" id="moneyOut"></span>
      </label>
      <label class="ctl">
        <span class="ctl-h">Equity weight <b class="mono" id="lamOut"></b></span>
        <input type="range" id="lambda" min="0" max="40" aria-label="Equity weight">
        <span class="ticks mono"><i>everyone equal</i><i>most vulnerable first</i></span>
      </label>
      <label class="ctl">
        <span class="ctl-h">Canopy goal <b class="mono" id="goalOut"></b></span>
        <input type="range" id="goal" min="10" max="70" aria-label="Canopy goal percent">
        <span class="sub">${esc(meta.goal_note || "")}</span>
      </label>
      <div class="btnrow" id="tourActions">
        <button id="play" class="btn primary" type="button"><span class="tri" aria-hidden="true"></span>Replay</button>
        <button id="save" class="btn" type="button">${plan ? "Update plan" : "Save plan"}</button>
        <button id="share" class="btn" type="button">Share link</button>
        <button id="report" class="btn" type="button">Council report</button>
        <button id="csv" class="btn ghost" type="button">CSV</button>
      </div>
    </section>

    <section class="headline" aria-live="polite">
      <div class="big"><span class="num mono" id="pdeg">0</span><span class="unit">person-°F of heat relief</span></div>
      <dl class="facts">
        <div><dt>People in funded blocks</dt><dd class="mono" id="people">0</dd></div>
        <div><dt>Blocks funded</dt><dd class="mono" id="blocks">0</dd></div>
        <div><dt>Of the proven optimum</dt><dd class="mono" id="opt">—</dd></div>
      </dl>
      <p class="warnline" id="warn" hidden></p>
    </section>

    <section class="panel"><h2>Against the usual ways to spend it</h2>
      <p class="note">Same trees, scored on vulnerability-weighted relief.</p><div id="bars" class="bars"></div></section>
    <section class="panel"><h2>Where the equity weight sends the trees</h2><div id="shift" class="shift"></div></section>
    <section class="panel sched-panel" id="schedPanel"><h2>Over the years</h2>
      <p class="note">Saplings take years to shade a street, and some die. This is the plan planted over several years, with crown growth and street-tree survival from published studies, as a range. <a href="#/method#years">How</a></p>
      <div class="yrs"><label for="years">Spread over <b id="yearsOut" class="mono">5</b> years</label><input type="range" id="years" min="1" max="10" step="1">
        <label class="check"><input type="checkbox" id="replant"> Replant trees that die</label></div>
      <div id="sched" class="schedchart"></div><p class="schedtxt" id="schedTxt"></p></section>
    <section class="panel"><h2>Each extra thousand trees buys less</h2>
      <p class="note">Best possible relief as the budget grows. The curve flattens because the best blocks are funded first.</p><div id="curve" class="curve"></div></section>
    <section class="panel"><h2>The plan, block by block</h2>
      <label class="search"><span class="sr">Find a neighborhood or GEOID</span>
        <input id="find" list="findList" placeholder="Find a neighborhood or GEOID  ( / )" autocomplete="off"></label>
      <datalist id="findList">${[...new Set(F.map((f) => f.nb).filter(Boolean))].sort().map((n) => `<option value="${esc(n)}">`).join("")}</datalist>
      <ol id="plan" class="plan"></ol>
    </section>
    <footer class="foot">Data: ${esc(Object.values(city.sources || {}).join(" · ") || "uploaded by you")}. <a href="#/method">How Umbra decides</a>.</footer>
  </aside>

  <section class="stage">
    <div id="map" aria-label="Map of ${esc(meta.city || city.city)} block groups"></div>
    <nav class="layers" role="tablist" aria-label="Map layer" id="tourLayers">
      ${[["plan", "The plan"], ["heat", "Heat"], ["gap", "Canopy gap"], ["vuln", "Vulnerability"], ["holc", "1930s redlining"]].map(([k, n]) =>
        `<button role="tab" data-layer="${k}" ${k === "holc" && !F.some((f) => f.holc) ? "disabled title='No HOLC map for this city'" : ""}>${n}</button>`).join("")}
    </nav>
    <div class="legend" id="legend"></div>
    <div class="card" id="card" hidden></div>
    <div class="ticker mono" id="ticker" aria-hidden="true"></div>
  </section>
  </div>
  <dialog id="saveDlg" class="dlg"><form method="dialog">
    <h2>Save this plan</h2>
    <label>Name<input id="saveName" required maxlength="80"></label>
    <p class="note">Saved in this browser only. Nothing is uploaded.</p>
    <menu><button value="cancel" class="btn ghost">Cancel</button>${plan ? `<button value="new" class="btn">Save as new</button>` : ""}<button value="ok" class="btn primary">${plan ? "Update" : "Save"}</button></menu>
  </form></dialog>`;

  /* ── map ── */
  const map = L.map("map", { zoomControl: true, preferCanvas: true, zoomSnap: 0.25, attributionControl: true });
  map.attributionControl.setPrefix(false);
  map.attributionControl.addAttribution(city.custom ? "Your data" : "Census ACS · Landsat (USGS) · ESA WorldCover · Mapping Inequality · © OpenStreetMap");
  const renderer = L.canvas({ padding: 0.3 });
  const layers = F.map((bg, i) => {
    const lyr = L.geoJSON(bg.geometry, { renderer, style: () => ({ weight: 0, color: "#0c0a09", fillOpacity: 1 }) });
    lyr.on("click", () => select(i));
    lyr.on("mouseover", (e) => e.layer.setStyle({ weight: 2, color: "#ece6d8" }));
    lyr.on("mouseout", (e) => e.layer.setStyle({ weight: i === st.sel ? 2 : 0, color: i === st.sel ? "#f2ebe3" : "#0c0a09" }));
    lyr.addTo(map);
    return lyr;
  });
  map.fitBounds(L.featureGroup(layers).getBounds(), { padding: [30, 30] });
  const ro = new ResizeObserver(() => map.invalidateSize());
  ro.observe($("#map"));

  const fillFor = (i, cool) => {
    const bg = F[i];
    switch (st.layer) {
      case "heat": return HEAT(heatT(bg.heat));
      case "gap": return SEQ(S.withParams({ GOAL: s.goal }, () => M.gapOf(bg)) / 0.5);
      case "vuln": return VULN(M.vulnerability(bg));
      case "holc": return bg.holc ? HOLC[bg.holc] : "#22292d";
      default: {
        if (st.r?.opts.exclude.has(i) && !(cool ?? st.r.g.perBG[i])) return "rgba(20,24,27,.9)";
        return planFill(bg, cool ?? st.r?.g.perBG[i] ?? 0);
      }
    }
  };
  const paint = (cools) => layers.forEach((l, i) => l.setStyle({ fillColor: fillFor(i, cools ? cools[i] : undefined) }));

  function legend() {
    const g = {
      plan: `<h3>The plan</h3><div class="ramp" style="background:${gradientCSS(SHADE)}"></div>
        <div class="ends"><span>funded, small cooling</span><span>≥3°F</span></div>
        <div class="ramp" style="background:linear-gradient(90deg,${[-8,-4,0,4,8,12].map((h) => anomColor(h, 117)).join(",")})"></div>
        <div class="ends"><span>not funded: cooler</span><span>hotter</span></div>
        ${st.r?.opts.exclude.size ? `<div class="sw"><i style="background:#14181b;outline:1px solid #2a3236"></i>excluded by your limits</div>` : ""}`,
      heat: `<h3>Summer surface heat vs city mean</h3><div class="ramp" style="background:${gradientCSS(HEAT)}"></div>
        <div class="ends"><span>−10°F</span><span>0</span><span>+10°F</span></div>`,
      gap: `<h3>Canopy gap to ${pct(s.goal)} goal</h3><div class="ramp" style="background:${gradientCSS(SEQ)}"></div>
        <div class="ends"><span>at goal</span><span>50 points short</span></div>`,
      vuln: `<h3>Heat vulnerability</h3><div class="ramp" style="background:${gradientCSS(VULN)}"></div><div class="ends"><span>low</span><span>high</span></div>`,
      holc: `<h3>1930s HOLC grade</h3>` + Object.entries(HOLC).map(([k, c]) =>
        `<div class="sw"><i style="background:${c}"></i>${k} · ${{ A: "“best”", B: "“still desirable”", C: "“declining”", D: "“hazardous”, redlined" }[k]}</div>`).join("") +
        `<div class="sw"><i style="background:#22292d"></i>not graded</div>` + holcFact(),
    }[st.layer];
    $("#legend").innerHTML = g;
  }
  function holcFact() {
    const m = (g, k) => { const xs = F.filter((b) => b.holc === g); return xs.length ? xs.reduce((a, b) => a + b[k], 0) / xs.length : NaN; };
    const dA = m("A", "heat"), dD = m("D", "heat");
    if (!Number.isFinite(dA) || !Number.isFinite(dD)) return "";
    return `<p class="fact">Blocks graded A in the 1930s run <b>${Math.abs(dD - dA).toFixed(1)}°F ${dD > dA ? "cooler" : "hotter"}</b> than D blocks today, with <b>${Math.round(100 * m("A", "canopy"))}%</b> canopy against <b>${Math.round(100 * m("D", "canopy"))}%</b>.</p>`;
  }

  /* ── controls ── */
  const bEl = $("#budget"), lEl = $("#lambda"), gEl = $("#goal");
  bEl.value = fromTrees(s.budget); lEl.value = Math.round(s.lambda * 10); gEl.value = Math.round(s.goal * 100);
  let raf = 0;
  const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(render); };
  bEl.oninput = () => { s.budget = toTrees(+bEl.value); schedule(); };
  lEl.oninput = () => { s.lambda = +lEl.value / 10; schedule(); };
  gEl.oninput = () => { s.goal = +gEl.value / 100; schedule(); };
  const yEl = $("#years"), rpEl = $("#replant");
  yEl.value = s.years ?? 5; rpEl.checked = s.replant !== false;
  yEl.oninput = () => { s.years = +yEl.value; schedule(); };
  rpEl.onchange = () => { s.replant = rpEl.checked; schedule(); };
  $("#cityPick").onchange = (e) => go(`/city/${e.target.value}`);
  $$(".layers button").forEach((b) => (b.onclick = () => setLayer(b.dataset.layer)));
  function setLayer(name) {
    st.layer = name;
    $$(".layers button").forEach((b) => { b.classList.toggle("on", b.dataset.layer === name); b.setAttribute("aria-selected", b.dataset.layer === name); });
    legend(); paint(); sync();
  }

  function sync() { if (!plan) setQuery(S.toQuery(s, city, st.layer !== "plan" ? { layer: st.layer } : {})); }

  /* ── render ── */
  function render() {
    const r = (st.r = S.run(city, s));
    $("#budgetOut").textContent = fmt(s.budget);
    $("#moneyOut").textContent = `≈ ${money(s.budget * r.costPerTree)} at ${money(r.costPerTree)} per tree planted and established · closing every gap takes ${fmt(r.fullBuild)} trees`;
    $("#lamOut").textContent = s.lambda.toFixed(1);
    $("#goalOut").textContent = pct(s.goal);
    $("#pdeg").textContent = fmt(r.g.personDegrees);
    $("#people").textContent = fmt(r.g.peopleReached);
    $("#blocks").textContent = fmt(r.g.blocksFunded);
    const ratio = 100 * r.optimality;
    $("#opt").textContent = r.ub <= 0 ? "—" : ratio >= 99.995 ? "≥ 99.99%" : `${ratio.toFixed(2)}%`;
    const warn = $("#warn");
    if (r.g.trees < s.budget * 0.98 && r.g.trees > 0) { warn.hidden = false; warn.textContent = `Only ${fmt(r.g.trees)} of the ${fmt(s.budget)} trees have somewhere useful to go under the current goal and limits.`; }
    else if (r.g.trees === 0) { warn.hidden = false; warn.textContent = "No block can take trees under the current goal and limits. Raise the canopy goal or loosen your limits."; }
    else warn.hidden = true;

    const rows = [["Umbra", r.g, true], ["Same % everywhere", r.s], ["Hottest blocks first", r.h]];
    const mx = Math.max(...rows.map((x) => x[1].vulnPersonDegrees), 1);
    $("#bars").innerHTML = rows.map(([n, x, me]) => `<div class="row ${me ? "me" : ""}"><span class="lab">${n}</span><span class="track"><span class="fill" style="width:${((100 * x.vulnPersonDegrees) / mx).toFixed(1)}%"></span></span><span class="val">${fmt(x.vulnPersonDegrees)}</span></div>`).join("") +
      (r.g.trees ? `<div class="mult"><b>${r.lift.toFixed(1)}×</b> the relief of the better of the two, for the same trees.</div>` : "");

    const d = (a, b) => { const x = Math.round((a - b) * 100); return x === 0 ? "no change" : `${x > 0 ? "+" : "−"}${Math.abs(x)} pts`; };
    const e = r.equity;
    $("#shift").innerHTML = `
      <div class="cell"><div class="k">Trees to the most vulnerable quarter of blocks</div><div class="v">${pct(e.topNow)}</div>
        <div class="d">${s.lambda > 0 ? `<b>${d(e.topNow, e.top0)}</b> vs. everyone counted equally` : "equity weight is off"}</div></div>
      <div class="cell"><div class="k">Trees to redlined C/D blocks</div><div class="v">${e.hasHolc ? pct(e.redNow) : "—"}</div>
        <div class="d">${!e.hasHolc ? "no HOLC map for this city" : s.lambda > 0 ? `<b>${d(e.redNow, e.red0)}</b> vs. everyone counted equally` : "equity weight is off"}</div></div>`;
    curve(r);
    $("#yearsOut").textContent = s.years ?? 5;
    $("#sched").innerHTML = scheduleSVG(r.sched);
    $("#schedTxt").textContent = scheduleText(r.sched).replace(/\s+/g, " ");
    planList(r);
    siteChip();
    if (!st.playing) paint();
    if (st.sel != null) card(st.sel);
    sync();
  }

  function curve(r) {
    const pts = r.curve, W = 392, H = 150, P = { l: 6, r: 8, t: 8, b: 20 };
    const xm = S.BUDGET_MAX, ym = pts.at(-1)[1] || 1;
    const X = (t) => P.l + (W - P.l - P.r) * Math.sqrt(t / xm), Y = (val) => H - P.b - (H - P.t - P.b) * (val / ym);
    const step = Math.max(1, Math.floor(pts.length / 300));
    const thin = pts.filter((_, i) => i % step === 0).concat([pts.at(-1)]);
    const dd = thin.map(([t, val], i) => `${i ? "L" : "M"}${X(t).toFixed(1)},${Y(val).toFixed(1)}`).join("");
    const bx = X(Math.min(s.budget, xm)); let bv = 0; for (const [t, val] of pts) { if (t > s.budget) break; bv = val; }
    $("#curve").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Best possible relief versus trees planted">
      <path class="area" d="${dd}L${X(thin.at(-1)[0]).toFixed(1)},${H - P.b}L${P.l},${H - P.b}Z"/><path class="ln" d="${dd}"/>
      <line class="axis" x1="${P.l}" x2="${W - P.r}" y1="${H - P.b}" y2="${H - P.b}"/>
      ${[1000, 10000, 50000, 100000, 250000, 500000].map((t) => `<text x="${X(t)}" y="${H - 6}" text-anchor="middle">${t / 1000}k</text>`).join("")}
      <line class="now" x1="${bx}" x2="${bx}" y1="${P.t}" y2="${H - P.b}"/><circle cx="${bx}" cy="${Y(bv)}" r="3.5" fill="#f0a24a"/>
      <text class="nowlab" x="${Math.min(bx + 6, W - 150)}" y="${Math.max(Y(bv) - 8, 16)}">${Math.round((100 * bv) / ym)}% of the reachable relief</text></svg>`;
  }

  function planList(r) {
    const top = r.ranked.slice(0, 10);
    $("#plan").innerHTML = top.map(([i, trees]) => { const bg = F[i]; return `<li><button type="button" data-i="${i}">
      <span class="nm">${esc(label(bg))}</span><span class="tr">${fmt(trees)} trees</span>
      <span class="sub">${signF(bg.heat)} · ${pct(bg.canopy)} canopy · ${fmt(bg.pop)} people${bg.holc ? ` · HOLC ${bg.holc}` : ""}${s.manual.must[bg.id] ? " · committed" : ""}</span>
      <span class="tr cool">${M.coolLabel(bg, r.g.steps[i] * M.PARAMS.STEP, city.slope ??= M.empiricalSlope(F))}</span></button></li>`; }).join("") ||
      `<li class="empty">No blocks funded yet. Raise the budget or the canopy goal.</li>`;
    if (r.ranked.length > 10) $("#plan").insertAdjacentHTML("beforeend", `<li class="more">+ ${fmt(r.ranked.length - 10)} more blocks in the CSV and the council report</li>`);
    $$("#plan button[data-i]").forEach((b) => (b.onclick = () => { const i = +b.dataset.i; select(i, true); }));
  }

  function siteChip() {
    const box = $("#siteChip"), n = s.manual.exclude.length + Object.keys(s.manual.must).length;
    const parts = [];
    if (s.siteSet) parts.push(`<span class="chip">Planting sites: <b>${esc(s.siteSet.name)}</b> · ${fmt(Object.keys(s.siteSet.caps).length)} blocks with sites${s.siteSet.exclude?.length ? `, ${fmt(s.siteSet.exclude.length)} no-plant` : ""}<button type="button" data-x="sites" aria-label="Remove planting-site limits">×</button></span>`);
    if (n) parts.push(`<span class="chip">Your edits: <b>${s.manual.exclude.length}</b> excluded, <b>${Object.keys(s.manual.must).length}</b> committed<button type="button" data-x="manual" aria-label="Clear your edits">×</button></span>`);
    if (!parts.length) parts.push(`<a class="chip add" href="#/import?city=${encodeURIComponent(city.id)}">+ Add your planting sites or limits</a>`);
    box.innerHTML = parts.join("");
    $$("#siteChip [data-x]").forEach((b) => (b.onclick = () => {
      if (b.dataset.x === "sites") { s.siteSet = null; s.siteSetId = null; } else s.manual = { exclude: [], must: {} };
      render();
    }));
  }

  /* ── detail card ── */
  function select(i, zoom) {
    if (st.sel != null) layers[st.sel].setStyle({ weight: 0, color: "#0c0a09" });
    st.sel = i; layers[i].setStyle({ weight: 2, color: "#ece6d8" }); layers[i].bringToFront();
    if (zoom) map.fitBounds(layers[i].getBounds(), { maxZoom: 14, padding: [80, 80] });
    card(i);
  }
  function card(i) {
    const bg = F[i], r = st.r, c = $("#card");
    const trees = r.g.treesBG[i], cool = r.g.perBG[i], gap = S.withParams({ GOAL: s.goal }, () => M.gapOf(bg));
    const parts = M.vulnParts(bg), cols = ["#de6e62", "#f0a24a", "#9a6fb0", "#c25a4d", "#5d8fb0"];
    const excluded = s.manual.exclude.includes(bg.id), committed = s.manual.must[bg.id];
    c.hidden = false;
    c.innerHTML = `<button class="x" aria-label="Close" type="button">×</button>
      <h3>${esc(label(bg))}</h3><div class="gid">Block group ${esc(bg.id)}${bg.holc ? ` · HOLC grade ${bg.holc}` : ""}</div>
      <dl>
        <div><dt>Surface heat</dt><dd>${signF(bg.heat)}</dd></div><div><dt>People</dt><dd>${fmt(bg.pop)}</dd></div>
        <div><dt>Canopy now</dt><dd>${pct(bg.canopy)}</dd></div><div><dt>Goal</dt><dd>${pct(s.goal)}</dd></div>
        <div><dt>In poverty</dt><dd>${pct(bg.pov)}</dd></div><div><dt>Vulnerability</dt><dd>${M.vulnerability(bg).toFixed(2)}</dd></div>
      </dl>
      <div class="vbar">${parts.map(([, x], k) => `<span style="width:${(100 * x).toFixed(1)}%;background:${cols[k]}"></span>`).join("")}</div>
      <div class="vkey">${parts.map(([n, x], k) => (x > 0 ? `<span><i style="background:${cols[k]}"></i>${n}</span>` : "")).join("")}</div>
      ${M.studentLikely(bg) ? `<p class="flag">Looks like student housing: the census counts off-campus students on little income as "in poverty", so poverty counts at a quarter here.</p>` : ""}
      <div class="alloc">${trees > 0 ? `Plan: <b>${fmt(trees)}</b> trees (≈ ${money(trees * r.costPerTree)}), canopy ${pct(bg.canopy)} → ${pct(bg.canopy + r.g.steps[i] * M.PARAMS.STEP, 1)}, est. <b>${(() => { const [lo, hi] = M.coolingRange(bg, r.g.steps[i] * M.PARAMS.STEP, city.slope ??= M.empiricalSlope(F)); return hi - lo < 0.05 ? `−${cool.toFixed(1)}` : `−${lo.toFixed(1)} to −${hi.toFixed(1)}`; })()}°F</b> cooler ground for ${fmt(bg.pop)} people <span class="sub">Range: Umbra's curve and this city's own canopy-heat slope.</span>`
        : excluded || r.opts.exclude.has(i) ? "Excluded by your limits." : gap <= 0 ? `Already at the ${pct(s.goal)} goal, so nothing to plant.` : "Not funded at this budget: each tree here buys less relief than in the funded blocks."}</div>
      <div class="cardact">
        ${excluded ? `<button type="button" class="btn ghost" data-a="unex">Allow planting here</button>` : `<button type="button" class="btn ghost" data-a="ex">Exclude this block</button>`}
        <span class="commit"><input type="number" min="0" step="10" id="commitN" value="${committed || Math.max(10, trees || 50)}" aria-label="Trees to commit"><button type="button" class="btn ghost" data-a="mu">${committed ? "Update commitment" : "Commit trees"}</button></span>
        ${committed ? `<button type="button" class="btn ghost" data-a="unmu">Drop commitment</button>` : ""}
      </div>`;
    c.querySelector(".x").onclick = closeCard;
    c.querySelectorAll("[data-a]").forEach((b) => (b.onclick = () => {
      const a = b.dataset.a;
      if (a === "ex") { s.manual.exclude.push(bg.id); delete s.manual.must[bg.id]; }
      if (a === "unex") s.manual.exclude = s.manual.exclude.filter((x) => x !== bg.id);
      if (a === "mu") { const n = Math.round(+$("#commitN").value); if (n > 0) { s.manual.must[bg.id] = n; s.manual.exclude = s.manual.exclude.filter((x) => x !== bg.id); } }
      if (a === "unmu") delete s.manual.must[bg.id];
      render();
    }));
  }
  function closeCard() { const c = $("#card"); c.hidden = true; if (st.sel != null) layers[st.sel].setStyle({ weight: 0, color: "#0c0a09" }); st.sel = null; }

  /* ── search ── */
  const find = $("#find");
  find.onkeydown = (e) => {
    if (e.key !== "Enter") return;
    const t = find.value.trim().toLowerCase(); if (!t) return;
    const funded = st.r.ranked.map((x) => x[0]);
    const hits = F.map((f, i) => i).filter((i) => F[i].id.endsWith(t.replace(/\D/g, "") || "§") || (F[i].nb || "").toLowerCase().includes(t));
    if (!hits.length) { toast(`Nothing matches “${esc(find.value)}”.`, "warn"); return; }
    hits.sort((a, b) => (funded.indexOf(a) < 0 ? 1e9 : funded.indexOf(a)) - (funded.indexOf(b) < 0 ? 1e9 : funded.indexOf(b)));
    select(hits[0], true);
  };
  const keys = (e) => {
    if (e.key === "/" && document.activeElement?.tagName !== "INPUT") { e.preventDefault(); find.focus(); }
    if (e.key === "Escape" && !$("#card").hidden) closeCard();
  };
  document.addEventListener("keydown", keys);

  /* ── replay ── */
  async function play() {
    if (st.playing) return;
    st.playing = true; setLayer("plan");
    const r = st.r, order = r.g.order, cools = new Array(F.length).fill(0);
    paint(cools);
    const tk = $("#ticker"); tk.classList.add("on");
    const dur = 4200, t0 = performance.now(); let shown = 0, people = 0;
    await new Promise((done) => {
      const frame = (now) => {
        if (!document.body.contains(tk)) return done();
        const k = Math.min(order.length, Math.ceil(order.length * Math.min(1, (now - t0) / dur)));
        for (; shown < k; shown++) { const i = order[shown]; cools[i] = r.g.perBG[i]; people += F[i].pop; layers[i].setStyle({ fillColor: fillFor(i, cools[i]) }); }
        tk.innerHTML = `block <b>${shown}</b> / ${order.length} · ${fmt(people)} people shaded`;
        if (k < order.length) requestAnimationFrame(frame); else done();
      };
      requestAnimationFrame(frame);
    });
    setTimeout(() => tk.classList.remove("on"), 2200);
    st.playing = false; paint();
  }

  /* ── actions ── */
  $("#play").onclick = play;
  $("#csv").onclick = () => download(`umbra-${city.id}-${s.budget}-trees.csv`, S.csv(city, s, st.r), "text/csv");
  $("#share").onclick = async () => {
    const url = `${location.origin}${location.pathname}${href(`/city/${city.id}`, S.toQuery(s, city))}`;
    const note = city.custom ? " It uses data stored in your browser, so it only opens here." : s.siteSet ? " Your planting-site file stays in this browser; the link carries everything else." : "";
    toast((await copy(url)) ? `Link copied.${note}` : `Copy this link: ${esc(url)}`);
  };
  async function savePlan(asNew) {
    const name = $("#saveName").value.trim() || undefined;
    const rec = S.planRecord(city, s, st.r, name, asNew ? null : plan);
    await store.put("plans", rec);
    return rec;
  }
  $("#save").onclick = () => {
    $("#saveName").value = plan?.name || `${meta.city || city.city} · ${fmt(s.budget)} trees · equity ${s.lambda.toFixed(1)}`;
    $("#saveDlg").showModal(); $("#saveName").select();
  };
  $("#saveDlg").addEventListener("close", async () => {
    const v = $("#saveDlg").returnValue;
    if (v !== "ok" && v !== "new") return;
    const rec = await savePlan(v === "new");
    toast(`Saved “${esc(rec.name)}”. <a href="#/plans">See saved plans</a>`);
    if (!plan || v === "new") go(`/city/${city.id}`, { plan: rec.id }, { replace: true });
    else plan = rec;
  });
  $("#report").onclick = async () => {
    // reports work from a saved plan, so the document matches what was decided
    if (plan) { const rec = await savePlan(false); go(`/report/${rec.id}`); return; }
    const rec = S.planRecord(city, s, st.r, `${meta.city || city.city} · ${fmt(s.budget)} trees (draft)`);
    rec.draft = true;
    await store.put("plans", rec);
    go(`/report/${rec.id}`);
  };

  setLayer(st.layer);
  render();
  if (q.get("sel")) { const i = city.byId.get(q.get("sel")); if (i != null) select(i, true); }
  tour();

  onLeave(() => { document.removeEventListener("keydown", keys); ro.disconnect(); map.remove(); M.setParams({ ...store.loadSettings() }); });
}

/* First-visit walkthrough: three short notes, dismissible, remembered. */
function tour() {
  if (store.flag("toured") || window.__noTour) return;
  const steps = [
    ["#tourBudget", "Set how many trees the city can afford. The plan updates as you drag."],
    ["#tourLayers", "Switch layers to see the heat, the canopy gap, who is most vulnerable, and the 1930s redlining map."],
    ["#tourActions", "Save the plan, share a link, or print a council-ready report. Add your own planting sites from Import."],
  ];
  let k = 0;
  const tip = Object.assign(document.createElement("div"), { className: "tip", role: "dialog" });
  tip.setAttribute("aria-label", "Quick tour");
  document.body.append(tip);
  const show = () => {
    const [sel, text] = steps[k], el = document.querySelector(sel);
    if (!el) return end();
    document.querySelectorAll(".tour-on").forEach((x) => x.classList.remove("tour-on"));
    el.classList.add("tour-on");
    const b = el.getBoundingClientRect();
    tip.innerHTML = `<p>${text}</p><div><span class="mono">${k + 1}/${steps.length}</span><button type="button" class="btn ghost" data-t="skip">Skip</button><button type="button" class="btn primary" data-t="next">${k === steps.length - 1 ? "Start planning" : "Next"}</button></div>`;
    const top = b.bottom + 12 + 140 > innerHeight ? Math.max(12, b.top - 150) : b.bottom + 12;
    tip.style.top = `${top}px`; tip.style.left = `${Math.min(innerWidth - 340, Math.max(12, b.left))}px`;
    tip.querySelector("[data-t=next]").onclick = () => (++k < steps.length ? show() : end());
    tip.querySelector("[data-t=skip]").onclick = end;
    tip.querySelector("[data-t=next]").focus();
  };
  const end = () => { store.flag("toured", true); tip.remove(); document.querySelectorAll(".tour-on").forEach((x) => x.classList.remove("tour-on")); };
  window.addEventListener("hashchange", end, { once: true });
  setTimeout(show, 500);
}
