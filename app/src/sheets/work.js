/* Dates, the crew's list, and looking after what was planted. */
import { S, go, openSheet, frame, commit, showTrees, pad, learned, phone, choose, result, option } from "../app.js";
import * as P from "../core/project.js";
import * as C from "../core/care.js";
import * as M from "../model.js";
import { nearestStreet, metres } from "../core/ground.js";
import { ribbon, miniTree, paperMap, streetStrip } from "../draw.js";
import { careArgs } from "./look.js";
import { slug } from "./plan.js";
import { printPaper } from "./case.js";
import { $, $$, esc, fmt, pct, plural, nice, miles, toast, download, copy } from "../ui.js";

export const today = () => { const d = new Date(); return C.iso(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); };
const needPlan = (what) => { openSheet(`<h1>Choose a plan first</h1><p class="say">${what} comes from the trees in your plan, and you haven't picked one yet.</p><div class="acts"><a class="btn sun" href="#/p/${S.proj.id}/plan">Choose a plan</a></div>`); pad(); };
const month = (l) => l.map((m) => C.MONTHS[m]);
const runs = (ms) => { const s = new Set(ms), st = ms.find((m) => !s.has((m + 11) % 12)) ?? ms[0]; let e = st; while (s.has((e + 1) % 12) && (e + 1) % 12 !== st) e = (e + 1) % 12; return st === e ? C.MONTHS[st] : `${C.MONTHS[st]} to ${C.MONTHS[e]}`; };
const climateOf = (p) => S.climate[p.cityId] || S.climate.austin;

