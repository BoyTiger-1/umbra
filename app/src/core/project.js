/* A project: one area, some ways to spend the trees, a species mix, dates, stops and care.
   Every cooling, relief and survival number comes from model.js; this file only decides
   which blocks take part and turns a plan into places on real streets. */
import * as M from "../model.js";
import { withParams } from "../scenario.js";
import { toOpts, geomContains, bbox } from "../importer.js";
import { walk, chain, metres, shift, heatAt, treeAt, segDist } from "./ground.js";

export const WAYS = {
  relief: { name: "Most relief", say: "The next tree always goes where it cools the most people who need it." },
  even: { name: "Even share", say: "Every block gets the same share of its own gap." },
  hot: { name: "Hottest first", say: "Fill the hottest block, then the next." },
};
const SIDE = 45;                                  // metres either side of a street that count as "on it"
export const uid = (p = "p") => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function newProject(cityId, area, name, extra = {}) {
  const now = Date.now(), n = area.kind === "city" ? 20000 : area.kind === "street" ? 40 : 60;
  return { v: 1, id: uid(), cityId, name, area, lambda: 2, goal: null, years: area.kind === "city" ? 5 : 1, replant: true,
    options: [{ id: "a", way: "relief", trees: n }, { id: "b", way: "even", trees: n }, { id: "c", way: "hot", trees: n }], choice: null,
    species: [], date: null, perDay: area.kind === "city" ? 80 : 20, inches: 2, stops: null, docs: {}, created: now, updated: now, ...extra };
}

/* ── which blocks, and how much of each: Map(index → share 0..1) ── */
export function areaShares(F, area) {
  if (area.kind === "city") return new Map(F.map((_, i) => [i, 1]));
  if (area.kind === "blocks") return new Map(area.ids.map((id) => F.findIndex((f) => f.id === id)).filter((i) => i >= 0).map((i) => [i, 1]));
  const boxes = (F.boxes ??= F.map((f) => bbox(f.geometry)));
  const at = (x, y) => { for (let i = 0; i < F.length; i++) { const b = boxes[i]; if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && geomContains(F[i].geometry, x, y)) return i; } return -1; };
  const m2 = new Map(), add = (i, a) => i >= 0 && m2.set(i, (m2.get(i) || 0) + a);
  if (area.kind === "street") {
    const step = 10;
    for (const p of walk(area.lines, step).pts) for (const s of [-1, 1]) for (const o of [SIDE * 0.25, SIDE * 0.75]) {
      const q = shift(p.ll, -p.dir[1] * o * s, p.dir[0] * o * s); add(at(q[0], q[1]), step * SIDE / 2);
    }
  } else {
    const g = { type: "Polygon", coordinates: [[...area.ring, area.ring[0]]] }, b = bbox(g), w = metres([b[0], b[1]], [b[2], b[1]]), h = metres([b[0], b[1]], [b[0], b[3]]);
    const n = 90, dx = (b[2] - b[0]) / n, dy = (b[3] - b[1]) / n, cell = (w * h) / (n * n);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const x = b[0] + (c + 0.5) * dx, y = b[1] + (r + 0.5) * dy; if (geomContains(g, x, y)) add(at(x, y), cell); }
  }
  return new Map([...m2].map(([i, a]) => [i, Math.min(1, a / (F[i].land_km2 * 1e6))]).filter(([, s]) => s > 0.002).sort((a, b) => b[1] - a[1]));
}
/* trees that fit before a block reaches the canopy goal, scaled to the part inside the area */
export const roomFor = (bg, share = 1) => Math.floor((M.gapOf(bg) * share * bg.land_km2 * M.PARAMS.SQFT_PER_KM2) / M.PARAMS.CROWN_SQFT);

/* The model plants in half-point canopy steps. That is 90 trees in a big block, too coarse
   for a street project, so small budgets use a finer step of the same curve: the smallest lot
   that still turns into nearly whole trees in every block. */
