/* One street, one city, and the start screen. */
import { S, go, openSheet, frame, stretch, startProject, blockAt, result, showTrees, choose, pad, show, phone, lookAt, draftStops } from "../app.js";
import * as P from "../core/project.js";
import { rankStreets, percentile, windowStats, starters, chain } from "../core/ground.js";
import { vulnerability, studentLikely } from "../model.js";
import { streetStrip, crowd, miniTree } from "../draw.js";
import { heatCSS } from "../map/paint.js";
import { label } from "../data.js";
import * as store from "../store.js";
import * as C from "../core/care.js";
import { $, fmt, pct, esc, deg, span, miles, inTen, toast, copy, plural, nice, money } from "../ui.js";

const cityName = () => (S.city.meta?.city || S.city.city).split(",")[0];

/* ── start screen ── */
export async function welcome() {
  const el = $("#welcome"), all = await store.all("projects"), last = all.find((p) => p.id === localStorage.getItem("umbra.last")) || all[0]; let html = "";
  if (last) {
    const cl = S.climate[last.cityId], ev = last.date && cl && last.stops ? C.calendar(last, cl, careArgs(last)) : [], up = C.upcoming(ev)[0], step = P.STEPS.find((s) => s[0] === P.nextStep(last))[1];
    html += `<a class="chip dark" href="#/p/${last.id}">${miniTree("new", 0.9)}<div><b>${esc(last.name)}</b><span>${up ? `${esc(up.title)}, ${nice(up.next)}` : `Next step: ${step}`}</span></div></a>`;
  }
  if (S.city && !S.city.custom && S.full) html += starters(S.G, (x, y) => blockAt([x, y]), 1).map((r) => `<a class="chip" href="#/${S.cityId}/street/${r.i}"><svg viewBox="0 0 34 34" aria-hidden="true"><path d="M4 30C4 12 12 4 30 4c0 18-8 26-26 26z" fill="${heatCSS(r.heat)}"/></svg><div><b>Try ${esc(S.G.streets[r.i].name)}</b><span>${deg(r.heat)} at midday, few trees</span></div></a>`).join("");
  if (S.city) { const nm = esc(S.city.custom ? S.city.meta?.city || "your city" : S.city.meta.city.split(",")[0]); html += `<a class="chip" id="whole" href="#/${S.cityId}"><svg viewBox="0 0 34 34" aria-hidden="true"><path d="M2 32V14h8v18zM13 32V6h9v26zM25 32V18h7v14z" fill="#5b1026"/></svg><div><b>All of ${nm}</b><span>One budget, every block</span></div></a>`; }
  html += `<button class="chip" type="button" id="fly"><svg viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="16" fill="#0b3b34"/><path d="M13 10v14l12-7z" fill="#ffe14d"/></svg><div><b>Fly over one street</b><span>The story in 45 seconds</span></div></button>`;
  el.innerHTML = html; $("#fly").onclick = async () => (await import("../flight.js")).flight();
}
export function careArgs(p) { const days = P.crewDays(p.stops || [], p.perDay).map((d) => d.trees); return { trees: days.reduce((a, b) => a + b, 0), days, texas: ["austin", "houston"].includes(p.cityId) }; }

