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
- The overall aesthetic is **serenity**: quiet contrast, soft glass, and one
  uniform spacing rhythm. Macro spacing is always the same step - page gutters,
  pane padding and the gaps between panes all equal `--space-5` - so the page
  reads as evenly spaced rather than hand-tuned.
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
| `--glass-base` | `rgba(7, 16, 23, 0.60)` | Panes: dark base tint under the frost |
| `--glass-opaque` | `rgba(17, 31, 38, 0.94)` | `@supports` fallback fill |
| `--scene-wash` | `rgba(9, 18, 26, 0.32)` | Wash over the backdrop photo; retinted by daypart |
| `--color-text` | `#f5f7fa` | Body copy |
| `--color-text-muted` | `rgba(245, 247, 250, 0.80)` | Secondary copy |
| `--color-text-faint` | `rgba(245, 247, 250, 0.60)` | Metadata, external marks |
| `--color-accent` | `#ffc857` | Eyebrows, links, active marker |
| `--color-accent-contrast` | `#102027` | Text on accent (skip link) |
| `--color-focus` | `#ffd166` | Focus ring |
| `--color-scrim` | `rgba(5, 10, 14, 0.55)` | Drawer backdrop |

Contrast is measured on rendered pixels, not on token maths: text is sampled over
the brightest pixels of the space backdrop that sit behind the panes. Over the
darkest 99% of pane pixels the copy measures body `--color-text` 8.4:1 and
`--color-text-muted` 6.1:1; the worst single pane pixel still measures 6.4:1
body and 4.8:1 muted, so both clear WCAG AA everywhere. `--color-text-faint`
measures 3.2-3.8:1 and is therefore reserved for decorative marks - the
external-link arrow - and is never used for body copy. If you need text on
glass, use `--color-text` or `--color-text-muted`. Do not put muted text on
`--color-accent`.

`--color-accent` is safe on both glass and the plain backdrop (5.4:1 or better).

### Spacing

`--space-1` .25rem, `--space-2` .5rem, `--space-3` .75rem, `--space-4` 1rem,
`--space-5` 1.5rem, `--space-6` 2rem, `--space-7` 3rem, `--space-8` 4rem.

Spacing is intentionally reduced to a few fixed roles so the site stays serene
and evenly spaced. Nothing is fluid any more: the rhythm is the same from
320px to 1920px.

| Role | Token | Value |
| --- | --- | --- |
| Page inline padding (`--gutter`) | `--space-5` | 24px |
| Pane internal padding (`--pane-padding`) | `--space-5` | 24px |
| Gap between panes / page sections (`.page` gap) | `--space-5` | 24px |
| Gap between cards in a grid | `--space-5` | 24px |
| Stacked copy inside a pane (`.pane__body`, card content) | `--space-4` | 16px |
| Section heading to its content | `--space-4` | 16px |
| Eyebrow / title / lede cluster | `--space-3` | 12px |
| Tight label to value, meta marks | `--space-1` | 4px |

Rules: use the scale, never raw px/rem for spacing; if a new gap is needed,
reuse an existing role instead of inventing a value. Micro spacing (12px/16px)
lives inside a component; macro spacing (24px) lives between components.
`--space-6`+ is reserved for one-off editorial blocks, not the page shell.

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
| `--gutter` | `--space-5` (24px) | Page inline padding |
| `--pane-padding` | `--space-5` (24px) | Pane internals |

## Shell layout contract

