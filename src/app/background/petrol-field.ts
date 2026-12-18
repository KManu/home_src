/**
 * The living-cell petrol field: a seeded colony of 5-20 cells rendered by a
 * single WebGL1 fragment shader on a full-viewport canvas behind the whole
 * dossier frame (`.frame`, including the left rail).
 *
 * The shell creates exactly one instance and keeps it alive across route
 * changes, so the frame never flickers or reshuffles between pages. The
 * colony itself is a pure, deterministic CPU simulation (`cell-colony.ts`);
 * this file owns only WebGL, DOM, input, rAF timing and review-seek
 * scheduling.
 *
 * Seeded cell count (live visits):
 *  - A 32-bit hex visit nonce is generated once per tab and stored in
 *    sessionStorage (key `km.petrol.visit`; wrapped in try/catch, so blocked
 *    storage just means a fresh nonce per page load).
 *  - `stamp` is the local date + hour, e.g. `2026-12-14T17`.
 *  - initial count N = 5 + fnv1a('clusters' | nonce | stamp) % 16  -> 5..20
 *  - simulation seed = fnv1a('seed' | nonce | stamp) || 1
 *    (fnv1a is 32-bit FNV-1a; parts are joined with U+001F). So the count
 *    changes per visit and as the local hour changes; a tab keeps its count
 *    for the whole visit.
 *
 * Review-only URL overrides (never persisted, no visible UI):
 *  - `?motionSeed=<uint|text>` fixes the simulation seed. Decimal digits are
 *    used as-is (uint32); other text is hashed.
 *  - `?motionClusters=<5..20>` fixes the initial cell count (clamped to 5..20).
 *    Without it, a `motionSeed`-only URL derives the count from the seed alone
 *    (stable across reloads and sessions, independent of the local hour
 *    stamp); otherwise the live count above (nonce + stamp) is used.
 *  - `?motionHour=<0..23>` is a review-only override of the local hour used by
 *    the live derivation, so E2E can force hour buckets; seed-only URLs stay
 *    independent of it.
 * The resolved values are exposed on the canvas (`data-field-seed`,
 * `data-field-clusters`, `data-field-population`, `data-field-paused`,
 * `data-field-reduced`, `data-field-review`, `data-field-context-lost`,
 * `data-field-available`, `data-field-population`, `data-field-sim-ms`,
 * `data-field-feed-count`, `data-field-event`, `data-field-event-phase`,
 * `data-field-log`, `data-field-food-count`, `data-field-meal-count`,
 * `data-field-lean-count`) and on `window.petrolFieldInfo`, which also
 * carries `contextLost`, `population`, a small per-cell summary and the
 * ingestion summary (`foods`, `foodCount`, `meals`, `leanCount`).
 *
 * Colony lifecycle: the simulation owns growth, priming, division (split),
 * fusion and roaming as a fixed 30 Hz deterministic state machine, with
 * 5..20 cells always present. Each cell is rendered as two circles merged with
 * a smooth-min SDF (`a` = body / first daughter / fusion partner, `b` =
 * pseudopod / second daughter / fusion partner). Division and fusion are
 * rendered as two-lobe cells and interpolated by the simulation so there is
 * no teleport at either handoff; total cell area stays within the per-count
 * coverage budget (0.14 + 0.008 * (N - 5) of the viewport for N = 5..20,
 * i.e. 0.14 at N = 5 up to 0.26 at N = 20; the smallest cells keep the field
 * calm rather than washing the page out).
 *
 * Renderer: single full-viewport WebGL1 pass, no FBOs, no textures, no
 * per-cell noise/fbm. The fragment shader loops over a constant 20 cells
 * (`u_cellCount` guards the live count) with five per-cell uniform arrays
 * (lobe A, lobe B + lean, meta, organelles A, organelles B), plus an 8-slot
 * food-mote array: 8 + 20 * 5 + 8 = 116 vec4 slots. Food motes (ambient
 * crumbs and click pellets, signed life in w: +ambient / -click) are drawn
 * before the cells so opaque cell fill occludes them; each mote is a small
 * seeded cluster of soft lobes with a short halo, never a clean dot. Each
 * cell shades its A lobe and, only when it carries a B radius (pseudopod,
 * division daughter, fusion partner), a smoothly merged second lobe; the B
 * distance field is skipped entirely when the B radius is 0. The per-cell
 * pixel cull is radius-relative: pixels farther than `0.85 * rMax` from the
 * cell skip its shading (small cells cost proportionally less). Membrane and
 * halo widths are fractions of the cell radius, so their visible area is
 * aspect-stable (the same share of the viewport on wide and tall panes) and
 * does not stack into a haze as the cell count grows: the halo only tints the
 * immediate surround and the ground stays dark. Within the opaque body the
 * shader inlays cell-realism organelles (before the highlight cap): a warped
 * pale-seafoam nucleoid that splits along the division axis, mixes during
 * fusion and condenses when lean; a food vacuole whose orange-peach ring and
 * warm core move cream -> clay/peach -> grey-olive as `vacFill` drops, with a pulse near the
 * end of digestion; 2-4 bone storage granules that drain with lean; and a
 * fine static ribosome stipple scaled by meta.glow. Lean also dims the body
 * and nucleoid. No cilia/flagella are drawn. The uniform budget is 116 vec4
 * slots;
 * `MAX_FRAGMENT_UNIFORM_VECTORS` is queried before use and the field falls
 * back to the CSS-only background (`.has-field` is never added) when a
 * context cannot supply it. The
 * dark petrol palette: floor (0.016, 0.034, 0.030), rim (0.030, 0.064, 0.056),
 * mid (0.064, 0.136, 0.115), core (0.108, 0.212, 0.178), clay accent
 * (0.210, 0.105, 0.055), halo (0.018, 0.033, 0.027), with warm cream/peach
 * tints for the food motes (0.53, 0.365, 0.20) and vacuoles (cream 0.42,
 * 0.30, 0.175; clay/peach 0.42, 0.29, 0.17) whose red channel crosses over
 * green after the highlight cap. A soft-knee highlight
 * cap plus highlight budget keeps page text legible over the field; a subtle
 * deterministic grain, a slow ground vignette, a pointer-follow light pool, a
 * route-pulse wash, scroll drift and a click ripple sit on top.
 *
 * Entrance wake: the first ~1.6 s of colony simulation time are a gentle
 * bloom of the same frame (a pure function of simulated time, so seeking to
 * t = 0 shows the dim start and later times show the composed field).
 * Two presentation states are tracked separately: the *poster* (composed
 * `posterSnapshot()` frame for reduced motion / pre-composition pause) and
 * the *live colony* (composed once its simulated time reaches `WAKE_SECONDS`).
 * Reduced-motion posters and a pause applied while the live colony is still
 * pre-wake are presented from the poster with the bloom fully open; leaving
 * that state (resume, reduced-motion off) fast-forwards the live colony
 * deterministically to the composed time first, so a return to live never
 * flashes the pre-wake frame or replays the entrance. Seeking replays the
 * entrance state deterministically.
 *
 * Live motion: the field advances the colony with a fixed-step accumulator
 * (`SIM_HZ`, capped dt) and renders `snapshot(accumulator remainder)` for
 * interpolated motion, at most 45 fps (`FRAME_BUDGET_MS = 1000/45`, DPR capped
 * at 1.35). A 60 Hz display with a 22.2 ms frame budget therefore typically
 * renders at ~30 fps; the simulation keeps its 30 Hz cadence.
 *
 * Input (host = `.frame`, full viewport):
 *  - pointer position/light is computed from a cached host rect (updated on
 *    resize/scroll, never read per pointermove); the pointer light chases the
 *    cursor (~0.12 s) and raises a soft follow pool;
 *  - fast movement raises a velocity wake (~85 ms attack / ~0.85 s release)
 *    shown as a short directional streak behind the pointer;
 *  - a primary-button `click` on the ambient page area (not a drag: the press
 *    and release must stay within 8 px) feeds the nearest cell by
 *    `CLICK_FEED = 0.14`, throttled to one accepted feed per 140 ms (the sim
 *    also spawns a 0-energy click pellet that it grants +0.10 when
 *    digested), and shows a small decaying ripple. Clicks on interactive elements (`a,
 *    button, input, textarea, select, label, summary, [role="button|link|tab"],
 *    [contenteditable]`) or the site chrome (`.rail, .mnav, .mbar`) are
 *    ignored, as are clicks while paused, reduced-motion, hidden,
 *    review-controlled or context-lost; the field never calls preventDefault;
 *  - scrolling adds a faint drift; `routePulse()` adds a decaying wash; after
 *    24 s without activity the field quiets slightly.
 *
 * Public API (unchanged): `PetrolField.create(canvas, host)`,
 * `setPaused(boolean)`, `isPaused()`, `routePulse()`, `destroy()`.
 *  - The field adds/removes `.has-field` on the host (attach/reduced
 *    presentation/restore, context loss, destroy).
 *  - `setPaused(true)` stops the loop and keeps the current frame; if the
 *    live colony is still pre-wake (e.g. a persisted pause applied right
 *    after creation) it presents the colony's composed `posterSnapshot()`
 *    frame instead of the dim pre-wake state. `setPaused(false)` resumes
 *    only when motion is allowed, the document is visible and the field is
 *    not review-controlled/context-lost/reduced; a live colony that is still
 *    pre-wake is first advanced deterministically to the composed time, so
 *    resuming from a paused poster never shows a dark frame or replays the
 *    entrance wake.
 *  - `routePulse()` and the review hook are no-ops after `destroy()`.
 *
 * Reduced motion: one static composed colony frame from
 * `colony.posterFrame()` (atomic cells + decorative foods replay; older
 * colonies fall back to `posterSnapshot()` + `posterFoodSnapshot()`) drawn on
 * the settled POSTER_TIME_SECONDS clock. The poster frame is cached per
 * aspect: a ResizeObserver burst reuses the cached frame (rescaled by the
 * shader) and regenerates it once the resize has been idle for
 * POSTER_RESIZE_DEBOUNCE_MS (160 ms); the initial attach frame is immediate.
 * attach, on resize, after context restore and when the preference flips to
 * reduce; no rAF loop and no
 * `window.motionReviewSeek` hook (unregistered when the preference flips).
 * The live colony is preserved (not reset) while reduced motion shows the
 * poster, so flipping the preference back resumes from the preserved state;
 * if that colony had not yet passed the wake (or the page was paused when
 * the preference flipped back) a composed frame is shown immediately
 * instead of a dark poster-to-wake flash.
 * Context loss drops `.has-field`; restore rebuilds GL/shader, keeps the
 * colony and its sim time, and republishes the current frame (poster under
 * reduced motion, or when paused before the live colony composed).
 *
 * Review hook contract: `window.motionReviewSeek(ms, input?)` stops and latches
 * off the live loop, resets dynamic input state, validates an optional input
 * snapshot for the current frame's visuals only, replays the deterministic
 * colony to exactly `ms` with neutral input history (no pointer / click /
 * route history is fed into the simulation) and draws that frame. Identical
 * calls are pixel-identical for the same seed; seeking to t = 0 vs later
 * times includes the entrance state. About `input`:
 *   { pointer?: [x, y] (uv 0..1, y up), pointerLight?: [x, y],
 *     pointerBody?: [x, y], pointerStrength?: 0..1,
 *     wake?: [dirX, dirY, strength], click?: 0..1, route?: 0..1,
 *     scroll?: [velocity -1..1, position -1..1], quiet?: 0..1 }
 * Every number is validated; a channel with NaN/Infinity (or a non-array
 * tuple) is skipped and stays neutral. A position without an explicit
 * `pointerStrength` defaults the pointer strength to 1. Live pointer/wake/
 * click/route/scroll input is ignored while review-controlled. The optional
 * snapshot applies only to pointer/wake/click visuals/route/scroll/quiet of
 * the seek frame, not to the simulation. Non-finite times, reduced motion,
 * context loss and destroyed fields are ignored.
 *
 * Verification info: `window.petrolFieldInfo` carries `seed`, `clusters`,
 * `source`, `paused`, `reducedMotion`, `reviewControlled`, `contextLost`,
 * `coverage`, `sizes`, `population`, `cells` (`[{ id, phase, energy, radius }]`),
 * `simTimeMs`, `feedCount`, `event`, `eventPhase`, `eventLog` (the last 32
 * completed population changes `{ t, type, from, to }`, t = colony sim ms),
 * `foods` (`[{ id, kind: 'ambient'|'click', x, y, r, age, ttl, claimed }]`),
 * `foodCount`, `meals` (`[{ cellId, foodId, stage, progress, time, duration }]`)
 * and `leanCount` (alive cells with organelles.lean >= 0.5).
 * The info object is not rewritten every frame and the full `colony.info()`
 * payload is not requested every frame: while the live loop runs the frame
 * step only reads the sim's cheap `foodCount`, `mealCount`, `leanCount` and
 * `changeVersion` getters (plus `population`); `publishInfo()` (which calls
 * `info()`) runs immediately when a cheap count changes, otherwise when the
 * revision moved and the 4 Hz refresh is due (colonies without the cheap
 * getters fall back to the 4 Hz refresh). It is also republished on attach,
 * accepted feed, review seek, pause, reduced-motion change and context
 * loss/restore, so QA can still sample current energies, simTimeMs, cells,
 * foods and meals.
 * `petrol-field-state` is dispatched on both
 * `window` and `document` after `publishInfo()` on attach, pause,
 * reduced-motion change, context loss/restore and destroy; `detail` mirrors
 * `{ contextLost, paused, reducedMotion, reviewControlled }`. After
 * `destroy()` the info object is removed first.
 * QA perf: `window.petrolFieldPerf` (present while the motion loop/review
 * hook is active) exposes `reset()` and `snapshot()` -> `{ frames, simMs,
 * renderMs, frameMs }` with `{ p50, p95 }` over a ring buffer of the last
 * 300 frames (update overhead is two performance.now() reads per frame).
 */