export function stepFor(blocks, trees) {
  const per = (st, f) => (st * f.land_km2 * M.DEFAULTS.SQFT_PER_KM2) / M.PARAMS.CROWN_SQFT;
  const typ = [...blocks].sort((a, b) => a.land_km2 - b.land_km2)[blocks.length >> 1]; let st = M.DEFAULTS.STEP;
  if (per(st, typ) <= trees / 15) return st;
  if (blocks.length > 12) { const small = Math.min(...blocks.map((f) => f.land_km2)); while (per(st, typ) > trees / 15 && per(st / 2, { land_km2: small }) >= 4) st /= 2; return st; }
  let best = null;
  for (let c = 1; c <= Math.max(1, trees / 10); c++) for (const f of blocks) {
    const s = c / per(1, f); if (s > st) continue; const err = Math.max(...blocks.map((b) => { const x = per(s, b); return Math.abs(Math.max(1, Math.round(x)) - x) / x; }));
    if (!best || err < best[0] - 0.02) best = [err, s]; if (err < 0.06) return s;
  }
  return best && best[0] < 0.6 ? best[1] : st;
}

export function goalOf(city, p) { return p.goal ?? city.meta?.goal ?? city.goal ?? 0.4; }

export function evaluate(city, p, o, { survival = null, spots = null } = {}) {
  const F = city.features, shares = (city.shareCache ??= new WeakMap()).get(p.area) || areaShares(F, p.area);
  city.shareCache.set(p.area, shares);
  const idx = [...shares.keys()], sub = idx.map((i) => F[i]);
  const slope = (city.slope ??= M.empiricalSlope(F));
  if (!sub.length) return { empty: true, idx, sub, shares, slope };
  return withParams({ GOAL: goalOf(city, p), STEP: stepFor(sub, o.trees) }, () => {
    const opts = toOpts(sub, p.siteSet, p.manual || {});
    sub.forEach((f, k) => { const s = shares.get(idx[k]); if (s < 0.98) opts.cap.set(k, Math.min(opts.cap.get(k) ?? Infinity, roomFor(f, s))); if (spots) opts.cap.set(k, Math.min(opts.cap.get(k) ?? Infinity, spots.get(f.id) || 0)); });
    const g = o.way === "even" ? M.chooseSpread(sub, o.trees, p.lambda, opts) : o.way === "hot" ? M.chooseHottestFirst(sub, o.trees, p.lambda, opts) : M.chooseGreedy(sub, o.trees, p.lambda, opts);
    if (!g.log) { g.log = []; const left = g.steps.slice(); const order = sub.map((_, k) => k).sort((a, b) => sub[b].heat - sub[a].heat);
      if (o.way === "hot") order.forEach((k) => { while (left[k]-- > 0) g.log.push(k); }); else for (let more = true; more;) { more = false; order.forEach((k) => { if (left[k] > 0) { left[k]--; g.log.push(k); more = true; } }); } }
    let lo = 0, hi = 0, pop = 0, room = 0;
    sub.forEach((f, k) => {
      room += opts.exclude.has(k) ? 0 : Math.min(opts.cap.get(k) ?? Infinity, roomFor(f));
      if (!g.steps[k]) return;
      const [a, b] = M.coolingRange(f, g.steps[k] * M.PARAMS.STEP, slope); lo += a * f.pop; hi += b * f.pop; pop += f.pop;
    });
    const ub = M.upperBound(sub, o.trees, p.lambda, opts), sched = M.schedule(sub, g, p.years, slope, p.replant !== false, survival || undefined);
    return { g, idx, sub, shares, slope, opts, room, people: pop, cool: pop ? [lo / pop, hi / pop] : [0, 0], cost: g.trees * M.PARAMS.COST_PER_TREE,
      step: M.PARAMS.STEP, ub, optimality: ub > 0 ? g.vulnPersonDegrees / ub : 1, sched,
      alloc: new Map(idx.map((i, k) => [i, g.treesBG[k]]).filter((x) => x[1] > 0)) };
  });
}
/* share of planted trees still standing after t years, without replacing any */
export const standing = (t, s = M.SCHED.SURV) => [Math.pow(s[0], t), Math.pow(s[1], t)];

/* ── a plan becomes places ──
   Candidate spots sit 7 m off the centre line of local streets, 12 m apart, away from
   corners and from cells the satellite already sees as tree. The hottest, barest side of
   a street fills first and stays together, so a crew has few stops. */
