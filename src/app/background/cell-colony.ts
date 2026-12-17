/**
 * Living cell colony — the pure, deterministic CPU simulation behind the
 * background field.
 *
 * This module owns everything chronological about the cells: homes, roaming,
 * energy, the life-cycle state machine (mitosis + fusion) and the render
 * state handed to the WebGL field every frame. It has NO DOM / window /
 * Date / performance / Math.random access: the same seed, count, aspect and
 * input sequence always produce the same states, so `seekTo()` can reset and
 * replay from t = 0 exactly.
 *
 * Coordinates
 * -----------
 *  - Viewport UV: x in [0, 1] left→right, y in [0, 1] bottom→top.
 *  - Internally the sim works in "z" (pane-area-normalised) coordinates:
 *      z.x = uv.x * sqrt(aspect),  z.y = uv.y / sqrt(aspect),
 *      pane = [0, sqrt(aspect)] x [0, 1 / sqrt(aspect)], area = 1.
 *    A circle of z-radius r has viewport-UV area pi * r^2 (so coverage is
 *    aspect independent), a UV centre of (z.x / sqrt(aspect), z.y *
 *    sqrt(aspect)) and a height-normalised UV radius of r * sqrt(aspect).
 *  - `CellRenderState` lobes are reported in UV: x/y are UV centres (y up)
 *    and r is the height-normalised radius (a fraction of viewport height;
 *    the physical radius in x is r / aspect so the mask stays circular).
 *
 * Coverage budget (fraction of the full viewport, v3 "smaller blobs"):
 * pi * sum(r_z^2) = COVERAGE_BY_COUNT[initialCount] for the whole life of
 * the colony. The budget is fixed at construction from the initial count
 * 5..20: coverage(N) = 0.14 + 0.008 * (N - 5)  (0.14 at 5 ... 0.26 at 20)
 * and is conserved exactly through division and fusion (no cell ever changes
 * the total). Growing/primed cells visually swell their body by GROW_SWELL
 * (+10.25% area at most; the sum of lobe areas stays <= 1.1025x the budget)
 * and the swell is re-absorbed by the division/fusion itself, so the visible
 * coverage stays within roughly 0.85–1.10x the budget at all times.
 *
 * Seed / count configuration (kept compatible with the previous field)
 * --------------------------------------------------------------------
 *  - Visit seed: seed = fnv1a('seed' | nonce | stamp) || 1, where nonce is
 *    the 32-bit hex session visit nonce (sessionStorage `km.petrol.visit`)
 *    and stamp is the local date+hour `YYYY-MM-DDTHH`.
 *  - Visit count: count = 5 + fnv1a('clusters' | nonce | stamp) % 16 (5..20).
 *  - Review-only URL overrides (never persisted): `?motionSeed=<uint|text>`
 *    (decimal digits are used as uint32, other text is hashed; 0/empty falls
 *    back to the live seed) and `?motionClusters=<5..20>` (clamped).
 *    A seed-only URL derives the count from the seed alone:
 *    count = 5 + fnv1a('clusters' | String(seed)) % 16, stable across reloads
 *    and hours. A count override without a seed keeps the live seed.
 *  Review-only hour override: `?motionHour=<int 0..23>` replaces the hour
 *  bucket used for the LIVE count derivation only (the live seed is
 *  unchanged; a seed-only URL count stays independent of hour).
 *  This module only holds the PURE part of that rule; the field extracts
 *  nonce/stamp/URL strings and calls resolveColonyConfig() (see below).
 *
 * Life cycle (one event at a time, population always 5..20)
 * ----------------------------------------------------------
 *  - Homes: twenty canonical evenly-spread home slots over the full viewport
 *    (a 5x4 grid for wide panes, its 4x5 transpose for tall panes) with fixed
 *    varied area weights HOME_WEIGHTS in 0.70..1.45 (normalized per initial
 *    subset to the coverage budget). HOME_ORDER is a nested ordering of the
 *    20 slots (evenly spread at every prefix); initial count N = 5..20 uses
 *    the first N entries. Slots are stable home indices, so cells never
 *    teleport when the population changes.
 *  - per cell: `roam` → `grow` (3.2–5.5 s) → `primed` (0.7–1.4 s) →
 *    `divide` (2.4–3.2 s) or, for a pair, `fuse` (2.6–3.6 s) → `roam`.
 *  - A `grow` starts when a roaming cell's energy reaches GROW_ENTER and the
 *    global event cooldown has elapsed. The event kind alternates between
 *    divide and fuse (seeded first kind), forced to the legal one at the
 *    bounds: count 20 → fuse (split blocked), count 5 → divide (fusion
 *    blocked). The first two committed events therefore always include one
 *    divide and one fuse (for every seed/count). A fusion partner is the
 *    nearest other cell (tie: lower id).
 *  - At the end of `grow` the cell must still hold PRIME_ENTER energy to
 *    become `primed`; after the primed hold the event phase begins.
 *  - Events are scheduled roughly every 12–22 s (grow + primed + event +
 *    5–7 s cooldown, gated by energy recovery); feeding adds energy and can
 *    start a grow immediately, so a fed cell can bring the next event
 *    forward when energy — not the cooldown — is what it is waiting for.
 *  - Division: the parent keeps its id/slot/home and keeps roaming lightly;
 *    the new daughter takes the free home farthest from the parent's home in
 *    z (tie: lower slot index). The daughter lobe starts at the parent's
 *    centre and eases to that home over the divide phase; at completion the
 *    daughter cell is created there (fresh id, r/√2, half the parent's
 *    energy) and the parent shrinks to r/√2.
 *  - Fusion: the survivor is the higher-energy cell (tie: lower id) and keeps
 *    its id/slot/home; the absorbed cell's home becomes free. Both bodies
 *    converge to the survivor's (bounds-clamped) home over the fuse phase;
 *    at completion r = sqrt(rA^2 + rB^2), energy = min(1, eA+eB) and the
 *    population decrements.
 *  - Energy: dE/dt = AMBIENT - METABOLIC * E (equilibrium 0.5), clamped to
 *    [0, 1]; starting a grow spends GROW_COST = 0.25. feed() adds CLICK_FEED
 *    (0.14) to the nearest cell immediately.
 *
 * Food, ingestion and lean (cell-realism, additive to v3)
 * -------------------------------------------------------
 *  - Food pool: <= 8 active motes, <= 6 ambient + <= 2 click pellets. Ambient
 *    motes grant 0.10 energy only at the end of DIGEST (digest -> assimilate);
 *    click pellets are cosmetic 0-energy attractors. feed() keeps its legacy
 *    behaviour (+0.14 + feedCount immediately) and also drops a click pellet
 *    at the click UV (cap 2: the oldest click pellet is replaced).
 *  - Ambient spawn: deterministic foodRng stream, mean interval 10 s at N=5
 *    tapering to 6 s at N=20 (x0.5 when < 2 ambient, floor 1.5 s), TTL 25–40 s,
 *    placed inside a 4% UV margin, clear of cells (1.45*r + food radius) and
 *    other food (0.07 z), up to 8 attempts; click pellets have TTL 12 s.
 *  - Cells claim a nearby unclaimed mote (sense radius 0.18 z) only while
 *    roaming, hungry (energy < 0.58), no satiety and no active meal. One
 *    claim per food, one food per cell; claim scan is cell slot ascending,
 *    food slot ascending. Meal stages (seconds): sense 0.5–1.0, approach
 *    1.5–4.5 (gap/0.03 clamped; speed 0.010–0.050 z/s), contact 0.2–0.5,
 *    engulf 0.7–1.2, digest 2.5–5.5, assimilate 0.3–1.0, then satiety 2.5–5.
 *    Per-claim RNG stream: hashParts(seed, 'meal', mealSerial), fixed draws
 *    sense, contact, engulf, digest, assimilate, satiety (approach is derived).
 *  - Event composition: a cell starting (or joining, for fusion) an event
 *    aborts its sense/approach/contact/engulf meal and releases the claim;
 *    digest/assimilate continue through grow/primed/divide and through the
 *    survivor side of a fusion. The absorbed cell's digesting meal settles
 *    once at fuse start (energy granted then, meal cleared). Daughters start
 *    clean. No new claim while phase !== 'roam' or while a fusion partner is
 *    committed to the pair.
 *  - Lean: lean = 0.6*clamp01(sinceMeal/25) + 0.4*clamp01((0.62-E)/0.22),
 *    so cells get lean after ~25 s without a meal or at low energy; a meal
 *    resets sinceMeal at assimilation entry. Lean lowers the roaming speed
 *    cap by up to 35% and is reported per cell in organelles.lean.
 *  - Determinism: no wall-clock / Math.random. Food and meal draws live on
 *    their own RNG streams and never consume the event RNG. seekTo() resets
 *    food/meal state and replays them exactly; feed() pellets are live-only
 *    (like feedCount) and are reset by seekTo().
 *
 * Render states
 * -------------
 *  - normal cell: `a` = body circle (radius r*sqrt(1-pseudoFrac), times the
 *    grow swell) and `b` = a small pseudopod lobe (radius r*sqrt(pseudoFrac))
 *    at a slowly orbiting offset — the lobe areas sum to the cell's budget.
 *  - dividing cell: ONE state (parent id) with two smooth-min lobes. `a` is
 *    the parent lobe at the parent's position, shrinking from the primed
 *    body radius r*(1+GROW_SWELL)*sqrt(1-pf) to r/√2; `b` is the daughter
 *    lobe, growing from radius 0 at the parent's centre (divide start) to
 *    r/√2 at the daughter's new home. At completion the new daughter id
 *    first appears exactly at the lobe `b` end position/radius.
 *  - fusing render cell: ONE state (survivor id) carrying both bodies in
 *    `a` (survivor) / `b` (absorbed); both eases to the bounds-clamped
 *    survivor home while their radii grow to the merged radius
 *    r = sqrt(rA^2+rB^2), ending coincident. The absorbed cell's separate
 *    render state disappears at fuse start.
 *  - alpha is 1 for every emitted state (handoff is geometric; see PLAN
 *    v2.1); `core`, `glow`, `hue` are deterministic functions of
 *    energy/phase/time.
 *  - `organelles` is present on every state (see CellOrganelleState): lean,
 *    nucleoid (split/mix/axis/condense), a body-local vacuole or null,
 *    granules and ribosome. For divide/fuse pair states it describes lobe A's
 *    cell (mother/survivor) plus the pair nucleoid split/mix; the daughter /
 *    absorbed lobe contributes no separate organelle summary. During reach
 *    stages (sense/approach/contact) and engulf the pseudopod lobe re-aims
 *    toward the food (contact holds it at 0.94*r); otherwise it rocks as
 *    before.
 *
 * Food render states
 * ------------------
 *  - `foodSnapshot(alpha)` returns the active motes: x/y viewport UV, r and
 *    ttl as above; age is interpolated between the previous/current step.
 *  - `posterFoodSnapshot()` replays the poster scan deterministically and
 *    returns 1–2 foods for the poster (prefers a poster divide frame that
 *    already has 1–2 active foods; otherwise caps the frame's foods to 2 or
 *    adds deterministic poster-only motes with ids 900001+). It never
 *    disturbs live state.
 *
 * Public API
 * ----------
 *   new CellColony({ seed, count, aspect, reduced? })
 *   population, setAspect(aspect)
 *   step(input?)            one fixed SIM_HZ step (dt = 1/30 s)
 *   seekTo(timeMs, input?)  reset + deterministic NEUTRAL replay to timeMs;
 *                           input (if given) applies to the final step only
 *   snapshot(alpha)         interpolated render states (alpha 1 = latest step)
 *   posterSnapshot()        composed still (at least one cell mid-divide)
 *   foodSnapshot(alpha?)    interpolated active food render states
 *   posterFoodSnapshot()    deterministic 1–2 foods for the poster frame
 *   feed(x, y, amount?)     nearest-cell feeding in UV; returns fed cell id
 *   info()                  QA summary (includes feedCount and bounded
 *                           eventLog entries appended at event completion)
 * The field owns the accumulator, rAF, DOM, input throttling and the review
 * seek scheduling. `step()`/`seekTo()` never look at wall-clock time.
 */

export const SIM_HZ = 30;
export const SIM_DT = 1 / SIM_HZ;
export const SIM_DT_MS = 1000 / SIM_HZ;
export const MIN_CELLS = 5;
export const MAX_CELLS = 20;
export const CLICK_FEED = 0.14;
/** Longest deterministic replay horizon for seekTo(): 10 minutes. */
export const MAX_SEEK_MS = 600000;

/** Session visit nonce key (owned/read by the field, documented here). */
export const VISIT_NONCE_KEY = 'km.petrol.visit';
export const SEED_QUERY_KEY = 'motionSeed';
export const COUNT_QUERY_KEY = 'motionClusters';
export const HOUR_QUERY_KEY = 'motionHour';

/**
 * Total cell area budget as a fraction of the full viewport, by INITIAL
 * count 5..20: coverage(N) = 0.14 + 0.008 * (N - 5) (v3 "smaller blobs").
 * Coverage = pi * sum(r_z^2) and is conserved for the colony's whole life
 * (division/fusion move area between cells, never add/remove it).
 */
export const COVERAGE_BY_COUNT: Readonly<Record<number, number>> = {
  5: 0.14,
  6: 0.148,
  7: 0.156,
  8: 0.164,
  9: 0.172,
  10: 0.18,
  11: 0.188,
  12: 0.196,
  13: 0.204,
  14: 0.212,
  15: 0.22,
  16: 0.228,
  17: 0.236,
  18: 0.244,
  19: 0.252,
  20: 0.26
};

export type CellPhase = 'roam' | 'grow' | 'primed' | 'divide' | 'fuse';
export type CellEventKind = 'none' | 'divide' | 'fuse';
/** Meal stage; 'none' means the cell has no active meal. */
export type IngestionStage =
  | 'none'
  | 'sense'
  | 'approach'
  | 'contact'
  | 'engulf'
  | 'digest'
  | 'assimilate';
/** 'ambient' motes grant +0.10 at digest end; 'click' pellets are cosmetic. */
export type FoodKind = 'ambient' | 'click';

/** A lobe in viewport UV: centre x/y (y up), r = height-normalised radius. */
export interface CellLobe {
  x: number;
  y: number;
  r: number;
}
/** Alias kept for the PLAN's shorthand. */
export type Lobe = CellLobe;

/** Nucleoid (genetic material) rendering hints; all deterministic. */
export interface CellNucleoidState {
  /**
   * 0..1: one body -> two daughter masses. During divide it is
   * smoothstep(0.10, 0.55, divideProgress); otherwise 0.
   */
  split: number;
  /**
   * 0..1: fusion convergence / mixing, smoothstep01(fuseProgress) during a
   * fusion; otherwise 0.
   */
  mix: number;
  /**
   * Radians, body-local orientation in z/p-space (atan2(dirY, dirX)):
   * divide: parent centre -> daughter home; fuse: survivor -> absorbed at
   * fuse start; normal/feeding cells: the pseudopod lobe direction.
   */
  axis: number;
  /** 0..1: lean condensation; identical to `lean`. */
  condense: number;
}

/**
 * Vacuole rendering hint. `x`/`y` are a body-local offset from lobe A's
 * centre in ISOTROPIC height-normalized units (the same metric as `r` and
 * the lobe radii): in an equal-aspect p-space with p = (uv.x*aspect, uv.y)
 * the vacuole centre is (a.x*aspect + vac.x, a.y + vac.y) and its radius is
 * vac.r. (Equivalent UV: (a.x + vac.x/aspect, a.y + vac.y).) x is NOT a
 * UV-x length.
 */
export interface CellVacuoleState {
  x: number;
  y: number;
  /**
   * Height-normalized radius (same metric as lobe r). > 0 for BOTH engulf
   * (fixed ~0.16 x lobe-A radius, gliding in) and digest (shrinks 0.34 ->
   * 0.20 x lobe-A radius while fill goes 1 -> 0); shrinks to 0 during
   * assimilation, when the vacuole becomes null.
   */
  r: number;
  /** 1 full (cream) -> 0 empty (clay -> grey-olive) during digestion. */
  fill: number;
  /** 0..1 transient digestive pulse, peaking at digest progress 0.8. */
  pulse: number;
}

