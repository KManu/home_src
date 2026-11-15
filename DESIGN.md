# Design System

Status: active. This document is the source of truth for the visual system and
the application shell. Pages, components and future work build on the tokens and
primitives defined here; when in doubt, use a token instead of a literal value.

Stack in one line: Angular 17 standalone components, Angular Material 17 (dark
prebuilt theme), Tailwind 3 for utility escape hatches, plain CSS for the system.

## Goals

- Keep the site's identity: deep navy, soft glow, animated starfield, glass panes.
- No page-level scroll. The shell is exactly one viewport tall; each pane owns
  its own scrolling.
- One token palette, one pane recipe, one page recipe. Pages should not invent
  colours, spacing or radii.
- Accessible by default: keyboard, focus, reduced motion, contrast, landmarks.
- No new dependencies. Angular 17.0.x APIs only (no signal queries).

## Tokens

All tokens live on `:root` in `src/styles.css`.

### Colour

| Token | Value | Use |
| --- | --- | --- |
| `--color-bg` | `#102027` | Base page colour |
| `--color-bg-deep` | `#090a0f` | Radial gradient outer stop |
| `--color-bg-glow` | `#1b2735` | Radial gradient inner stop |
| `--color-surface` | `rgba(255, 255, 255, 0.07)` | Glass fill: panes, sidebar, pills |
| `--color-surface-strong` | `rgba(255, 255, 255, 0.13)` | Active/hover fill |
| `--color-surface-hover` | `rgba(255, 255, 255, 0.10)` | Hover wash, chips |
| `--color-border` | `rgba(255, 255, 255, 0.16)` | Pane borders, dividers |
| `--color-border-strong` | `rgba(255, 255, 255, 0.30)` | Hover borders |
| `--color-chrome` | `rgba(13, 27, 33, 0.66)` | Sticky toolbar fill |
| `--glass-sheen-start` | `rgba(255, 255, 255, 0.10)` | Panes: sheen top-left |
| `--glass-sheen-end` | `rgba(255, 255, 255, 0.02)` | Panes: sheen bottom-right |
| `--glass-highlight` | `rgba(255, 255, 255, 0.18)` | Panes: 1px inner top edge |
| `--glass-opaque` | `rgba(17, 31, 38, 0.94)` | `@supports` fallback fill |
| `--color-text` | `#f5f7fa` | Body copy |
| `--color-text-muted` | `rgba(245, 247, 250, 0.72)` | Secondary copy |
| `--color-text-faint` | `rgba(245, 247, 250, 0.55)` | Metadata, external marks |
| `--color-accent` | `#ffc857` | Eyebrows, links, active marker |
| `--color-accent-contrast` | `#102027` | Text on accent (skip link) |
| `--color-focus` | `#ffd166` | Focus ring |
| `--color-scrim` | `rgba(5, 10, 14, 0.55)` | Drawer backdrop |

Contrast, measured on rendered pixels over the glass (7% white frost plus sheen,
so these already include it). With the nebula running at `intensity: 0.35` and
sampling the brightest backdrop pixels behind text - the worst case the user can
actually hit - panes measure body `--color-text` 7.2:1 and
`--color-text-muted` 4.7:1; the sidebar measures 9.1:1 and 5.6:1. With the
nebula disabled the same measurements rise to 12.6:1 / 7.3:1. `--color-text-faint`
(4.9:1 on the plain gradient, ~3.5:1 on the brightest nebula patch) is reserved
for decorative marks - the external-link arrow - and is never used for body
copy. If you need text on glass, use `--color-text` or `--color-text-muted`. Do
not put muted text on `--color-accent`.

`--color-accent` is safe on both glass and the plain backdrop (5.4:1 or better).
Raising `intensity` in `src/app/background/nebula.config.ts` raises the backdrop
luminance under the panes and therefore lowers these numbers - the 0.35 default
is the measured ceiling for keeping muted text at AA.

### Spacing

