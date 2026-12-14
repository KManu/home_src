/**
 * The smoked petrol field: a seeded, multi-cluster living-blob WebGL canvas
 * behind the whole dossier pane.
 *
 * The shell creates exactly one instance and keeps it alive across route
 * changes, so the pane never flickers or reshuffles between pages.
 *
 * Seeded cluster count (live visits):
 *  - A 32-bit hex visit nonce is generated once per tab and stored in
 *    sessionStorage (key `km.petrol.visit`; wrapped in try/catch, so blocked
 *    storage just means a fresh nonce per page load).
 *  - `stamp` is the local date + hour, e.g. `2026-12-14T17`.
 *  - cluster count N = (fnv1a('clusters' | nonce | stamp) % 5) + 2  -> 2..6
 *  - animation/layout seed = fnv1a('seed' | nonce | stamp) || 1
 *    (fnv1a is 32-bit FNV-1a; parts are joined with U+001F). So the count
 *    changes per visit and as the local hour changes; a tab keeps its count
 *    for the whole visit.
 *
 * Review-only URL overrides (never persisted, no visible UI):
 *  - `?motionSeed=<uint|text>` fixes the layout/animation seed. Decimal digits
 *    are used as-is (uint32); other text is hashed. Without `motionSeed` the
 *    live seed above is used.
 *  - `?motionClusters=<2..6>` fixes the cluster count (clamped to 2..6).
 *    Without it, a `motionSeed`-only URL derives the count from the seed alone
 *    (stable across reloads and sessions, independent of the local hour
 *    stamp); otherwise the live count above (nonce + stamp) is used.
 * The resolved values are exposed on the canvas (`data-field-seed`,
 * `data-field-clusters`, `data-field-paused`, `data-field-reduced`,
 * `data-field-review`) and on `window.petrolFieldInfo`, which also carries
 * `contextLost`.
 *
 * Look: 2..6 clusters, each two fused lobes plus one wanderer that detaches
 * and rejoins, rendered as height-normalised smooth-min SDFs (one FBO-free
 * WebGL1 pass). Lobe radii are area-normalised so the union of bodies covers
 * roughly 23-39% of the pane at every N and viewport aspect: the sum of lobe
 * area fractions is pi * sum(r^2) = 0.24 (N=2), 0.29 (N=3), 0.32 (N=4),
 * 0.335 (N=5) or 0.36 (N=6) in pane-area-normalised coordinates, and the
 * cluster radii are drawn unscaled in those coordinates (no aspect factor),
 * so that budget holds on wide, square and tall panes alike. Fillets add a
 * little; overlaps/breathing subtract a little. That cap keeps small-N
 * clusters from growing so large that they wash the composition out.
 *
 * Placement + size variety (seeded, every N = 2..6):
 *  - Anchors come from a fixed, evenly spread template per N (2 = left/right
 *    pair straddling mid-height so each spans two quadrants, 3 = triangle,
 *    4 = quadrants, 5 = pentagon, 6 = hexagon) defined in a unit box that is
 *    mapped to the pane after a 0.18-unit inset. The mapping happens in the
 *    shader in pane-area-normalised coordinates, so the clusters stay
 *    area-even on any viewport aspect (reshaping on resize without
 *    recompiling the shader).
 *  - The template is seeded-mirrored (x/y), rotated by up to +/-8 degrees
 *    around its centre and each anchor jittered by up to +/-0.05-0.08 box
 *    units, so every seed looks different without leaving a quadrant empty
 *    or bunching two clusters on one spot.
 *  - A seeded shuffle decides which anchor gets which size rank. Ranks use
 *    descending weight sets (e.g. N=4: 1.45 / 0.95 / 0.75 / 0.45, x0.94-1.06
 *    jitter on non-lead ranks); because radius scales with the square root of
 *    coverage, adjacent clusters differ noticeably in radius and area, from
 *    a lead mass to a small budding cluster. Per-cluster lobe shares
 *    (40-48% / 28-36% / 22-32%, normalised) and blend width are also seeded,
 *    and motion ranges are bounded (drift, orbit, wanderer radial cycle
 *    base 0.72-0.82 +/- swing 0.24-0.31, i.e. 0.41-1.13 x (r1 + r3)) so
 *    clusters stay near their anchors.
 *
 * Lighting has three scales (thin inner rim, noise-modulated mid body, tight
 * core) plus an outside halo, a darkening carve around the silhouette, an
 * interior fBm variation, a dark floor, a faint moving clay ember, a slow
 * vignette and static grain. Palette stays the dark petrol green + clay accent:
 * floor (0.016, 0.034, 0.030), rim (0.030, 0.064, 0.056),
 * mid (0.064, 0.136, 0.115), core (0.108, 0.212, 0.178), clay
 * (0.210, 0.105, 0.055). A soft-knee highlight cap keeps highlights bounded.
 *
 * Living motion (all pure functions of shader time `t`; seeded constants are
 * baked into the generated fragment source, compiled once):
 *  - breath: per-cluster radii breathe ~8-12 s (phase-shifted per cluster);
 *  - sculpt events: every ~13-18 s each cluster stretches along a seeded axis
 *    for ~2-3 s (lobes separate, wanderer swings out) then rests; the
 *    wanderer also detaches/rejoins on its own 13-18 s radial cycle;
 *  - slow drift: cluster anchors wander on 60-90 s periods (amplitude ~0.03 z);
 *  - rest beat: ~4 s of visibly calmer motion roughly every 21.7 s;
 *  - entrance wake: ~1.8 s gather + bloom + dark-floor fade, pure function of
 *    `t` (so a seek to t = 0 shows the start of the wake, later times the
 *    settled field).
 *
 * Reactivity (dt-corrected, live mode only):
 *  - pointer light trails the cursor (~0.12 s) and the pointer body trails the
 *    light (~0.42 s); the soft pointer lobe (radius ~0.105 height units) is
 *    merged into the field with smooth-min and its light halo follows the
 *    light;
 *  - fast movement raises a velocity wake (~85 ms attack / ~0.85 s release)
 *    that stretches the field along the sweep and boosts the contour warp up
 *    to 2.5x;
 *  - clicks add a ~1.5 s pressure/bulge impulse (0.75 s cooldown);
 *  - scrolling adds velocity stretch/parallax energy and scroll-position
 *    bias; route changes add a decaying energy surge via `routePulse()`;
 *  - after 24 s without pointer/scroll/click/route activity the clock runs at
 *    0.7x and ambient amplitudes drop to 0.7x, easing back over ~1.2 s
 *    (IDLE_OUT_TAU; winding down takes ~2.4 s, IDLE_IN_TAU).
 *
 * Public API: `PetrolField.create(canvas, host)`, `setPaused(boolean)`,
 * `isPaused()`, `routePulse()`, `destroy()`.
 *  - `setPaused(true)` stops the loop and keeps (re-presents) the last frame;
 *    if no settled (post-wake) frame has been presented yet - e.g. a persisted
 *    pause applied immediately after creation - it instead draws the composed
 *    frame at SETTLED_FIELD_TIME and moves the clock there, so a paused reload
 *    never shows the pre-wake dark frame. `setPaused(false)` resumes only when
 *    motion is allowed, the document is visible, the field is not
 *    review-controlled/context-lost, and simply continues from the clock.
 *    Under reduced motion it is a no-op (one settled static frame stays).
 *  - `routePulse()` surges navigation energy without touching the clock; it
 *    is ignored while paused, reduced-motion, hidden, context-lost or
 *    review-controlled.
 *  - All mutators (`setPaused`, `routePulse`, the review hook) are no-ops
 *    after `destroy()`; no call can restart the loop against deleted GL
 *    objects.
 *
 * Reduced motion: one fully composed static frame at SETTLED_FIELD_TIME
 * (40 s, well past the 1.8 s wake), drawn on attach, resize and when the
 * preference flips; no live loop and no `window.motionReviewSeek` hook (the
 * hook is unregistered if the preference flips to reduce).
 *
 * Review hook contract: `window.motionReviewSeek(ms, input?)` maps absolute
 * ms to shader time, stops and latches off the live loop, resets all dynamic
 * state and draws exactly that frame. Identical calls are pixel-deterministic
 * regardless of live state or for any N. Without `input` the frame uses the
 * neutral idle state (pointer parked at idle, no energy, no click, no wake,
 * no scroll, no quiet); an optional explicit snapshot may be passed instead:
 *   { pointer?: [x, y] (uv 0..1, y up), pointerLight?: [x, y],
 *     pointerBody?: [x, y], pointerStrength?: 0..1,
 *     wake?: [dirX, dirY, strength], click?: 0..1, route?: 0..1,
 *     scroll?: [velocity -1..1, position -1..1], quiet?: 0..1 }
 * Values are applied as-is (not integrated), so no wall-clock or random
 * state can affect a hook-drawn frame. Every number is validated: a channel
 * containing NaN/Infinity (or a non-array where a tuple is expected) is
 * skipped, leaving that channel at its neutral/reset value. Supplying a
 * position (`pointer`, `pointerLight` or `pointerBody`) without an explicit
 * `pointerStrength` defaults the pointer lobe strength to 1, so light/body
 * overrides alone still show the pointer lobe. Pointer/wake/route/scroll/
 * clicks in live mode are ignored while review-controlled.
 *
 * Performance/robustness: DPR capped at 1.35, frame cap of at most 45 fps
 * (`FRAME_BUDGET_MS` = 1000/45: frames arriving less than ~22.2 ms after the
 * last drawn frame are skipped, so the field never exceeds ~45 fps and may
 * run slower), single WebGL1 pass, no textures/FBO/fluid simulation/per-frame
 * shader compilation, pointer host rect cached in resize (no layout reads in
 * pointermove or rAF), pauses while the document is hidden, context-loss
 * drops `has-field` back to the CSS smoked-glass pane. If WebGL is
 * unavailable the CSS fallback stays in place.
 *
 * Context loss / availability: `window.petrolFieldInfo.contextLost` flips to
 * true on `webglcontextlost` and back to false on `webglcontextrestored` once
 * the GL program/buffer have been rebuilt (if the rebuild fails it stays
 * true and the CSS fallback remains). After every availability change
 * (attach, context lost, context restored, destroy) the field publishes
 * `window.petrolFieldInfo` and dispatches a `petrol-field-state` CustomEvent
 * (no bubbling needed: it is dispatched on both `window` and `document`;
 * `detail` mirrors `{ contextLost, paused, reducedMotion, reviewControlled }`).
 * After `destroy()` the info object is removed first; listeners should treat
 * a missing `petrolFieldInfo` or `contextLost === true` as unavailable.
 */