/* ── dates ── */
export async function dates() {
  const p = S.proj; if (!p.choice) return needPlan("The calendar"); const cl = S.climate[p.cityId], city = S.city.meta?.city?.split(",")[0] || S.city.city;
  if (!cl) return ownDates(p); if (!p.date) await commit((q) => { q.date = C.suggestDate(cl, today()); }, "a planting date");
  const ok = C.plantingMonths(cl), late = !ok.includes(+p.date.slice(5, 7) - 1), arg = careArgs(p), ev = C.calendar(p, cl, arg), up = C.upcoming(ev, today() > p.date ? today() : p.date, 6), [a, b] = C.gallons(p.inches, arg.texas);
  openSheet(`<h1>Three years of care<small>Good planting months in ${esc(city)}: ${runs(ok)}</small></h1>
    <div class="fields"><label>First planting day<input class="txt" type="date" id="d" value="${p.date}"></label><label>Trees a day<input class="txt" type="number" id="per" min="1" max="500" value="${p.perDay}"></label><label>Trunk, inches<input class="txt" type="number" id="inch" min="0.5" max="6" step="0.5" value="${p.inches}"></label></div>
    ${late ? `<p class="note">${C.MONTHS[+p.date.slice(5, 7) - 1]} is outside the good months, so roots get little time before the worst heat or frost. <button class="link" id="fix">Use ${nice(C.suggestDate(cl, today()))} instead</button></p>` : ""}
    <figure><div class="scroll" tabindex="0" aria-label="Three year calendar. Scroll sideways.">${ribbon(p, ev, cl, today())}</div><figcaption>Each block is a month: taller and redder is hotter, blue underneath is normal rain. Drops are waterings.</figcaption></figure>
    <p class="say">${plural(arg.trees, "tree")}, ${plural(arg.days.length, "planting day")}. Each watering is <b>${fmt(a * arg.trees)} to ${fmt(b * arg.trees)} gallons</b> in all, or ${a} to ${b} a tree.</p>
    <div class="acts"><button class="btn sun" id="ics">Add it all to your calendar</button><a class="btn" href="#/p/${p.id}/crew">Next: the crew list</a></div>
    <div><h2>Coming up</h2><ol class="list">${up.map((e) => `<li><h3>${esc(e.title)}</h3><p class="dim">${nice(e.next)}. ${esc(e.note)}</p></li>`).join("")}</ol></div>
    <p class="small">Watering intervals follow <a class="link" href="https://extension.colostate.edu/resource/care-of-recently-planted-trees/" target="_blank" rel="noopener">Colorado State</a> and <a class="link" href="https://extension.psu.edu/meeting-the-watering-needs-of-a-newly-planted-tree" target="_blank" rel="noopener">Penn State</a> Extension${arg.texas ? `, with the larger amounts <a class="link" href="https://tfsweb.tamu.edu/wp-content/uploads/2025/03/Watering-Newly-Planted-Trees.pdf" target="_blank" rel="noopener">Texas A&amp;M Forest Service</a> advises` : ""}. Soil matters: push a finger in, and wait if it is still wet. Weather is NOAA's 1991 to 2020 normal.</p>`, { wide: true });
  const set = async (k, v, l) => { await commit((q) => { q[k] = v; }, l); dates(); };
  $("#d").onchange = (e) => (/^\d{4}-\d\d-\d\d$/.test(e.target.value) ? set("date", e.target.value, "the date") : dates()); $("#per").onchange = (e) => set("perDay", Math.min(500, Math.max(1, Math.round(+e.target.value) || 20)), "trees a day"); $("#inch").onchange = (e) => set("inches", Math.min(6, Math.max(0.5, +e.target.value || 2)), "trunk size"); if ($("#fix")) $("#fix").onclick = () => set("date", C.suggestDate(cl, today()), "the date");
  $("#ics").onclick = () => { download(`${slug(p.name)}.ics`, C.toICS(p, ev), "text/calendar"); toast("Open the file to add it to Google, Apple or Outlook Calendar."); }; ground(p);
}
async function ownDates(p) {
  if (!p.date) await commit((q) => { q.date = C.addDays(today(), 30); }, "a planting date"); openSheet(`<h1>When will you plant?</h1><p class="say">There are no weather records here for a city you added yourself, so Umbra can't build the watering calendar. Set the day and the crew size for the work list.</p><div class="fields"><label>First planting day<input class="txt" type="date" id="d" value="${p.date}"></label><label>Trees a day<input class="txt" type="number" id="per" min="1" max="500" value="${p.perDay}"></label></div><div class="acts"><a class="btn sun" href="#/p/${p.id}/crew">Next: the crew list</a></div>`);
  $("#d").onchange = (e) => commit((q) => { q.date = e.target.value || q.date; }, "the date"); $("#per").onchange = (e) => commit((q) => { q.perDay = Math.min(500, Math.max(1, Math.round(+e.target.value) || 20)); }, "trees a day"); ground(p);
}
function ground(p, year = 18) { pad(); showTrees(p.stops, year); S.map?.setArea(p.area); if (p.area.kind === "street") S.map?.setStreet(p.area.lines); if (ground.last !== p.id + S.step) { ground.last = p.id + S.step; if (p.stops?.length && p.area.kind === "city") fitStops(p.stops.slice(0, 12)); else frame(); } }
const fitStops = (st) => { if (!S.map || !st.length) return; const l = st.flatMap((s) => s.trees.map((t) => t.ll)), x = l.map((q) => q[0]), y = l.map((q) => q[1]); return S.map.fit([[Math.min(...x), Math.min(...y)], [Math.max(...x), Math.max(...y)]], { pitch: 45, maxZoom: 17.2, room: phone() ? 24 : 80 }); };
const kinds = (s) => { const c = {}; s.trees.forEach((t) => t.sp && (c[t.sp] = (c[t.sp] || 0) + 1)); return Object.entries(c).map(([k, n]) => `${n} ${S.byId[k]?.name || k}`).join(", "); };
const block = (s) => S.city.features[S.city.byId.get(s.block)];