```
+----------------------------------------------------------+
| app-root (100dvh, overflow hidden, isolation isolate)    |
|                                                          |
|  .app-backdrop (fixed, z 0, radial gradient + photo)       |
|    .scene-photo (random still, wide or tall crop)          |
|    .scene-scrim (navy wash + vignette)                     |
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
  1px bottom border; it stays put while `<main>` scrolls. It holds the menu
  toggle (see below).
- Menu toggle: one hamburger built from three CSS bars that morphs into a close
  (X) in place - no icon swap, no second control. The same markup is used in
  the toolbar and in the drawer, so open and close are the same affordance
  moving with the sidebar instead of a button that disappears behind it.
  - Mobile drawer open: the toolbar button fades out (and drops out of the tab
    order) because the drawer covers that corner; the drawer renders its own
    sticky close bar (`.app-sidenav__top`) at the top, above its scrolling nav.
  - Mobile drawer closed / desktop: the toolbar button is the single toggle,
    with `aria-expanded` and `aria-controls="snav"`.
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
  closed; the toolbar hamburger opens it; backdrop click and Escape close it;
  width `--sidebar-width-mobile`. While the drawer is open it owns the close
  control: a sticky close bar at the top of the drawer (hamburger morphed to X),
  so the toggle is never painted behind the sidebar.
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

- tint: a dark base wash `--glass-base` (this is what keeps copy readable over
  the bright parts of whichever backdrop photograph was drawn), then
  `--color-surface` plus a `145deg` sheen from `--glass-sheen-start` to
  `--glass-sheen-end`;
- frosting: `backdrop-filter: blur(var(--blur-pane)) saturate(var(--saturate-pane))`;
- edges: 1px `--color-border`, 1px inner top highlight `--glass-highlight`;
- depth: `--shadow-pane` and `--radius-pane`.

Frosting only samples what is painted inside the element's backdrop root, so the
shell paints `.app-backdrop` (radial gradient + baked space scene) and the
starfield layers inside `app-root`; `app-root`'s `isolation: isolate` makes that
the backdrop root for every pane. `<body>` carries the same gradient only as a
pre-bootstrap paint fallback.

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

### Disclosure card (Portfolio)

Portfolio entries are `.pane` cards that collapse to a title bar and expand in
place. Closed by default, several may be open at once, and the state is a
signal (`Set<string>` of project names) - no Material expansion panel and no JS
height measuring.

- Structure: `<article class="pane project-card">` > `<h3>` > native `<button
  class="project-card__trigger">` (title + chevron), then the panel with
  `role="region"`, `aria-labelledby` pointing at the trigger.
- Motion: the panel is a CSS grid whose `grid-template-rows` animates `0fr` to
  `1fr` over 260ms `cubic-bezier(.16, 1, .3, 1)` when opening, and back over
  200ms `cubic-bezier(.32, .72, 0, 1)` when closing - opening settles softly,
  closing feels decisive. The content lifts the last 8px over 300ms expo-out
  and the chevron rotates 180deg in 200ms.
- Reduced motion shortens the panel to 160ms and the content/chevron to 120ms
  instead of removing them: a snap reads as a bug, a quick fade does not.
- Collapsed state: `inert` on the panel (plus `min-height: 0; overflow: hidden`
  on the inner wrapper) - the card is visually a title bar, and the hidden
  content cannot receive focus, clicks or screen-reader navigation.
- Do not use `display: none` or `visibility: hidden` for the closed panel: the
  text should stay in the document for search engines and for the QA harness.
- The card grid stays `repeat(auto-fill, minmax(min(100%, 280px), 1fr))` with
  `align-items: start` so an expanded card grows only in its own track.

## Accessibility

- Landmarks: shell owns `<main id="main">`; pages own exactly one `<h1>`; sidebar
  bio uses non-heading text.
- Skip link is the first focusable element: "Skip to content" -> `#main`.
- Global `:focus-visible` ring: 2px solid `--color-focus`, offset 2px. Do not
  remove outlines; do not use `outline: none` in new code.
- Targets: interactive elements are at least 44x44px; menu links 44px min
  height.
- Drawer toggle is one accessible hamburger (44x44, accessible name, morphing
  bars); `aria-expanded` is bound to the drawer state and `aria-controls="snav"`.
  On mobile the in-drawer close button takes over and announces "Close
  navigation menu"; the covered toolbar button is removed from the tab order.
  Escape closes the overlay drawer as well - Material's sidenav does not do this
  itself, so `AppComponent` owns a document-level `keydown.escape` handler.
- Disclosure cards (Portfolio): the whole card header is a native `<button>`
  inside the `<h3>`, with `aria-expanded` and `aria-controls`; the pool is
  `inert` while closed so the description, chips and link cannot be tabbed to,
  and it stays in the DOM so content remains searchable.
- Reduced motion: the starfield animations are switched off and the backdrop
  photo is already a still. Functional motion (drawer, disclosure, route
  change) is kept but shortened and simplified - see the motion rules below.
  Never disable every transition with a `*` rule: Material's drawer transform
  is Web Animations and would keep sliding while the CSS transitions snapped,
  which is exactly the jank `prefers-reduced-motion` is meant to avoid.
- Colour is never the only signal (active nav also has an inset bar and
  `aria-current`).
- Images need `alt`; decorative layers (starfield, backdrop photo and its scrim)
  are `aria-hidden`.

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

Layering: `.app-backdrop` (z-index 0, the CSS gradient), then the stars
(z-index 0), all inside `app-root`'s isolated stacking context (which is also the
backdrop root the panes frost); the drawer container sits at z-index 1; the
sticky toolbar at z-index 30.

## Photo backdrop

