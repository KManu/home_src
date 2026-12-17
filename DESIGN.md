# Design System

Status: active. This document is the source of truth for the visual system and
the application shell. Pages, components and future work build on the tokens and
primitives defined here; when in doubt, use a token instead of a literal value.

Stack in one line: Angular 17 standalone components (signals, Web Animations API
for structural motion, one WebGL1 canvas field for the background, CSS
transitions for hover/focus), plain CSS in
`src/styles.css`. Tailwind and Angular Material remain installed as legacy
dependencies but the current shell does not use their components or themes.

## Goals

- **Dossier on glass**: an index rail (the "E" file index) reading through one
  smoked petrol pane (the "G" pane). Black/clay palette: near-black ground, bone
  ink, muted sage grey, one clay signal mark. No navy, no amber, no starfield.
- No page-level scroll. The shell is exactly one viewport tall; the routed
  `.view` panel owns the only content scroll.
- One token palette, one pane recipe, one page recipe. Pages should not invent
  colours, spacing or radii.
- Edited calm: generous fixed/fluid spacing, hairline rules, mono microtype
  used as instrument labelling, one clay accent. Composition should look
  deliberate at 1440px (hero has no accidental empty half).
- Accessible by default: keyboard, focus, reduced motion, contrast, landmarks.
- Content-bearing microtype has a **10px floor** and uses `--muted`, never
  `--dim` (see Accessibility).
- No new dependencies. Angular 17.0.x APIs only (no signal queries).

## Tokens

All tokens live on `:root` in `src/styles.css`.

### Colour

| Token | Value | Use |
| --- | --- | --- |
| `--bg` | `#080b0b` | Base page colour, footer fill |
| `--bg-raised` | `#0e1312` | Hover/active row wash |
| `--bg-deep` | `#060808` | Skip link fill, deep ground |
| `--ink` | `#e6e3dc` | Headings, body copy, link text |
| `--muted` | `#9aa39e` | Secondary copy, all content-bearing micro labels |
| `--dim` | `#6c7570` | Decorative glyphs only (arrows, non-essential marks) |
| `--line` | `rgba(230, 227, 220, 0.11)` | Section rules, header underline, rails |
| `--line-soft` | `rgba(230, 227, 220, 0.06)` | Row separators |
| `--signal` | `#b07a62` | Active marker, numbers, arrows, hover accent, status dot |
| `--rail-w` | `22%` | Desktop rail width |
| `--rail-pad` | `clamp(18px, 2vw, 34px)` | Rail inline padding |
| `--page-pad` | `clamp(24px, 4.8vw, 76px)` | View inline padding |

`color-scheme: dark` is set on `:root`.

Body background (pre-bootstrap + behind the shell) is a layered petrol/copper
gradient:

```css
radial-gradient(55% 60% at 84% 2%, rgba(66, 120, 104, 0.42), transparent 66%),
radial-gradient(48% 52% at 8% 100%, rgba(115, 84, 68, 0.1), transparent 62%),
linear-gradient(180deg, #0b1110 0%, #070909 78%)
```

The pane (`#main`) is a smoked glass surface: static petrol radial glows (deep
green at 76% 18%, green at 20% 78%, a faint clay ember at 58% 72%) over a
translucent green-black linear gradient and a hairline grid
(`clamp(52px, 6.4vw, 88px)` cells), inset top/left highlight shadows, and
`backdrop-filter: blur(18px) saturate(1.14)`. That glow layer is always present
so browsers without WebGL still get the green light.

When WebGL is available, a full-viewport canvas field paints in a fixed
`.field-layer` (`#field`, `.petrol-canvas`) beneath the entire `.frame`,
including under the left rail and the mobile bar/menu. The field host (`.frame`)
receives `.has-field`; the canvas fades in over 900 ms; the pane and content sit
above it, and the rail/mobile chrome become solid dark scrims
(`rgba(7, 10, 10, 0.86)`, no backdrop blur) so the field shows beneath while
text keeps contrast. A `.scanline` sweep remains the route-change marker.
Without `.has-field` (no WebGL, reduced-motion fallback, context loss) the field
layer is inert, the rail returns to opaque, and the pane's static smoked-glass
glow is the background. Removing `.has-field` cuts the canvas opacity
immediately instead of fading, so a lost/white GL buffer never flashes over the
fallback.

