/* Choosing kinds of tree: drawn to one scale, with where each one fails. */
import { S, go, openSheet, frame, commit, showTrees, pad, learned } from "../app.js";
import * as P from "../core/project.js";
import * as T from "../core/species.js";
import { speciesTree, FT, treeSVG } from "../draw.js";
import { $, $$, esc, fmt, pct, plural } from "../ui.js";

let cur = null, size = "all";
const HUE = ["#c8ea52", "#7fd0a0", "#ffe14d", "#ffb27a", "#7fd0e0", "#e9a0c0"];
export async function trees() {
  const p = S.proj, cl = S.climate[p.cityId], n = p.stops ? p.stops.reduce((a, s) => a + s.trees.length, 0) : p.options[0].trees;
  if (!cl) {
    openSheet(`<h1>Which trees?</h1><p class="say">Umbra has no species list for a city you added yourself, because the list depends on which state it is in and on local rain records. Ask your state forestry agency for its street-tree list, then note the kinds here so they print on the crew sheet.</p><label class="ctl"><span class="lab">Kinds you will plant</span><textarea class="txt" id="own" rows="3">${esc(p.docs.kinds || "")}</textarea></label><div class="acts"><a class="btn sun" href="#/p/${p.id}/dates">Next: set the dates</a></div>`);
    $("#own").onchange = (e) => commit((q) => { q.docs.kinds = e.target.value.slice(0, 2000); }, "tree notes"); return;
  }
  const list = T.listFor(S.species, p.cityId, cl), by = Object.fromEntries(list.map((s) => [s.id, s])), city = S.city.meta.city.split(",")[0];
  let mix = p.species.filter((m) => by[m.id]); if (!mix.length) { mix = T.starterMix(list); await set(mix, "a first mix"); }
  if (!cur || !by[cur]) cur = mix[0]?.id || list[0].id;
  openSheet(`<h1>Which trees?<small>${list.length} kinds native to the state, best match for ${esc(city)}'s ${Math.round(T.yearRain(cl))} in of rain first</small></h1>
    <div><h2>Your mix</h2><div class="mixbar" id="bar" style="margin:12px 0"></div><ol class="mix" id="mix"></ol><div id="warn"></div></div>
    <div><div class="tabs" role="group" aria-label="Size">${[["all", "All sizes"], ["small", "Up to 30 ft"], ["medium", "31 to 60 ft"], ["large", "Over 60 ft"]].map(([k, l]) => `<button type="button" data-s="${k}" aria-pressed="${size === k}">${l}</button>`).join("")}</div><p class="small" style="margin-top:10px">Under power lines, stay with trees up to 30 ft.</p></div>
    <figure><div class="scroll" id="line" tabindex="0" aria-label="Trees drawn to scale. Scroll sideways."></div><figcaption>Drawn to one scale at full height. The yellow dashes are the height at 20 years. Crown width is a drawing, since the source gives no figure for it.</figcaption></figure>
    <div id="one" aria-live="polite"></div>
    <div class="acts"><a class="btn sun" href="#/p/${p.id}/dates">Next: set the dates</a></div>
    <p class="small">Facts are from the USDA PLANTS Database (public domain), which calls them approximations. Rain is the 1991 to 2020 normal at ${esc(cl.station.replace(/, [A-Z]{2} US$/, "").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()))}. Check your city's approved list before you order.</p>`, { wide: true });
  pad(); showTrees(p.stops, 18); S.map?.setArea(p.area); if (p.area.kind === "street") S.map?.setStreet(p.area.lines); if (trees.last !== p.id) { frame(); trees.last = p.id; }
  async function set(m, l) { await commit((q) => { q.species = m; if (q.stops) q.stops = P.assignSpecies(q.stops, m).map((s, i) => ({ ...s, trees: s.trees.map((t, k) => (q.stops[i].trees[k].planted ? { ...t, sp: q.stops[i].trees[k].sp } : t)) })); }, l); mix = m; }
  const line = () => { const L = list.filter((s) => size === "all" || s.size === size); $("#line").innerHTML = `<div class="lineup"><svg width="${L.length * 104}" height="310" style="position:absolute;left:0;top:0;pointer-events:none" aria-hidden="true">${[30, 60, 90, 120, 150].map((f) => `<path d="M0 ${300 - f * FT}H${L.length * 104}" stroke="#b4d4c0" stroke-opacity=".28"/><text x="4" y="${296 - f * FT}" font-size="15" fill="#b4d4c0">${f} ft</text>`).join("")}<path d="M0 301H${L.length * 104}" stroke="#e24c2a" stroke-width="4"/></svg>${L.map((s) => `<button type="button" data-t="${s.id}" class="${s.id === cur ? "cur" : ""}" aria-pressed="${mix.some((m) => m.id === s.id)}">${speciesTree(s, mix.some((m) => m.id === s.id))}<span>${esc(s.name)}</span></button>`).join("")}</div>`; $$("[data-t]").forEach((b) => (b.onclick = () => { cur = b.dataset.t; const x = $("#line").scrollLeft; line(); $("#line").scrollLeft = x; one(); $(`[data-t="${cur}"]`)?.focus({ preventScroll: true }); })); };
  const one = () => {
    const s = by[cur], on = mix.some((m) => m.id === cur), w = { low: "Low", medium: "Medium", high: "High", none: "None" };
    $("#one").innerHTML = `<div style="display:flex;justify-content:space-between;gap:14px;align-items:start;flex-wrap:wrap"><h2 style="font-size:32px">${esc(s.name)}<small style="display:block;font:italic 500 19px/1.3 Alegreya;color:var(--dim)">${esc(s.sci)}</small></h2><button class="btn ${on ? "" : "sun"} slim" id="tog">${on ? "Take it out of the mix" : "Add to the mix"}</button></div>
      <dl class="facts" style="margin:16px 0"><div><dt>Height at 20 years</dt><dd>${fmt(s.h20)} ft</dd></div><div><dt>Full height</dt><dd>${fmt(s.hmax)} ft</dd></div><div><dt>Water use</dt><dd>${w[s.water]}</dd></div><div><dt>Drought tolerance</dt><dd>${w[s.drought]}</dd></div><div><dt>Leaves</dt><dd>${s.evergreen ? "All year" : "Drop in fall"}</dd></div><div><dt>Lifespan</dt><dd>${{ long: "Long", moderate: "Medium", short: "Short" }[s.life]}</dd></div></dl>
      <h3 style="color:var(--ember)">Where it fails</h3><ul style="margin-top:6px;display:grid;gap:6px">${s.fit.fails.length ? s.fit.fails.map((f) => `<li>${esc(f)}</li>`).join("") : "<li>PLANTS lists no clear weak point for this one. Ask a local arborist.</li>"}</ul>${s.fit.good.length ? `<p style="margin-top:12px"><b style="color:var(--lime)">On the plus side</b>, it ${esc(s.fit.good.join(", "))}.</p>` : ""}`;
    $("#tog").onclick = async () => { await set(on ? mix.filter((m) => m.id !== cur) : [...mix, { id: cur, share: Math.max(10, Math.round(100 / (mix.length + 1) / 10) * 10) }], on ? `removing ${s.name}` : `adding ${s.name}`); draw(); };
  };
  const head = () => {
    const tot = mix.reduce((a, m) => a + m.share, 0) || 1; $("#bar").innerHTML = mix.map((m, i) => `<i style="flex:${m.share};background:${HUE[i % 6]}"></i>`).join("");
    $("#mix").innerHTML = mix.length ? mix.map((m, i) => `<li><b><svg width="26" height="30" viewBox="0 0 26 30" aria-hidden="true"><circle cx="13" cy="15" r="9" fill="${HUE[i % 6]}"/></svg> ${esc(by[m.id].name)}</b><button class="step" data-d="-10" data-m="${m.id}" aria-label="Fewer ${esc(by[m.id].name)}">−</button><output>${plural(Math.round((n * m.share) / tot), "tree")}</output><button class="step" data-d="10" data-m="${m.id}" aria-label="More ${esc(by[m.id].name)}">+</button></li>`).join("") : `<li class="dim">Nothing chosen. Pick a tree below.</li>`;
    $("#warn").innerHTML = T.mixWarnings(mix, by).map((w) => `<p class="note" style="margin-top:12px">${esc(w)}</p>`).join("");
    $$("[data-m]").forEach((b) => (b.onclick = async () => { const { m, d } = b.dataset; await set(mix.map((x) => (x.id === m ? { ...x, share: x.share + +d } : x)).filter((x) => x.share > 0).map((x) => ({ ...x, share: Math.min(100, x.share) })), "the mix"); draw(); $(`[data-m="${m}"][data-d="${d}"]`)?.focus(); }));
  };
  const draw = () => { const x = $("#line").scrollLeft; head(); line(); $("#line").scrollLeft = x; one(); }; draw();
  $$("[data-s]").forEach((b) => (b.onclick = () => { size = b.dataset.s; $$("[data-s]").forEach((z) => z.setAttribute("aria-pressed", z === b)); line(); }));
}
