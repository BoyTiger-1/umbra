import * as M from "../model.js";
import * as store from "../store.js";
import { $, $$, esc, toast } from "../ui.js";

const FIELDS = [
  ["COST_PER_TREE", "Cost per tree (US$)", "Planting plus two to three years of establishment care. Only changes the dollar figures.", 1],
  ["CROWN_SQFT", "Mature crown per tree (sq ft)", "Converts canopy points into a tree count. Larger species need fewer trees.", 10],
  ["TAU", "Cooling saturation (canopy fraction)", "Smaller means relief saturates sooner as a block greens.", 0.01],
  ["COOL_FLOOR", "Minimum achievable cooling (°F)", "What full greening buys even in a block that runs cool.", 0.1],
  ["COOL_PER_HEAT", "Extra cooling per °F of excess heat", "How much more relief hot blocks can gain.", 0.01],
  ["COOL_CEIL", "Cooling ceiling per block (°F)", "Upper limit on any one block's cooling.", 0.5],
];

export default async function settings() {
  const view = $("#view");
  view.className = "view-page";
  const cur = { ...M.DEFAULTS, ...store.loadSettings() };
  const persistent = await store.persistent();
  const counts = await Promise.all(["plans", "sites", "cities"].map((s) => store.all(s).then((x) => x.length)));
  view.innerHTML = `<div class="pagehead"><h1>Settings</h1><p class="note">Model assumptions used for new plans. Saved plans keep the values they were made with.</p></div>
    <form class="panel wide settings" id="sf">
      ${FIELDS.map(([k, lab, help, step]) => `<label><span>${esc(lab)}</span><input type="number" name="${k}" step="${step}" min="0" value="${cur[k]}"><small>${esc(help)} Default ${M.DEFAULTS[k]}.</small></label>`).join("")}
      <div class="btnrow"><button class="btn primary" type="submit">Save settings</button><button class="btn ghost" type="button" id="reset">Restore defaults</button></div>
    </form>
    <section class="panel wide"><h2>Your data in this browser</h2>
      <p>${counts[0]} saved plan(s), ${counts[1]} planting-site file(s), ${counts[2]} uploaded cit${counts[2] === 1 ? "y" : "ies"}.
        ${persistent ? "Stored in IndexedDB on this device." : "This browser blocks persistent storage, so everything clears when the tab closes."}</p>
      <div class="btnrow"><button class="btn ghost" id="tour">Show the walkthrough again</button><button class="btn ghost danger" id="wipe">Delete everything saved</button></div></section>`;
  $("#sf").onsubmit = (e) => {
    e.preventDefault();
    const out = {};
    for (const [k] of FIELDS) { const v = +e.target[k].value; if (!(v > 0)) { toast(`${esc(k)} must be a positive number.`, "warn"); return; } out[k] = v; }
    store.saveSettings(out); M.resetParams(); M.setParams(out); toast("Settings saved. New plans will use them.");
  };
  $("#reset").onclick = () => { store.saveSettings({}); M.resetParams(); settings(); toast("Defaults restored."); };
  $("#tour").onclick = () => { store.flag("toured", false); toast("The walkthrough will show next time you open a city."); };
  $("#wipe").onclick = async () => {
    if (!confirm("Delete all saved plans, planting-site files and uploaded cities from this browser?")) return;
    await store.clearAll(); toast("Everything deleted."); settings();
  };
}
