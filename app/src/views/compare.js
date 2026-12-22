import * as store from "../store.js";
import * as S from "../scenario.js";
import { loadCity, label } from "../data.js";
import { $, fmt, pct, esc, money, svgMap, planFill, loading, errorState, optPct } from "../ui.js";

export default async function compare({ params }) {
  const view = $("#view");
  view.className = "view-page";
  view.innerHTML = loading("Comparing plans");
  const [pa, pb] = await Promise.all(params.map((id) => store.get("plans", id)));
  if (!pa || !pb) { view.innerHTML = errorState("Plan not found", "One of these plans isn't saved in this browser any more.", `<p><a class="btn primary" href="#/plans">Back to saved plans</a></p>`); return; }
  let ca, cb;
  try { [ca, cb] = await Promise.all([loadCity(pa.cityId), loadCity(pb.cityId)]); }
  catch (e) { view.innerHTML = errorState("Couldn't load city data", e.message); return; }
  const run = async (p, c) => { const s = S.scenarioFromPlan(p); await S.resolveSites(s); return { s, r: S.run(c, s, p.params) }; };
  const [A, B] = [await run(pa, ca), await run(pb, cb)];
  const same = pa.cityId === pb.cityId;

  const rows = [
    ["Trees planted", (x) => x.r.g.trees, fmt],
    ["Estimated cost", (x) => x.r.cost, money],
    ["Heat relief (person-°F)", (x) => x.r.g.personDegrees, fmt],
    ["Vulnerability-weighted relief", (x) => x.r.g.vulnPersonDegrees, fmt],
    ["People in funded blocks", (x) => x.r.g.peopleReached, fmt],
    ["Blocks funded", (x) => x.r.g.blocksFunded, fmt],
    ["Relief per 1,000 trees", (x) => (1000 * x.r.g.personDegrees) / Math.max(1, x.r.g.trees), fmt],
    ["Trees to most vulnerable quarter", (x) => x.r.equity.topNow, (v) => pct(v)],
    ["Trees to redlined C/D blocks", (x) => x.r.equity.redNow, (v) => pct(v)],
    ["Of the proven optimum", (x) => x.r.optimality, optPct],
    ["Equity weight", (x) => x.s.lambda, (v) => v.toFixed(1)],
    ["Canopy goal", (x) => x.s.goal, (v) => pct(v)],
  ];
  const delta = (a, b, f) => { const d = b - a; if (Math.abs(d) < 1e-9) return "same"; return `${d > 0 ? "+" : "−"}${f(Math.abs(d))}`; };

  let diff = "";
  if (same) {
    const F = ca.features;
    const tA = A.r.g.treesBG, tB = B.r.g.treesBG;
    const both = F.filter((_, i) => tA[i] && tB[i]).length, onlyA = F.filter((_, i) => tA[i] && !tB[i]).length, onlyB = F.filter((_, i) => !tA[i] && tB[i]).length;
    const fill = (f, i) => (tA[i] && tB[i] ? "#6fd4b6" : tA[i] ? "#f0a24a" : tB[i] ? "#7fa8d8" : "rgba(48,60,70,.45)");
    const moves = F.map((f, i) => [i, tB[i] - tA[i]]).filter((x) => x[1]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 12);
    diff = `<section class="panel wide"><h2>Where the two plans differ</h2>
      <div class="diffmap">${svgMap(F, fill, { w: 720, h: 420, sw: 0, pixel: 5 })}
        <div class="legend static"><div class="sw"><i style="background:#6fd4b6"></i>both plans · ${fmt(both)}</div>
        <div class="sw"><i style="background:#f0a24a"></i>only A · ${fmt(onlyA)}</div><div class="sw"><i style="background:#7fa8d8"></i>only B · ${fmt(onlyB)}</div></div></div>
      <table class="tbl"><thead><tr><th>Block</th><th>A trees</th><th>B trees</th><th>Change</th><th>Heat</th><th>People</th></tr></thead><tbody>
      ${moves.map(([i, d]) => `<tr><td>${esc(label(F[i]))}<span class="sub mono">${esc(F[i].id)}</span></td><td class="mono">${fmt(tA[i])}</td><td class="mono">${fmt(tB[i])}</td>
        <td class="mono ${d > 0 ? "up" : "down"}">${d > 0 ? "+" : "−"}${fmt(Math.abs(d))}</td><td class="mono">${F[i].heat >= 0 ? "+" : ""}${F[i].heat.toFixed(1)}°F</td><td class="mono">${fmt(F[i].pop)}</td></tr>`).join("")}
      </tbody></table></section>`;
  }

  view.innerHTML = `<div class="pagehead"><p class="eyebrow"><a href="#/plans">Saved plans</a> / Compare</p><h1>${esc(pa.name)} <span class="vs">vs</span> ${esc(pb.name)}</h1>
    ${same ? "" : `<p class="note">These plans are for different cities, so only the totals are comparable.</p>`}</div>
    <div class="cmpgrid">
      ${[["A", pa, ca, A], ["B", pb, cb, B]].map(([k, p, c, x]) => `<figure class="cmpmap"><figcaption><b>${k}</b> ${esc(p.name)}<span class="sub">${esc(p.cityName)} · ${fmt(p.budget)} trees · equity ${p.lambda.toFixed(1)}</span></figcaption>
        ${svgMap(c.features, (f, i) => planFill(f, x.r.g.perBG[i]), { w: 460, h: 320, sw: 0, pixel: 4 })}
        <div class="btnrow small"><a class="btn ghost" href="#/city/${esc(p.cityId)}?plan=${esc(p.id)}">Open</a><a class="btn ghost" href="#/report/${esc(p.id)}">Report</a></div></figure>`).join("")}
    </div>
    <section class="panel wide"><h2>Side by side</h2><table class="tbl cmp"><thead><tr><th></th><th>A</th><th>B</th><th>B − A</th></tr></thead><tbody>
      ${rows.map(([n, g, f]) => `<tr><th scope="row">${n}</th><td class="mono">${f(g(A))}</td><td class="mono">${f(g(B))}</td><td class="mono">${delta(g(A), g(B), f)}</td></tr>`).join("")}
    </tbody></table></section>${diff}`;
}