The field is a seeded **living-cell colony** rendered by one WebGL1 pass, not a
flat glow or a fixed grid:

- The colony is a deterministic fixed-30 Hz simulation in `cell-colony.ts`:
  cells roam around seeded home slots, grow, prime, divide (binary fission) and
  fuse, always with N = 5–20 cells. Each cell has two smooth-min SDF lobes
  (body + pseudopod / second daughter / fusion partner) and an energy/lifecycle
  state machine; divisions and fusions interpolate lobe positions so there is
  no teleport at the handoff. Total body coverage is budgeted as
  `0.14 + 0.008 × (N − 5)` (N = 5 → 0.14, N = 20 → 0.26), so small cells keep
  the field calm instead of washing the page out. Cells are stylized wall-less,
  protist-like microbes with a bacterial-style interior: binary fission, fusion
  with nucleoid mixing, and phagocytosis; no cilia or flagella are drawn.
- Live visits derive the seed from a per-tab visit nonce (sessionStorage,
  `km.petrol.visit`) plus the local date/hour, so the colony varies by visit and
  time. The live count is `5 + fnv1a('clusters' | nonce | stamp) % 16` and the
  simulation seed is `fnv1a('seed' | nonce | stamp) || 1`, where `stamp` is the
  local `YYYY-MM-DDTHH` bucket; the same tab keeps its colony across route
  changes. Review-only URL overrides `?motionSeed=<uint|text>`,
  `?motionClusters=<5..20>` and `?motionHour=<0..23>` are never persisted and
  add no UI. A `motionSeed`-only URL derives the count as
  `5 + fnv1a('clusters' | seed) % 16` and stays hour-independent; `?motionHour`
  changes only the live count bucket, never the seed-only count. Resolved
  values appear as `data-field-*` on the canvas and on `window.petrolFieldInfo`.
- Homes are the 20 slots of a 5×4 gallery (transposed on tall viewports):
  nested, evenly spread subsets are used for each N, deterministic per-seed
  jitter (up to 0.22× local spacing) keeps the layout organic, and 0.70–1.45
  size weights give varied, individually smaller cells. Every count keeps all
  quadrants alive: fusion prefers a partner whose home quadrant stays occupied;
  radius/coverage budgets shrink as N grows.
- Cell area and energy are conserved through division and fusion (a split is
  blocked at 20, a fusion at 5; the first two events are a divide and a fuse
  for every seed/N well within a minute). No cell starves or dies. The B lobe
  doubles as the phagocytosis pseudopod.
- Food ecology: up to 6 ambient cream/peach crumbs (25–40 s TTL; seeded spawns
  away from cells, ~10 s mean at N=5 down to ~6 s at N=20) plus up to 2 click
  pellets (12 s TTL, 0 energy), 8 total. Only cells below `energy < 0.58`
  claim food; one claimant per mote. Meals run sense → approach → contact →
  engulf → digest → assimilate in ~4–8 s: the pseudopod cups the mote, a food
  vacuole forms at engulfment, and its ring/core shifts cream → clay →
  grey-olive until assimilation grants +0.10 energy. Clicking the ambient page
  area keeps the immediate `CLICK_FEED = 0.14` energy and adds a cosmetic
  0-energy click pellet (one accepted feed per 140 ms); links, buttons, inputs,
  labels, roles and the nav/footer chrome are excluded. At most one lifecycle
  event runs per cell: pre-capture meals abort at division/fusion start, while
  digest/assimilation continues through grow/primed and settles on fusion.
- Cells are opaque and carry a pale lobed nucleoid, 2–4 bone/ivory storage
  granules, fine low-contrast ribosome stipple and an optional warm vacuole. A
  lean state (18 s without a meal or low energy) trims roam speed, condenses
  the nucleoid, drains granules and thins the stipple without changing
  population. Pointer movement drives a soft light pool, wake and ripple
  without blocking normal navigation.
