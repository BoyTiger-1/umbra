import { route, start } from "./router.js";
import * as M from "./model.js";
import { loadSettings } from "./store.js";
import home from "./views/home.js";
import workspace from "./views/workspace.js";
import plans from "./views/plans.js";
import compare from "./views/compare.js";
import report from "./views/report.js";
import importer from "./views/import.js";
import method from "./views/method.js";
import settings from "./views/settings.js";
import block from "./views/block.js";

M.setParams(loadSettings());

route("/", home);
route("/city/:id", workspace);
route("/plans", plans);
route("/compare/:a/:b", compare);
route("/report/:id", report);
route("/import", importer);
route("/method", method);
route("/settings", settings);
route("/block", block);
route("/block/:city", block);
route("/block/:city/:geoid", block);

const view = document.getElementById("view");
window.addEventListener("hashchange", () => { view.scrollTop = 0; window.scrollTo(0, 0); document.title = "Umbra · plant where heat hurts most"; });
start();
