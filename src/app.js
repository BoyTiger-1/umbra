/* The controller: one window, one map, one sheet at a time. */
import * as M from "./model.js";
import * as store from "./store.js";
import { cityIndex, loadCity } from "./data.js";
import { load as loadGround, rankStreets, profile, hotStretch, chain, walk } from "./core/ground.js";
import * as P from "./core/project.js";
import * as C from "./core/care.js";
import { $, toast, esc } from "./ui.js";
import { createMap, canDraw, calm } from "./map/map.js";
import { heatRamp, HOLC } from "./map/paint.js";
import { treeSVG } from "./draw.js";

export const S = { cities: [], cityId: null, city: null, G: null, full: false, map: null, look: null, proj: null, step: null, layer: "heat", climate: null, species: null, B: null };
export const phone = () => innerWidth <= 760;
const undo = [];
let sheetFns = {}, routeId = 0;
export const setSheets = (f) => (sheetFns = f);

/* ── start ── */
export async function boot(firstCity) {
  const [cities, climate, species] = await Promise.all([cityIndex(), fetch("data/climate.json").then((r) => r.json()), fetch("data/species.json").then((r) => r.json())]);
  S.cities = cities; S.climate = climate.cities; S.species = species.species; S.byId = Object.fromEntries(S.species.map((s) => [s.id, s]));
  fillCities();
  const id = cities.some((c) => c.id === firstCity) ? firstCity : "austin";
  S.start = await fetch(`data/ground/${cities.find((c) => c.id === id)?.custom ? "austin" : id}.buildings.json`).then((r) => r.json());
  if (canDraw()) {
    try { S.map = await createMap($("#map"), { center: S.start.c, ...homeCam() }); S.map.click = (ll, e) => S.onMap?.(ll, e); S.onMap = pickPlace; }
    catch (e) { console.warn("map", e); S.map = null; }
  }
  if (!S.map) { document.body.classList.add("nomap"); toast("This browser can't draw the 3D map, so Umbra shows the lists and sheets without it."); }
  await useCity(id);
}
export const homeCam = () => (phone() ? { zoom: 14.9, pitch: 56, bearing: -20 } : { zoom: 15.7, pitch: 60, bearing: -22 });
export function fillCities() { $("#city").innerHTML = S.cities.map((c) => `<option value="${esc(c.id)}">${esc(c.city.split(",")[0])}</option>`).join("") + `<option value="+own">Add your own…</option>`; if (S.cityId) $("#city").value = S.cityId; }

let cityP = Promise.resolve();
export function useCity(id) { return (cityP = cityP.catch(() => {}).then(() => (S.cityId === id && S.city ? S.city : openCity(id)))); }
async function openCity(id) {
  const city = await loadCity(id); S.city = city; S.cityId = id; S.G = null; S.full = false; S.look = null; $("#city").value = id; store.lastCity(id);
  city.find = P.locate(city.features); city.goalNow = city.meta?.goal ?? city.goal ?? 0.4;
  S.map?.setCity(city); show("heat");
  if (city.custom) { S.B = null; S.full = true; credits(); return city; }
  const g = loadGround(id), B = fetch(`data/ground/${id}.buildings.json`).then((r) => r.json()).catch(() => null), still = () => S.cityId === id;
  S.ready = (async () => {
    S.G = await g.meta; if (!still()) return; S.map?.setStreets(S.G);
    const [b] = await Promise.all([B, g.heat]); if (!still()) return; S.B = b; S.map?.setHeat(S.G); S.map?.setBuildings(b);
    await g.full; if (!still()) return; S.full = true; S.map?.setTrees(S.G);
    setTimeout(() => still() && rankStreets(S.G), 60);
  })();
  await g.meta; S.G = await g.meta; credits();
  return city;
}
const credits = () => { $("#credits").textContent = S.city.custom ? "Your own data" : "Heat: Landsat 8/9 (USGS). Trees: ESA WorldCover, CC BY 4.0. Streets, water, people: US Census. Buildings and names © OpenStreetMap contributors. Map: MapLibre."; };

