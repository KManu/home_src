/* ---------------------------------------------------------------
 * Petrol field — one WebGL pass behind the dossier pane.
 *
 * The field and the glass tint are drawn together in the fragment
 * shader, so the page does not need backdrop-filter. That buys the
 * pointer response without a second full-screen blur.
 * ------------------------------------------------------------- */

(function () {
  "use strict";

  var main = document.getElementById("main");
  var canvas = document.getElementById("petrol-canvas");
  if (!main || !canvas) return;

  var gl = null;
  try {
    gl =
      canvas.getContext("webgl", {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: false,
        preserveDrawingBuffer: false,
        powerPreference: "low-power"
      }) ||
      canvas.getContext("experimental-webgl", {
        alpha: false,
        antialias: false,
        depth: false
      });
  } catch (error) {
    gl = null;
  }

  if (!gl) return;

  var reduced = window.matchMedia
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : { matches: false };

  var VERT = [
    "attribute vec2 a_pos;",
    "void main() {",
    "  gl_Position = vec4(a_pos, 0.0, 1.0);",
    "}"
  ].join("\n");

  var FRAG = [
    "precision highp float;",
    "uniform vec2 u_res;",
    "uniform float u_time;",
    "uniform vec2 u_pointer;",
    "",
    "float blob(vec2 p, vec2 c, float r) {",
    "  return smoothstep(r, 0.0, length(p - c));",
    "}",
    "",
    "void main() {",
    "  vec2 uv = gl_FragCoord.xy / u_res;",
    "  float aspect = u_res.x / max(u_res.y, 1.0);",
    "  vec2 p = uv * 2.0 - 1.0;",
    "  p.x *= aspect;",
    "  float t = u_time;",
    "",
    "  vec2 ptr = vec2(u_pointer.x * 2.0 - 1.0, 1.0 - u_pointer.y * 2.0);",
    "  ptr.x *= aspect;",
    "",
    "  vec2 drift = p + vec2(sin(t * 0.09), cos(t * 0.075)) * 0.07;",
    "  drift += (ptr - vec2(0.0)) * 0.025;",
    "",
    "  float b1 = blob(drift, vec2(-0.62 + sin(t * 0.10) * 0.14, 0.22 + cos(t * 0.11) * 0.10), 1.05);",
    "  float b2 = blob(drift, vec2(0.66 + cos(t * 0.085) * 0.14, -0.38 + sin(t * 0.095) * 0.11), 0.82);",
    "  float b3 = blob(drift, vec2(0.20 + sin(t * 0.07) * 0.12, 0.78 + cos(t * 0.08) * 0.06), 0.62);",
    "  float b4 = blob(drift, vec2(-0.15, -0.62), 0.55);",
    "",
    "  float v = b1 * 0.52 + b2 * 0.42 + b3 * 0.30 + b4 * 0.18;",
    "  v = clamp(v, 0.0, 1.0);",
    "",
    "  vec3 deep = vec3(0.022, 0.048, 0.043);",
    "  vec3 petrol = vec3(0.118, 0.255, 0.215);",
    "  vec3 colour = mix(deep, petrol, v);",
    "  colour += vec3(0.210, 0.105, 0.055) * b2 * 0.25;",
    "",
    "  /* A single broad specular band, not a glass card. */",
    "  float band = smoothstep(0.72, 0.0, abs(dot(p, vec2(0.68, 0.74)) - 0.05 + sin(t * 0.070) * 0.26));",
    "  colour += vec3(0.060, 0.085, 0.078) * band * 0.52;",
    "",
    "  /* Pointer: a small local lift plus a very soft parallax halo. */",
    "  float pd = length(p - ptr);",
    "  float halo = exp(-pd * pd * 9.0);",
    "  colour += vec3(0.060, 0.090, 0.080) * halo * 0.28;",
    "",
    "  /* The pane is smoked: keep the type above 4.5:1. */",
    "  colour = mix(colour, vec3(0.014, 0.026, 0.024), 0.25);",
    "",
    "  float vig = smoothstep(1.7, 0.1, length(p));",
    "  colour *= mix(0.82, 1.0, vig);",
    "",
    "  float grain = fract(sin(dot(uv * vec2(1234.0, 5678.0), vec2(12.9898, 78.233))) * 43758.5453);",
    "  colour += (grain - 0.5) * 0.006;",
    "",
    "  gl_FragColor = vec4(colour, 1.0);",
    "}"
  ].join("\n");

  function compile(type, source) {
    var shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  var vs = compile(gl.VERTEX_SHADER, VERT);
  var fs = compile(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return;

  var program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return;
  }
  gl.useProgram(program);

  var buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  var aPos = gl.getAttribLocation(program, "a_pos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  var uRes = gl.getUniformLocation(program, "u_res");
  var uTime = gl.getUniformLocation(program, "u_time");
  var uPointer = gl.getUniformLocation(program, "u_pointer");

  var dpr = Math.min(window.devicePixelRatio || 1, 1.35);
  var width = 0;
  var height = 0;
  var frame = 0;
  var last = 0;
  var running = true;
  var visible = !document.hidden;
  var pointer = { x: 0.62, y: 0.34 };
  var target = { x: 0.62, y: 0.34 };

  function resize() {
    var rect = main.getBoundingClientRect();
    var nextW = Math.max(1, Math.round(rect.width * dpr));
    var nextH = Math.max(1, Math.round(rect.height * dpr));
    if (nextW === width && nextH === height) return;
    width = nextW;
    height = nextH;
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0, 0, width, height);
    gl.uniform2f(uRes, width, height);
    if (!running) draw(0);
  }

  function draw(seconds) {
    gl.uniform1f(uTime, seconds);
    gl.uniform2f(uPointer, pointer.x, pointer.y);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function loop(now) {
    if (!running) return;
    frame = requestAnimationFrame(loop);
    if (!visible) return;
    if (now - last < 1000 / 45) return;
    last = now;
    var seconds = now / 1000;
    pointer.x += (target.x - pointer.x) * 0.045;
    pointer.y += (target.y - pointer.y) * 0.045;
    draw(seconds);
  }

  function start() {
    if (reduced.matches) return;
    if (!running) {
      running = true;
      last = 0;
      frame = requestAnimationFrame(loop);
    }
  }

  function stop() {
    running = false;
    cancelAnimationFrame(frame);
  }

  /* Show the field only after the shader is known good. Until then the
     existing CSS glass is the fallback. */
  main.classList.add("has-field");

  resize();
  if (reduced.matches) {
    draw(0);
  } else {
    frame = requestAnimationFrame(loop);
  }

  window.addEventListener("resize", resize, { passive: true });
  if (window.ResizeObserver) {
    new ResizeObserver(resize).observe(main);
  }

  main.addEventListener(
    "pointermove",
    function (event) {
      var rect = main.getBoundingClientRect();
      target.x = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
      target.y = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
    },
    { passive: true }
  );

  main.addEventListener(
    "pointerleave",
    function () {
      target.x = 0.62;
      target.y = 0.34;
    },
    { passive: true }
  );

  document.addEventListener("visibilitychange", function () {
    visible = !document.hidden;
    if (visible) start();
    else stop();
  });

  if (window.matchMedia) {
    var motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    var onMotionChange = function () {
      reduced = motionQuery;
      if (motionQuery.matches) {
        stop();
        draw(0);
      } else {
        start();
      }
    };
    if (motionQuery.addEventListener) motionQuery.addEventListener("change", onMotionChange);
    else if (motionQuery.addListener) motionQuery.addListener(onMotionChange);
  }

  canvas.addEventListener("webglcontextlost", function (event) {
    event.preventDefault();
    stop();
    main.classList.remove("has-field");
  });

  canvas.addEventListener("webglcontextrestored", function () {
    /* A reload is the honest recovery path; the CSS glass is still there. */
    main.classList.remove("has-field");
  });
})();
