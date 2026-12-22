// End-to-end walk through every Umbra route and workflow. Needs the app on :5107.
//   node tools/e2e.mjs            (from the project root)
import { chromium } from "playwright";
import fs from "node:fs";
const E = process.env.CHROME;
const BASE = "http://127.0.0.1:5107/";
const OUT = new URL("../docs/", import.meta.url).pathname;
const SHOTS = process.argv.includes("--shots");
const b = await chromium.launch({ headless: true, executablePath: E });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const p = await ctx.newPage();
const errs = [];
p.on("pageerror", (e) => errs.push("pageerror: " + e.message));
p.on("console", (m) => { if (m.type() === "error" && !/fonts\.g/.test(m.text())) errs.push("console: " + m.text()); });
let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log("  ok  ", msg); } else { fail++; console.log("  FAIL", msg); } };
const shot = async (name) => { if (!SHOTS) return; await p.evaluate(() => document.getElementById("toasts")?.remove()); await p.waitForTimeout(450); await p.screenshot({ path: OUT + name }); };
const text = (sel) => p.locator(sel).first().innerText();

console.log("home");
await p.goto(BASE, { waitUntil: "networkidle" });
await p.waitForSelector("#stage", { timeout: 15000 });
await p.waitForTimeout(600);
ok(await p.evaluate(() => { const c = document.getElementById("stage"), d = c.getContext("2d").getImageData(c.width / 2, c.height / 2, 1, 1).data; return d[0] + d[1] + d[2] > 30; }), "hero draws the Landsat pixels");
ok((await text(".s-hero h1")).includes("°F"), "hero headline from measured data");
for (let i = 0; i < 5; i++) await p.click("#iPlant");
ok(/\d\.\d to \d\.\d°F/.test(await text("#iCool")), "planting shows a modelled cooling range");
ok((await text("#iTrees")) === "200", "trees counted");
await p.waitForTimeout(700);
await shot("1-home.png");
ok((await p.locator(".citytable tbody tr[data-href^='#/city/']").count()) === 6, "six precomputed cities listed");

console.log("workspace + tour");
await p.click("#sample");
await p.waitForSelector(".tip", { timeout: 10000 });
ok(await p.locator(".tip").isVisible(), "first-visit walkthrough appears");
await shot("tour.png");
await p.click(".tip [data-t=skip]");
ok((await p.locator(".tip").count()) === 0, "walkthrough dismisses");
ok(/[0-9]/.test(await text("#pdeg")), "headline relief rendered");
ok((await text("#opt")).includes("%"), "optimality shown");
ok((await p.locator("#plan li button").count()) >= 5, "ranked plan listed");
ok((await text(".badge.ok")).includes("r = 0.94"), "Austin validation badge");
await p.evaluate(() => { const r = document.getElementById("budget"); r.value = 620; r.dispatchEvent(new Event("input")); });
await p.waitForTimeout(300);
ok(p.url().includes("b="), "budget is reflected in the URL");
const b1 = await text("#budgetOut");
await p.click(".layers button[data-layer=holc]"); await p.waitForTimeout(200);
ok((await text("#legend")).includes("HOLC"), "redlining layer legend");
await p.click(".layers button[data-layer=plan]");
await p.click("#plan li button");
await p.waitForSelector("#card:not([hidden])");
ok((await text("#card")).includes("Block group"), "detail card opens from ranked list");
await shot("2-workspace-card.png");
await p.click("#card [data-a=ex]"); await p.waitForTimeout(250);
ok((await text("#siteChip")).includes("1"), "manual exclusion recorded");
ok(p.url().includes("ex="), "exclusion encoded in share URL");

console.log("save plan A");
await p.click("#save");
await p.fill("#saveName", "Equity-first, 36k trees");
await p.click("#saveDlg button[value=ok]");
await p.waitForFunction(() => location.hash.includes("plan="));
ok(true, "plan saved and URL now references it");

console.log("save plan B (equity off)");
await p.goto(BASE + "#/city/austin?b=20000&l=0", { waitUntil: "networkidle" });
await p.waitForSelector("#pdeg");
await p.click("#save"); await p.fill("#saveName", "Heat only, 20k trees"); await p.click("#saveDlg button[value=ok]");
await p.waitForFunction(() => location.hash.includes("plan="));

