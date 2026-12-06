---
type: Architecture Decision
title: Home page redesign
description: The North Star homepage presents a painting hero, an editorial spread with two interactive botanical engraving plates, a ruled monograph guides ToC, and a full-bleed HelloAsso support band, moving contact to /contact/.
generated: { by: antigravity/gemini-3-pro, at: 2026-12-06T15:37:20Z }
verified:
  - { by: claude-code/claude-opus-5-5, at: 2026-11-12T12:07:14Z }
  - { by: antigravity/gemini, at: 2026-11-22T22:36:52Z }
  - { by: antigravity/gemini-3-pro, at: 2026-12-06T15:35:00Z }
sources:
  - id: home-astro
    resource: ../../src/components/Home.astro
    title: src/components/Home.astro
    digest: sha256:f11a6cada78df330
    last_modified: 2026-12-06T15:19:31Z
  - id: hero-astro
    resource: ../../src/components/Hero.astro
    title: src/components/Hero.astro
    digest: sha256:e28d3edc4c0293f7
    last_modified: 2026-12-06T15:18:07Z
  - id: home-js
    resource: ../../src/scripts/home.js
    title: src/scripts/home.js
    digest: sha256:6f5f6f98105d8b8c
    last_modified: 2026-12-06T15:19:30Z
  - id: hero-reveal-js
    resource: ../../src/scripts/hero-reveal.js
    title: src/scripts/hero-reveal.js
    digest: sha256:83fa4ff15c73bb98
    last_modified: 2026-12-06T15:09:53Z
  - id: north-star-css
    resource: ../../src/styles/north-star.css
    title: src/styles/north-star.css
    digest: sha256:3f62bfc897f940f8
    last_modified: 2026-12-06T15:09:53Z
  - id: dialogs-css
    resource: ../../src/styles/dialogs.css
    title: src/styles/dialogs.css
    digest: sha256:dcabf43b462ccb86
    last_modified: 2026-12-06T15:09:53Z
  - id: download-dialog-astro
    resource: ../../src/components/DownloadDialog.astro
    title: src/components/DownloadDialog.astro
    digest: sha256:e02985f7c9825a74
    last_modified: 2026-12-06T15:19:30Z
  - id: donate-dialog-astro
    resource: ../../src/components/DonateDialog.astro
    title: src/components/DonateDialog.astro
    digest: sha256:e4e73a98c7497a55
    last_modified: 2026-12-06T15:19:30Z
  - id: contact-page-astro
    resource: ../../src/components/ContactPage.astro
    title: src/components/ContactPage.astro
    digest: sha256:c803a7fc6512ca11
    last_modified: 2026-12-06T15:09:53Z
  - id: context-md
    resource: ../../CONTEXT.md
    title: CONTEXT.md
    digest: sha256:247e0a6e31fdecb9
    last_modified: 2026-11-22T22:39:24Z
---

# Decision

North Star Website Overhaul (2026-12-06). The 11-locale hero paintings stay, and the homepage follows four editorial bands with dedicated page-scoped stylesheets (`north-star.css` under `.ns-page`, `dialogs.css` under `dialog.canopi-dialog`, `subpages.css` on subpages) while retiring the legacy `home.css` and its five intermediate sections (`WhatYouCanDo`, `FeaturedDesign`, `LearnAndTry`, `AboutCanopi`, `Network`):

| Order | Band | Role |
|---|---|---|
| 1 | Hero (`Hero.astro`, `.hero`) | 11-locale painting with 2-pass cutout/paper-veil mask (`hero-reveal.js`), logo, title, lede, `Build a Plant Palette` & `Get Canopi` CTAs, edition/free/language meta, scroll cue |
| 2 | Editorial spread (`#tools`) | `Two tools, one file.`: Feature 1 (`#palette`, dynamic species count from `palette-index.json`, `#strata-svg` interactive 6-strata elevation plate) and Feature 2 (`#desktop`, `CANOPI_VERSION`, `#canopy-svg` interactive top-down planting plan plate with layer/role filters) |
| 3 | Ruled Monograph ToC (`#guides`) | Botanical olive sprig, `All {count} guides` link, Tutorials 01 & 02 (`plant-palette`, `canopi-app`), and 3 featured Field Guides (`food-forest`, `mycorrhizal-fungi`, `nut-staples`) |
| 4 | HelloAsso support band (`#support`, `.support-band`) | Acorn SVG, 0%-fee non-profit copy, interactive frequency/amount selector (`support-form.js`) with 66% French tax deduction readout launching `DonateDialog` directly on the payment step |

# Choices and reasons

- **Interactive SVG engraving plates instead of screenshots:** `Home.astro` and `home.js` replace `WhatYouCanDo.astro` (`public/home/` 88 webp captures) and `FeaturedDesign.astro` (`design-canvas.js`, `design-list.js`, `public/data/featured-designs.json`), keeping the homepage crisp and self-contained across all 11 locales without third-party requests.
- **Standalone `/contact/` route:** `ContactPage.astro` (`src/pages/contact/index.astro`, `src/pages/[lang]/contact/index.astro`) moves the contact form off `/` so the homepage ends cleanly on the Support band while keeping `/contact/` reachable from the Footer and mobile Menu (and included in the sitemap while `/contact/sent/` and `/contact/failed/` stay `noindex` and excluded).
- **Unified dialogs:** `Base.astro` renders `DownloadDialog.astro` once for every route (`Download` triggers in Header, Hero, Footer, Tutorials). Downloading an installer transitions the dialog to the post-download gratitude view (`downloads.js`). `DonateDialog.astro` (`donate.js`) handles amount selection, dynamic HelloAsso iframe resizing/completion via `postMessage`, and confirmation.
- **Progressive enhancement for `[data-reveal]`:** `Base.astro` adds `.js` on `<html>`; `.rule-draw` and `.ink-path` animations remain visible when JS is disabled or `?static=1` is passed, and `hero-reveal.js` keeps its base paper veil active under `prefers-reduced-motion: reduce`.
- **Legacy cleanup:** Retired `WhatYouCanDo.astro`, `FeaturedDesign.astro`, `LearnAndTry.astro`, `AboutCanopi.astro`, `Network.astro`, `src/styles/home.css`, `src/scripts/design-canvas.js`, `src/scripts/design-list.js`, `src/data/network.ts`, `src/lib/guide-vignettes.ts`, `public/home/`, `public/data/featured-designs.json`, `scripts/featured-designs.test.mjs`, `scripts/home-captures/`, and `CANOPI_SPECIES_COUNT`.
