import * as M from "../model.js";
import * as store from "../store.js";
import { loadCity, label } from "../data.js";
import { withParams } from "../scenario.js";
import { $, $$, esc, fmt, toast, anomColor } from "../ui.js";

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
  view.className = "view-page settingspage";
  const cur = { ...M.DEFAULTS, ...store.loadSettings() };
  const persistent = await store.persistent();
  const counts = await Promise.all(["plans", "sites", "cities"].map((s) => store.all(s).then((x) => x.length)));
  const austin = await loadCity("austin").catch(() => null);
  view.innerHTML = `
  <div class="st-grid">
    <div class="st-form">
      <h1>Model settings</h1>
      <p class="lede">These assumptions shape every new plan. Change one and watch three real Austin blocks respond. Saved plans keep the values they were made with.</p>
      <form id="sf">
        ${FIELDS.map(([k, lab, help, step]) => `<label><span>${esc(lab)}</span><input type="number" name="${k}" step="${step}" min="0" value="${cur[k]}"><small>${esc(help)} Default ${M.DEFAULTS[k]}.</small></label>`).join("")}
        <div class="btnrow"><button class="btn primary" type="submit">Save settings</button><button class="btn quiet" type="button" id="reset">Restore defaults</button></div>
      </form>
      <section class="st-data"><h2>Your data in this browser</h2>
        <p>${counts[0]} saved plan${counts[0] === 1 ? "" : "s"}, ${counts[1]} planting-site file${counts[1] === 1 ? "" : "s"}, ${counts[2]} uploaded cit${counts[2] === 1 ? "y" : "ies"}.
          ${persistent ? "Stored in IndexedDB on this device." : "This browser may clear storage when the tab closes."}</p>
        <div class="btnrow"><button class="btn" id="tour">Show the walkthrough again</button><button class="btn danger" id="wipe">Delete everything saved</button></div></section>
    </div>
    <figure class="st-preview" aria-live="polite">
      <div id="stChart"></div>
      <figcaption id="stCap"></figcaption>
    </figure>
  </div>`;

  // three real blocks: the hottest, a middling one and a cool one
  const F = austin?.features || [];
  const sorted = F.map((f, i) => [i, f.heat]).filter(([i]) => F[i].canopy < 0.3).sort((a, b) => b[1] - a[1]);
  const picks = sorted.length ? [sorted[0][0], sorted[Math.floor(sorted.length / 2)][0], sorted.at(-1)[0]] : [];
  const read = () => Object.fromEntries(FIELDS.map(([k]) => [k, +$("#sf")[k].value]).filter(([, v]) => v > 0));
  const base = austin ? withParams(M.DEFAULTS, () => M.chooseGreedy(F, 20000, 2).personDegrees) : 0;

  function preview() {
    if (!austin) { $("#stCap").textContent = "Preview needs the Austin data, which didn't load."; return; }
    const p = read();
    const W = 640, H = 420, P = { l: 48, r: 34, t: 20, b: 40 }, xmax = 0.4;
    const curves = withParams(p, () => picks.map((i) => ({ i, pts: Array.from({ length: 41 }, (_, k) => [k / 100, M.coolingAt({ ...F[i], goal: 0.9 }, k / 100)]) })));
    const ym = Math.max(6, ...curves.flatMap((c) => c.pts.map((q) => q[1]))) * 1.1;
    const X = (x) => P.l + ((W - P.l - P.r) * x) / xmax, Y = (y) => H - P.b - ((H - P.t - P.b) * y) / ym;
    $("#stChart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Cooling curves for three Austin blocks">
      ${[0, 2, 4, 6, 8, 10].filter((y) => y <= ym).map((y) => `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(y)}" y2="${Y(y)}" class="gl"/><text x="${P.l - 8}" y="${Y(y) + 4}" text-anchor="end">${y}°F</text>`).join("")}
      ${[0, 0.1, 0.2, 0.3, 0.4].map((x) => `<text x="${X(x)}" y="${H - 14}" text-anchor="middle">+${x * 100} pts</text>`).join("")}
      ${curves.map(({ i, pts }) => `<path d="${pts.map(([x, y], k) => `${k ? "L" : "M"}${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join("")}" fill="none" stroke="${anomColor(Math.max(F[i].heat, 2.5))}" stroke-width="3"/>
        <text x="${X(xmax) - 4}" y="${Y(pts.at(-1)[1]) - 8}" text-anchor="end" class="cl">${esc(label(F[i]))}, ${F[i].heat >= 0 ? "+" : "−"}${Math.abs(F[i].heat).toFixed(1)}°F</text>`).join("")}
    </svg>`;
    const now = withParams(p, () => M.chooseGreedy(F, 20000, 2).personDegrees);
    $("#stCap").innerHTML = `Ground cooling as canopy is added, for three real Austin block groups. With these settings, a 20,000-tree Austin plan delivers <b class="mono">${fmt(now)}</b> person-°F of relief (defaults: ${fmt(base)}).`;
  }
  preview();
  $("#sf").addEventListener("input", preview);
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
