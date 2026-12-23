/* Planting dates, the three-year watering calendar, the .ics file, and survival learned
   from check-ups. Watering intervals: Colorado State University Extension and Penn State
   Extension (daily for 2 weeks, every 2 to 3 days to week 12, then weekly until
   established, about 1 to 1.5 years per inch of trunk). Amounts: 1 to 1.5 gallons per inch
   of trunk each time; Texas A&M Forest Service advises 2 to 4 gallons in Texas. */
const DAY = 864e5;
export const iso = (t) => new Date(t).toISOString().slice(0, 10);
export const at = (d) => Date.parse(`${d}T00:00:00Z`);
export const addDays = (d, n) => iso(at(d) + n * DAY);
export const addMonths = (d, n) => { const x = new Date(at(d)), day = x.getUTCDate(); x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() + n); x.setUTCDate(Math.min(day, new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate())); return iso(x); };
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/* Cool enough (normal high under 75°F), not frozen (normal low over 28°F), and at least
   three months before the hottest month, so roots get a start. */
export function plantingMonths(cl) {
  const hot = cl.tmax.indexOf(Math.max(...cl.tmax)), ok = [];
  for (let m = 0; m < 12; m++) { const ahead = (hot - m + 12) % 12; if (cl.tmax[m] < 75 && cl.tmin[m] > 28 && ahead > 2) ok.push(m); }
  return ok.length ? ok : [cl.tmax.indexOf(Math.min(...cl.tmax))];
}
export function suggestDate(cl, today = iso(Date.now())) {
  const ok = plantingMonths(cl); let d = addDays(today, 14);
  for (let k = 0; k < 400; k++, d = addDays(d, 1)) if (ok.includes(new Date(at(d)).getUTCMonth()) && new Date(at(d)).getUTCDay() === 6) return d;
  return d;
}
const growing = (cl, m) => (cl.tmax[m] + cl.tmin[m]) / 2 >= 50;
export const gallons = (inches, texas) => (texas ? [2 * inches, 4 * inches] : [inches, 1.5 * inches]);
const g1 = (x) => (x < 10 ? String(+x.toFixed(1)) : String(Math.round(x)));

/* → events [{ kind, date, title, note, every?, until? }], every = days between repeats */
export function calendar(p, cl, { trees, days, texas }) {
  const d0 = p.date, end = addMonths(d0, 36), [a, b] = gallons(p.inches, texas), each = `${g1(a)} to ${g1(b)} gallons a tree, ${g1(a * trees)} to ${g1(b * trees)} in all.`, ev = [];
  days.forEach((n, k) => ev.push({ kind: "plant", date: workday(d0, k), title: `Plant ${n} tree${n === 1 ? "" : "s"}`, note: "Check stakes, water and mulch are on the truck. Call 811 a few days before digging." }));
  const s = days.length ? workday(d0, days.length - 1) : d0;
  ev.push({ kind: "water", date: addDays(s, 1), every: 1, until: addDays(s, 14), title: "Water every day", note: each });
  ev.push({ kind: "water", date: addDays(s, 17), every: 3, until: addDays(s, 84), title: "Water every third day", note: each });
  // weekly in months that average 50°F or more, monthly in colder ones
  let cur = addDays(s, 91);
  while (cur < end) {
    const m = new Date(at(cur)).getUTCMonth(), warm = growing(cl, m); let stop = cur;
    while (stop < end && growing(cl, new Date(at(stop)).getUTCMonth()) === warm) stop = addMonths(stop.slice(0, 8) + "01", 1);
    const until = addDays(stop < end ? stop : end, -1);
    if (until >= cur) ev.push(warm ? { kind: "water", date: cur, every: 7, until, title: "Water once a week", note: `Skip a week after a good soaking rain. ${each}` } : { kind: "water", date: cur, every: 30, until, title: "Water once a month if it is dry", note: `Only when it is above 40°F and the ground is not frozen. ${each}` });
    cur = stop;
  }
  const hot = cl.tmax.indexOf(Math.max(...cl.tmax));
  [1, 6, 12, 24, 36].forEach((m) => ev.push({ kind: "check", date: addMonths(d0, m), title: m === 1 ? "First check-up" : m === 6 ? "Six-month check-up" : `Year ${m / 12} check-up`, note: "Walk every stop. Mark each tree healthy, struggling or dead in Umbra." }));
  [12, 24].forEach((m) => ev.push({ kind: "mulch", date: addMonths(d0, m), title: "Top up mulch", note: "Keep it off the trunk." }));
  const y = +d0.slice(0, 4); for (let k = 0; k < 4; k++) { const d = `${y + k}-${String(hot + 1).padStart(2, "0")}-01`; if (d > s && d < end) ev.push({ kind: "heat", date: d, title: `${MONTHS[hot]} is the hardest month`, note: `Normal high ${Math.round(cl.tmax[hot])}°F with ${cl.rain[hot]} in of rain. Do not miss a watering.` }); }
  return ev.sort((x, z) => (x.date < z.date ? -1 : x.date > z.date ? 1 : 0));
}
function workday(d, n) { let x = d; while (n > 0) { x = addDays(x, 1); const w = new Date(at(x)).getUTCDay(); if (w) n--; } return x; }
export function dates(e) { const o = []; for (let d = e.date; d <= (e.until || e.date); d = addDays(d, e.every || 99999)) o.push(d); return o; }
export function upcoming(ev, today = iso(Date.now()), n = 5) {
  return ev.map((e) => { const d = dates(e).find((x) => x >= today); return d && { ...e, next: d }; }).filter(Boolean).sort((a, b) => (a.next < b.next ? -1 : a.next > b.next ? 1 : 0)).slice(0, n);
}

