/* Where the trees may go, and three ways to spend them. */
import { S, go, openSheet, frame, commit, startProject, result, option, choose, draftStops, showTrees, show, pad, blockAt, calm, phone, learned } from "../app.js";
import * as P from "../core/project.js";
import * as M from "../model.js";
import * as store from "../store.js";
import { parseSites } from "../importer.js";
import { treeSVG, years } from "../draw.js";
import { mid } from "./look.js";
import { $, $$, fmt, pct, esc, money, span, toast, plural, deg, download } from "../ui.js";

const next = (k, t) => `<div class="acts"><a class="btn sun" href="#/p/${S.proj.id}/${k}">${t}</a></div>`;
export const people = (n) => `${fmt(n)} ${n === 1 ? "person" : "people"}`;

/* ── area ── */
export async function area() {
  const p = S.proj, F = S.city.features, sh = P.areaShares(F, p.area), B = [...sh.keys()].map((i) => F[i]), pop = B.reduce((a, b) => a + b.pop, 0), heat = B.reduce((a, b) => a + b.heat * b.pop, 0) / Math.max(1, pop);
  const res = result(p, p.options[0]), room = res.room ?? 0, planted = (p.stops || []).some((s) => s.trees.some((t) => t.planted)), k = p.area.kind;
  const kind = (id, on, svg, a, b) => `<button class="opt pickrow ${on ? "on" : ""}" type="button" data-a="${id}" ${planted ? "disabled" : ""}>${svg}<span><b>${a}</b><span>${b}</span></span></button>`, ico = (d) => `<svg viewBox="0 0 52 52" aria-hidden="true"><path d="M4 48C4 20 20 4 48 4c0 28-16 44-44 44z" fill="#1b5a4c"/>${d}</svg>`;
  openSheet(`<h1>Where can trees go?<small>${k === "street" ? `Along ${esc(p.area.street)}` : k === "city" ? "The whole city" : k === "poly" ? "Inside the shape you drew" : plural(p.area.ids.length, "chosen block")}</small></h1>
    <label class="ctl"><span class="lab">Project name</span><input class="txt" id="pname" maxlength="80" value="${esc(p.name)}"></label>
    <dl class="facts"><div><dt>Live here</dt><dd>${fmt(pop)}</dd></div><div><dt>${k === "street" ? "Blocks beside it" : "Against the city"}</dt><dd>${deg(heat)}</dd></div><div><dt>Room for about</dt><dd>${fmt(room)} trees</dd></div></dl>
    ${B.length ? "" : `<p class="note">This area doesn't touch any block we have data for. Draw it again inside the city.</p>`}
    <div class="opts">${k === "street" ? kind("street", true, ico('<path d="M12 40L40 12" stroke="#ffe14d" stroke-width="6" stroke-linecap="round"/>'), "This street", "Both sides of the stretch you picked.") : ""}
      ${kind("draw", k === "poly", ico('<path d="M14 36l4-18 18-4 4 14-14 12z" fill="none" stroke="#ffe14d" stroke-width="4" stroke-linejoin="round" stroke-dasharray="6 5"/>'), k === "poly" ? "Draw it again" : "Draw a shape", "Tap around a park edge, a school or a few streets.")}
      ${kind("blocks", k === "blocks", ico('<path d="M14 14h11v11H14zM28 28h11v11H28z" fill="#ffe14d"/><path d="M28 14h11v11H28zM14 28h11v11H14z" fill="#8fc4ab"/>'), "Pick whole blocks", "Tap census blocks on the map to add or remove them.")}
      ${kind("city", k === "city", ico('<circle cx="26" cy="27" r="13" fill="none" stroke="#ffe14d" stroke-width="5"/>'), "The whole city", "Let the plan find the best blocks anywhere.")}</div>
    ${planted ? `<p class="note">Trees here are already planted, so the area is locked.</p>` : next("plan", "Next: how many trees")}
    <details ${p.siteSet ? "open" : ""}><summary>You already have a list of planting spots</summary><p class="small">Add a CSV with <b>lat, lon</b> (and capacity if you like), a CSV of block limits with <b>geoid, max_trees, exclude</b>, or GeoJSON points and no-plant shapes. Trees then only go where the file allows. It stays in this browser.</p>
      ${p.siteSet ? `<p class="note"><b>${esc(p.siteSet.name)}</b>: ${plural(Object.keys(p.siteSet.caps).length, "block")} with spots${p.siteSet.exclude?.length ? `, ${p.siteSet.exclude.length} ruled out` : ""}. <button class="link" id="nosites">Remove it</button></p>` : `<div class="drop" id="drop"><button class="btn slim" id="pick">Choose a file</button><span class="small">or drop it here</span><input type="file" id="file" accept=".csv,.txt,.json,.geojson" hidden></div>`}</details>
    <details><summary>How much shade are you aiming for?</summary><div class="ctl"><label for="goal"><span>Tree cover goal</span><b id="gv">${pct(P.goalOf(S.city, p))}</b></label><input type="range" id="goal" min="10" max="70" value="${Math.round(P.goalOf(S.city, p) * 100)}"><p class="small">${esc(S.city.meta?.goal_note || "Set when you added this city")}. Blocks at the goal get no more trees.</p></div></details>`);
  $("#pname").onchange = (e) => commit((q) => { q.name = e.target.value.trim() || q.name; }, "the new name");
  $("#goal").oninput = (e) => ($("#gv").textContent = `${e.target.value}%`); $("#goal").onchange = async (e) => { await reset((q) => { q.goal = +e.target.value / 100; }, "the goal"); area(); };
  $$("[data-a]").forEach((b) => (b.onclick = () => ({ street() { go(`/p/${p.id}/plan`); }, draw() { drawArea((ring) => setArea({ kind: "poly", ring })); }, blocks() { pickBlocks(); }, city() { setArea({ kind: "city" }); } })[b.dataset.a]()));
  sites(p); pad(); S.map?.setArea(p.area); S.map?.setStreet(k === "street" ? p.area.lines : null); if (S.layer === "plan") show("heat"); frame();
}
async function reset(fn, label) { if ((S.proj.stops || []).some((s) => s.trees.some((t) => t.planted))) return toast("Trees are already planted here, so this is locked."); await commit((q) => { fn(q); q.choice = null; q.stops = null; }, label); }
async function setArea(a) {
  await reset((q) => { const city = a.kind === "city", was = q.area.kind === "city"; q.area = a; if (city !== was) { q.options = P.newProject(q.cityId, a, "").options; q.years = city ? 5 : 1; q.perDay = city ? 80 : 20; } if (city && !/whole city/.test(q.name)) q.name = `${S.city.meta.city.split(",")[0]}, whole city`; }, "the new area");
  area();
}
/* tap corners, tap the first one again (or press Done) to close */
export function drawArea(cb) {
  if (!S.map) return toast("Drawing needs the map, which this browser can't show."); const ring = [], m = S.map; m.setArea(null); m.setStreet(null); m.setPlanned([]); show("heat");
  if (m.map.getPitch() > 20) m.fly({ pitch: 0, zoom: Math.max(13.5, Math.min(16, m.map.getZoom())) }, 700); m.map.getCanvas().style.cursor = "crosshair";
  openSheet(`<h1>Draw your area</h1><p class="say">Tap the map to put down corners. Three or more make a shape.</p><p class="big" id="n">0</p><p class="dim">corners so far</p><div class="acts"><button class="btn sun" id="done" disabled>Use this shape</button><button class="btn" id="back">Undo a corner</button><button class="btn bare" id="stop">Cancel</button></div><p class="small">Using a keyboard? Arrow keys move the map and Enter adds a corner in the middle of it.</p>`);
  if (phone()) $("#sheet").style.setProperty("--sh", "37dvh"); pad(); const paint = () => { m.setDraw(ring, true); $("#n").textContent = ring.length; $("#done").disabled = ring.length < 3; };
  const add = (ll) => { if (ring.length > 2) { const a = m.map.project(ring[0]), b = m.map.project(ll); if (Math.hypot(a.x - b.x, a.y - b.y) < 16) return fin(); } ring.push(ll.map((v) => +v.toFixed(6))); paint(); };
  const key = (e) => { if (e.key === "Enter" && document.activeElement === m.map.getCanvas()) { const c = m.map.getCenter(); add([c.lng, c.lat]); } }; document.addEventListener("keydown", key);
  const end = () => { document.removeEventListener("keydown", key); m.setDraw(null); m.map.getCanvas().style.cursor = ""; S.onMap = null; removeEventListener("hashchange", end); }; addEventListener("hashchange", end);
  const fin = () => { end(); cb(ring); }; S.onMap = add; $("#done").onclick = fin; $("#back").onclick = () => { ring.pop(); paint(); }; $("#stop").onclick = () => { end(); S.proj ? area() : go(`/${S.cityId}`); };
}
function pickBlocks() {
  const p = S.proj, ids = new Set(p.area.kind === "blocks" ? p.area.ids : p.area.kind === "city" ? [] : [...P.areaShares(S.city.features, p.area)].filter(([, s]) => s > 0.08).map(([i]) => S.city.features[i].id));
  const m = S.map; if (!m) return toast("Picking blocks needs the map, which this browser can't show.");
  openSheet(`<h1>Pick whole blocks</h1><p class="say">Tap a block on the map to add it, and again to take it out.</p><p class="big" id="n"></p><p class="dim" id="w"></p><div class="acts"><button class="btn sun" id="done">Use these blocks</button><button class="btn bare" id="stop">Cancel</button></div>`);
  if (phone()) $("#sheet").style.setProperty("--sh", "37dvh"); pad(); show("gap"); const paint = () => { const a = [...ids]; m.setArea({ kind: "blocks", ids: a }); m.setStreet(null); $("#n").textContent = a.length; $("#w").textContent = `${a.length === 1 ? "block" : "blocks"}, ${people(a.reduce((s, id) => s + S.city.features[S.city.byId.get(id)].pop, 0))}`; $("#done").disabled = !a.length; };
  S.onMap = (ll) => { const f = blockAt(ll); if (!f) return toast("That spot is outside the city."); ids.has(f.id) ? ids.delete(f.id) : ids.add(f.id); paint(); }; paint(); if (m.map.getZoom() < 13 || m.map.getPitch() > 20) m.fly({ pitch: 0, zoom: Math.max(12.8, Math.min(14.4, m.map.getZoom())) }, 700);
  $("#done").onclick = () => { S.onMap = null; show("heat"); setArea({ kind: "blocks", ids: [...ids] }); }; $("#stop").onclick = () => { S.onMap = null; show("heat"); area(); };
}
function sites(p) {
  const f = $("#file"), d = $("#drop"); if ($("#nosites")) $("#nosites").onclick = async () => { await reset((q) => { delete q.siteSet; }, "removing the file"); area(); }; if (!f) return;
  const read = async (file) => { if (!file) return; if (file.size > 2e7) return toast("That file is over 20 MB. Split it and try again."); const o = parseSites(await file.text(), file.name, S.city.features); if (o.errors.length) return toast(o.errors[0]);
    await reset((q) => { q.siteSet = { name: file.name, sitesOnly: o.sitesOnly, caps: o.caps, must: o.must, exclude: o.exclude }; }, "adding the file"); toast(`${plural(o.matched, "row")} matched${o.unmatched.length ? `, ${o.unmatched.length} skipped (${o.unmatched[0].reason})` : ""}.`); area(); };
  $("#pick").onclick = () => f.click(); f.onchange = () => read(f.files[0]); d.ondragover = (e) => { e.preventDefault(); d.classList.add("over"); }; d.ondragleave = () => d.classList.remove("over"); d.ondrop = (e) => { e.preventDefault(); d.classList.remove("over"); read(e.dataTransfer.files[0]); };
}

/* ── plan ── */
let year = 10, focus = null;
const grove = (n, max, t, surv, w = 400) => { const k = n ? Math.max(1, Math.round((22 * n) / max)) : 0, live = Math.pow((surv[0] + surv[1]) / 2, t), up = Math.round(k * live), g = 0.32 + 0.68 * Math.min(1, t / 20); return `<svg viewBox="0 0 ${w} 58" aria-hidden="true" style="display:block;width:100%;margin-top:6px">${Array.from({ length: k }, (_, i) => { const x = 10 + i * ((w - 20) / 22), dead = ((i * 7) % k) >= up; return treeSVG(x + 6, 54, dead ? 22 : 50 * g, dead ? "dead" : "new", i); }).join("")}<path d="M0 55H${w}" stroke="#e24c2a" stroke-width="5"/></svg>`; };
const toBudget = (v, hi) => { const lo = 5, x = lo * Math.pow(hi / lo, v / 1000), s = x < 60 ? 1 : x < 300 ? 5 : x < 3000 ? 50 : x < 20000 ? 500 : 5000; return Math.max(lo, Math.round(x / s) * s); }, fromBudget = (t, hi) => Math.round((1000 * Math.log(t / 5)) / Math.log(hi / 5));
export async function plan() {
  const p = S.proj, cityWide = p.area.kind === "city", F = S.city.features; if (!focus || !p.options.some((o) => o.id === focus) || plan.pid !== p.id) focus = p.choice || p.options[0].id; plan.pid = p.id;
  const first = result(p, p.options[0]); if (first.empty) { openSheet(`<h1>No blocks here yet</h1><p class="say">The area doesn't touch any block with data.</p>${next("area", "Change the area")}`); return; }
  const hi = Math.max(20, cityWide ? 500000 : Math.min(5000, first.room)), surv = learned(p).ready ? learned(p).range : M.SCHED.SURV;
  openSheet(`<h1>How will you spend your trees?<small>${esc(P.WAYS.relief.say)} The other two are what cities often do instead.</small></h1>
    <div class="ctl"><label for="n"><span>Trees you can afford</span><input class="num" id="nn" inputmode="numeric" aria-label="Number of trees" value="${fmt(p.options.find((o) => o.id === focus).trees)}"></label><input type="range" id="n" min="0" max="1000" value="${fromBudget(Math.min(hi, p.options.find((o) => o.id === focus).trees), hi)}"><div class="ends"><span id="cost"></span><span>room for ${fmt(first.room)}</span></div></div>
    <div class="ctl"><label for="yr"><span>Look ahead</span><b id="yv"></b></label><input type="range" id="yr" min="0" max="25" value="${year}"></div>
    <div class="opts" id="opts" role="radiogroup" aria-label="Plans"></div>
    <button class="btn slim" id="vary">Compare another amount</button>
    <figure><h2>Shade takes years</h2><div id="curve" style="margin-top:10px"></div><figcaption id="ct"></figcaption></figure>
    <details><summary>Who should count most?</summary><div class="ctl"><label for="lam"><span>Extra weight for people heat hits hardest</span><b id="lv">${p.lambda.toFixed(1)}</b></label><input type="range" id="lam" min="0" max="40" value="${p.lambda * 10}"><div class="ends"><span>everyone equal</span><span>most at risk first</span></div><p class="small">Counts poverty, children and older people, people of color and 1930s redlining. At 0, one degree is worth the same for everyone.</p></div><button class="btn slim" id="risk">Show who that is on the map</button></details>
    <details ${cityWide ? "open" : ""}><summary>Years of planting and lost trees</summary><div class="ctl"><label for="ys"><span>Plant over</span><b id="ysv">${plural(p.years, "year")}</b></label><input type="range" id="ys" min="1" max="10" value="${p.years}"></div><label class="inline"><input type="checkbox" id="rep" ${p.replant ? "checked" : ""} style="width:24px;height:24px;accent-color:#c8ea52"> Replace trees that die</label></details>
    <details id="proof"><summary>The numbers behind it</summary><div id="nums"></div><button class="btn slim" id="csv">Download the blocks as CSV</button></details>
    <div class="acts stick"><button class="btn sun" id="use"></button></div>`, { wide: true });
  pad(); S.map?.setArea(p.area); S.map?.setStreet(p.area.kind === "street" ? p.area.lines : null); show(cityWide ? "plan" : "heat"); frame();
  const paint = () => {
    const opts = p.options.map((o) => ({ o, r: result(p, o) })), max = Math.max(...opts.map((x) => x.r.g.trees), 1), best = Math.max(...opts.map((x) => x.r.g.vulnPersonDegrees)), cur = opts.find((x) => x.o.id === focus);
    $("#yv").textContent = year ? `year ${year}` : "planting day"; $("#cost").textContent = `about ${money(cur.o.trees * M.PARAMS.COST_PER_TREE)} at ${money(M.PARAMS.COST_PER_TREE)} a tree`;
    $("#opts").innerHTML = opts.map(({ o, r }) => { const s = P.standing(year, surv), n = [r.g.trees * s[0], r.g.trees * s[1]].map(Math.round), rel = best ? r.g.vulnPersonDegrees / best : 0;
      return `<div class="opt ${o.id === focus ? "on" : ""}" role="radio" tabindex="${o.id === focus ? 0 : -1}" aria-checked="${o.id === focus}" data-o="${o.id}"><div style="display:flex;justify-content:space-between;gap:12px;align-items:baseline"><h3 style="font-size:23px;font-weight:800">${P.WAYS[o.way].name}, ${plural(r.g.trees, "tree")}</h3><span class="dim">${money(r.cost)}</span></div>${grove(r.g.trees, max, year, surv)}
        <p style="margin-top:8px;line-height:1.3">Cools ${people(r.people)} by <b style="color:var(--lime)">${span(r.cool)}</b> once grown. ${rel > 0.995 ? "<b>Most help for those who need it.</b>" : `${Math.round(rel * 100)}% as much help as the best plan here.`}</p><p class="small">${year ? `${n[0] === n[1] ? fmt(n[0]) : `${fmt(n[0])} to ${fmt(n[1])}`} still standing in year ${year} if none are replaced.` : "All standing on planting day."}${r.g.trees < o.trees ? ` ${plural(o.trees - r.g.trees, "tree")} to spare.` : ""}</p></div>`; }).join("");
    $$("[data-o]").forEach((b) => { const pick = () => { focus = b.dataset.o; const o = p.options.find((x) => x.id === focus); $("#n").value = fromBudget(Math.min(hi, o.trees), hi); $("#n").dispatchEvent(new Event("fill")); $("#nn").value = fmt(o.trees); $("#n").style.setProperty("--v", `${$("#n").value / 10}%`); paint(); $(`[data-o="${focus}"]`).focus({ preventScroll: true }); }; b.onclick = pick; b.onkeydown = (e) => { const i = p.options.findIndex((o) => o.id === focus), d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); focus = p.options[(i + d + p.options.length) % p.options.length].id; $(`[data-o="${focus}"]`).onclick(); } }; });
    $("#use").textContent = p.choice === focus ? "Next: choose the trees" : `Use “${P.WAYS[cur.o.way].name}, ${fmt(cur.r.g.trees)}”`;
    const r = cur.r, c = r.sched.curve[year], sh = (v) => pct(v / (r.sched.fullGrown || 1)); $("#curve").innerHTML = years(r.sched, { now: year }); $("#ct").innerHTML = `${year ? `In year ${year} this plan gives between ${sh(Math.min(c.lo, c.hi))} and ${sh(Math.max(c.lo, c.hi))} of its full cooling.` : "New trees give almost no shade on day one."} ${p.replant ? `Replacing losses takes ${fmt(Math.min(...r.sched.replanted))} to ${fmt(Math.max(...r.sched.replanted))} more trees over 25 years.` : "Nothing is replaced when it dies."} ${r.usedOwn ? "Survival here comes from your own check-ups." : `Survival is the published street-tree range, ${pct(M.SCHED.SURV[0], 1)} to ${pct(M.SCHED.SURV[1], 1)} a year.`}`;
    const by = Object.fromEntries(opts.map((x) => [x.o.way, x.r]));
    $("#nums").innerHTML = `<table><tbody><tr><th>Share of the best any plan could do</th><td class="n">${r.optimality >= 0.9999 ? "over 99.99%" : pct(r.optimality, 1)}</td></tr><tr><th>Cooling delivered</th><td class="n">${fmt(r.g.personDegrees)} person-degrees</td></tr><tr><th>Blocks that get trees</th><td class="n">${fmt(r.g.blocksFunded)} of ${fmt(r.sub.length)}</td></tr><tr><th>Planted in lots of</th><td class="n">${pct(r.step, 2)} of a block's land</td></tr></tbody></table><p class="small" style="margin:10px 0">The best possible figure is worked out exactly, so the share is a proof and not a guess. The cooling itself is a model: one end of each range is our curve, the other is what this city's own blocks show. <a class="link" href="#/about">Method</a></p>`;
    if (cityWide || !S.G) S.map?.setPlan(new Map([...r.alloc.keys()].map((i) => [i, r.g.perBG[r.idx.indexOf(i)]]))); if (!S.G) show("plan");
    clearTimeout(paint.t); paint.t = setTimeout(() => { if (S.step === "plan" && !cityWide) { const keep = p.choice === focus && p.stops ? p : draftStops(p, cur.o); showTrees(keep?.stops, year, surv); } }, 90);
  };
  const setN = (t, live) => { const o = p.options.find((x) => x.id === focus), a = Math.max(1, Math.min(500000, Math.round(t) || 1)); if (locked()) return; snap ||= structuredClone(p); p.options.forEach((x) => { if (x.trees === o.trees && x !== o) x.trees = a; }); o.trees = a; $("#nn").value = fmt(a); paint(); if (!live) save(); };
  const locked = () => { const l = (p.stops || []).some((s) => s.trees.some((t) => t.planted)); if (l) toast("Trees are already planted, so this plan is locked."); return l; };
  let snap = null;
  const save = () => { const b = snap; snap = null; return commit((q) => { q.choice = null; q.stops = null; }, "the number of trees", b); };
  $("#n").oninput = (e) => { setN(toBudget(+e.target.value, hi), true); }; $("#n").onchange = save; $("#nn").onchange = (e) => { setN(+e.target.value.replace(/\D/g, "")); $("#n").value = fromBudget(Math.min(hi, Math.max(5, p.options.find((o) => o.id === focus).trees)), hi); $("#n").style.setProperty("--v", `${$("#n").value / 10}%`); };
  $("#yr").oninput = (e) => { year = +e.target.value; paint(); }; const again = async (fn, l) => { if (locked()) return plan(); await reset(fn, l); plan(); };
  $("#lam").oninput = (e) => ($("#lv").textContent = (e.target.value / 10).toFixed(1)); $("#lam").onchange = (e) => again((q) => { q.lambda = e.target.value / 10; }, "the weight"); $("#ys").oninput = (e) => ($("#ysv").textContent = plural(+e.target.value, "year")); $("#ys").onchange = (e) => commit((q) => { q.years = +e.target.value; }, "the years").then(paint); $("#rep").onchange = (e) => commit((q) => { q.replant = e.target.checked; }, "replacing trees").then(paint);
  $("#risk").onclick = () => show("risk"); $("#vary").onclick = async () => { if (p.options.length >= 5) return toast("Five plans side by side is the most that stays readable."); const o = p.options.find((x) => x.id === focus); await commit((q) => { const id = "abcdefgh".split("").find((c) => !q.options.some((x) => x.id === c)); q.options.push({ id, way: o.way, trees: Math.max(1, Math.round(o.trees / 2)) }); focus = id; }, "adding a plan"); plan(); toast("Added the same way with half the trees. Move the slider to change it."); };
  $("#use").onclick = async () => { if (p.choice !== focus) await choose(focus); if (p.choice === focus) go(`/p/${p.id}/trees`); }; $("#csv").onclick = () => download(`${slug(p.name)}-blocks.csv`, blocksCSV(p, option({ ...p, choice: focus })), "text/csv"); paint();
  if (!S.full && S.G) S.ready.then(() => S.step === "plan" && paint());
}
export const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "umbra";
export function blocksCSV(p, o) {
  const r = result(p, o), q = (s) => { let t = String(s ?? ""); if (/^[=+\-@]/.test(t) && isNaN(+t)) t = `'${t}`; return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const rows = [...r.alloc].map(([i, t]) => { const k = r.idx.indexOf(i), f = S.city.features[i], c = M.coolingRange(f, r.g.steps[k] * r.step, r.slope); return [r.g.perBG[k] * f.pop * M.weightOf(f, p.lambda), [f.id, f.nb || "", t, Math.round(t * M.PARAMS.COST_PER_TREE), (100 * f.canopy).toFixed(1), (100 * (f.canopy + r.g.steps[k] * r.step)).toFixed(1), c[0].toFixed(2), c[1].toFixed(2), f.pop, f.heat, M.vulnerability(f).toFixed(3), f.holc || ""]]; }).sort((a, b) => b[0] - a[0]);
  return [["rank", "geoid", "neighborhood", "trees", "est_cost_usd", "canopy_now_pct", "canopy_after_pct", "est_cooling_F_low", "est_cooling_F_high", "people", "heat_anomaly_F", "vulnerability", "holc"], ...rows.map((x, i) => [i + 1, ...x[1]])].map((x) => x.map(q).join(",")).join("\n");
}
