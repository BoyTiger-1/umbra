/* Colours of the ground. Heat is surface temperature against the city's own midday mean. */
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
export const HEAT = [[-16, [96, 158, 150]], [-9, [150, 190, 160]], [-4, [214, 214, 164]], [0, [250, 214, 138]], [3, [252, 176, 84]], [6, [246, 128, 52]], [9.5, [226, 76, 42]], [14, [176, 34, 52]], [20, [104, 14, 54]]];
export function heatRGB(v) {
  if (v <= HEAT[0][0]) return HEAT[0][1];
  for (let i = 1; i < HEAT.length; i++) if (v <= HEAT[i][0]) return mix(HEAT[i - 1][1], HEAT[i][1], (v - HEAT[i - 1][0]) / (HEAT[i][0] - HEAT[i - 1][0]));
  return HEAT.at(-1)[1];
}
export const css = (c) => `rgb(${c.join(",")})`;
export const heatCSS = (v) => (v == null ? "#cbb99a" : css(heatRGB(v)));
export const heatRamp = (a = -10, b = 16, n = 12) => `linear-gradient(90deg,${Array.from({ length: n + 1 }, (_, i) => heatCSS(a + ((b - a) * i) / n)).join(",")})`;
export const HOLC = { A: "#3f8f6b", B: "#4b8fc4", C: "#f0cf4a", D: "#c9364a" };
export const riskCSS = (v) => css(mix([244, 226, 190], [120, 20, 92], Math.min(1, v / 0.75)));
export const coolCSS = (v) => css(mix([120, 214, 170], [8, 84, 74], Math.min(1, v / 3)));

export function heatCanvas(G) {
  const { w, h, scale, offset } = G.heat, c = Object.assign(document.createElement("canvas"), { width: w, height: h }), x = c.getContext("2d"), im = x.createImageData(w, h), d = new Uint32Array(im.data.buffer);
  const lut = new Uint32Array(256); for (let b = 1; b < 256; b++) { const [r, g, l] = heatRGB((b - 1) / scale - offset); lut[b] = (255 << 24) | (l << 16) | (g << 8) | r; }
  const fade = 50;
  for (let r = 0; r < h; r++) { const er = Math.min(r, h - 1 - r); for (let k = 0; k < w; k++) { let v = lut[G.hbytes[r * w + k]]; const e = Math.min(er, k, w - 1 - k); if (e < fade && v) v = (v & 0xffffff) | (Math.round((255 * e) / fade) << 24); d[r * w + k] = v; } }
  x.putImageData(im, 0, 0); return c;
}
/* tree cover at 30 m: share of nine 10 m cells, for the view from high up */
export function shadeCanvas(G) {
  const { w, h } = G.heat, T = G.trees, bw = (T.w + 7) >> 3, c = Object.assign(document.createElement("canvas"), { width: w, height: h }), x = c.getContext("2d"), im = x.createImageData(w, h), d = new Uint32Array(im.data.buffer);
  const n = new Uint8Array(w * h);
  for (let r = 0; r < T.h; r++) { const R = Math.min(h - 1, (r / 3) | 0) * w; for (let b = 0; b < bw; b++) { const v = G.tbits[r * bw + b]; if (!v) continue; for (let k = 0; k < 8; k++) if (v & (128 >> k)) { const q = ((b * 8 + k) / 3) | 0; if (q < w) n[R + q]++; } } }
  const a = Array.from({ length: 10 }, (_, i) => Math.round(255 * Math.min(0.9, i / 9.5)));
  for (let r = 0; r < h; r++) for (let k = 0; k < w; k++) { const i = r * w + k, e = Math.min(r, h - 1 - r, k, w - 1 - k); if (n[i]) d[i] = (Math.round(a[Math.min(9, n[i])] * Math.min(1, e / 50)) << 24) | (62 << 16) | (92 << 8) | 24; }
  x.putImageData(im, 0, 0); return c;
}
