/* Parameter snapshots for the model, and plan links from the first version of Umbra, which
   are still read so that old links open as projects. */
import * as M from "./model.js";

export const BUDGET_MIN = 500, BUDGET_MAX = 500000;

/* Run fn with a plan's parameter snapshot, then restore the user's settings. */
export function withParams(p, fn) {
  const saved = { ...M.PARAMS };
  try { if (p) M.setParams(p); return fn(); } finally { Object.assign(M.PARAMS, saved); }
}

export function defaults(city) {
  return { budget: 20000, lambda: 2, goal: city.meta?.goal ?? city.goal ?? 0.4, years: 5, replant: true, siteSet: null, manual: { exclude: [], must: {} } };
}

/* URL query <-> scenario. Manual edits are encoded as feature indices in base36
   to keep links short: ex=1a.2f, mu=1a:300.2f:120 */
export function fromQuery(q, city) {
  const s = defaults(city);
  if (q.has("b")) s.budget = clamp(+q.get("b"), BUDGET_MIN, BUDGET_MAX) || s.budget;
  if (q.has("l")) s.lambda = clamp(+q.get("l"), 0, 4);
  if (q.has("g")) s.goal = clamp(+q.get("g"), 0.05, 0.9);
  if (q.has("sites")) s.siteSetId = q.get("sites");
  if (q.has("y")) s.years = clamp(Math.round(+q.get("y")), 1, 10) || 5;
  if (q.get("rp") === "0") s.replant = false;
  const F = city.features;
  const idx = (t) => { const i = parseInt(t, 36); return Number.isInteger(i) && F[i] ? F[i].id : null; };
  if (q.get("ex")) s.manual.exclude = q.get("ex").split(".").map(idx).filter(Boolean);
  if (q.get("mu")) for (const t of q.get("mu").split(".")) { const [a, n] = t.split(":"); const id = idx(a); if (id && +n > 0) s.manual.must[id] = Math.round(+n); }
  return s;
}
export function toQuery(s, city, extra = {}) {
  const q = { b: s.budget, l: +s.lambda.toFixed(1) };
  if (Math.abs(s.goal - (city.meta?.goal ?? 0.4)) > 1e-6) q.g = +s.goal.toFixed(3);
  if (s.siteSetId) q.sites = s.siteSetId;
  if (s.years !== 5) q.y = s.years;
  if (s.replant === false) q.rp = 0;
  const ex = s.manual.exclude.map((id) => city.byId.get(id)).filter((i) => i != null).map((i) => i.toString(36));
  if (ex.length) q.ex = ex.join(".");
  const mu = Object.entries(s.manual.must).map(([id, n]) => [city.byId.get(id), n]).filter(([i]) => i != null).map(([i, n]) => `${i.toString(36)}:${n}`);
  if (mu.length) q.mu = mu.join(".");
  return { ...q, ...extra };
}
const clamp = (x, a, b) => (Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : NaN);
