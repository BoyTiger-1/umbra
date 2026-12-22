import * as store from "../store.js";
import { cityIndex, loadCity, forget } from "../data.js";
import { parseSites, guessMapping, parseCity, CITY_FIELDS } from "../importer.js";
import { go } from "../router.js";
import { $, $$, fmt, pct, esc, when, svgMap, HEAT, heatT, anomColor, download, toast, loading, errorState } from "../ui.js";

export default async function importView({ q }) {
  const view = $("#view");
  view.className = "view-page";
  view.innerHTML = loading("Loading");
  let idx;
  try { idx = await cityIndex(); } catch (e) { view.innerHTML = errorState("Couldn't load the city list", e.message); return; }
  const tab = q.get("tab") === "city" ? "city" : "sites";
  view.innerHTML = `<div class="pagehead"><h1>Import your data</h1>
    <p class="note">Files are read in your browser and saved only in this browser's storage.</p>
    <div class="tabs" role="tablist">
      <a role="tab" href="#/import?tab=sites${q.get("city") ? `&city=${encodeURIComponent(q.get("city"))}` : ""}" class="${tab === "sites" ? "on" : ""}" aria-selected="${tab === "sites"}">Planting sites &amp; limits</a>
      <a role="tab" href="#/import?tab=city" class="${tab === "city" ? "on" : ""}" aria-selected="${tab === "city"}">Your own city</a>
    </div></div><div id="pane"></div>`;
  if (tab === "sites") await sitesPane(idx, q.get("city") || "austin");
  else cityPane();
}