/* ── places ── */
export const blockAt = (ll) => S.city.features[S.city.find(ll[0], ll[1])];
export function lookAt(street, near = null) {
  const prof = profile(S.G, street.lines), LONG = 800; let win = hotStretch(prof, LONG);
  if (near && prof.length > LONG * 1.4) { const c = prof.pts.reduce((a, p) => (dist(p.ll, near) < dist(a.ll, near) ? p : a)).d; win = [Math.max(0, Math.min(prof.length - LONG, c - LONG / 2)), 0]; win[1] = win[0] + LONG; }
  S.look = { kind: "street", street, prof, win }; return S.look;
}
const dist = (a, b) => Math.hypot((a[0] - b[0]) * 0.87, a[1] - b[1]);
/* the chosen stretch as lines, for the map and for a project's area */
export function stretch(look) {
  const { prof, win, street } = look; if (win[0] <= 0 && win[1] >= prof.length) return chain(street.lines);
  const by = new Map(); for (const p of prof.pts) if (p.d >= win[0] && p.d <= win[1]) { if (!by.has(p.li)) by.set(p.li, []); by.get(p.li).push(p.ll.map((v) => +v.toFixed(6))); }
  return [...by.values()].filter((l) => l.length > 1);
}
async function pickPlace(ll) {
  if (document.body.classList.contains("flying")) return;
  if (S.city.custom) { const f = blockAt(ll); if (f) go(`/${S.cityId}/block/${encodeURIComponent(f.id)}`); return; }
  if (!S.full) await S.ready;
  const { nearestStreet } = await import("./core/ground.js"), z = S.map.map.getZoom(), hit = nearestStreet(S.G, ll, Math.max(35, 30000 / 2 ** (z - 5) * 4));
  if (!hit || !hit.street.inCity) { toast(`That spot is outside ${S.city.meta.city.split(",")[0]}. Tap a street inside the city.`); return; }
  S.near = ll; go(`/${S.cityId}/street/${hit.street.i}`);
}

/* ── hash routes ── */
export const go = (path) => { const h = "#" + path; if (location.hash === h) route(); else location.hash = h; };
export async function route() {
  const me = ++routeId, raw = decodeURI(location.hash.slice(1) || "/"), [path, qs = ""] = raw.split("?"), a = path.split("/").filter(Boolean), q = new URLSearchParams(qs);
  const stale = () => me !== routeId;
  try {
    if (!a.length) return home();
    if (a[0] === "p") {
      const p = await store.get("projects", a[1]); if (stale()) return; if (!p) { toast("That project isn't saved in this browser."); return go("/projects"); }
      await useCity(p.cityId); if (stale()) return; S.proj = p; localStorage.setItem("umbra.last", p.id); await sheet(a[2] || P.nextStep(p), a[3]); return;
    }
    if (a[0] === "open") { const p = await P.fromLink(a[1]).catch(() => null); if (!p) { toast("That link is damaged. Ask for it again."); return go("/"); } return adopt(p, "Opened a shared project. Changes stay in this browser."); }
    if (["projects", "about", "settings", "own"].includes(a[0])) { S.proj = null; await sheet(a[0], a[1]); return; }
    // links from the earlier version of the app
    if (a[0] === "city") { const s = (await import("./scenario.js")).fromQuery(q, await useCity(a[1])); return startProject({ kind: "city" }, "", { lambda: s.lambda, goal: s.goal, years: s.years, replant: s.replant, manual: s.manual, options: ["relief", "even", "hot"].map((way, i) => ({ id: "abc"[i], way, trees: s.budget })) }, "plan"); }
    if (a[0] === "block") return go(a[2] ? `/${a[1]}/block/${a[2]}` : `/${a[1] || "austin"}`);
    if (["plans", "compare", "report"].includes(a[0])) return go("/projects"); if (a[0] === "method") return go("/about"); if (a[0] === "import") return go("/own");
    if (S.cities.some((c) => c.id === a[0])) {
      await useCity(a[0]); if (stale()) return; S.proj = null;
      if (a[1] === "street" && S.G) { await S.ready; if (stale()) return; const st = S.G.streets[+a[2]]; if (st?.name) { if (S.look?.street !== st || S.near) lookAt(st, S.near); S.near = null; return void (await sheet("street")); } }
      if (a[1] === "block") { const i = S.city.byId.get(a[2]); if (i != null) { if (!S.G) { S.look = { kind: "block", i }; return void (await sheet("street")); } await S.ready; const near = await nearBlock(i); if (near) { S.near = S.city.features[i].c; return go(`/${a[0]}/street/${near.i}`); } } }
      return void (await sheet("city"));
    }
    toast("That page doesn't exist, so here is the start."); go("/");
  } catch (e) { console.error(e); document.body.classList.remove("home"); openSheet(`<h1>That didn't load</h1><p class="say">${esc(e.message)}</p><div class="acts"><button class="btn sun" onclick="location.reload()">Try again</button><a class="btn" href="#/">Start screen</a></div>`); }
}
async function nearBlock(i) { const { nearestStreet } = await import("./core/ground.js"); return nearestStreet(S.G, S.city.features[i].c, 600)?.street; }