import {
  CellColony,
  CLICK_FEED,
  COUNT_QUERY_KEY,
  MAX_SEEK_MS,
  MIN_CELLS,
  MAX_CELLS,
  SEED_QUERY_KEY,
  SIM_DT_MS,
  SIM_HZ,
  VISIT_NONCE_KEY,
  resolveColonyConfig,
  type CellEventKind,
  type CellPhase,
  type CellRenderState,
  type ColonyConfigParams,
  type ColonyInfo,
  type ColonyInput
} from './cell-colony';

declare global {
  interface Window {
    motionReviewSeek?: (timeMs: number, input?: MotionReviewInput) => void;
    petrolFieldInfo?: PetrolFieldInfo;
    petrolFieldPerf?: PetrolFieldPerfHandle;
  }
}

export interface MotionReviewInput {
  /** Pointer position in uv fractions (0..1, y up from the bottom-left). */
  pointer?: readonly [number, number];
  /** Pointer light override; defaults to the pointer. */
  pointerLight?: readonly [number, number];
  /** Pointer body override; defaults to the pointer. */
  pointerBody?: readonly [number, number];
  /** Soft pointer light strength 0..1; defaults to 1 when a position is given. */
  pointerStrength?: number;
  /** Velocity wake: [dirX, dirY, strength 0..1], direction in uv space. */
  wake?: readonly [number, number, number];
  /** Click ripple strength 0..1 (drawn at the pointer position). */
  click?: number;
  /** Route-pulse energy 0..1. */
  route?: number;
  /** Scroll state: [velocity -1..1, position -1..1]. */
  scroll?: readonly [number, number];
  /** Idle quiet amount 0..1. */
  quiet?: number;
}

/** Name of the CustomEvent dispatched on `window` and `document` whenever the field's availability changes. */
export const PETROL_FIELD_STATE_EVENT = 'petrol-field-state';

/** `detail` carried by `petrol-field-state` (also readable via `window.petrolFieldInfo`). */
export interface PetrolFieldStateDetail {
  contextLost: boolean;
  paused: boolean;
  reducedMotion: boolean;
  reviewControlled: boolean;
}

/** Small per-cell summary exposed for QA. */
export interface PetrolFieldCellInfo {
  id: number;
  phase: CellPhase;
  energy: number;
  /** Height-normalised radius of the cell's main lobe. */
  radius: number;
}

/** One completed population change in the bounded event log. */
export interface PetrolFieldEventLogEntry {
  /** Simulation time of the completion in milliseconds. */
  t: number;
  type: 'divide' | 'fuse';
  /** Population just before the completion. */
  from: number;
  /** Population just after the completion. */
  to: number;
}

export type PetrolFieldEventPhase =
  | 'none'
  | 'grow'
  | 'primed'
  | 'divide'
  | 'fuse';

/** One active food mote (ambient crumb or click pellet) exposed for QA. */
export interface PetrolFieldFoodInfo {
  id: number;
  kind: 'ambient' | 'click';
  /** Viewport uv centre (y up). */
  x: number;
  y: number;
  /** Height-normalised radius. */
  r: number;
  /** Seconds since spawn. */
  age: number;
  /** Lifetime in seconds (ambient 25-40, click 12). */
  ttl: number;
  /** Claiming cell id, or null while the mote is unclaimed. */
  claimed: number | null;
}

/** One active feeding meal (cell -> food) exposed for QA. */
export interface PetrolFieldMealInfo {
  cellId: number;
  foodId: number;
  stage: 'sense' | 'approach' | 'contact' | 'engulf' | 'digest' | 'assimilate';
  /** Progress through the current stage, 0..1. */
  progress: number;
  /** Seconds spent in the current stage. */
  time: number;
  /** Stage duration in seconds. */
  duration: number;
}

export interface PetrolFieldInfo {
  seed: number;
  /** Initial cell count for this visit (5..20). */
  clusters: number;
  /** `live` = visit nonce + local date/hour; `query` = review override. */
  source: 'live' | 'query';
  paused: boolean;
  reducedMotion: boolean;
  reviewControlled: boolean;
  /** True while the WebGL context is lost (or could not be rebuilt after restore). */
  contextLost: boolean;
  /** Constant lobe-area coverage budget (fraction of the full viewport). */
  coverage: number;
  /** Area-normalised (z-space) radius of each current cell; pi*sum(r^2)=coverage. */
  sizes: number[];
  /** Current number of cells (5..20). */
  population: number;
  /** Small per-cell summary (phase, energy, radius). */
  cells: PetrolFieldCellInfo[];
  /** Colony simulation time in milliseconds at the last published frame / step. */
  simTimeMs: number;
  /** Number of accepted click feeds since the field attached (resets on attach). */
  feedCount: number;
  /** Committed event kind ('divide' / 'fuse') from grow through completion. */
  event: CellEventKind;
  /** Current phase of the active event, or 'none'. */
  eventPhase: PetrolFieldEventPhase;
  /** Bounded history (last 32) of completed population changes. */
  eventLog: PetrolFieldEventLogEntry[];
  /** Active food motes (max 8: 6 ambient + 2 click pellets). */
  foods: PetrolFieldFoodInfo[];
  /** Number of active food motes (u_food slots in use). */
  foodCount: number;
  /** Active feeding meals, one per cell currently handling a mote. */
  meals: PetrolFieldMealInfo[];
  /** Cells whose organelles are in the lean state (lean >= 0.5). */
  leanCount: number;
}

export interface PetrolFieldPerfStats {
  p50: number;
  p95: number;
}

/** Review-only perf snapshot; costs are milliseconds of JS work per frame. */
export interface PetrolFieldPerfSnapshot {
  frames: number;
  /** Field advance + colony step time (lobe prep for upload included). */
  simMs: PetrolFieldPerfStats;
  /** Upload + shader draw call time (presentation work). */
  renderMs: PetrolFieldPerfStats;
  /** Total time spent inside one field frame / seek (sim + render). */
  frameMs: PetrolFieldPerfStats;
}

/** `window.petrolFieldPerf`: ring buffer of the last ~300 frames. */
export interface PetrolFieldPerfHandle {
  /** Clear the ring buffer (e.g. before a measurement window). */
  reset(): void;
  /** Current percentiles over the buffered frames. */
  snapshot(): PetrolFieldPerfSnapshot;
}

const PERF_RING_SIZE = 300;