console.log("plans + compare");
await p.goto(BASE + "#/plans", { waitUntil: "networkidle" });
await p.waitForSelector(".plancard");
ok((await p.locator(".plancard").count()) >= 2, "saved plans listed");
await p.waitForTimeout(600);
await shot("4-plans.png");
const picks = p.locator("[data-pick]");
await picks.nth(1).check(); await picks.nth(0).check();
await p.click("#cmp");
await p.waitForSelector(".tbl.cmp");
ok((await p.locator(".diffmap svg").count()) === 1, "difference map drawn");
ok((await text(".tbl.cmp")).includes("Trees to most vulnerable quarter"), "comparison table");
await shot("5-compare.png");

console.log("report + PDF");
await p.goto(BASE + "#/plans", { waitUntil: "networkidle" });
await p.locator(".plancard", { hasText: "Equity-first" }).locator("a", { hasText: "Report" }).first().click();
await p.waitForSelector(".doc h1");
ok((await text(".doc h1")).startsWith("Where to plant"), "report renders");
ok((await p.locator(".doc .tbl.dense tbody tr").count()) >= 10, "priority table in report");
ok((await text(".doc")).includes("Planting schedule") && (await p.locator(".doc svg.sched").count()) === 1, "report includes the planting schedule");
await shot("6-report.png");
await p.emulateMedia({ media: "print" });
await p.pdf({ path: OUT + "sample-council-report.pdf", format: "Letter", printBackground: true });
await p.emulateMedia({ media: "screen" });
ok(fs.statSync(OUT + "sample-council-report.pdf").size > 30000, "PDF generated");

console.log("import planting sites");
await p.goto(BASE + "#/import?tab=sites&city=austin", { waitUntil: "networkidle" });
await p.click("#sample");
await p.waitForSelector("#useIt");
ok((await text("#result")).includes("400 sites"), "sample sites parsed");
await shot("7-import-sites.png");
await p.click("#useIt");
await p.waitForFunction(() => location.hash.includes("sites="));
await p.waitForSelector("#siteChip .chip");
ok((await text("#siteChip")).includes("Planting sites"), "site limits active in workspace");
const csvDl = p.waitForEvent("download"); await p.click("#csv"); const dl = await csvDl;
const csvPath = "/private/tmp/umbra-e2e.csv"; await dl.saveAs(csvPath);
ok(fs.readFileSync(csvPath, "utf8").split("\n")[0].startsWith("rank,geoid"), "CSV export");

console.log("bad upload");
await p.goto(BASE + "#/import?tab=sites&city=austin", { waitUntil: "networkidle" });
await p.setInputFiles("#file", { name: "junk.csv", mimeType: "text/csv", buffer: Buffer.from("foo,bar\n1,2\n") });
await p.waitForSelector("#result .state.error");
ok(true, "bad file shows an error");

console.log("import a whole city");
const at = JSON.parse(fs.readFileSync(new URL("../app/data/cities/atlanta.json", import.meta.url)));
const fc = { type: "FeatureCollection", features: at.features.slice(0, 60).map((f) => ({ type: "Feature", geometry: f.geometry,
  properties: { GEOID: f.id, name: f.nb || "", population: f.pop, tree_canopy_pct: +(100 * f.canopy).toFixed(1), surface_temp_f: +(112 + f.heat).toFixed(1), poverty_rate: f.pov } })) };
await p.goto(BASE + "#/import?tab=city", { waitUntil: "networkidle" });
await p.setInputFiles("#file", { name: "midtown-test.geojson", mimeType: "application/geo+json", buffer: Buffer.from(JSON.stringify(fc)) });
await p.waitForSelector("#check");
await p.click("#check");
await p.waitForSelector("#saveCity");
ok((await text("#prev")).includes("looked absolute"), "absolute temperatures detected and converted");
await shot("8-import-city.png");
await p.click("#saveCity");
await p.waitForSelector("#pdeg");
ok((await text(".cityhead")).includes("Your uploaded data"), "uploaded city opens in workspace");

console.log("settings");
await p.goto(BASE + "#/settings", { waitUntil: "networkidle" });
await p.fill("input[name=COST_PER_TREE]", "500");
await p.click("#sf button[type=submit]");
await p.goto(BASE + "#/city/phoenix", { waitUntil: "networkidle" });
await p.waitForSelector("#moneyOut");
ok((await text("#moneyOut")).includes("$500 per tree"), "cost setting applied");
await p.goto(BASE + "#/settings", { waitUntil: "networkidle" }); await p.click("#reset");

