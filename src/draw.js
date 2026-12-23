/* Everything drawn from numbers outside the live map: the street seen from the side, tree
   shapes, the three-year ribbon, the leaf shadows on the sheets and the printed map. */
import { heatCSS, heatRGB } from "./map/paint.js";
import { merc, metres } from "./core/ground.js";
import { stopAt } from "./core/project.js";
import { MONTHS, at, dates, addMonths } from "./core/care.js";
import { esc, fmt } from "./ui.js";

const rnd = (i, k = 1) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
const PAL = { old: ["#1f6b45", "#2f8450", "#144f39"], new: ["#a9d63c", "#c8ea52", "#86b52a"], weak: ["#d9b64a", "#ecd06a", "#b8902f"], dead: ["#8d6b5c", "#a58373", "#6b4c40"] };
/* a leafy crown standing on (x, y); s = height in px */
export function treeSVG(x, y, s, kind = "old", seed = 1, shape = "round") {
  if (kind === "todo") return `<g fill="none" stroke="#5a3425" stroke-linecap="round"><ellipse cx="${x.toFixed(1)}" cy="${(y - 1).toFixed(1)}" rx="${(s * 0.24).toFixed(1)}" ry="${(s * 0.07).toFixed(1)}" fill="#5a3425" stroke="none"/><path d="M${x.toFixed(1)} ${(y - 2).toFixed(1)}v${(-s * 0.55).toFixed(1)}" stroke="#ffe14d" stroke-width="3"/><path d="M${x.toFixed(1)} ${(y - s * 0.55).toFixed(1)}l${(s * 0.26).toFixed(1)} ${(s * 0.09).toFixed(1)}l${(-s * 0.26).toFixed(1)} ${(s * 0.09).toFixed(1)}z" fill="#ffe14d" stroke="none"/></g>`;
  const [a, b, c] = PAL[kind] || PAL.new, w = s * 0.62, t = Math.max(1.2, s * 0.07), f = (n) => n.toFixed(1);
  if (kind === "dead") return `<g stroke="${c}" stroke-width="${f(t)}" stroke-linecap="round" fill="none"><path d="M${f(x)} ${f(y)}V${f(y - s * 0.8)}M${f(x)} ${f(y - s * 0.4)}l${f(-s * 0.2)} ${f(-s * 0.2)}M${f(x)} ${f(y - s * 0.52)}l${f(s * 0.2)} ${f(-s * 0.22)}"/></g>`;
  const trunk = `<path d="M${f(x)} ${f(y)}V${f(y - s * 0.45)}" stroke="#5a3425" stroke-width="${f(t)}" stroke-linecap="round"/>`;
  if (shape === "conical") return `<g>${trunk}<path d="M${f(x)} ${f(y - s)}L${f(x + w * 0.42)} ${f(y - s * 0.42)}L${f(x + w * 0.26)} ${f(y - s * 0.44)}L${f(x + w * 0.5)} ${f(y - s * 0.12)}H${f(x - w * 0.5)}L${f(x - w * 0.26)} ${f(y - s * 0.44)}L${f(x - w * 0.42)} ${f(y - s * 0.42)}Z" fill="${a}"/><path d="M${f(x)} ${f(y - s)}L${f(x - w * 0.42)} ${f(y - s * 0.42)}L${f(x - w * 0.1)} ${f(y - s * 0.44)}Z" fill="${b}"/></g>`;
  const blob = (dx, dy, r, col) => `<circle cx="${f(x + dx * w)}" cy="${f(y - s * 0.64 + dy * w)}" r="${f(r * w)}" fill="${col}"/>`;
  return `<g>${trunk}${blob(-0.26, 0.12, 0.26, c)}${blob(0.27, 0.1, 0.26, c)}${blob(0.02 + rnd(seed) * 0.06, -0.02, 0.39, a)}${blob(-0.14, -0.14 - rnd(seed, 2) * 0.05, 0.25, b)}${blob(0.14, 0.06, 0.13, b)}</g>`;
}
export const miniTree = (kind, k = 1, seed = 1) => `<svg viewBox="0 0 36 48" aria-hidden="true">${treeSVG(18, 47, 46 * k, kind, seed)}</svg>`;