- The renderer loops over a constant 20 cells (uniform arrays sized 20) and
  culls per-cell shading beyond `0.85·rMax`; membrane width, edge softness and
  halo falloff are relative to each cell's own radius, so the glow does not
  grow with N or change shape across aspect ratios. The B lobe is skipped when
  its radius is zero (division start, fusion handoff); food is drawn before
  cells so opaque bodies occlude it. It needs 116 vec4 uniform slots
  (8 global + 20×5 + 8 food); when the context cannot supply them the shader
  refuses to init and the CSS fallback remains. Single pass, no FBOs, textures
  or per-cell noise/fbm. DPR is capped at 1.35; `FRAME_BUDGET_MS = 1000/45`
  caps the rAF loop at 45 fps (typically ~30 fps on a 60 Hz display) and the
  simulation keeps its 30 Hz cadence. At N=20, DPR 1.35 measured ~41.4 fps
  desktop/mobile with simulation/render p95 ≤ 0.4/0.3 ms; pure-background
  luma>60 share is ~0.0000% and muted-text p99 stays ≥ 5.0:1. The host rect is
  cached on resize/scroll; no layout reads happen in pointermove/rAF. A 1.6 s
  entrance bloom, deterministic grain and a slow vignette remain pure functions
  of simulation time.
- Pause/Resume lives in the footer when the field is live and motion is
  allowed: it stops the loop on the current frame, persists in localStorage
  (`dossier.backgroundPaused`), hides under reduced motion/context loss, and
  resumes only when the document is visible and the field is not
  review-controlled. `routePulse()` adds a decaying energy wash. Context loss
  drops `.has-field` and rebuilds on restore without resetting the colony.
- Under `prefers-reduced-motion: reduce` the field draws one composed colony
  poster (cells + poster foods from the atomic `posterFrame()`) on attach,
  preference flip, pre-wake pause and context restore; resize rebuilds are
  cached and debounced until resizing idles. No rAF loop, no review hook and no
  pause control. The live colony is preserved. If it is still inside the
  entrance wake when a poster path or resume happens, the composed wake state
  is presented without resetting the colony, so the dark pre-wake frame never
  flashes over the settled look.
- While motion is allowed the field exposes
  `window.motionReviewSeek(ms, input?)` for the DSH `motion-review` skill: it
  latches off the live loop, validates an optional input snapshot, replays the
  deterministic colony to exactly `ms` with neutral input history and draws
  that frame; identical calls are pixel-identical. `input` can set
  pointer/wake/click/route/scroll/quiet visuals; invalid numbers are ignored.
  The route intro is skipped under reduced motion.
- Animation state is published on `window.petrolFieldInfo`,
  `window.petrolFieldPerf`, the canvas `data-field-*` attributes and
  `petrol-field-state` events on `window`/`document` (context loss, pause,
  reduce, availability). `petrolFieldInfo` includes `foods`, `meals`,
  `leanCount`, ownership/phase and the existing colony fields. It is written
  immediately on attach, feed, count changes (food/meals/lean), lifecycle
  events, pause/resume, reduced-motion flip, resize, context loss/restore and
  review seeks; while running it uses cheap getters and refreshes on state
  change or at most every 250 ms, never calling `colony.info()` every frame.

### Typography

| Token | Value |
| --- | --- |
| `--font-sans` | `'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif` |
| `--font-mono` | `'IBM Plex Mono', ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace` |

Fonts are loaded in `src/index.html` via Google Fonts with `display=swap` and
preconnect (weights: IBM Plex Mono 400/500, Inter 400–700). No CSS `@import`.

Scale and roles (fluid, in `styles.css`):

| Role | Size | Notes |
| --- | --- | --- |
| `.dossier-h1` | `clamp(2.15rem, 3.7vw, 3.55rem)` | Pinned page title, weight 600, tracking −0.03em |
| `.about__summary` | `clamp(1.1rem, 1.55vw, 1.32rem)` | Hero statement |
| `.lede` | `clamp(1.05rem, 1.35vw, 1.24rem)` | Page lede, `--muted`, max 62ch |
| Body copy | 15px / 1.78 | Bio, project body |
| `.work-row__short` | 12.5px / 1.55 | Preview, 2-line clamp, `--muted` |
| `.micro`, `.section-head__title` | 10.5px mono uppercase, tracking 0.16em / 0.13em | Page chrome, section labels |
| `.view-head__meta` | 10px mono uppercase | Right-side meta |
| `.work-index` | 10px mono uppercase, tracking 0.14em | NO. / PROJECT / STACK headers |
| `.kit-row__items`, `.work-row__stack` | 11px / 10.5px mono uppercase | Skill lists, stacks |
| `.contact-list dt`, `.about-meta dt` | 10–10.5px mono uppercase | Row labels |
| Footer / mobile chrome | 10px mono uppercase | Links, role, meta |

