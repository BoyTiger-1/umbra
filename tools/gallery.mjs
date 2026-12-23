// node gallery.mjs : takes the pictures in docs/ from the running app (BASE, default :5121). Check-ups in 9-care.png are example entries.
import { launch } from "./browser.mjs"; import { rmSync, readdirSync } from "node:fs";
const base = process.env.BASE || "http://localhost:5121/", out = new URL("../docs/", import.meta.url).pathname; for (const f of readdirSync(out)) if (/\.(png|pdf)$/.test(f)) rmSync(out + f);
const b = await launch();
async function run(w, h, dpr, pre) {
  const phone = w < 700, c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, isMobile: phone, hasTouch: phone }), p = await c.newPage(); p.on("pageerror", (e) => console.log("PAGEERR", e.message)); await p.addInitScript(() => { window.print = () => {}; });
  const nap = (ms) => p.waitForTimeout(ms), go = async (x, ms = 2600) => { await p.evaluate((y) => { location.hash = y; }, x); await nap(ms); }, top = (y) => p.evaluate((v) => { document.querySelector("#body").scrollTop = v; }, y), shot = async (n) => { await p.evaluate(() => document.querySelector("#toasts").replaceChildren()); await nap(150); await p.screenshot({ path: `${out}${pre}${n}.png` }); };
  await p.goto(base); await p.waitForFunction("window.ready"); await p.evaluate(async () => { window.A = await import("./src/app.js"); await A.S.ready; }); await p.waitForSelector(".chip >> nth=2"); await nap(2800); await shot("1-start");
  if (!phone) { await p.click("#fly"); await p.waitForSelector("#fx"); await p.click('[data-b="3"]'); await nap(9200); await shot("2-flight"); await p.keyboard.press("Escape"); await nap(900); await p.keyboard.press("Escape"); }
  await p.fill("#q", "anken"); await nap(300); await p.keyboard.press("Enter"); await p.waitForSelector("#start"); await nap(3200); await shot("3-street"); if (phone) { await top(600); await nap(200); await shot("3-street-people"); }
  await p.evaluate(() => { const r = document.querySelector("#want"); r.value = 60; r.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector("#start").click(); }); await nap(2600); const id = await p.evaluate(() => A.S.proj.id), st = (s, ms) => go(`/p/${id}/${s}`, ms);
  await st("plan"); await shot("4-plan"); await p.evaluate(() => A.choose("a")); await st("trees"); await top(phone ? 380 : 395); await nap(200); await shot("5-trees"); await st("dates"); await shot("6-dates"); await st("crew"); await shot("7-crew");
  if (!phone) { await p.click("#print"); await nap(300); await p.pdf({ path: `${out}sample-crew-sheet.pdf`, format: "Letter", printBackground: true }); }
  await st("case"); await shot("8-case"); if (!phone) { await p.click("#print"); await nap(300); await p.pdf({ path: `${out}sample-case.pdf`, format: "Letter", printBackground: true }); } else { await st("case/petition"); await top(330); await nap(200); await shot("8-petition"); }
  await p.evaluate(() => A.commit((q) => { q.date = "2024-11-16"; q.stops.forEach((s, i) => s.trees.forEach((t, j) => { t.planted = q.date; const k = i * 10 + j; t.checks = [{ d: "2025-11-15", s: "ok" }, { d: "2026-11-14", s: k % 13 === 4 ? "dead" : k % 9 === 2 ? "weak" : "ok" }]; })); })); await st("care"); await shot("9-care");
  await go("/projects"); await shot("10-projects");
  if (!phone) { await go("/austin"); await p.click("#hist"); await nap(1500); await shot("12-redlining"); await p.click("#all"); await nap(3200); await shot("11-city-plan"); await go("/about"); await shot("13-method"); await go("/settings"); await shot("14-costs"); }
  await c.close();
}
await Promise.all([run(1440, 900, 1, ""), run(390, 844, 2, "phone-")]); await b.close();
