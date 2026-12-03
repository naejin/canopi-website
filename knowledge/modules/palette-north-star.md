---
type: Module
title: Plant Palette North Star UI
description: Clean-sheet North Star Plant Palette Builder UI (Arrival, 3-zone docked workbench with unified Studio Top Bar, Design Board, Plan Surface, Left/Right wings, Share popover, and PhotoLightbox) wired to computeReport() and Schema 4.11 across 11 locales.
generated: { by: antigravity/deepcoder, at: 2026-12-03T08:47:40Z }
verified:
  - { by: antigravity/deepcoder, at: 2026-12-03T09:09:54Z }
sources:
  - id: report-ts
    resource: ../../src/lib/palette/report.ts
    title: src/lib/palette/report.ts
    digest: sha256:2c7d7c1426bd5eb0
    last_modified: 2026-11-26T20:27:44Z
  - id: northstararrival-tsx
    resource: ../../src/islands/palette/views/north-star/NorthStarArrival.tsx
    title: src/islands/palette/views/north-star/NorthStarArrival.tsx
    digest: sha256:13cfe1d7d47eeda7
    last_modified: 2026-11-26T18:57:08Z
  - id: northstarstudio-tsx
    resource: ../../src/islands/palette/views/north-star/NorthStarStudio.tsx
    title: src/islands/palette/views/north-star/NorthStarStudio.tsx
    digest: sha256:ed27a071bb03ea87
    last_modified: 2026-12-03T00:22:43Z
  - id: designboard-tsx
    resource: ../../src/islands/palette/views/north-star/DesignBoard.tsx
    title: src/islands/palette/views/north-star/DesignBoard.tsx
    digest: sha256:66f387a5c07e152b
    last_modified: 2026-12-02T22:50:03Z
  - id: plansurface-tsx
    resource: ../../src/islands/palette/views/north-star/PlanSurface.tsx
    title: src/islands/palette/views/north-star/PlanSurface.tsx
    digest: sha256:a1b9db84750513a3
    last_modified: 2026-12-03T09:09:53Z
  - id: drawers-tsx
    resource: ../../src/islands/palette/views/north-star/Drawers.tsx
    title: src/islands/palette/views/north-star/Drawers.tsx
    digest: sha256:e2c0608f87c61f04
    last_modified: 2026-12-03T09:09:53Z
  - id: north-star-css
    resource: ../../src/styles/palette/north-star.css
    title: src/styles/palette/north-star.css
    digest: sha256:8dae78428b8137f3
    last_modified: 2026-12-03T00:49:20Z
---

## Overview
The Plant Palette Builder (`/palette/` and 10 localized routes) runs on the clean-sheet North Star architecture (`src/islands/palette/views/north-star/`) styled by `src/styles/palette/north-star.css` (1,833 lines).

## Core Surfaces & 3-Zone Workbench
- **Arrival (`NorthStarArrival.tsx`)**: Nominatim place search, browser GPS, 6 global presets, Room pills, 3-signal Land Brief, 2050s SSP2-4.5 Shift Line, and photo-rich starter preview anchored by a woody tree/shrub on garden/field plots. Keeps site `Header.astro` visible.
- **Unified Studio Top Bar (`NorthStarStudio.tsx` + `ns-chrome.ts`)**: Full-bleed ~52px top bar (`body[data-studio-active="true"]` hides `Header.astro` in studio view, restored on Arrival and other pages) with `0px` horizontal button shift when wings toggle. Left: Canopi leaf site menu (`studio-site-menu`) + Place pill (`place-pill`). Center: `Design | Plan` segmented control + scenario horizon selector. Right: ultra-clean `Climate · + Add plant · Share · ⋯` (`Save / Save as / Open`, theme toggle, and 11-locale language switcher inside `⋯`, with dirty dot gated to `linked && dirty` and no `Unsaved changes` banner for unlinked `localStorage` sessions).
- **3-Zone Docked Workbench**: Non-modal push/reflow wings on desktop (`role="complementary"`, no `aria-modal`, zero `.drawer-backdrop`), with dual-wing support at `>= 1360px` and single-wing auto-park at `960–1359px`. Full-screen modal sheets (`role="dialog" aria-modal="true"`) on mobile (`<= 639px`).
- **Left Wing (`LandPanel.tsx`)**: Docked `Your land` site snapshot, inline place search, watering/space/sun/wind controls, and collapsible Soil & Microclimate `NumericField` tuners with live Guild Pulse recalculation.
- **Center Board (`DesignBoard.tsx` & `PlanSurface.tsx`)**: Design surface with Guild Pulse + live-reactive Elevation Profile SVG, 6-cell Job Coverage Strip, `By job` / 7-phase `Sun × Succession` / `Photo grid` views, Kids/Pets toxicity lens, active inspected-card outline (`data-inspected="true"`, `aria-current="true"`), `Already on site` star, and site-scoped Bloom & Fruit calendar. Plan surface with crown-area budget, plot-area input, 3 planting waves, and interactive Nursery Checklist.
- **Right Wing (`Drawers.tsx`)**: Top Bar owns switching between Climate (`AtlasDrawer`: Shift Passport, Walter-Lieth SVG, Water Tank, 10-scenario matrix, Like-for-like Swaps) and `+ Add plant` (`PickerDrawer`: 761 species / 27,196 names, preserved search/filters across drill-downs), plus `DossierDrawer` (Visual Botanical Field Dossier with zero PFAF, `← Back` drill-down navigation, and localized `overall · leaf · flower · fruit · cone · sori` role photo switcher). No in-wing tab bar.
- **Share Popover (`SharePopover.tsx`) & Photo Lightbox (`PhotoLightbox.tsx`)**: Non-dimming `SharePopover` (`role="dialog" aria-modal="false"`, anchored on desktop, compact bottom sheet on mobile) that dismisses without closing wings. `PhotoLightbox` is the sole dimmed modal and stacks above `.studio-bar`, browsing all vendored local role photos (`gallery` map in `src/data/palette-index.json`, synced via `scripts/install-consortium.mjs` / `--sync-gallery`) with zero third-party image requests.

## Single Source of Truth & Quality Guarantees
- All verdicts, job stats, robustness pillars, water tank metrics, and starter palettes flow through `computeReport()` in `src/lib/palette/report.ts`.
- Zero mentions of `PFAF` or `Plants For A Future` enforced by `scripts/zero-pfaf.test.mjs` and `scripts/check-built-site.mjs`.
- Stage 2C retired the 22 legacy palette view files and `figures`/`studio` chunk roles.