/* The street from the side, end to end. Glow height and colour are the measured heat of
   each piece; dark crowns are tree cover the satellite saw; lime ones are planned. */
export function streetStrip(pts, { w = 460, h = 170, plant = 0, grow = 0.6, states = null, label = "", brush = null, total = 0, print = false } = {}) {
  if (!pts.length) return "";
  const id = `s${Math.random().toString(36).slice(2, 7)}`, base = h - 26, n = Math.min(pts.length, 160), step = pts.length / n, bw = w / n, top = 26;
  const P = Array.from({ length: n }, (_, i) => { const s = pts.slice(Math.floor(i * step), Math.max(Math.floor(i * step) + 1, Math.floor((i + 1) * step))), H = s.filter((p) => p.heat != null); return { heat: H.length ? H.reduce((a, p) => a + p.heat, 0) / H.length : null, shade: s.reduce((a, p) => a + p.shade, 0) / s.length }; });
  const hy = (v) => Math.max(6, ((base - top) * Math.min(1, Math.max(0.05, (v + 6) / 24))));
  const glow = P.map((p, i) => (p.heat == null ? "" : `<rect x="${(i * bw).toFixed(1)}" y="${(base - hy(p.heat)).toFixed(1)}" width="${(bw + 0.6).toFixed(1)}" height="${hy(p.heat).toFixed(1)}" fill="${heatCSS(p.heat)}"/>`)).join("");
  const olds = [], every = Math.max(1, Math.round(15 / bw));
  for (let i = 0; i < n; i += every) { const sh = P.slice(i, i + every).reduce((a, p) => a + p.shade, 0) / Math.min(every, n - i); if (sh > 0.12) olds.push(treeSVG((i + every / 2) * bw + (rnd(i) - 0.5) * 6, base + 1, 24 + 42 * Math.min(1, sh) + rnd(i, 3) * 8, "old", i)); }
  let news = "";
  if (states) news = states.map((s, i) => treeSVG(((i + 0.5) * w) / states.length, base + 1, s === "old" ? 40 : 36, s, i)).join("");
  else if (plant > 0) {
    const m = Math.min(plant, Math.floor(w / 9)), slots = P.map((p, i) => [i, (p.heat ?? 0) - 9 * p.shade]).sort((a, b) => b[1] - a[1]), used = [], gap = Math.max(1, Math.floor((0.72 * n) / m));
    for (const [i] of slots) { if (used.length >= m) break; if (used.every((u) => Math.abs(u - i) >= gap)) used.push(i); }
    news = used.map((i) => treeSVG((i + 0.5) * bw, base + 1, 14 + 40 * grow, "new", i)).join("");
  }
  const br = brush ? `<g><rect x="0" y="0" width="${(brush[0] / total) * w}" height="${h}" fill="#062b27" opacity=".62"/><rect x="${(brush[1] / total) * w}" y="0" width="${Math.max(0, w - (brush[1] / total) * w)}" height="${h}" fill="#062b27" opacity=".62"/><rect x="${(brush[0] / total) * w + 1.5}" y="1.5" width="${((brush[1] - brush[0]) / total) * w - 3}" height="${h - 3}" rx="9" fill="none" stroke="#ffe14d" stroke-width="3"/></g>` : "";
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}"><defs><linearGradient id="${id}a" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".65" stop-color="#fff" stop-opacity=".8"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="${id}m"><rect width="${w}" height="${base}" fill="url(#${id}a)"/></mask><filter id="${id}b" x="-5%" y="-10%" width="110%" height="120%"><feGaussianBlur stdDeviation="${(bw * 0.9 + 2).toFixed(1)} 4"/></filter></defs>
    <rect width="${w}" height="${h}" fill="${print ? "#fff6e6" : "#ffe9c4"}"/><g mask="url(#${id}m)"><g filter="url(#${id}b)">${glow}</g></g>
    ${olds.join("")}${news}<g>${P.map((p, i) => `<rect x="${(i * bw).toFixed(1)}" y="${base}" width="${(bw + 0.5).toFixed(1)}" height="26" fill="${heatCSS(p.heat)}"/>`).join("")}<rect y="${base}" width="${w}" height="3" fill="#4a1230" opacity=".35"/><path d="M0 ${base + 15}H${w}" stroke="#fff6e2" stroke-width="2.5" stroke-dasharray="14 12" opacity=".85"/></g>${br}</svg>`;
}

/* twenty figures, each one in twenty of the people who live there */
export function crowd(child, senior, pop) {
  const k = Math.round(child * 20), s = Math.round(senior * 20), who = Array.from({ length: 20 }, (_, i) => (i < k ? "k" : i < k + s ? "s" : "a"));
  const one = (t) => (t === "k" ? `<svg preserveAspectRatio="xMidYMax meet" viewBox="0 0 14 40"><circle cx="7" cy="19" r="4.4" fill="#ffe14d"/><path d="M2.5 40l1-10q0-5 3.5-5t3.5 5l1 10z" fill="#ffe14d"/></svg>` : t === "s" ? `<svg preserveAspectRatio="xMidYMax meet" viewBox="0 0 19 40"><circle cx="8" cy="8" r="4.8" fill="#ffb27a"/><path d="M2.5 40V21q0-6.5 5-6.5t5 6.5V40H9V29H7v11z" fill="#ffb27a"/><path d="M16 40V24" stroke="#ffb27a" stroke-width="2" stroke-linecap="round"/></svg>` : `<svg preserveAspectRatio="xMidYMax meet" viewBox="0 0 15 40"><circle cx="7.5" cy="7" r="4.8" fill="#8fc4ab"/><path d="M2 40V20q0-6.5 5.5-6.5T13 20v20H9V28H6v12z" fill="#8fc4ab"/></svg>`);
  return `<div class="crowd" role="img" aria-label="Of ${fmt(pop)} people, ${Math.round(child * 100)}% are under 18 and ${Math.round(senior * 100)}% are 65 or older">${who.map(one).join("")}</div>`;
}

/* shadows of leaves, drawn once and used on every sheet */
export function leafShadows() {
  const make = (w, h, n, dark, blur) => {
    const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), x = c.getContext("2d");
    x.filter = `blur(${blur}px)`; x.fillStyle = dark; x.strokeStyle = dark;
    for (let b = 0; b < n; b++) {
      let px = w * rnd(b, 5), py = -20 + rnd(b, 6) * h * 0.5, a = 0.6 + rnd(b, 7) * 1.9; const L = 11 + rnd(b, 8) * 11;
      x.lineWidth = 2.5; x.beginPath(); x.moveTo(px, py);
      for (let i = 0; i < 15; i++) { a += (rnd(b * 31 + i, 9) - 0.5) * 0.5; px += Math.cos(a) * L * 1.5; py += Math.sin(a) * L * 1.5; x.lineTo(px, py);
        for (const s of [-1, 1]) { x.save(); x.translate(px, py); x.rotate(a + s * (0.7 + rnd(i, b + 3) * 0.5)); x.beginPath(); x.ellipse(L * 1.25, 0, L * 1.3, L * 0.42, 0, 0, 7); x.fill(); x.restore(); } }
      x.stroke();
    }
    return new Promise((r) => c.toBlob((bl) => r(URL.createObjectURL(bl))));
  };
  return Promise.all([make(1000, 620, 13, "rgba(3,30,26,.34)", 4), make(300, 900, 15, "rgba(50,4,30,.75)", 7)]).then(([a, b]) => { const s = document.documentElement.style; s.setProperty("--dapple", `url(${a})`); s.setProperty("--cast", `url(${b})`); });
}

/* species side by side, to one scale, with a person and height lines */
export const FT = 1.85;
export function speciesTree(s, on) {
  const H = s.hmax * FT, y = 300, w = 104, twenty = Math.min(s.h20, s.hmax) * FT;
  return `<svg width="${w - 8}" height="${y}" viewBox="0 ${300 - y} ${w - 8} ${y}" aria-hidden="true">${treeSVG(w / 2 - 4, 300, Math.min(H, 296), on ? "new" : "old", s.name.length, s.shape)}<path d="M8 ${300 - twenty}h${w - 24}" stroke="#ffe14d" stroke-width="2" stroke-dasharray="5 5"/></svg>`;
}

/* three years at a glance: heat of each month, rain, waterings, visits */
export function ribbon(p, ev, cl, today) {
  const W = 900, H = 210, x0 = 4, d0 = at(p.date), d1 = at(addMonths(p.date, 36)), X = (d) => x0 + ((at(d) - d0) / (d1 - d0)) * (W - 8), M = []; const yT = 84, yW = 118;
  for (let k = 0; k < 37; k++) { const d = k ? addMonths(p.date.slice(0, 8) + "01", k) : p.date; if (d < addMonths(p.date, 36)) M.push([d, +d.slice(5, 7) - 1, d.slice(0, 4)]); }
  const mw = (W - 8) / 36, hot = (v) => `rgb(${heatRGB((v - 70) / 2.6).join(",")})`;
  const water = ev.filter((e) => e.kind === "water").map((e) => dates(e).map((d) => `<path d="M${X(d).toFixed(1)} ${yW}q-3.6 7 0 9q3.6-2 0-9z" fill="#7fd0e0"/>`).join("")).join("");
  const flag = { plant: ["#c8ea52", "Plant"], check: ["#ffe14d", "Check"] };
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Three years from planting: monthly heat and rain, watering days and check-ups">
    ${M.map(([d, m]) => { const h = 22 + Math.max(0, cl.tmax[m] - 40) * 0.95; return `<rect x="${X(d).toFixed(1)}" y="${(yT - h + 14).toFixed(1)}" width="${(mw - 2).toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="${hot(cl.tmax[m])}"/><rect x="${X(d).toFixed(1)}" y="${yT + 18}" width="${(mw - 2).toFixed(1)}" height="${(cl.rain[m] * 2.6).toFixed(1)}" rx="2" fill="#5fa9b8"/><text x="${(X(d) + mw / 2 - 1).toFixed(1)}" y="${yT + 9}" text-anchor="middle" font-size="13" font-weight="700" fill="#2b0f1c">${MONTHS[m][0]}</text>`; }).join("")}
    ${water}<path d="M4 ${yW + 16}H${W - 4}" stroke="#1b5a4c" stroke-width="2"/>
    ${ev.filter((e) => flag[e.kind]).filter((e, i, a) => i === a.findIndex((z) => z.kind === e.kind && z.date === e.date) && (e.kind !== "plant" || e === a.find((z) => z.kind === "plant"))).map((e) => { const x = X(e.date), end = x > W - 60; return `<path d="M${x.toFixed(1)} ${yW + 16}v24" stroke="${flag[e.kind][0]}" stroke-width="3"/><circle cx="${x.toFixed(1)}" cy="${yW + 42}" r="6" fill="${flag[e.kind][0]}"/><text x="${(end ? x - 10 : x + (x < 20 ? -2 : 0)).toFixed(1)}" y="${yW + (e.title.startsWith("First") ? 86 : 68)}" text-anchor="${end ? "end" : x < 20 ? "start" : "middle"}" font-size="16" fill="#eef8e6">${e.kind === "plant" ? "Plant" : e.title.replace(" check-up", "").replace("First", "1 month").replace("Six-month", "6 months")}</text>`; }).join("")}
    ${today > p.date && today < addMonths(p.date, 36) ? `<path d="M${X(today)} 0V${yW + 16}" stroke="#fff" stroke-width="2"/>` : ""}</svg>`;
}

/* 25 years of shade for one plan, as a range */
export function years(sched, { w = Math.min(460, (globalThis.innerWidth || 500) - 40), h = 150, now = 0, ink = "#eef8e6", dim = "#b4d4c0", fill = "#c8ea52", mark = "#ffe14d" } = {}) {
  const L = 8, B = 24, T = 20, mx = Math.max(sched.fullGrown, ...sched.curve.map((c) => c.hi)) || 1, X = (t) => L + (t / 25) * (w - L * 2), Y = (v) => h - B - (v / mx) * (h - B - T), p = (k) => sched.curve.map((c) => `${X(c.t).toFixed(1)},${Y(c[k]).toFixed(1)}`), c = sched.curve[now];
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Cooling delivered over 25 years, low to high"><path d="M${p("hi").join("L")}L${p("lo").reverse().join("L")}Z" fill="${fill}" opacity=".5"/><path d="M${p("hi").join("L")}" fill="none" stroke="${fill}" stroke-width="2.5"/><path d="M${p("lo").join("L")}" fill="none" stroke="${fill}" stroke-width="2.5"/>
    <path d="M${L} ${Y(sched.fullGrown)}H${w - L}" stroke="${ink}" stroke-dasharray="4 5" opacity=".7"/><text x="${L}" y="${Y(sched.fullGrown) - 6}" font-size="14.5" fill="${ink}">if every tree were full grown</text>
    ${[0, 5, 10, 15, 20, 25].map((t) => `<text x="${X(t)}" y="${h - 5}" text-anchor="${t ? (t === 25 ? "end" : "middle") : "start"}" font-size="14.5" fill="${dim}">${t ? `year ${t}` : "now"}</text>`).join("")}${now != null && c ? `<path d="M${X(now)} ${T - 6}V${h - B}" stroke="${mark}" stroke-width="2.5"/><path d="M${X(now)} ${Y(c.hi)}V${Y(c.lo)}" stroke="${mark}" stroke-width="8" stroke-linecap="round"/>` : ""}</svg>`;
}