/* ── planting sites / limits for an existing city ── */
async function sitesPane(idx, cityId) {
  const pane = $("#pane");
  pane.innerHTML = `
  <div class="imp">
    <section class="panel">
      <h2>1 · Pick the city</h2>
      <select id="impCity">${idx.map((c) => `<option value="${esc(c.id)}" ${c.id === cityId ? "selected" : ""}>${esc(c.city)}</option>`).join("")}</select>
      <h2>2 · Add a file</h2>
      <div class="drop" id="drop" tabindex="0" role="button" aria-label="Choose or drop a CSV or GeoJSON file">
        <p><b>Drop a CSV or GeoJSON here</b> or <u>choose a file</u></p>
        <p class="note">Planting sites (points with an optional <code>capacity</code>), per-block limits by GEOID, or no-plant zones.</p>
        <input type="file" id="file" accept=".csv,.tsv,.txt,.json,.geojson" hidden>
      </div>
      <p class="or">or <button class="linkbtn" id="sample" type="button">try a sample file</button> (400 made-up candidate street-tree sites, clearly labelled as such)</p>
      <details class="formats"><summary>Accepted formats and templates</summary>
        <table class="tbl"><thead><tr><th>File</th><th>Columns or properties</th><th>Effect</th></tr></thead><tbody>
          <tr><td>CSV of sites</td><td class="mono">lat, lon[, capacity]</td><td>Only blocks with sites get trees, up to the sites' capacity</td></tr>
          <tr><td>CSV of rules</td><td class="mono">geoid[, max_trees][, min_trees][, exclude]</td><td>Cap, commit or rule out specific block groups</td></tr>
          <tr><td>GeoJSON points</td><td class="mono">capacity</td><td>Same as a CSV of sites</td></tr>
          <tr><td>GeoJSON polygons</td><td class="mono">exclude: true, or capacity: N</td><td>No-plant zones, or site areas holding N trees</td></tr>
        </tbody></table>
        <div class="btnrow small"><button class="btn ghost" data-tpl="rules" type="button">Rules template (CSV)</button><button class="btn ghost" data-tpl="sites" type="button">Sites template (CSV)</button><button class="btn ghost" data-tpl="geojson" type="button">No-plant zone (GeoJSON)</button></div>
      </details>
    </section>
    <section class="panel" id="result"></section>
  </div>
  <section class="panel wide"><h2>Saved site files</h2><div id="saved"></div></section>`;

  let city = await loadCity(cityId).catch(() => null);
  const emptyResult = () => { if (city) $("#result").innerHTML = `<h2>3 · Check what matched</h2><div class="imp-empty">${svgMap(city.features, (f) => anomColor(f.heat), { w: 520, h: 360, sw: 0, pixel: 4 })}<p class="note">Blocks your file touches will light up here in teal. Nothing leaves this browser.</p></div>`; };
  emptyResult();
  $("#impCity").onchange = async (e) => { city = await loadCity(e.target.value); cityId = e.target.value; savedList(); emptyResult(); };
  const handle = async (name, text) => {
    if (!city) { toast("Couldn't load the city data.", "warn"); return; }
    const res = parseSites(text, name, city.features);
    showResult(name, res);
  };
  wireDrop($("#drop"), $("#file"), handle);
  $("#sample").onclick = () => handle("sample-street-tree-sites.csv", sampleSites(city));
  $$("[data-tpl]").forEach((b) => (b.onclick = () => template(b.dataset.tpl, city)));

  function showResult(name, res) {
    const box = $("#result");
    if (res.errors.length) {
      box.innerHTML = `<h2>3 · Check what matched</h2><div class="state error inline" role="alert"><h3>Couldn't use “${esc(name)}”</h3><ul>${res.errors.map((e) => `<li>${esc(e)}</li>`).join("")}</ul></div>`;
      return;
    }
    const capped = Object.keys(res.caps).length, must = Object.keys(res.must).length, ex = res.exclude.length;
    const F = city.features;
    const fill = (f) => (res.exclude.includes(f.id) ? "#0d1012" : res.must[f.id] ? "#f0a24a" : res.caps[f.id] != null ? "#6fd4b6" : res.sitesOnly ? "rgba(48,60,70,.35)" : HEAT(heatT(f.heat)));
    box.innerHTML = `<h2>3 · Check what matched</h2>
      <p><b>${esc(name)}</b> · ${res.kind === "sites" || res.kind === "geojson" ? `${fmt(res.sites)} sites, ${fmt(res.matched)} inside the city` : `${fmt(res.matched)} rows used`}</p>
      <dl class="facts"><div><dt>Blocks with a cap</dt><dd class="mono">${fmt(capped)}</dd></div><div><dt>Committed</dt><dd class="mono">${fmt(must)}</dd></div><div><dt>Excluded</dt><dd class="mono">${fmt(ex)}</dd></div></dl>
      ${svgMap(F, fill, { w: 520, h: 320, sw: 0, pixel: 4 })}
      <p class="caption"><span class="key" style="background:#6fd4b6"></span>capped by your sites &nbsp;<span class="key" style="background:#f0a24a"></span>committed &nbsp;<span class="key" style="background:#0d1012;outline:1px solid #2a3236"></span>excluded</p>
      ${res.unmatched.length ? `<details class="warnbox" open><summary>${fmt(res.unmatched.length)} row${res.unmatched.length > 1 ? "s" : ""} not used</summary><ul>${res.unmatched.slice(0, 8).map((u) => `<li>Row ${u.row}: ${esc(u.reason)}</li>`).join("")}${res.unmatched.length > 8 ? `<li>…and ${res.unmatched.length - 8} more</li>` : ""}</ul></details>` : ""}
      ${res.kind !== "rules" ? `<label class="check"><input type="checkbox" id="only" ${res.sitesOnly ? "checked" : ""}> Only plant in blocks that have at least one site</label>` : ""}
      <label>Name this file<input id="setName" value="${esc(name.replace(/\.[^.]+$/, ""))}" maxlength="60"></label>
      <div class="btnrow"><button class="btn primary" id="useIt">Save and plan with it</button></div>`;
    $("#useIt").onclick = async () => {
      const rec = { id: store.uid("sites"), name: $("#setName").value.trim() || name, cityId: city.id, created: Date.now(), caps: res.caps, must: res.must,
        exclude: res.exclude, sitesOnly: $("#only") ? $("#only").checked : false, source: { file: name, kind: res.kind, matched: res.matched, unmatched: res.unmatched.length } };
      await store.put("sites", rec);
      go(`/city/${city.id}`, { sites: rec.id });
    };
  }

  async function savedList() {
    const sets = (await store.all("sites")).filter((x) => x.cityId === cityId);
    $("#saved").innerHTML = sets.length ? `<table class="tbl"><thead><tr><th>Name</th><th>Source</th><th>Blocks</th><th>Saved</th><th></th></tr></thead><tbody>${sets.map((x) => `<tr>
      <td>${esc(x.name)}</td><td class="mono">${esc(x.source?.file || "")}</td><td class="mono">${fmt(Object.keys(x.caps).length + x.exclude.length + Object.keys(x.must).length)}</td><td>${when(x.created)}</td>
      <td class="btnrow small"><a class="btn ghost" href="#/city/${esc(x.cityId)}?sites=${esc(x.id)}">Plan with it</a><button class="btn ghost danger" data-del="${esc(x.id)}">Delete</button></td></tr>`).join("")}</tbody></table>`
      : `<p class="note">No site files saved for this city yet.</p>`;
    $$("#saved [data-del]").forEach((b) => (b.onclick = async () => { await store.del("sites", b.dataset.del); savedList(); }));
  }
  savedList();
}

