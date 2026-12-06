---
type: Module
title: Plant Palette North Star UI
description: Clean-sheet North Star Plant Palette Builder UI (Arrival, 3-zone docked workbench with unified Studio Top Bar, Design Board, Plan Surface, Left/Right wings, Share popover, and PhotoLightbox) wired to computeReport() and Schema 4.11 across 11 locales.
generated: { by: antigravity/gemini-2.5-pro, at: 2026-12-03T22:18:00Z }
verified:
  - { by: antigravity/deepcoder, at: 2026-12-03T19:30:28Z }
  - { by: antigravity/gemini-2.5-pro, at: 2026-12-04T10:17:14Z }
  - { by: antigravity/gemini-3-pro, at: 2026-12-06T21:31:34Z }
sources:
  - id: report-ts
    resource: ../../src/lib/palette/report.ts
    title: src/lib/palette/report.ts
    digest: sha256:8a4e9b1b7fb0b70f
    last_modified: 2026-12-03T20:48:34Z
  - id: northstararrival-tsx
    resource: ../../src/islands/palette/views/north-star/NorthStarArrival.tsx
    title: src/islands/palette/views/north-star/NorthStarArrival.tsx
    digest: sha256:71e84eb04745ccc0
    last_modified: 2026-12-05T13:57:47Z
  - id: northstarstudio-tsx
    resource: ../../src/islands/palette/views/north-star/NorthStarStudio.tsx
    title: src/islands/palette/views/north-star/NorthStarStudio.tsx
    digest: sha256:66f2a8a296dcd006
    last_modified: 2026-12-03T20:48:34Z
  - id: designboard-tsx
    resource: ../../src/islands/palette/views/north-star/DesignBoard.tsx
    title: src/islands/palette/views/north-star/DesignBoard.tsx
    digest: sha256:66180d0442723644
    last_modified: 2026-12-03T22:40:54Z
  - id: plansurface-tsx
    resource: ../../src/islands/palette/views/north-star/PlanSurface.tsx
    title: src/islands/palette/views/north-star/PlanSurface.tsx
    digest: sha256:fa56580469a1dd73
    last_modified: 2026-12-03T20:14:43Z
  - id: drawers-tsx
    resource: ../../src/islands/palette/views/north-star/Drawers.tsx
    title: src/islands/palette/views/north-star/Drawers.tsx
    digest: sha256:eb936fafa0fd25a3
    last_modified: 2026-12-06T21:21:10Z
  - id: north-star-css
    resource: ../../src/styles/palette/north-star.css
    title: src/styles/palette/north-star.css
    digest: sha256:62ae4f9824ba0856
    last_modified: 2026-12-05T13:57:47Z
  - id: print-css
    resource: ../../src/styles/palette/print.css
    title: src/styles/palette/print.css
    digest: sha256:cb5ead54fc27883c
    last_modified: 2026-12-03T13:21:40Z
---

## Overview
The Plant Palette Builder (`/palette/` and 10 localized routes) runs on the clean-sheet North Star architecture (`src/islands/palette/views/north-star/`) styled by `src/styles/palette/north-star.css`.

