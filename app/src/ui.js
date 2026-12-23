/* Shared UI helpers: formatting, toasts, downloads. */
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const fmt = (n) => Math.round(n).toLocaleString("en-US");
export const pct = (n, d = 0) => `${(n * 100).toFixed(d)}%`;
export const signF = (h, d = 1) => `${h >= 0 ? "+" : "−"}${Math.abs(h).toFixed(d)}°F`;
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export function money(n) {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(n >= 1e7 ? 1 : 2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(0)}k`;
  return `$${Math.round(n)}`;
}
export const when = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/* ── toast ── */
export function toast(msg, act) {
  const t = Object.assign(document.createElement("div"), { className: "toast" }); t.append(Object.assign(document.createElement("span"), { textContent: msg }));
  if (act) { const b = Object.assign(document.createElement("button"), { type: "button", textContent: act[0] }); b.onclick = () => { act[1](); t.remove(); }; t.append(b); }
  const box = $("#toasts"); while (box.children.length > 1) box.firstChild.remove(); box.append(t);
  const ms = act ? 7000 : 4200; setTimeout(() => t.classList.add("out"), ms); setTimeout(() => t.remove(), ms + 450);
}

export function download(name, text, type = "text/plain") {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch { const ta = Object.assign(document.createElement("textarea"), { value: text }); document.body.append(ta); ta.select();
    const ok = document.execCommand("copy"); ta.remove(); return ok; }
}

export const busy = (msg) => `<p class="lede-row"><span class="spin" aria-hidden="true"></span>${esc(msg)}</p>`;
export const deg = (v) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}°F`;
export const span = ([a, b]) => (b - a < 0.05 ? `${a.toFixed(1)}°F` : `${a.toFixed(1)} to ${b.toFixed(1)}°F`);
export const miles = (m) => (m < 400 ? `${fmt(m * 3.2808)} ft` : `${(m / 1609.34).toFixed(1)} miles`);
export const nice = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
export const inTen = (x) => { const n = Math.round(x * 10); return n <= 0 ? "almost none" : n >= 10 ? "nearly all" : `about ${n} in 10`; };
export const plural = (n, w) => `${fmt(n)} ${w}${n === 1 ? "" : "s"}`;
