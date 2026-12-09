/**
 * The smoked petrol field: one WebGL canvas behind the whole dossier pane.
 *
 * Ported from design-directions/prototypes/e-dossier-vitrine/petrol-field.js
 * (visual reference only). The shell creates exactly one instance and keeps it
 * alive across route changes, so the pane never flickers between pages.
 *
 * Behaviour:
 *  - slow drift with pointer-reactive highlights
 *  - device pixel ratio capped so the fill stays cheap on phones
 *  - pauses while the document is hidden
 *  - a single static frame under prefers-reduced-motion
 *  - if WebGL is unavailable the CSS smoked-glass fallback stays in place
 */

const VERTEX_SOURCE = `
attribute vec2 a_position;

void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const FRAGMENT_SOURCE = `
precision highp float;

uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_pointer;

float blob(vec2 p, vec2 c, float r) {
  return smoothstep(r, 0.0, length(p - c));
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 p = uv * 2.0 - 1.0;
  p.x *= u_res.x / u_res.y;

  vec2 ptr = u_pointer * 2.0 - 1.0;
  ptr.x *= u_res.x / u_res.y;

  float t = u_time;
  vec2 drift = p
    + vec2(sin(t * 0.09), cos(t * 0.075)) * 0.07
    + ptr * 0.025;

  float b1 = blob(drift, vec2(-0.62 + sin(t * 0.10) * 0.14, 0.22 + cos(t * 0.11) * 0.10), 1.05);
  float b2 = blob(drift, vec2(0.66 + cos(t * 0.085) * 0.14, -0.38 + sin(t * 0.095) * 0.11), 0.82);
  float b3 = blob(drift, vec2(0.20 + sin(t * 0.07) * 0.12, 0.78 + cos(t * 0.08) * 0.06), 0.62);
  float b4 = blob(drift, vec2(-0.15, -0.62), 0.55);

  float v = b1 * 0.52 + b2 * 0.42 + b3 * 0.30 + b4 * 0.18;

  vec3 colour = mix(vec3(0.022, 0.048, 0.043), vec3(0.118, 0.255, 0.215), clamp(v, 0.0, 1.0));
  colour += vec3(0.210, 0.105, 0.055) * b2 * 0.25;

  float band = smoothstep(
    0.72,
    0.0,
    abs(dot(p, vec2(0.68, 0.74)) - 0.05 + sin(t * 0.070) * 0.26)
  );
  colour += vec3(0.060, 0.085, 0.078) * band * 0.52;

  float pd = length(p - ptr);
  float halo = exp(-pd * pd * 9.0);
  colour += vec3(0.060, 0.090, 0.080) * halo * 0.28;

  colour = mix(colour, vec3(0.014, 0.026, 0.024), 0.25);

  float vig = smoothstep(1.7, 0.1, length(p));
  colour *= mix(0.82, 1.0, vig);

  float grain = fract(sin(dot(uv * vec2(1234.0, 5678.0), vec2(12.9898, 78.233))) * 43758.5453);
  colour += (grain - 0.5) * 0.006;

  gl_FragColor = vec4(colour, 1.0);
}
`;

const DPR_CAP = 1.35;
const FRAME_BUDGET_MS = 1000 / 45;
const IDLE_POINTER = { x: 0.62, y: 0.34 };

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

interface Point {
  x: number;
  y: number;
}

export class PetrolField {
  private readonly gl: WebGLRenderingContext | null;
  private readonly program: WebGLProgram | null;
  private readonly buffer: WebGLBuffer | null;
  private readonly uniforms: {
    resolution: WebGLUniformLocation | null;
    time: WebGLUniformLocation | null;
    pointer: WebGLUniformLocation | null;
  };
  private readonly pointer: Point = { ...IDLE_POINTER };
  private readonly target: Point = { ...IDLE_POINTER };
  private readonly reducedMotion: MediaQueryList | null;
  private resizeObserver: ResizeObserver | null = null;
  private rafId = 0;
  private lastFrame = 0;
  private clock = 0;
  private running = false;

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: HTMLElement
  ) {
    const attributes: WebGLContextAttributes = {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: 'low-power'
    };

    const context =
      canvas.getContext('webgl', attributes) ??
      canvas.getContext('experimental-webgl', attributes);

    this.gl = (context as WebGLRenderingContext | null) ?? null;
    this.program = this.gl ? this.buildProgram(this.gl) : null;
    this.buffer = this.gl ? this.gl.createBuffer() : null;
    this.uniforms = {
      resolution: this.program
        ? this.gl?.getUniformLocation(this.program, 'u_res') ?? null
        : null,
      time: this.program
        ? this.gl?.getUniformLocation(this.program, 'u_time') ?? null
        : null,
      pointer: this.program
        ? this.gl?.getUniformLocation(this.program, 'u_pointer') ?? null
        : null
    };

    if (this.gl && this.buffer) {
      this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.buffer);
      this.gl.bufferData(
        this.gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        this.gl.STATIC_DRAW
      );
    }

    this.reducedMotion =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
  }

  /**
   * Create the field if this browser can render it. Returns null when WebGL is
   * missing or the shader fails; the pane's CSS fallback then remains visible.
   */
  static create(
    canvas: HTMLCanvasElement,
    host: HTMLElement
  ): PetrolField | null {
    const field = new PetrolField(canvas, host);
    return field.attach() ? field : null;
  }

  destroy(): void {
    this.stop();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.host.removeEventListener('pointermove', this.onPointerMove);
    this.host.removeEventListener('pointerleave', this.onPointerLeave);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.reducedMotion?.removeEventListener('change', this.onReducedMotionChange);
    this.host.classList.remove('has-field');

    if (this.gl) {
      if (this.buffer) this.gl.deleteBuffer(this.buffer);
      if (this.program) this.gl.deleteProgram(this.program);
    }
  }

  private attach(): boolean {
    const gl = this.gl;
    if (!gl || !this.program || !this.buffer) {
      return false;
    }

    this.host.addEventListener('pointermove', this.onPointerMove, {
      passive: true
    });
    this.host.addEventListener('pointerleave', this.onPointerLeave);
    this.canvas.addEventListener('webglcontextlost', this.onContextLost);
    this.canvas.addEventListener('webglcontextrestored', this.onContextRestored);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.reducedMotion?.addEventListener('change', this.onReducedMotionChange);

    if (typeof ResizeObserver === 'function') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.host);
    }

    this.resize();

    if (this.prefersReducedMotion()) {
      this.draw(0);
    } else if (!document.hidden) {
      this.start();
    }

    return true;
  }

  private buildProgram(gl: WebGLRenderingContext): WebGLProgram | null {
    const vertex = this.compile(gl, gl.VERTEX_SHADER, VERTEX_SOURCE);
    const fragment = this.compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SOURCE);
    if (!vertex || !fragment) {
      return null;
    }

    const program = gl.createProgram();
    if (!program) {
      return null;
    }

    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return null;
    }

    return program;
  }

  private compile(
    gl: WebGLRenderingContext,
    type: number,
    source: string
  ): WebGLShader | null {
    const shader = gl.createShader(type);
    if (!shader) {
      return null;
    }

    gl.shaderSource(shader, source);
    gl.compileShader(shader);

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }

    return shader;
  }

  private resize(): void {
    const rect = this.host.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));

    if (this.canvas.width === width && this.canvas.height === height) {
      return;
    }

    this.canvas.width = width;
    this.canvas.height = height;

    if (this.prefersReducedMotion()) {
      this.draw(this.clock);
    }
  }

  private start(): void {
    if (this.running) {
      return;
    }

    this.running = true;
    this.lastFrame = performance.now();
    this.rafId = requestAnimationFrame(this.frame);
  }

  private stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }

  private readonly frame = (now: number): void => {
    if (!this.running) {
      return;
    }

    this.rafId = requestAnimationFrame(this.frame);

    const delta = now - this.lastFrame;
    if (delta < FRAME_BUDGET_MS) {
      return;
    }

    this.lastFrame = now;
    this.clock += Math.min(delta / 1000, 0.05);

    this.pointer.x += (this.target.x - this.pointer.x) * 0.045;
    this.pointer.y += (this.target.y - this.pointer.y) * 0.045;

    this.draw(this.clock);
  };

  private draw(time: number): void {
    const gl = this.gl;
    const program = this.program;
    const buffer = this.buffer;

    if (!gl || !program || !buffer) {
      return;
    }

    const width = this.canvas.width;
    const height = this.canvas.height;
    if (width < 1 || height < 1) {
      return;
    }

    gl.viewport(0, 0, width, height);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);

    const position = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    gl.uniform2f(this.uniforms.resolution, width, height);
    gl.uniform1f(this.uniforms.time, time);
    gl.uniform2f(this.uniforms.pointer, this.pointer.x, this.pointer.y);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private prefersReducedMotion(): boolean {
    return this.reducedMotion?.matches ?? false;
  }

  private readonly onPointerMove = (event: PointerEvent): void => {
    const rect = this.host.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return;
    }

    this.target.x = clamp01((event.clientX - rect.left) / rect.width);
    this.target.y = clamp01(1 - (event.clientY - rect.top) / rect.height);
  };

  private readonly onPointerLeave = (): void => {
    this.target.x = IDLE_POINTER.x;
    this.target.y = IDLE_POINTER.y;
  };

  private readonly onVisibilityChange = (): void => {
    if (this.prefersReducedMotion()) {
      return;
    }

    if (document.hidden) {
      this.stop();
    } else {
      this.start();
    }
  };

  private readonly onReducedMotionChange = (): void => {
    if (this.prefersReducedMotion()) {
      this.stop();
      this.draw(this.clock);
    } else if (!document.hidden) {
      this.start();
    }
  };

  private readonly onContextLost = (event: Event): void => {
    event.preventDefault();
    this.stop();
    this.host.classList.remove('has-field');
  };

  private readonly onContextRestored = (): void => {
    // The program is not re-created; fall back to the CSS smoked-glass pane.
    this.stop();
    this.host.classList.remove('has-field');
  };
}