## Core Surfaces & 3-Zone Workbench
- **Arrival (`NorthStarArrival.tsx`)**: Nominatim place search, browser GPS, 6 global presets, Room pills, 3-signal Land Brief, 2050s SSP2-4.5 Shift Line, and photo-rich starter preview anchored by a woody tree/shrub on garden/field plots. Keeps site `Header.astro` visible.
- **Unified Studio Top Bar (`NorthStarStudio.tsx` + `ns-chrome.ts`)**: Full-bleed ~52px top bar (`body[data-studio-active="true"]` hides `Header.astro` in studio view, restored on Arrival and other pages) with `0px` horizontal button shift when wings toggle. Left: Canopi leaf site menu (`studio-site-menu`) + Place pill (`place-pill`). Center: `Design | Plan` segmented control + scenario horizon selector. Right: ultra-clean `Climate · + Add plant · Share · ⋯` (`Save / Save as / Open`, theme toggle, and 11-locale language switcher inside `⋯`, with dirty dot gated to `linked && dirty` and no `Unsaved changes` banner for unlinked `localStorage` sessions). Practitioner keyboard shortcuts (`[` toggles Left Wing, `]` toggles Right Wing, `/` opens Picker and focuses `#picker-search`) run only outside editable fields, `<dialog open>`, `PhotoLightbox`, and modifier chords, with `title` tooltip hints on the corresponding top-bar buttons.
- **3-Zone Docked Workbench**: Non-modal push/reflow wings on desktop (`role="complementary"`, no `aria-modal`, zero `.drawer-backdrop`), with dual-wing support at `>= 1360px` and single-wing auto-park at `960–1359px`. Full-screen modal sheets (`role="dialog" aria-modal="true"`) on mobile (`<= 639px`).
- **Left Wing (`LandPanel.tsx`)**: Docked `Your land` site snapshot, inline place search, watering/space/sun/wind controls, and collapsible Soil & Microclimate `NumericField` tuners with live Guild Pulse recalculation.
- **Center Board (`DesignBoard.tsx` & `PlanSurface.tsx`)**: Design surface with Guild Pulse + live-reactive Elevation Profile SVG, 6-cell Job Coverage Strip acting as a live `By job` filter (`aria-pressed="true"`, switching from `Sun × Succession` or `Photo grid` when clicked, with sibling inline `+ Add` buttons on gap/no-backup cards), `By job` / 7-phase `Sun × Succession` / `Photo grid` views, Kids/Pets toxicity lens, active inspected-card outline (`data-inspected="true"`, `aria-current="true"`), `~1.2s` ochre verdict-delta highlight (`data-verdict-delta="true"`, reduced-motion aware, zero layout shift) when `Your land` edits or `Today ↔ 2050s` switches change a plant's fit verdict, `Already on site` star, and site-scoped Bloom & Fruit calendar. In `By job`, `All jobs` displays all 6 collapsible job sections with true ecological membership (`js.total`, dropping the single-primary bucket), ordered Needs attention → dedicated specialists → multifunctional (with `Kids & pets` still surfacing toxic plants first), capped at 6 preview rows per job + `View all N →` (cap lifted during palette search). Focused single-job view adds a `← All jobs` header with count + `+ Add`, lightweight role sub-filter chips (`Multi-role` / `Food only` on `Feeds you`, `Also edible` / `Support only` on non-food jobs, plus `Needs attention` when relevant), and `Show 40 more` progressive batching. Row density auto-defaults to single-line Compact Ledger at `>= 20` species with a `Compact / Detailed` toggle shown at `>= 10` species. Plan surface with crown-area budget, plot-area input, 3 planting waves, interactive Nursery Checklist, and a `Print / Save PDF` trigger backed by `src/styles/palette/print.css` (1–2 page ink-friendly field-notebook sheet hiding studio chrome/wings/overlays and revealing a site/climate header, printable square checkboxes, and a 12-month seasonal planting & harvest calendar).
- **Right Wing (`Drawers.tsx`)**: Top Bar owns switching between Climate (`AtlasDrawer`: Shift Passport, Walter-Lieth SVG, Water Tank, 10-scenario matrix, Like-for-like Swaps) and `+ Add plant` (`PickerDrawer`: 761 species / 27,196 names, preserved search/filters across drill-downs, cached catalog phenology `ensureCatalogLayerValues`, and zero-layout-shift hover/focus preview highlighting filled job tiles and Bloom & Fruit calendar months on the Center Board), plus `DossierDrawer` (Visual Botanical Field Dossier with zero PFAF, `← Back` drill-down navigation, and localized `overall · leaf · flower · fruit · cone · sori` role photo switcher) and `CompareDrawer` (in-wing side-by-side plant comparison launched from `Picker` or `Specimen` against any guild member: climate pins/verdicts, height/width, bloom & fruit overlap, soil pH fit, guild jobs, and 1-click swap/add). No in-wing tab bar.
- **Share Popover (`SharePopover.tsx`) & Photo Lightbox (`PhotoLightbox.tsx`)**: Non-dimming `SharePopover` (`role="dialog" aria-modal="false"`, anchored on desktop, compact bottom sheet on mobile) that dismisses without closing wings. `PhotoLightbox` is the sole dimmed modal and stacks above `.studio-bar`, browsing all vendored local role photos from the digest-named static JSON asset (`/data/consortium/gallery.<release>.<digest>.json`, referenced via `gallery_file` in `src/data/palette-index.json`, fetched in parallel with SQLite in `main.ts` so the ~262 KB gallery map is never inlined into `#ct-data`, synced via `scripts/install-consortium.mjs` / `--sync-gallery`) with zero third-party image requests.

## Single Source of Truth & Quality Guarantees
- All verdicts, job stats, robustness pillars, water tank metrics, and starter palettes flow through `computeReport()` in `src/lib/palette/report.ts`.
- Zero mentions of `PFAF` or `Plants For A Future` enforced by `scripts/zero-pfaf.test.mjs` and `scripts/check-built-site.mjs`.
- Stage 2C retired the 22 legacy palette view files and `figures`/`studio` chunk roles.
