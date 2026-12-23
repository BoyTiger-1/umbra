/* A 45-second flight over one real street. Every number comes from the data or the model. */
import { S, useCity, route, show, lookAt, stretch, blockAt, homeCam } from "./app.js";
import * as P from "./core/project.js";
import { rankStreets, metres } from "./core/ground.js";
import { calm } from "./map/map.js";
import { $, $$, fmt, pct, span, deg, esc, toast } from "./ui.js";

const slow = (t) => t, miles1 = (d) => `${(d / 1609.34).toFixed(1)} miles`;
export async function flight() {
  const back = S.cityId;
  if (!S.map) { toast("The flight needs the 3D map, which this browser can't draw."); return; }
  document.body.classList.add("flying");
  const box = $("#flight"); box.hidden = false; box.innerHTML = `<div class="cap"><p>Getting airborne…</p></div>`;
  let H, over = false, timer = 0, key = null; const hash = () => leave();
  try { [H] = await Promise.all([fetch("data/hero.json").then((r) => r.json()), useCity("austin")]); await S.ready; } catch { return leave("The flight couldn't load. Check your connection."); }

  const m = S.map, f = S.city.features[S.city.byId.get(H.bg)], G = S.G, rk = rankStreets(G), mid = (s) => { const l = s.lines[0]; return l[l.length >> 1]; };
  // the hottest street in that block, and the nearest leafy one
  const here = rk.rows.filter((r) => r.length > 250 && blockAt(mid(G.streets[r.i])) === f).sort((a, b) => b.heat - a.heat)[0], st = G.streets[here.i], c = mid(st);
  const leafy = rk.rows.filter((r) => r.length > 200 && r.shade > 0.55 && r.heat < 1.5 && G.streets[r.i].name).map((r) => ({ ...r, d: metres(c, mid(G.streets[r.i])) })).sort((a, b) => a.d - b.d)[0], ls = G.streets[leafy.i];
  const lines = stretch(lookAt(st)); S.look = null;
  const p = P.newProject("austin", { kind: "street", street: st.name, lines }, "flight", { options: [{ id: "a", way: "relief", trees: 60 }] }), r = P.evaluate(S.city, p, p.options[0]);
  const list = (P.makeStops(G, S.city, p, r)?.stops || []).flatMap((s) => s.trees).map((t) => ({ ll: t.ll, r: 5.6, g: 1 }));
  const a = lines[0][0], b = lines[0].at(-1), brg = (Math.atan2((b[0] - a[0]) * 0.86, b[1] - a[1]) * 180) / Math.PI;
  const clock = new Date(H.scene.datetime).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" });
  const cap = innerWidth <= 760 ? 300 : 250, see = (ls, bearing, ms) => { let q = [Infinity, Infinity, -Infinity, -Infinity]; ls.flat().forEach(([x, y]) => { q = [Math.min(q[0], x), Math.min(q[1], y), Math.max(q[2], x), Math.max(q[3], y)]; }); return m.fit([[q[0], q[1]], [q[2], q[3]]], { ms, pitch: 62, bearing, maxZoom: 16.8, room: 20 }); };
  m.setPad({ bottom: cap });
  const drift = (o, ms, n) => alive() && k === n && !calm() && m.map.easeTo({ duration: ms, easing: slow, essential: true, ...o });

  const beats = [
    [8, `This is Austin on a clear summer day. <b>Red ground is hot.</b> Dark green is trees.`, "Satellite ground temperature against the city average, summers 2022 to 2025.", () => {
      show("heat"); m.setPlanned([]); m.setStreet(null); m.fly({ center: [-97.735, 30.262], zoom: 12.4, pitch: 38, bearing: -14 }, 200).then(() => drift({ center: [-97.728, 30.25], zoom: 13.1, bearing: -4 }, 7600, 0)); }],
    [10, `On July 18, 2023, the ground around <b>${esc(st.name)}</b> averaged <b>${Math.round(H.scene.block_mean_F)}°F</b>. The city averaged ${Math.round(H.scene.city_mean_F)}°F.`, `${fmt(H.pop)} people live in this block. Trees cover ${pct(H.canopy)} of it. Landsat 9, ${clock}.`, () => {
      m.setPlanned([]); m.setStreet(lines); see(lines, brg - 80, 3800).then(() => drift({ bearing: brg - 58 }, 6000, 1)); }],
    [9, `${miles1(leafy.d)} away, trees cover ${pct(leafy.shade)} of <b>${esc(ls.name)}</b>. The ground there runs <b>${(here.heat - leafy.heat).toFixed(0)}°F cooler</b>.`, `Usual summer midday: ${deg(leafy.heat)} there and ${deg(here.heat)} here, against the city average. Trees are not the only difference.`, () => {
      m.setPlanned([]); m.setStreet(null); m.setStreet(ls.lines); see(ls.lines, 20, 3800).then(() => drift({ bearing: 44 }, 5000, 2)); }],
    [11, `Umbra places <b>${fmt(list.length)} trees</b> back on ${esc(st.name)}. Once grown, the ground around them could be <b>${span(r.cool)}</b> cooler.`, "A model's estimate for the whole block, 15 to 25 years after planting. Each place still needs checking on foot.", () => {
      m.setStreet(null); m.setPlanned(list); m.growTo(0, 0); see(lines, brg - 70, 3400).then(() => { if (!alive() || k !== 3) return; m.growTo(1, 5200); drift({ bearing: brg - 40 }, 7200, 3); }); }],
    [7, `Now find <b>your street</b>. Umbra stays with you from the first look to the third summer of watering.`, "Austin, Phoenix, Houston, Atlanta, Philadelphia and Seattle are ready to search.", () => { m.setPad({}); m.fly({ center: S.start.c, ...homeCam() }, 5200); }],
  ];

  let k = -1, t0 = 0, held = 0, paused = calm();
  const run = Symbol("flight"); flight.run = run; const alive = () => !over && flight.run === run;
  box.innerHTML = `<div class="cap"><div aria-live="polite" id="say"></div><div class="ctl2"><button class="btn slim" id="fp" type="button">${calm() ? "Next" : "Pause"}</button><ol>${beats.map((_, i) => `<li><button type="button" aria-label="Part ${i + 1} of ${beats.length}" data-b="${i}"></button></li>`).join("")}</ol><button class="btn sun slim" id="fx" type="button">Skip to search</button></div></div>`;
  const arm = (ms) => { clearTimeout(timer); held = ms; t0 = performance.now(); if (!paused) timer = setTimeout(() => play(k + 1), ms); };
  function play(n) {
    if (!alive()) return; if (n >= beats.length) return leave(); k = n;
    $("#say").innerHTML = `<p>${beats[n][1]}</p><p class="small">${beats[n][2]}</p>`;
    $$("#flight li").forEach((l, i) => { l.className = i < n ? "was" : i === n ? "on" : ""; });
    if (n < 3) m.growTo(1, 0); beats[n][3](); $("#fx").textContent = n === beats.length - 1 ? "Search a street" : "Skip to search"; arm(beats[n][0] * 1000);
  }
  const pause = () => {
    if (calm()) return play(k + 1); paused = !paused; $("#fp").textContent = paused ? "Play" : "Pause";
    if (paused) { clearTimeout(timer); held = Math.max(800, held - (performance.now() - t0)); m.map.stop(); } else arm(held);
  };
  key = (e) => {
    if (e.key === "Escape") { e.stopImmediatePropagation(); leave(); } else if (e.key === "ArrowRight") play(Math.min(beats.length - 1, k + 1)); else if (e.key === "ArrowLeft") play(Math.max(0, k - 1));
    else if (e.key === " " && !e.target.closest("button")) { e.preventDefault(); pause(); }
  };
  addEventListener("keydown", key, true); addEventListener("hashchange", hash, { once: true });
  $("#fp").onclick = pause; $("#fx").onclick = () => leave(); $$("[data-b]", box).forEach((x) => (x.onclick = () => play(+x.dataset.b)));
  play(0); $("#fp").focus({ preventScroll: true });

  async function leave(msg) {
    if (over) return; over = true; clearTimeout(timer); if (key) removeEventListener("keydown", key, true); removeEventListener("hashchange", hash);
    S.map.map.stop(); S.map.setPlanned([]); S.map.setStreet(null); S.map.growTo(1, 0); box.hidden = true; box.innerHTML = ""; document.body.classList.remove("flying");
    if (msg) toast(msg); if (back !== S.cityId) await useCity(back); await route(); if (document.body.classList.contains("home")) $("#q").focus({ preventScroll: true });
  }
}