/* ── a street (or a block, in cities people bring themselves) ── */
let want = 20, temp = null;
export async function street() {
  const L = S.look, F = S.city.features, isSt = L.kind === "street"; let W, area, name, sub, compare, lines = null;
  if (isSt) {
    W = windowStats(L.prof, L.win); lines = stretch(L); area = { kind: "street", street: L.street.name, lines }; name = L.street.name;
    const mid = W.pts[W.pts.length >> 1]?.ll || L.prof.pts[0].ll, bg = blockAt(mid) || blockAt(L.prof.pts[0].ll); sub = [bg?.nb, cityName()].filter(Boolean).join(", ");
    const rk = rankStreets(S.G), q = percentile(rk.sorted, W.heat ?? 0); compare = q >= 0.5 ? `Hotter than <b>${Math.min(99, Math.round(q * 100))} in 100</b> streets` : `Cooler than <b>${Math.min(99, Math.round((1 - q) * 100))} in 100</b> streets`;
  } else {
    const f = F[L.i]; area = { kind: "blocks", ids: [f.id] }; name = label(f); sub = cityName(); W = { heat: f.heat, shade: f.canopy, pts: [] };
    const q = percentile(Float64Array.from(F, (x) => x.heat).sort(), f.heat); compare = q >= 0.5 ? `Hotter than <b>${Math.round(q * 100)} in 100</b> blocks` : `Cooler than <b>${Math.round((1 - q) * 100)} in 100</b> blocks`;
  }
  temp = temp && JSON.stringify(temp.area) === JSON.stringify(area) ? temp : P.newProject(S.cityId, area, name, { goal: null });
  const shares = P.areaShares(F, area), blocks = [...shares.keys()].map((i) => F[i]), pop = blocks.reduce((a, b) => a + b.pop, 0), w = (k) => blocks.reduce((a, b) => a + b[k] * b.pop, 0) / Math.max(1, pop), room = result(temp, temp.options[0]).room ?? 0;
  const most = Math.max(5, Math.min(200, room)); want = Math.min(want, most); const long = isSt && L.prof.length > L.win[1] - L.win[0] + 30;
  const body = openSheet(`
    <h1>${esc(name)}<small>${esc(sub)}</small></h1>
    <div class="verdict"><div class="big ${W.heat > 0 ? "hot" : "cool"}">${W.heat == null ? "?" : deg(W.heat).replace("°F", "°")}</div><p>${W.heat == null ? "No clear satellite reading here." : `against the ${cityName()} average, on the ground at summer midday. ${compare}.`}</p></div>
    ${isSt ? `<figure><div class="strip" id="strip"></div><figcaption id="cap"></figcaption></figure>${long ? `<div class="ctl"><label for="win">This street is ${miles(L.prof.length)} long. Slide to another stretch.</label><input type="range" id="win" min="0" max="${Math.round(L.prof.length - (L.win[1] - L.win[0]))}" step="20" value="${Math.round(L.win[0])}"></div>` : ""}` : ""}
    ${room > 4 ? `<div class="ctl"><label for="want"><span>What if you planted</span><span><b id="wn"></b> trees?</span></label><input type="range" id="want" min="5" max="${most}" value="${want}"><p class="say" id="cool" aria-live="polite"></p></div>
    <div class="acts"><button class="btn sun" id="start">Plan trees here</button><button class="btn" id="ask">Ask the city for shade</button></div>` : `<p class="note">The blocks around it already have the ${pct(S.city.goalNow)} tree cover the city aims for, so the plan would send trees elsewhere.</p><div class="acts"><a class="btn sun" href="#/${S.cityId}">See where shade is short</a></div>`}
    <hr>
    <div><h2>Who lives here</h2><p class="say" style="margin:8px 0 14px">${fmt(pop)} people live in the ${blocks.length === 1 ? "census block group" : `${blocks.length} census block groups`} ${isSt ? "along it" : "here"}. ${inTen(w("pov")).replace(/^./, (c) => c.toUpperCase())} live below the poverty line.</p>${crowd(w("child"), w("senior"), pop)}<p class="small" style="margin-top:8px">Each figure is 1 in 20 people. <span style="color:var(--sun)">Under 18: ${pct(w("child"))}</span>, <span style="color:var(--ember)">65 or older: ${pct(w("senior"))}</span>. Both groups are hit harder by heat.</p></div>
    ${blocks.some((b) => b.holc === "D" || b.holc === "C") ? `<p class="note">Federal maps in the 1930s graded this area ${blocks.some((b) => b.holc === "D") ? "D, “hazardous”" : "C, “declining”"}, which cut off home loans here.</p>` : ""}
    ${blocks.some(studentLikely) ? `<p class="small">Student housing nearby makes the poverty figure look higher than it is, so plans count it at a quarter.</p>` : ""}
    <details><summary>Where these numbers come from</summary><p class="small">Heat is the ground surface in clear summer satellite passes (${esc((S.G?.scenes || []).join(", ") || "your own data")}), each compared with the city average that day. It is not air temperature. Tree cover is a 10 m satellite map from 2021, so very young trees may be missing. People are from the Census Bureau's 2023 five-year survey. <a class="link" href="#/about">How it all works</a></p></details>
    <div class="acts"><button class="btn bare" id="share">Copy a link to this ${isSt ? "street" : "block"}</button></div>`);
  pad(); if (isSt) { S.map?.setStreet(lines); } else S.map?.select(L.i);
  const paint = () => {
    if (isSt) { $("#strip").innerHTML = streetStrip(long && brushing ? L.prof.pts : W.pts, { plant: brushing || room <= 4 ? 0 : want, brush: long && brushing ? L.win : null, total: L.prof.length, label: `${name} from end to end: average ${deg(W.heat ?? 0)}, trees over ${pct(W.shade)} of it` }); $("#cap").innerHTML = `The street from end to end. Taller, redder glow means hotter ground. Dark trees are there now and cover <b>${pct(W.shade)}</b> of it.${room > 4 ? " Light green ones are yours to try." : ""}`; }
    if (!$("#want")) return; $("#wn").textContent = want; temp.options[0].trees = want; const r = result(temp, temp.options[0]);
    $("#cool").innerHTML = r.empty || !r.g.trees ? "Too few to notice across a whole block." : `Once grown, they would cool the ground around ${plural(r.people, "person").replace("persons", "people")} by about <b style="color:var(--lime)">${span(r.cool)}</b> on average. That is a model's estimate, for the whole census block.`;
    clearTimeout(paint.t); paint.t = setTimeout(() => { if (S.step === "street" && !S.proj) { const d = draftStops(temp, temp.options[0]); showTrees(d?.stops, 18); } }, 120);
  };
  let brushing = false; paint();
  if ($("#want")) $("#want").oninput = (e) => { want = +e.target.value; paint(); };
  if ($("#win")) { const e = $("#win"); e.oninput = () => { brushing = true; const len = L.win[1] - L.win[0]; L.win = [+e.value, +e.value + len]; W = windowStats(L.prof, L.win); $("#strip").innerHTML = streetStrip(L.prof.pts, { brush: L.win, total: L.prof.length, label: "The whole street with your stretch marked" }); S.map?.setStreet(stretch(L)); }; e.onchange = async () => { await street(); $("#win")?.focus(); frame(900); }; }
  if ($("#start")) {
    const begin = async (step) => { const o = ["relief", "even", "hot"].map((way, i) => ({ id: "abc"[i], way, trees: want })); await startProject(area, `${name}${step === "case" ? "" : " trees"}`, { options: o }, step === "case" ? "plan" : "area"); };
    $("#start").onclick = () => begin(); $("#ask").onclick = async () => { await begin("case"); await choose("a"); go(`/p/${S.proj.id}/case/petition`); };
  }
  $("#share").onclick = async () => toast((await copy(location.href)) ? "Link copied." : location.href);
  const key = JSON.stringify([S.cityId, name, L.win]); if (street.last !== key || S.reframe) { street.last = key; S.reframe = false; frame(1700, { bearing: isSt ? along(lines) : -18 }); }
}
/* look along the street, so its length runs across the screen */
function along(lines) { const l = lines[0], a = l[0], b = lines.at(-1).at(-1); let g = (Math.atan2((b[0] - a[0]) * Math.cos(a[1] * 0.01745), b[1] - a[1]) * 180) / Math.PI - 68; while (g > 90) g -= 180; while (g < -90) g += 180; return Number.isFinite(g) ? g : -18; }

