// node still.mjs : photographs the first map view for img/first.webp, shown while the live map loads
import { launch } from "./browser.mjs"; import { writeFileSync } from "node:fs";
const b = await launch(), p = await b.newPage({ viewport: { width: 1440, height: 900 } }); await p.goto(process.env.BASE || "http://localhost:5121/"); await p.waitForFunction("window.ready && document.querySelector('#map').classList.contains('on')"); await p.waitForTimeout(3500);
await p.addStyleTag({ content: "#search,#welcome,#credits,#toasts,#glare{display:none!important}" }); const png = (await p.screenshot()).toString("base64");
const out = await p.evaluate(async (d) => { const i = new Image(); i.src = "data:image/png;base64," + d; await i.decode(); const c = document.createElement("canvas"); c.width = 1200; c.height = 750; c.getContext("2d").drawImage(i, 0, 0, 1200, 750); return c.toDataURL("image/webp", 0.42).split(",")[1]; }, png);
writeFileSync(new URL("../app/img/first.webp", import.meta.url), Buffer.from(out, "base64")); await b.close();