function home() {
  S.proj = null; S.step = null; S.look = null; document.body.classList.add("home"); document.body.classList.remove("wide", "has-row", "sheeted"); $("#sheet").hidden = true; $("#row").hidden = true; document.title = "Umbra · find your street, plan its shade";
  clean(); show("heat"); S.map?.setPad({}); sheetFns.welcome?.();
  if (S.map && S.B && !document.body.classList.contains("flying")) S.map.fly({ center: S.B.c, ...homeCam() }, S.moved ? 1800 : 0); S.moved = true;
}
export function clean() { const m = S.map; if (!m) return; m.setStreet(null); m.setArea(null); m.setPlanned([]); m.setStops(null); m.setDraw(null); m.select(null); m.setPlan(null); S.onMap = S.proj ? null : pickPlace; m.map.getCanvas().style.cursor = ""; }

/* ── sheets ── */
export async function sheet(name, arg) {
  const steps = P.STEPS.map((s) => s[0]), fresh = S.step !== name; S.step = name; S.moved = true;
  document.body.classList.remove("home"); document.body.classList.toggle("has-row", !!S.proj); row(); if (fresh) { clean(); if (S.layer === "plan" && name !== "plan") show("heat"); }
  if (S.proj && name === "street") name = "area";
  await sheetFns[name]?.(arg); if (fresh) { $("#body").scrollTop = 0; $("#sheet").focus({ preventScroll: true }); }
  if (S.proj && steps.includes(S.step)) document.title = `${S.proj.name} · Umbra`;
}
export function openSheet(html, { wide = false, tall = false } = {}) {
  const sh = $("#sheet"), was = sh.hidden, k = $("#body").scrollTop; document.body.classList.toggle("wide", wide); document.body.classList.add("sheeted"); sh.hidden = false; $("#body").innerHTML = html;
  if (was) sh.style.setProperty("--sh", ""); else $("#body").scrollTop = k; if (tall && phone()) sh.style.setProperty("--sh", "74dvh"); pad(); fillRanges($("#body")); return $("#body");
}
export function pad() {
  const sh = $("#sheet"); if (!S.map) return; const r = $("#row").hidden ? 0 : $("#row").offsetHeight; sh.style.transition = "none"; const wide = parseFloat(getComputedStyle(sh).width); sh.offsetWidth; sh.style.transition = "";
  S.map.setPad(sh.hidden ? { bottom: r } : phone() ? { top: 120, bottom: Math.min(innerHeight * 0.7, sh.offsetHeight + r) } : { right: wide + 20, bottom: r + 10, top: 80 });
}
export const fillRanges = (root) => root.querySelectorAll("input[type=range]").forEach((r) => { const f = () => r.style.setProperty("--v", `${(100 * (r.value - r.min)) / (r.max - r.min)}%`); f(); r.addEventListener("input", f); });

/* the row of trees: a step you have done has grown */
export function row() {
  const el = $("#row"), p = S.proj; el.hidden = !p; if (!p) return; const d = P.done(p), nx = P.nextStep(p);
  const seen = row.seen?.id === p.id ? row.seen.d : null;
  el.innerHTML = `<div class="who"><b title="${esc(p.name)}">${esc(p.name)}</b><a class="link" href="#/projects"><span>All projects</span></a></div><ol>${P.STEPS.slice(1).map(([k, n], i) => { const ok = d[k], cur = S.step === k; return `<li><a href="#/p/${p.id}/${k}" ${cur ? 'aria-current="step"' : ""} aria-label="${n}${ok ? ", done" : k === nx ? ", next" : ""}"><svg viewBox="0 0 64 60" aria-hidden="true"><g class="tree ${ok && seen && !seen[k] ? "sway" : ""}">${ok ? treeSVG(32, 46, 45, cur ? "new" : "old", i + 2) : `${treeSVG(32, 46, 28, "new", i)}<path d="M41 46V22" stroke="#b4d4c0" stroke-width="2"/>`}</g>${cur ? '<circle cx="32" cy="46" r="7" fill="#ffe14d" stroke="#0b3b34" stroke-width="3"/>' : ""}</svg>${n}</a></li>`; }).join("")}</ol>`;
  row.seen = { id: p.id, d };
}

