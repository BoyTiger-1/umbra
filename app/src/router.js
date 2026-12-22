/* Tiny hash router: "#/city/austin?b=20000&l=2" → { name:"city", params:["austin"], q:URLSearchParams } */
const routes = [];
let current = null;

export function route(pattern, handler) {
  const keys = pattern.split("/").filter(Boolean);
  routes.push({ keys, handler });
}

export function parse(hash = location.hash) {
  const raw = hash.replace(/^#/, "").split("#")[0] || "/";   // "#/method#validation" → "/method"
  const [path, qs = ""] = raw.split("?");
  return { parts: path.split("/").filter(Boolean), q: new URLSearchParams(qs) };
}

export function href(path, q) {
  const s = q && [...new URLSearchParams(q)].length ? `?${new URLSearchParams(q)}` : "";
  return `#${path}${s}`;
}

export function go(path, q, { replace = false } = {}) {
  const h = href(path, q);
  if (replace) { history.replaceState(null, "", h); dispatch(); }
  else if (location.hash === h) dispatch();
  else location.hash = h;
}

/* Update the query string of the current view without re-rendering it (sliders). */
export function setQuery(q, path) {
  const { parts } = parse();
  history.replaceState(null, "", href(path || "/" + parts.join("/"), q));
}

async function dispatch() {
  const { parts, q } = parse();
  for (const r of routes) {
    if (r.keys.length !== parts.length && !(r.keys.at(-1) === "*" )) continue;
    const params = [];
    const ok = r.keys.every((k, i) => {
      if (k === "*") return true;
      if (k.startsWith(":")) { params.push(decodeURIComponent(parts[i] ?? "")); return parts[i] != null; }
      return k === parts[i];
    });
    if (!ok) continue;
    if (current?.cleanup) try { current.cleanup(); } catch {}
    current = { cleanup: null };
    const ctx = { params, q, onLeave: (fn) => { current.cleanup = fn; } };
    document.querySelectorAll(".topnav a[data-nav]").forEach((a) =>
      a.classList.toggle("on", a.dataset.nav === (parts[0] || "home")));
    await r.handler(ctx);
    return;
  }
  location.hash = "#/";
}

export function start() {
  window.addEventListener("hashchange", dispatch);
  dispatch();
}