Each visit paints one photograph from `src/app/background/gallery.config.ts`
(`BACKDROPS`, a curated pool of ten, drawn once by `pickBackdrop()`). The choice
is fixed for the session: no carousel, no rotation timer, no layout shift - a
single decoded still behind the shell.

- **Crops** - every frame ships two pre-cropped WebP files: `-wide` (16:9, up to
  2560px) and `-tall` (9:16, up to 1080px). The `<picture>` element swaps them at
  `(max-aspect-ratio: 1/1)`, so portrait and landscape viewports each get a crop
  made for their shape. `object-fit: cover` plus a per-image `object-position`
  (the `position` field) means the frame is never stretched and the runtime crop
  stays centred on the subject at unusual ratios.
- **Curation** - the pool is chosen for darkness and internal contrast, then
  dimmed at bake time where a frame was still too bright (brightness 0.80-0.90),
  so the `--glass-base` pane tint and the AA text tokens hold over the lightest
  pixel of the brightest frame. Do not raise an image's brightness without
  re-measuring pane contrast.
- **Scrim** - `.scene-scrim` layers a vertical navy wash (0.82 → 0.42 → 0.55 →
  0.86 alpha) plus `--scene-wash` over the photo. Only the wash is retinted by
  daypart; text tokens never move.
- **Layering** - `.scene-photo` and `.scene-scrim` are children of
  `.app-backdrop` (fixed, z 0, `aria-hidden`); `#stars*` sit above them and
  `mat-sidenav-container` above that (z 1). The radial gradient on
  `.app-backdrop` is the pre-bootstrap and `@supports` fallback.
- **Assets** - `src/assets/space/gallery/<id>-{wide,tall}.webp`, ~3.5 MB in the
  repo; a visit loads exactly one pair (`<picture>` selects one file, roughly
  60-590 KB wide / 30-330 KB tall).
- **Credits** - NASA/ESA/CSA James Webb Space Telescope, with Chandra data where
  credited; each entry carries a `credit` field. Check NASA's media usage policy
  before re-publishing.
- **Reduced motion** - the photo is already a still; only the starfield stops
  and the page transition collapses to a short cross-fade.
- **Changing the pool** - edit `BACKDROPS`, keep the filename convention and both
  crops so the `<picture>` contract holds, and re-run the contrast check.

## Page transitions

`provideRouter(routes, withViewTransitions())` in `src/app/app.config.ts` wraps
each navigation in a View Transition.

- `.app-backdrop`, `.app-toolbar` and `.app-sidenav` carry
  `view-transition-name`s and `::view-transition-*-<name>` is set to
  `animation: none`, so the scene, toolbar and sidebar are photographed once and
  held perfectly still.
- Only `.app-main` (`view-transition-name: app-page`) animates, which is what
  makes a navigation read as "the central content changed" rather than a whole
  page reload.
- Old page: 160ms `vt-page-out` - fades out, lifts 8px and softens with a 2px
  blur. New page: 360ms `vt-page-in` with a 40ms delay and a ~30% invisible
  lead-in, then an expo-out rise from 18px. The lead-in exists to stop the two
  pages ghosting over each other mid-fade.
- Reduced motion keeps the transition but makes it a pure cross-fade: 120ms
  out, 180ms in, no movement.
- Browsers without the View Transitions API fall back to a `page-enter`
  keyframe on the routed `<main>`: 420ms expo-out rise, 150ms opacity fade
  under reduced motion. `AppComponent` decides once per navigation whether the
  native API exists.
- View transitions fire after the router commits, so scroll restoration
  (`mat-sidenav-content` reset on `NavigationEnd`) still runs and the new page
  starts at the top.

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

- Copy rules: the site is personal, first person and dry - keep the playful
tone ("huge nerd", "Hi." sidebar, the 🖖🏿 footer). It is not a CV page: no
employment history, employer names, dates, phone number or résumé download.
Public links are the portfolio, LinkedIn and GitHub only. Skills belong in the
About "Tools I reach for" pane as grouped chips, not as a timeline.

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
- `src/assets/space/gallery/*.webp` - pre-cropped backdrop photographs
  (`-wide` 16:9 and `-tall` 9:16), committed as assets.
- `src/app/background/gallery.config.ts` - the backdrop pool and `pickBackdrop()`.
- `src/app/app.component.*` - shell: drawer, sticky toolbar, main landmark,
  space scene markup + scene motion, day part stamp.
- `src/app/app.config.ts` - router providers incl. `withViewTransitions()`.
- `src/app/menu/menu.component.*` - sidebar content.
- `tailwind.config.js` - Tailwind wiring; `font-sans` maps to `--font-sans`.