declare global {
  interface Window {
    motionReviewSeek?: (timeMs: number, input?: MotionReviewInput) => void;
    petrolFieldInfo?: PetrolFieldInfo;
  }
}

export interface MotionReviewInput {
  /** Pointer position in uv fractions (0..1, y up from the bottom-left). */
  pointer?: readonly [number, number];
  /** Pointer light override; defaults to the pointer. */
  pointerLight?: readonly [number, number];
  /** Pointer body override; defaults to the pointer. */
  pointerBody?: readonly [number, number];
  /** Soft pointer lobe strength 0..1; defaults to 1 when `pointer` is given. */
  pointerStrength?: number;
  /** Velocity wake: [dirX, dirY, strength 0..1], direction in uv space. */
  wake?: readonly [number, number, number];
  /** Click pressure impulse 0..1. */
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

export interface PetrolFieldInfo {
  seed: number;
  clusters: number;
  /** `live` = visit nonce + local date/hour; `query` = review override. */
  source: 'live' | 'query';
  paused: boolean;
  reducedMotion: boolean;
  reviewControlled: boolean;
  /** True while the WebGL context is lost (or could not be rebuilt after restore). */
  contextLost: boolean;
  /**
   * Total lobe-area budget as a fraction of the pane: pi * sum(r^2) = coverage
   * on every viewport aspect (before fillets/overlap/wanderer/breathing).
   */
  coverage: number;
  /**
   * Main-lobe radius of each cluster, in pane-area-normalised (sqrt-aspect)
   * units; the shader draws these unscaled, so area fraction = pi * r^2.
   */
  sizes: number[];
}

const VERTEX_SOURCE = `
attribute vec2 a_position;

void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

/* ------------------------------------------------------------------------- */
/* Seeded configuration                                                      */
/* ------------------------------------------------------------------------- */

const TAU = Math.PI * 2;
const CLUSTER_MIN = 2;
const CLUSTER_MAX = 6;
const VISIT_NONCE_KEY = 'km.petrol.visit';
const SEED_QUERY_KEY = 'motionSeed';
const COUNT_QUERY_KEY = 'motionClusters';

/**
 * Total lobe area as a fraction of the pane area (before fillets/overlap),
 * per cluster count N = 2..6. Cluster radii are generated in
 * pane-area-normalised coordinates and the shader uses them unscaled, so
 * pi * sum(r^2) equals exactly this budget on every viewport aspect (wide,
 * square or tall). Small N is capped a little harder so two clusters do not
 * swell into one washed-out mass.
 */
const COVERAGE_BY_N: Readonly<Record<number, number>> = {
  2: 0.24,
  3: 0.29,
  4: 0.32,
  5: 0.335,
  6: 0.36
};

/**
 * Evenly spread anchor templates per N, in unit "anchor box" coordinates
 * (0..1). The box is inset by ANCHOR_INSET_Z on every side of the pane in
 * pane-area-normalised z units, so templates stay area-even on any aspect.
 */
const ANCHOR_TEMPLATES: Readonly<
  Record<number, ReadonlyArray<readonly [number, number]>>
> = {
  2: [
    [0.14, 0.5], // left/right pair straddling mid-height: each blob spans two quadrants
    [0.86, 0.5]
  ],
  3: [
    [0.5, 0.86], // triangle: top centre + two lower corners
    [0.17, 0.19],
    [0.83, 0.19]
  ],
  4: [
    [0.22, 0.78], // one per quadrant
    [0.78, 0.78],
    [0.22, 0.22],
    [0.78, 0.22]
  ],
  5: [
    [0.5, 0.88], // pentagon on an ellipse
    [0.14, 0.62],
    [0.27, 0.16],
    [0.73, 0.16],
    [0.86, 0.62]
  ],
  6: [
    [0.5, 0.88], // hexagon: top/bottom centre + two side columns
    [0.13, 0.69],
    [0.13, 0.31],
    [0.5, 0.12],
    [0.87, 0.31],
    [0.87, 0.69]
  ]
};

/** Seeded jitter (anchor-box units) applied to every template point. */
const ANCHOR_JITTER_BY_N: Readonly<Record<number, number>> = {
  2: 0.05,
  3: 0.07,
  4: 0.07,
  5: 0.06,
  6: 0.05
};

/**
 * Descending size weights per N (lead, mid, small...). A seeded shuffle maps
 * these ranks onto the template anchors; non-lead ranks are jittered slightly.
 */
const SIZE_WEIGHTS_BY_N: Readonly<Record<number, readonly number[]>> = {
  2: [1.5, 0.7],
  3: [1.45, 0.95, 0.5],
  4: [1.45, 0.95, 0.75, 0.45],
  5: [1.45, 0.95, 0.8, 0.6, 0.45],
  6: [1.45, 0.95, 0.8, 0.65, 0.55, 0.45]
};

/** Inset (pane-area-normalised z units) between pane edge and anchor box. */
const ANCHOR_INSET_Z = 0.18;

/** Rest beat: calm window roughly every 21.7 s (shader constant). */
const REST_PERIOD = 21.7;
/** Entrance wake in seconds (shader constant). */
const WAKE_SECONDS = 1.8;

const DPR_CAP = 1.35;
const FRAME_BUDGET_MS = 1000 / 45;
const IDLE_POINTER = { x: 0.62, y: 0.34 };
/**
 * Shader time used for every reduced-motion static frame and for a pause
 * applied before any settled (post-wake) frame has been presented (well past
 * the entrance wake).
 */
const SETTLED_FIELD_TIME = 40;

/* Live dynamics tuning (seconds unless noted). */
const POINTER_LIGHT_TAU = 0.12;
const POINTER_BODY_TAU = 0.42;
const POINTER_IN_TAU = 0.14;
const POINTER_OUT_TAU = 0.55;
const WAKE_ACTIVE_MS = 70;
const WAKE_ATTACK_TAU = 0.085;
const WAKE_RELEASE_TAU = 0.85;
/** Pointer speed in pane-heights/second that saturates the wake. */
const WAKE_SPEED_REF = 1.6;
const CLICK_DURATION = 1.5;
const CLICK_RISE = 0.18;
const CLICK_COOLDOWN = 0.75;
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

function fnv1a(value: string): number {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

function hashParts(...parts: ReadonlyArray<string | number>): number {
  return fnv1a(parts.join('\u001f'));
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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
 * Resolve the seeded cluster count + seed. See the file header for the exact
 * rule; review overrides are read from the URL query and never persisted.
 */
function resolveFieldConfig(): FieldConfig {
  if (typeof window === 'undefined') {
    return { seed: 2, clusters: 3, source: 'live' };
  }

  const stamp = localHourStamp();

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

  const liveSeed = (hashParts('seed', nonce, stamp) >>> 0) || 1;
  const liveClusters = (hashParts('clusters', nonce, stamp) % 5) + 2;

  let params: URLSearchParams;
  try {
    params = new URLSearchParams(window.location.search);
  } catch {
    return { seed: liveSeed, clusters: liveClusters, source: 'live' };
  }

  const rawSeed = params.get(SEED_QUERY_KEY);
  const rawCount = params.get(COUNT_QUERY_KEY);
  if (rawSeed === null && rawCount === null) {
    return { seed: liveSeed, clusters: liveClusters, source: 'live' };
  }

  // Review override: deterministic for a given URL. `motionSeed` digits are
  // used as a uint32 seed; any other string is hashed.
  let seed = liveSeed;
  const seedText = (rawSeed ?? '').trim();
  if (seedText !== '') {
    if (/^\d+$/.test(seedText)) {
      const numeric = Number(seedText);
      seed = Number.isFinite(numeric) ? (numeric >>> 0) || 1 : liveSeed;
    } else {
      seed = (hashParts('seed', seedText) >>> 0) || 1;
    }
  }

  let clusters: number;
  const countNumber = rawCount !== null ? Number(rawCount) : NaN;
  if (Number.isFinite(countNumber)) {
    clusters = clamp(Math.round(countNumber), CLUSTER_MIN, CLUSTER_MAX);
  } else if (seedText !== '') {
    // Seed-only review URL: derive the count from the seed alone (no local
    // hour stamp), so the same `?motionSeed=` URL yields the same field
    // across reloads and sessions.
    clusters = (hashParts('clusters', String(seed)) % 5) + 2;
  } else {
    // `motionClusters` absent and `motionSeed` empty/absent: keep the live rule.
    clusters = liveClusters;
  }

  return { seed, clusters, source: 'query' };
}

/* ------------------------------------------------------------------------- */
/* Layout generation (seeded; baked into the fragment shader)                */
/* ------------------------------------------------------------------------- */

interface ClusterParams {
  anchorX: number;
  anchorY: number;
  r1: number;
  r2: number;
  r3: number;
  k: number;
  l1BaseX: number;
  l1BaseY: number;
  l2BaseX: number;
  l2BaseY: number;
  driftAmp: number;
  driftWx: number;
  driftWy: number;
  driftPhx: number;
  driftPhy: number;
  l1Amp: number;
  l1Wx: number;
  l1Wy: number;
  l1Phx: number;
  l1Phy: number;
  l2Amp: number;
  l2Wx: number;
  l2Wy: number;
  l2Phx: number;
  l2Phy: number;
  breathW: number;
  breathPh: number;
  wanderWr: number;
  wanderPhr: number;
  wanderWa: number;
  wanderPha: number;
  wanderAng: number;
  wanderBase: number;
  wanderAmp: number;
  eventPeriod: number;
  eventPhase: number;
  eventDirX: number;
  eventDirY: number;
  eventStretch: number;
}

interface FieldLayout {
  seed: number;
  clusters: ClusterParams[];
  coreScale: number;
  deepScale: number;
  noiseOffX: number;
  noiseOffY: number;
  billowOffX: number;
  billowOffY: number;
  clayX: number;
  clayY: number;
  clayPx: number;
  clayPy: number;
  clayPt: number;
  restPhase: number;
}

function angularSpeed(
  minPeriod: number,
  maxPeriod: number,
  rng: () => number
): number {
  return TAU / (minPeriod + rng() * (maxPeriod - minPeriod));
}

function shuffle<T>(items: T[], rng: () => number): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = items[i];
    items[i] = items[j];
    items[j] = tmp;
  }
  return items;
}

function buildLayout(seed: number, clusterCount: number): FieldLayout {
  const rng = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  const count = clamp(clusterCount, CLUSTER_MIN, CLUSTER_MAX);
  const template = ANCHOR_TEMPLATES[count];

  // Seeded shuffle: which template anchor receives which size rank.
  const ranks = shuffle(
    template.map((_, index) => index),
    rng
  );
  const baseWeights = SIZE_WEIGHTS_BY_N[count];
  const weights = ranks.map((rank) =>
    rank === 0 ? baseWeights[0] : baseWeights[rank] * (0.94 + rng() * 0.12)
  );
  const weightSum = weights.reduce((sum, value) => sum + value, 0);

  // Seeded mirror + small rotation (all N, up to +/-0.14 rad ~ 8 degrees)
  // around the box centre, then per-anchor jitter: every seed varies while
  // the template stays spread out.
  const mirrorX = rng() < 0.5;
  const mirrorY = rng() < 0.5;
  const rotate = (rng() * 2 - 1) * 0.14;
  const cosR = Math.cos(rotate);
  const sinR = Math.sin(rotate);
  const jitter = ANCHOR_JITTER_BY_N[count];
  const anchors = template.map(([tx, ty]) => {
    let x = mirrorX ? 1 - tx : tx;
    let y = mirrorY ? 1 - ty : ty;
    const dx = x - 0.5;
    const dy = y - 0.5;
    x = 0.5 + dx * cosR - dy * sinR;
    y = 0.5 + dx * sinR + dy * cosR;
    x = clamp(x + (rng() * 2 - 1) * jitter, 0.03, 0.97);
    y = clamp(y + (rng() * 2 - 1) * jitter, 0.03, 0.97);
    return [x, y] as const;
  });

  const coverageTotal = COVERAGE_BY_N[count];
  const clusters: ClusterParams[] = anchors.map(([anchorX, anchorY], index) => {
    // Coverage budget in pane-area-normalised units: pi * sum(r^2) = coverage.
    const coverage = (coverageTotal * weights[index]) / weightSum;
    // Seeded lobe proportions so clusters are not scaled copies of each other.
    const s1 = 0.4 + rng() * 0.08;
    const s2 = 0.28 + rng() * 0.08;
    const s3 = 0.22 + rng() * 0.1;
    const sSum = s1 + s2 + s3;
    const r1 = Math.sqrt((s1 / sSum) * coverage / Math.PI);
    const r2 = Math.sqrt((s2 / sSum) * coverage / Math.PI);
    const r3 = Math.sqrt((s3 / sSum) * coverage / Math.PI);
    // Smooth-min blend width 0.34-0.46 x mean lobe radius (z units).
    const k = (0.34 + rng() * 0.12) * (r1 + r2 + r3) / 3;

    // Two main lobes sit on opposite sides of the cluster anchor (total base
    // separation 0.85 * (r1 + r2), so they are fused but visibly lobed).
    const axis = rng() * TAU;
    const halfSep = 0.425 * (r1 + r2);
    const l1BaseX = Math.cos(axis) * halfSep;
    const l1BaseY = Math.sin(axis) * halfSep;

    // Sculpt event: stretch axis/direction, period 13-18 s, ~2-3 s active.
    const eventAngle = rng() * TAU;
    const eventDirX = Math.cos(eventAngle);
    const eventDirY = Math.sin(eventAngle);
    const eventPeriod = 13 + rng() * 5;
    const eventPhase = (rng() * eventPeriod + index * 2.3) % eventPeriod;
    const eventStretch = 0.35 * (r1 + r3);

    // 60-90 s drift of the cluster anchor.
    const driftAmp = 0.028 + rng() * 0.016;
    const driftWx = angularSpeed(60, 90, rng);
    const driftWy = angularSpeed(60, 90, rng);
    const driftPhx = rng() * TAU;
    const driftPhy = rng() * TAU;

    // 13-25 s orbit of each main lobe around its base offset.
    const l1Amp = 0.03 + rng() * 0.02;
    const l1Wx = angularSpeed(13, 22, rng);
    const l1Wy = angularSpeed(15, 25, rng);
    const l1Phx = rng() * TAU;
    const l1Phy = rng() * TAU;
    const l2Amp = 0.028 + rng() * 0.018;
    const l2Wx = angularSpeed(14, 24, rng);
    const l2Wy = angularSpeed(13, 21, rng);
    const l2Phx = rng() * TAU;
    const l2Phy = rng() * TAU;

    // Breath: 8-12 s radius swing, phase-shifted per cluster.
    const breathW = angularSpeed(8, 12, rng);
    const breathPh = rng() * TAU;

    // Wanderer: radial cycle 13-18 s (detaches/rejoins), direction precesses
    // slowly (21-32 s). Range: base 0.72-0.82 x (r1 + r3) +/- swing
    // 0.24-0.31 x (r1 + r3), i.e. 0.41-1.13 x (r1 + r3) from the anchor.
    const wanderWr = angularSpeed(13, 18, rng);
    const wanderPhr = rng() * TAU;
    const wanderWa = angularSpeed(21, 32, rng);
    const wanderPha = rng() * TAU;
    const wanderAng = rng() * TAU;
    const wanderBase = (r1 + r3) * (0.72 + rng() * 0.1);
    const wanderAmp = (r1 + r3) * (0.24 + rng() * 0.07);

    return {
      anchorX,
      anchorY,
      r1,
      r2,
      r3,
      k,
      l1BaseX,
      l1BaseY,
      l2BaseX: -l1BaseX,
      l2BaseY: -l1BaseY,
      driftAmp,
      driftWx,
      driftWy,
      driftPhx,
      driftPhy,
      l1Amp,
      l1Wx,
      l1Wy,
      l1Phx,
      l1Phy,
      l2Amp,
      l2Wx,
      l2Wy,
      l2Phx,
      l2Phy,
      breathW,
      breathPh,
      wanderWr,
      wanderPhr,
      wanderWa,
      wanderPha,
      wanderAng,
      wanderBase,
      wanderAmp,
      eventPeriod,
      eventPhase,
      eventDirX,
      eventDirY,
      eventStretch
    };
  });

  // Lighting depth scales follow the mean lobe radius so N = 2 and N = 6 read
  // with the same relative rim/mid/core proportions.
  const avgRadius = Math.sqrt(coverageTotal / count / (3 * Math.PI));
  const restPhase = rng() * REST_PERIOD;

  return {
    seed,
    clusters,
    coreScale: 0.8 * avgRadius,
    deepScale: 1.9 * avgRadius,
    noiseOffX: rng() * 40,
    noiseOffY: rng() * 40,
    billowOffX: rng() * 40,
    billowOffY: rng() * 40,
    clayX: 0.58,
    clayY: 0.29,
    clayPx: rng() * TAU,
    clayPy: rng() * TAU,
    clayPt: rng() * TAU,
    restPhase
  };
}

/* ------------------------------------------------------------------------- */
/* Fragment shader generation                                                */
/* ------------------------------------------------------------------------- */

function glslNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return '0.0';
  }
  return Object.is(value, -0) ? '0.0' : value.toFixed(5);
}

function clusterGlsl(c: ClusterParams, index: number): string {
  const f = glslNumber;
  return [
    `  // cluster ${index}`,
    `  {`,
    `    float eph = fract((t + ${f(c.eventPhase)}) / ${f(c.eventPeriod)});`,
    `    float env = smoothstep(0.0, 0.06, eph) * (1.0 - smoothstep(0.06, 0.18, eph));`,
    `    vec2 c = vec2(${f(ANCHOR_INSET_Z)}) + vec2(${f(c.anchorX)}, ${f(c.anchorY)}) * anchorBox`,
    `      + vec2(sin(t * ${f(c.driftWx)} + ${f(c.driftPhx)}), cos(t * ${f(c.driftWy)} + ${f(c.driftPhy)})) * (${f(c.driftAmp)} * tempo);`,
    `    vec2 l1 = c + vec2(${f(c.l1BaseX)}, ${f(c.l1BaseY)})`,
    `      + vec2(sin(t * ${f(c.l1Wx)} + ${f(c.l1Phx)}), cos(t * ${f(c.l1Wy)} + ${f(c.l1Phy)})) * (${f(c.l1Amp)} * tempo)`,
    `      + vec2(${f(c.eventDirX)}, ${f(c.eventDirY)}) * (${f(c.eventStretch)} * env);`,
    `    vec2 l2 = c + vec2(${f(c.l2BaseX)}, ${f(c.l2BaseY)})`,
    `      + vec2(sin(t * ${f(c.l2Wx)} + ${f(c.l2Phx)}), cos(t * ${f(c.l2Wy)} + ${f(c.l2Phy)})) * (${f(c.l2Amp)} * tempo)`,
    `      - vec2(${f(c.eventDirX)}, ${f(c.eventDirY)}) * (${f(c.eventStretch)} * 0.72 * env);`,
    `    float wang = ${f(c.wanderAng)} + 0.34 * sin(t * ${f(c.wanderWa)} + ${f(c.wanderPha)});`,
    `    float wrad = (${f(c.wanderBase)} + ${f(c.wanderAmp)} * sin(t * ${f(c.wanderWr)} + ${f(c.wanderPhr)}) * tempo) * wakeR * (1.0 + 0.22 * env);`,
    `    vec2 l3 = c + vec2(cos(wang), sin(wang)) * wrad`,
    `      + vec2(${f(c.eventDirX)}, ${f(c.eventDirY)}) * (${f(c.eventStretch)} * 0.35 * env);`,
    `    float br = sin(t * ${f(c.breathW)} + ${f(c.breathPh)});`,
    // Radii are drawn unscaled in pane-area-normalised z units (no aspect
    // factor), so pi * sum(r^2) = COVERAGE_BY_N on every viewport aspect and
    // the blend width k stays proportional to the lobes.
    `    float r1 = ${f(c.r1)} * wakeR * (1.0 + 0.11 * br * tempo);`,
    `    float r2 = ${f(c.r2)} * wakeR * (1.0 + 0.09 * br * tempo);`,
    `    float r3 = ${f(c.r3)} * wakeR * (1.0 - 0.12 * br * tempo);`,
    `    float k = ${f(c.k)} * (1.0 - 0.22 * env);`,
    `    float cj = smin(smin(length(z - l1) - r1, length(z - l2) - r2, k), length(z - l3) - r3, k);`,
    `    d = min(d, cj);`,
    `  }`
  ].join('\n');
}