Rules: mono uppercase labels never drop below 10px for content; use `--muted`
for them, `--dim` only for glyphs. `--signal` is reserved for numbers, active
markers, arrows/links and hover states. Do not put `--muted` text on `--signal`.

### Radii, effects, layout

The shell is square-cornered by design (no rounded cards): use hairline rules
(`--line`, `--line-soft`) and a 2px clay mark for active state instead of
borders and shadows. Only circles are round (`.status-dot`). Canvas/backdrop
effects are limited to the `#main` glass recipe and the `.scanline` overlay.

| Token / value | Use |
| --- | --- |
| `--rail-w` 22% / `--page-pad` `clamp(24px, 4.8vw, 76px)` | Shell geometry |
| `.view` max-width `calc(1160px + var(--page-pad) * 2)` | Content column |
| `--page-pad` horizontal padding | Page gutters |
| Breakpoints | `900px` (rail → mobile bar), `520px` (head stacks) |
| Route motion | WAAPI body 380ms, title 280ms, scanline 360ms; `cubic-bezier(0.22, 1, 0.36, 1)` |
| Accordion motion | WAAPI height/opacity: open 340ms / close 240ms |

## Shell layout contract

```
+----------------------------------------------------------------+
| .frame (100dvh, overflow hidden)                               |
| .field-layer (fixed inset 0, z0) — canvas.petrol-canvas        |
| +----------------+---------------------------------------------+ |
| | .rail (fixed)  | .stage (flex column, margin-left rail)     | |
| |  KM / Portfolio| +-----------------------------------------+ | |
| |  role          | | .mbar (mobile only, 60px)               | | |
| |  nav: 01 About | +-----------------------------------------+ | |
| |       02 Port. | | #main (flex 1, relative, overflow hidden)| | |
| |       03 Toolk.| |   .scanline + .view content above field | | |
| |       04 Cont. | |   .view (absolute inset 0, overflow-y:  | | |
| |                | |          auto — the content scroller)   | | |
| |                | |     .view-top (sticky, smoked glass)    | | |
| |                | |       .micro "01 / About" + meta        | | |
| |                | |       h1.dossier-h1                     | | |
| |                | |     .view-body (router-outlet)          | | |
| |                | +-----------------------------------------+ | |
| |                | | .foot (flex: none)                      | | |
| +----------------+---------------------------------------------+ |
+----------------------------------------------------------------+
```

Scroll ownership:

- `html`, `body`, `app-root`, `.frame`: `overflow: hidden`, no page scroll.
- `.view`: `position: absolute; inset: 0; overflow-y: auto` — the only content
  scroll container; `overscroll-behavior: contain`; thin custom scrollbar.
- `.view-top`: `position: sticky; top: 0` inside `.view`; smoked glass gradient
  (`rgba(7,11,11,0.7 → 0.54)`) + `backdrop-filter: blur(22px) saturate(1.2)` so
  scrolled copy never reads through the pinned title.
- `.rail` is `position: fixed`, full height, independent of content scroll.
- `.stage` is a flex column so `.foot` stays pinned at the bottom and `#main`
  fills the remaining height.
- Router `NavigationEnd`: mobile menu closes, `.view` returns to the top, and the
  routed page intro plays from `AppComponent` (the shell never remounts; View
  Transitions are not used because the transparent pane would double-expose
  snapshots).

Rule of thumb: exactly one scroll owner per axis. Pages must never set
`height: 100vh`, `overflow: auto`, or nested scroll containers.

## Responsive rules

- `@media (max-width: 900px)`: `.rail` hidden, `.stage` margin 0; `.mbar`
  (60px bar with brand + Index toggle) appears, `.mnav` is a fixed dropdown
  under it (top 60px, max-height `calc(100dvh - 60px)`, own scroll); `.view`
  padding `0 20px 64px`; `.view-top` bleeds `-20px`; footer stacks to one
  column; `.about__hero` and `.about__bio-grid` become single column;
  `.kit-row` becomes `2.4rem | 1fr` with items under the title; `.work-row`
  loses the stack column (num | project | arrow), `.work-index` hidden;
  accordion indent `3.1rem`.