/** Organelle rendering hints for one emitted cell state. */
export interface CellOrganelleState {
  /** 0..1 lean state (low energy or no meal for ~25 s); slows roaming. */
  lean: number;
  nucleoid: CellNucleoidState;
  /** null when no visible vacuole; for pairs it is lobe A's (mother/survivor) vacuole. */
  vacuole: CellVacuoleState | null;
  /** 0..1 storage-granule level (rises with energy, drains when lean). */
  granules: number;
  /** 0..1 ribosome haze density (denser in growth/feeding, thins when lean). */
  ribosome: number;
}

export interface CellRenderState {
  /** Lineage id (stable across the cell's life; initiator's id for events). */
  id: number;
  /** Body (or first daughter / fusion initiator body). */
  a: CellLobe;
  /** Pseudopod (or second daughter / fusion partner body). */
  b: CellLobe;
  /** 0..1 fade/birth (always 1 currently). */
  alpha: number;
  /** 0..1 nucleus hint. */
  core: number;
  /** 0..1 rim/energy strength. */
  glow: number;
  /** -1..1 subtle palette drift. */
  hue: number;
  phase: CellPhase;
  /**
   * Meal stage code 0..6: none, sense, approach, contact, engulf, digest,
   * assimilate. snapshot() snaps the whole organelle/vacuole block whenever
   * this code (or phase) differs between the two interpolated steps.
   */
  ingest: number;
  /**
   * Organelle hints (always present). For divide/fuse pair states they
   * describe lobe A's cell (mother/survivor) plus the pair nucleoid split/mix.
   */
  organelles: CellOrganelleState;
}

/**
 * One active food mote in viewport UV. x/y are viewport UV (y up); r is the
 * height-normalized radius (same metric as lobe r; in p-space radius = r and
 * centre = (x*aspect, y)); age/ttl are seconds (ttl ambient 25–40, click 12).
 */
export interface FoodRenderState {
  id: number;
  kind: FoodKind;
  x: number;
  y: number;
  r: number;
  age: number;
  ttl: number;
}

/**
 * Per-step input sampled by the field. Everything is optional; a missing
 * pointer / strength is neutral (no chemo-bias). `pointer` is in viewport UV
 * (0..1, y up) and `pointerStrength` in 0..1. If a pointer is given without
 * an explicit strength, strength defaults to 1 (same rule as the review hook).
 * Clicks do NOT move cells directly; they reach the sim via feed().
 */
export interface ColonyInput {
  pointer?: readonly [number, number];
  pointerStrength?: number;
}

export interface ColonyCellInfo {
  id: number;
  phase: CellPhase;
  /** 0..1 (equilibrium ~0.5, cap 1; grow spends 0.25; feed adds 0.14). */
  energy: number;
  /** Height-normalised base cell radius (r_z * sqrt(aspect)). */
  radius: number;
}

/** QA view of one active food (same coordinates/metrics as FoodRenderState). */
export interface ColonyFoodInfo {
  id: number;
  kind: FoodKind;
  x: number;
  y: number;
  r: number;
  age: number;
  ttl: number;
  /** Claiming cell id, or null when unclaimed. */
  claimed: number | null;
}

/** QA view of one active meal; time/duration are seconds in the current stage. */
export interface ColonyMealInfo {
  cellId: number;
  foodId: number;
  stage: IngestionStage;
  /** 0..1 progress within the current stage. */
  progress: number;
  time: number;
  duration: number;
}

/** One committed event completion, appended to ColonyInfo.eventLog. */
export interface ColonyEventLogEntry {
  /** Colony simulation time in milliseconds at completion (= simTimeMs). */
  t: number;
  type: 'divide' | 'fuse';
  /** Population before / after the pop change (info.cells length). */
  from: number;
  to: number;
}

export interface ColonyInfo {
  /** Alive cells (both fusion partners count until the fusion completes). */
  population: number;
  cells: ColonyCellInfo[];
  /** Committed event kind: 'divide'/'fuse' from grow through completion. */
  event: CellEventKind;
  /** Additive QA fields. */
  /** Current phase of the active event, or 'none'. */
  eventPhase: 'none' | 'grow' | 'primed' | 'divide' | 'fuse';
  /** Simulated seconds (steps / SIM_HZ). */
  time: number;
  /** Simulated seconds (alias of time). */
  simTime: number;
  /** Simulated milliseconds (steps * 1000 / SIM_HZ). */
  simTimeMs: number;
  /** Constant coverage budget for this colony (fraction of viewport). */
  coverage: number;
  /** Area-normalised (z-space) radius of each alive cell; pi*sum(r^2)=coverage. */
  sizes: number[];
  /** Accepted feed() calls since the last reset/seek. */
  feedCount: number;
  /** Last <=32 completed population-change events, oldest first. */
  eventLog: ColonyEventLogEntry[];
  /** Active food motes, slot order. */
  foods: ColonyFoodInfo[];
  /** Active meals, cell slot order (cells without a meal are omitted). */
  meals: ColonyMealInfo[];
  /** Alive cells currently in lean (organelles.lean >= 0.5). */
  leanCount: number;
}

export interface ColonyOptions {
  /** Non-zero uint32 seed (normalised like the old field: 0 → 1). */
  seed: number;
  /** Initial / configured count, clamped to 5..20. */
  count: number;
  /** Viewport aspect ratio (innerWidth / innerHeight). */
  aspect: number;
  /**
   * When true the colony is initialised directly into the composed poster
   * state (equivalent to replayPoster(); snapshot()/info() reflect it).
   * posterSnapshot() works either way and never disturbs live state.
   */
  reduced?: boolean;
}

/* ------------------------------------------------------------------------- */
/* Seeded configuration helpers (pure; field passes nonce/stamp/URL strings)  */
/* ------------------------------------------------------------------------- */

export interface ColonyConfigParams {
  /** Session visit nonce (sessionStorage `km.petrol.visit` or a fresh one). */
  nonce: string;
  /** Local date+hour stamp, e.g. `2026-12-14T17`. */
  stamp: string;
  /** Raw `?motionSeed=` value, or null when absent. */
  rawSeed: string | null;
  /** Raw `?motionClusters=` value, or null when absent. */
  rawCount: string | null;
  /**
   * Raw review-only `?motionHour=` value, or null/undefined when absent.
   * A valid integer 0..23 replaces the hour bucket for the LIVE count
   * derivation only; the live seed and seed-only URL counts are unaffected.
   */
  rawHour?: string | null;
}

export interface ColonyConfig {
  seed: number;
  count: number;
  /** 'live' = visit nonce + local date/hour; 'query' = any override present. */
  source: 'live' | 'query';
}

const COUNT_RANGE = MAX_CELLS - MIN_CELLS + 1; // 16

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));
const clamp01 = (value: number): number => clamp(value, 0, 1);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smoothstep01 = (value: number): number => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};
/** Hermite step between two edges: 0 below edge0, 1 above edge1. */
const smoothstepRange = (edge0: number, edge1: number, value: number): number =>
  edge1 <= edge0
    ? value >= edge1
      ? 1
      : 0
    : smoothstep01((value - edge0) / (edge1 - edge0));

const cloneLobe = (lobe: CellLobe): CellLobe => ({
  x: lobe.x,
  y: lobe.y,
  r: lobe.r
});

const lerpLobe = (from: CellLobe, to: CellLobe, t: number): CellLobe => ({
  x: lerp(from.x, to.x, t),
  y: lerp(from.y, to.y, t),
  r: lerp(from.r, to.r, t)
});

const cloneVacuole = (
  vacuole: CellVacuoleState | null
): CellVacuoleState | null =>
  vacuole
    ? {
        x: vacuole.x,
        y: vacuole.y,
        r: vacuole.r,
        fill: vacuole.fill,
        pulse: vacuole.pulse
      }
    : null;

const cloneOrganelles = (
  organelles: CellOrganelleState
): CellOrganelleState => ({
  lean: organelles.lean,
  nucleoid: {
    split: organelles.nucleoid.split,
    mix: organelles.nucleoid.mix,
    axis: organelles.nucleoid.axis,
    condense: organelles.nucleoid.condense
  },
  vacuole: cloneVacuole(organelles.vacuole),
  granules: organelles.granules,
  ribosome: organelles.ribosome
});

const lerpOrganelles = (
  from: CellOrganelleState,
  to: CellOrganelleState,
  t: number
): CellOrganelleState => {
  const fv = from.vacuole;
  const tv = to.vacuole;
  const vacuole: CellVacuoleState | null =
    fv && tv
      ? {
          x: lerp(fv.x, tv.x, t),
          y: lerp(fv.y, tv.y, t),
          r: lerp(fv.r, tv.r, t),
          fill: lerp(fv.fill, tv.fill, t),
          pulse: lerp(fv.pulse, tv.pulse, t)
        }
      : cloneVacuole(tv);
  return {
    lean: lerp(from.lean, to.lean, t),
    nucleoid: {
      split: lerp(from.nucleoid.split, to.nucleoid.split, t),
      mix: lerp(from.nucleoid.mix, to.nucleoid.mix, t),
      axis: to.nucleoid.axis,
      condense: lerp(from.nucleoid.condense, to.nucleoid.condense, t)
    },
    vacuole,
    granules: lerp(from.granules, to.granules, t),
    ribosome: lerp(from.ribosome, to.ribosome, t)
  };
};

const cloneRenderState = (entry: CellRenderState): CellRenderState => ({
  id: entry.id,
  a: cloneLobe(entry.a),
  b: cloneLobe(entry.b),
  alpha: entry.alpha,
  core: entry.core,
  glow: entry.glow,
  hue: entry.hue,
  phase: entry.phase,
  ingest: entry.ingest,
  organelles: cloneOrganelles(entry.organelles)
});

/** Numeric code for an ingestion stage, used only to snap organelle interpolation. */
const stageCode = (stage: IngestionStage): number => {
  switch (stage) {
    case 'sense':
      return 1;
    case 'approach':
      return 2;
    case 'contact':
      return 3;
    case 'engulf':
      return 4;
    case 'digest':
      return 5;
    case 'assimilate':
      return 6;
    default:
      return 0;
  }
};

