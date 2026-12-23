/* Saved projects, how it works, costs and assumptions, and bringing your own city. */
import { S, go, openSheet, pad, keepUndo, undoLast, option, fillCities, clean, phone } from "../app.js";
import * as P from "../core/project.js";
import * as C from "../core/care.js";
import * as M from "../model.js";
import * as store from "../store.js";
import { cityIndex, loadCity, forget } from "../data.js";
import { guessMapping, parseCity, CITY_FIELDS } from "../importer.js";
import { treeSVG } from "../draw.js";
import { heatCSS } from "../map/paint.js";
import { shareProject } from "./work.js";
import { careArgs as args } from "./look.js";
import { slug } from "./plan.js";
import { $, $$, esc, fmt, pct, nice, toast, plural, money, download } from "../ui.js";

/* ── saved projects: each one is a small street that greens as its steps are done ── */
function grove(p) {
  const d = P.done(p), all = (p.stops || []).flatMap((s) => s.trees), up = all.filter((t) => t.planted).length, W = 420, base = 82, h = S.cities.find((c) => c.id === p.cityId), k = P.STEPS.slice(1);
  const seed = [...p.id].reduce((a, c) => a + c.charCodeAt(0), 0);
  return `<svg viewBox="0 0 ${W} 108" aria-hidden="true"><defs><linearGradient id="g${p.id}" x1="0" x2="1"><stop stop-color="${heatCSS(9)}"/><stop offset=".5" stop-color="${heatCSS(4)}"/><stop offset="1" stop-color="${heatCSS(11)}"/></linearGradient><linearGradient id="k${p.id}" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#ffe9c4"/><stop offset="1" stop-color="#fbb765"/></linearGradient></defs>
    <rect width="${W}" height="108" fill="url(#k${p.id})"/>${k.map(([s], i) => { const x = ((i + 0.5) * W) / k.length + (Math.sin(seed + i * 9) * 7), on = d[s]; return on ? `<ellipse cx="${x + 13}" cy="${base + 4}" rx="22" ry="4" fill="#5a1430" opacity=".3"/>${treeSVG(x, base + 2, 62 + Math.sin(seed * 3 + i * 5) * 9, "old", seed + i)}` : treeSVG(x, base + 2, 19, "new", i); }).join("")}
    <rect y="${base}" width="${W}" height="26" fill="url(#g${p.id})"/><path d="M0 ${base + 14}H${W}" stroke="#fff6e2" stroke-width="2.5" stroke-dasharray="14 12"/></svg>`;
}
export async function projects() {
  clean(); const all = await store.all("projects"), old = await store.all("plans").catch(() => []);
  const say = (p) => {
    const cl = S.climate[p.cityId], up = p.date && cl && p.stops ? C.upcoming(C.calendar(p, cl, args(p)))[0] : null, t = (p.stops || []).flatMap((s) => s.trees), n = t.filter((x) => x.planted).length, nx = P.STEPS.find((s) => s[0] === P.nextStep(p))[1];
    return { line: `${esc((S.cities.find((c) => c.id === p.cityId)?.city || "A city no longer here").split(",")[0])}, ${plural(t.length || option(p).trees, "tree")}${n ? `, ${fmt(n)} planted` : ""}`, next: up ? `${esc(up.title)}, ${nice(up.next)}` : `Next step: ${nx}` };
  };
  openSheet(`<h1>${all.length ? "Your projects" : "Nothing planted yet"}</h1>
    ${all.length ? `<ul class="groves">${all.map((p) => { const s = say(p); return `<li class="grove"><a href="#/p/${p.id}" aria-label="Open ${esc(p.name)}">${grove(p)}</a><div class="proj"><div><a class="t" href="#/p/${p.id}">${esc(p.name)}</a><p class="small">${s.line}</p></div><p class="nx">${s.next}</p></div><div class="inline"><button class="btn slim" data-share="${p.id}">Share</button><button class="btn slim bare" data-copy="${p.id}">Duplicate</button><button class="btn slim bare" data-del="${p.id}">Delete</button></div></li>`; }).join("")}</ul>`
      : `<figure><div class="strip">${grove({ id: "none", options: [{ trees: 0 }], stops: null, area: {}, species: [] })}</div></figure><p class="say">A project starts from a street. Search yours, or tap one on the map. It saves itself in this browser as you go.</p><div class="acts"><a class="btn sun" href="#/${S.cityId}">Find a hot street</a></div>`}
    <hr><div><h2>Move projects between computers</h2><p class="small" style="margin:6px 0 12px">Projects live only in this browser. Save a copy before you clear it or change computers.</p><div class="inline">${all.length ? `<button class="btn slim" id="exp">Save all to a file</button>` : ""}<button class="btn slim" id="imp">Open a project file</button><input type="file" id="pf" accept=".json" hidden></div></div>
    ${old.length ? `<p class="note">${plural(old.length, "plan")} from the earlier Umbra ${old.length === 1 ? "is" : "are"} still here. <button class="link" id="old">Bring ${old.length === 1 ? "it" : "them"} into projects</button></p>` : ""}
    <p class="small"><a class="link" href="#/settings">Costs and assumptions</a>, <a class="link" href="#/own">use your own city's data</a>, <a class="link" href="#/about">how it works</a></p>`);
  pad(); S.map?.home(1200); const get = (id) => all.find((p) => p.id === id);
  $$("[data-share]").forEach((b) => (b.onclick = () => shareProject(get(b.dataset.share))));
  $$("[data-copy]").forEach((b) => (b.onclick = async () => { const p = structuredClone(get(b.dataset.copy)); p.id = P.uid(); p.name = `${p.name}, copy`.slice(0, 80); p.created = p.updated = Date.now(); await store.put("projects", p); toast("Duplicated."); projects(); }));
  $$("[data-del]").forEach((b) => (b.onclick = async () => { const p = get(b.dataset.del); keepUndo(p, `deleting ${p.name}`); await store.del("projects", p.id); await projects(); toast(`Deleted ${p.name}.`, ["Undo", undoLast]); }));
  if ($("#exp")) $("#exp").onclick = () => { download(`umbra-projects-${C.iso(Date.now())}.json`, JSON.stringify({ umbra: 1, projects: all }), "application/json"); toast("Saved. Open the file here or on another computer."); };
  $("#imp").onclick = () => $("#pf").click();
  $("#pf").onchange = async (e) => {
    try { const o = JSON.parse(await e.target.files[0].text()), L = Array.isArray(o.projects) ? o.projects : [o]; let n = 0;
      for (const r of L) { const p = P.check(r); if (!p) continue; const have = await store.get("projects", p.id); if (have) { if (have.updated === p.updated) { n++; continue; } p.id = P.uid(); p.name = `${p.name} (from file)`.slice(0, 80); } await store.put("projects", p); n++; }
      if (!n) throw 0; toast(`Opened ${plural(n, "project")}.`); projects();
    } catch { toast("That file doesn't hold an Umbra project. Look for one that starts with “umbra-”."); }
  };
  if ($("#old")) $("#old").onclick = async () => {
    for (const r of old) { const s = r.scenario || r; if (!S.cities.some((c) => c.id === r.cityId)) continue; const n = s.budget || 20000; await store.put("projects", P.newProject(r.cityId, { kind: "city" }, r.name || "Earlier plan", { lambda: s.lambda ?? 2, goal: s.goal ?? null, years: s.years || 5, replant: s.replant !== false, manual: s.manual, options: ["relief", "even", "hot"].map((way, i) => ({ id: "abc"[i], way, trees: n })) })); await store.del("plans", r.id); }
    toast("Brought over."); projects();
  };
}

