---
type: Module
title: scripts
description: Node build helpers, tests, post-build checks, the legacy Web Edition installer, and Python asset generators.
resource: ../../scripts
tags: [module, tooling]
status: stable
generated: { by: antigravity/gemini-3-pro, at: 2026-12-06T15:37:21Z }
verified:
  - { by: claude/opus-5.5, at: 2026-11-06T00:26:58Z }
  - { by: claude-code/claude-opus-5-5, at: 2026-11-19T18:52:54Z }
  - { by: antigravity/gemini, at: 2026-11-23T14:27:44Z }
  - { by: antigravity/deepcoder, at: 2026-12-03T19:30:29Z }
  - { by: antigravity/gemini-2.5-pro, at: 2026-12-05T13:15:35Z }
  - { by: antigravity/gemini-3-pro, at: 2026-12-06T19:51:55Z }
sources:
  - id: consortium-boundary-test-mjs
    resource: ../../scripts/palette-boundary.test.mjs
    title: scripts/palette-boundary.test.mjs
    digest: sha256:8c3554ec3cf2484d
    last_modified: 2026-11-26T21:35:42Z
  - id: browser-test
    resource: ../../scripts/browser/palette-studio-onboarding.browser.test.mjs
    title: scripts/browser/palette-studio-onboarding.browser.test.mjs
    digest: sha256:d3c3a351f9451d1e
    last_modified: 2026-12-05T13:57:47Z
  - id: scripts
    resource: ../../scripts
    title: scripts/
    digest: sha256:199a496818bd92f9
    last_modified: 2026-12-06T19:50:57Z
  - id: package-json
    resource: ../../package.json
    title: package.json
    digest: sha256:02d8d94a8137d5c7
    last_modified: 2026-12-05T13:57:47Z
  - id: guides-consortium-test-mjs
    resource: ../../scripts/guides-palette.test.mjs
    title: scripts/guides-palette.test.mjs
    digest: sha256:4da1c5ab8ea9efb5
    last_modified: 2026-11-25T11:27:38Z
  - id: consortium-grid-check-mjs
    resource: ../../scripts/palette-grid-check.mjs
    title: scripts/palette-grid-check.mjs
    digest: sha256:e803d86722194a38
    last_modified: 2026-11-25T11:27:38Z
  - id: built-modules-test-mjs
    resource: ../../scripts/built-modules.test.mjs
    title: scripts/built-modules.test.mjs
    digest: sha256:1be5b9c21d463857
    last_modified: 2026-11-26T21:35:42Z
  - id: expect-fail-mjs
    resource: ../../scripts/expect-fail.mjs
    title: scripts/expect-fail.mjs
    digest: sha256:765bd5c1dab1b6c2
    last_modified: 2026-11-17T10:52:11Z
  - id: font-fallback-metrics-mjs
    resource: ../../scripts/font-fallback-metrics.mjs
    title: scripts/font-fallback-metrics.mjs
    digest: sha256:af61386628adc5fe
    last_modified: 2026-11-13T04:47:00Z
  - id: ratchet-mjs
    resource: ../../scripts/quality/ratchet.mjs
    title: scripts/quality/ratchet.mjs
    digest: sha256:8dc8323b87a1ea9b
    last_modified: 2026-11-22T22:39:24Z
  - id: ci-deploy-test-mjs
    resource: ../../scripts/ci-deploy.test.mjs
    title: scripts/ci-deploy.test.mjs
    digest: sha256:e4bef9b9cbe6d003
    last_modified: 2026-11-16T22:35:45Z
  - id: vectors-mjs
    resource: ../../scripts/fixtures/climate/vectors.mjs
    title: scripts/fixtures/climate/vectors.mjs
    digest: sha256:fc023248ed04b878
    last_modified: 2026-11-24T11:28:44Z
  - id: check-built-site-mjs
    resource: ../../scripts/check-built-site.mjs
    title: scripts/check-built-site.mjs
    digest: sha256:e0f8382737ad2dbe
    last_modified: 2026-12-06T15:44:54Z
  - id: rules-test-mjs
    resource: ../../scripts/quality/ast-grep/rules.test.mjs
    title: scripts/quality/ast-grep/rules.test.mjs
    digest: sha256:3993101a22fc3722
    last_modified: 2026-11-23T21:07:43Z
  - id: sgconfig-yml
    resource: ../../sgconfig.yml
    title: sgconfig.yml
    digest: sha256:2c703f0a6786cc90
    last_modified: 2026-11-13T06:47:29Z
  - id: parked-markers-json
    resource: ../../scripts/plan/parked-markers.json
    title: scripts/plan/parked-markers.json
    digest: sha256:ba0c7fe695f12500
    last_modified: 2026-11-25T11:27:38Z
  - id: harness-mjs
    resource: ../../scripts/browser/harness.mjs
    title: scripts/browser/harness.mjs
    digest: sha256:b8cbb2e5aa5ee385
    last_modified: 2026-11-25T11:27:38Z
  - id: consortium-pp-b1-test-mjs
    resource: ../../scripts/palette-pp-b1.test.mjs
    title: scripts/palette-pp-b1.test.mjs
    digest: sha256:33849b602ae1e04c
    last_modified: 2026-11-26T08:32:52Z
  - id: consortium-said-mjs
    resource: ../../scripts/palette-said.mjs
    title: scripts/palette-said.mjs
    digest: sha256:53555999d18e1d34
    last_modified: 2026-11-25T11:43:47Z
  - id: browser-tests-test-mjs
    resource: ../../scripts/browser-tests.test.mjs
    title: scripts/browser-tests.test.mjs
    digest: sha256:6056bd64741ba1fb
    last_modified: 2026-11-25T11:27:38Z
  - id: consortium-pf-env-mjs
    resource: ../../scripts/palette-pf-env.mjs
    title: scripts/palette-pf-env.mjs
    digest: sha256:15c6dfa412f3b3ef
    last_modified: 2026-11-25T11:27:38Z
