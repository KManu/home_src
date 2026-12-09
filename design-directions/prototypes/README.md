# Nine interactive prototypes

This folder turns the nine directions in the portfolio study into real, navigable
pages. Each direction keeps its art direction from the master document, but is a
full-viewport site rather than a 16:9 scaled mock.

The master document is served at `/` from `design-directions/`. Every prototype
is served from `design-directions/prototypes/<slug>/`.

## Shared files

- `shared/content.js` — the only content source. `window.SITE` contains the
  name, summary, bio, approach, three highlights, five tool groups, all nine
  projects, links and navigation labels. Render from it; do not duplicate copy.
- `shared/proto.js` — `window.Proto` hash router and helpers.
  - `Proto.onChange(fn)` registers a render callback, then `Proto.start()`.
    The callback receives `(route, previousRoute)` where `route` is
    `{ name: "about" | "work" | "contact", id: string | null }`.
  - `Proto.go(name, id)` changes the hash.
  - `Proto.reduced()` is true for `prefers-reduced-motion`.
  - `Proto.qs`, `Proto.qsa`, `Proto.project(id)`, `Proto.focusMain()`.
  - Nav links use `href="#/about"` and `data-route="about"`; the router sets
    `aria-current="page"` and `.is-active`.
- `shared/base.css` — reset, focus styles, skip link, reduced-motion fallback.
  Each direction imports this first, then its own `styles.css`.
- `vendor/gsap.min.js` — GSAP 3.12.5.
- `vendor/ScrollTrigger.min.js` — for scroll-driven work (B, optionally A).
- `vendor/lenis.min.js` — optional smooth scrolling (B only). Disable it when
  `Proto.reduced()` is true.

Script order in every page:

```html
<link rel="stylesheet" href="../shared/base.css">
<link rel="stylesheet" href="./styles.css">
...
<script src="../vendor/gsap.min.js"></script>
<script src="../shared/content.js"></script>
<script src="../shared/proto.js"></script>
<script src="./script.js"></script>
```

Only add `ScrollTrigger` / `lenis` where the direction needs it. There is no
build step.

## Required behaviour for every direction

1. **Three routes**: `#/about`, `#/work`, `#/contact` (`#/work/<project-id>`
   for a project detail is welcome). Deep links and browser back/forward work.
2. **Navigation**: visible links to About, Portfolio and Contact. Active state.
   Mobile menu or a deliberate mobile nav. Keyboard operable. Escape closes any
   overlay. Route change moves focus to `#main` (or the main heading).
3. **About**: summary, intro, approach, the three highlights, and the five tool
   groups from `SITE.tools`.
4. **Work**: all nine projects from `SITE.work`, each with title, short line,
   stack and a detail view (expand, drawer, sheet or route). Show the external
   URL only when `project.url` exists.
5. **Contact**: `mailto:kobbykmanu7@gmail.com`, LinkedIn, GitHub, availability
   and location. No fake form that silently does nothing.
6. **Footer**: a small real footer with email / LinkedIn / GitHub.
7. **Motion**: each route transition fits the direction (see below), powered by
   GSAP. Respect `prefers-reduced-motion` — content must still change, nothing
   should be hidden behind an animation that never runs.
8. **Responsive**: check 1440×900 and 390×844. No horizontal page overflow.
   Internal scrollers (work tables, horizontal strips) are fine but must be
   obvious and keyboard/touch usable. Touch targets at least 40px.
9. **Accessibility**: one `<h1>` per view, skip link, visible focus, alt text for
   images, `aria-current`, and no text baked into images.
10. No console errors. No external JS. Google Fonts links are allowed.

## Images

From a prototype folder, media is at `../../media/`. Use:

- `../../media/lion.webp` — Lion Nebula (violet ring on black)
- `../../media/panorama.webp` — Dynamic Panorama of Star Formation (gold/blue)
- `../../media/cosmic-ghost.webp` — Cosmic Ghost in Carina (warm orange)
- `../../media/relic.webp` — dense star field
- `../../media/cathead.webp` — Cat's Head / blue-orange (check before using)

Do not add a fake star field. Each direction's rule about the sky still applies.

## The nine directions

### A — Matte (`a-matte/`)
Calm, dark, curated. Background `#06080c`, surface `#0b1018`, text `#eef2f6`,
muted `#a8b2be`, accent `#ffc857`, hairlines `rgba(255,255,255,.08)`.
A 56–64px top bar with wordmark and nav. About: eyebrow, large `h1` (clamp to
about 84px), summary, then a 16:9 bordered plate using `../../media/lion.webp`
with a caption below. Bio and tools read as prose. Work: an index of project rows;
clicking a row expands a calm detail block or opens a side sheet. Contact: a
short letter with links.
Motion: 420–520ms crossfade + 10px rise; no bounce; a subtle image scale
(1.03) on load. GSAP only; ScrollTrigger optional.

