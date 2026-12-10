// Animated "aurora" behind the Review tab: a tiny WebGL fragment shader in warm yellow/gold.
// Cheap by design: canvas at CSS-pixel size (no DPR scaling), ~30 fps, paused when the tab
// is off-screen or the page is hidden, and a single still frame for prefers-reduced-motion.
// Falls back to a CSS gradient if WebGL isn't available.
(() => {
  const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;
  const FRAG = `
precision mediump float;
uniform vec2 r;      // canvas size
uniform float t;     // time, seconds
uniform float k;     // intensity (idle 1, hover 1.5, active 1.3)
uniform float m;     // active-state blend 0..1: more sparkles, faster ripple

float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), u.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * n(p); p = p * 2.03 + 11.7; a *= 0.5; }
  return v;
}
void main(){
  vec2 px = gl_FragCoord.xy;
  vec2 uv = px / r;
  vec2 p = vec2(uv.x * r.x / r.y, uv.y) * 1.6;
  // Domain-warped noise = slow, flowing aurora ribbons.
  vec2 w = vec2(fbm(p + vec2(0.0, t * 0.22)), fbm(p + vec2(5.2, -t * 0.17)));
  float f = fbm(p + 1.8 * w + vec2(t * 0.3, 0.0));
  float ribbon = smoothstep(0.38, 0.8, f);

  vec3 gold  = vec3(0.98, 0.76, 0.18);   // main yellow
  vec3 amber = vec3(1.00, 0.55, 0.12);
  vec3 cream = vec3(1.00, 0.95, 0.62);
  vec3 col = mix(gold, amber, smoothstep(0.35, 0.85, w.x));
  col = mix(col, cream, smoothstep(0.7, 0.92, f));

  // Soft light sweep crossing the tab every ~8 s.
  float sx = fract(t * 0.13) * 1.8 - 0.4;
  float sweep = exp(-pow((uv.x - sx - (uv.y - 0.5) * 0.4) * 4.0, 2.0));

  // Glow line along the bottom edge, rippling sideways.
  float base = exp(-px.y / 5.0) * (0.55 + 0.45 * sin(uv.x * (9.0 + 5.0 * m) - t * (2.2 + 2.5 * m)));

  // Twinkling sparkles on a 9px grid (~1 in 6 cells).
  vec2 cell = floor(px / 9.0), fp = fract(px / 9.0) - 0.5;
  float rnd = h(cell);
  vec2 off = vec2(h(cell + 3.1), h(cell + 7.7)) - 0.5;
  float tw = pow(max(0.0, sin(t * (1.5 + rnd * 2.5) + rnd * 40.0)), 8.0);
  float vert = pow(1.0 - uv.y, 1.6);
  float spark = step(0.82 - 0.16 * m, rnd) * smoothstep(0.16, 0.0, length(fp - off * 0.6)) * tw * (0.4 + 0.6 * vert);

  float edge = smoothstep(0.0, 0.12, uv.x) * smoothstep(1.0, 0.88, uv.x);
  float a = (ribbon * 0.65 * (0.25 + 0.75 * vert) + sweep * 0.24 + base * 0.6) * edge * k + spark * 0.9 * edge;
  a = clamp(a, 0.0, 0.95);
  gl_FragColor = vec4(mix(col, vec3(1.0), spark * 0.8) * a, a);   // premultiplied alpha
}`;

  const reduced = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  function compile(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  function attach(tab) {
    if (!tab || tab.querySelector(".fgr-fx")) return;
    tab.classList.add("fgr-fx-host");
    const canvas = document.createElement("canvas");
    canvas.className = "fgr-fx";
    canvas.setAttribute("aria-hidden", "true");
    tab.prepend(canvas);

    const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl) { canvas.classList.add("fgr-fx-fallback"); return; }
    let prog;
    try {
      prog = gl.createProgram();
      gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    } catch (e) {
      console.warn("[Free Game Review] tab effect off:", e);
      canvas.classList.add("fgr-fx-fallback");
      return;
    }
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uR = gl.getUniformLocation(prog, "r"), uT = gl.getUniformLocation(prog, "t"), uK = gl.getUniformLocation(prog, "k"), uM = gl.getUniformLocation(prog, "m");

    let visible = true, hover = false, k = 1, m = 0, speed = 1, last = 0;
    let time = Math.random() * 20; // shader clock; runs faster while the review is open
    tab.addEventListener("pointerenter", () => { hover = true; });
    tab.addEventListener("pointerleave", () => { hover = false; });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver((es) => { visible = es[0].isIntersecting; }).observe(tab);
    }

    function frame(now) {
      if (!canvas.isConnected) { // tab removed by chess.com re-render: free the GL context
        const lose = gl.getExtension("WEBGL_lose_context");
        if (lose) lose.loseContext();
        return;
      }
      requestAnimationFrame(frame);
      if (!visible || document.hidden || now - last < 33) return; // ~30 fps
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.033;
      last = now;
      const w = Math.max(1, Math.round(tab.clientWidth)), hgt = Math.max(1, Math.round(tab.clientHeight));
      if (canvas.width !== w || canvas.height !== hgt) { canvas.width = w; canvas.height = hgt; }
      const active = tab.classList.contains("underlined-tabs-active");
      const target = hover ? 1.5 : active ? 1.3 : 1;
      k += (target - k) * 0.12; // ease between states
      m += ((active ? 1 : 0) - m) * 0.08;
      speed += ((active ? 2.4 : 1) - speed) * 0.08; // active: everything flows ~2.4x faster
      time += dt * speed;
      gl.viewport(0, 0, w, hgt);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uR, w, hgt);
      gl.uniform1f(uT, reduced() ? 7.0 : time);
      gl.uniform1f(uM, m);
      gl.uniform1f(uK, k);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    requestAnimationFrame(frame);
  }

  globalThis.fgrAttachTabFx = attach;
})();
