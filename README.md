# home

Personal portfolio site for Kwabena Manu — a dark, glass-styled Angular
single-page app. Content lives in the app itself; the finished static bundle is
published to GitHub Pages at <https://kmanu.github.io>.

## Stack

- Angular 17 (standalone components, application builder)
- Angular Material 17 — `pink-bluegrey` prebuilt theme, restyled for the dark
  `#102027` glass UI
- Tailwind CSS 3 for layout/spacing utilities
- TypeScript 5.2, Karma + Jasmine for unit tests

The visual language, tokens, and component rules are documented in
[DESIGN.md](DESIGN.md) — treat that file as the design source of truth.

## Prerequisites

- Node.js 20 or 22 (LTS) — recommended
- npm 10+

This repository was developed against Node 24, but the deploy workflow in
`.github/workflows/build_and_push_to_github_pages.yml` pins Node 20, so keep
local and CI runtimes close to avoid surprise build differences.

There is no separate backend, database, or external service to configure.

## Install

```bash
npm ci
```

`npm ci` installs strictly from `package-lock.json`. Do not upgrade
dependencies as part of ordinary changes — the lockfile is the source of truth.

## Development server

```bash
npm start
```

Serves the app at <http://localhost:4200/> with live reload. The dev server
defaults to the `development` configuration (source maps, no optimization).

## Production build

```bash
npm run build
```

The Angular application builder writes the deployable static site to
`dist/home/browser/` (not `dist/home/` directly — `dist/home/` also holds the
builder's server/prerender output, which is not published). The build applies
the `production` configuration by default, including budgets:

- initial bundle: warning at 800 kB, error at 1.2 MB
- per-component styles: warning at 6 kB, error at 10 kB

To build with development settings instead:

```bash
npm run build -- --configuration development
```

## Background and performance

The animated background is a restored CSS starfield plus a WebGL nebula layer.
Every look/cost knob is in one typed file — `src/app/background/nebula.config.ts`
— so you can rebalance without touching the shader:

- `NEBULA_PRESETS` has `minimum`, `low` (default), `balanced` and `high`.
  Swap the preset in `NEBULA_CONFIG` for a one-line quality change.
- Individual fields (`fps`, `resolutionScale`, `steps`, `octaves`, `speed`,
  `intensity`, `pixelated`, `pauseWhenHidden`, `respectReducedMotion`, `palette`)
  can be overridden on top.
- `enabled: false` disables the WebGL layer entirely and the plain CSS gradient
  backdrop remains.

The layer pauses while the tab is hidden and draws a single still frame when the
user prefers reduced motion (the starfield animations stop too). The design
rationale, tuning order and measured contrast are documented in
[DESIGN.md](DESIGN.md).

## Tests

```bash
npm test
```

Runs the Karma/Jasmine unit tests (headless Chrome is not configured by
default, so a browser window is launched locally).

## Publishing

Publishing is intentionally a manual owner action; this workspace does not
check out the deploy repository and nothing here commits or pushes.

The flow is:

1. Work happens on `angular_v17_upgrade` / `design-system-revamp` and is merged
   to the `release` branch.
2. A push to `release` triggers
   `.github/workflows/build_and_push_to_github_pages.yml`.
3. The workflow runs `npm ci` and `npm run build -- --configuration production`,
   then copies `dist/home/browser/` into the `master` branch of
   `KManu/KManu.github.io` using the `API_TOKEN_GITHUB` repository secret.
4. GitHub Pages serves that repository at <https://kmanu.github.io>.

Pull requests targeting `release` run the same install/build as a check but are
never pushed to the deploy repository. The `master` branch of
`KManu/KManu.github.io` is generated output — never edit it by hand.

## Branches

- `angular_v17_upgrade` / `design-system-revamp` — current development work
- `release` — publishing branch; a push here deploys

Keep changes off `release` except for merges that should go live.

## Troubleshooting

This workspace's sandbox can block child processes, so `ng build`, `ng serve`,
and `npm ci` may fail here even though the project is fine. Run builds and
tests in a normal terminal on your machine, or let CI do the production build.
If a build fails only with `spawn`/`EPERM`-style errors, that is the sandbox,
not the code.

The deploy workflow needs the `API_TOKEN_GITHUB` secret with write access to
`KManu/KManu.github.io`; without it the build step still runs but the push
step fails.