const VERTEX_SOURCE = `
attribute vec2 a_position;

void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const FRAGMENT_SOURCE = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 u_res;
uniform float u_time;
uniform float u_cellCount;
uniform vec3 u_pointer;
uniform vec4 u_global; // x bloom, y route, z quiet, w pulse strength
uniform vec4 u_pulse;  // xy uv, z age seconds, w unused
uniform vec4 u_wake;   // xy direction, z strength, w active food count
uniform vec4 u_scroll; // x velocity, y position, zw unused
uniform vec4 u_lobeA[20]; // xy uv centre, z radius, w alpha
uniform vec4 u_lobeB[20]; // xy uv centre, z radius (0 = no B lobe), w lean 0..1
uniform vec4 u_meta[20];  // x core, y glow, z hue, w phase code
uniform vec4 u_orgA[20];  // x nucleoid split, y nucleoid mix, z axis radians, w granule level
uniform vec4 u_orgB[20];  // x vac x, y vac y, z vac r, w vac fill (0..1); r 0 = no vacuole
uniform vec4 u_food[8];   // xy uv centre, z radius (p-space), w signed life (+ambient, -click, 0 empty)

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float smin(float a, float b, float k) {
  k = max(k, 0.0002);
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

void main() {
  vec2 res = u_res;
  vec2 uv = gl_FragCoord.xy / res;
  float aspect = res.x / res.y;
  vec2 p = vec2(uv.x * aspect, uv.y);

  vec3 floorCol = vec3(0.016, 0.034, 0.030);
  vec3 rimCol = vec3(0.030, 0.064, 0.056);
  vec3 midCol = vec3(0.064, 0.136, 0.115);
  vec3 coreCol = vec3(0.108, 0.212, 0.178);
  vec3 clayCol = vec3(0.210, 0.105, 0.055);
  vec3 haloCol = vec3(0.018, 0.033, 0.027);
  vec3 foodCol = vec3(0.53, 0.365, 0.20);  // warm bone/cream (peach-leaning, never amber)
  vec3 seafoamCol = vec3(0.235, 0.36, 0.30); // pale seafoam nucleoid
  vec3 boneCol = vec3(0.42, 0.34, 0.22);   // ivory storage granules
  vec3 creamTint = vec3(0.42, 0.30, 0.175); // fresh food vacuole (peach-cream)
  vec3 vacClay = vec3(0.42, 0.29, 0.17);   // mid-digest clay/peach
  vec3 vacOlive = vec3(0.155, 0.16, 0.125); // grey-olive end of digestion

  // Dark ground: slow vignette and a faint tide that follows scroll position.
  vec2 g = (uv - vec2(0.5, 0.56)) * vec2(1.04, 1.0);
  float vig = 1.0 - smoothstep(0.28, 1.02, length(g));
  vec3 col = floorCol * (0.58 + 0.30 * vig);
  col += vec3(0.0025, 0.0050, 0.0044) * (0.5 + 0.5 * sin(u_time * 0.19 + uv.x * 2.1 + uv.y * 1.7));
  col *= 1.0 + 0.035 * u_scroll.y * (uv.y - 0.5);

  float pointerDist = length(p - vec2(u_pointer.x * aspect, u_pointer.y));
  float pointerGlow = exp(-pointerDist * pointerDist * 5.2) * u_pointer.z;

  // Food motes (ambient crumbs + click pellets), drawn before cells so the
  // opaque cell fill occludes them. A mote is an irregular cluster of a few
  // seeded soft lobes, not a clean dot; w>0 is ambient, w<0 is a click pellet
  // and |w| is age/ttl so the fade is derived here.
  float foodCount = u_wake.w;
  for (int j = 0; j < 8; j++) {
    if (float(j) < foodCount) {
      vec4 f = u_food[j];
      float fw = f.w;
      float faw = abs(fw);
      if (faw > 0.0005) {
        float fr = max(f.z, 0.0012);
        vec2 fp = vec2(f.x * aspect, f.y);
        float isClick = step(fw, 0.0);
        float fade = mix(
          // Ambient crumbs appear quickly (~0.02 of their ~33 s life) so they
          // still read during the approach/engulf stages; click pellets keep
          // the shorter relative ramp of their 12 s life.
          smoothstep(0.0, 0.02, faw) * (1.0 - smoothstep(0.84, 1.0, faw)),
          smoothstep(0.0, 0.06, faw) * (1.0 - smoothstep(0.88, 1.0, faw)),
          isClick
        );
        float fs = hash12(vec2(f.x * 91.7 + float(j) * 13.1, f.y * 57.3 - float(j) * 7.7));
        vec2 o1 = (vec2(hash12(vec2(fs, 1.3)), hash12(vec2(2.7, fs))) - 0.5) * 1.15 * fr;
        vec2 o2 = (vec2(hash12(vec2(fs, 5.9)), hash12(vec2(8.1, fs))) - 0.5) * 1.25 * fr;
        vec2 o3 = (vec2(hash12(vec2(fs, 9.4)), hash12(vec2(3.3, fs))) - 0.5) * 0.95 * fr;
        float rr = mix(fr, fr * 1.35, isClick);
        vec2 d1 = p - fp - o1;
        vec2 d2 = p - fp - o2;
        vec2 d3 = p - fp - o3;
        float crumb = exp(-dot(d1, d1) * 4.0 / (rr * rr))
                    + exp(-dot(d2, d2) * 7.0 / (rr * rr)) * 0.62
                    + exp(-dot(d3, d3) * 9.0 / (rr * rr)) * 0.45;
        float core = clamp(crumb, 0.0, 1.0);
        vec2 dh = p - fp;
        float halo = exp(-dot(dh, dh) * 1.1 / (rr * rr)) * 0.26;
        // Warm cream/peach body kept bright enough to cross red over green
        // after the highlight soft-cap below (~luma 50-56, never >60).
        vec3 fc = mix(foodCol, vec3(0.58, 0.44, 0.27), core * 0.5);
        col += fc * (core * 0.50 + halo * 0.6) * fade * (0.92 + 0.14 * isClick);
      }
    }
  }

  // Constant loop bound with a count guard (GLSL ES 1.00 friendly).
  for (int i = 0; i < 20; i++) {
    if (float(i) < u_cellCount) {
      vec4 la = u_lobeA[i];
      vec4 lb = u_lobeB[i];
      vec4 md = u_meta[i];
      float alpha = la.w;
      if (alpha > 0.002) {
        vec2 pa = vec2(la.x * aspect, la.y);
        float dA = length(p - pa) - la.z;
        float d = dA;
        float rMax = la.z;
        float dB = 1.0e6;
        // Only cells that actually carry a B lobe (pseudopod, division
        // daughter, fusion partner) pay for the second distance field.
        if (lb.z > 0.0) {
          vec2 pb = vec2(lb.x * aspect, lb.y);
          dB = length(p - pb) - lb.z;
          float k = 0.42 * min(la.z, lb.z) + 0.006;
          d = smin(dA, dB, k);
          rMax = max(la.z, lb.z);
        }
        // Radius-relative cull: a pixel farther than 0.85 * rMax from the cell
        // cannot see its fill, membrane or radius-scaled halo (all below
        // 0.5/255), so small cells pay proportionally less fragment work.
        // This replaces the old fixed 0.30 gate and pays for the organelles.
        if (d < 0.85 * rMax) {
          rMax = max(rMax, 0.001);
          float aa = 1.5 / res.y;
          float fill = (1.0 - smoothstep(-aa, aa, d)) * alpha;
          float depth = 1.0 - smoothstep(-0.92 * rMax, 0.0, d);
          // Membrane and halo widths are fractions of the cell radius, so
          // their visible area keeps the same share of the viewport on wide
          // and tall panes (and overlapping halos do not build a haze at
          // higher cell counts).
          float mband = (d / rMax + 0.17) / 0.37;
          float membrane = exp(-mband * mband);
          float halo = exp(-max(d, 0.0) * 4.0 / rMax);
          float glow = 0.55 + 0.45 * md.y;

          vec3 body = mix(rimCol, midCol, depth);
          body += clayCol * 0.20 * max(md.z, 0.0) * depth;
          body += vec3(0.0, 0.010, 0.008) * max(-md.z, 0.0) * depth;

          // ---- Opaque inlays inside the cell body (before the highlight cap).
          // The lobe that owns this pixel supplies the body-local frame: lobe A
          // normally, lobe B when it is the closer of the two (division
          // daughter / fusion partner / pseudopod).
          vec2 localP = p - pa;
          float localR = la.z;
          if (lb.z > 0.0 && dB < dA) {
            localP = p - vec2(lb.x * aspect, lb.y);
            localR = lb.z;
          }
          localR = max(localR, 0.001);
          vec2 q = localP / localR;
          float seed = float(i) * 1.618 + md.z;
          float lean = clamp(lb.w, 0.0, 1.0);
          vec4 oa = u_orgA[i];
          vec4 ob = u_orgB[i];
          float nucSplit = clamp(oa.x, 0.0, 1.0);
          float nucMix = clamp(oa.y, 0.0, 1.0);
          float nucAxis = oa.z;
          float granLevel = clamp(oa.w, 0.0, 1.0);
          float condense = lean;
          float nucDim = 1.0 - 0.28 * lean;

          // Nucleoid: warped pale-seafoam lobed mass (never a crisp circle),
          // elongated into two masses by split along the sim axis, pulled
          // together by mix, condensed and dimmed when lean.
          vec2 nucAxisV = vec2(cos(nucAxis), sin(nucAxis));
          vec2 c0 = 0.10 * vec2(cos(seed * 6.28 + u_time * 0.11), sin(seed * 4.1 + u_time * 0.07));
          vec2 qn = q / (1.0 - 0.30 * condense) - c0;
          qn += 0.10 * sin(qn.yx * 4.0 + vec2(u_time * 0.35 + seed * 6.0, -u_time * 0.30 + seed * 3.0));
          float nucA = exp(-dot(qn, qn) * 7.5);
          float sep = 0.13 + 0.25 * nucSplit;
          vec2 qn2 = qn - nucAxisV * sep;
          float nucB = exp(-dot(qn2, qn2) * 8.5) * smoothstep(0.08, 0.45, nucSplit);
          float nucMid = exp(-dot(qn, qn) * 5.0) * nucMix * 0.35;
          float nuc = clamp(max(nucA, nucB) + nucMid, 0.0, 1.0);
          float nucRim = clamp(nuc * (1.0 - nuc) * 4.0, 0.0, 1.0);
          body += seafoamCol * nuc * (0.34 + 0.16 * md.x) * nucDim;
          body -= midCol * nucRim * 0.16;

          // Food vacuole / phagosome: a visibly cream/peach ring and warm core
          // (cream -> clay/peach -> grey-olive as fill drops; digestion pulse at
          // ~60-80%), drawn relative to the body centre (lobe A). The ring
          // replaces the body colour through a mix so its red channel crosses
          // over green after the highlight cap.
          float vacR = ob.z;
          if (vacR > 0.001) {
            float vacFill = clamp(ob.w, 0.0, 1.0);
            // Vacuole offset/radius share the isotropic height-normalised
            // metric of lobe radii, so both are already p-space lengths.
            vec2 vc = pa + vec2(ob.x, ob.y);
            float vl = length(p - vc);
            float vr = max(vacR, 0.001);
            float vRingD = (vl - vr * 0.86) / (vr * 0.34);
            float vRing = exp(-vRingD * vRingD);
            float vInner = smoothstep(vr, vr * 0.35, vl);
            float digest = 1.0 - vacFill;
            float pulse = sin(3.14159 * clamp((digest - 0.6) / 0.4, 0.0, 1.0));
            vec3 vacWarm = mix(creamTint, vacClay, smoothstep(0.0, 0.55, digest));
            vec3 vacTint = mix(vacWarm, vacOlive, smoothstep(0.55, 1.0, digest));
            float creamCore = vInner * smoothstep(0.0, 0.45, vacFill);
            body = mix(body, body * 0.82, vInner * 0.35);
            float ringW = clamp(
              vRing * (0.82 + 0.12 * pulse) * smoothstep(0.0, 0.10, vacFill),
              0.0,
              0.90
            );
            body = mix(body, vacTint * (0.94 + 0.08 * pulse), ringW);
            body = mix(
              body,
              mix(vacWarm, vec3(0.55, 0.43, 0.28), pulse * 0.5),
              clamp(creamCore * 0.58, 0.0, 0.62)
            );
          }

          // Storage granules: 2-4 bone/ivory beads from the seeded polar
          // positions, count/brightness scaled by granuleLevel and drained by
          // the lean state.
          float gl = granLevel * (1.0 - 0.85 * lean);
          if (gl > 0.04) {
            float gran = 0.0;
            for (int k = 0; k < 4; k++) {
              float fk = float(k);
              float gAng = seed * 2.7 + fk * 1.5708 + u_time * 0.05 * (fk + 1.0);
              float gRad = 0.32 + 0.16 * mod(fk, 2.0);
              vec2 gp = vec2(cos(gAng), sin(gAng)) * gRad + 0.05 * sin(q.yx * 3.0 + fk);
              float gVis = smoothstep(fk * 0.22, fk * 0.22 + 0.12, gl);
              vec2 gd = q - gp;
              gran += exp(-dot(gd, gd) * 46.0) * gVis;
            }
            body += mix(boneCol, coreCol, 0.25) * min(gran, 1.0) * 0.16 * (1.0 - 0.4 * lean);
          }

          // Ribosome haze: fine low-contrast stipple (static seed grid that
          // travels with the cell; never flickers, never bright dots).
          float ribo = clamp(md.y, 0.0, 1.0) * (1.0 - 0.55 * lean);
          vec2 rq = q * 8.5 + seed * vec2(13.1, 7.7);
          vec2 rc = floor(rq);
          vec2 rf = fract(rq) - 0.5;
          float rdot = smoothstep(0.28, 0.08, length(rf)) * step(0.74, hash12(rc + seed * 17.0));
          body += coreCol * rdot * 0.06 * (0.4 + 0.6 * ribo);

          // Lean dims the body slightly (nucleoid condenses, granules drain,
          // haze thins; speed is handled by the simulation).
          body *= 1.0 - 0.12 * lean;

          body += mix(midCol, coreCol, 0.45) * membrane * (0.14 + 0.20 * md.y + 0.22 * pointerGlow);

          // Dividing and fusing cells pick up a faint clay furrow line.
          float eventPhase = step(2.5, md.w);
          body += clayCol * membrane * 0.10 * eventPhase;

          col += (haloCol * 0.55 + mix(rimCol, midCol, 0.4) * 0.08 * md.y) * halo * alpha;
          col += (mix(midCol, coreCol, 0.5) + clayCol * 0.25 * eventPhase) * membrane * alpha * (0.08 + 0.08 * md.y);
          col = mix(col, body * (0.86 + 0.22 * md.y), fill);
        }
      }
    }
  }

  // Pointer-follow light pool and velocity-wake streak.
  col += mix(rimCol, midCol, 0.55) * pointerGlow * 0.24;
  vec2 wp = p - vec2((u_pointer.x - u_wake.x * 0.085) * aspect, u_pointer.y - u_wake.y * 0.085);
  float wdist = length(wp);
  col += midCol * u_wake.z * 0.10 * exp(-wdist * wdist * 9.0);

  // Route energy: gentle wash.
  float routeWash = 0.05 + 0.03 * sin(u_time * 2.3 + uv.y * 6.0 + uv.x * 2.0);
  col += mix(rimCol, midCol, 0.55) * u_global.y * routeWash;

  // Click ripple around the fed position.
  float age = u_pulse.z;
  float rd = length(p - vec2(u_pulse.x * aspect, u_pulse.y));
  float ringR = 0.035 + age * 0.26;
  float ringD = (rd - ringR) / 0.045;
  float ring = exp(-ringD * ringD) * exp(-age * 2.4) * u_global.w;
  float pop = exp(-rd * rd * 26.0) * exp(-age * 5.0) * u_global.w;
  col += mix(midCol, coreCol, 0.45) * ring * 0.30 + clayCol * ring * 0.12 + mix(clayCol, coreCol, 0.35) * pop * 0.14;

  // Scroll velocity drift.
  col += midCol * 0.045 * u_scroll.x * (uv.y - 0.5);

  // Idle quiet and entrance bloom.
  col *= 1.0 - 0.12 * u_global.z;
  col *= mix(0.42, 1.0, u_global.x);

  // Soft-knee highlight cap keeps page text contrast controlled.
  float m = max(col.r, max(col.g, col.b));
  float over = max(m - 0.17, 0.0);
  col *= (m - over * 0.55) / max(m, 0.0001);

  // Subtle animated grain + dither (deterministic for a given u_time).
  float grain = hash12(floor(gl_FragCoord.xy) + floor(mod(u_time, 3600.0) * 9.0) * vec2(17.0, 31.0));
  col += (grain - 0.5) * 0.009;
  col = max(col, vec3(0.0));

  gl_FragColor = vec4(col, 1.0);
}
`;

/* ------------------------------------------------------------------------- */
/* Seeded configuration                                                      */
/* ------------------------------------------------------------------------- */

const MAX_UNIFORM_CELLS = 20;
/** u_food slots: 6 ambient motes + 2 click pellets. */
const MAX_FOOD_SLOTS = 8;

const DPR_CAP = 1.35;
const FRAME_BUDGET_MS = 1000 / 45;
const IDLE_POINTER = { x: 0.62, y: 0.34 };

/** Entrance bloom length in seconds of colony simulation time. */
const WAKE_SECONDS = 1.6;
/**
 * Shader time (seconds) used for every still/poster frame (reduced motion,
 * paused-before-composition, poster snapshots): the composition is fully
 * settled, with no entrance wake and no transient bloom. Distinct from the
 * colony's sim time, which is preserved while paused.
 */
const POSTER_TIME_SECONDS = 40;
/**
 * Idle delay before a resized still/poster frame is regenerated. Resize
 * bursts (reduced-motion or paused-before-composition window drags) stretch
 * the cached poster immediately and re-run the deterministic poster replay
 * once the resize has been idle for this long; the initial attach frame is
 * always built synchronously in presentPoster().
 */
const POSTER_RESIZE_DEBOUNCE_MS = 160;
/**
 * Low-frequency info refresh while the live loop runs (simTime/cell energies
 * for QA); accepted feeds, cheap count changes (population, food, meals,
 * lean), pause, seek and context changes are published immediately instead
 * of waiting for this cadence.
 */
const INFO_REFRESH_MS = 250;

/**
 * Uniform capacity the shader needs, in vec4-equivalents: u_res, u_time,
 * u_cellCount, u_pointer, u_global, u_pulse, u_wake, u_scroll (8) plus five
 * per-cell arrays (lobeA, lobeB, meta, orgA, orgB) of MAX_UNIFORM_CELLS vec4
 * each (100) plus the u_food array of MAX_FOOD_SLOTS vec4 (8). If the device's
 * MAX_FRAGMENT_UNIFORM_VECTORS is smaller than this (116) the field refuses
 * the shader and the CSS fallback stays visible.
 */
const REQUIRED_UNIFORM_VECTORS =
  8 + MAX_UNIFORM_CELLS * 5 + MAX_FOOD_SLOTS;

/** Click-feed throttle (the feed amount itself is the colony's CLICK_FEED). */
const FEED_THROTTLE_MS = 140;
const PULSE_DURATION = 1.8;

/** Largest frame delta accepted into the sim accumulator (no long catch-up). */
const MAX_FRAME_DT_MS = 66;

/** Pointer press/release distance (px) above which a click counts as a drag. */
const DRAG_CANCEL_PX = 8;