export const SPACING = 12, OFFSET = 7, PER_STOP = 10, MAX_TREES = 2000;
export function makeStops(G, city, p, res, { max = MAX_TREES } = {}) {
  const F = city.features, find = (city.find ??= locate(F)), left = new Map(res.alloc), inside = insideArea(p.area), groups = new Map();
  const bb = boundsOf(F, [...left.keys()]);
  const lines = p.area.kind === "street" ? [{ name: p.area.street, cls: 3, lines: p.area.lines }] : G.streets.filter((s) => s.cls === 3 && s.name && s.lines.some((l) => l.some((q) => q[0] > bb[0] && q[0] < bb[2] && q[1] > bb[1] && q[1] < bb[3])));
  for (const s of lines) for (const w of walk(chain(s.lines), SPACING).pts) {
    if (w.end < 14 || w.ll[0] < bb[0] || w.ll[0] > bb[2] || w.ll[1] < bb[1] || w.ll[1] > bb[3]) continue;
    for (const side of [-1, 1]) {
      const q = shift(w.ll, -w.dir[1] * OFFSET * side, w.dir[0] * OFFSET * side), i = find(q[0], q[1]);
      if (!left.has(i) || !inside(q)) continue;
      const bare = !treeAt(G, q[0], q[1]), k = `${i}|${s.name}|${side}|${Math.floor(w.d / 400)}`;
      if (!groups.has(k)) groups.set(k, { i, street: s.name, all: 0, spots: [], heat: 0, hn: 0 });
      const g = groups.get(k), h = heatAt(G, q[0], q[1]); g.all++; if (h != null) { g.heat += h; g.hn++; }
      if (bare) g.spots.push(q);
    }
  }
  const order = [...groups.values()].filter((g) => g.spots.length).map((g) => ({ ...g, heat: g.hn ? g.heat / g.hn : 0, bare: g.spots.length / g.all })).sort((a, b) => b.heat + 4 * b.bare - a.heat - 4 * a.bare);
  const stops = []; let placed = 0;
  for (const g of order) {
    const n = Math.min(left.get(g.i), g.spots.length, max - placed); if (n <= 0) continue;
    left.set(g.i, left.get(g.i) - n); placed += n;
    for (let a = 0; a < n; a += PER_STOP) stops.push({ block: F[g.i].id, street: g.street, heat: +g.heat.toFixed(1), trees: g.spots.slice(a, Math.min(n, a + PER_STOP)).map((ll) => ({ ll: ll.map((v) => +v.toFixed(6)) })) });
  }
  const out = route(stops).map((s, k) => ({ id: `s${k + 1}`, ...s }));
  return { stops: out, placed, wanted: [...res.alloc.values()].reduce((a, b) => a + b, 0), short: [...left.values()].reduce((a, b) => a + b, 0) };
}
/* open places along a street project, by block: a plan never promises more than fit */
export function spotsAlong(G, city, p) {
  const all = new Map([...areaShares(city.features, p.area).keys()].map((i) => [i, Infinity])), n = new Map();
  for (const s of makeStops(G, city, p, { alloc: all }, { max: Infinity }).stops) n.set(s.block, (n.get(s.block) || 0) + s.trees.length);
  return n;
}

export function locate(F) {
  const boxes = (F.boxes ??= F.map((f) => bbox(f.geometry))); let last = -1;
  const hit = (i, x, y) => { const b = boxes[i]; return x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && geomContains(F[i].geometry, x, y); };
  return (x, y) => { if (last >= 0 && hit(last, x, y)) return last; for (let i = 0; i < F.length; i++) if (hit(i, x, y)) return (last = i); return -1; };
}
export function insideArea(area) {
  if (area.kind === "poly") { const g = { type: "Polygon", coordinates: [[...area.ring, area.ring[0]]] }; return (q) => geomContains(g, q[0], q[1]); }
  return () => true;
}
function boundsOf(F, ids) { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const i of ids) { const x = (F.boxes ??= F.map((f) => bbox(f.geometry)))[i]; b[0] = Math.min(b[0], x[0]); b[1] = Math.min(b[1], x[1]); b[2] = Math.max(b[2], x[2]); b[3] = Math.max(b[3], x[3]); } return b; }
export const stopAt = (s) => { const t = s.trees; return [t.reduce((a, x) => a + x.ll[0], 0) / t.length, t.reduce((a, x) => a + x.ll[1], 0) / t.length]; };