- `@media (max-width: 520px)`: `.view-head` stacks (micro above meta,
  meta left-aligned).
- No horizontal overflow from 320px to 1920px: use `minmax(0, 1fr)`, `min-width:
  0` on flex/grid children, and wrapping flex rows.

## Primitives

### Page anatomy

The shell (`AppComponent`) owns the rail, mobile bar, pane, sticky page header
and footer. **Page components render only the body sections** inside
`.view-body` — do not add another `.view` or a page `<h1>`; the pinned header
comes from `PAGES[pageId]` in `src/app/content/site-content.ts`
(`number`, `label`, `heading`, `meta`).

Section headings use the shared hairline marker:

```html
<div class="section-head">
  <span class="section-head__num" aria-hidden="true">02</span>
  <h2 class="section-head__title" id="about-bio-heading">A bit about me</h2>
  <span class="section-head__rule" aria-hidden="true"></span>
</div>
```

(`aria-labelledby` on the enclosing `<section>` points at the heading id.)

### About

- `.about__hero`: 2-column grid (`1.2fr / 0.8fr`) — left: `.about__summary`;
  right: `.about-meta` fact sheet (`dt` label in mono + `dd` value). Rows:
  Status (with `.status-dot`), Base, Experience. This deliberately fills the
  right half of the hero at 1440px.
- `.about__bio-grid`: two equal columns, each a `.about__bio-col` flex stack
  (gap 18px). Left collects the intro paragraph + `.about__bio-degree` (a
  top-ruled education fact); right holds the work paragraph. Balance the two
  stacks when editing copy so neither column strands an orphan paragraph.
- Tools are not shown on About; the full item lists and "Used in" lines live on
  `/toolkit`, which remains linked from the primary navigation.
- Find me: `.contact-list` with Portfolio (routerLink), LinkedIn, GitHub.
  External links carry `.link-arrow` (↗) and a visually-hidden "(opens in a new
  tab)"; internal links carry →.

### Toolkit

`.kit-list` > `.kit-row` grid: `3.4rem | 0.9fr | 1.5fr` — number, main column
(`.kit-row__main` with title + `.kit-row__used`), and `.kit-row__items`
mono skill list (11px, `--muted`).

`.kit-row__used` ("Used in …") is **derived**, not authored: `ToolkitComponent`
normalises each group's tool names into terms and matches them against
`PROJECTS` stacks (prefix-tolerant for e.g. Node→NodeJS, Express→ExpressJS) and
against project descriptions for unambiguous terms (≥4 chars, word-boundary,
e.g. Cisco/Webex match Akkadian). It shows up to two project names plus
`+N more`; the first two projects keep the page honest when copy changes.

### Contact

- `.contact-status`: availability line (`.contact-status__value` with
  `.status-dot`) + `.contact-status__base` (mono, `--muted`), bounded by a
  bottom rule. Copy comes from `SITE.availability` and `SITE.base` in
  `site-content.ts` — edit them there, never inline.
- `.contact-list`: `120px | 1fr` rows (`dt` mono uppercase, `dd` 15px). Email
  stays normal-sized (14px) per its mailto rule; LinkedIn/GitHub get the arrow
  affordance.

### Portfolio

- `.work-index`: static column headers (NO. / PROJECT / STACK) matching the
  `.work-row` grid (`3.2rem | 1fr | 1.05fr | 2.2rem`), 10px mono `--muted`.
- `.work-row`: whole-row button grid with `.work-row__num`, project block
  (`.work-row__title` + `.work-row__short` + `.work-row__stack` + arrow/plus).
  Hover/active wash is `--bg-raised`; the open row gets a 2px inset clay bar.
- `.work-row__short`: **two-line** clamp and `shortOf()` truncates on a word
  boundary (first sentence, `PREVIEW_MAX = 68` chars, trailing punctuation
  stripped, appended `…`). Never rely on the CSS clamp to cut copy mid-word.
- `.acc-wrap` height-animates with the Web Animations API; `.acc` has a clay
  left rule, muted body copy (max 64ch) and a mono `.acc__link` with a
  persistent clay underline. Only one panel open at a time; switching animates
  close/open concurrently.

