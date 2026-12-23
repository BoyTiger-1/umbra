/* Start-up, search, and everything that floats over the map. */
import * as M from "./model.js";
import * as store from "./store.js";
import { S, boot, route, go, useCity, setSheets, LAYERS, show, pad, undoLast, phone, blockAt, fillCities } from "./app.js";
import { searchStreets, starters, profile, nearestStreet } from "./core/ground.js";
import { heatCSS } from "./map/paint.js";
import { leafShadows } from "./draw.js";
import { label } from "./data.js";
import { $, $$, esc, deg, pct, toast } from "./ui.js";
import { welcome, street, city } from "./sheets/look.js";
import { area, plan } from "./sheets/plan.js";
import { trees } from "./sheets/trees.js";
import { dates, crew, care } from "./sheets/work.js";
import { casework } from "./sheets/case.js";
import { projects, about, settings, own } from "./sheets/more.js";

setSheets({ welcome, street, city, area, plan, trees, dates, crew, case: casework, care, projects, about, settings, own });
M.setParams(store.loadSettings()); leafShadows();

/* ── search ── */
const q = $("#q"), hits = $("#hits"), form = $("#search"); let cur = -1, rows = [];
const midOf = (s) => { const l = s.lines[s.lines.length >> 1]; return l[l.length >> 1]; };
const seen = new WeakMap();
function heatOf(s) { if (!S.full || !S.G?.heat) return null; if (!seen.has(s)) { const p = profile(S.G, s.lines); seen.set(s, { heat: p.heat, shade: p.shade, mid: p.pts[p.pts.length >> 1].ll }); } return seen.get(s); }
function item(r, i) {
  return `<button type="button" class="hit" role="option" id="hit${i}" aria-selected="${i === cur}" data-i="${i}" tabindex="-1">${r.icon || `<i style="background:${heatCSS(r.heat)}"></i>`}<div><b>${esc(r.name)}</b><span>${esc(r.sub)}</span></div>${r.heat == null ? "" : `<em>${deg(r.heat)}</em>`}</button>`;
}
const LEAF = '<svg width="20" height="36" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="#ffe14d"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5" stroke="#ffe14d" stroke-width="2.4"/></svg>';
function streetRow(s) { const w = heatOf(s), nb = blockAt(w?.mid || midOf(s))?.nb; return { name: s.name, sub: [nb, w && `${pct(w.shade)} tree cover`].filter(Boolean).join(", ") || "Street", heat: w?.heat ?? null, run: () => go(`/${S.cityId}/street/${s.i}`) }; }
function find() {
  if (!S.city) return; const t = q.value.trim(); let cap = ""; rows = [];
  if (S.city.custom) {
    const F = S.city.features, w = t.toLowerCase(); rows = F.map((f) => [label(f), f]).filter(([n]) => !w || n.toLowerCase().includes(w)).slice(0, 8).map(([n, f]) => ({ name: n, sub: `${pct(f.canopy)} tree cover`, heat: f.heat, run: () => go(`/${S.cityId}/block/${encodeURIComponent(f.id)}`) }));
    cap = rows.length ? "Blocks in your city" : "No block has that name.";
  } else if (t.length < 2) {
    cap = "Not sure? These are hot and short of shade."; rows = S.full ? starters(S.G, (x, y) => blockAt([x, y]), 5).map((r) => streetRow(S.G.streets[r.i])) : [];
    rows.push({ name: `All of ${S.city.meta.city.split(",")[0]}`, sub: "Plan one budget for every block", icon: LEAF, run: () => go(`/${S.cityId}`) }); if (navigator.geolocation) rows.push({ name: "The street I'm on", sub: "Your location stays on this device", icon: LEAF, run: locate });
  } else if (S.G) {
    const r = searchStreets(S.G, t, 7); rows = r.hits.map(streetRow);
    cap = !rows.length ? `No street like “${esc(t)}” in ${esc(S.city.meta.city.split(",")[0])}. Check the spelling, or switch city.` : r.house ? "Umbra doesn't read house numbers. Open the street, then tap the map by your door." : "";
  } else cap = "Loading streets…";
  if (cur >= rows.length) cur = -1;
  hits.innerHTML = (cap ? `<p class="cap">${cap}</p>` : "") + rows.map(item).join(""); open(true);
}
function open(on) { hits.hidden = !on; q.setAttribute("aria-expanded", on); document.body.classList.toggle("finding", on); if (!on) { cur = -1; q.removeAttribute("aria-activedescendant"); } }
function pick(i) { const r = rows[i]; if (!r) return; open(false); q.value = ""; q.blur(); r.run(); }
function move(d) { if (hits.hidden) return find(); if (!rows.length) return; cur = (cur + d + rows.length) % rows.length; $$(".hit", hits).forEach((b, i) => b.setAttribute("aria-selected", i === cur)); q.setAttribute("aria-activedescendant", `hit${cur}`); $(`#hit${cur}`)?.scrollIntoView({ block: "nearest" }); }
function locate() {
  toast("Asking your browser where you are…");
  navigator.geolocation.getCurrentPosition(async ({ coords: c }) => {
    await S.ready; const ll = [c.longitude, c.latitude], h = nearestStreet(S.G, ll, 150);
    if (!h?.street.inCity) return toast(`You don't seem to be in ${S.city.meta.city.split(",")[0]}. Pick your city, or search for a street.`);
    S.near = ll; go(`/${S.cityId}/street/${h.street.i}`);
  }, () => toast("Your browser didn't share a location. Type the street instead."), { timeout: 9000 });
}
q.addEventListener("input", () => { cur = -1; find(); }); q.addEventListener("focus", find); q.addEventListener("click", () => hits.hidden && find());
q.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown") { e.preventDefault(); move(1); } else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
  else if (e.key === "Escape") { if (hits.hidden) q.blur(); open(false); e.stopPropagation(); }
});
form.addEventListener("submit", (e) => { e.preventDefault(); if (hits.hidden || !rows.length) find(); if (!q.value.trim() && cur < 0) { q.focus(); return; } pick(cur < 0 ? 0 : cur); });
hits.addEventListener("pointerdown", (e) => e.preventDefault());
hits.addEventListener("click", (e) => { const b = e.target.closest(".hit"); if (b) pick(+b.dataset.i); });
document.addEventListener("pointerdown", (e) => { if (!form.contains(e.target)) open(false); });
form.addEventListener("focusout", (e) => { if (e.relatedTarget && !form.contains(e.relatedTarget)) open(false); });