/* Deterministic, clearly-synthetic sample: 400 points scattered inside the hottest third of blocks. */
function sampleSites(city) {
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const hot = [...city.features].sort((a, b) => b.heat - a.heat).slice(0, Math.ceil(city.features.length / 3));
  const lines = ["lat,lon,capacity,note"];
  for (let k = 0; k < 400; k++) {
    const f = hot[Math.floor(rnd() * hot.length)];
    const ring = (f.geometry.type === "Polygon" ? f.geometry.coordinates : f.geometry.coordinates[0])[0];
    const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
    const x = f.c[0] + (rnd() - 0.5) * (Math.max(...xs) - Math.min(...xs)) * 0.3, y = f.c[1] + (rnd() - 0.5) * (Math.max(...ys) - Math.min(...ys)) * 0.3;
    lines.push(`${y.toFixed(6)},${x.toFixed(6)},${1 + Math.floor(rnd() * 30)},synthetic sample site`);
  }
  return lines.join("\n");
}

function template(kind, city) {
  const F = city.features;
  if (kind === "rules") download("umbra-rules-template.csv", ["geoid,max_trees,min_trees,exclude", `${F[0].id},200,,`, `${F[1].id},,150,`, `${F[2].id},,,1`].join("\n"), "text/csv");
  if (kind === "sites") download("umbra-sites-template.csv", ["lat,lon,capacity", ...F.slice(0, 3).map((f) => `${f.c[1]},${f.c[0]},12`)].join("\n"), "text/csv");
  if (kind === "geojson") {
    const [x, y] = F[0].c, d = 0.004;
    download("umbra-no-plant-zone.geojson", JSON.stringify({ type: "FeatureCollection", features: [{ type: "Feature", properties: { exclude: true, note: "e.g. a utility corridor" },
      geometry: { type: "Polygon", coordinates: [[[x - d, y - d], [x + d, y - d], [x + d, y + d], [x - d, y + d], [x - d, y - d]]] } }] }, null, 1), "application/geo+json");
  }
}

function wireDrop(drop, input, handle) {
  const read = async (file) => {
    if (file.size > 40e6) { toast("That file is over 40 MB. Try simplifying it first.", "warn"); return; }
    handle(file.name, await file.text());
  };
  drop.onclick = () => input.click();
  drop.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } };
  input.onchange = () => input.files[0] && read(input.files[0]);
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add("over"); };
  drop.ondragleave = () => drop.classList.remove("over");
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove("over"); if (e.dataTransfer.files[0]) read(e.dataTransfer.files[0]); };
}

