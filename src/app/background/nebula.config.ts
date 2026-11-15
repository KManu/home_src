/**
 * Volumetric nebula background - performance tuning.
 *
 * This is the single file to edit when you want to trade looks for frame cost.
 * `NEBULA_CONFIG` below is what ships; pick a preset, or override any field.
 *
 * Cost model, in the order that matters:
 *
 *   1. `resolutionScale` - pixels. Cost is proportional to pixels, so 0.5
 *      renders a quarter of the pixels and 0.35 about an eighth. Values below
 *      ~0.35 keep a soft, slightly bokeh look that suits the glass panes; set
 *      `pixelated: true` if you want the chunky 8-bit version instead.
 *   2. `steps` - raymarch samples per pixel. Also drives how deep into the
 *      nebula you see. Step size is derived from it, so brightness is stable
 *      across settings: halving `steps` halves the cost and coarsens the
 *      detail.
 *   3. `octaves` - noise detail inside each sample. 2 is flat and cheap,
 *      4 is wispy and ~1.5x the per-sample cost.
 *   4. `fps` - frames per second. The drift is deliberately slow, so low values
 *      stay pleasant: 15 is a solid floor, 10 already shows stepping in the
 *      star twinkle, 20-24 is smooth. Nothing renders while the tab is hidden
 *      (`pauseWhenHidden`) or when the user asks for reduced motion
 *      (`respectReducedMotion` renders one still frame).
 *
 * A workable rule of thumb on integrated graphics: `balanced` (20 fps, 0.5
 * resolution, 28 steps) is roughly one 1080p 60 Hz frame's worth of work
 * spread over three frames. `low` is the default shipped here; `minimum` is
 * for very old machines; `high` is for a big screen you want to look at.
 */
export interface NebulaConfig {
  /** Master switch. When false the CSS gradient backdrop stays and no WebGL context is created. */
  enabled: boolean;
  /** Target frames per second for the drift. Lower = cheaper. */
  fps: number;
  /** Render scale relative to CSS pixels; the canvas is upscaled to the viewport. */
  resolutionScale: number;
  /** Cap on devicePixelRatio, so a 3x phone screen does not multiply the work. */
  maxPixelRatio: number;
  /** Raymarch samples per pixel. */
  steps: number;
  /** fbm octaves; more detail, more cost. */
  octaves: number;
  /** Drift speed multiplier (1 = one full shader pass per second of drift). */
  speed: number;
  /**
   * Overall nebula brightness, 0..1. This is a contrast safeguard as much as a
   * look knob: the glass panes are a light white frost, so the backdrop under
   * them must stay dark enough for muted text to keep 4.5:1. 0.35 is the
   * brightest value measured to hold that on the current palette.
   */
  intensity: number;
  /** Star threshold in 0..1 - higher means fewer, brighter stars. */
  starThreshold: number;
  /** `true` = crisp blocky pixels (`image-rendering: pixelated`), `false` = smooth upscale. */
  pixelated: boolean;
  /** Stop the render loop while the tab is hidden. */
  pauseWhenHidden: boolean;
  /** Render a single still frame when prefers-reduced-motion: reduce. */
  respectReducedMotion: boolean;
  /** Colours; parsed as hex so you can tweak the mood without touching GLSL. */
  palette: {
    /** Cool tint of the outer nebula. */
    nebulaA: string;
    /** Warm/magenta tint of the inner nebula. */
    nebulaB: string;
    /** Bright core glow colour. */
    core: string;
    /** Star colour. */
    star: string;
  };
}

export type NebulaPreset = Pick<NebulaConfig, 'fps' | 'resolutionScale' | 'steps' | 'octaves'>;

/**
 * Ready-made quality/cost pairs. `NEBULA_CONFIG` spreads one of these, so
 * switching quality is a one-word edit.
 */
export const NEBULA_PRESETS = {
  minimum: { fps: 10, resolutionScale: 0.28, steps: 18, octaves: 2 },
  low: { fps: 15, resolutionScale: 0.35, steps: 22, octaves: 3 },
  balanced: { fps: 20, resolutionScale: 0.5, steps: 28, octaves: 3 },
  high: { fps: 30, resolutionScale: 0.75, steps: 40, octaves: 4 },
} as const satisfies Record<string, NebulaPreset>;

/** The shipped configuration. */
export const NEBULA_CONFIG: NebulaConfig = {
  enabled: true,
  ...NEBULA_PRESETS.low,
  maxPixelRatio: 1,
  speed: 1,
  intensity: 0.35,
  starThreshold: 0.99,
  pixelated: false,
  pauseWhenHidden: true,
  respectReducedMotion: true,
  palette: {
    nebulaA: '#0d2a3a',
    nebulaB: '#4d1a42',
    core: '#ffb85a',
    star: '#dbe7ff',
  },
};