$("#city").onchange = async (e) => {
  const id = e.target.value; if (id === "+own") { fillCities(); return go("/own"); }
  if (document.body.classList.contains("home")) { document.body.classList.add("loading"); try { await useCity(id); await S.ready; } catch (x) { toast(x.message); } document.body.classList.remove("loading"); route(); } else go(`/${id}`);
};

/* ── map tools ── */
const menu = $("#layermenu"), lb = $("#layers");
const closeMenu = () => { menu.hidden = true; lb.setAttribute("aria-expanded", "false"); };
lb.onclick = () => {
  if (!menu.hidden) return closeMenu();
  const has = { history: S.city.features.some((f) => f.holc), plan: S.step === "plan" || S.layer === "plan", shade: !S.city.custom };
  menu.innerHTML = Object.entries(LAYERS).filter(([k]) => has[k] ?? true).map(([k, [, n, s]]) => `<button type="button" role="menuitemradio" aria-checked="${S.layer === k}" data-l="${k}"><b>${n}</b><span>${s}</span></button>`).join("") + `<button type="button" role="menuitem" data-l="+about"><b>How it works</b><span>Sources, method and limits</span></button>`;
  menu.hidden = false; lb.setAttribute("aria-expanded", "true"); $("[aria-checked=true]", menu)?.focus();
};
menu.onclick = (e) => { const b = e.target.closest("[data-l]"); if (!b) return; closeMenu(); if (b.dataset.l === "+about") return go("/about"); show(b.dataset.l); if (!["heat", "shade"].includes(b.dataset.l) && S.map && S.map.map.getZoom() > 14.5) S.map.map.easeTo({ zoom: 13, pitch: 20, duration: 1200 }); lb.focus(); };
menu.onkeydown = (e) => { const b = $$("button", menu), i = b.indexOf(document.activeElement); if (e.key === "ArrowDown") { e.preventDefault(); b[(i + 1) % b.length].focus(); } if (e.key === "ArrowUp") { e.preventDefault(); b[(i - 1 + b.length) % b.length].focus(); } if (e.key === "Escape") { closeMenu(); lb.focus(); e.stopPropagation(); } };
document.addEventListener("pointerdown", (e) => { if (!$("#tools").contains(e.target)) closeMenu(); });
$("#tilt").onclick = () => { S.tilt = S.tilt === false; $("#tilt").setAttribute("aria-pressed", S.tilt); S.map?.map.easeTo({ pitch: S.tilt ? 56 : 0, bearing: S.tilt ? S.map.map.getBearing() || -18 : 0, duration: 900 }); };
$("#zin").onclick = () => S.map?.map.zoomIn(); $("#zout").onclick = () => S.map?.map.zoomOut();