/** Targets that must keep their normal click behaviour (never fed). */
const INTERACTIVE_SELECTOR = [
  'a',
  'button',
  'input',
  'textarea',
  'select',
  'label',
  'summary',
  '[role="button"]',
  '[role="link"]',
  '[role="tab"]',
  '[contenteditable="true"]',
  '[contenteditable=""]'
].join(', ');

/** Site chrome around the ambient area that never feeds the colony. */
const NAV_CHROME_SELECTOR = '.rail, .mnav, .mbar';

/* Live dynamics tuning (seconds unless noted). */
const POINTER_LIGHT_TAU = 0.12;
const POINTER_IN_TAU = 0.14;
const POINTER_OUT_TAU = 0.55;
const WAKE_ACTIVE_MS = 70;
const WAKE_ATTACK_TAU = 0.085;
const WAKE_RELEASE_TAU = 0.85;
/** Pointer speed in viewport-heights/second that saturates the wake. */
const WAKE_SPEED_REF = 1.6;
const ROUTE_DECAY_TAU = 0.62;
const IDLE_AFTER_MS = 24000;
const IDLE_IN_TAU = 2.4;
const IDLE_OUT_TAU = 1.2;
const SCROLL_VIEW_TAU = 0.1;
const SCROLL_RELEASE_TAU = 0.18;
const SCROLL_POS_TAU = 0.22;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));
const clamp01 = (value: number): number => clamp(value, 0, 1);
const pad2 = (value: number): string => String(value).padStart(2, '0');
const smoothstep01 = (value: number): number => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};
const round3 = (value: number): number => Math.round(value * 1000) / 1000;
const round4 = (value: number): number => Math.round(value * 10000) / 10000;

function makeNonce(): string {
  try {
    const bytes = new Uint32Array(2);
    crypto.getRandomValues(bytes);
    return `${bytes[0].toString(16)}${bytes[1].toString(16)}`;
  } catch {
    return `${Math.floor(Math.random() * 0xffffffff).toString(16)}${Math.floor(
      Math.random() * 0xffffffff
    ).toString(16)}`;
  }
}

interface FieldConfig {
  seed: number;
  clusters: number;
  source: 'live' | 'query';
}

