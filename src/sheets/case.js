/* Paper: a one-page case, a street petition, a letter, and the full numbers. */
import { S, go, openSheet, commit, result, option, showTrees, frame, pad, learned } from "../app.js";
import * as P from "../core/project.js";
import * as M from "../model.js";
import * as C from "../core/care.js";
import { profile, rankStreets, percentile } from "../core/ground.js";
import { streetStrip, paperMap, years } from "../draw.js";
import { label } from "../data.js";
import { people } from "./plan.js";
import { $, $$, esc, fmt, pct, money, deg, span, plural, nice, inTen, toast, copy } from "../ui.js";

const DOCS = { case: "One-page case", petition: "Street petition", letter: "Letter", full: "Full numbers" };
export function printPaper(html) { $("#paper-out").innerHTML = html.replace(/contenteditable="[^"]*"/g, ""); requestAnimationFrame(() => window.print()); }
const day = () => new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

export async function casework(which = "case") {
  const p = S.proj; if (!DOCS[which]) which = "case"; if (!p.choice) { openSheet(`<h1>Choose a plan first</h1><p class="say">The case is written from your plan's numbers.</p><div class="acts"><a class="btn sun" href="#/p/${p.id}/plan">Choose a plan</a></div>`); return; }
  if (S.G && !S.full) await S.ready; if (!p.caseSeen) await commit((q) => { q.caseSeen = true; }, "opening the case");
  openSheet(`<h1>Make the case</h1><div class="tabs" role="tablist">${Object.entries(DOCS).map(([k, n]) => `<button role="tab" aria-selected="${k === which}" data-d="${k}">${n}</button>`).join("")}</div>
    <div class="acts"><button class="btn sun" id="print">Print or save as PDF</button><button class="btn" id="text">Copy the words</button></div><p class="small">${which === "full" ? "Every number the plan rests on, for whoever checks your work." : "Outlined parts are yours to change. They save as you type."}</p>
    <article class="paper" id="paper">${{ case: onePage, petition, letter, full }[which](p, facts(p))}</article>
    <div class="acts"><a class="btn" href="#/p/${p.id}/care">Next: look after them</a></div>`, { wide: true });
  pad(); showTrees(p.stops, 18); S.map?.setArea(p.area); if (p.area.kind === "street") S.map?.setStreet(p.area.lines); if (casework.last !== p.id) { casework.last = p.id; frame(); }
  $$("[data-d]").forEach((b) => (b.onclick = () => { history.replaceState(null, "", `#/p/${p.id}/case/${b.dataset.d}`); casework(b.dataset.d); }));
  $$("#paper [data-k]").forEach((e) => { e.setAttribute("role", "textbox"); e.addEventListener("paste", (v) => { v.preventDefault(); document.execCommand("insertText", false, v.clipboardData.getData("text/plain")); }); e.addEventListener("blur", () => { const t = e.innerText.trim(); if (t !== (p.docs[e.dataset.k] ?? e.dataset.d0)) commit((q) => { q.docs[e.dataset.k] = t.slice(0, 4000); }, "your words"); }); });
  $("#print").onclick = () => printPaper($("#paper").innerHTML); $("#text").onclick = async () => toast((await copy($("#paper").innerText.replace(/\n{3,}/g, "\n\n"))) ? "Copied." : "Copying was blocked by the browser.");
}
const edit = (p, k, d, hint = "", tag = "p") => `<${tag} contenteditable="plaintext-only" data-k="${k}" data-hint="${esc(hint)}" data-d0="${esc(d)}" aria-label="${esc(hint || k)}">${esc(p.docs[k] ?? d)}</${tag}>`;

function facts(p) {
  const o0 = option(p), r0 = result(p, o0), here = p.stops?.reduce((a, s) => a + s.trees.length, 0) || 0, n = p.stops ? here + Math.max(0, r0.g.trees - (p.placed ?? here)) : r0.g.trees, o = n === r0.g.trees ? o0 : { ...o0, trees: n }, r = result(p, o), F = r.sub, pop = F.reduce((a, b) => a + b.pop, 0), w = (k) => F.reduce((a, b) => a + b[k] * b.pop, 0) / Math.max(1, pop), city = (S.city.meta?.city || S.city.city).split(",")[0], st = p.area.kind === "street" && S.G ? profile(S.G, p.area.lines) : null;
  const where = p.area.kind === "street" ? p.area.street : p.area.kind === "city" ? city : F.length === 1 ? label(F[0]) : [...new Set(F.map((f) => f.nb).filter(Boolean))].slice(0, 3).join(", ") || "this area", rk = st ? percentile(rankStreets(S.G).sorted, st.heat ?? 0) : null;
  const heat = st?.heat ?? w("heat"), shade = st ? st.shade : w("canopy"), kinds = p.species.map((s) => S.byId?.[s.id]?.name).filter(Boolean);
  return { o, r, F, pop, w, city, st, where, rk, heat, shade, n, kinds, cost: n * M.PARAMS.COST_PER_TREE, risk: `${inTen(w("pov"))} live below the poverty line, and ${pct(w("child") + w("senior"))} are children or 65 and older` };
}
const src = () => `<p class="small"><b>Sources.</b> Ground heat: Landsat 8/9 surface temperature, USGS, ${esc((S.city.scenes || []).map((s) => s.date).join(", ") || "supplied data")}, each compared with the city mean. Tree cover: ESA WorldCover 2021 (CC BY 4.0). People: US Census Bureau, ACS 2023 five-year. Survival: Roman and Scatena 2011. Cooling is a planning estimate of ground temperature, shown as a range, and not a forecast of air temperature.</p>`;
const pic = (f, p) => (f.st ? `<div class="strip">${streetStrip(f.st.pts, { w: 640, h: 150, plant: f.n, print: true, label: "The street from end to end with planned trees" })}</div><p class="small">${esc(f.where)} from end to end. Taller, redder glow is hotter ground. Dark trees are there now, light green ones are planned.</p>` : p.stops?.length && S.G ? paperMap(S.G, p.stops.slice(0, 200), { w: 640, h: 300, numbers: false, area: p.area.kind === "poly" ? p.area.ring : null }) : "");
const nums = (f) => `<div class="nums"><div><b>${deg(f.heat)}</b><span>midday ground against the ${esc(f.city)} average</span></div><div><b>${pct(f.shade)}</b><span>${f.st ? "of the street has tree cover" : "tree cover today"}</span></div><div><b>${fmt(f.pop)}</b><span>people in the blocks around it</span></div><div><b>${span(f.r.cool)}</b><span>cooler ground there once grown</span></div></div>`;
const care = (p, f) => { const cl = S.climate[p.cityId], a = P.standing(3), s3 = f.n > 0 ? `${fmt(f.n * a[0])} to ${fmt(f.n * a[1])}` : ""; return `At published survival rates, ${s3} of the ${fmt(f.n)} trees would still stand after three years${p.replant ? ", and losses would be replaced" : ""}. ${p.date && cl ? `Planting starts ${nice(p.date)}, with a watering and check-up calendar for three years.` : "A three-year watering and check-up calendar comes with the plan."}`; };

function onePage(p, f) {
  return `<h2>${fmt(f.n)} trees for ${esc(f.where)}</h2><p class="small">${esc(f.city)}, ${day()}</p>${edit(p, "group", "", "Your group or department, and how to reach you")}
    ${pic(f, p)}${nums(f)}<h3>Why here</h3><p>${f.rk != null && f.rk >= 0.5 ? `This stretch is hotter at midday than ${Math.min(99, Math.round(f.rk * 100))} in 100 ${esc(f.city)} streets. ` : `The ground here runs ${deg(f.heat)} against the city average. `}Of the people around it, ${f.risk}. Both make heat more dangerous.</p>${edit(p, "why", "", "Add what you see: a bus stop with no shade, a school walk, a neighbor's story you have permission to share")}
    <h3>What we ask for</h3><p>${money(f.cost)} to plant and establish ${fmt(f.n)} trees, at ${money(M.PARAMS.COST_PER_TREE)} each.${f.kinds.length ? ` Kinds: ${esc(f.kinds.join(", "))}.` : ""}</p>${edit(p, "ask", "We ask the council to fund this planting and its first three years of watering.", "Your request")}
    <h3>Will they live?</h3><p>${care(p, f)}</p>${src()}`;
}
function petition(p, f) {
  return `<h2>${esc(f.where)} needs shade</h2><p class="small">A petition to the City of ${esc(f.city)}, ${day()}</p>${pic(f, p)}
    <p>At midday in summer the ground on ${esc(f.where)} runs <b>${deg(f.heat)}</b> against the city average, and trees cover <b>${pct(f.shade)}</b> of ${f.st ? "the street" : "it"}. ${fmt(f.pop)} people live in the blocks around it; ${f.risk}.</p>
    ${edit(p, "pet", `We, the undersigned, ask the city to plant ${fmt(f.n)} street trees on ${f.where} and to water them for their first three years.`, "What you are asking for")}
    <table class="sign"><thead><tr><th style="width:34%">Name</th><th style="width:40%">Street address</th><th>Signature</th></tr></thead><tbody>${"<tr><td></td><td></td><td></td></tr>".repeat(10)}</tbody></table>${edit(p, "contact", "", "Who is collecting signatures, and how to reach them")}${src()}`;
}
function letter(p, f) {
  return `<p>${day()}</p>${edit(p, "to", "Dear Council Member,", "Who the letter is to")}<p>I am writing about ${f.st ? "shade on" : "shade in"} ${esc(f.where)}. On clear summer days the ground there is ${deg(f.heat)} against the ${esc(f.city)} average at midday, and trees cover only ${pct(f.shade)} of ${f.st ? "the street" : "the area"}.</p>
    <p>${fmt(f.pop)} people live in the census blocks around it. ${esc(f.risk[0].toUpperCase() + f.risk.slice(1))}.</p><p>Planting ${fmt(f.n)} trees would cost about ${money(f.cost)}. Once grown, we estimate they would make the ground in those blocks ${span(f.r.cool)} cooler on average.</p>${edit(p, "mine", "", "Say what it is like to walk there in August")}
    ${edit(p, "lask", "Please add this street to the next planting season, with water for the first three years.", "Your request")}<p>Sincerely,</p>${edit(p, "name", "", "Your name and address")}${src()}`;
}
function full(p, f) {
  const r = f.r, o = p.options.map((x) => [x, result(p, x)]), top = [...r.alloc].map(([i, t]) => { const k = r.idx.indexOf(i); return [r.sub[k], t, r.g.steps[k] * r.step, r.g.perBG[k]]; }).sort((a, b) => b[0].pop * b[3] * M.weightOf(b[0], p.lambda) - a[0].pop * a[3] * M.weightOf(a[0], p.lambda)), v = S.city.validation, D = M.PARAMS;
  return `<h2>The numbers behind ${esc(p.name)}</h2><p class="small">${day()}</p><h3>Plans compared</h3><table><thead><tr><th>Plan</th><th class="n">Trees</th><th class="n">Cost</th><th class="n">People</th><th class="n">Cooling once grown</th><th class="n">Weighted relief</th></tr></thead><tbody>${o.map(([x, q]) => `<tr><td>${x.id === p.choice ? `<b>${P.WAYS[x.way].name} (chosen)</b>` : P.WAYS[x.way].name}</td><td class="n">${fmt(q.g.trees)}</td><td class="n">${money(q.cost)}</td><td class="n">${fmt(q.people)}</td><td class="n">${span(q.cool)}</td><td class="n">${fmt(q.g.vulnPersonDegrees)}</td></tr>`).join("")}<tr><td>Upper bound, no plan can beat it</td><td></td><td></td><td></td><td></td><td class="n">${fmt(r.ub)}</td></tr></tbody></table><p>The chosen plan reaches ${r.optimality >= 0.9999 ? "over 99.99%" : pct(r.optimality, 1)} of that bound.</p>
    <h3>Over 25 years</h3>${years(r.sched, { w: 640, h: 170, now: null, ink: "#211318", dim: "#5b454c", fill: "#5c9c3a" })}<p class="small">Band: crown growth over 15 to 25 years, survival ${r.usedOwn ? `${pct(learned(p).range[0])} to ${pct(learned(p).range[1])} a year from this project's check-ups` : "94.9% to 96.5% a year (Roman and Scatena 2011)"}, and the cooling range.</p>
    <h3>Blocks, most relief first</h3><table><thead><tr><th>Block group</th><th class="n">Trees</th><th class="n">Tree cover</th><th class="n">Cooling</th><th class="n">People</th><th class="n">Heat</th><th>1930s</th></tr></thead><tbody>${top.slice(0, 30).map(([b, t, x]) => `<tr><td>${esc(b.nb || "")}<br><span class="small">${esc(b.id)}</span></td><td class="n">${fmt(t)}</td><td class="n">${pct(b.canopy)} to ${pct(b.canopy + x, x < 0.02 ? 1 : 0)}</td><td class="n">${span(M.coolingRange(b, x, r.slope))}</td><td class="n">${fmt(b.pop)}</td><td class="n">${deg(b.heat)}</td><td>${b.holc || ""}</td></tr>`).join("")}</tbody></table>${top.length > 30 ? `<p class="small">First 30 of ${top.length}. The CSV in the Plan step has them all.</p>` : ""}
    <h3>Method</h3><p>Adding tree cover x to a block cools its ground by Cmax × (1 − e^(−x/${D.TAU})), up to a goal of ${pct(P.goalOf(S.city, p))}, with Cmax = ${D.COOL_FLOOR} + ${D.COOL_PER_HEAT} × (heat above the city mean), at most ${D.COOL_CEIL}°F. The other end of each range is this city's own slope: ${r.slope ? (-r.slope / 10).toFixed(1) : "?"}°F cooler per 10 points of tree cover across its blocks. Neither is a measured effect of planting. Relief is people × °F × (1 + ${p.lambda} × vulnerability). One tree counts as ${D.CROWN_SQFT} sq ft of grown crown.</p>
    ${v ? `<p>Austin's inputs were checked against American Forests' Tree Equity Score on ${v.matched} blocks: tree cover r = ${v.canopy_pearson}, heat r = ${v.heat_pearson}. Ours reads about ${Math.round(100 * (v.canopy_mean_ours - v.canopy_mean_tes))} points more tree cover.</p>` : "<p>This city's inputs have not been checked against an independent source.</p>"}${src()}`;
}
