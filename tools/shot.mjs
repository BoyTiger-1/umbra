// node shot.mjs out.png url [w] [h] [waitExpr] : one screenshot with the real GPU when there is one
import { launch } from "./browser.mjs";
const [out, url, w = 1440, h = 900, wait = "window.ready"] = process.argv.slice(2);
const b = await launch();
const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on("console", (m) => ["error", "warning"].includes(m.type()) && console.log(m.type(), m.text().slice(0, 300))); p.on("pageerror", (e) => console.log("PAGEERR", e.message));
await p.goto(url); await p.waitForFunction(wait, null, { timeout: 40000 }).catch((e) => console.log(e.message)); await p.waitForTimeout(400);
await p.screenshot({ path: out }); await b.close();
