// node fly.mjs outdir [w] [h] : photographs each part of the guided flight
import { launch } from "./browser.mjs";
const [out, w = 1440, h = 900] = process.argv.slice(2), b = await launch(), p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +w < 700 ? 2 : 1 });
p.on("pageerror", (e) => console.log("PAGEERR", e.stack.slice(0, 400))); p.on("console", (m) => m.type() === "error" && console.log(m.text().slice(0, 200)));
await p.goto(process.env.BASE || "http://localhost:5121/"); await p.waitForSelector("#fly"); await p.waitForTimeout(1500); await p.click("#fly"); await p.waitForSelector("#fx");
for (let i = 0; i < 5; i++) { await p.click(`[data-b="${i}"]`); await p.waitForTimeout([4000, 7000, 7000, 9500, 5500][i]); await p.screenshot({ path: `${out}/fly${i}.png` }); console.log(await p.$eval("#say", (e) => e.innerText)); }
await p.click("#fx"); await p.waitForTimeout(500); console.log("after", await p.evaluate(() => [document.activeElement.id, document.body.className])); await b.close();