function buildFragmentSource(layout: FieldLayout): string {
  const f = glslNumber;
  const clusters = layout.clusters.map(clusterGlsl).join('\n');

  return `precision highp float;

uniform vec2 u_res;
uniform float u_time;
uniform vec4 u_ptr;    // xy = light uv, zw = body uv
uniform vec4 u_drive;  // x = pointer lobe strength, y = velocity wake, z = click, w = route
uniform vec4 u_aux;    // x = scroll velocity, y = scroll position, z = idle quiet, w = unused
uniform vec2 u_dir;    // pointer wake direction in uv space

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm2(vec2 p) {
  return 0.65 * vnoise(p) + 0.35 * vnoise(p * 2.07 + vec2(17.3, 9.1));
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  float aspect = u_res.x / u_res.y;
  float S = sqrt(aspect);
  float invS = 1.0 / S;
  // Pane-area-normalised coordinates: the pane covers exactly 1 unit of area
  // whatever the aspect ratio, so a disc's area fraction is pi * r^2.
  vec2 z = vec2(uv.x * S, uv.y * invS);
  float t = u_time;

  // Entrance wake: gather + bloom + floor fade, pure function of t.
  float wake = smoothstep(0.0, ${f(WAKE_SECONDS)}, t);
  float wakeR = mix(0.58, 1.0, wake);

  float quiet = clamp(u_aux.z, 0.0, 1.0);
  float amp = 1.0 - 0.30 * quiet;
  float ptStr = clamp(u_drive.x, 0.0, 1.0);
  float vWake = clamp(u_drive.y, 0.0, 1.0);
  float click = clamp(u_drive.z, 0.0, 1.0);
  float route = clamp(u_drive.w, 0.0, 1.0);
  float scrollVel = clamp(u_aux.x, -1.5, 1.5);
  float scrollPos = clamp(u_aux.y, -1.0, 1.0);
  float scrollE = min(abs(scrollVel), 1.2);

  vec2 lightP = vec2(u_ptr.x * S, u_ptr.y * invS);
  vec2 bodyP = vec2(u_ptr.z * S, u_ptr.w * invS);
  vec2 dirZ = vec2(u_dir.x * S, u_dir.y * invS);
  float dLen = length(dirZ);
  dirZ = dLen > 0.0001 ? dirZ / dLen : vec2(0.0);

  // Rest beat: ~4 s of calmer motion roughly every ${f(REST_PERIOD)} s.
  float restPh = fract((t + ${f(layout.restPhase)}) / ${f(REST_PERIOD)});
  float rest = smoothstep(0.0, 0.055, restPh) * (1.0 - smoothstep(0.055, 0.185, restPh));
  float tempo = amp * (1.0 - 0.30 * rest);

  // Scroll: gentle vertical parallax bias + stretch along the scroll axis.
  if (scrollE > 0.0001 || abs(scrollPos) > 0.0001) {
    z.y += scrollPos * 0.028;
    float midY = 0.5 * invS;
    z.y = midY + (z.y - midY) * (1.0 - 0.10 * clamp(scrollVel, -1.0, 1.0));
  }

  // Velocity wake: stretch the sampled field along the sweep direction.
  if (vWake > 0.0001) {
    vec2 rel = z - bodyP;
    z += dirZ * dot(rel, dirZ) * (0.15 * vWake);
  }

  float dLP = length(z - lightP) * S;
  float prox = exp(-dLP * dLP * 8.0);

  // Anchor box: the pane in area-normalised z units, inset on every side.
  // Templates are laid out in this box so the spread stays area-even for any
  // viewport aspect (and reshapes on resize without recompiling the shader).
  vec2 anchorBox = max(vec2(S, invS) - ${f(2 * ANCHOR_INSET_Z)}, vec2(0.05));

  float d = 9.0;
${clusters}

  // Soft pointer lobe merged into the field with smooth-min.
  if (ptStr > 0.001) {
    float pr = (0.105 * invS) * (1.0 + 0.07 * prox + 0.42 * click + 0.12 * vWake);
    d = smin(d, length(z - bodyP) - pr * ptStr, 0.055 * ptStr + 0.0001);
  }

  float d0 = d;

  // Contour displacement: 2-octave value-noise fBm + sinusoidal micro-tremble.
  // Raised up to 2.5x by velocity wake / route / scroll energy and locally by
  // proximity to the pointer light.
  float warpAmp = 0.026 * (1.0 + 0.42 * prox * ptStr) * (1.0 + 1.0 * vWake + 0.40 * route + 0.55 * scrollE);
  warpAmp = min(warpAmp, 0.026 * 2.5) * (0.85 + 0.15 * amp);

  float edge = (0.034 + 1.6 / u_res.y) * invS;
  float body = 0.0;
  float cn = 0.5;
  if (d0 < 0.55) {
    cn = fbm2(z * 3.0 + vec2(${f(layout.noiseOffX)} + t * 0.062, ${f(layout.noiseOffY)} - t * 0.048));
    float micro = sin(t * 1.73 + z.x * 11.0 + z.y * 9.0) * 0.55
                + cos(t * 1.31 - z.x * 7.0 + z.y * 12.0) * 0.45;
    d += (cn - 0.5) * 2.0 * warpAmp + micro * (0.0032 * invS) * (0.70 + 0.30 * tempo);
    d -= 0.012 * prox * ptStr;
    d -= 0.028 * click * exp(-dot(z - bodyP, z - bodyP) * 6.0 * S * S);
    body = 1.0 - smoothstep(-edge, edge, d);
  }

  // Interior billow: second noise field drifting against the contour wander.
  float depth = max(-d, 0.0);
  float bill = 0.5;
  if (body > 0.002) {
    bill = fbm2(z * 2.35 + vec2(${f(layout.billowOffX)} - t * 0.041, ${f(layout.billowOffY)} + t * 0.055));
  }

  vec3 floorCol = vec3(0.016, 0.034, 0.030);
  vec3 rimCol = vec3(0.030, 0.064, 0.056);
  vec3 midCol = vec3(0.064, 0.136, 0.115);
  vec3 coreCol = vec3(0.108, 0.212, 0.178);
  vec3 haloCol = vec3(0.018, 0.033, 0.027);

  vec3 col = floorCol;

  // Outside the body: darkening carve just beyond the contour, plus one wide
  // exponential halo whose falloff is modulated by the contour noise.
  float outside = max(d, 0.0);
  float halo = exp(-outside * 6.2 * invS) * (0.52 + 0.46 * cn);
  halo *= 1.0 - body;
  float carve = (1.0 - smoothstep(0.05 * invS, 0.26 * invS, d))
              * smoothstep(-0.03 * invS, 0.02 * invS, d);
  col *= 1.0 - 0.15 * carve;
  col += haloCol * halo * (1.0 + 0.45 * route + 0.25 * vWake);

  // Three-scale lighting: thin inner rim, noise-modulated mid body, tight core.
  float core = exp(-depth / ${f(layout.coreScale)});
  float mid = smoothstep(0.0, ${f(layout.deepScale)}, depth);
  float edgeRim = exp(-depth / (0.028 * invS));
  vec3 bodyCol = mix(rimCol, midCol, clamp(mid * (0.60 + 0.58 * bill), 0.0, 1.0));
  bodyCol = mix(bodyCol, coreCol, clamp(core * (0.50 + 0.50 * bill) * 1.45, 0.0, 1.0));
  bodyCol += rimCol * edgeRim * 0.55;
  col = mix(col, bodyCol, body);

  // Slow clay ember accent (peaks with energy).
  vec2 clayC = vec2(${f(layout.clayX)} * S, ${f(layout.clayY)} * invS)
    + vec2(sin(t * 0.083 + ${f(layout.clayPx)}), cos(t * 0.071 + ${f(layout.clayPy)})) * (0.030 * tempo);
  float cdist = length(z - clayC) * S;
  float clay = exp(-cdist * cdist * 26.0) * (0.72 + 0.28 * cn);
  float clayPulse = 0.78 + 0.22 * sin(t * 0.24 + ${f(layout.clayPt)});
  float heat = 1.0 + 0.45 * route + 0.35 * click + 0.30 * vWake + 0.20 * scrollE;
  col += vec3(0.210, 0.105, 0.055) * clay * 0.20 * clayPulse * heat;

  // Pointer light halo (fast light position, separate from the lagging body).
  float phalo = exp(-dLP * dLP * 30.0) * ptStr;
  col += vec3(0.028, 0.046, 0.040) * phalo * (0.55 + 0.40 * click + 0.20 * vWake);

  // Soft-knee highlight cap: C1-continuous at the knee, keeps hot spots bounded.
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float knee = 0.150;
  if (lum > knee) {
    float mapped = knee + (1.0 - exp(-(lum - knee) * 5.0)) * 0.20;
    col *= mapped / lum;
  }

  vec2 p = uv * 2.0 - 1.0;
  p.x *= aspect;
  float vig = 1.0 - smoothstep(0.1, 1.7, length(p));
  col *= mix(0.82, 1.0, vig);

  // Wake from a dim, tighter ground into the settled palette; wake = 1 is a no-op.
  col = mix(vec3(0.008, 0.016, 0.014), col, wake);

  float grain = fract(sin(dot(uv * vec2(1234.0, 5678.0), vec2(12.9898, 78.233))) * 43758.5453);
  col += (grain - 0.5) * 0.006;

  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
}
`;
}