`--space-1` .25rem, `--space-2` .5rem, `--space-3` .75rem, `--space-4` 1rem,
`--space-5` 1.5rem, `--space-6` 2rem, `--space-7` 3rem, `--space-8` 4rem.

Use the scale for gaps and padding. Fluid page gutters are `--gutter`
(`clamp(1rem, 3vw, 2.5rem)`); pane internals use `--pane-padding`
(`clamp(1.25rem, 2.5vw, 2rem)`).

### Typography

| Token | Value |
| --- | --- |
| `--font-sans` | `'Quicksand', 'Open Sans', system-ui, -apple-system, 'Segoe UI', sans-serif` |
| `--text-xs` | .75rem |
| `--text-sm` | .875rem |
| `--text-base` | 1rem |
| `--text-lg` | 1.125rem |
| `--text-xl` | `clamp(1.25rem, 1.1rem + .6vw, 1.5rem)` |
| `--text-2xl` | `clamp(1.5rem, 1.25rem + 1.1vw, 2rem)` |
| `--text-3xl` | `clamp(1.875rem, 1.5rem + 1.7vw, 2.75rem)` |
| `--leading-tight` | 1.15 |
| `--leading-snug` | 1.35 |
| `--leading-normal` | 1.6 |
| `--tracking-wide` | .08em |

Rules: headings use `--leading-tight`/`--leading-snug`; body copy uses
`--leading-normal`; uppercase micro-labels use `--tracking-wide`. Copy fills the
pane's content width — the pane's `--pane-padding` defines the measure, so do
not add artificial `max-width`s to page copy. Fonts are loaded in
`src/index.html` with `display=swap` and preconnect; there is no CSS `@import`
for fonts.

### Radii, effects, layout

| Token | Value | Use |
| --- | --- | --- |
| `--radius-sm` | 6px | Small controls |
| `--radius-md` | 10px | Links, buttons |
| `--radius-lg` | 16px | Nested panels |
| `--radius-pane` | 20px | `.pane` |
| `--radius-pill` | 999px | Chips, pill buttons |
| `--blur-pane` | 12px | Pane/toolbar backdrop blur |
| `--saturate-pane` | 1.35 | Backdrop saturation with the blur |
| `--shadow-pane` | `0 18px 48px rgba(3, 7, 12, .55)` | Panes, sidebar |
| `--shadow-raised` | `0 28px 72px rgba(3, 7, 12, .65)` | Overlays (reserved) |
| `--ring-focus` | `0 0 0 3px rgba(255, 209, 102, .85)` | Focus halo (reserved) |
| `--sidebar-width` | `clamp(260px, 26vw, 360px)` | Desktop drawer |
| `--sidebar-width-mobile` | `min(86vw, 340px)` | Overlay drawer |
| `--content-max` | 1120px | Page column |
| `--header-height` | 3.5rem | Sticky toolbar |
| `--gutter` | `clamp(1rem, 3vw, 2.5rem)` | Page inline padding |
| `--pane-padding` | `clamp(1.25rem, 2.5vw, 2rem)` | Pane internals |

## Shell layout contract

```
+----------------------------------------------------------+
| app-root (100dvh, overflow hidden, isolation isolate)    |
|                                                          |
|  .app-backdrop (fixed, z 0, radial gradient)             |
|  #stars / #stars2 / #stars3  (fixed, z 0, pointer none)  |
|                                                          |
|  mat-sidenav-container (100%, transparent, z 1)          |
|  +----------------+------------------------------------+ |
|  | mat-sidenav    | mat-sidenav-content (ONLY scroller)| |
|  | (self scroll)  | +--------------------------------+ | |
|  |  sidebar menu  | | header.app-toolbar (sticky,30) | | |
|  |                | +--------------------------------+ | |
|  |  bio           | | main#main (router-outlet)       | | |
|  |  nav links     | |   .page                         | | |
|  |  divider       | |     .page-header                | | |
|  |  social links  | |     .pane ...                   | | |
|  |  easter egg    | |   (scrolls; body never does)    | | |
|  +----------------+------------------------------------+ |
+----------------------------------------------------------+
```

