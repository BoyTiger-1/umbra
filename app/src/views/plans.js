import * as store from "../store.js";
import { loadCity, cityIndex } from "../data.js";
import { go } from "../router.js";
import { $, $$, fmt, pct, esc, money, when, svgMap, planFill, anomColor, toast, loading } from "../ui.js";

export default async function plans() {
  const view = $("#view");
  view.className = "view-page";
  view.innerHTML = loading("Loading saved plans");
  const list = (await store.all("plans")).filter((p) => !p.draft);
  const persistent = await store.persistent();
  const picked = new Set();

  if (!list.length) {
    view.innerHTML = `<div class="pagehead"><h1>Saved plans</h1></div>
      <p class="lede pl-empty">No plans saved in this browser yet. Pick a city, set a budget and press <b>Save plan</b>. Saved plans can be compared side by side and printed as a council report.</p>
      <div class="pl-start" id="plStart"></div>`;
    const idx = (await cityIndex()).filter((c) => !c.custom);
    $("#plStart").innerHTML = idx.map((c) => `<a class="pl-city" href="#/city/${esc(c.id)}?b=20000&l=2" data-id="${esc(c.id)}"><div class="th"></div>
      <span class="nm">${esc(c.city)}</span><span class="dim">${fmt(c.n)} block groups · ${(c.pop / 1e6).toFixed(2)}M people</span></a>`).join("");
    for (const a of $$(".pl-city")) loadCity(a.dataset.id).then((city) => { a.querySelector(".th").innerHTML = svgMap(city.features, (f) => anomColor(f.heat), { w: 300, h: 220, pad: 6, sw: 0, pixel: 3 }); }).catch(() => {});
    return;
  }

  view.innerHTML = `<div class="pagehead"><h1>Saved plans</h1>
    <p class="note">${list.length} plan${list.length > 1 ? "s" : ""} in this browser${persistent ? "" : " (temporary: this browser blocks storage, so they disappear when you close the tab)"}.
      Tick two to compare them.</p>
    <div class="btnrow"><button class="btn primary" id="cmp" disabled>Compare selected</button><button class="btn ghost" id="exportAll">Export all as JSON</button>
      <label class="btn ghost filebtn">Import JSON<input type="file" id="importAll" accept=".json,application/json" hidden></label></div></div>
    <div class="plangrid">${list.map((p) => `
      <article class="plancard" data-id="${esc(p.id)}">
        <label class="pick"><input type="checkbox" data-pick="${esc(p.id)}" aria-label="Select ${esc(p.name)} to compare"></label>
        <div class="thumb" aria-hidden="true"></div>
        <div class="pc-body">
          <h3 contenteditable="plaintext-only" spellcheck="false" data-rename="${esc(p.id)}" title="Click to rename">${esc(p.name)}</h3>
          <p class="cc-note">${esc(p.cityName)} · saved ${when(p.updated)}${p.siteSetName ? ` · sites: ${esc(p.siteSetName)}` : ""}</p>
          <dl>
            <div><dt>Trees</dt><dd class="mono">${fmt(p.summary.trees)}</dd></div>
            <div><dt>Cost</dt><dd class="mono">${money(p.summary.cost)}</dd></div>
            <div><dt>Relief</dt><dd class="mono">${fmt(p.summary.personDegrees)}</dd></div>
            <div><dt>Equity</dt><dd class="mono">${p.lambda.toFixed(1)}</dd></div>
          </dl>
          <div class="btnrow small">
            <a class="btn" href="#/city/${esc(p.cityId)}?plan=${esc(p.id)}">Open</a>
            <a class="btn ghost" href="#/report/${esc(p.id)}">Report</a>
            <button class="btn ghost" data-dup="${esc(p.id)}">Duplicate</button>
            <button class="btn ghost danger" data-del="${esc(p.id)}">Delete</button>
          </div>
        </div>
      </article>`).join("")}</div>`;

  for (const p of list) {
    loadCity(p.cityId).then((city) => {
      const el = view.querySelector(`.plancard[data-id="${CSS.escape(p.id)}"] .thumb`);
      if (el) el.innerHTML = svgMap(city.features, (f) => planFill(f, p.alloc[f.id] ? 1.5 : 0), { w: 300, h: 180, sw: 0, pixel: 3 });
    }).catch(() => {});
  }
  $$("[data-pick]", view).forEach((c) => (c.onchange = () => {
    c.checked ? picked.add(c.dataset.pick) : picked.delete(c.dataset.pick);
    if (picked.size > 2) { const first = [...picked][0]; picked.delete(first); view.querySelector(`[data-pick="${CSS.escape(first)}"]`).checked = false; }
    $("#cmp").disabled = picked.size !== 2;
  }));
  $("#cmp").onclick = () => { const [a, b] = [...picked]; go(`/compare/${a}/${b}`); };
  $$("[data-del]", view).forEach((b) => (b.onclick = async () => {
    const p = list.find((x) => x.id === b.dataset.del);
    if (!confirm(`Delete “${p.name}”? This can't be undone.`)) return;
    await store.del("plans", p.id); toast("Plan deleted."); plans();
  }));
  $$("[data-dup]", view).forEach((b) => (b.onclick = async () => {
    const p = list.find((x) => x.id === b.dataset.dup);
    await store.put("plans", { ...p, id: store.uid("plan"), name: `${p.name} (copy)`, created: Date.now(), updated: Date.now() });
    toast("Duplicated."); plans();
  }));
  $$("[data-rename]", view).forEach((h) => {
    h.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); h.blur(); } };
    h.onblur = async () => {
      const p = list.find((x) => x.id === h.dataset.rename), name = h.textContent.trim();
      if (name && name !== p.name) { p.name = name; p.updated = Date.now(); await store.put("plans", p); toast("Renamed."); } else h.textContent = p.name;
    };
  });
  $("#exportAll").onclick = () => {
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([JSON.stringify({ umbra: 1, plans: list }, null, 1)], { type: "application/json" })), download: "umbra-plans.json" });
    a.click();
  };
  $("#importAll").onchange = async (e) => {
    try {
      const d = JSON.parse(await e.target.files[0].text());
      const ps = (d.plans || []).filter((p) => p.id && p.cityId && p.summary);
      for (const p of ps) await store.put("plans", p);
      toast(`Imported ${ps.length} plan${ps.length === 1 ? "" : "s"}.`); plans();
    } catch (err) { toast(`That file isn't an Umbra plans export (${esc(err.message)}).`, "warn"); }
  };
}
