/* Trees with volume. A MapLibre custom layer that draws one lit crown for every 10 m cell
   the satellite sees as tree, plus the trees a project plans, each with a shadow on the
   ground. Crowns are point sprites shaded as spheres, so 60,000 of them stay smooth. */
const VS = `#version 300 es
precision highp float;
in vec3 a_pos; in vec3 a_more; uniform mat4 u_m; uniform float u_ppm, u_ctc, u_zs, u_grow, u_dpr, u_shadow, u_kind; uniform vec2 u_sun;
out float v_seed; out float v_kind; out float v_fade;
void main(){
  float r = a_pos.z * (a_more.y > .5 ? u_grow * a_more.z : 1.);
  float up = u_shadow > .5 ? .15 : r * 1.25 + (a_more.y > .5 ? r*.5 : 0.);
  vec2 off = u_shadow > .5 ? u_sun * r * 1.5 : vec2(0.);
  gl_Position = u_m * vec4(a_pos.xy + off * u_zs, up * u_zs, 1.);
  gl_PointSize = clamp(2. * r * (u_shadow > .5 ? 1.12 : 1.) * u_ppm * u_ctc / gl_Position.w * u_dpr, 0., 400.);
  v_seed = a_more.x; v_kind = a_more.y; v_fade = r > .02 ? 1. : 0.;
}`;
const FS = `#version 300 es
precision highp float;
in float v_seed; in float v_kind; in float v_fade; uniform float u_shadow, u_squash, u_alpha; out vec4 o;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)) + v_seed*43.)*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec2 p = gl_PointCoord*2.-1.; p.y = -p.y;
  if (u_shadow > .5) { p.y /= max(.2,u_squash); float d = length(p); if (d > 1. || v_fade < .5) discard; o = vec4(.13,.09,.16,1.)*(.36*u_alpha*(1.-smoothstep(.72,1.,d))); return; }
  float ang = atan(p.y,p.x), lob = .9 + .1*sin(ang*5.+v_seed*40.) + .05*sin(ang*11.+v_seed*90.), d = length(p)/lob;
  if (d > 1. || v_fade < .5) discard;
  float z = sqrt(max(0.,1.-d*d)); vec3 N = normalize(vec3(p,z));
  float leaf = n(p*4.5+v_seed*9.)*.6 + n(p*10.+v_seed*5.)*.4;
  float l = clamp(dot(normalize(N+vec3(leaf-.5)*.9), normalize(vec3(-.55,.68,.5))),0.,1.);
  vec3 dark = mix(vec3(.035,.16,.13), vec3(.05,.24,.12), v_seed), lite = mix(vec3(.25,.52,.25), vec3(.42,.63,.24), v_seed);
  if (v_kind > .5) { dark = vec3(.30,.52,.06); lite = vec3(.88,1.,.34); }
  vec3 c = mix(dark, lite, smoothstep(.05,1.,l)); c += vec3(.22,.2,.05)*pow(l,5.);
  float e = 1.-smoothstep(.93,1.,d); o = vec4(c*e, e)*u_alpha;
}`;
const RAD = Math.PI / 180, EARTH = 2 * Math.PI * 6378137;
export const SUN = [0.8, 0.62];           // shadow direction in mercator (x east, y south): a late-morning sun

export function crownLayer() {
  let map, gl, prog, U = {}, sets = {}, origin = [0, 0], grow = 1, alpha = 1;
  const compile = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const upload = (key, arr) => {
    if (!gl) { sets[key] = { arr }; return; }
    const s = sets[key]?.vao ? sets[key] : (sets[key] = { vao: gl.createVertexArray(), buf: gl.createBuffer() });
    gl.bindVertexArray(s.vao); gl.bindBuffer(gl.ARRAY_BUFFER, s.buf); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
    const a = gl.getAttribLocation(prog, "a_pos"), b = gl.getAttribLocation(prog, "a_more");
    gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(b); gl.vertexAttribPointer(b, 3, gl.FLOAT, false, 24, 12);
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null); s.n = arr.length / 6; s.arr = arr; map.triggerRepaint();
  };
  return {
    id: "crowns", type: "custom", renderingMode: "3d",
    onAdd(m, g) {
      map = m; gl = g; prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
      for (const u of ["m", "ppm", "ctc", "zs", "grow", "dpr", "shadow", "sun", "squash", "alpha"]) U[u] = gl.getUniformLocation(prog, "u_" + u);
      for (const [k, s] of Object.entries(sets)) if (s.arr && !s.vao) upload(k, s.arr);
    },
    onRemove() { sets = {}; gl = null; },
    /* origin: mercator [0..1] point all positions are relative to, to keep float precision */
    setOrigin(o) { origin = o; }, get origin() { return origin; },
    set: upload, setGrow(v) { grow = v; map?.triggerRepaint(); }, setAlpha(v) { alpha = v; },
    render(g, args) {
      const z = map.getZoom(), a = Math.min(1, Math.max(0, (z - 13.6) / 0.7)); if (a <= 0) return;
      const m = args.defaultProjectionData.mainMatrix, [ox, oy] = origin, t = new Float64Array(16);
      for (let i = 0; i < 16; i++) t[i] = m[i];
      for (let r = 0; r < 4; r++) t[12 + r] = m[r] * ox + m[4 + r] * oy + m[12 + r];
      const lat = map.getCenter().lat * RAD, perM = 1 / (EARTH * Math.cos(lat)), ws = 512 * 2 ** z, tr = map.transform;
      g.useProgram(prog); g.uniformMatrix4fv(U.m, false, new Float32Array(t)); g.uniform1f(U.ppm, ws * perM); g.uniform1f(U.ctc, tr.cameraToCenterDistance); g.uniform1f(U.zs, perM);
      g.uniform1f(U.dpr, map.getPixelRatio()); g.uniform2f(U.sun, SUN[0], SUN[1]); g.uniform1f(U.squash, Math.cos(map.getPitch() * RAD));
      g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.disable(g.STENCIL_TEST); g.disable(g.CULL_FACE); g.enable(g.DEPTH_TEST); g.depthFunc(g.LEQUAL);
      for (const shadow of [1, 0]) for (const k of ["old", "new"]) {
        const s = sets[shadow && k === "old" ? "oldShade" : k]; if (!s?.n) continue;
        g.depthMask(!shadow); g.uniform1f(U.shadow, shadow); g.uniform1f(U.grow, grow); g.uniform1f(U.alpha, k === "new" ? 1 : a * alpha);
        g.bindVertexArray(s.vao); g.drawArrays(g.POINTS, 0, s.n);
      }
      g.bindVertexArray(null); g.depthMask(true);
    },
  };
}