/* ------------------------------------------------------------------------- */
/* Field runtime                                                             */
/* ------------------------------------------------------------------------- */

interface Point {
  x: number;
  y: number;
}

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
    dirY: 1
  };
}

export class PetrolField {
  private readonly config: FieldConfig;
  private readonly layout: FieldLayout;
  private readonly gl: WebGLRenderingContext | null;
  private program: WebGLProgram | null = null;
  private buffer: WebGLBuffer | null = null;
  private positionLocation = -1;
  private uniforms: {
    resolution: WebGLUniformLocation | null;
    time: WebGLUniformLocation | null;
    pointer: WebGLUniformLocation | null;
    drive: WebGLUniformLocation | null;
    aux: WebGLUniformLocation | null;
    direction: WebGLUniformLocation | null;
  } = {
    resolution: null,
    time: null,
    pointer: null,
    drive: null,
    aux: null,
    direction: null
  };
  private readonly reducedMotion: MediaQueryList | null;
  private resizeObserver: ResizeObserver | null = null;
  private scrollEl: HTMLElement | null = null;
  private rafId = 0;
  private lastFrame = 0;
  private clock = 0;
  private running = false;
  private paused = false;
  private reviewControlled = false;
  private contextLost = false;
  /** True while this instance can present frames (attached, GL ready, not destroyed). */
  private available = false;
  /** Set by destroy(); every public mutator and the loop are inert afterwards. */
  private destroyed = false;
  /** True once a draw at or past the entrance wake has been presented. */
  private settledFramePresented = false;