### Links and affordance

In the dossier language a link is never bare text:

- `.text-link` and `.contact-list a` show a quiet rest underline
  (`rgba(230, 227, 220, 0.24–0.3)`), turn `--signal` on hover/focus, and carry
  a mono `.link-arrow` (→ internal, ↗ external) that nudges 3px on hover.
- External links open in a new tab with `rel="noopener noreferrer"` and a
  visually-hidden "(opens in a new tab)".
- `.foot__links a` carry a faint rest underline and clay hover.
- The bio's `portfolio` link uses a solid clay underline.

### Footer

`.foot`: `26px var(--page-pad) 40px`, top rule, `--bg` fill. `.foot__inner`
grid `1.2fr | 1fr | auto`: brand + mono role, else-elsewhere links (Email /
LinkedIn / GitHub), right-aligned note. Brand name 15px/600; all mono meta 10px
`--muted`. The note and, when the live WebGL field is present and reduced
motion is not active, a compact `.foot__motion` button are stacked in
`.foot__meta` (right-aligned on desktop, left-aligned in the mobile footer).
The button is a plain action button whose accessible name is its action
("Pause background" / "Resume background"); it has no `aria-pressed`, because
the changing label already states what activating it will do. A drawn
pause/play mark and the `.is-paused` class change with state (not colour
alone), a fixed `min-width: 14.5em` keeps the footer steady across the label
swap, and `@media (pointer: coarse)` raises its min-height to 44px while fine
pointers keep 32px. Its state persists in localStorage
(`dossier.backgroundPaused`). The button is hidden without a usable WebGL
field (no WebGL, failed init, or WebGL context loss) and under
`prefers-reduced-motion: reduce`, and returns when the field is available
again or the preference flips back.

## Motion

- Route change (`AppComponent.playPageIntro`): WAAPI body fade/translate 380ms,
  title 280ms, `.scanline` sweep 360ms; easing
  `cubic-bezier(0.22, 1, 0.36, 1)`. Skipped when
  `prefers-reduced-motion: reduce`.
- Accordion (Portfolio): WAAPI height/opacity, open 340ms / close 240ms,
  concurrent on switch; reduced motion handled by duration 0.
- Field canvas: opacity fades in over 900ms when `.has-field` is applied and is
  cut immediately when it is removed (context loss). On first attach the field
  adds a ~1.6 s entrance bloom as a pure function of simulation time. The
  colony's fixed 30 Hz lifecycle (roam, grow, divide, fuse) drives the living
  motion one event at a time; food cycles (sense → approach → engulf → digest →
  assimilate), warm vacuoles, organelle changes and lean state share the same
  deterministic timeline. Pointer, scroll, click, route energy and pause are
  live inputs. The pause control stops the loop on the last frame and resumes
  only when motion is allowed, the document is visible and the field is not
  review-controlled. Reduced motion draws the composed colony poster from the
  preserved colony state.
- Background pause control (footer): real button, keyboard/mouse operable, no
  layout shift, visible only with a live non-reduced field; it hides on WebGL
  context loss and returns when the field reports itself available again
  (`petrol-field-state` / `window.petrolFieldInfo.contextLost`); the preference
  survives reload and route changes do not reset the field clock.
- Hover/focus transitions: 160–200ms ease on colour, border, transform.
- `@media (prefers-reduced-motion: reduce)` disables all CSS transitions on
  interactive elements and hides `.scanline`; the field renders one static
  composed frame with no pause control or review hook.

## Accessibility

- Landmarks: `aside.rail` (label "Dossier index"), `nav` labels "Pages" /
  "Elsewhere", `main#main tabindex="-1"`, footer. Skip link targets `#main`.
- Focus: `:focus-visible { outline: 1px solid var(--signal); outline-offset:
  3px }`; `#main:focus { outline: none }` (programmatic focus target only).
- Current page: `routerLinkActive="is-active"` +
  `ariaCurrentWhenActive="page"`.
- Mobile menu toggle exposes `aria-expanded` and `aria-controls="mnav"`;
  `.mnav[hidden]` is removed with `display: none !important`; Escape closes it.
