import { chromium } from "playwright";
const exe = process.env.CHROME;
const b = await chromium.launch({ executablePath: exe });
const [w, h, out, route, act] = process.argv.slice(2);
const p = await b.newPage({ viewport: { width: +w, height: +h } });
const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
await p.addInitScript(() => { window.__noTour = true; });
await p.goto("http://localhost:5107/" + (route || ""), { waitUntil: "networkidle" });
await p.waitForTimeout(800);
if (act === "plant") { for (let i = 0; i < 6; i++) await p.click("#iPlant"); await p.waitForTimeout(900); }
if (act?.startsWith("sel:")) { await p.evaluate((q) => document.querySelector(q).scrollIntoView({ block: "start" }), act.slice(4)); await p.waitForTimeout(700); }
if (act?.startsWith("scroll")) { await p.mouse.wheel(0, +act.slice(6)); await p.waitForTimeout(1200); }
await p.screenshot({ path: out });
console.log(errs.join("\n") || "no errors");
await b.close();
