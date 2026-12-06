---
type: Architecture Decision
title: Site navigation
description: The header carries Plant Palette, Field Guides, Download, Donate, language and theme, a phone Menu below 640px holds every link including Books and /contact/, and the North Star homepage, guides index and bibliography cross-link cleanly.
tags: [decision, navigation]
generated: { by: antigravity/gemini-3-pro, at: 2026-12-06T15:37:20Z }
verified:
  - { by: okf-cli/0.1.0, at: 2026-11-10T18:09:34Z }
  - { by: claude-code/claude-opus-5-5, at: 2026-11-19T12:29:15Z }
  - { by: antigravity/gemini, at: 2026-11-23T17:14:40Z }
  - { by: antigravity/gemini-3-pro, at: 2026-11-23T22:35:54Z }
  - { by: antigravity/deepcoder, at: 2026-12-03T13:09:34Z }
  - { by: antigravity/gemini-2.5-pro, at: 2026-12-05T13:15:32Z }
  - { by: antigravity/gemini-3-pro, at: 2026-12-06T15:35:00Z }
sources:
  - id: consortium-index-json
    resource: ../../src/data/palette-index.json
    title: src/data/palette-index.json
    digest: sha256:1d1032d190e5ff5a
    last_modified: 2026-12-05T17:43:41Z
  - id: header-astro
    resource: ../../src/components/Header.astro
    title: src/components/Header.astro
    digest: sha256:1d759c9693847e6c
    last_modified: 2026-12-06T15:18:07Z
  - id: chrome-js
    resource: ../../src/scripts/chrome.js
    title: src/scripts/chrome.js
    digest: sha256:b8d718f831ec5221
    last_modified: 2026-12-06T15:09:53Z
  - id: home-astro
    resource: ../../src/components/Home.astro
    title: src/components/Home.astro
    digest: sha256:f11a6cada78df330
    last_modified: 2026-12-06T15:19:31Z
  - id: global-css
    resource: ../../src/styles/global.css
    title: src/styles/global.css
    digest: sha256:71502285dc577a25
    last_modified: 2026-12-06T15:09:53Z
  - id: footer-astro
    resource: ../../src/components/Footer.astro
    title: src/components/Footer.astro
    digest: sha256:e0effb360554f988
    last_modified: 2026-12-06T15:18:07Z
  - id: bibliography-astro
    resource: ../../src/components/Bibliography.astro
    title: src/components/Bibliography.astro
    digest: sha256:52f30f0fff0bed67
    last_modified: 2026-11-25T18:47:20Z
  - id: guidesindex-astro
    resource: ../../src/components/guides/GuidesIndex.astro
    title: src/components/guides/GuidesIndex.astro
    digest: sha256:19016c0312703045
    last_modified: 2026-12-06T15:20:46Z
  - id: en-json
    resource: ../../src/i18n/translations/en.json
    title: src/i18n/translations/en.json
    digest: sha256:0e2f87b2443493a7
    last_modified: 2026-12-06T15:17:41Z
  - id: tokens-css
    resource: ../../src/styles/tokens.css
    title: src/styles/tokens.css
    digest: sha256:977bdc54d8f9d9d2
    last_modified: 2026-12-06T15:09:53Z
  - id: fonts-css
    resource: ../../src/styles/fonts.css
    title: src/styles/fonts.css
    digest: sha256:558068a82a8e67ca
    last_modified: 2026-11-13T04:47:00Z
enforced_by: [scripts/homepage.test.mjs, scripts/check-built-site.mjs]
---

# Decisions

| Date | Who | Decision |
|---|---|---|
| 2026-10-25 | owner (Jean-Pierre Yin) | approved all four: header Guides+Books (Discord, Docs to footer); phone Menu disclosure below 640px with every link; guides↔bibliography as one Learn section; home Start here row (landrace-gardening, will-they-cross, saving-seed) |
| 2026-10-27 | owner | consortium tool entry points: a short header item (in the phone Menu below 640px), measured at 640px in all 11 locales; a footer link; its own home section after Start here; the tool in the Learn section ([Consortium tool — user decisions](/decisions/consortium-user-decisions.md)) |
| 2026-11-06 | owner | home page redesign: Start here and the consortium section become one section, with other entry guides ([Home page redesign](/decisions/homepage-redesign.md)) |
| 2026-12-06 | owner | North Star overhaul: inline header links are Plant Palette · Field Guides · Download · Donate · language · theme (Books moves to phone Menu and Footer); Contact moves to standalone `/contact/`; homepage `#guides` lists Tutorials 01–02 and 3 featured guides |

# What was built

