/* Which trees suit a city, from USDA PLANTS characteristics and NOAA rain normals.
   Every sentence below is a rule over those two sources; nothing is a personal opinion. */
export const yearRain = (cl) => cl.rain.reduce((a, b) => a + b, 0);

export function fit(sp, cl) {
  const rain = yearRain(cl), coldest = Math.min(...cl.tmin), fails = [], good = [];
  const short = sp.rain[0] != null && rain < sp.rain[0] * 0.95;
  if (short) fails.push(`Without watering for life. It wants at least ${sp.rain[0]} in of rain a year and gets ${Math.round(rain)} here.`);
  else if (sp.drought === "none" || sp.drought === "low") fails.push("Dry spells. PLANTS rates its drought tolerance " + sp.drought + ", so keep watering in hot, dry weeks.");
  if (sp.drought === "high" && !short) good.push("handles drought well");
  if (sp.wet === "none") fails.push("Soggy ground. It has no tolerance for soil that stays wet.");
  if (sp.wet === "high" || sp.wet === "medium") good.push("copes with wet ground");
  if (sp.lime === "none" || sp.lime === "low") fails.push("Limestone soil and rubble. Test the soil first.");
  if (sp.salt === "none") fails.push("Road salt and salty water.");
  if (sp.root >= 36) fails.push(`Shallow strips. Roots need at least ${sp.root} in of soil depth.`);
  if (sp.shade === "low") fails.push("Shade. It needs open sun."); else if (sp.shade === "high") good.push("grows in part shade");
  if (sp.tmin != null && coldest < sp.tmin + 10) fails.push(`Hard freezes below ${sp.tmin}°F.`);
  // score: rain match first, then drought tolerance, then shade cast
  const score = (short ? -6 : 0) + { none: -2, low: -1, medium: 1, high: 3 }[sp.drought] + Math.min(2, sp.hmax / 50) + (sp.water === "low" ? 1 : sp.water === "high" ? -1 : 0) + (sp.life === "long" ? 1 : sp.life === "short" ? -0.5 : 0);
  return { short, fails, good, score };
}
export const SIZE = (h) => (h <= 30 ? "small" : h <= 60 ? "medium" : "large");
export function listFor(all, cityId, cl) {
  return all.filter((s) => s.cities.includes(cityId)).map((s) => ({ ...s, size: SIZE(s.hmax), fit: fit(s, cl) })).sort((a, b) => b.fit.score - a.fit.score || a.name.localeCompare(b.name));
}
/* A first mix: three well-matched kinds from different genera. */
export function starterMix(list) {
  const seen = new Set(), out = [];
  for (const s of list) { const g = s.sci.split(" ")[0]; if (seen.has(g) || s.size === "small" && out.length === 0) continue; seen.add(g); out.push(s.id); if (out.length === 3) break; }
  return out.map((id, k) => ({ id, share: [40, 30, 30][k] }));
}
export function mixWarnings(mix, byId) {
  const tot = mix.reduce((a, m) => a + m.share, 0) || 1, gen = {}, out = [];
  for (const m of mix) { const s = byId[m.id]; if (!s) continue; const g = s.sci.split(" ")[0]; (gen[g] ??= [0, []])[0] += m.share / tot; gen[g][1].push(s.name); }
  if (mix.length === 1) out.push("One kind only: a single pest could take the whole street. Two or three kinds are safer.");
  else for (const [g, [sh, names]] of Object.entries(gen)) if (sh > 0.6 && names.length > 1) out.push(`${names.join(" and ")} are all ${g}. Pests often spread within one family.`);
  return out;
}