Scroll ownership:

- `html`, `body`, `app-root`: height 100%, `overflow: hidden`. The visible
  background is `.app-backdrop` inside `app-root`; `<body>` repeats the same
  gradient only as a pre-bootstrap fallback. No page scrollbars, ever.
- `mat-sidenav-content` (Material `.mat-drawer-content`): the single content
  scroll container (`overflow-y: auto`). It contains the sticky toolbar and
  `<main id="main">`.
- `mat-sidenav`: scrolls independently (`overflow-y: auto`); the menu keeps the
  footer pinned with `margin-top: auto`; no `100vh` heights inside it.
- Sticky toolbar: `position: sticky; top: 0; z-index: 30`, glass background,
  1px bottom border; it stays put while `<main>` scrolls.
- Router `NavigationEnd`: mobile drawer closes; content scroll resets to top
  (rAF, after the new view renders).

Rule of thumb: exactly one scroll owner per axis. Pages must never set
`height: 100vh`, `overflow: auto`, or nested scroll containers.

## Responsive rules

- Breakpoint: `(max-width: 959px)` is mobile, via `BreakpointObserver` (CDK) and
  one constant in `app.component.ts`; the same breakpoint is mirrored in the
  shell SCSS.
- Desktop (>= 960px): `mode="side"`, drawer open, no backdrop; sidebar width
  `--sidebar-width`; content column max `--content-max`.
- Mobile (< 960px): `mode="over"`, backdrop (`--color-scrim`), drawer starts
  closed; toolbar toggle opens it; backdrop click and Escape close it; width
  `--sidebar-width-mobile`; toggle is icon-first (label hidden).
- Breakpoint changes re-apply the default drawer state (desktop open, mobile
  closed) and the mode changes without a reload.
- No horizontal overflow from 320px to 1920px. Use `minmax(0, 1fr)` grid
  columns, `min-width: 0` on flex children, and `overflow-wrap: anywhere` for
  long words/links.

## Primitives

### Page

```html
<div class="page">
  <header class="page-header">
    <p class="eyebrow">Section</p>
    <h1>Page title</h1>
    <p>One-sentence lede.</p>
  </header>
  <section class="pane" aria-labelledby="x">
    <div class="pane__header"><h2 id="x">Heading</h2></div>
    <div class="pane__body">...</div>
  </section>
</div>
```

`.page` owns max width, gutters and vertical rhythm (flex column, gap
`--space-5`). `.pane` is the glass surface; `.pane__header` and `.pane__body`
own the internal padding. Do not add padding to `.pane` itself, do not override
its colours, and do not add a `<main>` in a page - the shell owns the one
`<main id="main">` landmark.

`.page-header` owns the heading rhythm. `.eyebrow` is an accent uppercase label.
`.chip` is a pill for short metadata (tech tags). `.visually-hidden` is the
screen-reader-only utility.

### Glass recipe

One recipe, defined once on `.pane` in `src/styles.css` and reused by the
sidebar and toolbar:

- tint: `--color-surface` plus a `145deg` sheen from `--glass-sheen-start` to
  `--glass-sheen-end`;
- frosting: `backdrop-filter: blur(var(--blur-pane)) saturate(var(--saturate-pane))`;
- edges: 1px `--color-border`, 1px inner top highlight `--glass-highlight`;
- depth: `--shadow-pane` and `--radius-pane`.

Frosting only samples what is painted inside the element's backdrop root, so the
shell paints `.app-backdrop` (the radial gradient) and the starfield layers
inside `app-root`; `app-root`'s `isolation: isolate` makes that the backdrop
root for every pane. `<body>` carries the same gradient only as a pre-bootstrap
paint fallback.