- **Header** (`src/components/Header.astro`): Canopi · Plant Palette · Field Guides · Download · Donate · language · theme. Books (`/bibliography/`), Discord, Docs (if set), and Contact (`/contact/`) live in the phone Menu (`nav-menu`) and Footer. `current: 'guides' | 'books' | 'consortium'` sets `aria-current="page"` (the tool page passes `'consortium'`). The tool's item, `nav.consortium`, is the full name ("Plant Palette" in English since North Star overhaul, es "Paleta vegetal", pt "Paleta de plantas", it "Palette vegetale", de "Pflanzenpalette", nl "Plantenpalet", ko "식물 팔레트", zh 植物搭配, ja 植栽パレット) except in French and Russian, which keep one short word (« Palette », "Палитра"). `homepage.test.mjs` pins the two short words and `"Plant Palette"`. It links to `consortiumPath(lang)` (`src/i18n/palette-path.js`, re-exported by `utils.ts`, so `check-built-site.mjs` uses the same function).
- **640px fit**: between 640 and 959px a global style in `Header.astro` (`is:global`, so the header markup carries no `data-astro-cid` attributes that `check-built-site.mjs` would trip on) tightens the spacing; from 960px `global.css` spacing applies. From 640px `.nav-inline` uses `display: contents` and the header row may wrap (`flex-wrap` on `.header-inner`, `.nav`, `.nav-links`).
- **No climate in the header**: the reader's climate is set from a chip on the pages it changes, not from the header (see [Climate UX](/decisions/climate-ux.md)).
- **Phone Menu**: below 640px `.nav-inline` is hidden (`display: none` in `global.css`), and only the logo, Donate button, theme toggle, and `<details data-nav-menu>` Menu show. The panel holds the tool's full name (`nav.consortium.full`), Field Guides, Books (`/bibliography/`), Download, Donate, Discord, Docs (if set), Contact (`/contact/`), and the 11 languages. It opens without script; `src/scripts/chrome.js` closes it on outside click, Escape, link activation and focus leaving. `donate.js` returns focus to the Menu summary.
- **Learn & Guides**: `GuidesIndex.astro` links to `/bibliography/` and `consortiumPath(lang)`; `/bibliography/` links to `/guides/` and `consortiumPath(lang)`. Guides link into the tool with a plant and climate preset (`<TryPalette>`, see [Field Guide components](/references/field-guide-components.md)).
- **Footer** (`src/components/Footer.astro`): `.footer-top` links `Write to us →` to `localizedUrl('/contact/', lang)`; `.footer-cols` organizes Brand+Legal plus three columns (`Tools`: Plant Palette, Canopi Web, Canopi Desktop; `Library`: Tutorials & Field Guides, Bibliography, Data sources; `Project`: Donate via HelloAsso, Privacy, Source code · GitHub, Discord, Docs if set).
- **One name per locale**: `nav.consortium.full` equals `consortium.title` across all 11 locales, and `learn.consortium.link` starts with it; `homepage.test.mjs` enforces this.
- **Homepage `#guides` (`Home.astro`)**: Ruled monograph table of contents showing Tutorial 01 (`plant-palette`), Tutorial 02 (`canopi-app`), and 3 featured Field Guides (`food-forest`, `mycorrhizal-fungi`, `nut-staples`), plus `All {count} guides →`.

# Settled choices

- Docs stays hidden while `DOCS_URL` is `null` (`src/data/site.ts`).
- Books, Discord, and Contact stay out of the inline desktop nav bar (`>= 640px`) and live in the phone Menu and Footer.
- The `max-width: 1200px` query in `north-star.css` is kept: it picks the hero image file, not a layout.

# Consequences and rules

- No nav item is hidden by width except the one inline/Menu swap (`.nav-inline` hidden below 640px in `src/styles/global.css`).
- Width queries use 639/640/959/960 only, plus the 1200px hero-image query.
- The inline header must fit at 640px in all 11 locales, measured in a real browser, not assumed. New header labels must stay short.
- Enforced by `scripts/homepage.test.mjs` (breakpoint allowlist, no width-hidden header items, header keys in every locale, `chrome.js` handles both menus, the consortium header word and full name per locale, the header's global styles, and the consortium keys' places in the translation files) and `scripts/check-built-site.mjs` (inline header and Menu links per locale, `aria-current` on Guides/Books/Palette, North Star homepage bands and tutorials, guides↔bibliography links).

# Related

- [Field Guides](/modules/field-guides.md), [src/scripts](/modules/src-scripts.md), [src/i18n](/modules/src-i18n.md), [scripts](/modules/scripts.md), [Field Guides user decisions](/decisions/field-guides-user-decisions.md).
