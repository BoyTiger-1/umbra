/* Shared UI helpers: formatting, colour ramps, static SVG maps, toasts, downloads. */
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const fmt = (n) => Math.round(n).toLocaleString("en-US");
export const pct = (n, d = 0) => `${(n * 100).toFixed(d)}%`;
export const signF = (h, d = 1) => `${h >= 0 ? "+" : "−"}${Math.abs(h).toFixed(d)}°F`;
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export function money(n) {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(n >= 1e7 ? 1 : 2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(0)}k`;
  return `$${Math.round(n)}`;
}
export const optPct = (r) => (r >= 0.99995 ? "≥ 99.99%" : `${(100 * r).toFixed(2)}%`);
export const when = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/* ── colour ── */
const lerp = (a, b, t) => a + (b - a) * t;
export function ramp(stops) {
  return (t) => {
    t = Math.max(0, Math.min(1, t));
    const k = t * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(k)), f = k - i, a = stops[i], b = stops[i + 1];
    return `rgb(${Math.round(lerp(a[0], b[0], f))},${Math.round(lerp(a[1], b[1], f))},${Math.round(lerp(a[2], b[2], f))})`;
  };
}
/* Thermal: the same ramp as the landing page's Landsat pixels, so every map in
   the product reads as one material. Input is a surface temperature in °F. */
const TSTOPS = [[106, [20, 15, 13]], [118, [48, 23, 17]], [124, [104, 34, 21]], [129, [184, 66, 34]], [134, [236, 124, 50]], [139, [255, 204, 138]]];
export function thermal(t) {
  if (t <= TSTOPS[0][0]) return TSTOPS[0][1];
  for (let i = 1; i < TSTOPS.length; i++) {
    const [b, cb] = TSTOPS[i], [a, ca] = TSTOPS[i - 1];
    if (t <= b) { const u = (t - a) / (b - a); return ca.map((v, k) => Math.round(v + (cb[k] - v) * u)); }
  }
  return TSTOPS[TSTOPS.length - 1][1];
}
/* heat anomaly (°F vs city) → colour, anchored like the landing scene */
export const anomColor = (h, base = 123) => `rgb(${thermal(base + h * 1.25).join(",")})`;
export const HEAT = (t) => anomColor(t * 20 - 10);
export const SEQ = ramp([[30, 36, 40], [96, 74, 52], [190, 116, 58], [240, 162, 74], [248, 222, 160]]);
export const VULN = ramp([[30, 36, 40], [72, 62, 92], [150, 78, 110], [222, 110, 98], [248, 196, 140]]);
export const SHADE = ramp([[47, 138, 115], [111, 212, 182], [196, 245, 226]]);
export const HOLC = { A: "#6f9e6b", B: "#5d8fb0", C: "#cdb25a", D: "#c25a4d" };
export const heatT = (h) => (h + 10) / 20;
export const gradientCSS = (fn) => `linear-gradient(90deg, ${[0, 0.25, 0.5, 0.75, 1].map(fn).join(",")})`;
export function planFill(bg, cool, light = false) {
  if (cool > 0) return SHADE(Math.min(1, cool / 3));
  if (light) { const h = heatT(bg.heat); return h > 0.5 ? `rgba(200,120,90,${0.25 + (h - 0.5) * 0.8})` : "rgba(170,170,170,.35)"; }
  return anomColor(bg.heat, 117);
}

/* ── static SVG maps (home cards, plans, compare, report) ──
   Equirectangular with cos(lat) correction is plenty at city scale. Paths are
   cached per city so redrawing with new colours is cheap. */
const pathCache = new WeakMap();
function project(features, w, h, pad) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const each = (g, fn) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates).forEach((poly) => poly.forEach((ring) => ring.forEach(fn)));
  for (const f of features) each(f.geometry, ([x, y]) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; });
  const k = Math.cos(((y0 + y1) / 2) * Math.PI / 180);
  const s = Math.min((w - 2 * pad) / ((x1 - x0) * k), (h - 2 * pad) / (y1 - y0));
  const ox = (w - (x1 - x0) * k * s) / 2, oy = (h - (y1 - y0) * s) / 2;
  return features.map((f) => {
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    return polys.map((poly) => poly.map((ring) => "M" + ring.map(([x, y]) => `${(ox + (x - x0) * k * s).toFixed(1)},${(oy + (y1 - y) * s).toFixed(1)}`).join("L") + "Z").join("")).join("");
  });
}
export function svgMap(features, fill, { w = 400, h = 300, pad = 6, stroke = "rgba(13,16,18,.6)", sw = 0.3, cls = "", pixel = 0, grid = "#0c0a09" } = {}) {
  let byKey = pathCache.get(features);
  if (!byKey) { byKey = new Map(); pathCache.set(features, byKey); }
  const key = `${w}x${h}x${pad}`;
  if (!byKey.has(key)) byKey.set(key, project(features, w, h, pad));
  const paths = byKey.get(key);
  return `<svg class="svgmap ${cls}" viewBox="0 0 ${w} ${h}" role="img" aria-hidden="true">${paths.map((d, i) =>
    `<path d="${d}" fill="${fill(features[i], i)}" stroke="${stroke}" stroke-width="${sw}"/>`).join("")}${pixel ? pixelGrid(w, h, pixel, grid) : ""}</svg>`;
}

/* The landing page's 30 m pixel look, laid over any static map: a lattice in the
   ground colour turns smooth polygons into a mosaic of cells. */
let gridN = 0;
function pixelGrid(w, h, cell, color) {
  const id = `pxg${gridN++}`, lw = Math.max(0.5, cell * 0.16);
  return `<defs><pattern id="${id}" width="${cell}" height="${cell}" patternUnits="userSpaceOnUse"><path d="M${cell} 0H0V${cell}" fill="none" stroke="${color}" stroke-width="${lw}"/></pattern></defs><rect width="${w}" height="${h}" fill="url(#${id})" pointer-events="none"/>`;
}

/* ── toast ── */
export function toast(msg, kind = "") {
  let box = $("#toasts");
  if (!box) { box = Object.assign(document.createElement("div"), { id: "toasts" }); box.setAttribute("role", "status"); document.body.append(box); }
  const t = Object.assign(document.createElement("div"), { className: `toast ${kind}`, innerHTML: msg });
  box.append(t);
  setTimeout(() => t.classList.add("out"), 3200);
  setTimeout(() => t.remove(), 3700);
}

export function download(name, text, type = "text/plain") {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch { const ta = Object.assign(document.createElement("textarea"), { value: text }); document.body.append(ta); ta.select();
    const ok = document.execCommand("copy"); ta.remove(); return ok; }
}

export const loading = (msg = "Loading") => `<div class="state loading"><span class="spinner" aria-hidden="true"></span><p>${esc(msg)}…</p></div>`;
export const errorState = (title, detail, action = "") => `<div class="state error" role="alert"><h2>${esc(title)}</h2><p>${esc(detail)}</p>${action}</div>`;