function localHourStamp(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(
    now.getDate()
  )}T${pad2(now.getHours())}`;
}

/**
 * Resolve the seeded cell count + seed. See the file header for the exact
 * rule; review overrides are read from the URL query and never persisted.
 */
function resolveFieldConfig(): FieldConfig {
  if (typeof window === 'undefined') {
    return { seed: 2, clusters: 3, source: 'live' };
  }

  let nonce = '';
  try {
    nonce = window.sessionStorage.getItem(VISIT_NONCE_KEY) ?? '';
    if (!nonce) {
      nonce = makeNonce();
      window.sessionStorage.setItem(VISIT_NONCE_KEY, nonce);
    }
  } catch {
    if (!nonce) {
      nonce = makeNonce();
    }
  }

  let params: URLSearchParams;
  try {
    params = new URLSearchParams(window.location.search);
  } catch {
    params = new URLSearchParams('');
  }

  const rawHour = params.get('motionHour');
  const rawSeed = params.get(SEED_QUERY_KEY);
  const rawCount = params.get(COUNT_QUERY_KEY);
  // `rawHour` is the review-only `?motionHour=0..23` override: the colony uses
  // it for the live COUNT derivation only (live seed keeps the real stamp;
  // seed-only URLs stay independent of it).
  const configParams: ColonyConfigParams = {
    nonce,
    stamp: localHourStamp(),
    rawSeed,
    rawCount,
    rawHour
  };
  const resolved = resolveColonyConfig(configParams);
  return {
    seed: resolved.seed,
    clusters: clamp(resolved.count, MIN_CELLS, MAX_CELLS),
    source: resolved.source
  };
}

/* ------------------------------------------------------------------------- */
/* Inputs                                                                    */
/* ------------------------------------------------------------------------- */

interface FieldInputs {
  lightX: number;
  lightY: number;
  bodyX: number;
  bodyY: number;
  ptrStrength: number;
  wake: number;
  click: number;
  route: number;
  scrollVel: number;
  scrollPos: number;
  quiet: number;
  dirX: number;
  dirY: number;
  pulseX: number;
  pulseY: number;
  pulseAge: number;
}

function neutralInputs(): FieldInputs {
  return {
    lightX: IDLE_POINTER.x,
    lightY: IDLE_POINTER.y,
    bodyX: IDLE_POINTER.x,
    bodyY: IDLE_POINTER.y,
    ptrStrength: 0,
    wake: 0,
    click: 0,
    route: 0,
    scrollVel: 0,
    scrollPos: 0,
    quiet: 0,
    dirX: 0,
    dirY: 1,
    pulseX: IDLE_POINTER.x,
    pulseY: IDLE_POINTER.y,
    pulseAge: 0
  };
}

interface UniformLocations {
  resolution: WebGLUniformLocation | null;
  time: WebGLUniformLocation | null;
  cellCount: WebGLUniformLocation | null;
  pointer: WebGLUniformLocation | null;
  global: WebGLUniformLocation | null;
  pulse: WebGLUniformLocation | null;
  wake: WebGLUniformLocation | null;
  scroll: WebGLUniformLocation | null;
  lobeA: WebGLUniformLocation | null;
  lobeB: WebGLUniformLocation | null;
  meta: WebGLUniformLocation | null;
  orgA: WebGLUniformLocation | null;
  orgB: WebGLUniformLocation | null;
  food: WebGLUniformLocation | null;
}

const EMPTY_UNIFORMS: UniformLocations = {
  resolution: null,
  time: null,
  cellCount: null,
  pointer: null,
  global: null,
  pulse: null,
  wake: null,
  scroll: null,
  lobeA: null,
  lobeB: null,
  meta: null,
  orgA: null,
  orgB: null,
  food: null
};

const PHASE_CODE: Readonly<Record<CellPhase, number>> = {
  roam: 0,
  grow: 1,
  primed: 2,
  divide: 3,
  fuse: 4
};

/**
 * Field-side views of the additive cell-realism payload (food motes and
 * per-cell organelles). Kept structural and optional so the renderer compiles
 * against an older colony module and degrades to "no food / no organelles"
 * until the delivery supplies them.
 */
interface FoodView {
  id: number;
  kind: 'ambient' | 'click';
  /** Viewport uv centre (y up). */
  x: number;
  y: number;
  /** Height-normalised radius (p-space radius equals r). */
  r: number;
  /** Seconds since spawn. */
  age: number;
  /** Lifetime in seconds. */
  ttl: number;
}

interface OrganelleView {
  lean: number;
  nucleoid: { split: number; mix: number; axis: number; condense: number };
  vacuole: {
    x: number;
    y: number;
    r: number;
    fill: number;
    pulse: number;
  } | null;
  granules: number;
  ribosome: number;
}

type CellView = CellRenderState & { organelles?: OrganelleView | null };

interface ColonyInfoExtrasView {
  foods?: ReadonlyArray<{
    id: number;
    kind: 'ambient' | 'click';
    x: number;
    y: number;
    r: number;
    age: number;
    ttl?: number;
    claimed?: number | null;
  }>;
  meals?: ReadonlyArray<{
    cellId: number;
    foodId: number;
    stage: PetrolFieldMealInfo['stage'];
    progress: number;
    time?: number;
    duration?: number;
  }>;
  leanCount?: number;
}

interface ColonyExtrasView {
  foodSnapshot?: (alpha?: number) => FoodView[];
  posterFoodSnapshot?: () => FoodView[];
  /**
   * Atomic composed poster frame (cells + decorative foods replayed together);
   * preferred over separate posterSnapshot()/posterFoodSnapshot() calls.
   */
  posterFrame?: () => { cells?: ReadonlyArray<CellRenderState>; foods?: ReadonlyArray<FoodView> };
  /** Cheap revision counter bumped whenever the sim state changes materially. */
  changeVersion?: number;
  /** Cheap counts (no per-cell payload allocation). */
  population?: number;
  foodCount?: number;
  mealCount?: number;
  leanCount?: number;
}

/* ------------------------------------------------------------------------- */
/* Field                                                                     */
/* ------------------------------------------------------------------------- */

export class PetrolField {
  private readonly config: FieldConfig;
  private readonly reducedMotion: MediaQueryList | null;

  private gl: WebGLRenderingContext | null;
  private program: WebGLProgram | null = null;
  private buffer: WebGLBuffer | null = null;
  private positionLocation = -1;
  private uniforms: UniformLocations = { ...EMPTY_UNIFORMS };

  private colony: CellColony | null = null;

  private available = false;
  private paused = false;
  private contextLost = false;
  private reviewControlled = false;
  private destroyed = false;
  private running = false;
  private rafId = 0;

  /** Host geometry, cached on resize/scroll (never read per pointermove). */
  private hostLeft = 0;
  private hostTop = 0;
  private hostWidth = 1;
  private hostHeight = 1;
  private aspect = 1;

  private scrollEl: HTMLElement | null = null;
  private scrollTopPx = 0;
  private scrollLastPx = 0;
  private scrollViewport = 1;
  private scrollReset = false;
  private resizeObserver: ResizeObserver | null = null;

  /** Fixed-step accumulator and simulated clock (ms). */
  private readonly stepMs = 1000 / SIM_HZ;
  private accMs = 0;
  private simTimeMs = 0;
  private lastFrame = 0;
  /** True once a composed (post-wake) frame has been presented. */
  private composedFramePresented = false;
  /** Last published colony summary, used to detect event start/completion. */
  private publishedPopulation = -1;
  private publishedEvent: CellEventKind = 'none';
  private publishedEventPhase: ColonyInfo['eventPhase'] = 'none';
  private publishedLogLength = -1;
  private publishedFeedCount = -1;
  private publishedFoodCount = -1;
  private publishedMealCount = -1;
  private publishedLeanCount = -1;
  /** Last observed sim changeVersion (cheap publish trigger; -1 = unknown). */
  private publishedVersion = -1;
  /** Timestamp of the last publishInfo() call (low-frequency refresh). */
  private lastInfoPublishAt = 0;

  /** Last presented frame parameters (for pause/resize re-presentation). */
  private lastTimeSec = 0;
  private lastBloom = 1;
  /** Cached poster frame for one aspect (avoids re-simulating on resize). */
  private posterCache: {
    aspect: number;
    cells: readonly CellRenderState[];
    foods: readonly FoodView[];
  } | null = null;
  /** Pending deferred poster regeneration scheduled by a resize burst. */
  private posterTimer: number | null = null;

  /** Live pointer/wake/route/scroll/idle dynamics. */
  private readonly inputs: FieldInputs = neutralInputs();
  private readonly target = { x: IDLE_POINTER.x, y: IDLE_POINTER.y };
  private readonly liveLight = { x: IDLE_POINTER.x, y: IDLE_POINTER.y };
  private lastPointerX = IDLE_POINTER.x;
  private lastPointerY = IDLE_POINTER.y;
  private readonly wakeDirTarget = { x: 0, y: 1 };
  private readonly wakeDirCur = { x: 0, y: 1 };
  private wakeTarget = 0;
  private wake = 0;
  private pointerInside = false;
  private pointerStrength = 0;
  private lastMoveAt = 0;
  private lastActivityAt = 0;
  private lastFeedAt = Number.NEGATIVE_INFINITY;
  private idle = 0;
  /** Last primary press position, used to tell clicks from drags. */
  private pressX = 0;
  private pressY = 0;
  private pressValid = false;

  /** Last published colony state, for event start/completion republication. */

  /** Review-only perf ring buffer (last 300 frames; see window.petrolFieldPerf). */
  private readonly perfSim = new Float32Array(PERF_RING_SIZE);
  private readonly perfRender = new Float32Array(PERF_RING_SIZE);
  private readonly perfFrame = new Float32Array(PERF_RING_SIZE);
  private perfCount = 0;
  private perfIndex = 0;
  private readonly perfHandle: PetrolFieldPerfHandle = {
    reset: () => {
      this.perfCount = 0;
      this.perfIndex = 0;
    },
    snapshot: () => this.perfSnapshot()
  };

  /** Scratch uniform blocks (MAX_UNIFORM_CELLS cells x vec4). */
  private readonly lobeABlock = new Float32Array(MAX_UNIFORM_CELLS * 4);
  private readonly lobeBBlock = new Float32Array(MAX_UNIFORM_CELLS * 4);
  private readonly metaBlock = new Float32Array(MAX_UNIFORM_CELLS * 4);
  private readonly orgABlock = new Float32Array(MAX_UNIFORM_CELLS * 4);
  private readonly orgBBlock = new Float32Array(MAX_UNIFORM_CELLS * 4);
  private readonly foodBlock = new Float32Array(MAX_FOOD_SLOTS * 4);

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: HTMLElement
  ) {
    this.config = resolveFieldConfig();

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
    this.initGlResources();

    this.reducedMotion =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
  }

  /**
   * Build (and, after a restored context, rebuild) the GL program, the
   * full-screen triangle buffer and the uniform locations. Returns false when
   * WebGL is unavailable or the shader fails to compile/link.
   */
  private initGlResources(): boolean {
    const gl = this.gl;
    if (!gl) {
      return false;
    }

    // The shader uses REQUIRED_UNIFORM_VECTORS vec4 slots; refuse to compile
    // and let the CSS fallback stay visible when the device reports fewer.
    const maxVectors = gl.getParameter(
      gl.MAX_FRAGMENT_UNIFORM_VECTORS
    ) as number | null;
    if (
      typeof maxVectors !== 'number' ||
      !Number.isFinite(maxVectors) ||
      maxVectors < REQUIRED_UNIFORM_VECTORS
    ) {
      return false;
    }

    this.program = this.buildProgram(gl, FRAGMENT_SOURCE);
    this.buffer = gl.createBuffer();
    this.positionLocation = this.program
      ? gl.getAttribLocation(this.program, 'a_position')
      : -1;
    const program = this.program;
    this.uniforms = {
      resolution: program ? gl.getUniformLocation(program, 'u_res') : null,
      time: program ? gl.getUniformLocation(program, 'u_time') : null,
      cellCount: program ? gl.getUniformLocation(program, 'u_cellCount') : null,
      pointer: program ? gl.getUniformLocation(program, 'u_pointer') : null,
      global: program ? gl.getUniformLocation(program, 'u_global') : null,
      pulse: program ? gl.getUniformLocation(program, 'u_pulse') : null,
      wake: program ? gl.getUniformLocation(program, 'u_wake') : null,
      scroll: program ? gl.getUniformLocation(program, 'u_scroll') : null,
      lobeA: program ? gl.getUniformLocation(program, 'u_lobeA[0]') : null,
      lobeB: program ? gl.getUniformLocation(program, 'u_lobeB[0]') : null,
      meta: program ? gl.getUniformLocation(program, 'u_meta[0]') : null,
      orgA: program ? gl.getUniformLocation(program, 'u_orgA[0]') : null,
      orgB: program ? gl.getUniformLocation(program, 'u_orgB[0]') : null,
      food: program ? gl.getUniformLocation(program, 'u_food[0]') : null
    };

    if (!this.program || !this.buffer) {
      return false;
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW
    );
    return true;
  }

  /**
   * Create the field if this browser can render it. Returns null when WebGL is
   * missing or the shader fails; the frame's CSS fallback then remains visible.
   */
  static create(
    canvas: HTMLCanvasElement,
    host: HTMLElement
  ): PetrolField | null {
    const field = new PetrolField(canvas, host);
    return field.attach() ? field : null;
  }

  /**
   * Stop or resume the autonomous loop while keeping the last frame. Pausing
   * while the live colony is still pre-wake - e.g. a persisted pause applied
   * right after creation - presents the colony's composed poster frame
   * instead of the dim pre-wake state. Resuming from that state first
   * advances the live colony deterministically to the composed time and draws
   * that frame immediately; a live colony that already passed the wake keeps
   * its simulated clock and continues from where it stood.
   */
  setPaused(paused: boolean): void {
    if (this.destroyed) {
      return;
    }
    const next = paused === true;
    if (next === this.paused) {
      return;
    }

    this.paused = next;

    if (next) {
      this.stop();
      if (
        !this.prefersReducedMotion() &&
        !this.contextLost &&
        this.program &&
        this.buffer &&
        this.colony &&
        !this.reviewControlled &&
        !this.liveIsComposed()
      ) {
        this.presentPoster();
      }
    } else if (
      !this.prefersReducedMotion() &&
      !this.reviewControlled &&
      !this.contextLost &&
      this.program &&
      this.buffer &&
      this.colony &&
      !document.hidden
    ) {
      this.ensureLiveComposed();
      this.drawLiveSnapshot();
      this.lastFrame = performance.now();
      this.start();
    }

    this.publishInfo();
    this.dispatchFieldState();
  }

  /** Whether the user has paused the autonomous field. */
  isPaused(): boolean {
    return this.paused;
  }

  /**
   * Add a decaying navigation energy wash without resetting the colony clock.
   * Ignored while paused, reduced-motion, hidden, context-lost or
   * review-controlled.
   */
  routePulse(): void {
    if (
      this.destroyed ||
      this.prefersReducedMotion() ||
      this.paused ||
      this.contextLost ||
      this.reviewControlled ||
      document.hidden
    ) {
      return;
    }
    this.inputs.route = 1;
    this.noteActivity();
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.available = false;
    this.stop();
    this.unregisterReviewHook();
    this.reviewControlled = false;
    this.pressValid = false;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.host.removeEventListener('pointermove', this.onPointerMove);
    this.host.removeEventListener('pointerleave', this.onPointerLeave);
    this.host.removeEventListener('pointerdown', this.onPointerDown);
    this.host.removeEventListener('click', this.onClick);
    this.host.removeEventListener('scroll', this.onScroll, true);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.reducedMotion?.removeEventListener('change', this.onReducedMotionChange);
    this.host.classList.remove('has-field');
    this.cancelPosterRefresh();
    this.posterCache = null;
    this.colony = null;
    this.clearInfo();
    if (
      typeof window !== 'undefined' &&
      window.petrolFieldPerf === this.perfHandle
    ) {
      delete window.petrolFieldPerf;
    }
    // Notify listeners (window/document) that the field is gone; the info
    // object has been removed first, so treat missing info as unavailable.
    this.dispatchFieldState();

    if (this.gl) {
      if (this.buffer) this.gl.deleteBuffer(this.buffer);
      if (this.program) this.gl.deleteProgram(this.program);
    }
    this.buffer = null;
    this.program = null;
    this.positionLocation = -1;
    this.uniforms = { ...EMPTY_UNIFORMS };
  }

  private attach(): boolean {
    const gl = this.gl;
    if (!gl || !this.program || !this.buffer) {
      return false;
    }

    this.scrollEl = this.host.querySelector<HTMLElement>('.view');
    this.scrollTopPx = this.scrollEl?.scrollTop ?? 0;
    this.scrollLastPx = this.scrollTopPx;

    this.host.addEventListener('pointermove', this.onPointerMove, {
      passive: true
    });
    this.host.addEventListener('pointerleave', this.onPointerLeave);
    this.host.addEventListener('pointerdown', this.onPointerDown, {
      passive: true
    });
    this.host.addEventListener('click', this.onClick);
    // `scroll` does not bubble, so listen in the capture phase on the host.
    this.host.addEventListener('scroll', this.onScroll, {
      passive: true,
      capture: true
    });
    this.canvas.addEventListener('webglcontextlost', this.onContextLost);
    this.canvas.addEventListener('webglcontextrestored', this.onContextRestored);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.reducedMotion?.addEventListener('change', this.onReducedMotionChange);

    if (typeof ResizeObserver === 'function') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.host);
    }

    this.measureHost();
    this.createColony();

    const now = performance.now();
    this.lastFrame = now;
    this.lastMoveAt = now;
    this.lastActivityAt = now;
    this.resetDynamics();

    this.available = true;
    this.host.classList.add('has-field');
    this.perfCount = 0;
    this.perfIndex = 0;

    if (this.prefersReducedMotion()) {
      this.presentPoster();
    } else {
      this.drawLiveSnapshot();
      if (!document.hidden) {
        this.start();
      }
    }

    this.registerReviewHook();
    this.publishInfo();
    this.dispatchFieldState();

    return true;
  }

  private buildProgram(
    gl: WebGLRenderingContext,
    source: string
  ): WebGLProgram | null {
    const vertex = this.compile(gl, gl.VERTEX_SHADER, VERTEX_SOURCE);
    const fragment = this.compile(gl, gl.FRAGMENT_SHADER, source);
    if (!vertex || !fragment) {
      if (vertex) gl.deleteShader(vertex);
      if (fragment) gl.deleteShader(fragment);
      return null;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
      return null;
    }

    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn(
        '[petrol-field] shader link failed:',
        gl.getProgramInfoLog(program)
      );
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
      console.warn(
        '[petrol-field] shader compile failed:',
        gl.getShaderInfoLog(shader)
      );
      gl.deleteShader(shader);
      return null;
    }

    return shader;
  }

  /* -------------------------- colony lifecycle -------------------------- */

  private createColony(): void {
    // Always build the live colony (never the reduced true->poster state):
    // reduced motion presents the poster via posterSnapshot() while keeping
    // this colony's state paused, so flipping the preference back resumes it.
    this.colony = new CellColony({
      seed: this.config.seed,
      count: this.config.clusters,
      aspect: this.aspect,
      reduced: false
    });
    this.cancelPosterRefresh();
    this.posterCache = null;
    this.accMs = 0;
    this.simTimeMs = 0;
    this.composedFramePresented = false;
  }

  /** Fixed-step accumulator; capped dt keeps large stalls bounded. */
  private advanceSim(dtMs: number): void {
    const colony = this.colony;
    if (!colony) {
      return;
    }
    this.accMs += clamp(dtMs, 0, MAX_FRAME_DT_MS);
    let steps = 0;
    while (this.accMs >= this.stepMs && steps < 8) {
      colony.step(this.colonyInput());
      this.simTimeMs += this.stepMs;
      this.accMs -= this.stepMs;
      steps += 1;
    }
    if (this.accMs > this.stepMs) {
      this.accMs = this.stepMs;
    }
  }

  private colonyInput(): ColonyInput {
    const i = this.inputs;
    return {
      pointer: [i.lightX, i.lightY],
      pointerStrength: i.ptrStrength
    };
  }

  /* ----------------------------- rendering ----------------------------- */

  /**
   * Measure the host once (resize/scroll only) and sync the drawing buffer,
   * cached rect and colony aspect.
   */
  private measureHost(): void {
    if (this.destroyed || this.contextLost || !this.gl) {
      return;
    }
    const rect = this.host.getBoundingClientRect();
    this.hostLeft = rect.left;
    this.hostTop = rect.top;
    this.hostWidth = Math.max(1, rect.width);
    this.hostHeight = Math.max(1, rect.height);
    if (this.scrollEl) {
      this.scrollViewport = Math.max(1, this.scrollEl.clientHeight);
    }

    const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.gl.viewport(0, 0, width, height);

    const aspect = rect.width / Math.max(1, rect.height);
    if (Math.abs(aspect - this.aspect) > 1e-4) {
      this.aspect = aspect;
      this.colony?.setAspect(aspect);
    }
  }

  /** Lightweight rect refresh for scroll (no canvas resize). */
  private refreshRect(): void {
    if (this.destroyed || this.contextLost) {
      return;
    }
    const rect = this.host.getBoundingClientRect();
    this.hostLeft = rect.left;
    this.hostTop = rect.top;
    this.hostWidth = Math.max(1, rect.width);
    this.hostHeight = Math.max(1, rect.height);
  }

  private resize(): void {
    if (this.destroyed || this.contextLost || !this.gl) {
      return;
    }
    this.measureHost();
    if (!this.program || !this.buffer || !this.colony) {
      return;
    }
    // A width/height assignment clears the drawing buffer; redraw the current
    // presentation immediately rather than waiting for the next rAF.
    if (this.prefersReducedMotion()) {
      // Stretch the cached poster while a resize gesture is in flight and
      // regenerate it once the resize has been idle (no per-step replay).
      this.presentPoster('deferred');
    } else if (this.reviewControlled) {
      this.presentReviewFrame();
    } else if (this.paused && !this.liveIsComposed()) {
      this.presentPoster('deferred');
    } else {
      this.drawLiveSnapshot();
    }
  }

  private bloomAt(timeSec: number): number {
    return smoothstep01(timeSec / WAKE_SECONDS);
  }

  /** Whether the live colony's presentation clock has passed the wake. */
  private liveIsComposed(): boolean {
    return (this.simTimeMs + this.accMs) / 1000 >= WAKE_SECONDS;
  }

  /**
   * Bring a still-pre-wake live colony deterministically to the composed
   * time (neutral-history replay to the end of the wake). Used whenever the
   * live field replaces a poster presentation (resume from pause,
   * reduced-motion off, visible tab) so the return never flashes the dark
   * pre-wake frame or replays the entrance.
   */
  private ensureLiveComposed(): void {
    if (this.liveIsComposed()) {
      return;
    }
    const colony = this.colony;
    if (!colony) {
      return;
    }
    const wakeMs = WAKE_SECONDS * 1000;
    colony.seekTo(wakeMs);
    this.simTimeMs = wakeMs;
    this.accMs = 0;
  }

  private presentReviewFrame(): void {
    if (!this.colony) {
      return;
    }
    // seekTo() leaves prev === cur, so snapshot(1) is the exact sought state.
    const cells = this.colony.snapshot(1);
    const timeSec = this.lastTimeSec;
    const bloom = this.bloomAt(timeSec);
    this.lastBloom = bloom;
    this.drawCells(cells, timeSec, bloom, this.liveFoods(1));
  }

  /** Active food motes at the presentation alpha (empty before the API lands). */
  private liveFoods(alpha: number): readonly FoodView[] {
    const colony = this.colony as (CellColony & ColonyExtrasView) | null;
    if (!colony || typeof colony.foodSnapshot !== 'function') {
      return [];
    }
    const foods = colony.foodSnapshot(alpha);
    return Array.isArray(foods) ? foods : [];
  }

  /** Decorative poster food motes (1-2 ambient crumbs, deterministic). */
  private posterFoods(): readonly FoodView[] {
    const colony = this.colony as (CellColony & ColonyExtrasView) | null;
    if (!colony || typeof colony.posterFoodSnapshot !== 'function') {
      return [];
    }
    const foods = colony.posterFoodSnapshot();
    return Array.isArray(foods) ? foods : [];
  }

  private presentPoster(mode: 'now' | 'deferred' = 'now'): void {
    if (
      this.destroyed ||
      this.contextLost ||
      !this.gl ||
      !this.program ||
      !this.buffer ||
      !this.colony
    ) {
      return;
    }
    // Prefer the atomic posterFrame() (cells + decorative foods replayed
    // together by the sim); fall back to the older pair of calls for
    // compatibility with colonies that do not expose it yet.
    const frame = this.posterFrameForAspect(mode);
    if (!frame) {
      return;
    }
    this.lastTimeSec = POSTER_TIME_SECONDS;
    this.lastBloom = 1;
    this.composedFramePresented = true;
    this.drawCells(frame.cells, POSTER_TIME_SECONDS, 1, frame.foods);
  }

  /**
   * Poster frame for the current aspect, cached per aspect. A deferred call
   * on a stale cache keeps showing the cached frame (rescaled by the shader)
   * and schedules one regeneration after the resize goes idle; a 'now' call
   * (initial attach, reduced-motion toggle, pause, context restore, or the
   * idle timer) rebuilds the deterministic poster replay immediately.
   */
  private posterFrameForAspect(mode: 'now' | 'deferred'): {
    cells: readonly CellRenderState[];
    foods: readonly FoodView[];
  } | null {
    const cache = this.posterCache;
    const fresh = cache !== null && Math.abs(cache.aspect - this.aspect) <= 1e-4;
    if (fresh && cache) {
      if (mode === 'now') {
        this.cancelPosterRefresh();
      }
      return cache;
    }
    if (cache && mode === 'deferred') {
      this.schedulePosterRefresh();
      return cache;
    }
    this.cancelPosterRefresh();
    const frame = this.posterFrame();
    this.posterCache = {
      aspect: this.aspect,
      cells: frame.cells,
      foods: frame.foods
    };
    return this.posterCache;
  }

  /** Whether the field is still showing a poster frame that a resize affects. */
  private shouldShowPoster(): boolean {
    if (
      this.destroyed ||
      this.contextLost ||
      this.reviewControlled ||
      this.running ||
      !this.colony
    ) {
      return false;
    }
    return this.prefersReducedMotion() || (this.paused && !this.liveIsComposed());
  }

  private schedulePosterRefresh(): void {
    this.cancelPosterRefresh();
    this.posterTimer = window.setTimeout(() => {
      this.posterTimer = null;
      if (this.shouldShowPoster()) {
        this.presentPoster('now');
      }
    }, POSTER_RESIZE_DEBOUNCE_MS);
  }

  private cancelPosterRefresh(): void {
    if (this.posterTimer !== null) {
      window.clearTimeout(this.posterTimer);
      this.posterTimer = null;
    }
  }

  private posterFrame(): {
    cells: readonly CellRenderState[];
    foods: readonly FoodView[];
  } {
    const colony = this.colony;
    if (!colony) {
      return { cells: [], foods: [] };
    }
    const extras = colony as unknown as ColonyExtrasView;
    if (typeof extras.posterFrame === 'function') {
      const frame = extras.posterFrame();
      return {
        cells: Array.isArray(frame.cells) ? frame.cells : [],
        foods: Array.isArray(frame.foods) ? frame.foods : []
      };
    }
    return { cells: colony.posterSnapshot(), foods: this.posterFoods() };
  }

  private drawLiveSnapshot(): void {
    if (
      this.destroyed ||
      this.contextLost ||
      !this.gl ||
      !this.program ||
      !this.buffer ||
      !this.colony
    ) {
      return;
    }
    const alpha = clamp01(this.accMs / this.stepMs);
    const cells = this.colony.snapshot(alpha);
    const timeSec = (this.simTimeMs + this.accMs) / 1000;
    const bloom = this.bloomAt(timeSec);
    if (timeSec >= WAKE_SECONDS) {
      this.composedFramePresented = true;
    }
    this.lastTimeSec = timeSec;
    this.lastBloom = bloom;
    this.drawCells(cells, timeSec, bloom, this.liveFoods(alpha));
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
    const dtMs = clamp(delta, 0, MAX_FRAME_DT_MS);
    const p0 = this.nowMs();
    this.advance(dtMs / 1000, now);
    this.advanceSim(dtMs);
    // Verification info is not rewritten every frame and the full colony
    // info() payload is not requested every frame either. Per frame the
    // field only reads the sim's allocation-free getters (population,
    // foodCount, mealCount, leanCount, changeVersion); publishInfo() (which
    // calls info()) runs when a cheap count changes, or when the colony
    // revision moved and the 4 Hz refresh is due. (changeVersion advances on
    // every sim step, so on its own it is a "something changed" gate, not a
    // publish-every-step trigger.) Colonies without the cheap getters fall
    // back to the 4 Hz refresh.
    const cheap = (this.colony ?? null) as unknown as ColonyExtrasView | null;
    const hasCheap =
      cheap !== null &&
      typeof cheap.changeVersion === 'number' &&
      typeof cheap.foodCount === 'number' &&
      typeof cheap.mealCount === 'number' &&
      typeof cheap.leanCount === 'number';
    let publish = false;
    if (this.colony) {
      if (hasCheap) {
        const countsChanged =
          cheap!.foodCount !== this.publishedFoodCount ||
          cheap!.mealCount !== this.publishedMealCount ||
          cheap!.leanCount !== this.publishedLeanCount ||
          (typeof cheap!.population === 'number' &&
            cheap!.population !== this.publishedPopulation);
        const versionChanged = cheap!.changeVersion !== this.publishedVersion;
        publish =
          countsChanged ||
          (versionChanged && now - this.lastInfoPublishAt >= INFO_REFRESH_MS);
      } else {
        publish = now - this.lastInfoPublishAt >= INFO_REFRESH_MS;
      }
    }
    if (publish) {
      this.publishInfo();
    }
    const p1 = this.nowMs();
    this.drawLiveSnapshot();
    const p2 = this.nowMs();
    this.recordPerf(p1 - p0, p2 - p1, p2 - p0);
  };

  /** Advance the live input dynamics by dt seconds (dt-corrected). */
  private advance(dt: number, now: number): void {
    const i = this.inputs;

    // Pointer light chases the target; the body follows the light.
    const kLight = 1 - Math.exp(-dt / POINTER_LIGHT_TAU);
    this.liveLight.x += (this.target.x - this.liveLight.x) * kLight;
    this.liveLight.y += (this.target.y - this.liveLight.y) * kLight;
    i.lightX = this.liveLight.x;
    i.lightY = this.liveLight.y;
    i.bodyX = this.liveLight.x;
    i.bodyY = this.liveLight.y;

    const strengthGoal = this.pointerInside ? 1 : 0;
    const kStrength = 1 - Math.exp(
      -dt / (this.pointerInside ? POINTER_IN_TAU : POINTER_OUT_TAU)
    );
    this.pointerStrength += (strengthGoal - this.pointerStrength) * kStrength;
    if (strengthGoal === 0 && this.pointerStrength < 0.001) {
      this.pointerStrength = 0;
    }
    i.ptrStrength = this.pointerStrength;

    // Velocity wake: fast attack, slow release while movement is recent.
    const moving = now - this.lastMoveAt < WAKE_ACTIVE_MS;
    const wakeGoal = moving ? this.wakeTarget : 0;
    const kWake = 1 - Math.exp(
      -dt / (wakeGoal > this.wake ? WAKE_ATTACK_TAU : WAKE_RELEASE_TAU)
    );
    this.wake += (wakeGoal - this.wake) * kWake;
    if (wakeGoal === 0 && this.wake < 0.001) {
      this.wake = 0;
    }
    if (wakeGoal > 0 && this.wake > 0.01) {
      const kDir = 1 - Math.exp(-dt / 0.1);
      let dx =
        this.wakeDirCur.x +
        (this.wakeDirTarget.x - this.wakeDirCur.x) * kDir;
      let dy =
        this.wakeDirCur.y +
        (this.wakeDirTarget.y - this.wakeDirCur.y) * kDir;
      const length = Math.hypot(dx, dy) || 1;
      dx /= length;
      dy /= length;
      this.wakeDirCur.x = dx;
      this.wakeDirCur.y = dy;
    }
    i.wake = this.wake;
    i.dirX = this.wakeDirCur.x;
    i.dirY = this.wakeDirCur.y;

    // Click ripple envelope.
    if (i.click > 0) {
      i.pulseAge += dt;
      if (i.pulseAge >= PULSE_DURATION) {
        i.click = 0;
        i.pulseAge = PULSE_DURATION;
      }
    }

    // Route energy decays smoothly.
    if (i.route > 0) {
      i.route *= Math.exp(-dt / ROUTE_DECAY_TAU);
      if (i.route < 0.001) {
        i.route = 0;
      }
    }

    // Scroll velocity (smoothed, quick release) and position progress.
    const deltaScroll = this.scrollTopPx - this.scrollLastPx;
    this.scrollLastPx = this.scrollTopPx;
    let scrollGoal = 0;
    // Ignore programmatic jumps (e.g. the router resetting scrollTop to 0).
    if (!this.scrollReset && Math.abs(deltaScroll) <= this.scrollViewport * 2) {
      scrollGoal = clamp(
        deltaScroll / this.scrollViewport / dt,
        -1.5,
        1.5
      );
    }
    this.scrollReset = false;
    const kScroll = 1 - Math.exp(
      -dt / (scrollGoal === 0 ? SCROLL_RELEASE_TAU : SCROLL_VIEW_TAU)
    );
    i.scrollVel += (scrollGoal - i.scrollVel) * kScroll;
    if (scrollGoal === 0 && Math.abs(i.scrollVel) < 0.002) {
      i.scrollVel = 0;
    }
    const posGoal = clamp(this.scrollTopPx / this.scrollViewport, 0, 2) - 1;
    const kPos = 1 - Math.exp(-dt / SCROLL_POS_TAU);
    i.scrollPos += (posGoal - i.scrollPos) * kPos;

    // Idle: after IDLE_AFTER_MS without activity, quiet the field slightly.
    const idleGoal = now - this.lastActivityAt > IDLE_AFTER_MS ? 1 : 0;
    const kIdle = 1 - Math.exp(-dt / (idleGoal ? IDLE_IN_TAU : IDLE_OUT_TAU));
    this.idle += (idleGoal - this.idle) * kIdle;
    if (idleGoal === 0 && this.idle < 0.001) {
      this.idle = 0;
    }
    i.quiet = this.idle;
  }

  private drawCells(
    cells: ReadonlyArray<CellRenderState>,
    timeSec: number,
    bloom: number,
    foods: readonly FoodView[]
  ): void {
    const gl = this.gl;
    const program = this.program;
    const buffer = this.buffer;

    if (!gl || !program || !buffer || this.contextLost || this.destroyed) {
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
    if (this.positionLocation >= 0) {
      gl.enableVertexAttribArray(this.positionLocation);
      gl.vertexAttribPointer(this.positionLocation, 2, gl.FLOAT, false, 0, 0);
    }

    const count = Math.min(cells.length, MAX_UNIFORM_CELLS);
    const A = this.lobeABlock;
    const B = this.lobeBBlock;
    const M = this.metaBlock;
    const OA = this.orgABlock;
    const OB = this.orgBBlock;
    for (let i = 0; i < MAX_UNIFORM_CELLS; i += 1) {
      const o = i * 4;
      const cell = i < count ? cells[i] : null;
      if (!cell) {
        A[o] = 0;
        A[o + 1] = 0;
        A[o + 2] = 0;
        A[o + 3] = 0;
        B[o] = 0;
        B[o + 1] = 0;
        B[o + 2] = 0;
        B[o + 3] = 0;
        M[o] = 0;
        M[o + 1] = 0;
        M[o + 2] = 0;
        M[o + 3] = 0;
        OA[o] = 0;
        OA[o + 1] = 0;
        OA[o + 2] = 0;
        OA[o + 3] = 0;
        OB[o] = 0;
        OB[o + 1] = 0;
        OB[o + 2] = 0;
        OB[o + 3] = 0;
        continue;
      }
      A[o] = cell.a.x;
      A[o + 1] = cell.a.y;
      A[o + 2] = Math.max(0, cell.a.r);
      A[o + 3] = clamp01(cell.alpha);
      B[o] = cell.b.x;
      B[o + 1] = cell.b.y;
      B[o + 2] = Math.max(0, cell.b.r);
      M[o] = clamp01(cell.core);
      M[o + 1] = clamp01(cell.glow);
      M[o + 2] = clamp(cell.hue, -1, 1);
      M[o + 3] = PHASE_CODE[cell.phase] ?? 0;

      // Organelles: u_lobeB.w carries lean; orgA = (split, mix, axis,
      // granules); orgB = (vacX, vacY, vacR, vacFill). Inactive cells zero all.
      const org = (cell as CellView).organelles;
      B[o + 3] = org ? clamp01(org.lean) : 0;
      if (org) {
        const nuc = org.nucleoid;
        OA[o] = clamp01(nuc.split);
        OA[o + 1] = clamp01(nuc.mix);
        OA[o + 2] = Number.isFinite(nuc.axis) ? nuc.axis : 0;
        OA[o + 3] = clamp01(org.granules);
        const vac = org.vacuole;
        if (vac && vac.r > 0) {
          OB[o] = Number.isFinite(vac.x) ? vac.x : 0;
          OB[o + 1] = Number.isFinite(vac.y) ? vac.y : 0;
          OB[o + 2] = Math.max(0, vac.r);
          OB[o + 3] = clamp01(vac.fill);
        } else {
          OB[o] = 0;
          OB[o + 1] = 0;
          OB[o + 2] = 0;
          OB[o + 3] = 0;
        }
      } else {
        OA[o] = 0;
        OA[o + 1] = 0;
        OA[o + 2] = 0;
        OA[o + 3] = 0;
        OB[o] = 0;
        OB[o + 1] = 0;
        OB[o + 2] = 0;
        OB[o + 3] = 0;
      }
    }

    // Food motes: xy uv centre, z p-space radius, w signed age/ttl (+ambient,
    // -click). Unused slots are zeroed; the count rides in u_wake.w.
    const foodCount = Math.min(foods.length, MAX_FOOD_SLOTS);
    const F = this.foodBlock;
    for (let j = 0; j < MAX_FOOD_SLOTS; j += 1) {
      const fo = j * 4;
      const food = j < foodCount ? foods[j] : null;
      if (!food) {
        F[fo] = 0;
        F[fo + 1] = 0;
        F[fo + 2] = 0;
        F[fo + 3] = 0;
        continue;
      }
      const ttl =
        Number.isFinite(food.ttl) && food.ttl > 0.001
          ? food.ttl
          : food.kind === 'click'
            ? 12
            : 30;
      const life = clamp01(
        (Number.isFinite(food.age) ? food.age : 0) / ttl
      );
      F[fo] = Number.isFinite(food.x) ? food.x : 0;
      F[fo + 1] = Number.isFinite(food.y) ? food.y : 0;
      F[fo + 2] = Number.isFinite(food.r) ? Math.max(0, food.r) : 0;
      F[fo + 3] = food.kind === 'click' ? -life : life;
    }

    const i = this.inputs;
    const u = this.uniforms;
    gl.uniform2f(u.resolution, width, height);
    gl.uniform1f(u.time, Math.max(0, timeSec));
    gl.uniform1f(u.cellCount, count);
    gl.uniform3f(u.pointer, i.lightX, i.lightY, i.ptrStrength);
    gl.uniform4f(u.global, bloom, i.route, i.quiet, i.click);
    gl.uniform4f(u.pulse, i.pulseX, i.pulseY, i.pulseAge, 0);
    gl.uniform4f(u.wake, i.dirX, i.dirY, i.wake, foodCount);
    gl.uniform4f(u.scroll, i.scrollVel, i.scrollPos, 0, 0);
    gl.uniform4fv(u.lobeA, A);
    gl.uniform4fv(u.lobeB, B);
    gl.uniform4fv(u.meta, M);
    gl.uniform4fv(u.orgA, OA);
    gl.uniform4fv(u.orgB, OB);
    gl.uniform4fv(u.food, F);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private prefersReducedMotion(): boolean {
    return this.reducedMotion?.matches ?? false;
  }

  private noteActivity(now = performance.now()): void {
    this.lastActivityAt = now;
  }

  private start(): void {
    if (
      this.destroyed ||
      this.running ||
      this.reviewControlled ||
      this.paused ||
      this.contextLost ||
      this.prefersReducedMotion() ||
      !this.program ||
      !this.buffer ||
      !this.colony
    ) {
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

  /* ----------------------------- review hook ---------------------------- */

  /**
   * Review-only hook used by the motion-review skill. It takes ownership of
   * time: the live rAF loop is stopped and latched off, all dynamic input
   * state is reset, an optional explicit snapshot is applied, the
   * deterministic colony is replayed to the requested absolute time and that
   * frame is drawn. Repeated calls are pixel-identical. Non-finite times,
   * reduced motion, context loss and destroyed fields are ignored.
   */
  private readonly reviewSeek = (
    timeMs: number,
    input?: MotionReviewInput
  ): void => {
    if (
      !Number.isFinite(timeMs) ||
      this.prefersReducedMotion() ||
      this.contextLost ||
      this.destroyed ||
      !this.gl ||
      !this.program ||
      !this.buffer ||
      !this.colony
    ) {
      return;
    }

    this.reviewControlled = true;
    this.stop();
    this.resetDynamics();
    if (input) {
      this.applyReviewInput(input);
    }
    const t = clamp(timeMs, 0, MAX_SEEK_MS);
    this.measureHost();
    // Neutral-history replay: no pointer/click/route history is fed into the
    // simulation; the optional input snapshot only affects seek-frame visuals.
    const perfNow = (): number =>
      typeof performance !== 'undefined' ? performance.now() : Date.now();
    const t0 = perfNow();
    this.colony.seekTo(t);
    this.simTimeMs = t;
    this.accMs = 0;
    this.lastTimeSec = t / 1000;
    this.lastBloom = this.bloomAt(this.lastTimeSec);
    const t1 = perfNow();
    this.presentReviewFrame();
    const t2 = perfNow();
    this.recordPerf(t1 - t0, t2 - t1, t2 - t0);
    this.publishInfo();
  };

  /**
   * Apply an explicit, deterministic input snapshot (review hook only). Every
   * channel is validated before it reaches the GLSL uniforms: values that are
   * not finite numbers (NaN/Infinity) or tuples that are missing / malformed
   * are skipped, so that channel keeps its neutral reset value. A valid
   * position (pointer / pointerLight / pointerBody) without an explicit
   * pointerStrength defaults the pointer strength to 1.
   */
  private applyReviewInput(input: MotionReviewInput): void {
    const i = this.inputs;
    const finite = (value: unknown): value is number =>
      typeof value === 'number' && Number.isFinite(value);
    const uvPair = (
      value: readonly [number, number] | undefined
    ): [number, number] | null => {
      if (!Array.isArray(value) || value.length < 2) {
        return null;
      }
      const [x, y] = value;
      return finite(x) && finite(y) ? [clamp01(x), clamp01(y)] : null;
    };

    let positioned = false;
    const pointer = uvPair(input.pointer);
    if (pointer) {
      i.lightX = pointer[0];
      i.lightY = pointer[1];
      i.bodyX = pointer[0];
      i.bodyY = pointer[1];
      positioned = true;
    }
    const light = uvPair(input.pointerLight);
    if (light) {
      i.lightX = light[0];
      i.lightY = light[1];
      positioned = true;
    }
    const body = uvPair(input.pointerBody);
    if (body) {
      i.bodyX = body[0];
      i.bodyY = body[1];
      positioned = true;
    }
    if (finite(input.pointerStrength)) {
      i.ptrStrength = clamp01(input.pointerStrength);
    } else if (positioned) {
      // A position supplied without an explicit strength still lights the lobe.
      i.ptrStrength = 1;
    }

    if (Array.isArray(input.wake) && input.wake.length >= 3) {
      const [dx, dy, strength] = input.wake;
      if (finite(dx) && finite(dy) && finite(strength)) {
        const length = Math.hypot(dx, dy);
        if (length > 1e-5) {
          i.dirX = dx / length;
          i.dirY = dy / length;
        } else {
          i.dirX = 0;
          i.dirY = 1;
        }
        i.wake = clamp01(strength);
      }
    }
    if (finite(input.click)) {
      i.click = clamp01(input.click);
      if (i.click > 0) {
        i.pulseX = i.lightX;
        i.pulseY = i.lightY;
        i.pulseAge = 0.35;
      }
    }
    if (finite(input.route)) {
      i.route = clamp01(input.route);
    }
    if (Array.isArray(input.scroll) && input.scroll.length >= 2) {
      const [velocity, position] = input.scroll;
      if (finite(velocity) && finite(position)) {
        i.scrollVel = clamp(velocity, -1.5, 1.5);
        i.scrollPos = clamp(position, -1, 1);
      }
    }
    if (finite(input.quiet)) {
      i.quiet = clamp01(input.quiet);
    }
  }

  private resetDynamics(): void {
    const i = this.inputs;
    const fresh = neutralInputs();
    i.lightX = fresh.lightX;
    i.lightY = fresh.lightY;
    i.bodyX = fresh.bodyX;
    i.bodyY = fresh.bodyY;
    i.ptrStrength = 0;
    i.wake = 0;
    i.click = 0;
    i.route = 0;
    i.scrollVel = 0;
    i.scrollPos = 0;
    i.quiet = 0;
    i.dirX = 0;
    i.dirY = 1;
    i.pulseX = fresh.pulseX;
    i.pulseY = fresh.pulseY;
    i.pulseAge = 0;

    this.target.x = IDLE_POINTER.x;
    this.target.y = IDLE_POINTER.y;
    this.liveLight.x = IDLE_POINTER.x;
    this.liveLight.y = IDLE_POINTER.y;
    this.lastPointerX = IDLE_POINTER.x;
    this.lastPointerY = IDLE_POINTER.y;
    this.wakeDirTarget.x = 0;
    this.wakeDirTarget.y = 1;
    this.wakeDirCur.x = 0;
    this.wakeDirCur.y = 1;
    this.pointerInside = false;
    this.pointerStrength = 0;
    this.wakeTarget = 0;
    this.wake = 0;
    this.idle = 0;
    this.pressValid = false;
    this.scrollVelReset();
    this.lastFeedAt = Number.NEGATIVE_INFINITY;
  }

  private scrollVelReset(): void {
    this.scrollTopPx = this.scrollEl?.scrollTop ?? 0;
    this.scrollLastPx = this.scrollTopPx;
    this.scrollReset = false;
  }

  private registerReviewHook(): void {
    if (
      typeof window === 'undefined' ||
      this.prefersReducedMotion() ||
      this.contextLost ||
      this.destroyed
    ) {
      return;
    }
    window.motionReviewSeek = this.reviewSeek;
    // QA perf ring buffer: present while the motion loop / review hook is active.
    window.petrolFieldPerf = this.perfHandle;
  }

  private unregisterReviewHook(): void {
    if (
      typeof window !== 'undefined' &&
      window.motionReviewSeek === this.reviewSeek
    ) {
      delete window.motionReviewSeek;
    }
  }

  /* --------------------------- verification info ------------------------- */

  private nowMs(): number {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  /** Append one frame's costs to the perf ring buffer (no allocations). */
  private recordPerf(simMs: number, renderMs: number, frameMs: number): void {
    const idx = this.perfIndex;
    this.perfSim[idx] = simMs;
    this.perfRender[idx] = renderMs;
    this.perfFrame[idx] = frameMs;
    this.perfIndex = (idx + 1) % PERF_RING_SIZE;
    if (this.perfCount < PERF_RING_SIZE) {
      this.perfCount += 1;
    }
  }

  private percentile(values: Float32Array, count: number, p: number): number {
    if (count <= 0) {
      return 0;
    }
    const sorted = Array.from(values.subarray(0, count)).sort(
      (a, b) => a - b
    );
    const rank = clamp(Math.ceil((p / 100) * count) - 1, 0, count - 1);
    return round3(sorted[rank]);
  }

  private perfSnapshot(): PetrolFieldPerfSnapshot {
    const count = this.perfCount;
    const stat = (values: Float32Array): PetrolFieldPerfStats => ({
      p50: this.percentile(values, count, 50),
      p95: this.percentile(values, count, 95)
    });
    return {
      frames: count,
      simMs: stat(this.perfSim),
      renderMs: stat(this.perfRender),
      frameMs: stat(this.perfFrame)
    };
  }

  private publishInfo(
    simInfo: ColonyInfo | null = this.colony ? this.colony.info() : null
  ): void {
    const cells: PetrolFieldCellInfo[] = simInfo
      ? simInfo.cells.map((cell) => ({
          id: cell.id,
          phase: cell.phase,
          energy: round4(cell.energy),
          radius: round3(cell.radius)
      }))
      : [];
    const eventLog: PetrolFieldEventLogEntry[] = simInfo
      ? simInfo.eventLog.map((entry) => ({
          t: round3(entry.t),
          type: entry.type,
          from: entry.from,
          to: entry.to
        }))
      : [];
    const feedCount = simInfo ? simInfo.feedCount : 0;
    const simTimeMs = simInfo ? round3(simInfo.simTimeMs) : 0;
    const extras = (simInfo ?? {}) as ColonyInfoExtrasView;
    const foods: PetrolFieldFoodInfo[] = (extras.foods ?? []).map(
      (food) => ({
        id: food.id,
        kind: food.kind,
        x: round4(food.x),
        y: round4(food.y),
        r: round4(food.r),
        age: round3(food.age),
        ttl: round3(
          typeof food.ttl === 'number' && Number.isFinite(food.ttl)
            ? food.ttl
            : food.kind === 'click'
              ? 12
              : 30
        ),
        claimed: food.claimed ?? null
      })
    );
    const meals: PetrolFieldMealInfo[] = (extras.meals ?? []).map((meal) => ({
      cellId: meal.cellId,
      foodId: meal.foodId,
      stage: meal.stage,
      progress: round4(meal.progress),
      time: round3(meal.time ?? 0),
      duration: round3(meal.duration ?? 0)
    }));
    const leanCount = extras.leanCount ?? 0;
    const info: PetrolFieldInfo = {
      seed: this.config.seed,
      clusters: this.config.clusters,
      source: this.config.source,
      paused: this.paused,
      reducedMotion: this.prefersReducedMotion(),
      reviewControlled: this.reviewControlled,
      contextLost: this.contextLost,
      coverage: simInfo ? simInfo.coverage : 0,
      sizes: simInfo ? simInfo.sizes.slice() : [],
      population: simInfo ? simInfo.population : 0,
      cells,
      simTimeMs,
      feedCount,
      event: simInfo ? simInfo.event : 'none',
      eventPhase: simInfo ? simInfo.eventPhase : 'none',
      eventLog,
      foods,
      foodCount: foods.length,
      meals,
      leanCount
    };
    if (typeof window !== 'undefined') {
      window.petrolFieldInfo = info;
    }
    const data = this.canvas.dataset;
    data['fieldSeed'] = String(info.seed);
    data['fieldClusters'] = String(info.clusters);
    data['fieldPaused'] = info.paused ? '1' : '0';
    data['fieldReduced'] = info.reducedMotion ? '1' : '0';
    data['fieldReview'] = info.reviewControlled ? '1' : '0';
    data['fieldContextLost'] = info.contextLost ? '1' : '0';
    data['fieldAvailable'] = this.available ? '1' : '0';
    data['fieldPopulation'] = String(info.population);
    data['fieldSimMs'] = String(round3(info.simTimeMs));
    data['fieldFeedCount'] = String(info.feedCount);
    data['fieldEvent'] = info.event;
    data['fieldEventPhase'] = info.eventPhase;
    data['fieldLog'] = String(info.eventLog.length);
    data['fieldFoodCount'] = String(info.foodCount);
    data['fieldMealCount'] = String(info.meals.length);
    data['fieldLeanCount'] = String(info.leanCount);
    this.publishedPopulation = simInfo ? simInfo.population : -1;
    this.publishedEvent = simInfo ? simInfo.event : 'none';
    this.publishedEventPhase = simInfo ? simInfo.eventPhase : 'none';
    this.publishedLogLength = simInfo ? simInfo.eventLog.length : -1;
    this.publishedFeedCount = simInfo ? simInfo.feedCount : -1;
    this.publishedFoodCount = info.foodCount;
    this.publishedMealCount = info.meals.length;
    this.publishedLeanCount = info.leanCount;
    const extrasView = (this.colony ?? null) as unknown as ColonyExtrasView | null;
    this.publishedVersion =
      typeof extrasView?.changeVersion === 'number' &&
      Number.isFinite(extrasView.changeVersion)
        ? extrasView.changeVersion
        : -1;
    this.lastInfoPublishAt = this.nowMs();
  }

  private clearInfo(): void {
    if (typeof window !== 'undefined') {
      delete window.petrolFieldInfo;
    }
    const data = this.canvas.dataset;
    delete data['fieldSeed'];
    delete data['fieldClusters'];
    delete data['fieldPaused'];
    delete data['fieldReduced'];
    delete data['fieldReview'];
    delete data['fieldContextLost'];
    delete data['fieldAvailable'];
    delete data['fieldPopulation'];
    delete data['fieldSimMs'];
    delete data['fieldFeedCount'];
    delete data['fieldEvent'];
    delete data['fieldEventPhase'];
    delete data['fieldLog'];
    delete data['fieldFoodCount'];
    delete data['fieldMealCount'];
    delete data['fieldLeanCount'];
  }

  /**
   * Notify listeners about an availability change. Dispatched on both
   * `window` and `document` (AppComponent listens on both) so either target
   * sees it; `window.petrolFieldInfo` is already up to date (or removed after
   * destroy). `detail` mirrors the availability-related fields.
   */
  private dispatchFieldState(): void {
    if (typeof window === 'undefined' || typeof CustomEvent !== 'function') {
      return;
    }
    const detail: PetrolFieldStateDetail = {
      contextLost: this.contextLost,
      paused: this.paused,
      reducedMotion: this.prefersReducedMotion(),
      reviewControlled: this.reviewControlled
    };
    const event = new CustomEvent<PetrolFieldStateDetail>(
      PETROL_FIELD_STATE_EVENT,
      { detail }
    );
    window.dispatchEvent(event);
    if (typeof document !== 'undefined') {
      document.dispatchEvent(
        new CustomEvent<PetrolFieldStateDetail>(PETROL_FIELD_STATE_EVENT, {
          detail
        })
      );
    }
  }

  /* ------------------------------- events ------------------------------- */

  /** Update the pointer target from a pointer event using the cached rect. */
  private updatePointerFromEvent(event: PointerEvent): boolean {
    if (this.hostWidth <= 0 || this.hostHeight <= 0) {
      return false;
    }
    this.target.x = clamp01(
      (event.clientX - this.hostLeft) / this.hostWidth
    );
    this.target.y = clamp01(
      1 - (event.clientY - this.hostTop) / this.hostHeight
    );
    return true;
  }

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (this.reviewControlled || this.contextLost) {
      return;
    }
    if (!this.updatePointerFromEvent(event)) {
      return;
    }

    const now = performance.now();
    const dx = this.target.x - this.lastPointerX;
    const dy = this.target.y - this.lastPointerY;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.0004) {
      const dt = Math.max((now - this.lastMoveAt) / 1000, 0.001);
      const aspect = this.hostWidth / this.hostHeight;
      const speedPhu = Math.hypot(dx * aspect, dy) / dt;
      this.wakeDirTarget.x = dx / dist;
      this.wakeDirTarget.y = dy / dist;
      this.wakeTarget = clamp(speedPhu / WAKE_SPEED_REF, 0, 1);
    } else {
      this.wakeTarget = 0;
    }

    this.lastPointerX = this.target.x;
    this.lastPointerY = this.target.y;
    this.lastMoveAt = now;
    this.pointerInside = true;
    this.noteActivity(now);
  };

  private readonly onPointerLeave = (): void => {
    this.pointerInside = false;
    this.wakeTarget = 0;
    this.target.x = IDLE_POINTER.x;
    this.target.y = IDLE_POINTER.y;
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (this.reviewControlled || this.contextLost || this.destroyed) {
      this.pressValid = false;
      return;
    }
    if (event.button !== 0) {
      this.pressValid = false;
      return;
    }
    // Remember where the primary press started; the click handler compares
    // the release position against this to tell clicks from drags.
    this.pressX = event.clientX;
    this.pressY = event.clientY;
    this.pressValid = true;
    const now = performance.now();
    if (!this.updatePointerFromEvent(event)) {
      this.pressValid = false;
      return;
    }
    this.lastPointerX = this.target.x;
    this.lastPointerY = this.target.y;
    this.pointerInside = true;
    this.noteActivity(now);
  };

  /** Client px -> host uv (0..1, y up); null when the host has no area. */
  private uvFromClient(clientX: number, clientY: number): [number, number] | null {
    if (this.hostWidth <= 0 || this.hostHeight <= 0) {
      return null;
    }
    return [
      clamp01((clientX - this.hostLeft) / this.hostWidth),
      clamp01(1 - (clientY - this.hostTop) / this.hostHeight)
    ];
  }

  /**
   * Single feed trigger: a primary-button click on the ambient page area (not
   * a drag). Interactive controls and site chrome keep their own behaviour
   * and never feed the colony; the field never calls preventDefault.
   */
  private readonly onClick = (event: MouseEvent): void => {
    const hadPress = this.pressValid;
    const pressX = this.pressX;
    const pressY = this.pressY;
    this.pressValid = false;
    if (
      this.reviewControlled ||
      this.contextLost ||
      this.destroyed ||
      !hadPress
    ) {
      return;
    }
    if (typeof event.button === 'number' && event.button !== 0) {
      return;
    }
    if (Math.hypot(event.clientX - pressX, event.clientY - pressY) > DRAG_CANCEL_PX) {
      return;
    }
    if (
      this.prefersReducedMotion() ||
      this.paused ||
      (typeof document !== 'undefined' && document.hidden)
    ) {
      return;
    }
    const target = event.target as Element | null;
    if (
      target &&
      typeof target.closest === 'function' &&
      (target.closest(INTERACTIVE_SELECTOR) ||
        target.closest(NAV_CHROME_SELECTOR))
    ) {
      return;
    }
    const colony = this.colony;
    if (!colony) {
      return;
    }
    const uv = this.uvFromClient(event.clientX, event.clientY);
    if (!uv) {
      return;
    }
    const now = performance.now();
    if (now - this.lastFeedAt < FEED_THROTTLE_MS) {
      return;
    }
    const fedId = colony.feed(uv[0], uv[1], CLICK_FEED);
    if (!(typeof fedId === 'number' && fedId >= 0)) {
      return;
    }
    this.lastFeedAt = now;
    const i = this.inputs;
    i.pulseX = uv[0];
    i.pulseY = uv[1];
    i.pulseAge = 0;
    i.click = 1;
    this.noteActivity(now);
    this.publishInfo();
  };

  private readonly onScroll = (event: Event): void => {
    if (this.reviewControlled || this.contextLost) {
      return;
    }
    const el = event.target as HTMLElement | null;
    if (!el || typeof el.scrollTop !== 'number') {
      return;
    }
    if (this.scrollEl && el !== this.scrollEl) {
      return;
    }
    const viewport = Math.max(1, el.clientHeight);
    const top = el.scrollTop;
    // A large programmatic jump (route reset) updates the origin without
    // turning into scroll velocity energy.
    if (Math.abs(top - this.scrollTopPx) > viewport * 2) {
      this.scrollReset = true;
    }
    this.scrollTopPx = top;
    this.scrollViewport = viewport;
    this.refreshRect();
    this.noteActivity();
  };

  private readonly onVisibilityChange = (): void => {
    if (this.prefersReducedMotion() || this.reviewControlled) {
      return;
    }

    if (document.hidden) {
      this.stop();
    } else if (!this.paused) {
      const now = performance.now();
      this.lastFrame = now;
      this.lastActivityAt = now;
      this.lastMoveAt = now;
      // A composed frame has already been shown (poster or live); do not
      // restart from a dark pre-wake frame if the live colony is still young.
      if (this.composedFramePresented) {
        this.ensureLiveComposed();
        this.drawLiveSnapshot();
      }
      this.start();
    }
  };

  private readonly onReducedMotionChange = (): void => {
    if (this.prefersReducedMotion()) {
      this.reviewControlled = false;
      this.unregisterReviewHook();
      this.stop();
      this.accMs = 0;
      this.resetDynamics();
      // The live colony is preserved (paused) while the poster is shown, so
      // flipping the preference back resumes from the same state instead of
      // resetting the life that has already happened.
      if (!this.contextLost && this.program && this.buffer && this.colony) {
        this.presentPoster();
      }
    } else {
      this.reviewControlled = false;
      this.resetDynamics();
      this.accMs = 0;
      const now = performance.now();
      this.lastFrame = now;
      this.lastMoveAt = now;
      this.lastActivityAt = now;
      if (
        !this.contextLost &&
        this.program &&
        this.buffer &&
        this.colony
      ) {
        this.registerReviewHook();
        if (this.paused) {
          // Stay composed while paused: show the preserved live frame when it
          // is already post-wake, otherwise the poster (never a dark frame).
          if (this.liveIsComposed()) {
            this.drawLiveSnapshot();
          } else {
            this.presentPoster();
          }
        } else {
          this.ensureLiveComposed();
          this.drawLiveSnapshot();
        }
        if (!document.hidden && !this.paused) {
          this.start();
        }
      }
    }
    this.publishInfo();
    this.dispatchFieldState();
  };

  private readonly onContextLost = (event: Event): void => {
    event.preventDefault();
    if (this.destroyed) {
      return;
    }
    this.contextLost = true;
    this.available = false;
    // The GL objects are invalid once the context is lost; they are rebuilt
    // in initGlResources() if/when the context is restored.
    this.program = null;
    this.buffer = null;
    this.positionLocation = -1;
    this.uniforms = { ...EMPTY_UNIFORMS };
    this.reviewControlled = false;
    this.pressValid = false;
    this.unregisterReviewHook();
    this.stop();
    this.cancelPosterRefresh();
    this.posterCache = null;
    this.host.classList.remove('has-field');
    this.publishInfo();
    this.dispatchFieldState();
  };

  private readonly onContextRestored = (): void => {
    if (this.destroyed) {
      return;
    }
    this.stop();
    this.unregisterReviewHook();
    this.reviewControlled = false;
    this.contextLost = false;
    // Rebuild the program/buffer/uniform locations on the restored context.
    // If that fails, stay on the CSS fallback with contextLost reported true
    // so the pause control can stay hidden.
    if (!this.initGlResources()) {
      this.contextLost = true;
      this.available = false;
      this.host.classList.remove('has-field');
      this.publishInfo();
      this.dispatchFieldState();
      return;
    }

    this.available = true;
    this.host.classList.add('has-field');
    this.resetDynamics();
    this.measureHost();
    if (!this.colony) {
      this.createColony();
    }
    // Context restore keeps the colony and its sim time; only the frame
    // timing / accumulator is reset so there is no catch-up burst.
    this.accMs = 0;
    const now = performance.now();
    this.lastFrame = now;
    this.lastMoveAt = now;
    this.lastActivityAt = now;
    if (this.prefersReducedMotion()) {
      this.presentPoster();
    } else {
      this.registerReviewHook();
      if (!document.hidden && !this.paused) {
        this.drawLiveSnapshot();
        this.start();
      } else if (this.paused && !this.liveIsComposed()) {
        // Paused before the live colony composed: show the poster instead of
        // the dark pre-wake frame.
        this.presentPoster();
      } else {
        this.drawLiveSnapshot();
      }
    }
    this.publishInfo();
    this.dispatchFieldState();
  };
}
