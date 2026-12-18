# home

Personal portfolio site for Kwabena Manu — a dark, glass-styled Angular
single-page app. Content lives in the app itself; the finished static bundle is
published to GitHub Pages at <https://kmanu.github.io>.

## Stack

- Angular 22 (standalone components, `@angular/build` application builder)
- Tailwind CSS 3 for layout/spacing utilities
- TypeScript 6.0, Karma + Jasmine for unit tests
- Zone-based change detection, with no component library

The visual language, tokens, and component rules are documented in
[DESIGN.md](DESIGN.md) — treat that file as the design source of truth.

## Prerequisites

- Node.js 24.24.0 (pinned in `.nvmrc`; `package.json` requires 24.24.0 or newer)
- npm 11 (bundled with Node 24)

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

The backdrop is a live WebGL "petrol field" (`src/app/background/petrol-field.ts`)
fed by a deterministic cell-colony simulation. `AppComponent` creates one
canvas and keeps it alive across route changes, so the field does not restart
or flicker between pages. The colony seed and size derive from a per-tab visit
nonce and the local date/hour, and the field respects reduced-motion
preferences. Implementation notes live at the top of that file.

## Tests

```bash
npm test
```

Runs the Karma/Jasmine unit tests (headless Chrome is not configured by
default, so a browser window is launched locally).

## Publishing

Publishing is intentionally a manual owner action: merging a pull request into
`release` is the release switch. A local build does not publish anything.

The flow is:

1. Open a pull request into `release`. CI runs `npm ci` and the production
   build, uploads the build artifact, and does not deploy.
2. After checks pass, merge the pull request. The resulting push to `release`
   runs `.github/workflows/build_and_push_to_github_pages.yml`, adds a
   `404.html` copy of the app shell for direct URLs, and copies
   `dist/home/browser/` into the `master` branch of `KManu/KManu.github.io`
   using the `API_TOKEN_GITHUB` repository secret.
3. GitHub Pages serves that repository at <https://kmanu.github.io>.

Only a `push` event can reach the deploy step. The workflow uses the Node
version in `.nvmrc`, pins its actions to full commit SHAs, serializes runs per
workflow/ref, cancels superseded pull-request builds, and has a 15-minute job
timeout. The `master` branch of `KManu/KManu.github.io` is generated output —
never edit it by hand. `API_TOKEN_GITHUB` should be a narrowly scoped
fine-grained PAT with contents write access to that repository only.

## Branches

- `e-dossier-vitrine` — current development work
- `release` — publishing branch; a push here deploys

Keep changes off `release` except for merges that should go live.

## Troubleshooting

Use Node 24.24.0 (the version in `.nvmrc`). If `ng build`, `ng serve`, or
`npm ci` fails only with `spawn`/`EPERM`-style errors, check whether the
environment is blocking child processes rather than changing the code.

The deploy workflow needs the `API_TOKEN_GITHUB` secret with write access to
`KManu/KManu.github.io`; without it the build step still runs but the push
step fails.
