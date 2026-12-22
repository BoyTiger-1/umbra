/* City registry: the five precomputed cities shipped with the app plus any city the
   user has uploaded (kept in IndexedDB). Everything downstream sees one shape. */
import * as store from "./store.js";

let indexP = null;
const cache = new Map();

export async function cityIndex() {
  if (!indexP) indexP = fetch("data/cities/index.json").then((r) => { if (!r.ok) throw new Error(`index ${r.status}`); return r.json(); })
    .catch((e) => { indexP = null; throw e; });
  const builtin = await indexP;
  const custom = (await store.all("cities")).map((c) => ({
    id: c.id, city: c.city, custom: true, n: c.features.length, pop: c.features.reduce((s, f) => s + f.pop, 0),
    goal: c.goal ?? 0.4, goal_note: "Set when imported", canopy: c.features.reduce((s, f) => s + f.canopy * f.pop, 0) / Math.max(1, c.features.reduce((s, f) => s + f.pop, 0)),
    holc: c.features.filter((f) => f.holc).length, scenes: [], created: c.created,
  }));
  return [...builtin, ...custom];
}

export async function loadCity(id) {
  if (cache.has(id)) return cache.get(id);
  let d;
  if (id.startsWith("custom-")) {
    d = await store.get("cities", id);
    if (!d) throw new Error("This uploaded city is no longer saved in this browser.");
  } else {
    const r = await fetch(`data/cities/${encodeURIComponent(id)}.json`);
    if (!r.ok) throw new Error(r.status === 404 ? `No city called "${id}".` : `Couldn't load ${id} (${r.status}).`);
    d = await r.json();
  }
  const meta = (await cityIndex()).find((c) => c.id === id) || {};
  const city = { ...d, meta, byId: new Map(d.features.map((f, i) => [f.id, i])) };
  if (id === "austin") city.validation = await fetch("data/cities/austin_validation.json").then((r) => (r.ok ? r.json() : null)).catch(() => null);
  cache.set(id, city);
  return city;
}

export function forget(id) { cache.delete(id); }
export const label = (bg) => bg.nb || `Block group …${bg.id.slice(-6)}`;
