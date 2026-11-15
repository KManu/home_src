import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  ViewChild,
  inject,
} from '@angular/core';
import { NEBULA_CONFIG, NebulaConfig } from './nebula.config';

const VERTEX_SHADER = 'attribute vec2 aPos; void main() { gl_Position = vec4(aPos, 0.0, 1.0); }';

/** Total raymarch depth in world units; step size is derived from `steps`. */
const RAY_DEPTH = 2.8;
/** Step size the shading constants below were tuned against. */
const REFERENCE_STEP = 0.07;
/** Time (seconds) used for the single still frame under reduced motion. */
const STATIC_TIME = 12;

function hexToGlsl(hex: string): string {
  const value = hex.replace('#', '');
  const channels = [0, 2, 4].map((offset) => (parseInt(value.slice(offset, offset + 2), 16) / 255).toFixed(4));
  return channels.join(', ');
}

function buildFragmentShader(config: NebulaConfig): string {
  const stepSize = (RAY_DEPTH / config.steps).toFixed(5);
  const stepWeight = (RAY_DEPTH / config.steps / REFERENCE_STEP).toFixed(4);
  return `precision highp float;

uniform vec2 uRes;
uniform float uTime;

const int STEPS = ${config.steps};
const int OCTAVES = ${config.octaves};
const float STEP_SIZE = ${stepSize};
const float STEP_WEIGHT = ${stepWeight};
const float STAR_THRESHOLD = ${config.starThreshold.toFixed(3)};
const float INTENSITY = ${config.intensity.toFixed(3)};
const vec3 NEBULA_A = vec3(${hexToGlsl(config.palette.nebulaA)});
const vec3 NEBULA_B = vec3(${hexToGlsl(config.palette.nebulaB)});
const vec3 CORE = vec3(${hexToGlsl(config.palette.core)});
const vec3 STAR = vec3(${hexToGlsl(config.palette.star)});

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash13(i);
  float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash13(i + vec3(1.0, 1.0, 1.0));
  return mix(
    mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
    mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
    f.z
  );
}

float fbm(vec3 p) {
  float value = 0.0;
  float amplitude = 0.55;
  for (int i = 0; i < OCTAVES; i++) {
    value += amplitude * noise3(p);
    p = p * 2.07 + vec3(3.1, 1.7, 5.3);
    amplitude *= 0.5;
  }
  return value;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;

  /* Site identity: keep the deep navy to #090a0f radial falloff underneath. */
  float bottomGlow = 1.0 - smoothstep(-0.9, 0.7, uv.y);
  vec3 col = mix(vec3(0.035, 0.043, 0.059), vec3(0.106, 0.153, 0.208), bottomGlow * 0.9);

  vec3 rayOrigin = vec3(0.0, 0.0, 1.1);
  vec3 rayDir = normalize(vec3(uv, -1.0));
  float depth = 0.25;
  float transmittance = 1.0;

  for (int i = 0; i < STEPS; i++) {
    vec3 samplePosition = rayOrigin + rayDir * depth;
    samplePosition.xy += 0.18 * vec2(sin(uTime * 0.05 + 0.7), cos(uTime * 0.04));

    vec3 warped = samplePosition + 0.5 * vec3(
      fbm(samplePosition * 1.5 + vec3(0.0, 0.0, uTime * 0.03)),
      fbm(samplePosition * 1.5 + 17.0),
      fbm(samplePosition * 1.5 + 31.0)
    );

    float density = smoothstep(0.50, 0.95, fbm(warped * 1.4)) * exp(-depth * 0.85);
    vec3 tint = mix(NEBULA_A, NEBULA_B, smoothstep(0.2, 1.0, density));
    tint += CORE * smoothstep(0.85, 1.0, density) * 0.35;

    col += tint * density * transmittance * 0.9 * STEP_WEIGHT * INTENSITY;
    transmittance *= clamp(1.0 - density * 4.3 * STEP_SIZE, 0.0, 1.0);
    depth += STEP_SIZE;
  }

  vec2 starGrid = gl_FragCoord.xy / uRes.y * 150.0;
  vec2 starCell = floor(starGrid);
  vec2 starOffset = fract(starGrid) - 0.5;
  float starSeed = hash13(vec3(starCell, 1.0));
  float twinkle = 0.65 + 0.35 * sin(uTime * 0.9 + starSeed * 60.0);
  float star = (1.0 - smoothstep(0.0, 0.09, length(starOffset))) * step(STAR_THRESHOLD, starSeed) * twinkle;
  col += STAR * star * 0.9;

  float vignette = 1.0 - smoothstep(0.35, 1.35, length(uv));
  col *= mix(0.72, 1.0, vignette);
  col += (hash13(vec3(gl_FragCoord.xy, uTime)) - 0.5) * 0.012;

  gl_FragColor = vec4(col, 1.0);
}`;
}

