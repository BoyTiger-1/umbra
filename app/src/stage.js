/* The landing instrument: one real Austin block group as Landsat 9 saw it at noon
   on 18 July 2023, drawn pixel by pixel. Visitors plant trees inside it and the
   cooling shown comes from the model (a range, never one decorative number).
   The same canvas then pulls back to the whole city and to Umbra's plan. */
import { PARAMS, coolingRange, treesPerStep, gapOf } from "./model.js";

const STOPS = [[106, [20, 15, 13]], [118, [48, 23, 17]], [124, [104, 34, 21]], [129, [184, 66, 34]], [134, [236, 124, 50]], [139, [255, 204, 138]]];
export function tempRGB(t) {
  if (t <= STOPS[0][0]) return STOPS[0][1];
  for (let i = 1; i < STOPS.length; i++) {
    const [b, cb] = STOPS[i], [a, ca] = STOPS[i - 1];
    if (t <= b) { const u = (t - a) / (b - a); return ca.map((v, k) => Math.round(v + (cb[k] - v) * u)); }
  }
  return STOPS[STOPS.length - 1][1];
}
const anomRGB = (h) => `rgb(${tempRGB(123 + h * 1.25).join(",")})`;
const SHADE = "99,215,198";
const ease = (u) => 1 - Math.pow(1 - u, 3);
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function inRing(x, y, ring) {
  let ins = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function createStage(canvas, hero, city, plan, { onChange } = {}) {
  const ctx = canvas.getContext("2d");
  const bg = city.features[city.byId.get(hero.bg)] || hero;           // the model's own record for this block
  const px = hero.landsat.px.filter((p) => p[2] != null).map(([x, y, t]) => ({ x, y, t, inside: inRing(x, y, hero.ring) }));
  const hottest = px.filter((p) => p.inside).sort((a, b) => b.t - a.t);
  const crownM2 = PARAMS.CROWN_SQFT / 10.7639;
  const perTree = PARAMS.CROWN_SQFT / (bg.land_km2 * PARAMS.SQFT_PER_KM2);   // canopy fraction per tree
  const maxTrees = Math.round(gapOf(bg) / perTree);
  const slope = plan.slope;
  const planted = [];
  const rand = rng(7);
  let W = 0, H = 0, dpr = 1, mode = "block", prev = null, t0 = 0, raf = 0, hover = null, grow = 0;

  // geometry for the city view
  const feats = city.features;
  let bb = [Infinity, Infinity, -Infinity, -Infinity];
  for (const f of feats) for (const ring of rings(f.geometry)) for (const [x, y] of ring) {
    bb = [Math.min(bb[0], x), Math.min(bb[1], y), Math.max(bb[2], x), Math.max(bb[3], y)];
  }
  const kx = Math.cos(((bb[1] + bb[3]) / 2) * Math.PI / 180);

  function rings(g) { return g.type === "Polygon" ? g.coordinates : g.coordinates.flat(); }
  function layoutBlock() {
    const mob = W < 760;
    const s = Math.max(mob ? H * 0.9 : W * 0.78, mob ? W * 1.6 : H * 1.25) / (2 * hero.half_m);
    return { s, cx: W * (mob ? 0.5 : 0.7), cy: H * (mob ? 0.8 : 0.5) };
  }
  function layoutCity() {
    const mob = W < 760;
    const bw = (bb[2] - bb[0]) * kx, bh = bb[3] - bb[1];
    const s = Math.min((mob ? W * 0.92 : W * 0.5) / bw, (mob ? H * 0.42 : H * 0.84) / bh);
    const cx = mob ? W / 2 : W * 0.66, cy = mob ? H * 0.3 : H * 0.52;
    return (lon, lat) => [cx + (lon - (bb[0] + bb[2]) / 2) * kx * s, cy - (lat - (bb[1] + bb[3]) / 2) * s];
  }

  function cooling() {
    const x = planted.length * perTree;
    const [lo, hi] = coolingRange(bg, x, slope);
    return { trees: planted.length, canopy: bg.canopy + x, lo, hi, mid: (lo + hi) / 2, max: maxTrees };
  }

  function drawBlock(alpha) {
    const { s, cx, cy } = layoutBlock();
    const c = cooling(), shift = c.mid * Math.min(1, grow);
    const cell = 30 * s, gap = Math.max(1, cell * 0.08);
    ctx.globalAlpha = alpha;
    for (const p of px) {
      const t = p.inside ? p.t - shift : p.t;
      const [r, g, b] = tempRGB(t);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(cx + p.x * s - cell / 2 + gap / 2, cy - p.y * s - cell / 2 + gap / 2, cell - gap, cell - gap);
    }
    // fade the edge of the cut so it sits in the dark ground instead of ending in a hard square
    const R = hero.half_m * s, gr = ctx.createRadialGradient(cx, cy, R * 0.55, cx, cy, R * 1.02);
    gr.addColorStop(0, "rgba(12,10,9,0)"); gr.addColorStop(1, "rgba(12,10,9,1)");
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    // existing canopy, 10 m ESA WorldCover cells
    ctx.fillStyle = `rgba(${SHADE},.55)`;
    const tr = Math.max(1, 3.2 * s);
    for (const [x, y] of hero.worldcover.trees) ctx.fillRect(cx + x * s - tr / 2, cy - y * s - tr / 2, tr, tr);
    // the block group outline
    ctx.strokeStyle = "rgba(255,244,232,.9)"; ctx.lineWidth = 1.5; ctx.setLineDash([]);
    ctx.beginPath();
    hero.ring.forEach(([x, y], i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, cx + x * s, cy - y * s));
    ctx.closePath(); ctx.stroke();
    // planted trees: crown-sized discs
    const rad = Math.max(2.4, Math.sqrt(crownM2 / Math.PI) * s);
    for (const p of planted) {
      const k = Math.max(0, Math.min(1, (performance.now() - p.at) / 500));
      ctx.fillStyle = `rgba(${SHADE},${0.35 + 0.6 * ease(k)})`;
      ctx.beginPath(); ctx.arc(cx + p.x * s, cy - p.y * s, rad * (0.4 + 0.6 * ease(k)), 0, 7); ctx.fill();
    }
    if (hover && alpha === 1) {
      const hx = cx + hover.x * s, hy = cy - hover.y * s;
      ctx.strokeStyle = "rgba(255,244,232,.95)"; ctx.lineWidth = 1;
      ctx.strokeRect(hx - cell / 2, hy - cell / 2, cell, cell);
    }
    ctx.globalAlpha = 1;
  }

  function drawCity(alpha, withPlan) {
    const P = layoutCity();
    ctx.globalAlpha = alpha;
    feats.forEach((f, i) => {
      ctx.beginPath();
      for (const ring of rings(f.geometry)) ring.forEach(([x, y], k) => { const [a, b] = P(x, y); k ? ctx.lineTo(a, b) : ctx.moveTo(a, b); });
      if (withPlan) {
        const t = plan.trees[i];
        if (t > 0) ctx.fillStyle = `rgba(${SHADE},${0.45 + 0.55 * Math.min(1, t / 900)})`;
        else ctx.fillStyle = anomRGB(f.heat);
        ctx.globalAlpha = alpha * (t > 0 ? 1 : 0.22);
      } else ctx.fillStyle = anomRGB(f.heat);
      ctx.fill(); ctx.globalAlpha = alpha;
      ctx.strokeStyle = "rgba(12,10,9,.55)"; ctx.lineWidth = 0.4; ctx.stroke();
    });
    const f = city.features[city.byId.get(hero.bg)];
    if (f) {
      ctx.beginPath();
      for (const ring of rings(f.geometry)) ring.forEach(([x, y], k) => { const [a, b] = P(x, y); k ? ctx.lineTo(a, b) : ctx.moveTo(a, b); });
      ctx.strokeStyle = "#fff4e8"; ctx.lineWidth = 2; ctx.stroke();
      const [a, b] = P(...f.c);
      ctx.beginPath(); ctx.arc(a, b, 14, 0, 7); ctx.strokeStyle = "rgba(255,244,232,.7)"; ctx.lineWidth = 1; ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function paint(m, a) { if (m === "block") drawBlock(a); else drawCity(a, m === "plan"); }
  function frame() {
    raf = 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const now = performance.now();
    const u = prev ? Math.min(1, (now - t0) / 750) : 1;
    if (prev && u < 1) { paint(prev, 1 - ease(u)); paint(mode, ease(u)); } else { prev = null; paint(mode, 1); }
    if (grow < 1) grow = Math.min(1, grow + 0.06);
    const busy = (prev && u < 1) || grow < 1 || planted.some((p) => now - p.at < 520);
    if (busy && !reduced()) raf = requestAnimationFrame(frame);
    else if (busy) { grow = 1; prev = null; for (const p of planted) p.at = 0; raf = requestAnimationFrame(frame); }
  }
  const draw = () => { if (!raf) raf = requestAnimationFrame(frame); };

  function resize() {
    const r = canvas.getBoundingClientRect();
    W = r.width; H = r.height; dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    draw();
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas);

  function toLocal(ev) {
    const r = canvas.getBoundingClientRect(), { s, cx, cy } = layoutBlock();
    return { x: (ev.clientX - r.left - cx) / s, y: -(ev.clientY - r.top - cy) / s, sx: ev.clientX - r.left, sy: ev.clientY - r.top };
  }
  function nearestPixel(x, y) {
    let best = null, d = 22 * 22;
    for (const p of px) { const e = (p.x - x) ** 2 + (p.y - y) ** 2; if (e < d) { d = e; best = p; } }
    return best;
  }
  function plantAt(x, y, n) {
    const now = performance.now();
    let placed = 0, tries = 0;
    while (placed < n && planted.length < maxTrees && tries++ < n * 30) {
      const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 42;
      const tx = x + Math.cos(a) * r, ty = y + Math.sin(a) * r;
      if (!inRing(tx, ty, hero.ring)) continue;
      planted.push({ x: tx, y: ty, at: now + placed * 6 }); placed++;
    }
    grow = 0; draw(); onChange?.(cooling());
    return placed;
  }
  let next = 0;
  const api = {
    cooling,
    plantHottest(n = 40) {
      if (planted.length >= maxTrees) return 0;
      const p = hottest[(next++ * 7) % hottest.length];
      return plantAt(p.x, p.y, n);
    },
    plantAll() { let guard = 0; while (planted.length < maxTrees && guard++ < 400) api.plantHottest(40); },
    reset() { planted.length = 0; next = 0; grow = 1; draw(); onChange?.(cooling()); },
    setMode(m) { if (m === mode) return; prev = mode; mode = m; t0 = performance.now(); if (reduced()) prev = null; hover = null; draw(); },
    get mode() { return mode; },
    destroy() { ro.disconnect(); cancelAnimationFrame(raf); },
    tooltip: null,
  };

  canvas.addEventListener("pointermove", (ev) => {
    if (mode !== "block") { hover = null; api.onHover?.(null); return; }
    const q = toLocal(ev), p = nearestPixel(q.x, q.y);
    if (p !== hover) { hover = p; draw(); }
    const shift = p && p.inside ? cooling().mid : 0;
    api.onHover?.(p ? { t: p.t - shift, raw: p.t, inside: p.inside, sx: q.sx, sy: q.sy, cooled: shift > 0 } : null);
  });
  canvas.addEventListener("pointerleave", () => { hover = null; draw(); api.onHover?.(null); });
  canvas.addEventListener("click", (ev) => {
    if (mode !== "block") return;
    const q = toLocal(ev);
    if (!inRing(q.x, q.y, hero.ring)) { api.onMiss?.(); return; }
    plantAt(q.x, q.y, 40);
  });
  resize();
  return api;
}

export const treesStep = treesPerStep;