/* ── crew ── */
let day = 0;
export async function crew() {
  const p = S.proj; if (!p.choice) return needPlan("The work list"); if (S.G && !S.full) await S.ready; if (!p.stops) { if (!S.G) { openSheet(`<h1>No street list here</h1><p class="say">Umbra knows the streets only in its six built-in cities. For your own city, use the block list from the Plan step.</p><div class="acts"><a class="btn sun" href="#/p/${p.id}/plan">Back to the plan</a></div>`); return; } await choose(p.choice); }
  if (!p.stops?.length) { openSheet(`<h1>No open spots found</h1><p class="say">The local streets here are already lined with trees, or are too short. Try a wider area.</p><div class="acts"><a class="btn sun" href="#/p/${p.id}/area">Change the area</a></div>`); return; }
  if (!p.crewSeen) await commit((q) => { q.crewSeen = true; }, "opening the crew list"); const D = P.crewDays(p.stops, p.perDay); if (day >= D.length || crew.pid !== p.id) day = 0; crew.pid = p.id;
  const d = D[day], all = p.stops.reduce((a, s) => a + s.trees.length, 0), date = p.date ? C.calendar(p, climateOf(p), careArgs(p)).filter((e) => e.kind === "plant")[day]?.date : null, no = (s) => p.stops.indexOf(s) + 1;
  openSheet(`<h1>${date ? nice(date).replace(/, \d{4}$/, "") : `Day ${day + 1}`}<small>${plural(d.stops.length, "stop")}, ${plural(d.trees, "tree")}, ${miles(P.routeLength(d.stops))} from first to last</small></h1>
    ${D.length > 1 ? `<div class="inline"><button class="step" id="pv" aria-label="Day before" ${day ? "" : "disabled"}>‹</button><b>Day ${day + 1} of ${D.length}</b><button class="step" id="nx" aria-label="Day after" ${day < D.length - 1 ? "" : "disabled"}>›</button></div>` : ""}
    <div class="acts"><button class="btn sun" id="print">Print this day's sheet</button><a class="btn" href="#/p/${p.id}/case">Next: make the case</a></div>
    <p class="note">These are suggested spots: bare ground beside local streets, clear of corners. Walk them first, check who owns the strip, and call <b>811</b> before digging.</p>
    <ol class="list">${d.stops.map((s) => `<li class="stop"><span class="no">${no(s)}</span><h3>${esc(s.street)}, ${plural(s.trees.length, "tree")}<small>${esc([block(s)?.nb, kinds(s)].filter(Boolean).join(". "))}</small></h3><div class="inline" style="grid-column:2"><input class="txt" style="flex:1;min-width:160px" data-n="${s.id}" maxlength="300" placeholder="Note for the crew" aria-label="Note for stop ${no(s)}" value="${esc(s.note || "")}"><button class="btn slim" data-see="${s.id}">See it</button><button class="btn slim" data-x="${s.id}" aria-label="Remove stop ${no(s)}">Remove</button></div></li>`).join("")}</ol>
    ${p.short ? `<p class="small">${plural(p.short, "tree")} in the plan had no open spot beside a local street. Try yards, schools or parks in the same blocks.</p>` : ""}${all >= P.MAX_TREES ? `<p class="small">This lists the first ${fmt(P.MAX_TREES)} trees. Finish these, then start the next project.</p>` : ""}
    <p class="small">Tap the map to add a tree at a spot you know. It joins the nearest stop.</p>`);
  ground(p); S.map?.setStops(d.stops, { numbers: true, path: true, onPick: (s) => $(`[data-n="${s.id}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }) }); $$(".stopmark").forEach((b, i) => (b.textContent = no(d.stops[i])));
  const step = (k) => { day += k; crew(); fitStops(D[day].stops); }; if ($("#pv")) { $("#pv").onclick = () => step(-1); $("#nx").onclick = () => step(1); }
  $$("[data-n]").forEach((i) => (i.onchange = () => commit((q) => { q.stops.find((s) => s.id === i.dataset.n).note = i.value; }, "a note"))); $$("[data-see]").forEach((b) => (b.onclick = () => { if (phone()) $("#sheet").style.setProperty("--sh", "36dvh"); pad(); fitStops([p.stops.find((s) => s.id === b.dataset.see)]); }));
  $$("[data-x]").forEach((b) => (b.onclick = async () => { const s = p.stops.find((x) => x.id === b.dataset.x); if (s.trees.some((t) => t.planted)) return toast("Trees at this stop are already planted, so it stays."); if (p.stops.length === 1) return toast("This is the only stop left."); await commit((q) => { q.stops = q.stops.filter((x) => x !== s); }, "removing a stop"); crew(); toast(`Removed ${s.street}.`, ["Undo", async () => (await import("../app.js")).undoLast()]); }));
  S.onMap = async (ll) => { const n = nearestStreet(S.G, ll, 40), f = S.city.features[S.city.find(...ll)]; if (!f) return toast("That spot is outside the city."); let s = p.stops.map((x) => [metres(P.stopAt(x), ll), x]).sort((a, b) => a[0] - b[0])[0]; await commit((q) => { const t = { ll: ll.map((v) => +v.toFixed(6)), ...(q.species[0] ? { sp: q.species[0].id } : {}) }; if (s[0] < 120) s[1].trees.push(t); else q.stops.push({ id: `s${Math.max(...q.stops.map((x) => +x.id.slice(1))) + 1}`, block: f.id, street: n?.street.name || "Off street", heat: f.heat, trees: [t] }); }, "adding a tree"); crew(); toast(s[0] < 120 ? `Added a tree to stop ${no(s[1])}.` : "Added a new stop at the end of the list.", ["Undo", async () => (await import("../app.js")).undoLast()]); };
  $("#print").onclick = () => printPaper(crewPaper(p, d, day, date, no));
}
function crewPaper(p, d, k, date, no) {
  const c = {}; d.stops.forEach((s) => s.trees.forEach((t) => t.sp && (c[t.sp] = (c[t.sp] || 0) + 1))); const cl = S.climate[p.cityId], g = C.gallons(p.inches, careArgs(p).texas);
  return `<h2>${esc(p.name)}</h2><p><b>${date ? nice(date) : `Day ${k + 1}`}</b>. ${plural(d.stops.length, "stop")}, ${plural(d.trees, "tree")}, ${miles(P.routeLength(d.stops))}. Bring water: ${fmt(g[0] * d.trees)} to ${fmt(g[1] * d.trees)} gallons.</p>${paperMap(S.G, d.stops).replaceAll(/(font-weight="800" fill="#fff">)(\d+)/g, (_, a, n) => a + no(d.stops[n - 1]))}
    <p>On the truck: ${esc(Object.entries(c).map(([i, n]) => `${n} ${S.byId[i]?.name || i}`).join(", ") || p.docs.kinds || "kinds not chosen yet")}.</p>
    <table><thead><tr><th>Stop</th><th>Street</th><th>Trees</th><th>Kinds</th><th>Note</th><th>Planted</th></tr></thead><tbody>${d.stops.map((s) => `<tr><td><b>${no(s)}</b></td><td>${esc(s.street)}<br><span class="small">${P.stopAt(s).slice().reverse().map((v) => v.toFixed(5)).join(", ")}</span></td><td>${s.trees.length}</td><td>${esc(kinds(s))}</td><td>${esc(s.note || "")}</td><td>${"☐ ".repeat(Math.min(12, s.trees.length))}</td></tr>`).join("")}</tbody></table>
    <p class="small">Spots are suggestions from satellite and street maps. Check utilities (call 811), sight lines and who owns the strip. Streets: US Census TIGER/Line 2023. Made with Umbra.</p>`;
}

/* ── care ── */
export async function care() {
  const p = S.proj; if (!p.choice) return needPlan("The check-up list"); if (!p.stops && S.G) { await S.ready; await choose(p.choice); } if (!p.stops?.length) return needPlan("The check-up list");
  const T = p.stops.flatMap((s) => s.trees), pl = T.filter((t) => t.planted), sv = C.survival(T), cl = S.climate[p.cityId], up = cl && p.date ? C.upcoming(C.calendar(p, cl, careArgs(p)), today(), 1)[0] : null, stat = (t) => (!t.planted ? "todo" : { ok: "new", weak: "weak", dead: "dead" }[t.checks?.at(-1)?.s] || "new"), alive = pl.filter((t) => stat(t) !== "dead");
  const states = T.length ? Array.from({ length: Math.min(34, T.length) }, (_, i) => stat(T[Math.floor((i * T.length) / Math.min(34, T.length))])) : [], pts = [];
  if (S.G && p.area.kind === "street") { const { profile } = await import("../core/ground.js"); pts.push(...profile(S.G, p.area.lines).pts.map((x) => ({ ...x, shade: 0 }))); }
  openSheet(`<h1>${pl.length ? `${fmt(alive.length)} of ${fmt(pl.length)} doing fine` : "Did you plant today?"}<small>${pl.length ? `${plural(T.length - pl.length, "tree")} still to plant` : "Mark each stop when its trees are in the ground"}</small></h1>
    ${pts.length ? `<figure><div class="strip">${streetStrip(pts, { states: states.map((s) => (s === "todo" ? "todo" : s)), label: "Your street with planted trees" }).replace(/undefined/g, "")}</div></figure>` : ""}
    ${up ? `<p class="note"><b>${esc(up.title)}</b>, ${nice(up.next)}. ${esc(up.note)}</p>` : ""}
    <div class="ctl"><label for="cd"><span>Date of this visit</span></label><input class="txt" type="date" id="cd" value="${care.date || today()}" max="${today()}"></div>
    <ol class="list">${p.stops.slice(0, care.more ? 400 : 25).map((s, k) => { const inG = s.trees.filter((t) => t.planted).length; return `<li class="stop"><span class="no">${k + 1}</span><h3>${esc(s.street)}<small>${inG ? `${inG} of ${s.trees.length} planted` : plural(s.trees.length, "tree")}</small></h3><div class="plot">${s.trees.map((t, j) => `<button type="button" data-s="${s.id}" data-j="${j}" aria-label="Tree ${j + 1}${t.sp ? `, ${esc(S.byId[t.sp]?.name || "")}` : ""}: ${{ todo: "not planted", new: "healthy", weak: "struggling", dead: "dead" }[stat(t)]}. Tap to change.">${stat(t) === "todo" ? `<svg viewBox="0 0 36 48" aria-hidden="true"><path d="M8 46h20" stroke="#b4d4c0" stroke-width="3" stroke-linecap="round"/><path d="M18 46V24" stroke="#b4d4c0" stroke-width="2.5" stroke-dasharray="4 4"/></svg>` : miniTree(stat(t), stat(t) === "new" ? 0.9 : 0.8, j)}</button>`).join("")}</div><div class="inline" style="grid-column:1/-1">${inG < s.trees.length ? `<button class="btn slim sun" data-pl="${s.id}">Mark all planted</button>` : `<button class="btn slim" data-ok="${s.id}">All healthy today</button>`}</div></li>`; }).join("")}</ol>${p.stops.length > 25 && !care.more ? `<button class="btn slim" id="more">Show all ${p.stops.length} stops</button>` : ""}
    <p class="small">Tap a tree to go from healthy to struggling to dead. Each tap is saved with the date above.</p><hr>
    <div><h2>How well do trees survive here?</h2>${survivalBar(sv)}<p class="say" style="margin-top:10px">${!sv.checked ? `Published studies say ${pct(M.SCHED.SURV[0], 1)} to ${pct(M.SCHED.SURV[1], 1)} of street trees live through each year. Your own check-ups will show how yours compare.` : sv.ready ? `Your check-ups point to <b style="color:var(--lime)">${pct(sv.rate)}</b> a year, likely between ${pct(sv.range[0])} and ${pct(sv.range[1])}. The Plan step now uses your range.` : `${plural(sv.checked, "tree")} checked, ${sv.deaths} lost. That is ${sv.years.toFixed(1)} tree-years so far. At ${C.MIN_YEARS}, plans start using your own figure in place of the published one.`}</p></div>
    <div class="acts"><button class="btn" id="csv">Download the tree list</button><button class="btn" id="share">Share with the group</button></div>`);
  ground(p, 6); S.map?.setStops(p.stops.slice(0, 60), { numbers: true, onPick: (s) => $(`[data-s="${s.id}"]`)?.scrollIntoView({ block: "center" }) });
  const when = () => { const v = $("#cd").value; return v && v <= today() ? v : today(); }; $("#cd").onchange = () => (care.date = when());
  const mark = (t, s, d) => { t.checks = (t.checks || []).filter((c) => c.d !== d); t.checks.push({ d, s }); t.checks.sort((a, b) => (a.d < b.d ? -1 : 1)); };
  $$("[data-j]").forEach((b) => (b.onclick = async () => { const d = when(), { s, j } = b.dataset; let bad = ""; await commit((q) => { const t = q.stops.find((x) => x.id === s).trees[+j]; if (!t.planted) { t.planted = d; return; } if (d < t.planted) { bad = `It was planted on ${nice(t.planted)}, so pick a later date.`; return; } mark(t, { new: "weak", weak: "dead", dead: "ok" }[stat(t)], d); }, "a check-up"); if (bad) toast(bad); await care(); $(`[data-s="${s}"][data-j="${j}"]`)?.focus({ preventScroll: true }); }));
  $$("[data-pl]").forEach((b) => (b.onclick = async () => { const d = when(); await commit((q) => q.stops.find((x) => x.id === b.dataset.pl).trees.forEach((t) => (t.planted ||= d)), "marking trees planted"); await care(); toast("In the ground. Water them every day for two weeks."); }));
  $$("[data-ok]").forEach((b) => (b.onclick = async () => { const d = when(); await commit((q) => q.stops.find((x) => x.id === b.dataset.ok).trees.forEach((t) => { if (stat(t) !== "dead" && d >= t.planted) mark(t, "ok", d); }), "a check-up"); care(); toast("Check-up saved."); }));
  if ($("#more")) $("#more").onclick = () => { care.more = true; care(); }; $("#share").onclick = () => shareProject(p);
  $("#csv").onclick = () => download(`${slug(p.name)}-trees.csv`, ["stop,street,block,kind,lat,lon,planted,last_check,state", ...p.stops.flatMap((s, k) => s.trees.map((t) => [k + 1, `"${s.street.replace(/"/g, '""')}"`, s.block, S.byId[t.sp]?.name || "", t.ll[1], t.ll[0], t.planted || "", t.checks?.at(-1)?.d || "", { todo: "to plant", new: "healthy", weak: "struggling", dead: "dead" }[stat(t)]].join(",")))].join("\n"), "text/csv");
}
function survivalBar(sv) {
  const lo = 0.7, X = (v) => 10 + 440 * Math.max(0, Math.min(1, (v - lo) / (1 - lo))), [a, b] = M.SCHED.SURV;
  return `<svg viewBox="0 0 460 ${sv.checked ? 112 : 74}" style="width:100%;margin-top:10px" role="img" aria-label="Yearly survival: published ${pct(a, 1)} to ${pct(b, 1)}${sv.checked ? `, yours ${pct(sv.range[0])} to ${pct(sv.range[1])}` : ""}"><rect x="${X(a)}" y="26" width="${X(b) - X(a)}" height="16" rx="4" fill="#ffe14d"/><text x="${X(a) - 8}" y="40" text-anchor="end" font-size="16" fill="#eef8e6">published studies</text>${sv.checked ? `<rect x="${X(sv.range[0])}" y="56" width="${Math.max(3, X(sv.range[1]) - X(sv.range[0]))}" height="16" rx="4" fill="#c8ea52" opacity="${sv.ready ? 1 : 0.5}"/><circle cx="${X(sv.rate)}" cy="64" r="6" fill="#0b3b34" stroke="#c8ea52" stroke-width="3"/><text x="10" y="50" font-size="16" fill="#eef8e6">your trees</text>` : ""}${[0.7, 0.8, 0.9, 1].map((v) => `<text x="${X(v)}" y="${sv.checked ? 104 : 66}" text-anchor="${v === 1 ? "end" : v === 0.7 ? "start" : "middle"}" font-size="15" fill="#b4d4c0">${v * 100}% a year</text>`).join("")}</svg>`;
}
export async function shareProject(p) {
  const l = await P.toLink(p), u = `${location.origin}${location.pathname}#/open/${l.data}`; const ok = await copy(u);
  toast(!ok ? "Copying was blocked. Use Save a file in All projects instead." : l.dropped ? "Link copied. It rebuilds the tree list, but check-ups were too long for a link: send a saved file for those." : "Link copied. It holds the whole project, with nothing stored on a server.");
}