Rules: one blur radius for the whole site; never add a `backdrop-filter` to an
ancestor of a pane (nested backdrop roots make the inner frost sample the wrong
layer); do not raise the fill alpha to get "more glass" - lower the sheen or
raise the blur instead. Browsers without `backdrop-filter` get the `@supports`
fallback fill `--glass-opaque`, which keeps the text contrast unchanged.

### Sidebar / navigation

`nav-content` (MenuComponent) renders a glass sidebar: bio block (visually
heading-like `<p>` elements - pages own the document's single `<h1>`), divider,
About/Portfolio router links, divider, LinkedIn/GitHub external links, and the
easter-egg footer pinned to the bottom. Links use the global `.nav-link` class:
44px minimum height, full width, hover wash, accent inset bar when active,
`routerLinkActive` plus `ariaCurrentWhenActive="page"`. External links set
`target="_blank" rel="noopener noreferrer"` and announce "opens in a new tab".

## Accessibility

- Landmarks: shell owns `<main id="main">`; pages own exactly one `<h1>`; sidebar
  bio uses non-heading text.
- Skip link is the first focusable element: "Skip to content" -> `#main`.
- Global `:focus-visible` ring: 2px solid `--color-focus`, offset 2px. Do not
  remove outlines; do not use `outline: none` in new code.
- Targets: interactive elements are at least 44x44px; menu links 44px min
  height.
- Drawer toggle has an accessible name, `aria-expanded` bound to drawer state
  and `aria-controls="snav"`.
- Reduced motion: starfield animations are switched off, the nebula draws a
  single still frame, and all transitions / animations are reduced via
  `prefers-reduced-motion: reduce`.
- Colour is never the only signal (active nav also has an inset bar and
  `aria-current`).
- Images need `alt`; decorative layers (starfield) are `aria-hidden`.

## Starfield

The three star layers (`#stars`, `#stars2`, `#stars3`) and `@keyframes
animStar` are restored byte-for-byte from the original release build
(`origin/release: src/app/app.component.scss`) into `src/starfield.css`. That is
deliberate: the star positions and the parallax timing are the site's identity,
so they are not regenerated or rounded. `src/starfield.css` is imported before
the Tailwind layers in `src/styles.css`.

Only two things were added around the original rules: a shared rule making the
layers `position: fixed; top: 0; left: 0; z-index: 0; pointer-events: none`, and
the reduced-motion opt-out. The old `html`, `#particlesElement` and `#title`
rules were intentionally dropped - the background gradient now lives on
`.app-backdrop` and `<body>` (fallback) via tokens, and the title layer is no
longer used.

Layering: `.app-backdrop` (z-index 0, the CSS gradient), then the `<app-nebula>`
canvas (z-index 0, above the gradient and below the stars), then the stars
(z-index 0), all inside `app-root`'s isolated stacking context (which is also the
backdrop root the panes frost); the drawer container sits at z-index 1; the
sticky toolbar at z-index 30.

## Galactic background (nebula)

On top of the restored starfield there is a WebGL "volumetric nebula": a
half-resolution raymarched fragment shader that draws slow, tinted depth slices
plus twinkling stars behind the glass. It is a background layer, never content -
it has no DOM semantics, no text, and no pointer events.

All cost knobs live in one typed file: `src/app/background/nebula.config.ts`.

| Knob | Default | What it costs |
| --- | --- | --- |
| `enabled` | `true` | `false` creates no WebGL context and leaves the gradient backdrop |
| `fps` | `15` (preset `low`) | frames per second; the drift is slow, so 15 is the practical floor and 10 starts to step |
| `resolutionScale` | `0.35` | pixels rendered, then upscaled; cost is linear in area, so 0.35 is ~1/8 the pixels |
| `maxPixelRatio` | `1` | caps DPR so retina phones do not multiply the work |
| `steps` | `22` | raymarch samples; step size is derived from it so brightness is stable |
| `octaves` | `3` | noise detail per sample |
| `speed` | `1` | drift multiplier |
| `intensity` | `0.35` | overall nebula brightness; also the text-contrast safeguard (see below) |
| `starThreshold` | `0.99` | higher = fewer, brighter stars |
| `pixelated` | `false` | `image-rendering: pixelated` for the chunky 8-bit upscale |
| `pauseWhenHidden` | `true` | stops the loop while the tab is hidden |
| `respectReducedMotion` | `true` | one still frame instead of the loop |
| `palette` | teal/magenta/warm core | hex colours parsed into the shader at startup |