/* visiting order: nearest next stop, then uncross the path (2-opt) */
export function route(stops) {
  if (stops.length < 3) return stops;
  const P = stops.map(stopAt), n = P.length, left = new Set(P.keys()); let at = P.reduce((b, p, i) => (p[0] < P[b][0] ? i : b), 0); const o = [at]; left.delete(at);
  while (left.size) { let bi = -1, bd = Infinity; for (const j of left) { const d = metres(P[at], P[j]); if (d < bd) { bd = d; bi = j; } } o.push(bi); left.delete(bi); at = bi; }
  if (n <= 220) for (let pass = 0, better = true; better && pass < 12; pass++) {
    better = false;
    for (let i = 0; i < n - 2; i++) for (let j = i + 2; j < n; j++) {
      const a = P[o[i]], b = P[o[i + 1]], c = P[o[j]], d = o[j + 1] != null ? P[o[j + 1]] : null;
      if (metres(a, c) + (d ? metres(b, d) : 0) + 0.01 < metres(a, b) + (d ? metres(c, d) : 0)) { o.splice(i + 1, j - i, ...o.slice(i + 1, j + 1).reverse()); better = true; }
    }
  }
  return o.map((i) => stops[i]);
}
export const routeLength = (stops) => stops.reduce((s, x, i) => s + (i ? metres(stopAt(stops[i - 1]), stopAt(x)) : 0), 0);

/* spread the species mix along the stops so no kind stands alone in one long row */
export function assignSpecies(stops, mix) {
  const tot = mix.reduce((a, m) => a + m.share, 0); if (!tot) return stops.map((s) => ({ ...s, trees: s.trees.map(({ sp, ...t }) => t) }));
  const given = mix.map(() => 0); let n = 0;
  return stops.map((s) => ({ ...s, trees: s.trees.map((t) => { n++; let b = 0, bv = -Infinity; mix.forEach((m, k) => { const v = (n * m.share) / tot - given[k]; if (v > bv + 1e-9) { bv = v; b = k; } }); given[b]++; return { ...t, sp: mix[b].id }; }) }));
}
/* working days: stops in order, a new day whenever the crew's daily number is reached */
export function crewDays(stops, perDay) {
  const days = []; let cur = null, n = Infinity;
  for (const s of stops) { if (n + s.trees.length > perDay && n > 0) { cur = { stops: [], trees: 0 }; days.push(cur); n = 0; } cur.stops.push(s); cur.trees += s.trees.length; n += s.trees.length; }
  return days;
}

/* ── the walk on the map ── */
export const STEPS = [["street", "Look"], ["area", "Area"], ["plan", "Plan"], ["trees", "Trees"], ["dates", "Dates"], ["crew", "Crew"], ["case", "Case"], ["care", "Care"]];
export function done(p) {
  if (!p) return {};
  const all = (p.stops || []).flatMap((s) => s.trees);
  return { street: true, area: true, plan: !!p.choice, trees: p.species.length > 0, dates: !!p.date, crew: !!p.crewSeen, case: !!p.caseSeen, care: all.some((t) => t.planted) };
}
export function nextStep(p) { const d = done(p); return (STEPS.find(([k]) => !d[k]) || ["care"])[0]; }

/* ── links ── */
const b64 = (u) => { let s = ""; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const pipe = async (u, T, kind) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new T(kind))).arrayBuffer());
export async function toLink(p, limit = 7000) {
  const { docs, siteSet, ...rest } = p;
  const enc = async (o) => b64(await pipe(new TextEncoder().encode(JSON.stringify(o)), CompressionStream, "deflate-raw"));
  let s = await enc({ ...rest, docs, ...(siteSet ? { siteSet } : {}) }), dropped = false;
  if (s.length > limit) { s = await enc({ ...rest, stops: null }); dropped = true; }
  return { data: s, dropped };
}
export async function fromLink(s) { return check(JSON.parse(new TextDecoder().decode(await pipe(unb64(s), DecompressionStream, "deflate-raw")))); }