const icsText = (s) => String(s).replace(/\\/g, "\\\\").replace(/[,;]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
export function fold(line) { const enc = new TextEncoder(); let out = "", n = 0; for (const c of line) { const k = enc.encode(c).length; if (n + k > 74) { out += "\r\n "; n = 1; } out += c; n += k; } return out; }
export function toICS(p, ev, stamp = new Date()) {
  const d = (x) => x.replace(/-/g, ""), st = stamp.toISOString().replace(/[-:]|\.\d+/g, "");
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Umbra//Tree care//EN", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${icsText(p.name)} trees`];
  ev.forEach((e, k) => { L.push("BEGIN:VEVENT", `UID:${p.id}-${k}@umbra`, `DTSTAMP:${st}`, `DTSTART;VALUE=DATE:${d(e.date)}`, `DTEND;VALUE=DATE:${d(addDays(e.date, 1))}`);
    if (e.every) L.push(`RRULE:FREQ=DAILY;INTERVAL=${e.every};UNTIL=${d(e.until)}`);
    L.push(`SUMMARY:${icsText(`${e.title} · ${p.name}`)}`, `DESCRIPTION:${icsText(e.note)}`, "TRANSP:TRANSPARENT", "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsText(e.title)}`, "TRIGGER:PT8H", "END:VALARM", "END:VEVENT"); });
  L.push("END:VCALENDAR"); return L.map(fold).join("\r\n") + "\r\n";
}

/* ── survival, learned ──
   Each tree is watched from planting until its last check-up, or until the check-up that
   found it dead. Deaths over tree-years is a yearly loss rate; the 90% range uses a
   Jeffreys prior. Below MIN_YEARS tree-years the app keeps the published range. */
export const MIN_YEARS = 30;
export function survival(trees) {
  let years = 0, deaths = 0, planted = 0, checked = 0, weak = 0;
  for (const t of trees) {
    if (!t.planted) continue; planted++;
    const c = (t.checks || []).filter((x) => x.d >= t.planted).sort((a, b) => (a.d < b.d ? -1 : 1)); if (!c.length) continue; checked++;
    const dead = c.find((x) => x.s === "dead"), last = dead || c.at(-1);
    years += Math.max(1 / 52, (at(last.d) - at(t.planted)) / (365.25 * DAY)); if (dead) deaths++; else if (last.s === "weak") weak++;
  }
  if (!checked) return { planted, checked, deaths, weak, years: 0, ready: false };
  const a = deaths + 0.5, q = (z) => { const v = 1 - 1 / (9 * a) + z / (3 * Math.sqrt(a)); return (a * Math.max(0, v) ** 3) / years; };
  return { planted, checked, deaths, weak, years, rate: Math.exp(-deaths / years), range: [Math.exp(-q(1.645)), Math.exp(-q(-1.645))], ready: years >= MIN_YEARS };
}