  /* Cached host geometry (updated in resize; no layout reads per pointermove). */
  private hostLeft = 0;
  private hostTop = 0;
  private hostWidth = 0;
  private hostHeight = 0;

  /* Live input dynamics. */
  private readonly target: Point = { ...IDLE_POINTER };
  private readonly liveLight: Point = { ...IDLE_POINTER };
  private readonly liveBody: Point = { ...IDLE_POINTER };
  private readonly wakeDirTarget: Point = { x: 0, y: 1 };
  private readonly wakeDirCur: Point = { x: 0, y: 1 };
  private lastPointerX = IDLE_POINTER.x;
  private lastPointerY = IDLE_POINTER.y;
  private pointerInside = false;
  private pointerStrength = 0;
  private wakeTarget = 0;
  private wake = 0;
  private lastMoveAt = 0;
  private lastActivityAt = 0;
  private clickAge = -1;
  private route = 0;
  private scrollTopPx = 0;
  private scrollLastPx = 0;
  private scrollViewport = 1;
  private scrollVel = 0;
  private scrollPos = 0;
  private scrollReset = false;
  private idle = 0;
  private readonly inputs: FieldInputs = neutralInputs();

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: HTMLElement
  ) {
    this.config = resolveFieldConfig();
    this.layout = buildLayout(this.config.seed, this.config.clusters);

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

    this.program = this.buildProgram(gl, buildFragmentSource(this.layout));
    this.buffer = gl.createBuffer();
    this.positionLocation = this.program
      ? gl.getAttribLocation(this.program, 'a_position')
      : -1;
    const program = this.program;
    this.uniforms = {
      resolution: program ? gl.getUniformLocation(program, 'u_res') : null,
      time: program ? gl.getUniformLocation(program, 'u_time') : null,
      pointer: program ? gl.getUniformLocation(program, 'u_ptr') : null,
      drive: program ? gl.getUniformLocation(program, 'u_drive') : null,
      aux: program ? gl.getUniformLocation(program, 'u_aux') : null,
      direction: program ? gl.getUniformLocation(program, 'u_dir') : null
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
   * missing or the shader fails; the pane's CSS fallback then remains visible.
   */
  static create(
    canvas: HTMLCanvasElement,
    host: HTMLElement
  ): PetrolField | null {
    const field = new PetrolField(canvas, host);
    return field.attach() ? field : null;
  }

  /**
   * Stop or resume the autonomous loop while keeping the last frame.
   * Pausing before any settled (post-wake) frame has been presented - e.g. a
   * persisted pause applied right after creation - presents the composed
   * static frame at SETTLED_FIELD_TIME instead of the dark pre-wake clock.
   * Resuming continues from wherever the clock stands.
   * `setPaused(false)` never starts the loop under reduced motion, while
   * review-controlled, while the document is hidden, after context loss, or
   * after destroy().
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
      if (!this.contextLost && this.program && this.buffer) {
        // A review-driven frame must be re-presented exactly; otherwise a
        // pause before the first settled live frame jumps to the composed
        // frame so a paused reload never shows the dark entrance state.
        if (!this.reviewControlled && !this.settledFramePresented) {
          this.clock = SETTLED_FIELD_TIME;
        }
        // Re-present the current frame so the canvas keeps its last image.
        this.draw(this.clock);
      }
    } else if (
      !this.prefersReducedMotion() &&
      !this.reviewControlled &&
      !this.contextLost &&
      this.program &&
      this.buffer &&
      !document.hidden
    ) {
      this.lastFrame = performance.now();
      this.lastActivityAt = performance.now();
      this.start();
    }

    this.publishInfo();
  }

  /** Whether the user has paused the autonomous field. */
  isPaused(): boolean {
    return this.paused;
  }

  /**
   * Add a decaying navigation energy surge without resetting the clock.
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
    this.route = 1;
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
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.host.removeEventListener('pointermove', this.onPointerMove);
    this.host.removeEventListener('pointerleave', this.onPointerLeave);
    this.host.removeEventListener('pointerdown', this.onPointerDown);
    this.host.removeEventListener('scroll', this.onScroll, true);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.reducedMotion?.removeEventListener('change', this.onReducedMotionChange);
    this.host.classList.remove('has-field');
    this.clearInfo();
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

    const now = performance.now();
    this.lastFrame = now;
    this.lastMoveAt = now;
    this.lastActivityAt = now;

    this.resize();

    if (this.prefersReducedMotion()) {
      this.clock = SETTLED_FIELD_TIME;
      this.draw(this.clock);
    } else if (!document.hidden) {
      this.start();
    }

    this.available = true;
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

  private resize(): void {
    if (this.contextLost || this.destroyed) {
      return;
    }

    const rect = this.host.getBoundingClientRect();
    this.hostLeft = rect.left;
    this.hostTop = rect.top;
    this.hostWidth = rect.width;
    this.hostHeight = rect.height;
    if (this.scrollEl) {
      this.scrollViewport = Math.max(1, this.scrollEl.clientHeight);
    }

    const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));

    if (this.canvas.width === width && this.canvas.height === height) {
      return;
    }

    this.canvas.width = width;
    this.canvas.height = height;

    if (
      this.prefersReducedMotion() ||
      (this.paused && !this.reviewControlled && !this.settledFramePresented)
    ) {
      // Reduced motion keeps a composed static frame; a paused field that has
      // not presented a settled post-wake frame yet skips to the same one so a
      // resize while paused never flashes the dark pre-wake state.
      this.clock = SETTLED_FIELD_TIME;
    }
    // A width/height assignment clears the drawing buffer; redraw immediately
    // rather than waiting for the next rAF (which the 45 fps budget may skip).
    this.draw(this.clock);
  }

  private start(): void {
    if (
      this.destroyed ||
      this.running ||
      this.reviewControlled ||
      this.paused ||
      this.contextLost ||
      !this.program ||
      !this.buffer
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
    const dt = clamp(delta / 1000, 0.001, 0.05);

    this.advance(dt, now);
    // Idle slowdown: the shader clock runs at 0.7x once the field has wound down.
    this.clock += dt * (1 - 0.3 * this.idle);
    this.draw(this.clock);
  };

  /** Advance the live input dynamics by dt seconds (dt-corrected). */
  private advance(dt: number, now: number): void {
    // Pointer light (fast) and body (slow, chases the light).
    const kLight = 1 - Math.exp(-dt / POINTER_LIGHT_TAU);
    this.liveLight.x += (this.target.x - this.liveLight.x) * kLight;
    this.liveLight.y += (this.target.y - this.liveLight.y) * kLight;
    const kBody = 1 - Math.exp(-dt / POINTER_BODY_TAU);
    this.liveBody.x += (this.liveLight.x - this.liveBody.x) * kBody;
    this.liveBody.y += (this.liveLight.y - this.liveBody.y) * kBody;

    const strengthGoal = this.pointerInside ? 1 : 0;
    const kStrength = 1 - Math.exp(
      -dt / (this.pointerInside ? POINTER_IN_TAU : POINTER_OUT_TAU)
    );
    this.pointerStrength += (strengthGoal - this.pointerStrength) * kStrength;
    if (strengthGoal === 0 && this.pointerStrength < 0.001) {
      this.pointerStrength = 0;
    }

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
      let dx = this.wakeDirCur.x + (this.wakeDirTarget.x - this.wakeDirCur.x) * kDir;
      let dy = this.wakeDirCur.y + (this.wakeDirTarget.y - this.wakeDirCur.y) * kDir;
      const length = Math.hypot(dx, dy) || 1;
      dx /= length;
      dy /= length;
      this.wakeDirCur.x = dx;
      this.wakeDirCur.y = dy;
    }

    // Click pressure impulse age.
    if (this.clickAge >= 0) {
      this.clickAge += dt;
      if (this.clickAge >= CLICK_DURATION) {
        this.clickAge = -1;
      }
    }

    // Route energy decays smoothly.
    if (this.route > 0) {
      this.route *= Math.exp(-dt / ROUTE_DECAY_TAU);
      if (this.route < 0.001) {
        this.route = 0;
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
    this.scrollVel += (scrollGoal - this.scrollVel) * kScroll;
    if (scrollGoal === 0 && Math.abs(this.scrollVel) < 0.002) {
      this.scrollVel = 0;
    }
    const posGoal = clamp(this.scrollTopPx / this.scrollViewport, 0, 2) - 1;
    const kPos = 1 - Math.exp(-dt / SCROLL_POS_TAU);
    this.scrollPos += (posGoal - this.scrollPos) * kPos;

    // Idle: after IDLE_AFTER_MS without activity, wind the field down.
    const idleGoal = now - this.lastActivityAt > IDLE_AFTER_MS ? 1 : 0;
    const kIdle = 1 - Math.exp(-dt / (idleGoal ? IDLE_IN_TAU : IDLE_OUT_TAU));
    this.idle += (idleGoal - this.idle) * kIdle;
    if (idleGoal === 0 && this.idle < 0.001) {
      this.idle = 0;
    }

    this.writeInputs();
  }

  private writeInputs(): void {
    const i = this.inputs;
    i.lightX = this.liveLight.x;
    i.lightY = this.liveLight.y;
    i.bodyX = this.liveBody.x;
    i.bodyY = this.liveBody.y;
    i.ptrStrength = this.pointerStrength;
    i.wake = this.wake;
    i.click = this.clickEnvelope();
    i.route = this.route;
    i.scrollVel = this.scrollVel;
    i.scrollPos = this.scrollPos;
    i.quiet = this.idle;
    i.dirX = this.wakeDirCur.x;
    i.dirY = this.wakeDirCur.y;
  }

  private clickEnvelope(): number {
    const age = this.clickAge;
    if (age < 0 || age >= CLICK_DURATION) {
      return 0;
    }
    if (age < CLICK_RISE) {
      return age / CLICK_RISE;
    }
    const u = 1 - (age - CLICK_RISE) / (CLICK_DURATION - CLICK_RISE);
    return u * u;
  }

  private draw(time: number): void {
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

    const i = this.inputs;
    gl.uniform2f(this.uniforms.resolution, width, height);
    gl.uniform1f(this.uniforms.time, time);
    gl.uniform4f(this.uniforms.pointer, i.lightX, i.lightY, i.bodyX, i.bodyY);
    gl.uniform4f(this.uniforms.drive, i.ptrStrength, i.wake, i.click, i.route);
    gl.uniform4f(this.uniforms.aux, i.scrollVel, i.scrollPos, i.quiet, 0);
    gl.uniform2f(this.uniforms.direction, i.dirX, i.dirY);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // Once a frame at or past the entrance wake has been presented, pausing /
    // resizing re-presents this clock instead of jumping to the settled frame.
    if (time >= WAKE_SECONDS) {
      this.settledFramePresented = true;
    }
  }

  private prefersReducedMotion(): boolean {
    return this.reducedMotion?.matches ?? false;
  }

  private noteActivity(now = performance.now()): void {
    this.lastActivityAt = now;
  }

  /* ----------------------------- review hook ---------------------------- */

  /**
   * Review-only hook used by the motion-review skill. It takes ownership of
   * time: the live rAF loop is stopped and latched off, all dynamic input
   * state is reset, an optional explicit snapshot is applied, and the frame
   * for the requested absolute time is drawn. Repeated calls are deterministic.
   * Non-finite times, reduced motion, context loss and destroyed fields are
   * ignored. The pointer/light/body/wake/click/route/scroll/quiet values of
   * `input` are validated (non-finite numbers skip their channel).
   */
  private readonly reviewSeek = (
    timeMs: number,
    input?: MotionReviewInput
  ): void => {
    if (
      !Number.isFinite(timeMs) ||
      this.prefersReducedMotion() ||
      this.contextLost ||
      this.destroyed
    ) {
      return;
    }

    this.reviewControlled = true;
    this.stop();
    this.resetDynamics();
    if (input) {
      this.applyReviewInput(input);
    }
    this.clock = Math.max(0, timeMs) / 1000;
    this.resize();
    this.draw(this.clock);
    this.publishInfo();
  };

  private resetDynamics(): void {
    this.target.x = IDLE_POINTER.x;
    this.target.y = IDLE_POINTER.y;
    this.liveLight.x = IDLE_POINTER.x;
    this.liveLight.y = IDLE_POINTER.y;
    this.liveBody.x = IDLE_POINTER.x;
    this.liveBody.y = IDLE_POINTER.y;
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
    this.clickAge = -1;
    this.route = 0;
    this.scrollVel = 0;
    this.scrollPos = 0;
    this.scrollReset = false;
    this.idle = 0;
    const fresh = neutralInputs();
    const i = this.inputs;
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
  }

  /**
   * Apply an explicit, deterministic input snapshot (review hook only).
   * Every channel is validated before it reaches the GLSL uniforms: values
   * that are not finite numbers (NaN/Infinity) or tuples that are missing /
   * malformed are skipped, so that channel keeps its neutral reset value.
   * A valid position (pointer / pointerLight / pointerBody) without an
   * explicit pointerStrength defaults the pointer lobe strength to 1.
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

  private publishInfo(): void {
    const info: PetrolFieldInfo = {
      seed: this.config.seed,
      clusters: this.config.clusters,
      source: this.config.source,
      paused: this.paused,
      reducedMotion: this.prefersReducedMotion(),
      reviewControlled: this.reviewControlled,
      contextLost: this.contextLost,
      coverage: COVERAGE_BY_N[this.config.clusters],
      sizes: this.layout.clusters.map(
        (cluster) => Math.round(cluster.r1 * 1000) / 1000
      )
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
    if (this.reviewControlled || this.contextLost) {
      return;
    }
    if (!this.updatePointerFromEvent(event)) {
      return;
    }
    this.lastPointerX = this.target.x;
    this.lastPointerY = this.target.y;
    this.pointerInside = true;
    if (this.clickAge < 0 || this.clickAge > CLICK_COOLDOWN) {
      this.clickAge = 0;
    }
    this.noteActivity();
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
    this.noteActivity();
  };

  private readonly onVisibilityChange = (): void => {
    if (this.prefersReducedMotion() || this.reviewControlled) {
      return;
    }

    if (document.hidden) {
      this.stop();
    } else if (!this.paused) {
      this.lastFrame = performance.now();
      this.lastActivityAt = performance.now();
      this.lastMoveAt = performance.now();
      this.start();
    }
  };

  private readonly onReducedMotionChange = (): void => {
    if (this.prefersReducedMotion()) {
      this.reviewControlled = false;
      this.unregisterReviewHook();
      this.stop();
      this.resetDynamics();
      this.clock = SETTLED_FIELD_TIME;
      this.draw(this.clock);
    } else {
      this.reviewControlled = false;
      this.resetDynamics();
      const now = performance.now();
      this.lastFrame = now;
      this.lastMoveAt = now;
      this.lastActivityAt = now;
      this.registerReviewHook();
      if (!document.hidden && !this.paused && !this.contextLost) {
        this.start();
      } else if (!this.contextLost) {
        this.draw(this.clock);
      }
    }
    this.publishInfo();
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
    this.uniforms = {
      resolution: null,
      time: null,
      pointer: null,
      drive: null,
      aux: null,
      direction: null
    };
    this.reviewControlled = false;
    this.unregisterReviewHook();
    this.stop();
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
    // If that fails, stay on the CSS smoked-glass fallback with contextLost
    // reported true so the pause control can stay hidden.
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
    const now = performance.now();
    this.lastFrame = now;
    this.lastMoveAt = now;
    this.lastActivityAt = now;
    this.registerReviewHook();
    if (this.prefersReducedMotion()) {
      this.clock = SETTLED_FIELD_TIME;
      this.draw(this.clock);
    } else if (!document.hidden && !this.paused) {
      this.start();
    } else {
      // Paused (or hidden): present the current frame; if nothing settled has
      // been drawn yet, skip the dark pre-wake clock and show the settled one.
      if (!this.settledFramePresented) {
        this.clock = SETTLED_FIELD_TIME;
      }
      this.draw(this.clock);
    }
    this.publishInfo();
    this.dispatchFieldState();
  };
}