- Decorative arrows, numbers, rules and the canvas are `aria-hidden="true"`.
- The animated background is decorative but has a user-facing Pause/Resume
  control (WCAG 2.2.2). It is a plain action button whose accessible name is
  the action it performs ("Pause background" / "Resume background"), with no
  `aria-pressed` (that attribute combined with a changing label would give
  screen readers conflicting state); the label and the drawn pause/play mark
  change together so state is not conveyed by colour alone. The control is
  omitted when the field is static (reduced motion / no WebGL / context loss)
  and its state persists.
- **Contrast floor**: on `--bg`, `--ink` and `--muted` (≈7.5:1) clear WCAG AA
  for normal text; `--signal` ≈5.5:1 clears AA; `--dim` (#6c7570) ≈4.1:1 is
  below AA for small text and is therefore restricted to non-essential glyphs
  (arrows, the "plus" mark, inactive arrows). Content-bearing mono labels use
  `--muted` at ≥10px. If you need text on glass, use `--ink` or `--muted`.
  Never use `--muted` text on `--signal`.
- External-link meaning is conveyed in text (visually-hidden suffix), not only
  by arrow colour.
- Touch targets: mobile nav items min-height 54px, toggle min 44×44px, footer
  links min-height 40px; the footer motion control is 44px min-height under
  `@media (pointer: coarse)` (32px on fine pointers).
- Reduced motion as above.

## Content and budget notes

- `src/app/content/site-content.ts` is the single source of truth for copy,
  nav, links, `SITE.availability` and `SITE.base`; `PAGES` drives the pinned
  header. Do not duplicate copy in templates.
- Tool-to-project mapping on Toolkit is computed from `PROJECTS`; keep stack
  entries accurate so the "Used in" lines stay truthful. Do not add invented
  proficiency numbers, years or ratings.
- Imagery: none in the shell (no photo backdrop, no starfield); the visual
  identity is the CSS/canvas treatment only. Keep it that way for payload
  budget.
- Routes: `/about` (default), `/portfolio`, `/toolkit`, `/contact`; unknown
  paths redirect to about. `app.config.ts` provides only `provideRouter(routes)`
  (no animations provider needed — structural motion uses the Web Animations
  API directly and the background is one WebGL1 canvas field).
- Background review knobs (`?motionSeed=`, `?motionClusters=<5..20>`,
  `?motionHour=<0..23>`) are review-only and never persisted; do not surface
  them as UI or use them as product settings. The deterministic hook is
  `window.motionReviewSeek(ms, input?)`.

## How to add a page

1. Add the id to `PageId`, `PAGE_ORDER` and a `PAGES` entry (`number`, `label`,
   `heading`, `meta`) in `site-content.ts`.
2. Add the standalone component and its route in `src/app/app.routes.ts`.
3. Render only the page body (sections) in the component template; the shell
   supplies `.view`, `.view-top`, the sticky header and `.foot`.
4. Use the existing section-head / link / list primitives; add CSS only with
   existing tokens, and check 900px + 520px layouts.

## File map

| File | Role |
| --- | --- |
| `src/styles.css` | All tokens, shell recipe, primitives, responsive + reduced-motion rules |
| `src/index.html` | Fonts (Inter, IBM Plex Mono), meta, theme colour `#080b0b` |
| `src/app/app.component.*` | Shell: rail, mobile bar/menu, full-viewport field layer, sticky header, footer, route intro animation |
| `src/app/background/petrol-field.ts` | WebGL renderer/input/rAF shell for the living-cell field (food, organelles, vacuoles, lean); pause/route API, perf info and review hook |
| `src/app/background/cell-colony.ts` | Pure deterministic 30 Hz cell lifecycle simulation: homes, roaming, energy, division/fusion, food/meals, organelles/lean, poster |
| `src/app/app.routes.ts` / `app.config.ts` | Routes + `provideRouter` |
| `src/app/content/site-content.ts` | Copy, nav, pages chrome, tools, projects, links, availability/base |
| `src/app/about/*` | About body: hero + meta, bio columns, find me |
| `src/app/portfolio/*` | Project index + animated accordion, word-boundary previews |
| `src/app/toolkit/*` | Tool groups with derived "Used in" project lines |
| `src/app/contact/*` | Availability/base line + contact rows |
| `design-review/*` | Reference screenshots used for design review (not shipped) |