---

# Responsibility

Tooling around the Astro build. Nothing here ships to the browser except generated files written under `public/`.

# Key files

| File | Role | Run by |
|---|---|---|
| [visual-parity.mjs](../../scripts/visual-parity.mjs) | captures `fullPage: true` Desktop Light/Dark (`1440×900`) and Mobile (`390×844`) PNGs, verifies zero horizontal overflow/console errors, and checks stylesheet line-count budgets | by hand during UI parity checks |
| [install-web-edition.mjs](../../scripts/install-web-edition.mjs) | verifies and installs a Web Edition tarball under `dist/client/app/` | `npm run install:web-edition` |
| [install-consortium.mjs](../../scripts/install-consortium.mjs) | verifies a canopi-data consortium export (format 4: one gzipped SQLite database; sums, manifest, the file's name, digests, gzip and size limits, then the database through `node:sqlite` against [palette-schema.mjs](../../scripts/palette-schema.mjs); refuses the all-zeros fixture without `--fixture`; `canopi release verify` from canopi-data (`CANOPI_DATA_DIR`, else the sibling) on every install but `--fixture`; `verifyInstall(dir, index)` re-checks a served folder) and installs the database and 500 px photos in `public/data/consortium/`, writing `src/data/palette-index.json` and, on a real install, the TRY list and `source_credits.tsv` to `src/data/`; see [Consortium core](/modules/consortium-core.md) | `npm run install:consortium -- <export-dir>`, by hand |
| [install-climate.mjs](../../scripts/install-climate.mjs) | installs the pinned canopi-climate grid (`src/data/climate-release.json`): skipped when installed (every tile's sha256 checked against the index), else from `CANOPI_CLIMATE_ARCHIVE`, the cache (`CANOPI_CLIMATE_CACHE`) or one plain download (not in dev; 30 s stall and 10 min timeouts), size and sha256 checked first; one install at a time (a lock), each staged in its own directory; verifies the release ( safe regular tar entries of at most 25 MiB, every `SHA256SUMS` line, the manifest's format 1, variables, scales, slots and every soil and regions band's id, unit, scale and offset against `src/lib/climate/model.js`, each tile's size, sha256 and TIFF position, and the consortium export's `climate_grid_manifest_sha256` when its index has one) and installs the tiles under `public/data/climate/<version>-<12 hex>/{tiles,soil,regions}/`, writing `src/data/climate-index.json` (both git-ignored); `verifyClimateInstall(dir, index)` re-checks a served folder; see [Climate reader](/modules/climate-reader.md) | every `astro build` through [climate-integration.mjs](../../scripts/climate-integration.mjs) (the `climateTiles` Astro integration; `astro dev` too, warning only); `npm run install:climate [-- <tar>]` |
| [check-built-site.mjs](../../scripts/check-built-site.mjs) | asserts every locale's built pages (one sqlite wasm and no worker/OPFS helper; the consortium island's JS through [built-modules.mjs](../../scripts/built-modules.mjs) with caps per chunk and no total since E6 B4 ([ADR-2](/decisions/consortium-chunk-budgets.md)); no `__ctTest`, `__ctViews`, `failSheets`, `__ctTimeouts` or `__ctFaults` in a production build and no `testHook` role; every `correction.*`/`climate.*` string in `#ct-data` equal to the locale's and a guide title for each linked guide; with the DB preload and modulepreload links; downloads, Web URL, dialogs, assets including `/guides/tutorials/*.webp`, og images, bibliography, `/data-sources/`, `/contact/` form and sitemap rules (`!includes('/contact/sent/') && !includes('/contact/failed/')`, `/contact/` included); no leaked contact address; `/version.json` and `_headers`; climate tiles; each Field Guide in en and fr plus Tutorials 01 & 02 (`/guides/plant-palette/`, `/guides/canopi-app/`, `/fr/guides/...`); the consortium tool; `/privacy/` in every locale; and North Star navigation/bands (inline header Plant Palette/Field Guides/Download/Donate/11 langs/theme, Menu with Books/Discord/Contact, `.hero`, `#tools`, `#strata-svg`, `#canopy-svg`, `#guides`, `#support`, `.support-band`, guides↔bibliography links, guide preset links) | by hand after build |
| [check-bibliography-links.mjs](../../scripts/check-bibliography-links.mjs) | visits every bibliography link (network) | `npm run check:bibliography` |
| `*.test.mjs` | correction, source-credits, try-references, palette-boundary, palette-load, palette-canopi-file, palette-start, palette-memory, palette-css, browser-tests, built-modules, expect-fail, plan-owners, palette-grid-check, palette-p5-*, canopi-design-format, contact, homepage/i18n (header keys, width queries only 639/640/959/960 plus 1200px hero-image query, single `.nav-inline` header swap, `chrome.js` menus, `"Plant Palette"` casing + fr/ru short words, `Home.astro` North Star bands & `Hero.astro` 11 locale paintings, `ContactPage.astro` script keys, consortium stream blocks), installer, guides, guides-palette, built-links, install-consortium, package | `npm test` (`scripts/*.test.mjs` and `scripts/quality/*.test.mjs`) |
| [maplibre-notices.mjs](../../scripts/maplibre-notices.mjs) | writes the MapLibre block of `THIRD_PARTY_NOTICES.md` (maplibre-gl and its locked dependency tree, versions, licences, shipped licence texts or the README licence section) from `package-lock.json` and a `node_modules` dir | by hand after a maplibre-gl update |
| [built-links.mjs](../../scripts/built-links.mjs) | `builtTarget(root, pathname)`: resolves an internal link to a built file; a path without trailing slash or extension is an error. `subdirectories(dir)`: folder names only (the guide slugs; a stray `.DS_Store` is not a guide) | `check-built-site.mjs` |
| [fixtures/consortium-v2/make-fixture.mjs](../../scripts/fixtures/consortium-v2/make-fixture.mjs) | writes the invented format 4 consortium fixture (38 plants in Tropical, Mediterranean and Temperate, gzipped SQLite built with `node:sqlite` from canopi-data's DDL, with its manifest, sums, TRY list and credits; deterministic) and the broken variants the installer test needs; never shipped | `node scripts/fixtures/consortium-v2/make-fixture.mjs [dir]`, see its README |
| [browser/](../../scripts/browser) | `serve.mjs` (wrangler dev on 4420–4498 over a hard-linked copy of `dist-test/` by default, the production `dist/` on request, stopped by pid), `harness.mjs` (puppeteer-core with the system Chrome), `trace.mjs` (failure traces), `helpers.mjs` (with `suggestReady(page)`, which waits for the suggest chunk (`store.suggestRule`) or its failure before a test calls `store.suggestMembers()` itself, and `suggestDirect(page)`: wait, suggest, show the matrix; a reader's press waits through `state/suggest-wait.ts`, whose 10 s cap the test build shortens with `timeouts: { suggest }`), `run.mjs` + `shards.json` (the sharded runner: `--list local|ci`, `--shard N`, `--slots K`, `--no-scope`), and one test file per owner: `consortium-commit0.browser.test.mjs` (probes P1–P3, P6, P5-0, the BT-9 load screens, the E1 self-checks over `fixtures/`), `consortium-s1…s4.browser.test.mjs` (each stream's §7 tests), `consortium-p5-s5b/c/d/f` and `consortium-seams-p2/layout/p5` (shared code in `p5-helpers.mjs`, `seams-helpers.mjs`); `smoke/palette.smoke.mjs` (production `dist/`, `npm run test:browser:smoke`); `smoke/axe.smoke.mjs` (axe-core WCAG A/AA on the production `dist/` against `quality/baselines/axe.json`, `npm run test:axe`); `consortium-e6.browser.test.mjs` and `consortium-e6-r4.browser.test.mjs` (E6's user paths, written failing with `failing()` markers in E6 commit 0); `palette-timing.mjs` (§8 cold/warm time to first view, on demand and nightly, not a test; `--ratchet scripts/browser/timing.json`, `--dir <build>`); see [Consortium page](/modules/consortium-page.md) | `npm run test:browser` (local shards), `test:browser:shard <n>` (CI), `test:browser:smoke`, capped; never in `npm test` |
| [plan/](../../scripts/plan) | `e6-owners.json`, `f1a-owners.json` (superseded: its top-level `superseded_by` names `pp-b-owners.json`, and `plan-owners.test.mjs` checks that a superseded file names a live one) and `pp-b-owners.json`: the owners files of the E3/E4/E5a/E6 batch, of F1a and of the Plant palette redesign's push PP-B (path → stream per chunk, with each stream's needs and duty; one owner per path per chunk; an optional `shared` list for the locale files: each named stream adds keys under its own prefix and changes or deletes only its `edits`); `owners.mjs`: their checks (`ownersProblems`, run by `plan-owners.test.mjs` on every `*-owners.json` in `npm test`), `node scripts/plan/owners.mjs validate [--file …]`, and `node scripts/plan/owners.mjs check <chunk> <stream> <base> [--file …]` (default the E6 file), which fails a stream diff outside its rows and, through `keyProblems`, a shared-file key outside the stream's prefix and edits; see [Consortium v2 plan](/project/consortium-v2-plan.md) | `npm test`; the main agent at each stream merge |
| [expect-fail.mjs](../../scripts/expect-fail.mjs) | the expected-fail marker (E6 commit 0): `failing(title, { owner, reason }, fn)` wraps `test()`, passes only while `fn` throws a message matching `reason`, turns red with "now passes: remove the marker (owner X)" or "fails for another reason"; the title must name the owner stream; `markers()` lists every marker in `scripts/**/*.test.mjs`; `node scripts/expect-fail.mjs [--zero]` prints them (`--zero` fails if any is left, the gate before a push to master). With `CANOPI_ZERO_MARKERS=1` (CI job 1 and pre-push on a master push, PP-C commit 0) `failing()` itself throws, so a marker the scan misses still fails; the scan reads single-quoted titles (`\'` allowed). Markers in commit 0: `consortium-zones` (R1), `consortium-list-query` (R2), `climate-vectors` (V, `npm run test:vectors`), and the browser specs E6-1…7 in `browser/consortium-e6{,-r4}.browser.test.mjs` (K1, B4, K3, R4); after chunk 1 (R1, V and K1 merged) `consortium-list-query` (R2) and E6-2…7 (B4, K3, R4) are left | `npm test`, `npm run test:browser` |
| [quality/](../../scripts/quality) | `ratchet.mjs` (E4): runs dependency-cruiser (`.dependency-cruiser.cjs`, layer rules L1–L9), jscpd (`.jscpd.json`) or knip (`knip.json`, through `knip-reporter.mjs`) and compares their findings, as sorted keys, with `baselines/{arch,dup,dead}.json`: a new key warns locally and fails in CI, a gone key prints "baseline stale", an `error` arch rule fails everywhere, a crash or empty scan fails, the tool's version must equal the baseline's; `--write` (merge agent only) rewrites a baseline; `baselines/axe.json` is the axe smoke's. `arch-rules.test.mjs` runs L1–L9 on a fixture tree (one breach and one allowed neighbour per rule; since E6 chunk 5 every breach is an error and no `warn` key is left, and `baselines/arch.json` is empty); `ratchet.test.mjs` tests the comparison; `ast-grep/` (E6 Q2): the ast-grep rules `sgconfig.yml` names (`rules/number-format-only-in-format.{typescript,tsx,javascript}.yml`), their snippet tests (`rule-tests/`, `ast-grep test`) and `rules.test.mjs`, which plants a tree with the rules, scans it for the file scopes and the `format.ts` exemption, and scans the real tree | `npm run check:arch`, `check:dup`, `check:dead`; the tests in `npm test` |
| [ci-deploy.test.mjs](../../scripts/ci-deploy.test.mjs) | runs ci.yml's `deploy` job script against a fixture remote (fast-forward only) and checks the job names and settings the `deploy` ruleset and concurrency need, and the `changes` job's documentation-only rule; see [CI, hooks and the deploy gate](/runbooks/ci-and-deploy-gate.md) | `npm test` |
| [fixtures/climate/](../../scripts/fixtures/climate) | the crate's synthetic tiles, `synthetic-expected.json` (canopi-climate 5a47016, v0.2.1), `lookup.json` + `lookup.json.sha256` (the v0.2.1 release vectors) and `vectors.mjs` (runs them through the reader); read by `climate-reader.test.mjs`, `climate-vectors.test.mjs` and `palette-p5-ranges.test.mjs`; see [Climate reader](/modules/climate-reader.md) | `npm test`, `npm run test:vectors` |
| [font-fallback-metrics.mjs](../../scripts/font-fallback-metrics.mjs) | prints the metric-matched `@font-face` rules of `src/styles/fonts.css` ('Source Sans 3 Fallback', 'Literata Fallback'): size-adjust from the site's character-frequency-weighted advances, hhea ascent/descent per weight and subset, read from the woff2 files and Liberation Sans/Serif (`--liberation <dir>`); see [Metric-matched fallback fonts](/decisions/metric-matched-fallback-fonts.md) | by hand when a font file or the site's text changes; paste the output over fonts.css |
| [export-featured-designs.py](../../scripts/export-featured-designs.py) | `.canopi` files to privacy-safe `public/data/featured-designs.json` | by hand |
| [compress-heroes.py](../../scripts/compress-heroes.py), [make-og-images.py](../../scripts/make-og-images.py) | hero JPGs (2400 and 1200 px); 1200x630 social images (painting with the logo and wordmark on a parchment label inside the centre 630 px square, each ≤ 250 KB for WhatsApp) and `public/apple-touch-icon.png`; bump `?v=` on `ogImage` in `Base.astro` when they change, since messaging apps cache by image URL | by hand (Pillow + Inkscape) |

# Interfaces

- `installConsortium({ exportDir, outDir, fixture, images, fetchImpl, delayMs, backoffMs, maxFailedShare, stagingDir })`; the CLI takes `<export-dir> [--fixture [--no-images]] [--out <dir>]` (`--no-images` only with `--fixture`; `--out` must be absent, empty or a previous install; staging in the git-ignored `.cache/consortium-install/`).
- `installWebEdition({ archivePath, ... })`, reading `CANOPI_WEB_EDITION_ARCHIVE`; `CANOPI_WEB_EDITION_REQUIRED=0` skips when unset.
- `featured-designs.json` and `featured-roles.json` were inputs to the legacy `export-featured-designs.py` script (the homepage featured-design canvas is retired).

# Dependencies

- [src/lib](/modules/src-lib.md) and [src/data](/modules/src-data.md) (tests and checks read them); Node built-ins plus `js-yaml` (declared devDependency; guide frontmatter in `guides.test.mjs`); `parse5`, `domhandler`, `css-select` and `dom-serializer` (declared devDependencies, once the small DOM of the v1 consortium harness, deleted at P2 commit 0); `puppeteer-core` (devDependency, pinned, the browser tests; uses the system Chrome); run every test under a memory cap; `npm run check` uses `typescript` (a runtime dependency since P5 commit 0: the climate integration compiles `tiff.ts` with it on Node 22.13–22.17) and the devDependency `@astrojs/check`, after `wrangler types`; exact devDependencies added in E6 commit 0 for E4's quality checks and E3's axe smoke: `dependency-cruiser`, `knip`, `jscpd`, `@ast-grep/cli`, `axe-core` (the `check:arch`/`check:dup`/`check:dead`/`test:axe` scripts run `quality/ratchet.mjs` and `browser/smoke/axe.smoke.mjs`; `hooks:install` prints the `core.hooksPath .githooks` command); `maplibre-gl` 6.10.0 is pinned exactly for S5b's map (no install scripts in the lockfile; not imported yet); Python scripts need Pillow and SQLite. Tests import `.ts` data files directly, so `npm test` passes `--experimental-strip-types` (Node 22.13, the engines floor, does not strip types by default).

# Gotchas

- The installer validates the `/app/` artifact contract only (manifest, checksums, Cloudflare limits, filter metadata, no raw DuckDB WASM); it is not valid for the root `web.projectcanopi.com` artifact.
- The exporter was used for the retired homepage featured-design section (never publish a design without owner consent).
- Hero PNG originals stay outside git.

F1a commit 0 adds three core tests written failing for the streams: `consortium-palette.test.mjs` (pal1/pal2: role groups, health summary, invasive tie), `consortium-balance.test.mjs` (bal2: the registry shape passes; the checks are marked) and `consortium-confidence.test.mjs` (conf1: the term table). It also adds six F1a browser specs (see [Consortium page](/modules/consortium-page.md)).

## PP-B chunk-1 merge, b2 onto b1a (2026-11-14)

What the browser specs assume since b1a's Place and b2's palette page meet:
- **Suggest on Place** is pressed through `[data-place-suggest]` ("Start from a small suggested palette", `en['consortium.start.suggest']`) only. On b1a's Place `.ct-cta .button-primary` is "Show my palette" and comes first in the document, so a selector list that names both presses the wrong button.
- **Words b1a renamed** are read from `en.json`: `consortium.start.suggest`. "Start empty and search" went; seams-p2 T4 shows the palette with `[data-place-show]` instead. "Change site" and "Back to your palette" went in b1a-2 (conformance-4): `seams-helpers.mjs` `toPlace` presses the palette's step 1 (`button.ct-step`), and `showPalette` presses "Show my palette" after a paste, since a list added on Place stays there (conformance-2).
- **The climate cards** sit behind "No location? Choose a climate": `location-fixtures.mjs` `openCards(page)` before a card, `pickCard(page, value)` to pick one. `pickCard` scrolls the card into view with `behavior: 'instant'`, since the site scrolls smoothly and a click measured mid-scroll misses (P5-27b at 1280 px).
- **The suggested palette's Undo toast** (PP-B3) stays at the bottom of the viewport, so a control scrolled to the bottom edge can sit under it. Specs centre such a control before they press it: s3 `pressSend` ("Send suggestion"), the s5d scenario radio.
- **PP-B titles:** `browser-tests.test.mjs` accepts `PP-B<n>` with an optional letter for a variant (`PP-B48b`), as it does for `E6-<n>`.

## PP-B commit 0a (2026-11-14)

- **Deleted:** `consortium-palette.test.mjs`, `consortium-confidence.test.mjs`, `consortium-balance.test.mjs` and the six `browser/consortium-f1a-*.browser.test.mjs` specs.
  - Their markers are moved, parked or dropped. Each one is listed in `scripts/plan/parked-markers.json` (source commit `648baf2`), which `plan-owners.test.mjs` checks.
- **Added:**
  - `palette-link-v5.test.mjs`
  - `palette-pp-b1.test.mjs` (P12, P13; owner b1a)
  - `browser/consortium-pp-b1.browser.test.mjs` (P4)
  - `browser/consortium-pp-b2.browser.test.mjs` (A1, A2, S1, P2; owner b2)
  - `vectors/link-v5.json` and `vectors/range-verdicts.json`
- **harness.mjs time zone:** every page opens with `page.emulateTimezone(TIME_ZONE)` (`Europe/Paris`) before its `setup`, so nothing a page derives from the machine's TZ (the country guess) differs between CI (UTC) and a local run (CI fix 2026-11-19). A test that needs another zone emulates it in `setup`.
- **harness.mjs:** `database: 'hold'` holds the database request until `page.releaseHeld()`; a `block: { <role>: 'hold' }` chunk is let through by `page.releaseHeld()` or aborted as offline by `page.failHeld()` (PP-C review c0 round 2: a chunk that fails after the page moved on).
- **Import rules:** the rules are L1–L10. L10 is a warn rule ([island layers](/decisions/consortium-island-layers.md)).

## PP-C pf streams and chunks 3-4 (2026-11-17 to 2026-11-19)

- **One unit file and one browser spec per pf stream**: `consortium-pf-a` … `consortium-pf-f` (`.test.mjs` and `browser/*.browser.test.mjs`), plus `palette-pf-0w.test.mjs` (the 0W seams) and `consortium-pp-c1` / `-pp-c2` (Find, One plant). Each browser case is titled `PF<stream letter><n> (pf-x …)`; `browser-tests.test.mjs` holds the file list. Shared steps: `browser/pf-helpers.mjs` (with `refuseGuestList` / `holdGuestList` for list failures, chunk 4 T3) and one `pf-<x>-helpers.mjs` per stream (`pf-d-helpers.mjs` `engineCounts` re-derives every board figure from the engine). `palette-pf-env.mjs` sets up the Node environment the unit files share.
- **`palette-said.mjs`**: the locale files and a core `Line` said in them, shared by the words tests (`palette-pf-f.test.mjs`, `palette-pp-c2.test.mjs`; check:dup, M43).
- **The scenario file** `fixtures/consortium-scenarios.json` (44 cases on 13 places) is recorded by `palette-scenarios.mjs --record` and run by `palette-scenarios.test.mjs` ([site inputs](/modules/consortium-site-inputs.md)).
- `browser/seams-helpers.mjs` `controls()` measures a stretched `::after` target by its offset parent (chunk 4 T11, W6).