/* ── how it works ── */
let sc = null;
export async function about() {
  const idx = S.cities.filter((c) => !c.custom), v = (await loadCity("austin").catch(() => null))?.validation, D = M.DEFAULTS; sc ??= idx.some((c) => c.id === S.cityId) ? S.cityId : "austin";
  openSheet(`<h1>How Umbra works</h1>
    <p class="say">Umbra answers one question: with only so many trees, where do they cool the most people who need it?</p>
    <figure><div class="tabs" role="group" aria-label="City" style="flex-wrap:wrap">${idx.map((c) => `<button type="button" data-c="${c.id}" aria-pressed="${c.id === sc}">${esc(c.city.split(",")[0])}</button>`).join("")}</div><div class="strip" id="scatter" style="margin-top:12px"></div><figcaption id="slope"></figcaption></figure>
    <details open><summary>What we know about each street</summary><div>
      <p>Heat comes from Landsat 8 and 9: the temperature of the ground at about midday, on clear summer days between 2022 and 2025. We compare each spot with its city's average that day and keep the middle value. One heat reading covers 30 metres, so a street's number includes the yards and roofs beside it.</p>
      <p>Tree cover is ESA WorldCover 2021, at 10 metres. A tree planted since 2021, or a small one, may not show.</p>
      <p>People are from the Census Bureau's five-year survey (ACS 2023), by block group. 1930s grades are from Mapping Inequality.</p></div></details>
    <details><summary>How cooling is estimated</summary><div>
      <p>Hot, bare blocks have the most to gain, and the first trees do the most. In the model, adding tree cover <i>x</i> cools a block by C × (1 − e<sup>−x/${D.TAU}</sup>), where C is ${D.COOL_FLOOR}°F plus ${D.COOL_PER_HEAT}°F for each degree the block runs above average, up to ${D.COOL_CEIL}°F.</p>
      <p>You always see a range. One end is that curve. The other is the city's own pattern, the line in the chart above. Shady blocks also have less pavement, so the pattern is not proof of what new trees will do. Read the range as a fair guess, and never as a promise.</p>
      <p>It is ground temperature, which is not the same as the air you feel.</p></div></details>
    <details><summary>How a plan picks places</summary><div>
      <p>Relief is people times degrees. It counts for more where more people are poor, very young, old, or live where the 1930s maps refused loans. The “Most relief” plan buys the best next step again and again. Umbra also works out a limit that no plan could beat, and shows how close the plan gets.</p>
      <p>On each street, places are drawn ${P.SPACING} metres apart on the barest, hottest side, skipping spots that already have a tree. The satellite can't see driveways, pipes or wires, so walk each stop before digging.</p>
      <p>Student housing looks poor on paper, so where a block is mostly students, poverty counts a quarter as much.</p></div></details>
    <details><summary>How trees live or die</summary><div>
      <p>Studies of street trees found 94.9% to 96.5% survive each year (Roman and Scatena, 2011). We assume a crown needs 15 to 25 years to reach full size. When your own check-ups add up to ${C.MIN_YEARS} tree-years, your plans use your survival instead.</p>
      <p>Watering amounts follow Colorado State, Penn State and Texas A&amp;M Forest Service guides. Tree facts come from USDA PLANTS, and rain and heat by month from NOAA 1991 to 2020 normals.</p></div></details>
    <details id="validation"><summary>Has anyone checked the numbers?</summary><div>${v ? `<p>We compared Austin with American Forests' Tree Equity Score, which is built from different images. Over ${v.matched} blocks, tree cover agrees at r = ${v.canopy_pearson} and heat at r = ${v.heat_pearson}. Ours reads about ${Math.round(100 * (v.canopy_mean_ours - v.canopy_mean_tes))} points more tree cover. The other five cities have not been checked this way.</p>` : "<p>The check data didn't load.</p>"}<p>Nobody has yet measured a street before and after an Umbra plan.</p></div></details>
    <details><summary>Cities, dates and goals</summary><div class="scroll" tabindex="0"><table><thead><tr><th>City</th><th class="n">Blocks</th><th>Satellite days</th><th>Tree cover goal</th></tr></thead><tbody>${idx.map((c) => `<tr><td>${esc(c.city)}</td><td class="n">${fmt(c.n)}</td><td>${c.scenes.map((d) => d.replace(/-/g, "‑")).join(", ")}</td><td>${pct(c.goal)}<br><span class="small">${esc(c.goal_note)}</span></td></tr>`).join("")}</tbody></table></div></details>
    <details><summary>Credits and licences</summary><div class="small"><p>Landsat, USGS. Census ACS and TIGER, US Census Bureau. PLANTS, USDA. Climate normals, NOAA. All public domain.</p><p>Tree cover: © ESA WorldCover project 2021, contains modified Copernicus Sentinel data, CC BY 4.0.</p><p>Buildings and neighborhood names: © OpenStreetMap contributors, ODbL.</p><p>1930s maps: Mapping Inequality, University of Richmond, CC BY-NC-SA 4.0.</p><p>Map drawing: MapLibre GL JS, BSD 3-Clause. Type: Alegreya and Alegreya Sans by Juan Pablo del Peral, SIL Open Font License.</p></div></details>
    <div class="acts"><a class="btn" href="#/settings">Change the assumptions</a></div>`, { wide: true });
  pad(); S.map?.home(1200);
  const draw = async () => {
    const c = await loadCity(sc), F = c.features, b = M.empiricalSlope(F), W = phone() ? 360 : 620, H = phone() ? 260 : 330, L = 14, B = 34, T = 14, X = (x) => L + (W - 2 * L) * Math.min(1, x / 0.8), Y = (h) => T + (H - T - B) * (1 - (Math.max(-15, Math.min(15, h)) + 15) / 30), mx = F.reduce((a, f) => a + f.canopy, 0) / F.length, my = F.reduce((a, f) => a + f.heat, 0) / F.length, y0 = my - b * mx; if (!$("#scatter")) return;
    const big = F.length > 900 ? 0.8 : 1;
    $("#scatter").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Every block in ${esc(c.city)}: more tree cover goes with cooler ground"><defs><linearGradient id="skyg" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#ffdca0"/><stop offset="1" stop-color="#fdf3d2"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#skyg)"/>
      ${[...F].sort((a, z) => a.canopy - z.canopy).map((f) => { const x = X(f.canopy), y = Y(f.heat), r = (2.4 + f.canopy * 11) * big; return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${f.canopy > 0.3 ? "#2f8450" : heatCSS(f.heat)}" fill-opacity="${f.canopy > 0.3 ? 0.5 : 0.8}"/>${f.canopy > 0.3 ? `<circle cx="${(x - r * 0.25).toFixed(1)}" cy="${(y - r * 0.3).toFixed(1)}" r="${(r * 0.55).toFixed(1)}" fill="#5fa95a" fill-opacity=".55"/>` : ""}`; }).join("")}
      <path d="M${X(0)} ${Y(y0)}L${X(0.8)} ${Y(y0 + b * 0.8)}" stroke="#2b0f1c" stroke-width="3" stroke-linecap="round"/>
      <g font-size="16" font-weight="700" fill="#2b0f1c"><text x="${L}" y="${H - 11}">bare</text><text x="${W - L}" y="${H - 11}" text-anchor="end">80% trees</text><text x="${W - L}" y="${T + 14}" text-anchor="end">hotter ground ↑</text></g></svg>`;
    $("#slope").innerHTML = `Every dot is one of ${fmt(F.length)} blocks in ${esc(c.city.split(",")[0])}. Further right has more trees, higher up is hotter. Along the line, 10 points more tree cover goes with <b>${(-b / 10).toFixed(1)}°F cooler</b> ground.`;
  };
  await draw(); $$("[data-c]").forEach((x) => (x.onclick = () => { sc = x.dataset.c; $$("[data-c]").forEach((z) => z.setAttribute("aria-pressed", z === x)); draw(); }));
}

/* ── costs and assumptions ── */
const FIELDS = [
  ["COST_PER_TREE", "Cost of one tree", "$", "Buying, planting and two to three years of care.", 50, 1500, 10],
  ["CROWN_SQFT", "Ground one grown crown covers", " sq ft", "Bigger crowns mean fewer trees for the same shade.", 100, 1600, 10],
  ["COOL_CEIL", "Most cooling any block can get", "°F", "A lid, so the model can't promise too much.", 2, 14, 0.5],
  ["COOL_PER_HEAT", "Extra cooling per degree of heat", "°F", "How much more hot blocks gain than mild ones.", 0, 1, 0.01],
  ["COOL_FLOOR", "Cooling even a mild block gets", "°F", "What full tree cover does where it is not hot.", 0.5, 6, 0.1],
  ["TAU", "How soon extra shade stops helping", "", "Lower means the first trees do more of the work.", 0.05, 0.5, 0.01],
];
export async function settings() {
  const cur = { ...M.DEFAULTS, ...store.loadSettings() }, n = (await store.all("projects")).length;
  openSheet(`<h1>Costs and assumptions</h1><p class="say">Put in what a tree costs you. The rest shapes the cooling estimate, so change it only if you have better local numbers.</p>
    <figure><div class="strip" id="pic"></div><figcaption id="piccap" aria-live="polite"></figcaption></figure>
    <form id="sf" class="opts">${FIELDS.slice(0, 2).map(ctl).join("")}<details><summary>Cooling model</summary><div class="opts">${FIELDS.slice(2).map(ctl).join("")}</div></details></form>
    <div class="acts"><button class="btn" id="reset">Put the defaults back</button></div>
    <hr><div><h2>What is saved here</h2><p class="say" style="margin:8px 0 14px">${plural(n, "project")}, in this browser only. Nothing you make is sent to us.</p><div class="inline"><a class="btn slim" href="#/projects">See projects</a><button class="btn slim bare" id="wipe">Erase everything</button></div><div id="sure"></div></div>`);
  pad(); S.map?.home(1200);
  function ctl([k, l, u, h, a, b, s]) { return `<div class="ctl"><label for="f${k}"><span>${l}</span><b id="o${k}"></b></label><input type="range" id="f${k}" name="${k}" min="${a}" max="${b}" step="${s}" value="${cur[k]}"><p class="small">${h} Default ${u === "$" ? "$" : ""}${M.DEFAULTS[k]}${u === "$" ? "" : u}.</p></div>`; }
  const paint = () => {
    for (const [k, , u] of FIELDS) $(`#o${k}`).textContent = u === "$" ? `$${fmt(cur[k])}` : `${cur[k]}${u}`;
    const ft = 2 * Math.sqrt(cur.CROWN_SQFT / Math.PI), k = 4.6, w = ft * k, s = w / 0.62 / 1.04, W = 460, base = 214, cx = 292;
    $("#pic").innerHTML = `<svg viewBox="0 0 ${W} 260" role="img" aria-label="A crown ${Math.round(ft)} feet across beside a house and a person"><defs><linearGradient id="st" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#ffd98f"/><stop offset="1" stop-color="#fff0cf"/></linearGradient></defs><rect width="${W}" height="250" fill="url(#st)"/><circle cx="408" cy="42" r="22" fill="#fff6d8"/>
      <g><path d="M22 ${base}v-46h104v46z" fill="#fff6e6"/><path d="M12 ${base - 44}l62-38 62 38z" fill="#c9553a"/><path d="M62 ${base}v-31h18v31z" fill="#7a3040"/><path d="M34 ${base - 34}h16v14H34zM96 ${base - 34}h16v14H96z" fill="#8cc3cc"/></g>
      <ellipse cx="${cx + 14}" cy="${base + 10}" rx="${(w / 2) * 1.05}" ry="9" fill="#5a1430" opacity=".28"/><rect y="${base}" width="${W}" height="50" fill="#ee8748"/><ellipse cx="${cx + 14}" cy="${base + 10}" rx="${(w / 2) * 1.05}" ry="9" fill="#5a1430" opacity=".28"/>
      ${treeSVG(cx, base + 4, Math.min(s, 205), "new", 3)}<g fill="#2b0f1c"><circle cx="170" cy="${base - 21}" r="4"/><path d="M165 ${base + 3}v-14q0-6 5-6t5 6v14z"/></g><path d="M${cx - w / 2} ${base + 24}h${w}" stroke="#fff6e2" stroke-width="3"/><text x="${cx}" y="${base + 42}" text-anchor="middle" font-size="16" font-weight="700" fill="#2b0f1c">${Math.round(ft)} ft</text></svg>`;
    $("#piccap").innerHTML = `Forty trees like this cost <b>${money(40 * cur.COST_PER_TREE)}</b> and would one day shade about <b>${(40 * cur.CROWN_SQFT / 43560).toFixed(1)} acres</b>.`;
  };
  paint(); $("#sf").oninput = (e) => { if (!e.target.name) return; cur[e.target.name] = +e.target.value; paint(); };
  $("#sf").onchange = () => { const out = Object.fromEntries(FIELDS.map(([k]) => [k, cur[k]]).filter(([k, v]) => v !== M.DEFAULTS[k])); store.saveSettings(out); M.resetParams(); M.setParams(out); toast("Saved. Your plans now use this."); };
  $("#sf").onsubmit = (e) => e.preventDefault();
  $("#reset").onclick = () => { store.saveSettings({}); M.resetParams(); settings(); toast("Defaults are back."); };
  $("#wipe").onclick = () => { $("#sure").innerHTML = `<div class="note" style="margin-top:14px"><p>This erases every project and city you added from this browser. It can't be undone.</p><div class="inline" style="margin-top:10px"><button class="btn slim" id="yes">Erase it all</button><button class="btn slim bare" id="no">Keep everything</button></div></div>`; $("#no").onclick = () => ($("#sure").innerHTML = ""); $("#yes").onclick = async () => { await store.clearAll(); localStorage.removeItem("umbra.last"); S.cities = await cityIndex(); fillCities(); toast("Erased."); settings(); }; $("#yes").focus(); };
}