/* ── projects: every change is saved; undo keeps the last 40 ── */
export async function commit(fn, label, before) {
  const p = S.proj; undo.push([p.id, before || structuredClone(p), label]); if (undo.length > 40) undo.shift();
  fn(p); p.updated = Date.now(); await store.put("projects", p); row(); return p;
}
export async function undoLast() {
  const u = undo.pop(); if (!u) return toast("Nothing to undo."); await store.put("projects", u[1]); toast(`Undone${u[2] ? `: ${u[2]}` : ""}.`);
  if (S.proj?.id === u[0]) { S.proj = u[1]; sheet(S.step); } else if (S.step === "projects") sheet("projects"); else go(`/p/${u[0]}`);
}
export const keepUndo = (p, label) => undo.push([p.id, structuredClone(p), label]);
export const lockedPlan = (p) => (p.stops || []).some((s) => s.trees.some((t) => t.planted));
export async function startProject(area, name, extra = {}, step) {
  const city = S.city.meta?.city || S.city.city, p = P.newProject(S.cityId, area, name || `${city.split(",")[0]}, whole city`, extra);
  await store.put("projects", p); S.proj = p; go(`/p/${p.id}/${step || P.nextStep(p)}`); return p;
}
export async function adopt(p, msg) {
  if (!S.cities.some((c) => c.id === p.cityId)) { toast("That project uses a city that isn't in this browser."); return go("/projects"); }
  const have = await store.get("projects", p.id); if (have && have.updated !== p.updated) { p.id = P.uid(); p.name = `${p.name} (shared)`.slice(0, 80); }
  await store.put("projects", p); if (msg) toast(msg); history.replaceState(null, "", `#/p/${p.id}`); return route();
}

