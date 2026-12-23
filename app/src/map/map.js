/* The map that is the window. Wraps MapLibre so the rest of the app never sees it. */
import { crownLayer, SUN } from "./crowns.js";
import { heatCanvas, shadeCanvas, heatCSS, riskCSS, coolCSS, HOLC } from "./paint.js";
import { merc, unmerc, undelta, treeCell } from "../core/ground.js";
import { gapOf, vulnerability } from "../model.js";
import { stopAt } from "../core/project.js";

const FC = (features = []) => ({ type: "FeatureCollection", features });
const line = (c, p = {}) => ({ type: "Feature", properties: p, geometry: { type: "LineString", coordinates: c } });
const EARTH = 2 * Math.PI * 6378137, m01 = (ll) => { const [x, y] = merc(ll[0], ll[1]); return [0.5 + x / EARTH, 0.5 - y / EARTH]; };
const SANS = ["Alegreya Sans"], ITAL = ["Alegreya"];
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const Z = (...s) => ["interpolate", ["linear"], ["zoom"], ...s];

export function canDraw() { try { const c = document.createElement("canvas"); return !!c.getContext("webgl2") && !!window.maplibregl; } catch { return false; } }

export async function createMap(el, start) {
  await Promise.all(["500 24px 'Alegreya Sans'", "700 24px 'Alegreya Sans'", "italic 600 24px 'Alegreya'"].map((f) => document.fonts.load(f).catch(() => {})));
  const crowns = crownLayer(), empty = { type: "geojson", data: FC() };
  const map = new maplibregl.Map({
    container: el, attributionControl: false, center: start.center, zoom: start.zoom, pitch: start.pitch ?? 0, bearing: start.bearing ?? 0, maxPitch: 72, minZoom: 9, maxZoom: 19, pixelRatio: Math.min(2, devicePixelRatio), dragRotate: true, canvasContextAttributes: { antialias: true }, fadeDuration: 150,
    localIdeographFontFamily: false,
    style: { version: 8, light: { anchor: "map", position: [1.4, 315, 42], color: "#fff4dc", intensity: 0.45 }, sources: { blocks: { type: "geojson", data: FC(), promoteId: "i", tolerance: 0.2 }, roads: { type: "geojson", data: FC(), tolerance: 0.5 }, water: empty, bld: { type: "geojson", data: FC(), tolerance: 0.1 }, street: empty, area: empty, stops: empty, route: empty, places: empty, draw: empty }, layers: [
      { id: "bg", type: "background", paint: { "background-color": "#f3d199" } },
      { id: "water", type: "fill", source: "water", paint: { "fill-color": "#5fa9b8" } },
      { id: "block-fill", type: "fill", source: "blocks", paint: { "fill-color": ["coalesce", ["feature-state", "c"], "rgba(0,0,0,0)"], "fill-opacity": ["coalesce", ["feature-state", "o"], 0] } },
      { id: "road-minor", type: "line", source: "roads", filter: [">=", ["get", "c"], 3], minzoom: 11.8, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#fff3d9", "line-opacity": Z(11.8, 0, 13, 0.5, 15, 0.85), "line-width": Z(12, 0.4, 14, 1.6, 16, 7, 18, 26) } },
      { id: "road-major", type: "line", source: "roads", filter: ["<", ["get", "c"], 3], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#fff8e6", "line-opacity": 0.92, "line-width": Z(9, 0.7, 12, 2, 14, 4.5, 16, 13, 18, 34) } },
      { id: "block-line", type: "line", source: "blocks", paint: { "line-color": "#4a1230", "line-opacity": ["case", ["boolean", ["feature-state", "sel"], false], 1, ["boolean", ["feature-state", "hov"], false], 0.55, 0], "line-width": ["case", ["boolean", ["feature-state", "sel"], false], 3, 1.5] } },
      { id: "area-fill", type: "fill", source: "area", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": "#0c4a40", "fill-opacity": 0.14 } },
      { id: "area-line", type: "line", source: "area", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#0c4a40", "line-width": 3.5, "line-dasharray": [2, 1.6] } },
      { id: "street-case", type: "line", source: "street", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#0b3b34", "line-width": Z(10, 5, 14, 11, 16, 22, 18, 48) } },
      { id: "street-line", type: "line", source: "street", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffe14d", "line-width": Z(10, 2.5, 14, 6, 16, 14, 18, 36) } },
      { id: "bld-shade", type: "fill", source: "bld", minzoom: 14, paint: { "fill-color": "#3b1530", "fill-opacity": Z(14, 0, 15, 0.22), "fill-translate": Z(14, ["literal", [1.5, 1.2]], 16, ["literal", [5, 4]], 18, ["literal", [18, 14]]), "fill-translate-anchor": "map" } },
      { id: "bld", type: "fill-extrusion", source: "bld", minzoom: 14, paint: { "fill-extrusion-color": ["interpolate", ["linear"], ["get", "h"], 3, "#fff0d8", 14, "#ffe3c0", 60, "#ffd2a8"], "fill-extrusion-height": Z(14, 0, 14.8, ["get", "h"]), "fill-extrusion-opacity": 0.96, "fill-extrusion-vertical-gradient": true } },
      { id: "route", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#0b3b34", "line-width": 3, "line-dasharray": [0.2, 2] } },
      { id: "stop-dot", type: "circle", source: "stops", maxzoom: 14.2, paint: { "circle-color": "#c8ea52", "circle-stroke-color": "#0b3b34", "circle-stroke-width": 1.5, "circle-radius": Z(9, 1.5, 14, 5) } },
      { id: "road-name", type: "symbol", source: "roads", minzoom: 13.6, filter: ["!=", ["get", "n"], ""], layout: { "symbol-placement": "line", "text-field": ["get", "n"], "text-font": SANS, "text-size": Z(13.6, 12, 17, 18), "symbol-spacing": 320, "text-padding": 6, "symbol-sort-key": ["get", "c"] }, paint: { "text-color": "#4a1f2c", "text-halo-color": "rgba(255,243,217,.92)", "text-halo-width": 1.8 } },
      { id: "place", type: "symbol", source: "places", minzoom: 10.6, maxzoom: 15.6, layout: { "text-field": ["get", "n"], "text-font": ITAL, "text-size": Z(10.6, 13, 15, 23), "text-max-width": 7, "text-letter-spacing": 0.03, "text-padding": 14, "symbol-sort-key": ["-", ["get", "p"]] }, paint: { "text-color": "#3d1029", "text-halo-color": "rgba(255,238,205,.85)", "text-halo-width": 2 } },
      { id: "draw-fill", type: "fill", source: "draw", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": "#0c4a40", "fill-opacity": 0.2 } },
      { id: "draw-line", type: "line", source: "draw", paint: { "line-color": "#0c4a40", "line-width": 3.5 } },
      { id: "draw-dot", type: "circle", source: "draw", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 8, "circle-color": "#ffe14d", "circle-stroke-color": "#0b3b34", "circle-stroke-width": 3 } },
    ] },
  });
  map.touchZoomRotate.enableRotation(); map.keyboard.enable();
  await new Promise((r) => (map.isStyleLoaded() ? r() : map.once("load", r)));
  map.addLayer(crowns, "road-name");
  map.getCanvas().setAttribute("aria-label", "Map of midday ground heat, trees and streets. Arrow keys move it, plus and minus zoom.");

  const api = { map, crowns, city: null, G: null, layer: "heat", pad: { top: 0, bottom: 0, left: 0, right: 0 } };
  let marks = [], plan = null, planned = [], hov = null, sel = null;
  const src = (id) => map.getSource(id);

  api.setCity = (city) => {
    api.city = city; sel = hov = null; plan = null;
    map.removeFeatureState({ source: "blocks" });
    src("blocks").setData(FC(city.features.map((f, i) => ({ type: "Feature", properties: { i }, geometry: f.geometry }))));
    const nb = new Map(); for (const f of city.features) { if (!f.nb) continue; const e = nb.get(f.nb) || { x: 0, y: 0, p: 0 }; e.x += f.c[0] * f.pop; e.y += f.c[1] * f.pop; e.p += f.pop; nb.set(f.nb, e); }
    src("places").setData(FC([...nb].map(([n, e]) => ({ type: "Feature", properties: { n, p: e.p }, geometry: { type: "Point", coordinates: [e.x / e.p, e.y / e.p] } }))));
    for (const id of ["roads", "water", "bld", "street", "area", "stops", "route"]) src(id).setData(FC());
    for (const id of ["heat", "shade"]) if (map.getLayer(id)) { map.removeLayer(id); map.removeSource(id); }
    api.G = null; crowns.set("old", new Float32Array(0)); crowns.set("oldShade", new Float32Array(0)); api.setPlanned([]);
    paintBlocks();
  };
  api.setStreets = (G) => {
    src("roads").setData(FC(G.streets.map((s) => ({ type: "Feature", properties: { n: s.name, c: s.cls }, geometry: { type: "MultiLineString", coordinates: s.lines } }))));
    src("water").setData(FC(G.water.map((r) => ({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [r] } }))));
  };
  const corners = (g) => { const a = unmerc(g.x0, g.y1), b = unmerc(g.x0 + g.w * g.res, g.y1 - g.h * g.res); return [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]]; };
  api.setHeat = (G) => {
    map.addSource("heat", { type: "canvas", canvas: heatCanvas(G), animate: false, coordinates: corners(G.heat) });
    map.addLayer({ id: "heat", type: "raster", source: "heat", paint: { "raster-opacity": 1, "raster-fade-duration": 0, "raster-resampling": "linear" } }, "water"); api.show(api.layer);
  };
  api.setTrees = (G) => {
    api.G = G; map.addSource("shade", { type: "canvas", canvas: shadeCanvas(G), animate: false, coordinates: corners(G.heat) });
    map.addLayer({ id: "shade", type: "raster", source: "shade", paint: { "raster-opacity": Z(13.4, 0.92, 14.4, 0.4), "raster-fade-duration": 0 } }, "water"); api.show(api.layer); grow();
  };
  api.setBuildings = (B) => src("bld").setData(FC(B ? B.b.map(([h, r]) => ({ type: "Feature", properties: { h: h || 4 }, geometry: { type: "Polygon", coordinates: [undelta(r, B.origin)] } })) : []));

  /* crowns for the cells around the middle of the view */
  let last = "";
  function grow() {
    const G = api.G; if (!G?.tbits || map.getZoom() < 13.5) return;
    const g = G.trees, c = map.getCenter(), [cx, cy] = merc(c.lng, c.lat), z = map.getZoom(), k = Math.cos((c.lat * Math.PI) / 180);
    const mpp = (EARTH * k) / (512 * 2 ** z), reach = Math.min(2600, (Math.hypot(el.clientWidth, el.clientHeight) / 2) * mpp * (1.15 + map.getPitch() / 60)), n = Math.ceil(reach / 10);
    const c0 = Math.floor((cx - g.x0) / g.res), r0 = Math.floor((g.y1 - cy) / g.res), key = `${G.id}|${Math.round(c0 / 8)}|${Math.round(r0 / 8)}|${Math.round(n / 12)}`; if (key === last) return; last = key;
    const o = [0.5 + (g.x0 + c0 * g.res) / EARTH, 0.5 - (g.y1 - r0 * g.res) / EARTH], u = g.res / EARTH, a = [], sh = []; crowns.setOrigin(o);
    for (let r = -n; r <= n; r++) for (let q = -n; q <= n; q++) {
      if (r * r + q * q > n * n || !treeCell(G, c0 + q, r0 + r)) continue;
      const s = Math.abs(Math.sin((c0 + q) * 12.9898 + (r0 + r) * 78.233) * 43758.5453) % 1, t = (s * 97.13) % 1, v = (s * 31.7) % 1;
      const row = [(q + 0.5 + (s - 0.5) * 0.7) * u, (r + 0.5 + (t - 0.5) * 0.7) * u, 4.4 + v * 2.6, s, 0, 1]; a.push(...row);
      if (!treeCell(G, c0 + q + 1, r0 + r) || !treeCell(G, c0 + q + 1, r0 + r + 1)) sh.push(...row);
    }
    crowns.set("old", new Float32Array(a)); crowns.set("oldShade", new Float32Array(sh)); plantedToGPU();
  }
  map.on("moveend", grow); map.on("move", () => { if (map.getZoom() > 13.5) grow(); });
  function plantedToGPU() {
    const o = crowns.origin, a = [];
    planned.forEach((t, i) => { const [x, y] = m01(t.ll), s = (i * 0.618) % 1; a.push(x - o[0], y - o[1], t.r ?? 4.6, s, 1, t.g ?? 1); });
    crowns.set("new", new Float32Array(a));
  }
  /* planned: [{ ll, r?, g? }] where g is this tree's own growth 0..1 */
  api.setPlanned = (list) => { planned = list; if (list.length && crowns.origin[0] === 0) crowns.setOrigin(m01(list[0].ll)); plantedToGPU(); };
  api.growTo = (v, ms = 900) => new Promise((done) => {
    if (calm() || !ms) { crowns.setGrow(v); return done(); }
    const a = performance.now(), from = api.g ?? 1, f = (t) => { const u = Math.min(1, (t - a) / ms), e = 1 - Math.pow(1 - u, 3); crowns.setGrow((api.g = from + (v - from) * e)); if (u < 1) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f);
  });

  /* what the blocks show */
  function paintBlocks() {
    const F = api.city?.features || [], L = api.layer, op = map.getLayer("heat") || api.city?.custom ? null : null;
    F.forEach((f, i) => {
      let c = "#f3d199", o = 0;
      if (L === "risk") { c = riskCSS(vulnerability(f)); o = 0.88; }
      else if (L === "history") { c = f.holc ? HOLC[f.holc] : "#efe0c4"; o = f.holc ? 0.82 : 0.6; }
      else if (L === "gap") { const g = gapOf(f); c = g > 0 ? heatCSS(2 + g * 30) : "#2c7a60"; o = 0.85; }
      else if (L === "plan" && plan) { const v = plan.get(i); if (v > 0) { c = coolCSS(v); o = 0.86; } }
      if (api.city?.custom && !o) { c = heatCSS(f.heat); o = 0.95; }
      map.setFeatureState({ source: "blocks", id: i }, { c, o });
    });
  }
  api.show = (l) => { api.layer = l; const quiet = !["heat", "shade"].includes(l); if (map.getLayer("shade")) map.setPaintProperty("shade", "raster-opacity", quiet ? 0.18 : l === "shade" ? 1 : Z(13.4, 0.92, 14.4, 0.4)); if (map.getLayer("heat")) { map.setPaintProperty("heat", "raster-saturation", l === "shade" ? -0.75 : 0); map.setPaintProperty("heat", "raster-opacity", quiet ? 0.28 : 1); } paintBlocks(); };
  api.setPlan = (m) => { plan = m; if (api.layer === "plan") paintBlocks(); };
  api.repaint = paintBlocks;
  api.select = (i) => { if (sel != null) map.setFeatureState({ source: "blocks", id: sel }, { sel: false }); sel = i; if (i != null) map.setFeatureState({ source: "blocks", id: i }, { sel: true }); };
  api.setStreet = (lines) => src("street").setData(FC((lines || []).map((l) => line(l))));
  api.setArea = (area) => {
    if (!area || area.kind === "city") return src("area").setData(FC());
    if (area.kind === "poly") return src("area").setData(FC([{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[...area.ring, area.ring[0]]] } }]));
    if (area.kind === "blocks") return src("area").setData(FC(area.ids.map((id) => ({ type: "Feature", properties: {}, geometry: api.city.features[api.city.byId.get(id)]?.geometry })).filter((f) => f.geometry)));
    src("area").setData(FC());
  };
  api.setDraw = (ring, closed) => src("draw").setData(FC(ring?.length ? [...ring.map((p) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: p } })), closed && ring.length > 2 ? { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] } } : line(ring)].filter((f) => f.geometry.type !== "LineString" || f.geometry.coordinates.length > 1) : []));
  /* numbered stops, as real buttons so they work from the keyboard */
  api.setStops = (stops, { numbers = false, onPick, path = false } = {}) => {
    marks.forEach((m) => m.remove()); marks = [];
    src("stops").setData(FC((stops || []).map((s) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: stopAt(s) } }))));
    src("route").setData(FC(path && stops?.length > 1 ? [line(stops.map(stopAt))] : []));
    if (numbers) (stops || []).slice(0, 60).forEach((s, k) => { const b = document.createElement("button"); b.className = "stopmark"; b.type = "button"; b.textContent = k + 1; b.setAttribute("aria-label", `Stop ${k + 1}, ${s.street}, ${s.trees.length} trees`); b.onclick = (e) => { e.stopPropagation(); onPick?.(s, k); }; marks.push(new maplibregl.Marker({ element: b, anchor: "bottom", offset: [0, -14] }).setLngLat(stopAt(s)).addTo(map)); });
  };
  api.pin = (ll, node, opt = {}) => new maplibregl.Marker({ element: node, anchor: "bottom", ...opt }).setLngLat(ll).addTo(map);

  /* camera; the sheet's width is treated as padding so the subject stays in the open part */
  api.setPad = (p) => { api.pad = { top: 0, bottom: 0, left: 0, right: 0, ...p }; };
  api.fly = (o, ms = 1600) => new Promise((r) => {
    const opt = { padding: api.pad, ...o }; if (calm() || !ms) { map.jumpTo(opt); return r(); }
    map.stop(); let ok = false; const end = () => { if (!ok) { ok = true; r(); } }; map.once("moveend", end); setTimeout(end, ms + 400); map[o.straight ? "easeTo" : "flyTo"]({ ...opt, duration: ms, easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2), essential: true });
  });
  api.fit = (b, { ms = 1500, pitch = map.getPitch(), bearing = map.getBearing(), maxZoom = 16.4, room = 60 } = {}) => {
    // own arithmetic, so a tilted camera still centres on the open part of the window
    const p = api.pad, [x0, y0] = merc(...b[0]), [x1, y1] = merc(...b[1]), t = (bearing * Math.PI) / 180, c = Math.abs(Math.cos(t)), s = Math.abs(Math.sin(t)), w = x1 - x0, h = y1 - y0;
    const W = Math.max(60, el.clientWidth - p.left - p.right - 2 * room), H = Math.max(60, el.clientHeight - p.top - p.bottom - 2 * room), px = Math.min(W / Math.max(1, w * c + h * s), H / Math.max(1, (w * s + h * c) * Math.max(0.6, Math.cos((pitch * Math.PI) / 180))));
    return api.fly({ center: unmerc((x0 + x1) / 2, (y0 + y1) / 2), zoom: Math.max(9.2, Math.min(maxZoom, Math.log2((px * EARTH) / 512))), pitch, bearing }, ms);
  };
  api.home = (ms = 1500) => { const F = api.city.features; let b = [Infinity, Infinity, -Infinity, -Infinity]; for (const f of F) { b[0] = Math.min(b[0], f.c[0]); b[1] = Math.min(b[1], f.c[1]); b[2] = Math.max(b[2], f.c[0]); b[3] = Math.max(b[3], f.c[1]); } return api.fit([[b[0], b[1]], [b[2], b[3]]], { ms, pitch: 0, bearing: 0, room: 30 }); };
  api.click = null; api.move = null;
  map.on("click", (e) => api.click?.([e.lngLat.lng, e.lngLat.lat], e));
  map.on("mousemove", (e) => {
    api.move?.([e.lngLat.lng, e.lngLat.lat], e); if (matchMedia("(hover:none)").matches) return;
    const i = map.getZoom() < 13.5 || api.layer !== "heat" ? map.queryRenderedFeatures(e.point, { layers: ["block-fill"] })[0]?.id : null;
    if (i !== hov) { if (hov != null) map.setFeatureState({ source: "blocks", id: hov }, { hov: false }); hov = i ?? null; if (hov != null) map.setFeatureState({ source: "blocks", id: hov }, { hov: true }); }
  });
  return api;
}