/* A map made of ink: streets, water, planned trees and numbered stops, for the crew's paper. */
export function paperMap(G, stops, { w = 720, h = 470, numbers = true, lines = null, area = null } = {}) {
  const pts = [...stops.flatMap((s) => s.trees.map((t) => t.ll)), ...(lines || []).flat(), ...(area || [])]; if (!pts.length) return "";
  const m = pts.map((p) => merc(...p)); let x0 = Math.min(...m.map((p) => p[0])), x1 = Math.max(...m.map((p) => p[0])), y0 = Math.min(...m.map((p) => p[1])), y1 = Math.max(...m.map((p) => p[1]));
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, k = Math.max((x1 - x0) / (w - 90), (y1 - y0) / (h - 90), 0.6); x0 = cx - (w / 2) * k; y1 = cy + (h / 2) * k;
  const S = (ll) => { const [x, y] = merc(...ll); return [(x - x0) / k, (y1 - y) / k]; }, d = (l) => "M" + l.map((p) => S(p).map((v) => v.toFixed(1)).join(" ")).join("L"), hit = (l) => l.some((p) => { const q = S(p); return q[0] > -40 && q[0] < w + 40 && q[1] > -40 && q[1] < h + 40; });
  const R = G ? G.streets.flatMap((s) => s.lines.filter(hit).map((l) => ({ s, l }))) : [], names = new Set(), lab = [];
  for (const { s, l } of [...R].sort((a, b) => b.l.length - a.l.length)) { if (!s.name || names.has(s.name) || lab.length > 26) continue; let best = null, bl = 0; for (let i = 1; i < l.length; i++) { const a = S(l[i - 1]), b = S(l[i]), q = Math.hypot(b[0] - a[0], b[1] - a[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (q > bl && mid[0] > 40 && mid[0] < w - 40 && mid[1] > 20 && mid[1] < h - 20) { bl = q; best = [mid, a, b]; } } if (!best || bl < 26 || lab.some((z) => Math.hypot(z[0][0] - best[0][0], z[0][1] - best[0][1]) < 46)) continue; names.add(s.name); let an = (Math.atan2(best[2][1] - best[1][1], best[2][0] - best[1][0]) * 180) / Math.PI; if (an > 90 || an < -90) an += 180; lab.push([best[0], an, s.name]); }
  const bar = [100, 200, 500, 1000, 2000].find((f) => (f / 3.2808) / (k * Math.cos((pts[0][1] * Math.PI) / 180)) > 60) || 5000, bl = bar / 3.2808 / (k * Math.cos((pts[0][1] * Math.PI) / 180)), id = `c${Math.random().toString(36).slice(2, 7)}`;
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Map of ${stops.length} stops" class="pmap"><defs><clipPath id="${id}"><rect width="${w}" height="${h}" rx="6"/></clipPath></defs><g clip-path="url(#${id})"><rect width="${w}" height="${h}" fill="#f6efe2"/>
    ${G ? G.water.filter(hit).map((l) => `<path d="${d(l)}Z" fill="#b9dbe0"/>`).join("") : ""}${R.map(({ s, l }) => `<path d="${d(l)}" fill="none" stroke="${s.cls < 3 ? "#d9b48a" : "#fff"}" stroke-width="${s.cls < 3 ? 9 : 6}" stroke-linecap="round" stroke-linejoin="round"/>`).join("")}
    ${(lines || []).map((l) => `<path d="${d(l)}" fill="none" stroke="#e24c2a" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>`).join("")}${area ? `<path d="${d(area)}Z" fill="#0b3b34" fill-opacity=".08" stroke="#0b3b34" stroke-width="2.5" stroke-dasharray="7 5"/>` : ""}
    ${lab.map(([q, a, n]) => `<text transform="translate(${q[0].toFixed(1)} ${(q[1]).toFixed(1)}) rotate(${a.toFixed(1)})" text-anchor="middle" dy="4" font-size="13" fill="#4a1f2c" stroke="#f6efe2" stroke-width="3" paint-order="stroke">${esc(n)}</text>`).join("")}
    ${numbers && stops.length > 1 ? `<path d="${d(stops.map(stopAt))}" fill="none" stroke="#0b3b34" stroke-width="1.5" stroke-dasharray="2 5"/>` : ""}
    ${stops.flatMap((s) => s.trees.map((t) => { const q = S(t.ll); return `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="4" fill="#5c9c3a" stroke="#0b3b34" stroke-width="1"/>`; })).join("")}
    ${numbers ? stops.map((s, i) => { const q = S(stopAt(s)); return `<g transform="translate(${q[0].toFixed(1)} ${(q[1] - 16).toFixed(1)})"><circle r="12" fill="#0b3b34"/><text text-anchor="middle" dy="5" font-size="14" font-weight="800" fill="#fff">${i + 1}</text></g>`; }).join("") : ""}
    <g transform="translate(16 ${h - 16})"><path d="M0 -5V0H${bl.toFixed(1)}V-5" fill="none" stroke="#211318" stroke-width="2"/><text x="${bl + 7}" y="1" font-size="13" fill="#211318">${fmt(bar)} ft</text></g><g transform="translate(${w - 24} 34)"><path d="M0 -18L7 4L0 0L-7 4Z" fill="#211318"/><text y="18" text-anchor="middle" font-size="13" font-weight="700" fill="#211318">N</text></g></g></svg>`;
}