console.log("method + errors + other cities");
await p.goto(BASE + "#/method", { waitUntil: "networkidle" });
await p.waitForSelector("#validation table");
ok((await text("#validation")).includes("0.94"), "method page shows validation");
const before = errs.length;
await p.goto(BASE + "#/city/nowhere", { waitUntil: "networkidle" });
await p.waitForSelector(".state.error");
errs.splice(before, errs.length - before, ...errs.slice(before).filter((e) => !/404/.test(e)));  // that 404 is the point of this check
ok(true, "unknown city shows error state");
for (const c of ["phoenix", "houston", "atlanta", "philadelphia", "seattle"]) {
  await p.goto(BASE + `#/city/${c}?b=30000`, { waitUntil: "networkidle" });
  await p.waitForSelector("#plan li button", { timeout: 15000 });
  ok(/\d/.test(await text("#pdeg")), `${c} plans`);
}
await p.goto(BASE + "#/city/atlanta?b=30000&layer=holc", { waitUntil: "networkidle" }); await p.waitForTimeout(600);
await shot("3-atlanta-redlining.png");

console.log("multi-year schedule");
await p.goto(BASE + "#/city/austin?b=20000&l=2", { waitUntil: "networkidle" });
await p.waitForSelector("#sched svg");
ok((await text("#schedTxt")).includes("trees a year"), "schedule panel explains the programme");
await p.evaluate(() => { const y = document.getElementById("years"); y.value = 8; y.dispatchEvent(new Event("input")); });
await p.waitForTimeout(300);
ok(p.url().includes("y=8"), "years are kept in the share link");
await p.uncheck("#replant"); await p.waitForTimeout(300);
ok((await text("#schedTxt")).includes("still standing"), "without replanting, survivors are reported");
ok(p.url().includes("rp=0"), "replant setting kept in the link");
await p.evaluate(() => document.getElementById("schedPanel").scrollIntoView());
await shot("10-schedule.png");

console.log("your block");
await p.goto(BASE + "#/block/austin", { waitUntil: "networkidle" });
await p.waitForSelector(".bp-quick button");
await shot("11-block-start.png");
await p.locator(".bp-quick button").first().click();
await p.waitForSelector(".bp-big");
ok(/[+−]\d+\.\d°F/.test(await text(".bp-big")), "block shows its heat");
ok(/#\/block\/austin\/\d{12}/.test(p.url()), "block link is shareable");
const letter = await p.inputValue("#letter");
ok(/block group \d{12}/.test(letter) && letter.includes("Sources:"), "council letter has the GEOID and sources");
await shot("12-block-result.png");
await p.goto(BASE + "#/block/seattle/" + (await p.evaluate(async () => (await (await fetch("data/cities/seattle.json")).json()).features[5].id)), { waitUntil: "networkidle" });
await p.waitForSelector(".bp-big");
ok((await text(".bp-lede")).includes("Seattle"), "deep link opens a Seattle block");
await p.click(".bp-map path:nth-child(40)");
ok(/#\/block\/seattle\/\d{12}/.test(p.url()), "clicking the map picks a block");

console.log("method + settings visuals");
await p.goto(BASE + "#/method", { waitUntil: "networkidle" });
await p.waitForSelector("#scatter svg rect");
ok((await p.locator("#scatter svg rect").count()) > 500, "method scatter draws every block group");
await shot("13-method.png");
await p.goto(BASE + "#/settings", { waitUntil: "networkidle" });
await p.waitForSelector("#stChart path");
await p.fill("input[name=COOL_CEIL]", "3"); await p.waitForTimeout(200);
ok((await text("#stCap")).includes("person-°F"), "settings preview responds");
await p.click("#reset");

console.log("mobile");
const m = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
m.on("pageerror", (e) => errs.push("mobile pageerror: " + e.message));
await m.addInitScript(() => localStorage.setItem("umbra.toured", "1"));
await m.goto(BASE + "#/city/austin", { waitUntil: "networkidle" });
await m.waitForSelector("#pdeg");
const ov = await m.evaluate(() => document.documentElement.scrollWidth - innerWidth);
ok(ov <= 2, `no horizontal overflow on phone (${ov}px)`);
if (SHOTS) await m.screenshot({ path: OUT + "9-mobile.png" });

console.log(`\n${pass} passed, ${fail} failed`);
if (errs.length) { console.log("ERRORS:\n" + errs.join("\n")); }
await b.close();
process.exit(fail || errs.length ? 1 : 0);
