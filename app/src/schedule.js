/* Drawing and wording for the multi-year planting schedule (model in model.js). */
import { fmt, esc } from "./ui.js";
import { SCHED } from "./model.js";

const k = (v) => (v >= 1e5 ? `${Math.round(v / 1000)}k` : v >= 1e4 ? `${(v / 1000).toFixed(0)}k` : fmt(v));

export function scheduleSVG(sch, { w = 392, h = 190, light = false } = {}) {
  const P = { l: 40, r: 12, t: 12, b: 24 };
  const H = SCHED.HORIZON;
  const ym = Math.max(sch.fullGrown, ...sch.curve.map((p) => p.hi)) * 1.05 || 1;
  const X = (t) => P.l + ((w - P.l - P.r) * t) / H, Y = (v) => h - P.b - ((h - P.t - P.b) * v) / ym;
  const band = sch.curve.map((p, i) => `${i ? "L" : "M"}${X(p.t).toFixed(1)},${Y(p.hi).toFixed(1)}`).join("") +
    [...sch.curve].reverse().map((p) => `L${X(p.t).toFixed(1)},${Y(p.lo).toFixed(1)}`).join("") + "Z";
  const mid = sch.curve.map((p, i) => `${i ? "L" : "M"}${X(p.t).toFixed(1)},${Y((p.lo + p.hi) / 2).toFixed(1)}`).join("");
  const ink = light ? "#1d1f20" : "#f2ebe3", dim = light ? "#6b6660" : "rgba(242,235,227,.64)", shade = light ? "#1f7a6b" : "#63d7c6";
  const ticks = [0, 5, 10, 15, 20, 25];
  const yt = [0, ym / 2, ym].map((v) => Math.round(v / 1000) * 1000);
  return `<svg class="sched" viewBox="0 0 ${w} ${h}" role="img" aria-label="Projected heat relief over ${H} years, as a range">
    ${yt.map((v) => `<line x1="${P.l}" x2="${w - P.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="${dim}" stroke-opacity=".25"/><text x="${P.l - 6}" y="${Y(v) + 4}" text-anchor="end" fill="${dim}" font-size="10.5">${k(v)}</text>`).join("")}
    ${sch.rows.map((r) => `<rect x="${X(r.year - 1) - 1}" y="${h - P.b}" width="2" height="5" fill="${shade}"/>`).join("")}
    <path d="${band}" fill="${shade}" fill-opacity="${light ? 0.22 : 0.22}"/>
    <path d="${mid}" fill="none" stroke="${shade}" stroke-width="1.8"/>
    <line x1="${P.l}" x2="${w - P.r}" y1="${Y(sch.fullGrown)}" y2="${Y(sch.fullGrown)}" stroke="${ink}" stroke-dasharray="3 4" stroke-opacity=".7"/>
    <text x="${w - P.r}" y="${Y(sch.fullGrown) - 5}" text-anchor="end" fill="${ink}" font-size="10.5">if every tree were full-grown on day one</text>
    ${ticks.map((t) => `<text x="${X(t)}" y="${h - 6}" text-anchor="middle" fill="${dim}" font-size="10.5">${t ? `yr ${t}` : "start"}</text>`).join("")}
  </svg>`;
}

export function scheduleText(sch) {
  const at = (t) => sch.curve[Math.min(t, sch.curve.length - 1)];
  const y10 = at(10), y20 = at(20);
  const share = (p) => `${Math.round((100 * p.lo) / sch.fullGrown)}-${Math.round((100 * p.hi) / sch.fullGrown)}%`;
  const alive = (p) => `${fmt(Math.min(p.alive_lo, p.alive_hi))} to ${fmt(Math.max(p.alive_lo, p.alive_hi))}`;
  const rep = sch.replace ? ` Replanting the ones that die costs about ${fmt(Math.min(...sch.replanted))} to ${fmt(Math.max(...sch.replanted))} extra trees over ${SCHED.HORIZON} years.` : "";
  return `Planting ${fmt(Math.round(sch.annual))} trees a year for ${sch.years} year${sch.years > 1 ? "s" : ""}. Saplings take years to shade a street, so by year 10 the plan delivers ${share(y10)} of its full-grown relief, and by year 20 ${share(y20)}.
    ${sch.replace ? "" : `Without replanting, ${alive(y20)} trees are still standing at year 20.`}${rep}`;
}

export function scheduleTable(sch, F, label) {
  return `<table class="tbl sched-tbl"><thead><tr><th>Year</th><th class="num">Trees</th><th class="num">Blocks planted</th><th>Starting this year</th></tr></thead><tbody>
    ${sch.rows.map((r) => `<tr><td class="mono">${r.year}</td><td class="num mono">${fmt(r.trees)}</td><td class="num mono">${fmt(r.blocks)}</td>
      <td>${r.started.slice(0, 3).map((i) => esc(label(F[i]))).join(", ")}${r.started.length > 3 ? ` and ${r.started.length - 3} more` : r.started.length ? "" : "continuing earlier blocks"}</td></tr>`).join("")}
  </tbody></table>`;
}