`NEBULA_PRESETS` (minimum / low / balanced / high) are spreads for
`NEBULA_CONFIG`; switch quality with one edit:

```ts
export const NEBULA_CONFIG: NebulaConfig = {
  ...NEBULA_PRESETS.balanced, // instead of low
  // ...overrides
};
```

`NebulaComponent` (`src/app/background/nebula.component.ts`) obeys the config:
it sizes the drawing buffer from the viewport, `resolutionScale` and
`maxPixelRatio`, throttles `requestAnimationFrame` to `fps`, stops on
`visibilitychange`, draws a single still frame under reduced motion (and reacts
if the user changes that setting live), survives context loss, and hides the
canvas when WebGL or the shader is unavailable so the CSS gradient shows
through. The shader's step count and octave count are compiled in as `#define`s,
so changing them recompiles the program rather than adding a loop branch.

Performance notes: the canvas itself is cheap; the real cost is the glass panes
re-blurring a moving background every frame, which is why the blur radius stays
fixed at `--blur-pane` and the background drifts slowly rather than scrolling.
If a low-end machine stutters, lower `fps` first, then `resolutionScale`, then
`steps` - in that order - or set `enabled: false`.

## Material theme decision

The app uses Material's dark prebuilt theme (pink-bluegrey) so native Material
chrome (drawer, divider, ripple) starts dark and only minimal overrides are
needed: the theme token `--mat-sidenav-scrim-color` is re-pointed at
`--color-scrim`, and `mat-divider` uses `--color-border`. Material 17 injects
its component CSS at runtime, after this stylesheet, so overrides that must win
should either target a theme token or use `!important` - never a same-specificity
rule. Panes and the sidebar are glass surfaces from the token palette;
Material's default drawer background is overridden by the shell styles. Do not
re-theme Material component-by-component; extend tokens first.

## Content and budget notes

- Production budgets: initial bundle 800kB warning / 1.2MB error; any component
  style 6kB warning / 10kB error. Keep component SCSS small; global CSS lives in
  `src/styles.css`. No new dependencies - fonts are the only external requests.
- Hosting is static; the shell must work with client-side routing and direct
  deep links (hash-free paths handled by the host).

## How to add a page

1. Create a standalone component with `selector: 'app-<name>'`, route it in
   `app.routes.ts` (out of scope for this doc's owner; coordinate).
2. Template: root `<div class="page">`, `<header class="page-header">` with an
   `.eyebrow`, exactly one `<h1>`, optional lede, then `<section class="pane">`
   blocks. No `<main>`, no page scroll containers.
3. Style with plain CSS/SCSS using tokens only; keep it under the component
   style budget. Put shared visuals in `src/styles.css` instead of copying.
4. Add links where needed; keep external links safe
   (`rel="noopener noreferrer"`) and announce new tabs.
5. Verify at 320px / 768px / 1280px / 1920px and with keyboard only.

## File map

- `src/index.html` - document metadata, fonts, no Roboto.
- `src/styles.css` - tokens, base, primitives, Material overrides.
- `src/starfield.css` - restored star layers and `animStar` keyframes.
- `src/app/background/nebula.config.ts` - every nebula perf/look knob (start here).
- `src/app/background/nebula.component.ts` - the WebGL layer that obeys it.
- `src/app/app.component.*` - shell: drawer, sticky toolbar, main landmark.
- `src/app/menu/menu.component.*` - sidebar content.
- `tailwind.config.js` - Tailwind wiring; `font-sans` maps to `--font-sans`.