/* Anything from a link or a file is checked before it is used. */
export function check(o) {
  const bad = (m) => { throw new Error(m); };
  if (!o || typeof o !== "object" || o.v !== 1) bad("This isn't an Umbra project.");
  const num = (v, a, b, d) => (Number.isFinite(+v) && v !== null ? Math.min(b, Math.max(a, +v)) : d), str = (v, n = 120) => String(v ?? "").slice(0, n), ll = (q) => Array.isArray(q) && q.length === 2 && q.every(Number.isFinite) && Math.abs(q[0]) <= 180 && Math.abs(q[1]) <= 90;
  const A = o.area || {}, k = A.kind;
  const area = k === "city" ? { kind: k } : k === "blocks" && Array.isArray(A.ids) ? { kind: k, ids: A.ids.map((x) => str(x, 40)) }
    : k === "poly" && Array.isArray(A.ring) && A.ring.length > 2 && A.ring.every(ll) ? { kind: k, ring: A.ring }
    : k === "street" && Array.isArray(A.lines) && A.lines.length && A.lines.every((l) => Array.isArray(l) && l.length > 1 && l.every(ll)) ? { kind: k, street: str(A.street), lines: A.lines } : bad("The project's area is missing or damaged.");
  const day = (d) => (/^\d{4}-\d\d-\d\d$/.test(d) ? d : null);
  const options = (Array.isArray(o.options) ? o.options : []).slice(0, 6).filter((x) => WAYS[x?.way]).map((x, i) => ({ id: str(x.id || "abcdef"[i], 8), way: x.way, trees: Math.round(num(x.trees, 1, 500000, 40)) }));
  if (!options.length) bad("The project has no planting options.");
  const stops = Array.isArray(o.stops) ? o.stops.filter((s) => Array.isArray(s?.trees)).slice(0, 2000).map((s, i) => ({ id: `s${i + 1}`, block: str(s.block, 40), street: str(s.street), heat: num(s.heat, -60, 60, 0),
    ...(s.note ? { note: str(s.note, 300) } : {}), trees: s.trees.filter((t) => ll(t?.ll)).map((t) => ({ ll: t.ll, ...(t.sp ? { sp: str(t.sp, 12) } : {}), ...(day(t.planted) ? { planted: t.planted } : {}),
      ...(Array.isArray(t.checks) ? { checks: t.checks.filter((c) => day(c?.d) && ["ok", "weak", "dead"].includes(c.s)).map((c) => ({ d: c.d, s: c.s })) } : {}) })) })).filter((s) => s.trees.length) : null;
  const docs = {}; for (const [a, b] of Object.entries(o.docs || {})) if (typeof b === "string") docs[str(a, 40)] = b.slice(0, 4000);
  const S = o.siteSet && typeof o.siteSet === "object" ? { siteSet: { name: str(o.siteSet.name), sitesOnly: !!o.siteSet.sitesOnly, caps: ints(o.siteSet.caps), must: ints(o.siteSet.must), exclude: (o.siteSet.exclude || []).map((x) => str(x, 40)) } } : {};
  return { v: 1, id: str(o.id, 40).replace(/[^\w-]/g, "") || uid(), cityId: str(o.cityId, 60), name: str(o.name, 80) || "Shared project", area, lambda: num(o.lambda, 0, 4, 2), goal: o.goal == null ? null : num(o.goal, 0.05, 0.9, 0.4),
    years: Math.round(num(o.years, 1, 10, 1)), replant: o.replant !== false, options, choice: options.some((x) => x.id === o.choice) ? o.choice : null,
    species: (Array.isArray(o.species) ? o.species : []).slice(0, 12).map((s) => ({ id: str(s?.id, 12), share: num(s?.share, 1, 100, 1) })), date: day(o.date), perDay: Math.round(num(o.perDay, 1, 500, 20)), inches: num(o.inches, 0.5, 6, 2),
    stops: stops?.length ? stops : null, ...(o.short > 0 ? { short: Math.round(num(o.short, 0, 5e5, 0)) } : {}), ...(o.placed > 0 ? { placed: Math.round(num(o.placed, 0, 5e5, 0)) } : {}), docs, crewSeen: !!o.crewSeen, caseSeen: !!o.caseSeen, created: num(o.created, 0, 1e14, Date.now()), updated: num(o.updated, 0, 1e14, Date.now()),
    ...(o.manual ? { manual: { exclude: (o.manual.exclude || []).map((x) => str(x, 40)), must: ints(o.manual.must) } } : {}), ...S };
}
const ints = (m) => Object.fromEntries(Object.entries(m || {}).filter(([, n]) => Number.isFinite(+n) && +n >= 0).map(([a, n]) => [String(a).slice(0, 40), Math.round(+n)]));
export { segDist };