/* ── your own city ── */
function cityPane() {
  const pane = $("#pane");
  pane.innerHTML = `<div class="imp">
    <section class="panel">
      <h2>1 · Upload zones</h2>
      <p class="note">A GeoJSON FeatureCollection of polygons (block groups, tracts, wards) in longitude/latitude. Each needs population, tree canopy and a summer surface temperature. Everything else is optional.</p>
      <div class="drop" id="drop" tabindex="0" role="button" aria-label="Choose or drop a GeoJSON file"><p><b>Drop a GeoJSON here</b> or <u>choose a file</u></p><input type="file" id="file" accept=".json,.geojson" hidden></div>
      <p class="or">or <button class="linkbtn" id="tpl" type="button">download a template</button> (60 Atlanta block groups with plain column names) to see the shape.</p>
    </section>
    <section class="panel" id="map2"><h2>2 · Match the columns</h2><p class="note">Nothing loaded yet.</p></section></div>`;
  let gj = null, fname = "";
  wireDrop($("#drop"), $("#file"), (name, text) => {
    fname = name;
    try { gj = JSON.parse(text); } catch (e) { $("#map2").innerHTML = `<h2>2 · Match the columns</h2><div class="state error inline" role="alert"><h3>That isn't valid JSON</h3><p>${esc(e.message)}</p></div>`; return; }
    const props = gj.features?.find((f) => f.properties)?.properties;
    if (!props) { $("#map2").innerHTML = `<h2>2 · Match the columns</h2><div class="state error inline" role="alert"><h3>No features with properties</h3><p>Expected a GeoJSON FeatureCollection.</p></div>`; return; }
    mappingForm(Object.keys(props), guessMapping(props));
  });
  $("#tpl").onclick = async () => {
    const at = await loadCity("atlanta");
    const fc = { type: "FeatureCollection", features: at.features.slice(0, 60).map((f) => ({ type: "Feature", geometry: f.geometry,
      properties: { GEOID: f.id, name: f.nb || "", population: f.pop, tree_canopy_pct: +(100 * f.canopy).toFixed(1), surface_temp_f: +(112 + f.heat).toFixed(1),
        poverty_rate: f.pov, pct_under18: f.child, pct_65plus: f.senior, holc_grade: f.holc || "" } })) };
    download("umbra-city-template.geojson", JSON.stringify(fc), "application/geo+json");
  };

  function mappingForm(keys, m) {
    const opt = (sel) => `<option value="">(none)</option>${keys.map((k) => `<option ${k === sel ? "selected" : ""}>${esc(k)}</option>`).join("")}`;
    $("#map2").innerHTML = `<h2>2 · Match the columns</h2><p class="note">${fmt(gj.features.length)} features in <b>${esc(fname)}</b>. We guessed where we could.</p>
      <div class="mapgrid">${CITY_FIELDS.map(([f, lab, req]) => `<label>${esc(lab)}${req ? " <b class='req'>required</b>" : ""}<select data-f="${f}">${opt(m[f])}</select></label>`).join("")}</div>
      <label>City name<input id="cname" value="${esc(fname.replace(/\.[^.]+$/, "").replace(/[-_]/g, " "))}" maxlength="60"></label>
      <label>Canopy goal (%)<input id="cgoal" type="number" min="5" max="90" value="40"></label>
      <label>Temperatures are <select id="cabs"><option value="auto">detect automatically</option><option value="1">absolute (°F or °C)</option><option value="0">already relative to the city mean</option></select></label>
      <div class="btnrow"><button class="btn primary" id="check" type="button">Check and preview</button></div><div id="prev"></div>`;
    $("#check").onclick = () => {
      const map = {}; $$("#map2 select[data-f]").forEach((s) => (map[s.dataset.f] = s.value));
      const a = $("#cabs").value;
      const res = parseCity(gj, map, { name: $("#cname").value.trim() || "My city", absoluteHeat: a === "auto" ? "auto" : a === "1" });
      const prev = $("#prev");
      if (res.errors.length) { prev.innerHTML = `<div class="state error inline" role="alert"><ul>${res.errors.map((e) => `<li>${esc(e)}</li>`).join("")}</ul></div>`; return; }
      const pop = res.features.reduce((s, f) => s + f.pop, 0);
      prev.innerHTML = `${res.warnings.map((w) => `<p class="warnline">${esc(w)}</p>`).join("")}
        <p><b>${fmt(res.features.length)}</b> zones · <b>${fmt(pop)}</b> people · mean canopy ${pct(res.features.reduce((s, f) => s + f.canopy * f.pop, 0) / pop)}</p>
        ${svgMap(res.features, (f) => HEAT(heatT(f.heat)), { w: 520, h: 320, sw: 0, pixel: 4 })}
        <div class="btnrow"><button class="btn primary" id="saveCity" type="button">Save city and start planning</button></div>`;
      $("#saveCity").onclick = async () => {
        const id = store.uid("custom");
        await store.put("cities", { id, city: res.name, goal: Math.min(0.9, Math.max(0.05, +$("#cgoal").value / 100 || 0.4)), custom: true, created: Date.now(),
          sources: { data: `Uploaded by you (${fname})` }, scenes: [], features: res.features });
        forget(id);
        go(`/city/${id}`);
      };
    };
  }
}