/* ── results, remembered while nothing they depend on changes ── */
const memo = new Map(), spotMemo = new Map();
function spotsFor(p) { if (p.area.kind !== "street" || !S.G || !S.full) return null; const k = p.cityId + JSON.stringify(p.area.lines); if (!spotMemo.has(k)) { if (spotMemo.size > 30) spotMemo.clear(); spotMemo.set(k, P.spotsAlong(S.G, S.city, p)); } return spotMemo.get(k); }
export function learned(p) { const s = C.survival((p.stops || []).flatMap((x) => x.trees)); return s; }
export function result(p, o) {
  const sv = learned(p), use = sv.ready && !p.published ? sv.range : null, spots = spotsFor(p), k = JSON.stringify([!!spots, p.cityId, p.area.kind === "city" ? "c" : p.area, o.way, o.trees, p.lambda, p.goal, p.years, p.replant, p.manual, p.siteSet, use, M.PARAMS]);
  if (memo.has(k)) return memo.get(k); if (memo.size > 60) memo.clear();
  const r = P.evaluate(S.city, p, o, { survival: use, spots }); r.usedOwn = !!use; memo.set(k, r); return r;
}
export const option = (p) => p.options.find((o) => o.id === p.choice) || p.options[0];
const drafts = new Map();
export function draftStops(p, o) {
  if (!S.G || !S.full) return null; const r = result(p, o); if (r.empty || !r.g.trees) return null; const k = r; if (drafts.has(k)) return drafts.get(k); if (drafts.size > 20) drafts.clear();
  const d = P.makeStops(S.G, S.city, p, r); drafts.set(k, d); return d;
}
export async function choose(id) {
  const p = S.proj, planted = (p.stops || []).some((s) => s.trees.some((t) => t.planted)); if (S.G && !S.full) await S.ready;
  if (planted && p.choice !== id) return toast("Some of these trees are already planted, so the plan is locked. Start a new project for a new plan.");
  const o = p.options.find((x) => x.id === id), d = planted ? null : draftStops(p, o);
  await commit((q) => { q.choice = id; if (!planted) { q.stops = d ? P.assignSpecies(d.stops, q.species) : null; q.short = d?.short || 0; q.placed = d?.placed || 0; q.crewSeen = false; } }, "choosing a plan");
}
/* move the map to whatever the current project or street is */
export function frame(ms = 1500, opt = {}) {
  const m = S.map; if (!m) return; const p = S.proj, b = [Infinity, Infinity, -Infinity, -Infinity], add = ([x, y]) => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); };
  if (p) { if (p.area.kind === "city") return m.home(ms); if (p.area.kind === "street") p.area.lines.flat().forEach(add); else if (p.area.kind === "poly") p.area.ring.forEach(add); else p.area.ids.forEach((id) => { const f = S.city.features[S.city.byId.get(id)]; const g = f.geometry; (g.type === "Polygon" ? [g.coordinates] : g.coordinates).forEach((q) => q[0].forEach(add)); }); }
  else if (S.look?.kind === "street") stretch(S.look).flat().forEach(add); else if (S.look) { const g = S.city.features[S.look.i].geometry; (g.type === "Polygon" ? [g.coordinates] : g.coordinates).forEach((q) => q[0].forEach(add)); } else return m.home(ms);
  return m.fit([[b[0], b[1]], [b[2], b[3]]], { ms, pitch: S.tilt === false ? 0 : 52, maxZoom: 16.8, bearing: opt.bearing ?? -18, room: phone() ? 20 : 50 });
}
/* planned trees on the map; year 0..25 lets the plan step show growth and loss */
export function showTrees(stops, year = 14, surv = M.SCHED.SURV) {
  if (!S.map) return; const live = Math.pow((surv[0] + surv[1]) / 2, year), list = [];
  (stops || []).flatMap((s) => s.trees).forEach((t, i) => { const dead = t.checks?.at(-1)?.s === "dead", u = Math.abs(Math.sin(i * 78.233) * 43758.5453) % 1; if (!dead && u <= live) list.push({ ll: t.ll, r: 6.2, g: 0.35 + 0.65 * Math.min(1, year / 20) }); });
  S.map.setPlanned(list);
}

/* ── what the map shows ── */
export const LAYERS = { heat: ["heat", "Midday ground heat", "How much hotter or cooler than the city average"], shade: ["shade", "Tree cover", "Where the satellite sees trees"], gap: ["the shade gap", "Shade gap", "How far each block is from the canopy goal"], risk: ["who is at risk", "Who heat hits hardest", "Poverty, age, race and 1930s redlining, by block"], history: ["1930s redlining", "1930s redlining maps", "Grades drawn by the Home Owners' Loan Corporation"], plan: ["the plan", "The plan", "Blocks that get trees, darker for more cooling"] };
export function show(l) {
  S.layer = l; S.map?.show(l); $("#layers").innerHTML = `Map shows <b>${LAYERS[l][0]}</b>`;
  const bar = (bg, a, b, c) => `${a}<div class="bar" style="background:${bg}"></div><div class="e"><span>${b}</span><span>${c}</span></div>`;
  $("#legend").innerHTML = l === "heat" ? bar(heatRamp(), `<b>Midday ground heat</b>, against the city average`, "10°F cooler", "16°F hotter")
    : l === "shade" ? `<span class="k"><i style="background:#185c3e"></i>Tree cover, 2021 satellite map</span>`
    : l === "gap" ? bar("linear-gradient(90deg,#fbc568,#e24c2a,#680e36)", "<b>Shade gap</b> to the canopy goal", "small", "large") + `<span class="k"><i style="background:#2c7a60"></i>already there</span>`
    : l === "risk" ? bar("linear-gradient(90deg,#f4e2be,#78145c)", "<b>Who heat hits hardest</b>", "lower", "higher")
    : l === "history" ? Object.entries(HOLC).map(([k, c]) => `<span class="k"><i style="background:${c}"></i>${{ A: "A “best”", B: "B", C: "C", D: "D “hazardous”" }[k]}</span>`).join("")
    : bar("linear-gradient(90deg,#78d6aa,#08544a)", "<b>The plan</b>: cooling for each block", "a little", "3°F or more");
}
export { calm };