/* ── the whole city ── */
export async function city() {
  street.last = null; S.look = null; const c = S.city, F = c.features, list = (g) => F.filter((f) => f.holc === g), mean = (x, k) => x.reduce((a, f) => a + f[k], 0) / x.length;
  const A = list("A"), D = list("D"), gap = A.length > 9 && D.length > 9 ? mean(D, "heat") - mean(A, "heat") : null;
  const body = openSheet(`<h1>${esc(cityName())}<small>${fmt(F.reduce((a, f) => a + f.pop, 0))} people in ${fmt(F.length)} census block groups</small></h1>
    <p class="say">Search a street, tap one on the map, or start with one of these. They are the hottest streets with few trees, one per neighborhood, where plenty of people live.</p>
    <ol class="list" id="hot">${c.custom ? "" : `<li class="dim">Reading the ground…</li>`}</ol>
    ${gap != null ? `<div><h2>The map from the 1930s still shows</h2><p class="say" style="margin-top:8px">Blocks once graded D run <b style="color:var(--ember)">${gap.toFixed(1)}°F hotter</b> than blocks graded A, with ${pct(mean(D, "canopy"))} tree cover against ${pct(mean(A, "canopy"))}.</p><button class="btn slim" id="hist" style="margin-top:12px">Show it on the map</button></div>` : ""}
    <hr><div><h2>Plan for the whole city</h2><p class="say" style="margin:8px 0 14px">For a forestry office with one budget and ${fmt(F.length)} blocks to choose between.</p><div class="acts"><button class="btn sun" id="all">Plan all of ${esc(cityName())}</button><button class="btn" id="draw">Draw an area</button></div></div>`);
  pad(); frame(1500);
  $("#all").onclick = () => startProject({ kind: "city" }, "", {}, "plan"); $("#draw").onclick = async () => { const { drawArea } = await import("./plan.js"); drawArea(async (ring) => startProject({ kind: "poly", ring }, `${blockAt(mid(ring))?.nb || cityName()} trees`, {}, "area")); };
  if ($("#hist")) $("#hist").onclick = () => { show("history"); if (phone()) { $("#sheet").style.setProperty("--sh", "34dvh"); pad(); }
    const G = F.filter((f) => f.holc).map((f) => f.c), at = (k, fn) => fn(...G.map((x) => x[k])); S.map?.fit([[at(0, Math.min), at(1, Math.min)], [at(0, Math.max), at(1, Math.max)]], { ms: 1800, pitch: S.tilt === false ? 0 : 30, bearing: 0, maxZoom: 14, room: 20 }); };
  if (c.custom) { const h = F.map((f, i) => [f, i]).sort((a, b) => b[0].heat - a[0].heat).slice(0, 6); $("#hot").innerHTML = h.map(([f]) => item(`#/${S.cityId}/block/${encodeURIComponent(f.id)}`, label(f), `${pct(f.canopy)} tree cover`, f.heat)).join(""); return; }
  await S.ready; if (!$("#hot") || S.step !== "city") return;
  $("#hot").innerHTML = starters(S.G, (x, y) => blockAt([x, y]), 6).map((r) => item(`#/${S.cityId}/street/${r.i}`, S.G.streets[r.i].name, r.nb, r.heat)).join("") || "<li>No street stands out. Search for yours above.</li>";
}
export const mid = (r) => [r.reduce((a, p) => a + p[0], 0) / r.length, r.reduce((a, p) => a + p[1], 0) / r.length];
const item = (href, a, b, h) => `<li><a class="hit" href="${href}"><i style="background:${heatCSS(h)}"></i><div><b>${esc(a)}</b><span>${esc(b)}</span></div><em>${deg(h)}</em></a></li>`;