### B — Observatory (`b-observatory/`)
Cinematic and editorial. Hero is a full-bleed `../../media/panorama.webp` window
(about 62–72vh) with a small solid caption pill. The reading sheet overlaps the
hero with a rounded top edge and a hairline. Sections: About, Selected work,
Contact. Hero has gentle scroll parallax/zoom; the sheet rises once; work cards
reveal in stagger. Project details open as a modal sheet over the dark page.
Use GSAP + ScrollTrigger; Lenis is optional but if used, disable it under
reduced motion and on touch. Navigation: top links scroll to sections with
active state via ScrollTrigger; project modal has Escape/close.

### C — Quiet side (`c-quiet/`)
The current shell with the glass and haze taken off. Persistent 260–300px
sidebar (collapses to a drawer under 760px) with "Hi.", the name, About /
Portfolio, LinkedIn / GitHub. Main panel is a real page: About with one framed
photo (Lion) and a caption, Work as a list, Contact. No frosted glass on
reading surfaces. Background can use a very low-opacity ambient image, but body
copy sits on an opaque panel. Motion: 240–300ms panel slide + fade, drawer
with backdrop; no blur transitions.

### D — Ledger (`d-ledger/`)
A warm paper document. Background `#f3ede2`, ink `#1b1a17`, rust `#a9432c`;
Newsreader for display and Inter for text. Running head with name / role /
location and nav; content in a two-column document (main ~64%, margin ~36%).
About: 01 — About, large serif name, summary, bio, selected highlights and a
margin note with the quote and approach. Work: numbered rows that expand into
detail, or a work page with the full list. Contact: a letter. Motion: rules draw
in, page content fades/rises 12px over 300–380ms; expandable rows animate height.
No images, no glass.

### E — Dossier (`e-dossier/`)
Graphite engineering document. Background `#0b0d0f`, ink `#e8e6e1`, signal
`#e2573f`; Inter and IBM Plex Mono. Fixed 22% index rail with 01 About, 02 Work,
03 Toolkit, 04 Contact, status/location/updated. Main sheet with grid.
Routes or in-page sections share the rail; the rail marker follows the route.
Work is a dense table; selecting a row opens a detail drawer or expands it.
Keyboard 1–4 changes view; Escape closes. Motion: scanline/8px flash + mono
label reveal, 200–300ms; no large soft fades. No images.

### F — Signage (`f-signage/`)
A white exhibition sign. Background `#f7f6f3`, ink `#101010`, red `#e23b2e`;
Archivo display and Inter. 12-column hairline grid. Huge `01` / `02` / `03`
page numerals; About, Work and Contact are separate views. Nav is a top rule
with About / Portfolio / Contact. Work is a bold list of all nine projects,
clicking opens a detail route or sheet. Contact is a large statement + links.
Motion: hard clip-path wipe or instant swap, 220–320ms, no easing softness;
arrow keys previous/next; no fades that make it feel like a template.

### G — Vitrine (`g-vitrine/`)
One pane of smoked glass over a petrol-colour field. Background `#061417`,
ink `#eef7f3`, muted `#9fb6ad`, coral and mint orbs; Instrument Serif display
and Inter. A single 74–82% glass pane, rounded, with a lit top edge and a soft
shadow. Inside: About / Work / Contact as tabs or a top nav. Work rows expand
inside the pane. The pane tilts a few degrees with the pointer; the orbs drift
slowly; route changes blur/morph the content (300–450ms). Lens badge. No
photographs. Do not multiply glass cards — one pane is the concept.

### H — Enamel (`h-enamel/`)
A flat enamel sign. Oxblood field `#6d211f`, cream sign `#f2e6cf`, ink
`#1c1712`, cobalt shadow `#1d3a63`, amber `#e8b64a`; Space Grotesk. The sign is
the page: 3px black border, hard cobalt offset shadow, no blur. Nav About /
Portfolio / Contact. Work is a bold list; contact is a stamp + links. Motion is
deliberately instant or a very hard 80–120ms cut. Hover inverts. No easing, no
soft shadows, no gradients.

### I — Instrument (`i-instrument/`)
A brushed steel field around a dark machined faceplate. Steel `#c9ccd0`,
plate `#14171b`, ink `#e9ecef`, amber `#ffb000`; Inter and IBM Plex Mono.
Screws, etched labels, serial, one amber LED. Four tabs or switches: About,
Work, Toolkit, Contact; the LED marks the active panel. Work is a dense table
with rows; selecting one opens a detail bay. Keyboard. Motion: mechanical snap
(120–180ms, steps-like easing), LED blink; no floats or soft fades. No images.

## Acceptance checklist

- `node --check prototypes/<slug>/script.js` passes (if Node is present).
- Page returns 200 at `http://127.0.0.1:4173/prototypes/<slug>/`.
- 1440×900 and 390×844: no horizontal document overflow; nav works; each route
  renders readable content; project detail opens and closes; external links are
  real; console clear.
- Reduced motion: routes still change, focus still moves, no content disappears.

Do not edit `shared/`, `vendor/`, other slugs, or the master document. If a
shared change is truly needed, note it in your handoff instead.