/** 32-bit FNV-1a (identical to the previous field's helper). */
export function fnv1a(value: string): number {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

/** FNV-1a over parts joined with U+001F (same delimiter as the old field). */
export function hashParts(...parts: ReadonlyArray<string | number>): number {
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

/** Live visit seed: `fnv1a('seed' | nonce | stamp) || 1`. */
export function deriveLiveSeed(nonce: string, stamp: string): number {
  return (hashParts('seed', nonce, stamp) >>> 0) || 1;
}

/** Parse a review-only `?motionHour=` override (integer 0..23), else null. */
export function parseHourOverride(raw: string | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  const text = String(raw).trim();
  if (!/^\d{1,2}$/.test(text)) return null;
  const hour = Number(text);
  return hour >= 0 && hour <= 23 ? hour : null;
}

/**
 * Live visit count: `5 + fnv1a('clusters' | nonce | stamp) % 16` (5..20).
 * With a valid `hourOverride` (0..23), the stamp's hour bucket is replaced
 * by `YYYY-MM-DDTHH` for the hash (review-only motionHour support).
 */
export function deriveLiveCount(
  nonce: string,
  stamp: string,
  hourOverride: number | null = null
): number {
  let key = stamp;
  if (hourOverride !== null && Number.isFinite(hourOverride)) {
    const hh = String(clamp(Math.round(hourOverride), 0, 23)).padStart(2, '0');
    const date = stamp.length >= 10 ? stamp.slice(0, 10) : stamp;
    key = `${date}T${hh}`;
  }
  return (hashParts('clusters', nonce, key) % COUNT_RANGE) + MIN_CELLS;
}

/**
 * Seed-only review count: `5 + fnv1a('clusters' | String(seed)) % 16`.
 * Independent of the local hour stamp, so `?motionSeed=` URLs repeat.
 */
export function deriveCountFromSeed(seed: number): number {
  return (hashParts('clusters', String(seed)) % COUNT_RANGE) + MIN_CELLS;
}

/**
 * Resolve the seed + count, reproducing the previous field's rules with the
 * count range extended to 5..20 (v3). The caller (field) owns reading the
 * nonce, the local-hour stamp and the URL query; this function is pure.
 *
 *  - no overrides → live seed + live count, source 'live'
 *  - `motionSeed` digits → uint32 (0/overflow → live seed); other text is
 *    hashed; empty text → live seed
 *  - `motionClusters` numeric → rounded + clamped to 5..20
 *  - count absent + non-empty seed text → count derived from the seed alone
 *  - count absent + no/empty seed text → live count
 *  - `motionHour` 0..23 (review-only) affects the LIVE count derivation
 *    only; it never affects the live seed or a seed-only URL count
 *  - any override present (seed/count/hour) → source 'query' (even if a
 *    value fell back)
 */
export function resolveColonyConfig(params: ColonyConfigParams): ColonyConfig {
  const liveSeed = deriveLiveSeed(params.nonce, params.stamp);
  const rawSeed = params.rawSeed;
  const rawCount = params.rawCount;
  const rawHour = params.rawHour ?? null;
  const liveCount = deriveLiveCount(
    params.nonce,
    params.stamp,
    parseHourOverride(rawHour)
  );

  if (rawSeed === null && rawCount === null && rawHour === null) {
    return { seed: liveSeed, count: liveCount, source: 'live' };
  }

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

  let count: number;
  const countNumber = rawCount !== null ? Number(rawCount) : NaN;
  if (Number.isFinite(countNumber)) {
    count = clamp(Math.round(countNumber), MIN_CELLS, MAX_CELLS);
  } else if (seedText !== '') {
    count = deriveCountFromSeed(seed);
  } else {
    count = liveCount;
  }

  return { seed, count, source: 'query' };
}

/* ------------------------------------------------------------------------- */
/* Tuning                                                                    */
/* ------------------------------------------------------------------------- */

const TAU = Math.PI * 2;

/* Energy model: dE/dt = AMBIENT - METABOLIC * E → equilibrium 0.5. A cell
 * starting at INITIAL_ENERGY reaches GROW_ENTER at ~13.4 s (plan: first
 * event roughly 12–22 s after initialisation); clicks add 0.14 and decay
 * back over a few seconds, so energy is observable well below the cap. */
const ENERGY_MAX = 1;
const INITIAL_ENERGY = 0.05;
const AMBIENT_RATE = 0.09;
const METABOLIC_RATE = 0.18;
const GROW_ENTER = 0.46;
const GROW_COST = 0.25;
const PRIME_ENTER = 0.28;

/* Event timing (seconds) — plan ranges: grow 3–6, divide 2.4–3.2, fuse
 * 2.6–3.6. Primed hold and post-event cooldown are chosen so events land
 * roughly every 12–22 s. */
const GROW_MIN = 3.2;
const GROW_MAX = 5.5;
const PRIMED_MIN = 0.7;
const PRIMED_MAX = 1.4;
const DIVIDE_MIN = 2.4;
const DIVIDE_MAX = 3.2;
const FUSE_MIN = 2.6;
const FUSE_MAX = 3.6;
const COOLDOWN_MIN = 5.0;
const COOLDOWN_MAX = 7.0;
const CANCEL_COOLDOWN = 2.5;

/* Roaming */
const SPRING_OMEGA = 1.6; // rad/s (critically damped)
const SPRING_K = SPRING_OMEGA * SPRING_OMEGA;
const SPRING_C = 2 * SPRING_OMEGA; // zeta = 1
const MAX_SPEED = 0.14; // z/s
const ORBIT_PERIOD_MIN = 20; // plan: seeded periods 20–40 s
const ORBIT_PERIOD_MAX = 40;
const DRIFT_PERIOD_MIN = 45;
const DRIFT_PERIOD_MAX = 75;
const POINTER_SIGMA = 0.34; // z falloff radius
const POINTER_SHIFT = 0.05; // max z target shift
const POINTER_GAIN = 0.7;
const POINTER_SMOOTH = 0.16; // per-step smoothing

/* Geometry / separation */
const BOUNDS_PAD = 0.012; // z inset from the pane edge
const NORMAL_BOUND = 1.1; // bound factor incl. pseudopod protrusion
const DIVIDE_BOUND = 1.45; // bound factor incl. separated daughter lobes
const GROW_SWELL = 0.05; // visible radius swell at primed
const COLLISION_FACTOR = 1.04;
const COLLISION_EXTRA = 0.004; // z
const SEPARATION_ITERATIONS = 2;
const EVENT_LOG_MAX = 32;

/* Poster scan */
const POSTER_MIN_S = 8;
const POSTER_MAX_S = 240;
const POSTER_FALLBACK_S = 40;
const POSTER_PROGRESS_MIN = 0.35;
const POSTER_PROGRESS_MAX = 0.72;

/* Food ecology (cell-realism) */
const FOOD_SLOTS = 8;
const FOOD_AMBIENT_CAP = 6;
const FOOD_PELLET_CAP = 2;
const FOOD_ENERGY = 0.1;
const FOOD_RADIUS = 0.0065; // z
const FOOD_PELLET_RADIUS = 0.008; // z
const FOOD_TTL_MIN = 25; // s (ambient)
const FOOD_TTL_MAX = 40;
const FOOD_PELLET_TTL = 12; // s
const FOOD_SPAWN_MEAN_N5 = 10; // s
const FOOD_SPAWN_MEAN_N20 = 6; // s
const FOOD_SPAWN_JITTER = 0.5; // interval = mean * (1 - J + 2*J*rng) -> 0.5..1.5x
const FOOD_SPAWN_INITIAL_MIN = 0.5; // s
const FOOD_SPAWN_INITIAL_VAR = 0.7; // 0.5..1.2 s
const FOOD_SPAWN_FLOOR = 1.5; // s
const FOOD_MARGIN_UV = 0.04;
const FOOD_SPAWN_CLEARANCE = 1.45; // x cell.r
const FOOD_MIN_SEP = 0.07; // z
const FOOD_SPAWN_ATTEMPTS = 8;
const FOOD_POSTER_ID_BASE = 900001;

/* Ingestion FSM (cell-realism) */
const FOOD_SENSE_RADIUS = 0.18; // z
const FOOD_APPROACH_BASE_SPEED = 0.03; // z/s used to derive approach duration
const FOOD_APPROACH_SPEED_MIN = 0.01; // z/s
const FOOD_APPROACH_SPEED_MAX = 0.05; // z/s
const FOOD_APPROACH_CAPTURE_GAP = 0.012; // z
const FOOD_HUNGER_ENERGY = 0.58;
const FOOD_SENSE_MIN = 0.5;
const FOOD_SENSE_MAX = 1.0;
const FOOD_APPROACH_MIN = 1.5;
const FOOD_APPROACH_MAX = 4.5;
const FOOD_CONTACT_MIN = 0.2;
const FOOD_CONTACT_MAX = 0.5;
const FOOD_ENGULF_MIN = 0.7;
const FOOD_ENGULF_MAX = 1.2;
const FOOD_DIGEST_MIN = 2.5;
const FOOD_DIGEST_MAX = 5.5;
const FOOD_ASSIMILATE_MIN = 0.3;
const FOOD_ASSIMILATE_MAX = 1.0;
const FOOD_SATIETY_MIN = 2.5;
const FOOD_SATIETY_MAX = 5.0;
const FOOD_ABORT_SATIETY = 1.0; // food expired/replaced or approach failed
const FOOD_EVENT_ABORT_SATIETY = 0.5; // short pause after an event aborts a meal

/* Lean / organelle hints (cell-realism) */
const FOOD_LEAN_S = 18; // no meal ~18 s -> time-lean component saturates
const GRANULE_MEMORY_S = 25; // granule formula memory (25 s only here)
const LEAN_ENERGY_LOW = 0.4;
const LEAN_ENERGY_HIGH = 0.62;
const LEAN_TIME_WEIGHT = 0.6;
const LEAN_ENERGY_WEIGHT = 0.4;
const LEAN_SPEED_LOSS = 0.35; // roaming speed cap loss at lean = 1
const LEAN_COUNT_THRESHOLD = 0.5; // info().leanCount counts lean >= 0.5

/* ------------------------------------------------------------------------- */
/* Canonical homes (PLAN v3)                                                 */
/* ------------------------------------------------------------------------- */

/**
 * Twenty canonical evenly-spread home slots over the full viewport, indexed
 * row-major on a 5-column x 4-row grid (slot = row * 5 + col, row 0 =
 * bottom, col 0 = left):
 *   wide panes (aspect >= 1): x = 0.10 + 0.20 * col, y = 0.14 + 0.24 * row
 *   tall panes (aspect < 1):  the transposed 4x5 grid:
 *                             x = 0.14 + 0.24 * row, y = 0.10 + 0.20 * col
 * so the spread follows the long axis while the slot indices stay stable.
 */
const HOME_GRID_COLS = 5;
const HOME_GRID_ROWS = 4; // exported below for QA/evidence
export const HOME_GALLERY = { cols: HOME_GRID_COLS, rows: HOME_GRID_ROWS };
/**
 * Deterministic per-home jitter, as a fraction of the local home spacing
 * (UV). Breaks the perfect 5x4 lattice into an organic, seed-varied
 * arrangement while keeping homes evenly spread and inside the gallery
 * extent. Derived from the seed + slot, never from time or Math.random.
 */
const HOME_JITTER = 0.22;

/**
 * Nested ordering of the 20 home slots: the first N entries are the initial
 * subset for count N (N = 5..20), each prefix evenly spread in both wide and
 * tall orientations (farthest-point order after a 5-home quincunx seed:
 * four corners + centre). See .motion-review-build/living-cells/sim-design.cjs.
 */
export const HOME_ORDER: ReadonlyArray<number> = [
  0, 4, 7, 15, 19, 17, 11, 13, 1, 3, 2, 5, 6, 8, 9, 10, 12, 14, 16, 18
];

/**
 * Fixed per-home AREA weights (narrow v3 range 0.70..1.45; normalized per
 * initial subset to the coverage budget). Every prefix of HOME_ORDER has a
 * weight ratio >= 2.0, so sizes vary at every N without giant blobs.
 */
export const HOME_WEIGHTS: ReadonlyArray<number> = [
  1.45, 1.05, 1.38, 0.9, 0.7, 0.72, 1.18, 1.1, 0.95, 1.32, 0.78, 0.74, 1.4,
  1.22, 0.86, 1.3, 1.26, 1.42, 0.75, 0.8
];

/* ------------------------------------------------------------------------- */
/* Internal state types                                                      */
/* ------------------------------------------------------------------------- */

/** Per-cell ingestion state (one meal at a time). */
interface Meal {
  stage: IngestionStage;
  /** Food slot while pre-capture (sense/approach/contact); -1 afterwards. */
  foodSlot: number;
  foodId: number;
  kind: FoodKind;
  /** Seconds in the current stage. */
  timerS: number;
  /** Duration of the current stage (0 when stage is 'none'). */
  durationS: number;
  senseS: number;
  approachS: number;
  contactS: number;
  engulfS: number;
  digestS: number;
  assimilS: number;
  satietyS: number;
  /** Energy granted at digest -> assimilate (0.10 ambient / 0 click). */
  mealEnergy: number;
  /** Unit direction (z) from the cell centre to the captured food. */
  capDirX: number;
  capDirY: number;
  /** Vacuole start offset at capture, in lobe-A-radius units (<= 0.9). */
  capOffset: number;
}

/** One slot of the deterministic food pool. */
interface Food {
  active: boolean;
  slot: number;
  id: number;
  kind: FoodKind;
  /* z-space position */
  xZ: number;
  yZ: number;
  rZ: number;
  ttl: number;
  age: number;
  /** Energy granted at digest end: 0.10 ambient, 0 pellet. */
  energy: number;
  /** Claiming cell slot, or -1. */
  claim: number;
}

interface Cell {
  slot: number;
  alive: boolean;
  id: number;
  /* z-space geometry */
  homeX: number;
  homeY: number;
  posX: number;
  posY: number;
  velX: number;
  velY: number;
  /** Base cell radius in z units (area = pi * r^2, conserved). */
  r: number;
  energy: number;
  phase: CellPhase;
  phaseTime: number;
  /* seeded roaming traits */
  orbitXw: number;
  orbitYw: number;
  orbitXph: number;
  orbitYph: number;
  orbitAx: number;
  orbitAy: number;
  driftXw: number;
  driftYw: number;
  driftXph: number;
  driftYph: number;
  driftAx: number;
  driftAy: number;
  /* seeded appearance traits */
  pseudoFrac: number;
  pseudoAngle: number;
  pseudoW: number;
  pseudoPh: number;
  hueBase: number;
  huePh: number;
  meal: Meal;
  /** Seconds of post-meal satiety remaining (blocks new claims while > 0). */
  satietyS: number;
  /** Seconds since the last meal's assimilation entry (lean time component). */
  sinceMealS: number;
}

interface EventState {
  kind: 'divide' | 'fuse';
  phase: 'grow' | 'primed' | 'divide' | 'fuse';
  /** Initiator slot (parent for divide; the cell that grew for fuse). */
  slot: number;
  /** Division: free home slot chosen for the daughter (-1 for fuse). */
  daughterSlot: number;
  /** Fusion: survivor (higher energy, tie lower id) / absorbed slot. */
  survivorSlot: number;
  absorbedSlot: number;
  /** Seconds elapsed in the current phase. */
  time: number;
  /** Duration of the current phase. */
  duration: number;
  growDur: number;
  primedDur: number;
  divideDur: number;
  fuseDur: number;
  /** Cooldown applied when the event completes. */
  cooldown: number;
  /** Division: parent centre (z) when the divide phase started. */
  divideStartX: number;
  divideStartY: number;
  /** Fusion: start positions (z) of survivor body (A) and absorbed body (B). */
  startAX: number;
  startAY: number;
  startBX: number;
  startBY: number;
  /** Fusion: base radii at fuse start. */
  rA: number;
  rB: number;
  /** Fusion: visible swell factors at fuse start. */
  swellA: number;
  swellB: number;
  /** Fusion: convergence point (bounds-clamped survivor home, z). */
  targetX: number;
  targetY: number;
}

function makeMeal(): Meal {
  return {
    stage: 'none',
    foodSlot: -1,
    foodId: -1,
    kind: 'ambient',
    timerS: 0,
    durationS: 0,
    senseS: 0,
    approachS: 0,
    contactS: 0,
    engulfS: 0,
    digestS: 0,
    assimilS: 0,
    satietyS: 0,
    mealEnergy: 0,
    capDirX: 1,
    capDirY: 0,
    capOffset: 0
  };
}

function makeFood(slot: number): Food {
  return {
    active: false,
    slot,
    id: -1,
    kind: 'ambient',
    xZ: 0,
    yZ: 0,
    rZ: 0,
    ttl: 0,
    age: 0,
    energy: 0,
    claim: -1
  };
}

function makeCell(slot: number): Cell {
  return {
    slot,
    alive: false,
    id: -1,
    homeX: 0,
    homeY: 0,
    posX: 0,
    posY: 0,
    velX: 0,
    velY: 0,
    r: 0,
    energy: 0,
    phase: 'roam',
    phaseTime: 0,
    orbitXw: 1,
    orbitYw: 1,
    orbitXph: 0,
    orbitYph: 0,
    orbitAx: 0,
    orbitAy: 0,
    driftXw: 1,
    driftYw: 1,
    driftXph: 0,
    driftYph: 0,
    driftAx: 0,
    driftAy: 0,
    pseudoFrac: 0.1,
    pseudoAngle: 0,
    pseudoW: 1,
    pseudoPh: 0,
    hueBase: 0,
    huePh: 0,
    meal: makeMeal(),
    satietyS: 0,
    sinceMealS: 0
  };
}

function normalizeSeed(value: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1;
  return (Math.floor(n) >>> 0) || 1;
}

function normalizeCount(value: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 8; // safe in-range default, never below MIN_CELLS
  return clamp(Math.round(n), MIN_CELLS, MAX_CELLS);
}

function normalizeAspect(value: number): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return clamp(n, 0.1, 10);
}

/* ------------------------------------------------------------------------- */
/* CellColony                                                                */
/* ------------------------------------------------------------------------- */

export class CellColony {
  private seedValue = 1;
  private baseCount = 4;
  private aspectValue = 1;
  /** sqrt(aspect) */
  private S = 1;
  private coverageBudget = 0.32;
  private reduced = false;

  private cells: Cell[] = [];
  private foods: Food[] = [];
  private populationCount = 0;
  private nextId = 0;
  private steps = 0;
  private time = 0;

  private nextKind: 'divide' | 'fuse' = 'divide';
  private cooldown = 0;
  private eventSerial = 0;
  private event: EventState | null = null;
  private feedCountValue = 0;
  /** Last <= EVENT_LOG_MAX completed population-change events. */
  private eventLog: ColonyEventLogEntry[] = [];

  /* Food / meal deterministic streams and state. */
  private foodRng: () => number = () => 0;
  private foodSpawnTimer = 0;
  private nextFoodId = 1;
  private mealSerial = 0;

  /* Pointer chemo-bias (uv target, z-smoothed state). */
  private chemTargetX = 0.5;
  private chemTargetY = 0.5;
  private chemUvX = 0.5;
  private chemUvY = 0.5;
  private chemStrength = 0;

  /* Render interpolation: previous / current fixed-step states. */
  private prevRender: CellRenderState[] = [];
  private curRender: CellRenderState[] = [];
  private prevFoodRender: FoodRenderState[] = [];
  private curFoodRender: FoodRenderState[] = [];
  /** Bumped on any change to live state (step, feed, aspect, reset). */
  private changeVersionValue = 0;
  /** Slots of cells born on the current step (excluded from separation so
   * the new id's first rendered position is exactly the divide lobe b end). */
  private freshSlots: number[] = [];

  constructor(options: ColonyOptions) {
    const opts: Partial<ColonyOptions> = options ?? {};
    this.seedValue = normalizeSeed(opts.seed ?? 1);
    this.baseCount = normalizeCount(opts.count ?? 8);
    this.aspectValue = normalizeAspect(opts.aspect ?? 1);
    this.S = Math.sqrt(this.aspectValue);
    this.coverageBudget = COVERAGE_BY_COUNT[this.baseCount] ?? 0.196;
    this.reduced = opts.reduced === true;

    for (let slot = 0; slot < MAX_CELLS; slot += 1) {
      this.cells.push(makeCell(slot));
    }
    for (let slot = 0; slot < FOOD_SLOTS; slot += 1) {
      this.foods.push(makeFood(slot));
    }

    this.resetState();
    if (this.reduced) {
      this.replayPoster();
    }
  }

  /* ----------------------------- public API ----------------------------- */

  /** Number of alive cells (5..20). Both fuse partners count until the merge. */
  get population(): number {
    return this.populationCount;
  }

  get seed(): number {
    return this.seedValue;
  }

  /** Configured initial count (5..20). */
  get initialCount(): number {
    return this.baseCount;
  }

  get aspect(): number {
    return this.aspectValue;
  }

  /** Constant coverage budget (fraction of the full viewport). */
  get coverage(): number {
    return this.coverageBudget;
  }

  /**
   * Cheap allocation-free counters for the field loop (do NOT call info()
   * every frame): active food motes, cells with an active meal, cells at
   * lean >= 0.5, and a version counter that changes whenever live state
   * changes (step/feed/setAspect/reset).
   */
  get foodCount(): number {
    return this.activeFoodCount();
  }

  get mealCount(): number {
    let n = 0;
    for (const cell of this.cells) {
      if (cell.alive && cell.meal.stage !== 'none') n += 1;
    }
    return n;
  }

  get leanCount(): number {
    let n = 0;
    for (const cell of this.cells) {
      if (cell.alive && this.leanOf(cell) >= LEAN_COUNT_THRESHOLD) n += 1;
    }
    return n;
  }

  get changeVersion(): number {
    return this.changeVersionValue;
  }

  /** Simulated time in milliseconds (steps * 1000 / SIM_HZ). */
  get timeMs(): number {
    return this.steps * SIM_DT_MS;
  }

  /**
   * Update the viewport aspect ratio. UV positions are preserved, radii are
   * kept in z units (so the coverage budget stays exact) and therefore scale
   * by sqrt(aspect) in height-normalised terms. Homes move to their canonical
   * spots for the new orientation and the roaming spring eases cells there;
   * nothing is clamped or separated on the resize frame (no teleport). No
   * state is reset.
   */
  setAspect(aspect: number): void {
    const next = normalizeAspect(aspect);
    if (Math.abs(next - this.aspectValue) < 1e-9) {
      return;
    }
    const oldS = this.S;
    const newS = Math.sqrt(next);
    if (!(oldS > 0) || !(newS > 0) || !Number.isFinite(newS)) {
      return;
    }
    const kx = newS / oldS;
    const ky = oldS / newS;
    this.aspectValue = next;
    this.S = newS;

    /* Preserve UV positions (z *= k) so nothing teleports; homes return to
     * their canonical aspect-proportional positions and the roaming spring
     * eases the cells there. */
    for (const cell of this.cells) {
      if (!cell.alive) continue;
      cell.posX *= kx;
      cell.posY *= ky;
      cell.velX *= kx;
      cell.velY *= ky;
    }
    for (const cell of this.cells) {
      if (!cell.alive) continue;
      cell.homeX = this.homeXOf(cell.slot);
      cell.homeY = this.homeYOf(cell.slot);
    }
    if (this.event) {
      const ev = this.event;
      ev.divideStartX *= kx;
      ev.divideStartY *= ky;
      ev.startAX *= kx;
      ev.startAY *= ky;
      ev.startBX *= kx;
      ev.startBY *= ky;
      ev.targetX *= kx;
      ev.targetY *= ky;
    }
    /* Food is positioned in z units as well (its rendered radius is
     * height-normalised rZ * S), so active motes follow the same UV-preserving
     * scale as cells and stay at the same screen point across a resize. Meal
     * anchors / capture directions are body-local and need no rescale. */
    for (const food of this.foods) {
      if (!food.active) continue;
      food.xZ *= kx;
      food.yZ *= ky;
    }
    const render = this.buildRender();
    this.prevRender = render;
    this.curRender = render;
    const foods = this.buildFoodRender();
    this.prevFoodRender = foods;
    this.curFoodRender = foods;
    this.changeVersionValue += 1;
  }

  /**
   * Advance exactly one fixed SIM_HZ step (dt = 1/30 s) with the given input.
   * The field owns the accumulator; no wall-clock time is read here.
   */
  step(input: ColonyInput = {}): void {
    const dt = SIM_DT;
    this.freshSlots.length = 0;
    this.updateChemo(input);
    this.steps += 1;
    this.time = this.steps * SIM_DT;
    if (this.cooldown > 0) {
      this.cooldown = Math.max(0, this.cooldown - dt);
    }

    /* Energy: dE/dt = AMBIENT - METABOLIC * E, clamped. */
    for (const cell of this.cells) {
      if (!cell.alive) continue;
      cell.energy = clamp(
        cell.energy + (AMBIENT_RATE - METABOLIC_RATE * cell.energy) * dt,
        0,
        ENERGY_MAX
      );
    }

    /* Food lifecycle first (age/expire, spawn), then meals (claims,
     * locomotion targets, capture, energy grant), then events. A cell that
     * starts an event this step aborts its pre-capture meal inside
     * tryStartEvent(). */
    this.updateFood(dt);
    this.updateMeals(dt);

    if (this.event) {
      this.advanceEvent(dt);
    } else if (this.cooldown <= 0) {
      this.tryStartEvent();
    }

    this.moveCells(dt);
    this.separate();

    const render = this.buildRender();
    this.prevRender = this.curRender;
    this.curRender = render;
    this.prevFoodRender = this.curFoodRender;
    this.curFoodRender = this.buildFoodRender();
    this.changeVersionValue += 1;
  }

  /**
   * Reset all chronological state and deterministically replay from t = 0 to
   * timeMs with NEUTRAL input for every historical step. timeMs is clamped to
   * [0, MAX_SEEK_MS]; the state rule is "after all steps k with
   * k * SIM_DT_MS <= timeMs". An optional input snapshot applies to the
   * seek frame only: the final step (if any) is simulated with it; it never
   * reaches historical steps, so live pointer/wake/click/feed input cannot
   * leak into a seek. Returns snapshot(1) and makes prev = cur.
   */
  seekTo(timeMs: number, input?: ColonyInput): CellRenderState[] {
    this.resetState();
    const ms = Number.isFinite(timeMs) ? clamp(timeMs, 0, MAX_SEEK_MS) : 0;
    const steps = Math.min(
      Math.round((MAX_SEEK_MS / 1000) * SIM_HZ),
      Math.floor(ms / SIM_DT_MS + 1e-7)
    );
    const neutralSteps = input && steps > 0 ? steps - 1 : steps;
    for (let i = 0; i < neutralSteps; i += 1) this.step();
    if (input && steps > 0) this.step(input);
    this.prevRender = this.curRender;
    this.prevFoodRender = this.curFoodRender;
    return this.snapshot(1);
  }

  /**
   * Render states for the current step linearly interpolated from the
   * previous fixed-step state (alpha = 0) to the current one (alpha = 1).
   * Entries whose id+phase differ between the two steps snap to the current
   * state (births/deaths/phase changes never ghost). Non-finite alpha → 1.
   */
  snapshot(alpha: number = 1): CellRenderState[] {
    const a = Number.isFinite(alpha) ? clamp(alpha, 0, 1) : 1;
    return this.interpolate(a);
  }

  /**
   * Atomic poster frame: replays ONE scratch colony (neutral input, no feed)
   * until a divide is 35–72% through with >= 8 s of life, preferring a frame
   * with 1–2 active ambient foods; else the first valid divide frame / the
   * fixed fallback. Returns the composed cells AND the matching 1–2 foods
   * (real ambient motes when the frame has 1–2, else deterministic
   * poster-only ambient motes). Never disturbs live state.
   */
  posterFrame(): { cells: CellRenderState[]; foods: FoodRenderState[] } {
    const poster = new CellColony({
      seed: this.seedValue,
      count: this.baseCount,
      aspect: this.aspectValue
    });
    poster.replayPoster();
    return { cells: poster.snapshot(1), foods: poster.composePosterFoods() };
  }

  /** Composed still cells (legacy wrapper around posterFrame().cells). */
  posterSnapshot(): CellRenderState[] {
    return this.posterFrame().cells;
  }

  /**
   * Active food motes for rendering, interpolated between the previous and
   * current step age (alpha = 0..1). x/y are viewport UV, r is the
   * height-normalized radius, age/ttl are seconds. Foods that spawn or expire
   * on a step snap (present in cur only / gone from cur).
   */
  foodSnapshot(alpha: number = 1): FoodRenderState[] {
    const a = Number.isFinite(alpha) ? clamp(alpha, 0, 1) : 1;
    const out: FoodRenderState[] = [];
    for (const entry of this.curFoodRender) {
      let match: FoodRenderState | null = null;
      if (a < 1) {
        for (const candidate of this.prevFoodRender) {
          if (candidate.id === entry.id) {
            match = candidate;
            break;
          }
        }
      }
      out.push({
        id: entry.id,
        kind: entry.kind,
        x: entry.x,
        y: entry.y,
        r: entry.r,
        age: match ? lerp(match.age, entry.age, a) : entry.age,
        ttl: entry.ttl
      });
    }
    return out;
  }

  /**
   * Deterministic 1–2 foods for the composed poster. Replays the same poster
   * scan as posterSnapshot() on a scratch colony (never disturbs live state),
   * prefers a poster divide frame that already has 1–2 active foods, and
   * otherwise caps the frame's foods to two or adds deterministic poster-only
   * motes (ids 900001+). x/y viewport UV, r height-normalized radius.
   */
  posterFoodSnapshot(): FoodRenderState[] {
    return this.posterFrame().foods;
  }

  /**
   * Feed the nearest cell: x/y in viewport UV (y up); distance is measured in
   * z (so circles are round) against cell centres; ties break to the lower
   * id. Adds `amount` (default CLICK_FEED = 0.14) immediately, clamped to the
   * energy cap. Returns the fed cell's id, or -1 for invalid coordinates /
   * non-positive amount. Never changes positions or population directly.
   */
  feed(x: number, y: number, amount: number = CLICK_FEED): number {
    const ux = Number(x);
    const uy = Number(y);
    if (!Number.isFinite(ux) || !Number.isFinite(uy)) return -1;
    const amt = Number.isFinite(amount) ? amount : CLICK_FEED;
    if (!(amt > 0)) return -1;
    const S = this.S;
    const zx = ux * S;
    const zy = uy / S;
    let best: Cell | null = null;
    let bestD = Infinity;
    for (const cell of this.cells) {
      if (!cell.alive) continue;
      const dx = cell.posX - zx;
      const dy = cell.posY - zy;
      const d = dx * dx + dy * dy;
      if (
        best === null ||
        d < bestD - 1e-12 ||
        (Math.abs(d - bestD) <= 1e-12 && cell.id < best.id)
      ) {
        best = cell;
        bestD = d;
      }
    }
    if (best === null) return -1;
    best.energy = clamp(best.energy + amt, 0, ENERGY_MAX);
    this.feedCountValue += 1;
    /* Cosmetic 0-energy click pellet at the click point (cap 2, replacing
     * the oldest click pellet when full). The pellet never grants energy. */
    this.spawnClickPellet(ux, uy);
    this.curFoodRender = this.buildFoodRender();
    this.changeVersionValue += 1;
    return best.id;
  }

  /** QA summary (see ColonyInfo). Ordered by stable slot. */
  info(): ColonyInfo {
    const cells: ColonyCellInfo[] = [];
    const sizes: number[] = [];
    for (const cell of this.cells) {
      if (!cell.alive) continue;
      cells.push({
        id: cell.id,
        phase: cell.phase,
        energy: cell.energy,
        radius: cell.r * this.S
      });
      sizes.push(cell.r);
    }
    const foods: ColonyFoodInfo[] = [];
    for (let i = 0; i < FOOD_SLOTS; i += 1) {
      const food = this.foods[i];
      if (!food.active) continue;
      foods.push({
        id: food.id,
        kind: food.kind,
        x: this.uvX(food.xZ),
        y: this.uvY(food.yZ),
        r: food.rZ * this.S,
        age: food.age,
        ttl: food.ttl,
        claimed:
          food.claim >= 0 && this.cells[food.claim]
            ? this.cells[food.claim].id
            : null
      });
    }
    const meals: ColonyMealInfo[] = [];
    let leanCount = 0;
    for (const cell of this.cells) {
      if (!cell.alive) continue;
      const meal = cell.meal;
      if (meal.stage !== 'none') {
        meals.push({
          cellId: cell.id,
          foodId: meal.foodId,
          stage: meal.stage,
          progress:
            meal.durationS > 0 ? clamp01(meal.timerS / meal.durationS) : 0,
          time: meal.timerS,
          duration: meal.durationS
        });
      }
      if (this.leanOf(cell) >= LEAN_COUNT_THRESHOLD) leanCount += 1;
    }
    return {
      population: this.populationCount,
      cells,
      event: this.event ? this.event.kind : 'none',
      eventPhase: this.event ? this.event.phase : 'none',
      time: this.time,
      simTime: this.time,
      simTimeMs: this.steps * SIM_DT_MS,
      coverage: this.coverageBudget,
      sizes,
      feedCount: this.feedCountValue,
      eventLog: this.eventLog.map((entry) => ({ ...entry })),
      foods,
      meals,
      leanCount
    };
  }

  /* ----------------------------- state reset ---------------------------- */

  private resetState(): void {
    const count = this.baseCount;
    const S = Math.sqrt(this.aspectValue);
    this.S = S;

    this.steps = 0;
    this.time = 0;
    this.eventSerial = 0;
    this.event = null;
    this.cooldown = 0;
    this.nextId = count;
    this.populationCount = count;
    this.feedCountValue = 0;
    this.eventLog = [];
    this.foodRng = mulberry32(hashParts(this.seedValue, 'food'));
    this.foodSpawnTimer =
      FOOD_SPAWN_INITIAL_MIN + FOOD_SPAWN_INITIAL_VAR * this.foodRng();
    this.nextFoodId = 1;
    this.mealSerial = 0;
    for (const food of this.foods) {
      food.active = false;
      food.id = -1;
      food.kind = 'ambient';
      food.xZ = 0;
      food.yZ = 0;
      food.rZ = 0;
      food.ttl = 0;
      food.age = 0;
      food.energy = 0;
      food.claim = -1;
    }
    this.nextKind =
      (hashParts(this.seedValue, 'firstKind') & 1) === 0 ? 'divide' : 'fuse';
    this.chemTargetX = 0.5;
    this.chemTargetY = 0.5;
    this.chemUvX = 0.5;
    this.chemUvY = 0.5;
    this.chemStrength = 0;

    for (const cell of this.cells) {
      cell.alive = false;
      cell.id = -1;
      cell.energy = 0;
      cell.phase = 'roam';
      cell.phaseTime = 0;
      cell.velX = 0;
      cell.velY = 0;
      this.resetMeal(cell);
    }

    /* Canonical homes occupy stable slots: the initial subset gets ids in
     * ascending slot order, sizes come from the fixed per-home weights. */
    const subset = this.homeSubset(count);
    const weightSum = subset.reduce(
      (sum, slot) => sum + HOME_WEIGHTS[slot],
      0
    );
    const budget = COVERAGE_BY_COUNT[count] ?? 0.196;
    let id = 0;
    for (const slot of subset) {
      const r = Math.sqrt(
        (budget * HOME_WEIGHTS[slot]) / (weightSum * Math.PI)
      );
      const hx = this.homeXOf(slot);
      const hy = this.homeYOf(slot);
      const start = this.clampToBounds(hx, hy, r);
      this.initCell(
        this.cells[slot],
        slot,
        id,
        r,
        start.x,
        start.y,
        INITIAL_ENERGY
      );
      this.cells[slot].homeX = hx;
      this.cells[slot].homeY = hy;
      id += 1;
    }

    const render = this.buildRender();
    this.prevRender = render;
    this.curRender = render;
    const foods = this.buildFoodRender();
    this.prevFoodRender = foods;
    this.curFoodRender = foods;
    this.changeVersionValue += 1;
  }

  /** Seed traits for a cell from (seed, id) and fill in geometry/state. */
  private initCell(
    cell: Cell,
    slot: number,
    id: number,
    r: number,
    homeX: number,
    homeY: number,
    energy: number
  ): void {
    const rng = mulberry32(hashParts(this.seedValue, 'cell', id));
    cell.slot = slot;
    cell.alive = true;
    cell.id = id;
    cell.r = r;
    cell.homeX = homeX;
    cell.homeY = homeY;
    cell.posX = homeX;
    cell.posY = homeY;
    cell.velX = 0;
    cell.velY = 0;
    cell.energy = clamp(energy, 0, ENERGY_MAX);
    cell.phase = 'roam';
    cell.phaseTime = 0;

    cell.orbitXw = TAU / (ORBIT_PERIOD_MIN + rng() * (ORBIT_PERIOD_MAX - ORBIT_PERIOD_MIN));
    cell.orbitXph = rng() * TAU;
    cell.orbitYw = TAU / (ORBIT_PERIOD_MIN + rng() * (ORBIT_PERIOD_MAX - ORBIT_PERIOD_MIN));
    cell.orbitYph = rng() * TAU;
    cell.orbitAx = r * (0.16 + rng() * 0.08);
    cell.orbitAy = r * (0.14 + rng() * 0.07);
    cell.driftXw = TAU / (DRIFT_PERIOD_MIN + rng() * (DRIFT_PERIOD_MAX - DRIFT_PERIOD_MIN));
    cell.driftYw = TAU / (DRIFT_PERIOD_MIN + rng() * (DRIFT_PERIOD_MAX - DRIFT_PERIOD_MIN));
    cell.driftXph = rng() * TAU;
    cell.driftYph = rng() * TAU;
    cell.driftAx = r * (0.04 + rng() * 0.04);
    cell.driftAy = r * (0.04 + rng() * 0.03);
    cell.pseudoFrac = 0.08 + rng() * 0.04;
    cell.pseudoAngle = rng() * TAU;
    cell.pseudoW = TAU / (9 + rng() * 7);
    cell.pseudoPh = rng() * TAU;
    cell.hueBase = rng() * 2 - 1;
    cell.huePh = rng() * TAU;
    this.resetMeal(cell);
  }

  /* ------------------------------- input -------------------------------- */

  private updateChemo(input: ColonyInput | undefined): void {
    let targetStrength = 0;
    let hasPointer = false;
    let px = this.chemTargetX;
    let py = this.chemTargetY;
    const pointer = input ? input.pointer : undefined;
    if (pointer && pointer.length >= 2) {
      const x = Number(pointer[0]);
      const y = Number(pointer[1]);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        px = clamp01(x);
        py = clamp01(y);
        hasPointer = true;
      }
    }
    const rawStrength = input ? input.pointerStrength : undefined;
    if (rawStrength !== undefined && rawStrength !== null) {
      const s = Number(rawStrength);
      targetStrength = Number.isFinite(s) ? clamp01(s) : 0;
    } else if (hasPointer) {
      targetStrength = 1;
    }
    if (hasPointer) {
      this.chemTargetX = px;
      this.chemTargetY = py;
    }
    const k = POINTER_SMOOTH;
    this.chemStrength += (targetStrength - this.chemStrength) * k;
    this.chemUvX += (this.chemTargetX - this.chemUvX) * k;
    this.chemUvY += (this.chemTargetY - this.chemUvY) * k;
  }

  /* ------------------------- food / ingestion FSM ------------------------ */

  private resetMeal(cell: Cell): void {
    const m = cell.meal;
    m.stage = 'none';
    m.foodSlot = -1;
    m.foodId = -1;
    m.kind = 'ambient';
    m.timerS = 0;
    m.durationS = 0;
    m.senseS = 0;
    m.approachS = 0;
    m.contactS = 0;
    m.engulfS = 0;
    m.digestS = 0;
    m.assimilS = 0;
    m.satietyS = 0;
    m.mealEnergy = 0;
    m.capDirX = 1;
    m.capDirY = 0;
    m.capOffset = 0;
    cell.satietyS = 0;
    cell.sinceMealS = 0;
  }

  /** 0..1 lean: no meal for ~18 s (FOOD_LEAN_S) OR low energy; a meal resets the timer. */
  private leanOf(cell: Cell): number {
    const e = clamp01(cell.energy / ENERGY_MAX);
    const energyLean = clamp01(
      (LEAN_ENERGY_HIGH - e) / (LEAN_ENERGY_HIGH - LEAN_ENERGY_LOW)
    );
    const timeLean = clamp01(cell.sinceMealS / FOOD_LEAN_S);
    return clamp01(
      LEAN_TIME_WEIGHT * timeLean + LEAN_ENERGY_WEIGHT * energyLean
    );
  }

  /** Clear a cell's meal without touching food claims (caller handles). */
  private clearMeal(cell: Cell, satiety: number): void {
    const m = cell.meal;
    m.stage = 'none';
    m.foodSlot = -1;
    m.foodId = -1;
    m.timerS = 0;
    m.durationS = 0;
    m.capDirX = 1;
    m.capDirY = 0;
    m.capOffset = 0;
    if (satiety > 0) cell.satietyS = Math.max(cell.satietyS, satiety);
  }

  /**
   * Release a food's claim; if the claimant is still pre-capture
   * (sense/approach/contact) its meal is aborted and it gets satiety.
   */
  private detachFood(food: Food, satiety: number): void {
    const claimSlot = food.claim;
    food.claim = -1;
    if (claimSlot < 0) return;
    const cell = this.cells[claimSlot];
    if (!cell || !cell.alive) return;
    const m = cell.meal;
    if (
      m.foodSlot === food.slot &&
      (m.stage === 'sense' || m.stage === 'approach' || m.stage === 'contact')
    ) {
      this.clearMeal(cell, satiety);
    }
  }

  /**
   * Abort a PRE-CAPTURE meal (sense/approach/contact), releasing its food
   * claim when one is held. Engulf is post-capture and continues through
   * grow/primed/divide; digest/assimilation continue too.
   */
  private abortPreCaptureMeal(cell: Cell, satiety: number): void {
    const m = cell.meal;
    if (m.stage !== 'sense' && m.stage !== 'approach' && m.stage !== 'contact') {
      return;
    }
    if (m.foodSlot >= 0) {
      const food = this.foods[m.foodSlot];
      if (food && food.active && food.claim === cell.slot) food.claim = -1;
    }
    this.clearMeal(cell, satiety);
  }

  /**
   * Settle the absorbed cell's meal once at fuse start: a digesting meal
   * (or an engulf that is still in progress at fuse start) grants its
   * mealEnergy now and is cleared (granted exactly once); an assimilating
   * meal was already granted at digest end and is just cleared. Pre-capture
   * sense/approach/contact were aborted at event start.
   */
  private settleMealForFuse(cell: Cell): void {
    const m = cell.meal;
    if (m.stage === 'none') return;
    if (m.stage === 'engulf' || m.stage === 'digest') {
      this.grantMealEnergy(cell);
      cell.sinceMealS = 0;
      this.clearMeal(cell, 0);
      return;
    }
    if (m.stage === 'assimilate') {
      cell.sinceMealS = 0;
      this.clearMeal(cell, 0);
      return;
    }
    this.abortPreCaptureMeal(cell, 0);
  }

  /** Grant the current meal's energy once (ambient 0.10; pellet 0). */
  private grantMealEnergy(cell: Cell): void {
    const amount = cell.meal.mealEnergy;
    if (!(amount > 0)) return;
    cell.energy = clamp(cell.energy + amount, 0, ENERGY_MAX);
  }

  private foodFreeSlot(): number {
    for (let i = 0; i < FOOD_SLOTS; i += 1) {
      if (!this.foods[i].active) return i;
    }
    return -1;
  }

  private activeFoodCount(): number {
    let n = 0;
    for (let i = 0; i < FOOD_SLOTS; i += 1) {
      if (this.foods[i].active) n += 1;
    }
    return n;
  }

  private ambientFoodCount(): number {
    let n = 0;
    for (let i = 0; i < FOOD_SLOTS; i += 1) {
      const f = this.foods[i];
      if (f.active && f.kind === 'ambient') n += 1;
    }
    return n;
  }

  private clickFoodCount(): number {
    let n = 0;
    for (let i = 0; i < FOOD_SLOTS; i += 1) {
      const f = this.foods[i];
      if (f.active && f.kind === 'click') n += 1;
    }
    return n;
  }

  /** Mean ambient spawn interval tapering with the configured (initial) count. */
  private meanFoodSpawnInterval(): number {
    const t = clamp01(
      (this.baseCount - MIN_CELLS) / (MAX_CELLS - MIN_CELLS)
    );
    return lerp(FOOD_SPAWN_MEAN_N5, FOOD_SPAWN_MEAN_N20, t);
  }

  /**
   * Drop a cosmetic click pellet at the click UV. A "free slot" means BOTH
   * total active foods < 8 AND click count < 2; then a new pellet spawns in a
   * free food slot. Otherwise replace ONLY the oldest UNCLAIMED click pellet
   * (if every click pellet is claimed, or there is none unclaimed, skip).
   * Pellets keep no energy; no clearance/eligibility checks: the click
   * position is used as is.
   */
  private spawnClickPellet(uvx: number, uvy: number): void {
    let slot = -1;
    if (
      this.activeFoodCount() < FOOD_SLOTS &&
      this.clickFoodCount() < FOOD_PELLET_CAP
    ) {
      slot = this.foodFreeSlot();
    } else {
      for (let i = 0; i < FOOD_SLOTS; i += 1) {
        const f = this.foods[i];
        if (!f.active || f.kind !== 'click' || f.claim !== -1) continue;
        if (slot < 0 || f.age > this.foods[slot].age + 1e-9) slot = i;
      }
      /* No unclaimed click pellet to replace: skip the pellet (the click's
       * +0.14 energy and feedCount increment still happened in feed()). */
      if (slot < 0) return;
      this.detachFood(this.foods[slot], FOOD_ABORT_SATIETY);
    }
    if (slot < 0) return;
    const S = this.S;
    const f = this.foods[slot];
    f.active = true;
    f.kind = 'click';
    f.id = this.nextFoodId;
    this.nextFoodId += 1;
    f.xZ = clamp01(uvx) * S;
    f.yZ = clamp01(uvy) / S;
    f.rZ = FOOD_PELLET_RADIUS;
    f.ttl = FOOD_PELLET_TTL;
    f.age = 0;
    f.energy = 0;
    f.claim = -1;
  }

  /**
   * Age active foods and expire them (releasing claims), then advance the
   * spawn timer and possibly place one ambient mote. Deterministic draws:
   * attempts draw (u, v) twice per try; success draws ttl; the reschedule
   * draws one interval value every time the timer elapses.
   */
  private updateFood(dt: number): void {
    for (let i = 0; i < FOOD_SLOTS; i += 1) {
      const f = this.foods[i];
      if (!f.active) continue;
      f.age += dt;
      if (f.age >= f.ttl) {
        this.detachFood(f, FOOD_ABORT_SATIETY);
        f.active = false;
        f.claim = -1;
        f.id = -1;
      }
    }

    this.foodSpawnTimer -= dt;
    if (this.foodSpawnTimer > 0) return;

    if (
      this.activeFoodCount() < FOOD_SLOTS &&
      this.ambientFoodCount() < FOOD_AMBIENT_CAP
    ) {
      this.trySpawnAmbientFood();
    }
    let interval =
      this.meanFoodSpawnInterval() *
      (1 - FOOD_SPAWN_JITTER + 2 * FOOD_SPAWN_JITTER * this.foodRng());
    if (this.ambientFoodCount() < 2) interval *= 0.5;
    this.foodSpawnTimer = Math.max(FOOD_SPAWN_FLOOR, interval);
  }

  private trySpawnAmbientFood(): boolean {
    const slot = this.foodFreeSlot();
    if (slot < 0) return false;
    const S = this.S;
    const margin = FOOD_MARGIN_UV;
    for (let attempt = 0; attempt < FOOD_SPAWN_ATTEMPTS; attempt += 1) {
      const u = this.foodRng();
      const v = this.foodRng();
      const uvx = margin + u * (1 - 2 * margin);
      const uvy = margin + v * (1 - 2 * margin);
      const xZ = uvx * S;
      const yZ = uvy / S;
      let ok = true;
      for (const cell of this.cells) {
        if (!cell.alive) continue;
        const dx = cell.posX - xZ;
        const dy = cell.posY - yZ;
        const minD = cell.r * FOOD_SPAWN_CLEARANCE + FOOD_RADIUS;
        if (dx * dx + dy * dy < minD * minD) {
          ok = false;
          break;
        }
      }
      if (ok) {
        const sep2 = FOOD_MIN_SEP * FOOD_MIN_SEP;
        for (let j = 0; j < FOOD_SLOTS; j += 1) {
          const f = this.foods[j];
          if (!f.active) continue;
          const dx = f.xZ - xZ;
          const dy = f.yZ - yZ;
          if (dx * dx + dy * dy < sep2) {
            ok = false;
            break;
          }
        }
      }
      if (!ok) continue;
      const ttl = lerp(FOOD_TTL_MIN, FOOD_TTL_MAX, this.foodRng());
      const f = this.foods[slot];
      f.active = true;
      f.kind = 'ambient';
      f.id = this.nextFoodId;
      this.nextFoodId += 1;
      f.xZ = xZ;
      f.yZ = yZ;
      f.rZ = FOOD_RADIUS;
      f.ttl = ttl;
      f.age = 0;
      f.energy = FOOD_ENERGY;
      f.claim = -1;
      return true;
    }
    return false;
  }

  /** Gap between a cell's body edge and a food edge (z; can be negative). */
  private foodGap(cell: Cell, food: Food): number {
    const bodyR = cell.r * Math.sqrt(1 - cell.pseudoFrac);
    const dx = food.xZ - cell.posX;
    const dy = food.yZ - cell.posY;
    return Math.sqrt(dx * dx + dy * dy) - (bodyR + food.rZ);
  }

  private canClaim(cell: Cell): boolean {
    if (cell.phase !== 'roam') return false;
    if (cell.meal.stage !== 'none') return false;
    if (cell.satietyS > 0) return false;
    if (cell.energy >= FOOD_HUNGER_ENERGY) return false;
    const ev = this.event;
    if (
      ev &&
      ev.kind === 'fuse' &&
      (ev.survivorSlot === cell.slot || ev.absorbedSlot === cell.slot)
    ) {
      return false; /* committed fusion pair: no new claims */
    }
    return true;
  }

  /** Nearest unclaimed food inside the sense radius (tie salt → deterministic). */
  private pickFoodFor(cell: Cell): Food | null {
    let best: Food | null = null;
    let bestScore = Infinity;
    const r2 = FOOD_SENSE_RADIUS * FOOD_SENSE_RADIUS;
    for (let j = 0; j < FOOD_SLOTS; j += 1) {
      const f = this.foods[j];
      if (!f.active || f.claim !== -1) continue;
      const dx = f.xZ - cell.posX;
      const dy = f.yZ - cell.posY;
      const d2 = dx * dx + dy * dy;
      if (d2 > r2) continue;
      const salt = ((((cell.slot * 7 + j * 13) % 17) / 17) * 1e-6);
      const score = d2 + salt;
      if (score < bestScore) {
        bestScore = score;
        best = f;
      }
    }
    return best;
  }

  /** Claim a food and start a meal (RNG stream: seed + meal serial). */
  private claimFood(cell: Cell, food: Food): void {
    const rng = mulberry32(hashParts(this.seedValue, 'meal', this.mealSerial));
    this.mealSerial += 1;
    /* Fixed draw order (matches the documented meal RNG contract). */
    const senseS = lerp(FOOD_SENSE_MIN, FOOD_SENSE_MAX, rng());
    const contactS = lerp(FOOD_CONTACT_MIN, FOOD_CONTACT_MAX, rng());
    const engulfS = lerp(FOOD_ENGULF_MIN, FOOD_ENGULF_MAX, rng());
    const digestS = lerp(FOOD_DIGEST_MIN, FOOD_DIGEST_MAX, rng());
    const assimilS = lerp(FOOD_ASSIMILATE_MIN, FOOD_ASSIMILATE_MAX, rng());
    const satietyS = lerp(FOOD_SATIETY_MIN, FOOD_SATIETY_MAX, rng());
    const gap = this.foodGap(cell, food);
    const approachS = clamp(
      gap / FOOD_APPROACH_BASE_SPEED,
      FOOD_APPROACH_MIN,
      FOOD_APPROACH_MAX
    );
    const m = cell.meal;
    m.stage = 'sense';
    m.timerS = 0;
    m.durationS = senseS;
    m.senseS = senseS;
    m.approachS = approachS;
    m.contactS = contactS;
    m.engulfS = engulfS;
    m.digestS = digestS;
    m.assimilS = assimilS;
    m.satietyS = satietyS;
    m.foodSlot = food.slot;
    m.foodId = food.id;
    m.kind = food.kind;
    m.mealEnergy = food.energy;
    m.capDirX = 1;
    m.capDirY = 0;
    m.capOffset = 0;
    food.claim = cell.slot;
  }

  private enterApproach(cell: Cell): void {
    const m = cell.meal;
    m.stage = 'approach';
    m.timerS = 0;
    m.durationS = m.approachS;
  }

  /** Contact finished: remove the food, remember the vacuole anchor, engulf. */
  private captureFood(cell: Cell): void {
    const m = cell.meal;
    const food = m.foodSlot >= 0 ? this.foods[m.foodSlot] : null;
    if (!food || !food.active || food.claim !== cell.slot) {
      /* Target vanished before capture (defensive; updateFood should have
       * aborted the meal already). */
      this.abortPreCaptureMeal(cell, FOOD_ABORT_SATIETY);
      return;
    }
    const dx = food.xZ - cell.posX;
    const dy = food.yZ - cell.posY;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > 1e-9) {
      m.capDirX = dx / d;
      m.capDirY = dy / d;
    } else {
      m.capDirX = 1;
      m.capDirY = 0;
    }
    const bodyR = cell.r * Math.sqrt(1 - cell.pseudoFrac);
    m.capOffset = bodyR > 1e-9 ? Math.min(0.9, d / bodyR) : 0.9;
    m.mealEnergy = food.energy;
    m.kind = food.kind;
    m.foodId = food.id;
    food.active = false;
    food.claim = -1;
    food.id = -1;
    m.foodSlot = -1;
    m.stage = 'engulf';
    m.timerS = 0;
    m.durationS = m.engulfS;
  }

  /**
   * Advance every active meal (cell slot order), then let eligible cells
   * claim (cell slot order, nearest food in sense radius). Runs before the
   * event FSM each step: energy from digest->assimilate is granted here.
   */
  private updateMeals(dt: number): void {
    for (let i = 0; i < MAX_CELLS; i += 1) {
      const cell = this.cells[i];
      if (!cell.alive) continue;
      if (cell.satietyS > 0) cell.satietyS = Math.max(0, cell.satietyS - dt);
      cell.sinceMealS += dt;
      const m = cell.meal;
      if (m.stage === 'none') continue;
      m.timerS += dt;
      switch (m.stage) {
        case 'sense':
          if (m.timerS >= m.senseS) this.enterApproach(cell);
          break;
        case 'approach':
          if (m.timerS >= m.approachS) {
            const food = m.foodSlot >= 0 ? this.foods[m.foodSlot] : null;
            const valid =
              !!food && food.active && food.claim === cell.slot;
            if (
              valid &&
              food &&
              this.foodGap(cell, food) <= FOOD_APPROACH_CAPTURE_GAP
            ) {
              m.stage = 'contact';
              m.timerS = 0;
              m.durationS = m.contactS;
            } else {
              this.abortPreCaptureMeal(cell, FOOD_ABORT_SATIETY);
            }
          }
          break;
        case 'contact':
          if (m.timerS >= m.contactS) this.captureFood(cell);
          break;
        case 'engulf':
          if (m.timerS >= m.engulfS) {
            m.stage = 'digest';
            m.timerS = 0;
            m.durationS = m.digestS;
          }
          break;
        case 'digest':
          if (m.timerS >= m.digestS) {
            this.grantMealEnergy(cell);
            cell.sinceMealS = 0;
            m.stage = 'assimilate';
            m.timerS = 0;
            m.durationS = m.assimilS;
          }
          break;
        case 'assimilate':
          if (m.timerS >= m.assimilS) {
            cell.satietyS = Math.max(cell.satietyS, m.satietyS);
            cell.sinceMealS = 0;
            this.clearMeal(cell, 0);
          }
          break;
        default:
          break;
      }
    }

    for (let i = 0; i < MAX_CELLS; i += 1) {
      const cell = this.cells[i];
      if (!cell.alive) continue;
      if (!this.canClaim(cell)) continue;
      const food = this.pickFoodFor(cell);
      if (!food) continue;
      this.claimFood(cell, food);
    }
  }

  /* ----------------------------- event FSM ------------------------------ */

  private advanceEvent(dt: number): void {
    const ev = this.event;
    if (!ev) return;
    const init = this.cells[ev.slot];
    if (!init.alive) {
      this.event = null;
      return;
    }
    ev.time += dt;
    init.phaseTime = ev.time;

    if (ev.phase === 'grow') {
      if (ev.time >= ev.duration) {
        if (init.energy >= PRIME_ENTER) {
          ev.phase = 'primed';
          ev.time = 0;
          ev.duration = ev.primedDur;
          init.phase = 'primed';
          init.phaseTime = 0;
        } else {
          this.cancelEvent(ev);
        }
      }
      return;
    }

    if (ev.phase === 'primed') {
      if (ev.time >= ev.duration) {
        ev.time = 0;
        init.phaseTime = 0;
        if (ev.kind === 'divide') {
          ev.phase = 'divide';
          ev.duration = ev.divideDur;
          ev.divideStartX = init.posX;
          ev.divideStartY = init.posY;
          init.phase = 'divide';
        } else {
          const survivor = this.cells[ev.survivorSlot];
          const absorbed = this.cells[ev.absorbedSlot];
          if (
            !survivor ||
            !absorbed ||
            !survivor.alive ||
            !absorbed.alive ||
            survivor === absorbed
          ) {
            this.cancelEvent(ev);
            return;
          }
          /* The absorbed cell's digesting meal settles once at fuse start
           * (energy granted now); an assimilating meal was already granted.
           * The survivor's meal continues through the fusion. */
          this.settleMealForFuse(absorbed);
          /* Visible swell at fuse start (the initiator is still primed). */
          const swellA = this.cellSwell(survivor);
          const swellB = this.cellSwell(absorbed);
          ev.phase = 'fuse';
          ev.duration = ev.fuseDur;
          ev.startAX = survivor.posX;
          ev.startAY = survivor.posY;
          ev.startBX = absorbed.posX;
          ev.startBY = absorbed.posY;
          ev.rA = survivor.r;
          ev.rB = absorbed.r;
          ev.swellA = swellA;
          ev.swellB = swellB;
          const rSurv = Math.sqrt(ev.rA * ev.rA + ev.rB * ev.rB);
          const target = this.clampToBounds(
            this.homeXOf(survivor.slot),
            this.homeYOf(survivor.slot),
            rSurv
          );
          ev.targetX = target.x;
          ev.targetY = target.y;
          survivor.phase = 'fuse';
          survivor.phaseTime = 0;
          absorbed.phase = 'fuse';
          absorbed.phaseTime = 0;
        }
      }
      return;
    }

    if (ev.phase === 'divide') {
      if (ev.time >= ev.duration) {
        this.completeDivide(ev);
      }
      return;
    }

    /* fuse: drive both bodies toward the convergence point. */
    const survivor = this.cells[ev.survivorSlot];
    const absorbed = this.cells[ev.absorbedSlot];
    if (!survivor || !absorbed || !survivor.alive || !absorbed.alive) {
      this.cancelEvent(ev);
      return;
    }
    survivor.phaseTime = ev.time;
    absorbed.phaseTime = ev.time;
    const p = clamp(ev.time / ev.duration, 0, 1);
    const e = smoothstep01(p);
    survivor.posX = lerp(ev.startAX, ev.targetX, e);
    survivor.posY = lerp(ev.startAY, ev.targetY, e);
    absorbed.posX = lerp(ev.startBX, ev.targetX, e);
    absorbed.posY = lerp(ev.startBY, ev.targetY, e);
    survivor.velX = 0;
    survivor.velY = 0;
    absorbed.velX = 0;
    absorbed.velY = 0;
    if (ev.time >= ev.duration) {
      this.completeFuse(ev);
    }
  }

  private tryStartEvent(): void {
    if (this.event || this.cooldown > 0) return;

    /* Highest energy eligible roaming cell; tie → lower id. */
    let chosen: Cell | null = null;
    for (const cell of this.cells) {
      if (!cell.alive || cell.phase !== 'roam' || cell.energy < GROW_ENTER) {
        continue;
      }
      if (
        chosen === null ||
        cell.energy > chosen.energy + 1e-12 ||
        (Math.abs(cell.energy - chosen.energy) <= 1e-12 && cell.id < chosen.id)
      ) {
        chosen = cell;
      }
    }
    if (!chosen) return;

    const serial = this.eventSerial + 1;
    this.eventSerial = serial;
    const rng = mulberry32(hashParts(this.seedValue, 'event', serial));
    const growDur = lerp(GROW_MIN, GROW_MAX, rng());
    const primedDur = lerp(PRIMED_MIN, PRIMED_MAX, rng());
    const divideDur = lerp(DIVIDE_MIN, DIVIDE_MAX, rng());
    const fuseDur = lerp(FUSE_MIN, FUSE_MAX, rng());
    const cooldown = lerp(COOLDOWN_MIN, COOLDOWN_MAX, rng());

    let kind: 'divide' | 'fuse' = this.nextKind;
    if (kind === 'fuse' && this.populationCount <= MIN_CELLS) {
      kind = 'divide'; // fusion blocked at the floor
    }
    if (kind === 'divide' && this.populationCount >= MAX_CELLS) {
      kind = 'fuse'; // split blocked at the ceiling
    }
    let partner: Cell | null = null;
    let survivorSlot = -1;
    let absorbedSlot = -1;
    let daughterSlot = -1;
    if (kind === 'fuse') {
      partner = this.pickFusePartner(chosen);
      if (!partner) {
        kind = 'divide';
      } else {
        /* Survivor: higher energy; tie → lower id. */
        const chosenWins =
          chosen.energy > partner.energy + 1e-12 ||
          (Math.abs(chosen.energy - partner.energy) <= 1e-12 &&
            chosen.id < partner.id);
        survivorSlot = chosenWins ? chosen.slot : partner.slot;
        absorbedSlot = chosenWins ? partner.slot : chosen.slot;
      }
    }
    if (kind === 'divide') {
      daughterSlot = this.pickDaughterSlot(chosen.slot);
      if (daughterSlot < 0) return; // no free home (pop >= 20 is forced fuse)
    }

    /* Starting an event (or joining a fusion pair) aborts a pre-capture meal
     * and releases its claim; digest/assimilation continue. */
    this.abortPreCaptureMeal(chosen, FOOD_EVENT_ABORT_SATIETY);
    if (kind === 'fuse' && partner) {
      this.abortPreCaptureMeal(partner, FOOD_EVENT_ABORT_SATIETY);
    }

    this.nextKind = kind === 'divide' ? 'fuse' : 'divide';

    /* Spend the grow cost and commit the event. */
    chosen.energy = Math.max(0, chosen.energy - GROW_COST);
    chosen.phase = 'grow';
    chosen.phaseTime = 0;
    this.event = {
      kind,
      phase: 'grow',
      slot: chosen.slot,
      daughterSlot,
      survivorSlot,
      absorbedSlot,
      time: 0,
      duration: growDur,
      growDur,
      primedDur,
      divideDur,
      fuseDur,
      cooldown,
      divideStartX: 0,
      divideStartY: 0,
      startAX: 0,
      startAY: 0,
      startBX: 0,
      startBY: 0,
      rA: chosen.r,
      rB: 0,
      swellA: 1,
      swellB: 1,
      targetX: 0,
      targetY: 0
    };
  }

  /** Free home farthest from the parent's canonical home in z (tie lower slot). */
  private pickDaughterSlot(parentSlot: number): number {
    const px = this.homeXOf(parentSlot);
    const py = this.homeYOf(parentSlot);
    let best = -1;
    let bestD = -1;
    for (let slot = 0; slot < MAX_CELLS; slot += 1) {
      if (this.cells[slot].alive) continue;
      const dx = this.homeXOf(slot) - px;
      const dy = this.homeYOf(slot) - py;
      const d = dx * dx + dy * dy;
      if (d > bestD + 1e-12) {
        bestD = d;
        best = slot;
      }
    }
    return best;
  }

  private cancelEvent(ev: EventState): void {
    const init = this.cells[ev.slot];
    if (init && init.alive) {
      init.phase = 'roam';
      init.phaseTime = 0;
    }
    if (ev.kind === 'fuse') {
      for (const slot of [ev.survivorSlot, ev.absorbedSlot]) {
        const cell = slot >= 0 ? this.cells[slot] : null;
        if (cell && cell.alive && cell.phase === 'fuse') {
          cell.phase = 'roam';
          cell.phaseTime = 0;
        }
      }
    }
    this.event = null;
    this.cooldown = Math.max(this.cooldown, CANCEL_COOLDOWN);
  }

  private completeDivide(ev: EventState): void {
    const init = this.cells[ev.slot];
    if (!init || !init.alive) {
      this.event = null;
      return;
    }
    let slot = ev.daughterSlot;
    if (slot < 0 || slot >= MAX_CELLS || this.cells[slot].alive) {
      slot = this.firstFreeSlot();
    }
    const rD = init.r / Math.SQRT2;
    const parentEnergy = init.energy;

    /* Parent keeps its id/slot/home and its current (roaming) position; the
     * end of lobe `a` matches this exactly. */
    init.r = rD;
    init.phase = 'roam';
    init.phaseTime = 0;
    init.energy = parentEnergy * 0.5;
    init.homeX = this.homeXOf(init.slot);
    init.homeY = this.homeYOf(init.slot);
    this.clampCell(init);

    /* New daughter: fresh id, half the parent's energy, at the end position
     * of lobe `b` (the bounds-clamped canonical home of the chosen slot). */
    if (slot >= 0) {
      const daughter = this.cells[slot];
      const id = this.nextId;
      this.nextId += 1;
      const target = this.divideHome(slot, rD);
      this.initCell(
        daughter,
        slot,
        id,
        rD,
        target.x,
        target.y,
        parentEnergy * 0.5
      );
      daughter.homeX = this.homeXOf(slot);
      daughter.homeY = this.homeYOf(slot);
      daughter.posX = target.x;
      daughter.posY = target.y;
      daughter.velX = 0;
      daughter.velY = 0;
      this.clampCell(daughter);
      this.freshSlots.push(slot);
      const from = this.populationCount;
      this.populationCount += 1;
      this.pushEventLog('divide', from, this.populationCount);
    }

    this.event = null;
    this.cooldown = ev.cooldown;
  }

  private completeFuse(ev: EventState): void {
    const survivor = this.cells[ev.survivorSlot];
    const absorbed = this.cells[ev.absorbedSlot];
    if (!survivor || !absorbed || !survivor.alive || !absorbed.alive) {
      this.event = null;
      return;
    }
    const rSurv = Math.sqrt(ev.rA * ev.rA + ev.rB * ev.rB);
    const energy = Math.min(ENERGY_MAX, survivor.energy + absorbed.energy);
    const from = this.populationCount;

    /* Survivor keeps its id/slot/home and lands exactly at the end position
     * of the rendered lobe pair. */
    survivor.r = rSurv;
    survivor.energy = energy;
    survivor.phase = 'roam';
    survivor.phaseTime = 0;
    survivor.posX = ev.targetX;
    survivor.posY = ev.targetY;
    survivor.velX = 0;
    survivor.velY = 0;
    survivor.homeX = this.homeXOf(survivor.slot);
    survivor.homeY = this.homeYOf(survivor.slot);

    absorbed.alive = false;
    absorbed.id = -1;
    absorbed.phase = 'roam';
    absorbed.phaseTime = 0;
    absorbed.energy = 0;
    absorbed.velX = 0;
    absorbed.velY = 0;
    absorbed.r = 0;
    this.clearMeal(absorbed, 0);
    this.populationCount -= 1;

    this.clampCell(survivor);
    /* On the completion frame the survivor body sits exactly at the merged
     * lobe end; let separation settle it on following steps, not this one. */
    this.freshSlots.push(survivor.slot);
    this.pushEventLog('fuse', from, this.populationCount);
    this.event = null;
    this.cooldown = ev.cooldown;
  }

  /**
   * Quadrant (0 BL, 1 BR, 2 TL, 3 TR) holding a slot's canonical home for the
   * current aspect. Fusion partner choice uses it to avoid absorbing the last
   * remaining home occupant of a quadrant (QA dead-quadrant guard).
   */
  private homeQuadrant(slot: number): number {
    const f = this.homeFractions(slot);
    return (f.x < 0.5 ? 0 : 1) + (f.y < 0.5 ? 0 : 2);
  }

  /**
   * Nearest other cell that is safe to absorb: the absorbed cell's home
   * quadrant must keep at least one other alive cell after the fusion (the
   * survivor stays in its own home). Falls back to the plain nearest cell when
   * no safe partner exists (degenerate layouts). Distance ties → lower id.
   */
  private pickFusePartner(chosen: Cell): Cell | null {
    const counts = [0, 0, 0, 0];
    for (const cell of this.cells) {
      if (cell.alive) counts[this.homeQuadrant(cell.slot)] += 1;
    }
    let best: Cell | null = null;
    let bestD = Infinity;
    let fallback: Cell | null = null;
    let fallbackD = Infinity;
    for (const other of this.cells) {
      if (!other.alive || other === chosen) continue;
      const dx = other.posX - chosen.posX;
      const dy = other.posY - chosen.posY;
      const d = dx * dx + dy * dy;
      if (
        fallback === null ||
        d < fallbackD - 1e-12 ||
        (Math.abs(d - fallbackD) <= 1e-12 && other.id < fallback.id)
      ) {
        fallback = other;
        fallbackD = d;
      }
      const chosenWins =
        chosen.energy > other.energy + 1e-12 ||
        (Math.abs(chosen.energy - other.energy) <= 1e-12 &&
          chosen.id < other.id);
      const absorbed = chosenWins ? other : chosen;
      if (counts[this.homeQuadrant(absorbed.slot)] < 2) continue;
      if (
        best === null ||
        d < bestD - 1e-12 ||
        (Math.abs(d - bestD) <= 1e-12 && other.id < best.id)
      ) {
        best = other;
        bestD = d;
      }
    }
    return best ?? fallback;
  }

  private firstFreeSlot(): number {
    for (const cell of this.cells) {
      if (!cell.alive) return cell.slot;
    }
    return -1;
  }

  /* ------------------------------ geometry ------------------------------ */

  /**
   * Canonical home position of a slot as UV fractions, with a small
   * deterministic seed-varied jitter (HOME_JITTER of the local spacing,
   * reflected inside the gallery extent so the spread is never widened or
   * narrowed). Wide: 5 cols x 4 rows; tall: transposed.
   */
  private homeFractions(slot: number): { x: number; y: number } {
    const row = Math.floor(slot / HOME_GRID_COLS);
    const col = slot % HOME_GRID_COLS;
    const wide = this.aspectValue >= 1;
    const rng = mulberry32(hashParts(this.seedValue, 'home', slot));
    const jx = rng() * 2 - 1;
    const jy = rng() * 2 - 1;
    const stepX = wide ? 0.2 : 0.24;
    const stepY = wide ? 0.24 : 0.2;
    const minX = wide ? 0.1 : 0.14;
    const minY = wide ? 0.14 : 0.1;
    const maxX = minX + stepX * (wide ? HOME_GRID_COLS - 1 : HOME_GRID_ROWS - 1);
    const maxY = minY + stepY * (wide ? HOME_GRID_ROWS - 1 : HOME_GRID_COLS - 1);
    let x = minX + stepX * (wide ? col : row) + jx * HOME_JITTER * stepX;
    let y = minY + stepY * (wide ? row : col) + jy * HOME_JITTER * stepY;
    if (x < minX) x = minX + (minX - x);
    else if (x > maxX) x = maxX - (x - maxX);
    if (y < minY) y = minY + (minY - y);
    else if (y > maxY) y = maxY - (y - maxY);
    return { x, y };
  }

  /** Canonical home x of a slot in z coordinates for the current aspect. */
  private homeXOf(slot: number): number {
    return this.homeFractions(slot).x * this.S;
  }

  /** Canonical home y of a slot in z coordinates for the current aspect. */
  private homeYOf(slot: number): number {
    return this.homeFractions(slot).y / this.S;
  }

  /** Deterministic evenly-spread initial home subset for count N = 5..20. */
  private homeSubset(count: number): number[] {
    const n = clamp(Math.round(count), MIN_CELLS, MAX_CELLS);
    return HOME_ORDER.slice(0, n).sort((a, b) => a - b);
  }

  /** Clamp a z point so a circle of z-radius r stays inside the padded pane. */
  private clampToBounds(
    x: number,
    y: number,
    r: number
  ): { x: number; y: number } {
    const paneW = this.S;
    const paneH = 1 / this.S;
    const bx = r * NORMAL_BOUND + BOUNDS_PAD;
    const minX = bx;
    const maxX = paneW - bx;
    const minY = bx;
    const maxY = paneH - bx;
    return {
      x: minX > maxX ? paneW * 0.5 : clamp(x, minX, maxX),
      y: minY > maxY ? paneH * 0.5 : clamp(y, minY, maxY)
    };
  }

  /** End position (z) of the daughter lobe in slot `slot` for radius rD. */
  private divideHome(slot: number, rD: number): { x: number; y: number } {
    return this.clampToBounds(this.homeXOf(slot), this.homeYOf(slot), rD);
  }

  /** Current visible radius swell factor (grow ramps 1→1+GROW_SWELL). */
  private cellSwell(cell: Cell): number {
    const ev = this.event;
    if (
      cell.phase === 'grow' &&
      ev &&
      ev.slot === cell.slot &&
      ev.phase === 'grow'
    ) {
      return 1 + GROW_SWELL * smoothstep01(cell.phaseTime / ev.duration);
    }
    if (cell.phase === 'primed') return 1 + GROW_SWELL;
    return 1;
  }

  private collisionRadius(cell: Cell): number {
    if (cell.phase === 'divide') return cell.r * 1.25;
    return cell.r * this.cellSwell(cell) * COLLISION_FACTOR;
  }

  private clampCell(cell: Cell): void {
    const paneW = this.S;
    const paneH = 1 / this.S;
    const factor =
      cell.phase === 'divide'
        ? DIVIDE_BOUND
        : NORMAL_BOUND * this.cellSwell(cell);
    const bx = cell.r * factor + BOUNDS_PAD;
    cell.posX =
      bx > paneW - bx ? paneW * 0.5 : clamp(cell.posX, bx, paneW - bx);
    cell.posY =
      bx > paneH - bx ? paneH * 0.5 : clamp(cell.posY, bx, paneH - bx);
  }

  private pushEventLog(
    type: 'divide' | 'fuse',
    from: number,
    to: number
  ): void {
    this.eventLog.push({ t: this.steps * SIM_DT_MS, type, from, to });
    if (this.eventLog.length > EVENT_LOG_MAX) {
      this.eventLog.splice(0, this.eventLog.length - EVENT_LOG_MAX);
    }
  }

  private moveCells(dt: number): void {
    const t = this.time;
    const S = this.S;
    const k = SPRING_K;
    const c = SPRING_C;
    const pointerActive = this.chemStrength > 1e-4;
    const pzx = this.chemUvX * S;
    const pzy = this.chemUvY / S;
    const paneW = S;
    const paneH = 1 / S;

    for (const cell of this.cells) {
      if (!cell.alive) continue;
      if (cell.phase === 'fuse') continue; // driven by the event

      const meal = cell.meal;
      /* Feeding wins over spring/pointer: approach glides toward the claimed
       * food (max 0.050 z/s); contact and engulf hold position (damped). */
      if (meal.stage === 'approach') {
        const food = meal.foodSlot >= 0 ? this.foods[meal.foodSlot] : null;
        if (food && food.active && food.claim === cell.slot) {
          const dx = food.xZ - cell.posX;
          const dy = food.yZ - cell.posY;
          const d = Math.sqrt(dx * dx + dy * dy);
          const bodyR = cell.r * Math.sqrt(1 - cell.pseudoFrac);
          const gap = d - (bodyR + food.rZ);
          if (gap > 0.001 && d > 1e-9) {
            const remaining = Math.max(meal.approachS - meal.timerS, 0.1);
            const speed = clamp(
              gap / remaining,
              FOOD_APPROACH_SPEED_MIN,
              FOOD_APPROACH_SPEED_MAX
            );
            const vx = (dx / d) * speed;
            const vy = (dy / d) * speed;
            const blend = 1 - Math.exp(-6 * dt);
            cell.velX += (vx - cell.velX) * blend;
            cell.velY += (vy - cell.velY) * blend;
            const sp = Math.hypot(cell.velX, cell.velY);
            if (sp > FOOD_APPROACH_SPEED_MAX + 0.005) {
              const scale = (FOOD_APPROACH_SPEED_MAX + 0.005) / sp;
              cell.velX *= scale;
              cell.velY *= scale;
            }
          } else {
            const damp = Math.exp(-8 * dt);
            cell.velX *= damp;
            cell.velY *= damp;
          }
          cell.posX += cell.velX * dt;
          cell.posY += cell.velY * dt;
          this.clampCell(cell);
          continue;
        }
      }
      if (meal.stage === 'contact' || meal.stage === 'engulf') {
        const damp = Math.exp(-8 * dt);
        cell.velX *= damp;
        cell.velY *= damp;
        cell.posX += cell.velX * dt;
        cell.posY += cell.velY * dt;
        this.clampCell(cell);
        continue;
      }

      let orbitScale =
        cell.phase === 'divide'
          ? 0.35
          : cell.phase === 'grow' || cell.phase === 'primed'
            ? 0.8
            : 1;
      if (cell.phase === 'roam') {
        /* Ingestion calms the roaming drift a little; event phases keep
         * their existing 0.35 / 0.8 scales. */
        if (meal.stage === 'digest') orbitScale *= 0.55;
        else if (meal.stage === 'assimilate') orbitScale *= 0.8;
      }
      const ox =
        cell.orbitAx * Math.sin(cell.orbitXw * t + cell.orbitXph) +
        cell.driftAx * Math.sin(cell.driftXw * t + cell.driftXph);
      const oy =
        cell.orbitAy * Math.sin(cell.orbitYw * t + cell.orbitYph) +
        cell.driftAy * Math.sin(cell.driftYw * t + cell.driftYph);
      let tx = cell.homeX + ox * orbitScale;
      let ty = cell.homeY + oy * orbitScale;

      if (pointerActive) {
        const dx = pzx - cell.posX;
        const dy = pzy - cell.posY;
        const d = Math.hypot(dx, dy);
        const q = clamp01(1 - d / POINTER_SIGMA);
        const prox = q * q * (3 - 2 * q);
        if (prox > 0 && d > 1e-6) {
          const shift =
            Math.min(POINTER_SHIFT, d) *
            POINTER_GAIN *
            prox *
            this.chemStrength *
            orbitScale;
          tx += (dx / d) * shift;
          ty += (dy / d) * shift;
        }
      }

      /* Keep the spring target inside the allowed rect so a home near the
       * edge (or a large cell) is never pinned against the position clamp. */
      const boundFactor =
        cell.phase === 'divide'
          ? DIVIDE_BOUND
          : NORMAL_BOUND * this.cellSwell(cell);
      const bx = cell.r * boundFactor + BOUNDS_PAD;
      tx = bx > paneW - bx ? paneW * 0.5 : clamp(tx, bx, paneW - bx);
      ty = bx > paneH - bx ? paneH * 0.5 : clamp(ty, bx, paneH - bx);

      const ax = k * (tx - cell.posX) - c * cell.velX;
      const ay = k * (ty - cell.posY) - c * cell.velY;
      cell.velX += ax * dt;
      cell.velY += ay * dt;
      const speed = Math.hypot(cell.velX, cell.velY);
      const speedCap = MAX_SPEED * (1 - LEAN_SPEED_LOSS * this.leanOf(cell));
      if (speed > speedCap) {
        const scale = speedCap / speed;
        cell.velX *= scale;
        cell.velY *= scale;
      }
      cell.posX += cell.velX * dt;
      cell.posY += cell.velY * dt;
    }
  }

  private separate(): void {
    const fresh = this.freshSlots;
    for (let iter = 0; iter < SEPARATION_ITERATIONS; iter += 1) {
      for (let i = 0; i < MAX_CELLS; i += 1) {
        const a = this.cells[i];
        if (!a.alive || a.phase === 'fuse') continue;
        if (fresh.indexOf(a.slot) >= 0) continue;
        for (let j = i + 1; j < MAX_CELLS; j += 1) {
          const b = this.cells[j];
          if (!b.alive || b.phase === 'fuse') continue;
          if (fresh.indexOf(b.slot) >= 0) continue;
          let dx = b.posX - a.posX;
          let dy = b.posY - a.posY;
          let d = Math.hypot(dx, dy);
          const minD =
            this.collisionRadius(a) + this.collisionRadius(b) + COLLISION_EXTRA;
          if (d >= minD) continue;
          if (d < 1e-6) {
            const ang =
              ((hashParts(
                this.seedValue,
                'sep',
                Math.min(a.id, b.id),
                Math.max(a.id, b.id)
              ) &
                0xffff) /
                0x10000) *
              TAU;
            dx = Math.cos(ang);
            dy = Math.sin(ang);
            d = 1;
          }
          const push = (minD - d) * 0.5;
          const nx = dx / d;
          const ny = dy / d;
          a.posX -= nx * push;
          a.posY -= ny * push;
          b.posX += nx * push;
          b.posY += ny * push;
        }
      }
      for (const cell of this.cells) {
        if (cell.alive && cell.phase !== 'fuse') this.clampCell(cell);
      }
    }
  }

  /* ------------------------------- render ------------------------------- */

  private uvX(zx: number): number {
    return zx / this.S;
  }

  private uvY(zy: number): number {
    return zy * this.S;
  }

  private hueOf(cell: Cell): number {
    return clamp(
      cell.hueBase + 0.1 * Math.sin(this.time * 0.13 + cell.huePh),
      -1,
      1
    );
  }

  private appearance(
    cell: Cell,
    boost: number
  ): { core: number; glow: number; hue: number } {
    const e = clamp01(cell.energy / ENERGY_MAX);
    const core = clamp01(
      0.3 +
        0.46 * e +
        0.07 * Math.sin(this.time * 0.9 + cell.huePh) +
        boost * 0.3
    );
    const glow = clamp01(
      0.26 +
        0.5 * e +
        0.06 * Math.sin(this.time * 0.7 + cell.orbitXph) +
        boost
    );
    return { core, glow, hue: this.hueOf(cell) };
  }

  private organellesOf(
    cell: Cell,
    lobeARadius: number,
    lean: number
  ): CellOrganelleState {
    const e = clamp01(cell.energy / ENERGY_MAX);
    const m = cell.meal;
    const since = clamp01(cell.sinceMealS / GRANULE_MEMORY_S);
    const granules = clamp01(
      0.22 +
        0.65 * e -
        0.3 * lean +
        0.1 * (1 - since) +
        0.04 * Math.sin(0.6 * this.time + cell.huePh)
    );
    let ribosomeBase: number;
    if (m.stage === 'engulf' || m.stage === 'digest') ribosomeBase = 0.78;
    else if (
      m.stage === 'assimilate' ||
      m.stage === 'sense' ||
      m.stage === 'approach' ||
      m.stage === 'contact'
    ) {
      ribosomeBase = 0.55;
    } else if (cell.phase === 'grow') ribosomeBase = 0.72;
    else if (cell.phase === 'primed') ribosomeBase = 0.7;
    else if (cell.phase === 'divide') ribosomeBase = 0.78;
    else if (cell.phase === 'fuse') ribosomeBase = 0.7;
    else ribosomeBase = 0.42;
    const ribosome = clamp01(
      ribosomeBase -
        0.35 * lean +
        0.05 * Math.sin(0.5 * this.time + cell.huePh)
    );

    let vacuole: CellVacuoleState | null = null;
    if (
      m.stage === 'engulf' ||
      m.stage === 'digest' ||
      m.stage === 'assimilate'
    ) {
      let offFactor: number;
      let rFactor: number;
      let fill: number;
      let pulse = 0;
      if (m.stage === 'engulf') {
        const q = clamp(m.timerS / Math.max(m.engulfS, 1e-6), 0, 1);
        offFactor = lerp(m.capOffset, 0.22, smoothstep01(q));
        rFactor = 0.16;
        fill = 1;
      } else if (m.stage === 'digest') {
        const q = clamp(m.timerS / Math.max(m.digestS, 1e-6), 0, 1);
        offFactor = 0.22;
        rFactor = lerp(0.34, 0.2, q);
        fill = 1 - q;
        pulse =
          smoothstepRange(0.6, 0.8, q) * (1 - smoothstepRange(0.8, 1.0, q));
      } else {
        const q = clamp(m.timerS / Math.max(m.assimilS, 1e-6), 0, 1);
        offFactor = 0.22;
        rFactor = 0.2 * (1 - smoothstep01(q));
        fill = 0;
      }
      const vr = rFactor * lobeARadius;
      if (vr > 1e-6) {
        vacuole = {
          /* body-local, isotropic height-normalized offset from lobe A */
          x: m.capDirX * offFactor * lobeARadius,
          y: m.capDirY * offFactor * lobeARadius,
          r: vr,
          fill: clamp01(fill),
          pulse: clamp01(pulse)
        };
      }
    }
    return {
      lean: clamp01(lean),
      nucleoid: { split: 0, mix: 0, axis: 0, condense: clamp01(lean) },
      vacuole,
      granules: clamp01(granules),
      ribosome: clamp01(ribosome)
    };
  }

  private buildRender(): CellRenderState[] {
    const out: CellRenderState[] = [];
    const S = this.S;
    const ev = this.event;

    for (const cell of this.cells) {
      if (!cell.alive) continue;

      if (cell.phase === 'fuse') {
        /* Only the survivor emits the pair's render state. */
        if (
          !ev ||
          ev.kind !== 'fuse' ||
          ev.phase !== 'fuse' ||
          ev.survivorSlot !== cell.slot
        ) {
          continue;
        }
        const absorbed = this.cells[ev.absorbedSlot];
        if (!absorbed || !absorbed.alive) continue;
        const p = clamp(ev.time / ev.duration, 0, 1);
        const e = smoothstep01(p);
        const rSurv = Math.sqrt(ev.rA * ev.rA + ev.rB * ev.rB);
        /* Lobes start at the pair's visible body radii (no size jump at fuse
         * start) and converge to coincident circles of the merged radius
         * rSurv at the target (p = 1). */
        const rA0 = ev.rA * ev.swellA * Math.sqrt(1 - cell.pseudoFrac);
        const rB0 = ev.rB * ev.swellB * Math.sqrt(1 - absorbed.pseudoFrac);
        const rA = lerp(rA0, rSurv, e);
        const rB = lerp(rB0, rSurv, e);
        const look = this.appearance(cell, 0.12 + 0.1 * p);
        const lean = this.leanOf(cell);
        const organelles = this.organellesOf(cell, rA * S, lean);
        organelles.nucleoid.split = 0;
        organelles.nucleoid.mix = smoothstep01(p);
        organelles.nucleoid.axis = Math.atan2(
          ev.startBY - ev.startAY,
          ev.startBX - ev.startAX
        );
        organelles.nucleoid.condense = lean;
        out.push({
          id: cell.id,
          a: {
            x: this.uvX(cell.posX),
            y: this.uvY(cell.posY),
            r: rA * S
          },
          b: {
            x: this.uvX(absorbed.posX),
            y: this.uvY(absorbed.posY),
            r: rB * S
          },
          alpha: 1,
          core: look.core,
          glow: look.glow,
          hue: look.hue,
          phase: 'fuse',
          ingest: stageCode(cell.meal.stage),
          organelles
        });
        continue;
      }

      if (cell.phase === 'divide') {
        if (!ev || ev.phase !== 'divide' || ev.slot !== cell.slot) continue;
        const p = clamp(ev.time / ev.duration, 0, 1);
        const e = smoothstep01(p);
        const rD = cell.r / Math.SQRT2;
        /* Smooth-min parent lobe `a`: at the parent's (lightly roaming)
         * position, body radius shrinking from the primed body radius to rD. */
        const rParent0 =
          cell.r * (1 + GROW_SWELL) * Math.sqrt(1 - cell.pseudoFrac);
        const rA = lerp(rParent0, rD, e);
        /* Daughter lobe `b`: radius 0 at the parent's centre when the divide
         * phase starts, easing to rD at the new home. At p = 1 this is
         * exactly where/when the new daughter id first appears. */
        const home = this.divideHome(ev.daughterSlot, rD);
        const bx = lerp(ev.divideStartX, home.x, e);
        const by = lerp(ev.divideStartY, home.y, e);
        const rB = rD * e;
        const look = this.appearance(cell, 0.14 + 0.12 * p);
        const lean = this.leanOf(cell);
        const organelles = this.organellesOf(cell, rA * S, lean);
        organelles.nucleoid.split = smoothstepRange(0.1, 0.55, p);
        organelles.nucleoid.mix = 0;
        organelles.nucleoid.axis = Math.atan2(
          home.y - ev.divideStartY,
          home.x - ev.divideStartX
        );
        organelles.nucleoid.condense = lean;
        out.push({
          id: cell.id,
          a: {
            x: this.uvX(cell.posX),
            y: this.uvY(cell.posY),
            r: rA * S
          },
          b: {
            x: this.uvX(bx),
            y: this.uvY(by),
            r: rB * S
          },
          alpha: 1,
          core: look.core,
          glow: look.glow,
          hue: look.hue,
          phase: 'divide',
          ingest: stageCode(cell.meal.stage),
          organelles
        });
        continue;
      }

      /* Normal cell: body + pseudopod lobe. */
      const swell = this.cellSwell(cell);
      const pf = cell.pseudoFrac;
      const bodyR = cell.r * swell * Math.sqrt(1 - pf);
      const pseudoR = cell.r * swell * Math.sqrt(pf);
      const m = cell.meal;
      const baseFactor =
        0.68 +
        0.06 *
          (0.5 +
            0.5 *
              Math.sin(cell.pseudoW * 0.73 * this.time + cell.pseudoPh * 1.7));
      let angle =
        cell.pseudoAngle +
        0.55 * Math.sin(cell.pseudoW * this.time + cell.pseudoPh);
      let dist = cell.r * swell * baseFactor;
      /* Reach stages re-aim the pseudopod lobe at the claimed food; engulf
       * pulls it back in as the vacuole forms. */
      let armAngle: number | null = null;
      if (
        m.stage === 'sense' ||
        m.stage === 'approach' ||
        m.stage === 'contact'
      ) {
        const food = m.foodSlot >= 0 ? this.foods[m.foodSlot] : null;
        if (food && food.active) {
          const dx = food.xZ - cell.posX;
          const dy = food.yZ - cell.posY;
          if (Math.abs(dx) > 1e-12 || Math.abs(dy) > 1e-12) {
            armAngle = Math.atan2(dy, dx);
          }
        }
      } else if (m.stage === 'engulf') {
        armAngle = Math.atan2(m.capDirY, m.capDirX);
      }
      if (armAngle !== null) {
        angle = armAngle;
        let dFactor: number;
        if (m.stage === 'sense') {
          dFactor =
            baseFactor + 0.05 * smoothstep01(m.timerS / Math.max(m.senseS, 1e-6));
        } else if (m.stage === 'approach') {
          const q = clamp01(
            m.timerS / Math.max(m.approachS, 1e-6) / 0.7
          );
          dFactor = baseFactor + 0.16 * smoothstep01(q);
        } else if (m.stage === 'contact') {
          dFactor = 0.94;
        } else {
          const q = clamp(m.timerS / Math.max(m.engulfS, 1e-6), 0, 1);
          dFactor = lerp(0.94, baseFactor, smoothstep01(q));
        }
        dist = cell.r * swell * dFactor;
      }
      const bx = cell.posX + Math.cos(angle) * dist;
      const by = cell.posY + Math.sin(angle) * dist;
      const boost =
        cell.phase === 'grow'
          ? 0.06 * smoothstep01(cell.phaseTime / (ev ? ev.duration : 1))
          : cell.phase === 'primed'
            ? 0.14
            : 0;
      const look = this.appearance(cell, boost);
      const lean = this.leanOf(cell);
      const organelles = this.organellesOf(cell, bodyR * S, lean);
      organelles.nucleoid.split = 0;
      organelles.nucleoid.mix = 0;
      organelles.nucleoid.axis = angle;
      organelles.nucleoid.condense = lean;
      out.push({
        id: cell.id,
        a: {
          x: this.uvX(cell.posX),
          y: this.uvY(cell.posY),
          r: bodyR * S
        },
        b: {
          x: this.uvX(bx),
          y: this.uvY(by),
          r: pseudoR * S
        },
        alpha: 1,
        core: look.core,
        glow: look.glow,
        hue: look.hue,
        phase: cell.phase,
        ingest: stageCode(m.stage),
        organelles
      });
    }
    return out;
  }

  private interpolate(alpha: number): CellRenderState[] {
    const cur = this.curRender;
    const prev = this.prevRender;
    const out: CellRenderState[] = [];
    for (let ci = 0; ci < cur.length; ci += 1) {
      const entry = cur[ci];
      let matchIndex = -1;
      if (alpha < 1) {
        for (let pi = 0; pi < prev.length; pi += 1) {
          const candidate = prev[pi];
          if (candidate.id === entry.id && candidate.phase === entry.phase) {
            matchIndex = pi;
            break;
          }
        }
      }
      if (matchIndex < 0) {
        out.push(cloneRenderState(entry));
        continue;
      }
      const m = prev[matchIndex];
      /* Organelles snap as a block whenever the meal stage changes (vacuole
       * appearing/shrinking/emptying, arm handoff); otherwise they lerp.
       * The nucleoid axis always snaps (it is a direction). */
      const ingestSame = m.ingest === entry.ingest;
      out.push({
        id: entry.id,
        a: lerpLobe(m.a, entry.a, alpha),
        b: lerpLobe(m.b, entry.b, alpha),
        alpha: lerp(m.alpha, entry.alpha, alpha),
        core: lerp(m.core, entry.core, alpha),
        glow: lerp(m.glow, entry.glow, alpha),
        hue: lerp(m.hue, entry.hue, alpha),
        phase: entry.phase,
        ingest: entry.ingest,
        organelles: ingestSame
          ? lerpOrganelles(m.organelles, entry.organelles, alpha)
          : cloneOrganelles(entry.organelles)
      });
    }
    return out;
  }

  /* ------------------------------- foods -------------------------------- */

  private buildFoodRender(): FoodRenderState[] {
    const out: FoodRenderState[] = [];
    const S = this.S;
    for (let i = 0; i < FOOD_SLOTS; i += 1) {
      const f = this.foods[i];
      if (!f.active) continue;
      out.push({
        id: f.id,
        kind: f.kind,
        x: this.uvX(f.xZ),
        y: this.uvY(f.yZ),
        r: f.rZ * S,
        age: f.age,
        ttl: f.ttl
      });
    }
    return out;
  }

  /**
   * 1–2 foods for the poster frame (which is the current state after
   * replayPoster): keep the frame's foods when there are 1–2; cap to the two
   * lowest ids; or add deterministic poster-only motes when there are none.
   */
  private composePosterFoods(): FoodRenderState[] {
    const live = this.curFoodRender;
    if (live.length === 1 || live.length === 2) {
      return live.map((f) => ({ ...f }));
    }
    if (live.length > 2) {
      const sorted = live
        .slice()
        .sort((a, b) => a.id - b.id || a.x - b.x || a.y - b.y);
      return sorted.slice(0, 2).map((f) => ({ ...f }));
    }
    /* No food on the poster frame: deterministic poster-only ambient motes.
     * Preferred: seeded random placements clear of cells; guaranteed fallback:
     * coarse grid choosing the point with the largest clearance. Poster-only
     * ids 900001+ never collide with live food ids. */
    const out: FoodRenderState[] = [];
    const S = this.S;
    const margin = FOOD_MARGIN_UV;
    const rng = mulberry32(hashParts(this.seedValue, 'posterFood'));
    let attempts = 0;
    while (out.length < 2 && attempts < 48) {
      attempts += 1;
      const uvx = margin + rng() * (1 - 2 * margin);
      const uvy = margin + rng() * (1 - 2 * margin);
      const xZ = uvx * S;
      const yZ = uvy / S;
      let clear = true;
      for (const cell of this.cells) {
        if (!cell.alive) continue;
        const dx = cell.posX - xZ;
        const dy = cell.posY - yZ;
        const minD = cell.r * 1.45 + FOOD_RADIUS + 0.01;
        if (dx * dx + dy * dy < minD * minD) {
          clear = false;
          break;
        }
      }
      if (clear) {
        for (const f of out) {
          const dx = f.x * S - xZ;
          const dy = f.y / S - yZ;
          const minD = 2.5 * FOOD_RADIUS;
          if (dx * dx + dy * dy < minD * minD) {
            clear = false;
            break;
          }
        }
      }
      if (!clear) continue;
      const ttl = lerp(FOOD_TTL_MIN, FOOD_TTL_MAX, rng());
      out.push({
        id: FOOD_POSTER_ID_BASE + out.length,
        kind: 'ambient',
        x: uvx,
        y: uvy,
        r: FOOD_RADIUS * S,
        age: 8,
        ttl
      });
    }
    const grid = [0.12, 0.3, 0.5, 0.7, 0.88];
    while (out.length < 2) {
      let bestX = 0.5;
      let bestY = 0.5;
      let bestClear = -Infinity;
      for (const gx of grid) {
        for (const gy of grid) {
          const xZ = gx * S;
          const yZ = gy / S;
          let clearance = Infinity;
          for (const cell of this.cells) {
            if (!cell.alive) continue;
            const dx = cell.posX - xZ;
            const dy = cell.posY - yZ;
            clearance = Math.min(
              clearance,
              Math.hypot(dx, dy) - cell.r * 1.45 - FOOD_RADIUS
            );
          }
          for (const f of out) {
            const dx = f.x * S - xZ;
            const dy = f.y / S - yZ;
            clearance = Math.min(
              clearance,
              Math.hypot(dx, dy) - 2.5 * FOOD_RADIUS
            );
          }
          if (clearance > bestClear + 1e-9) {
            bestClear = clearance;
            bestX = gx;
            bestY = gy;
          }
        }
      }
      out.push({
        id: FOOD_POSTER_ID_BASE + out.length,
        kind: 'ambient',
        x: bestX,
        y: bestY,
        r: FOOD_RADIUS * S,
        age: 8,
        ttl: 30
      });
    }
    return out;
  }

  /* ------------------------------- poster ------------------------------- */

  private replayPoster(): void {
    this.resetState();
    const minSteps = Math.round(POSTER_MIN_S * SIM_HZ);
    const maxSteps = Math.round(POSTER_MAX_S * SIM_HZ);
    let firstCandidateStep = -1;
    let preferred = false;
    for (let s = 1; s <= maxSteps; s += 1) {
      this.step();
      if (s < minSteps) continue;
      const ev = this.event;
      if (ev && ev.kind === 'divide' && ev.phase === 'divide') {
        const p = clamp(ev.time / ev.duration, 0, 1);
        if (p >= POSTER_PROGRESS_MIN && p <= POSTER_PROGRESS_MAX) {
          if (firstCandidateStep < 0) firstCandidateStep = s;
          const foodCount = this.activeFoodCount();
          if (foodCount >= 1 && foodCount <= 2) {
            preferred = true;
            break;
          }
        }
      }
    }
    if (!preferred) {
      /* Replay deterministically to the first valid divide frame (or the
       * fixed fallback time when no divide window was found at all). The
       * poster food list is composed by composePosterFoods(). */
      this.resetState();
      const targetSteps =
        firstCandidateStep > 0
          ? firstCandidateStep
          : Math.round(POSTER_FALLBACK_S * SIM_HZ);
      for (let s = 0; s < targetSteps; s += 1) this.step();
    }
    this.prevRender = this.curRender;
    this.prevFoodRender = this.curFoodRender;
  }
}