/* ── the sheet: drag it on a phone, close it anywhere ── */
const sh = $("#sheet"), grip = $("#grip");
$("#shut").onclick = () => go(S.step === "city" || ["about", "settings", "own", "projects"].includes(S.step) || S.proj ? "/" : `/${S.cityId}`);
const SNAP = [0.22, 0.56, 0.86];
grip.onpointerdown = (e) => {
  grip.setPointerCapture(e.pointerId); const y0 = e.clientY, h0 = sh.offsetHeight; let moved = 0; sh.classList.add("drag");
  grip.onpointermove = (m) => { moved = Math.max(moved, Math.abs(m.clientY - y0)); sh.style.setProperty("--sh", `${Math.max(90, h0 + y0 - m.clientY)}px`); };
  grip.onpointerup = grip.onpointercancel = () => { grip.onpointermove = grip.onpointerup = grip.onpointercancel = null; sh.classList.remove("drag"); const now = sh.offsetHeight / innerHeight; if (moved < 6) return size(h0 / innerHeight > 0.7 ? 1 : 2); size(SNAP.reduce((a, s, i) => (Math.abs(s - now) < Math.abs(SNAP[a] - now) ? i : a), 0)); };
};
const size = (i) => { sh.style.setProperty("--sh", `${SNAP[i] * 100}dvh`); setTimeout(pad, 420); };
grip.onkeydown = (e) => { const i = SNAP.reduce((a, s, k) => (Math.abs(s - sh.offsetHeight / innerHeight) < Math.abs(SNAP[a] - sh.offsetHeight / innerHeight) ? k : a), 0); if (e.key === "ArrowUp") size(Math.min(2, i + 1)); if (e.key === "ArrowDown") size(Math.max(0, i - 1)); };

addEventListener("keydown", (e) => {
  const typing = e.target.closest?.("input:not([type=range]),textarea,select,[contenteditable]");
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z" && !typing) { e.preventDefault(); undoLast(); }
  else if (e.key === "/" && !typing && !document.body.classList.contains("flying")) { e.preventDefault(); q.focus(); }
  else if (e.key === "Escape" && !typing && !sh.hidden && !document.body.classList.contains("flying") && !S.drawing) $("#shut").click();
});
let rt; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(pad, 150); });
addEventListener("afterprint", () => { $("#paper-out").innerHTML = ""; });
addEventListener("offline", () => toast("You're offline. Saved projects still work, but a new city needs the internet."));

/* ── go ── */
(async () => {
  const first = decodeURI(location.hash.slice(2)).split(/[/?]/)[0];
  try {
    await boot(first && !["p", "open", "projects", "about", "settings", "own"].includes(first) ? first : store.lastCity());
    addEventListener("hashchange", route); await route();
    S.map?.map.once("idle", () => { $("#map").classList.add("on"); $("#still").classList.add("off"); });
    S.ready?.then(() => { if (document.body.classList.contains("home")) welcome(); }); setTimeout(() => { $("#map").classList.add("on"); $("#still").classList.add("off"); }, 6000);
    window.ready = true;
  } catch (e) { console.error(e); window.ready = true; document.body.classList.remove("home"); sh.hidden = false; $("#body").innerHTML = `<h1>Umbra couldn't start</h1><p class="say">${esc(e.message)}</p><div class="acts"><button class="btn sun" onclick="location.reload()">Try again</button></div>`; }
})();