/* ── your own city ── */
export async function own() {
  const mine = S.cities.filter((c) => c.custom);
  openSheet(`<h1>Bring your own city</h1><p class="say">If your city isn't here, give Umbra a map file with blocks, wards or tracts. It needs people, tree cover and summer ground temperature for each one. The file stays in this browser.</p>
    <div class="drop" id="drop"><svg width="66" height="66" viewBox="0 0 66 66" aria-hidden="true"><path d="M8 58C8 26 26 8 58 8c0 32-18 50-50 50z" fill="#1b5a4c"/><path d="M33 44V22M23 31l10-10 10 10" stroke="#ffe14d" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg><p>Drop a GeoJSON file here</p><button class="btn sun" id="pickf">Choose a file</button><input type="file" id="gf" accept=".json,.geojson" hidden></div>
    <p class="small">Want to see the shape first? <button class="link" id="tpl">Download a sample</button> with 60 real Atlanta blocks.</p><div id="map2" aria-live="polite"></div>
    ${mine.length ? `<hr><div><h2>Cities you added</h2><ul class="list">${mine.map((c) => `<li class="inline" style="justify-content:space-between"><a class="link" href="#/${esc(c.id)}">${esc(c.city)}</a><span class="dim">${fmt(c.n)} blocks</span><button class="btn slim bare" data-rm="${esc(c.id)}">Remove</button></li>`).join("")}</ul></div>` : ""}
    <p class="note">Without street and satellite layers, your own city gets block plans, dates and a case, but no street views, tree places or crew map.</p>`);
  pad(); let gj = null, fname = ""; const box = $("#map2"), bad = (h, t) => { box.innerHTML = `<div class="note" role="alert"><h3>${h}</h3><p>${t}</p></div>`; };
  const read = async (f) => {
    if (!f) return; if (f.size > 40e6) return bad("That file is too big", "Umbra can open files up to 40 MB. Try simplifying the shapes first."); fname = f.name;
    try { gj = JSON.parse(await f.text()); } catch { return bad("Umbra can't read that file", "It needs to be GeoJSON. If you have a shapefile, export it as GeoJSON from QGIS or geojson.io."); }
    const props = gj.features?.find((x) => x.properties)?.properties; if (!props) return bad("There are no blocks in that file", "Umbra looks for a FeatureCollection of shapes with columns of data."); form(Object.keys(props), guessMapping(props));
  };
  $("#pickf").onclick = () => $("#gf").click(); $("#gf").onchange = (e) => read(e.target.files[0]); const d = $("#drop");
  d.ondragover = (e) => { e.preventDefault(); d.classList.add("over"); }; d.ondragleave = () => d.classList.remove("over"); d.ondrop = (e) => { e.preventDefault(); d.classList.remove("over"); read(e.dataTransfer.files[0]); };
  $("#tpl").onclick = async () => { const a = await loadCity("atlanta"); download("umbra-city-sample.geojson", JSON.stringify({ type: "FeatureCollection", features: a.features.slice(0, 60).map((f) => ({ type: "Feature", geometry: f.geometry, properties: { GEOID: f.id, name: f.nb || "", population: f.pop, tree_canopy_pct: +(100 * f.canopy).toFixed(1), surface_temp_f: +(112 + f.heat).toFixed(1), poverty_rate: f.pov, pct_under18: f.child, pct_65plus: f.senior, holc_grade: f.holc || "" } })) }), "application/geo+json"); };
  $$("[data-rm]").forEach((b) => (b.onclick = async () => { const c = await store.get("cities", b.dataset.rm); await store.del("cities", c.id); forget(c.id); S.cities = await cityIndex(); if (S.cityId === c.id) { S.cityId = null; S.city = null; await (await import("../app.js")).useCity("austin"); } fillCities(); own(); toast(`Removed ${c.city}.`, ["Undo", async () => { await store.put("cities", c); S.cities = await cityIndex(); fillCities(); own(); }]); }));
  function form(keys, m) {
    const opt = (s) => `<option value="">Not in my file</option>${keys.map((k) => `<option ${k === s ? "selected" : ""}>${esc(k)}</option>`).join("")}`, row = ([f, l, r]) => `<label class="ctl"><span class="lab">${esc(l)}${r ? " (needed)" : ""}</span><select class="txt" data-f="${f}">${opt(m[f])}</select></label>`;
    box.innerHTML = `<h2>Which column is which?</h2><p class="small" style="margin:6px 0 14px">${fmt(gj.features.length)} shapes in ${esc(fname)}. We guessed where we could.</p><div class="opts">${CITY_FIELDS.filter((x) => x[2]).map(row).join("")}<details><summary>Columns you can leave out</summary><div class="opts">${CITY_FIELDS.filter((x) => !x[2]).map(row).join("")}</div></details>
      <label class="ctl"><span class="lab">City name</span><input class="txt" id="cname" maxlength="60" value="${esc(fname.replace(/\.[^.]+$/, "").replace(/[-_]/g, " "))}"></label><label class="ctl"><span class="lab">Tree cover you aim for, in percent</span><input class="txt" id="cgoal" type="number" min="5" max="90" value="40"></label><div id="prev"></div><div class="acts"><button class="btn sun" id="save">Add this city</button></div></div>`;
    $("#save").onclick = async () => {
      const map = {}; $$("select[data-f]", box).forEach((s) => (map[s.dataset.f] = s.value)); const r = parseCity(gj, map, { name: $("#cname").value.trim() || "My city", absoluteHeat: "auto" });
      if (r.errors.length) { $("#prev").innerHTML = `<div class="note" role="alert">${r.errors.map((e) => `<p>${esc(e)}</p>`).join("")}</div>`; return; }
      const id = store.uid("custom"); await store.put("cities", { id, city: r.name, goal: Math.min(0.9, Math.max(0.05, +$("#cgoal").value / 100 || 0.4)), custom: true, created: Date.now(), sources: { data: `Uploaded by you (${fname})` }, scenes: [], features: r.features });
      forget(id); S.cities = await cityIndex(); fillCities(); toast(r.warnings[0] || `Added ${r.name} with ${plural(r.features.length, "block")}.`); go(`/${id}`);
    }; box.scrollIntoView({ block: "start" });
  }
}
