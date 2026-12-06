---
type: Module
title: src/scripts
description: Vanilla browser modules for the site's pages (chrome, climate, hero reveal, homepage plates, downloads, support form, contact, donations).
resource: ../../src/scripts
tags: [module, frontend]
status: stable
generated: { by: antigravity/gemini-3-pro, at: 2026-12-06T15:37:22Z }
verified:
  - { by: claude-code/claude-opus-5-5, at: 2026-11-11T10:05:33Z }
  - { by: antigravity/deepcoder, at: 2026-12-03T12:53:19Z }
  - { by: antigravity/gemini-3-pro, at: 2026-12-06T15:35:00Z }
sources:
  - id: scripts
    resource: ../../src/scripts
    title: src/scripts/
    digest: sha256:108ea18f14b87c9f
    last_modified: 2026-12-06T15:27:36Z
---

# Responsibility

Client-side behaviour, no framework. Scripts hold no user-facing English: every string comes from the page's JSON data block.

# Key files

- [home.js](../../src/scripts/home.js): home entry; initializes chrome, hero reveal, interactive `#strata-svg` and `#canopy-svg` plate filters/inspectors, `[data-reveal]` observer, and scroll-cue fade.
- [chrome.js](../../src/scripts/chrome.js): shared chrome (`initChrome({ onThemeChange })`, `isDark()`): dialogs, donate, downloads, `initSupportForms()`, `initGuidesIndex()` (topic tab filtering + `?topic=` URL sync on `#guides-toc`), `initClimate()`, the language menu and the phone Menu, and theme toggle. Both `<details>` menus close on outside click, Escape (focus back to the summary), focus leaving, and link or button activation.
- [page-data.js](../../src/scripts/page-data.js): reads `#page-data` JSON (written by `PageData.astro`); exports `version`, `installers`, `text(key, replacements)`.
- [downloads.js](../../src/scripts/downloads.js): OS-aware recommended CTA, macOS chip highlighting, and unified Download + post-download gratitude view transition.
- [hero-reveal.js](../../src/scripts/hero-reveal.js): 2-pass botanical ring cutout + elliptical paper veil (kept active under `prefers-reduced-motion: reduce`), plus cursor/tap brushstroke reveal.
- [support-form.js](../../src/scripts/support-form.js): `initSupportForms()` wiring frequency tabs, preset/custom euro amounts, 66% FR tax deduction readout, and direct launch of `DonateDialog` on `pay`.
- [contact.js](../../src/scripts/contact.js): in-place validation, posts with `Accept: application/json`.
- [climate.js](../../src/scripts/climate.js): the reader's climate (`initClimate()`, called by `initChrome`): the picker dialog, `localStorage["canopi-climate"]` and `html[data-climate]`, ordering of `<ForClimate>` runs, the "not covered yet" note, sync across tabs, all blocks open for print. See [Climate UX](/decisions/climate-ux.md).
- The v1 consortium modules (`src/scripts/consortium/`) were deleted at the P2 hand-offs once the v2 island in `src/islands/palette/` had ported them; see [Consortium page](/modules/consortium-page.md).
- [donate.js](../../src/scripts/donate.js), [dialogs.js](../../src/scripts/dialogs.js): HelloAsso donation dialog (`openDonate({ frequency, amount, autoPay })`, dynamic `postMessage` iframe resizing and completion) and native `<dialog>` helpers; `initDialogs` skips a dialog marked `data-own-dialog` (the consortium tool's sheet, which handles its own close, backdrop and scroll lock). Donate opened from the phone Menu returns focus to the Menu summary; from `#donate`, to the first visible Donate button.

# Interfaces

`initChrome`, `initDownloads`, `initHeroReveal`, `initSupportForms`, `initContact`, `initDonate`, `openDonate`, `initDialogs`, `openDialog`, `text`.

# Dependencies

- [src/lib](/modules/src-lib.md): `installer.mjs`.
- HelloAsso iframe.

# Gotchas

- No third-party request before the visitor asks: the HelloAsso iframe only when Donate opens. `/#donate` opens the dialog.
- Theme-dependent canvases redraw via `onThemeChange`.
- `homepage.test.mjs` fails if a `text()` key used by a script is not passed to the page.
