/* Street-level ground: 30 m heat, 10 m tree cover and every named street of a city.
   Files come from pipeline/ground.py. Pure functions apart from load(). */
const R = 6378137, RAD = Math.PI / 180;
export const merc = (lon, lat) => [R * lon * RAD, R * Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2))];
export const unmerc = (x, y) => [x / R / RAD, (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) / RAD];
const MY = 110540, mx = (lat) => 111320 * Math.cos(lat * RAD);
export const metres = (a, b) => Math.hypot((a[0] - b[0]) * mx((a[1] + b[1]) / 2), (a[1] - b[1]) * MY);
export const shift = (p, dx, dy) => [p[0] + dx / mx(p[1]), p[1] + dy / MY];

/* ── decode ── */
export function undelta(a, [ox, oy]) {
  const out = []; let x = 0, y = 0;
  for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; out.push([+(ox + x / 1e5).toFixed(5), +(oy + y / 1e5).toFixed(5)]); }
  return out;
}
export function decodeMeta(m) {
  return { ...m, streets: m.streets.map(([name, cls, inCity, lines], i) => ({ i, name, cls, inCity: !!inCity, lines: lines.map((l) => undelta(l, m.origin)) })),
    water: m.water.map((r) => undelta(r, m.origin)), hbytes: null, tbits: null };
}
async function gunzip(res) {
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf[0] !== 0x1f || buf[1] !== 0x8b) return buf;            // the server already unpacked it
  return new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
}
const cache = new Map();
const need = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u} answered ${r.status}`); return r; };
/* → { meta: Promise, full: Promise } so the map can draw streets before the pixels land */
export function load(id) {
  if (!cache.has(id)) {
    const base = `data/ground/${id}`;
    const meta = need(`${base}.json`).then((r) => r.json()).then(decodeMeta);
    const heat = need(`${base}.heat.gz`).then(gunzip), trees = need(`${base}.trees.gz`).then(gunzip);
    const heatP = Promise.all([meta, heat]).then(([m, h]) => { m.hbytes = h; return m; });
    const full = Promise.all([heatP, trees]).then(([m, , ]) => m).then(async (m) => { m.tbits = await trees; return m; });
    for (const p of [meta, heatP, full]) p.catch(() => cache.delete(id));
    cache.set(id, { meta, heat: heatP, full });
  }
  return cache.get(id);
}

/* ── read a place ── */
export function heatCell(G, c, r) {
  const g = G.heat; if (c < 0 || r < 0 || c >= g.w || r >= g.h) return null;
  const b = G.hbytes[r * g.w + c]; return b ? (b - 1) / g.scale - g.offset : null;
}
export function heatAt(G, lon, lat) {
  const [x, y] = merc(lon, lat), g = G.heat, fx = (x - g.x0) / g.res - 0.5, fy = (g.y1 - y) / g.res - 0.5;
  const c = Math.floor(fx), r = Math.floor(fy), u = fx - c, v = fy - r;
  let s = 0, w = 0;
  for (const [dc, dr, k] of [[0, 0, (1 - u) * (1 - v)], [1, 0, u * (1 - v)], [0, 1, (1 - u) * v], [1, 1, u * v]]) {
    const h = heatCell(G, c + dc, r + dr); if (h != null) { s += h * k; w += k; }
  }
  return w > 0.25 ? s / w : null;
}
export function treeCell(G, c, r) {
  const g = G.trees; if (c < 0 || r < 0 || c >= g.w || r >= g.h) return 0;
  return (G.tbits[r * ((g.w + 7) >> 3) + (c >> 3)] >> (7 - (c & 7))) & 1;
}
export function treeAt(G, lon, lat) {
  const [x, y] = merc(lon, lat), g = G.trees;
  return treeCell(G, Math.floor((x - g.x0) / g.res), Math.floor((g.y1 - y) / g.res));
}
/* share of the 10 m cells within ~12 m that are tree cover */
export function shadeAt(G, lon, lat) {
  let n = 0; for (const dx of [-12, 0, 12]) for (const dy of [-12, 0, 12]) { const p = shift([lon, lat], dx, dy); n += treeAt(G, p[0], p[1]); }
  return n / 9;
}

/* ── one street as one path ── */
export const lineLength = (l) => { let d = 0; for (let i = 1; i < l.length; i++) d += metres(l[i - 1], l[i]); return d; };
export function chain(lines) {
  if (lines.length < 2) return lines.slice();
  const left = lines.map((l) => l.slice()), ends = left.flatMap((l) => [l[0], l.at(-1)]);
  // start from the end that is farthest from the middle, then always walk to the nearest piece
  const c = [ends.reduce((a, p) => a + p[0], 0) / ends.length, ends.reduce((a, p) => a + p[1], 0) / ends.length];
  let at = ends.reduce((a, p) => (metres(p, c) > metres(a, c) ? p : a));
  const out = [];
  while (left.length) {
    let bi = 0, bd = Infinity, rev = false;
    left.forEach((l, i) => { const a = metres(at, l[0]), b = metres(at, l.at(-1)); if (a < bd) { bd = a; bi = i; rev = false; } if (b < bd) { bd = b; bi = i; rev = true; } });
    const [l] = left.splice(bi, 1); if (rev) l.reverse();
    out.push(l); at = l.at(-1);
  }
  return out;
}
/* evenly spaced points with heading; d runs along the street in metres */
export function walk(lines, step = 15) {
  const pts = []; let d0 = 0;
  lines.forEach((l, li) => {
    const L = lineLength(l), n = Math.max(1, Math.round(L / step)), gap = L / n;
    let seg = 1, acc = 0, sl = metres(l[0], l[1] || l[0]);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) * gap;
      while (seg < l.length - 1 && acc + sl < t) { acc += sl; seg++; sl = metres(l[seg - 1], l[seg]); }
      const a = l[seg - 1], b = l[seg] || a, u = sl ? Math.min(1, (t - acc) / sl) : 0;
      const dx = (b[0] - a[0]) * mx(a[1]), dy = (b[1] - a[1]) * MY, q = Math.hypot(dx, dy) || 1;
      pts.push({ ll: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], d: d0 + t, li, dir: [dx / q, dy / q], end: Math.min(t, L - t) });
    }
    d0 += L;
  });
  return { pts, length: d0 };
}
export function profile(G, lines, step = 15) {
  const w = walk(chain(lines), step);
  let hs = 0, hn = 0, sh = 0;
  for (const p of w.pts) {
    p.heat = heatAt(G, ...p.ll); p.shade = shadeAt(G, ...p.ll);
    if (p.heat != null) { hs += p.heat; hn++; } sh += p.shade;
  }
  return { ...w, heat: hn ? hs / hn : null, shade: w.pts.length ? sh / w.pts.length : 0 };
}
/* the hottest, barest window of a long street */
export function hotStretch(prof, len) {
  if (prof.length <= len * 1.4) return [0, prof.length];
  const P = prof.pts; let best = -Infinity, at = 0, j = 0, s = 0; const score = (p) => (p.heat ?? -5) - 6 * p.shade;
  for (let i = 0; i < P.length; i++) {
    s += score(P[i]);
    while (P[i].d - P[j].d > len) s -= score(P[j++]);
    if (P[i].d - P[j].d > len * 0.9 && s / (i - j + 1) > best) { best = s / (i - j + 1); at = P[j].d; }
  }
  return [at, Math.min(prof.length, at + len)];
}
export function windowStats(prof, [a, b]) {
  const P = prof.pts.filter((p) => p.d >= a && p.d <= b), H = P.filter((p) => p.heat != null);
  return { pts: P, length: b - a, heat: H.length ? H.reduce((s, p) => s + p.heat, 0) / H.length : null, shade: P.length ? P.reduce((s, p) => s + p.shade, 0) / P.length : 0 };
}

/* ── every street, ranked ── */
export function rankStreets(G) {
  if (G.rank) return G.rank;
  const rows = [];
  for (const s of G.streets) {
    if (!s.inCity || s.cls < 2) continue;
    let h = 0, n = 0, sh = 0, len = 0;
    for (const l of s.lines) {
      len += lineLength(l);
      for (let i = 1; i < l.length; i++) for (const u of [0.25, 0.75]) {
        const x = l[i - 1][0] + (l[i][0] - l[i - 1][0]) * u, y = l[i - 1][1] + (l[i][1] - l[i - 1][1]) * u, v = heatAt(G, x, y);
        if (v != null) { h += v; n++; sh += treeAt(G, x, y); }
      }
    }
    if (n) rows.push({ i: s.i, heat: h / n, shade: sh / n, length: len });
  }
  return (G.rank = { rows, sorted: Float64Array.from(rows, (r) => r.heat).sort() });
}
export function percentile(sorted, v) { let a = 0, b = sorted.length; while (a < b) { const m = (a + b) >> 1; if (sorted[m] < v) a = m + 1; else b = m; } return sorted.length ? a / sorted.length : 0; }
/* The hottest bare local streets, at most one per neighbourhood, so a newcomer has somewhere real to start. */
export function starters(G, place, n = 5) {
  const seen = new Set(), out = [];
  for (const r of rankStreets(G).rows.filter((r) => r.length > 250 && r.length < 1600 && r.shade < 0.12 && G.streets[r.i].cls === 3).sort((a, b) => b.heat - a.heat)) {
    if (out.length >= n) break;
    const l = G.streets[r.i].lines[0], rough = place(...l[l.length >> 1]); if (!rough?.nb || rough.pop < 700 || rough.pop / rough.land_km2 < 1800) continue;
    const pr = profile(G, G.streets[r.i].lines), bg = place(...pr.pts[pr.pts.length >> 1].ll);   // the same reading the street's own sheet shows
    if (!bg?.nb || seen.has(bg.nb)) continue;
    seen.add(bg.nb); out.push({ ...r, heat: pr.heat, shade: pr.shade, nb: bg.nb });
  }
  return out.sort((a, b) => b.heat - a.heat);
}

/* ── search ── */
const AB = { street: "st", avenue: "ave", av: "ave", drive: "dr", road: "rd", lane: "ln", boulevard: "blvd", court: "ct", place: "pl", parkway: "pkwy", highway: "hwy",
  circle: "cir", terrace: "ter", trail: "trl", square: "sq", cove: "cv", expressway: "expy", freeway: "fwy", north: "n", south: "s", east: "e", west: "w",
  northeast: "ne", northwest: "nw", southeast: "se", southwest: "sw", saint: "st", mount: "mt", fort: "ft", first: "1st", second: "2nd", third: "3rd", fourth: "4th", fifth: "5th", sixth: "6th", seventh: "7th", eighth: "8th", ninth: "9th", tenth: "10th" };
const DIR = new Set(["n", "s", "e", "w", "ne", "nw", "se", "sw"]);
export const norm = (s) => String(s).toLowerCase().normalize("NFD").replace(/[^a-z0-9 ]+/g, "").trim().split(/\s+/).filter(Boolean).map((w) => AB[w] || w);
function near(a, b) {                                   // at most one typing slip
  if (Math.abs(a.length - b.length) > 1 || a.length < 4) return false;
  let i = 0, j = 0, miss = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++miss > 1) return false;
    if (a.length === b.length) { if (a[i] === b[j + 1] && a[i + 1] === b[j]) { i += 2; j += 2; } else { i++; j++; } } else if (a.length > b.length) i++; else j++;
  }
  return miss + (a.length - i) + (b.length - j) <= 1;
}
export function searchStreets(G, text, limit = 8) {
  const raw = String(text).split(",")[0], m = raw.match(/^\s*(\d+[a-z]?)\s+(?=\D|\d+(st|nd|rd|th))/i);
  const q = norm(m ? raw.slice(m[0].length) : raw); if (!q.length) return { house: null, hits: [] };
  const core = q.filter((w) => !DIR.has(w)); if (!core.length) return { house: null, hits: [] };
  G.sidx ??= G.streets.filter((s) => s.inCity).map((s) => ({ s, w: norm(s.name) }));
  const score = (w) => {
    let t = 0;
    q.forEach((x, k) => {
      const e = w.indexOf(x);
      if (e >= 0) t += DIR.has(x) ? 2 : 6; else if (w.some((y) => y.startsWith(x))) t += k === q.length - 1 ? 4 : 2; else if (w.some((y) => near(x, y))) t += 2; else t -= DIR.has(x) ? 1 : 7;
    });
    const first = w.find((x) => !DIR.has(x)); if (first?.startsWith(core[0])) t += 3;
    return t - 0.4 * Math.max(0, w.length - q.length);
  };
  const hits = [];
  for (const e of G.sidx) { const t = score(e.w); if (t > 1.5) hits.push([t, e.s]); }
  hits.sort((a, b) => b[0] - a[0] || len(b[1]) - len(a[1]));
  return { house: m ? m[1] : null, hits: hits.slice(0, limit).map((h) => h[1]) };
}
const len = (s) => (s.len ??= s.lines.reduce((a, l) => a + lineLength(l), 0));

/* nearest named street to a point, within r metres */
export function nearestStreet(G, p, r = 60, namedOnly = true) {
  let best = null, bd = r; const px = r / mx(p[1]), py = r / MY;
  for (const s of G.streets) {
    if (namedOnly && !s.name) continue;
    for (const l of s.lines) for (let i = 1; i < l.length; i++) {
      const a = l[i - 1], b = l[i];
      if (Math.min(a[0], b[0]) - px > p[0] || Math.max(a[0], b[0]) + px < p[0] || Math.min(a[1], b[1]) - py > p[1] || Math.max(a[1], b[1]) + py < p[1]) continue;
      const d = segDist(p, a, b); if (d < bd) { bd = d; best = s; }
    }
  }
  return best ? { street: best, d: bd } : null;
}
export function segDist(p, a, b) {
  const k = mx(p[1]), ax = (a[0] - p[0]) * k, ay = (a[1] - p[1]) * MY, bx = (b[0] - p[0]) * k, by = (b[1] - p[1]) * MY;
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(ax + t * dx, ay + t * dy);
}