/**
 * Full-viewport WebGL nebula behind the shell.
 *
 * Everything about cost lives in `nebula.config.ts`; this component only obeys
 * it: it renders at the configured resolution and frame rate, pauses while the
 * tab is hidden, draws one still frame for reduced motion, and falls back to
 * the CSS gradient backdrop if WebGL is unavailable.
 */
@Component({
  selector: 'app-nebula',
  standalone: true,
  template: '<canvas #canvas class="nebula-canvas" aria-hidden="true"></canvas>',
  styles: [
    `
      :host {
        position: fixed;
        inset: 0;
        z-index: 0;
        display: block;
        pointer-events: none;
      }

      .nebula-canvas {
        display: block;
        width: 100%;
        height: 100%;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NebulaComponent implements AfterViewInit, OnDestroy {
  @ViewChild('canvas', { static: true }) private canvasRef!: ElementRef<HTMLCanvasElement>;

  private readonly zone = inject(NgZone);
  private readonly config = NEBULA_CONFIG;

  private gl: WebGLRenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private positionBuffer: WebGLBuffer | null = null;
  private resolutionUniform: WebGLUniformLocation | null = null;
  private timeUniform: WebGLUniformLocation | null = null;

  private frameRequest = 0;
  private frameInterval = 1000 / NEBULA_CONFIG.fps;
  private lastFrameTime = 0;
  private startedAt = 0;
  private resizeRequest = 0;
  private running = false;
  private contextLost = false;
  private reducedMotionQuery: MediaQueryList | null = null;
  private resizeObserver: ResizeObserver | null = null;

  ngAfterViewInit(): void {
    if (!this.config.enabled) {
      this.canvasRef.nativeElement.hidden = true;
      return;
    }

    this.zone.runOutsideAngular(() => {
      this.frameInterval = 1000 / Math.max(1, this.config.fps);
      this.reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.reducedMotionQuery.addEventListener('change', this.onReducedMotionChange);

      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(this.onResize);
        this.resizeObserver.observe(document.documentElement);
      } else {
        window.addEventListener('resize', this.onResize);
      }
      document.addEventListener('visibilitychange', this.onVisibilityChange);

      if (!this.init()) {
        this.canvasRef.nativeElement.hidden = true;
        return;
      }
      this.paint();
    });
  }

  ngOnDestroy(): void {
    this.teardown();
  }

  /** Create the GL context, program and geometry. Returns false when unsupported. */
  private init(): boolean {
    const canvas = this.canvasRef.nativeElement;
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      return false;
    }

    const vertexShader = this.compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fragmentShader = this.compileShader(gl, gl.FRAGMENT_SHADER, buildFragmentShader(this.config));
    if (!vertexShader || !fragmentShader) {
      return false;
    }

    const program = gl.createProgram();
    if (!program) {
      return false;
    }
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return false;
    }

    this.gl = gl;
    this.program = program;
    this.positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    gl.useProgram(program);
    const positionLocation = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(positionLocation);
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

    this.resolutionUniform = gl.getUniformLocation(program, 'uRes');
    this.timeUniform = gl.getUniformLocation(program, 'uTime');

    canvas.addEventListener('webglcontextlost', this.onContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored, false);
    canvas.style.imageRendering = this.config.pixelated ? 'pixelated' : 'auto';

    this.resize();
    return true;
  }

  private compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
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

  /** Size the drawing buffer from the viewport, resolution scale and DPR cap. */
  private resize(): void {
    const gl = this.gl;
    const canvas = this.canvasRef.nativeElement;
    if (!gl) {
      return;
    }

    const pixelRatio = Math.min(window.devicePixelRatio || 1, this.config.maxPixelRatio);
    const width = Math.max(1, Math.round(window.innerWidth * pixelRatio * this.config.resolutionScale));
    const height = Math.max(1, Math.round(window.innerHeight * pixelRatio * this.config.resolutionScale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
  }

  /** Draw a frame at the given clock (seconds). */
  private renderFrame(elapsedSeconds: number): void {
    const gl = this.gl;
    if (!gl || !this.program) {
      return;
    }
    gl.uniform2f(this.resolutionUniform, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform1f(this.timeUniform, elapsedSeconds);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private paint(): void {
    if (this.config.respectReducedMotion && this.reducedMotionQuery?.matches) {
      this.renderFrame(STATIC_TIME);
      return;
    }
    this.start();
  }

  private start(): void {
    if (this.running || this.contextLost) {
      return;
    }
    this.running = true;
    this.startedAt = performance.now();
    this.lastFrameTime = 0;
    this.frameRequest = requestAnimationFrame(this.onAnimationFrame);
  }

  private stop(): void {
    this.running = false;
    if (this.frameRequest) {
      cancelAnimationFrame(this.frameRequest);
      this.frameRequest = 0;
    }
  }

  private readonly onAnimationFrame = (now: number): void => {
    if (!this.running) {
      return;
    }
    this.frameRequest = requestAnimationFrame(this.onAnimationFrame);

    if (this.lastFrameTime === 0) {
      this.lastFrameTime = now;
      return;
    }
    if (now - this.lastFrameTime < this.frameInterval) {
      return;
    }
    // Keep the cadence even if the browser coalesces requests; skip rather than
    // catch up, so a slow frame never triggers a burst.
    this.lastFrameTime = now;
    this.renderFrame(((now - this.startedAt) / 1000) * this.config.speed);
  };

  private readonly onResize = (): void => {
    if (this.resizeRequest) {
      return;
    }
    this.resizeRequest = requestAnimationFrame(() => {
      this.resizeRequest = 0;
      this.resize();
      // Redraw immediately so the canvas never shows a stretched frame.
      if (!this.running) {
        this.renderFrame(STATIC_TIME);
      } else if (this.config.respectReducedMotion && this.reducedMotionQuery?.matches) {
        this.renderFrame(STATIC_TIME);
      }
    });
  };

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) {
      this.stop();
      return;
    }
    this.paint();
  };

  private readonly onReducedMotionChange = (): void => {
    this.stop();
    this.paint();
  };

  private readonly onContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
    this.stop();
  };

  private readonly onContextRestored = (): void => {
    this.contextLost = false;
    this.gl = null;
    this.program = null;
    if (this.init()) {
      this.paint();
    }
  };

  private teardown(): void {
    this.stop();
    if (this.resizeRequest) {
      cancelAnimationFrame(this.resizeRequest);
      this.resizeRequest = 0;
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.reducedMotionQuery?.removeEventListener('change', this.onReducedMotionChange);
    const canvas = this.canvasRef?.nativeElement;
    canvas?.removeEventListener('webglcontextlost', this.onContextLost);
    canvas?.removeEventListener('webglcontextrestored', this.onContextRestored);
    const gl = this.gl;
    if (gl) {
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      // Deleting the program releases its shaders and GPU allocations.
      if (this.program) {
        gl.deleteProgram(this.program);
      }
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    this.gl = null;
    this.program = null;
    this.positionBuffer = null;
  }
}
