// North Star Plant Palette browser tests — Design Board, Picker & Visual Field Dossier.
import test from 'node:test';
import assert from 'node:assert/strict';
import { has, useHarness } from './helpers.mjs';
import { clickNth, closeDrawerWithEscape, horizontalOverflow, openSuggestedPalette, pageErrorsOf, PFAF_PATTERN, RAW_TECH_PATTERN } from './studio-helpers.mjs';

useHarness();

test('Design Board: Your land + Tune site, By job / 7-phase Sun x Succession / Photo grid, and Kids/Pets lens @real-data', async () => {
  const page = await openSuggestedPalette({ width: 1280, theme: 'light' });

  // Verify Guild Pulse, Elevation SVG, Job Strip, A4 de-chipped rows, and MiniYearRibbon
  const designInfo = await page.evaluate(() => ({
    hasLandPanel: !!document.querySelector('.land-panel'),
    hasElevSvg: !!document.querySelector('.guild-profile-svg'),
    jobCells: document.querySelectorAll('.job-cell').length,
    plantRows: document.querySelectorAll('.plant-row').length,
    uniqueSpecies: new Set([...document.querySelectorAll('.plant-row')].map((el) => el.getAttribute('data-plant-id'))).size,
    plantRowBadges: document.querySelectorAll('.plant-row .badge').length,
    plantRowStamps: document.querySelectorAll('.plant-row .stamp').length,
    hasMiniYear: !!document.querySelector('.mini-year'),
    text: document.querySelector('main')?.innerText ?? '',
  }));
  assert.equal(designInfo.hasLandPanel, false, 'Your land drawer is closed by default so Design Board gets full width');
  assert.ok(designInfo.hasElevSvg, 'Guild Elevation Profile SVG renders');
  assert.equal(designInfo.jobCells, 6, '6-cell Job Coverage Strip renders');
  assert.equal(designInfo.uniqueSpecies, 8, `multi-layer 8-plant starter guild renders (got ${designInfo.uniqueSpecies})`);
  assert.ok(designInfo.plantRows >= 8, `true ecological membership renders >= 8 rows across 6 jobs (got ${designInfo.plantRows})`);
  assert.equal(designInfo.plantRowBadges, 0, 'A4 de-chipped rows render zero capsule pills');
  assert.ok(designInfo.plantRowStamps >= 8, 'A4 small-caps status stamps render on plant rows');
  assert.ok(designInfo.hasMiniYear, '12-month mini phenology ribbon renders on plant rows');
  assert.ok(!PFAF_PATTERN.test(designInfo.text), 'zero PFAF on Design Board');
  assert.ok(!RAW_TECH_PATTERN.test(designInfo.text), 'zero raw jargon on Design Board');

  // Toggle Kids / Pets toxicity lens
  await clickNth(page, '.board-filters .btn-ghost', 0);
  const lensPressed = await page.evaluate(() => document.querySelector('.board-filters .btn-ghost')?.getAttribute('aria-pressed'));
  assert.equal(lensPressed, 'true', 'Kids / Pets lens toggles to aria-pressed=true');

  // Switch to A5 7-phase Sun x Succession matrix
  await clickNth(page, '.board-bar .seg button', 1);
  assert.ok(await has(page, '.matrix-grid', 8_000), '7-phase Sun x Succession matrix renders');
  const matrixInfo = await page.evaluate(() => ({
    ribbons: document.querySelectorAll('.ribbon-btn').length,
    wedges: document.querySelectorAll('.ribbon-wedge').length,
    populatedStrata: [...document.querySelectorAll('.m-row')].filter((r) => r.querySelector('.ribbon-btn')).length,
  }));
  assert.ok(matrixInfo.ribbons > 0, 'A5 tapered succession ribbons render');
  assert.equal(matrixInfo.wedges, matrixInfo.ribbons, 'each ribbon has a tapered SVG wedge');
  assert.ok(matrixInfo.populatedStrata >= 2, `ecological niche placement spreads across strata (got ${matrixInfo.populatedStrata})`);

  // Switch to Photo grid
  await clickNth(page, '.board-bar .seg button', 2);
  assert.ok(await has(page, '.photo-card', 8_000), 'Photo grid cards render');

  // Back to By job
  await clickNth(page, '.board-bar .seg button', 0);
  assert.ok(await has(page, '.plant-row', 8_000), 'By job view restores');

  // Open Your land left docked wing via place-pill and expand Soil fine-tune
  await clickNth(page, '.place-pill', 0);
  assert.ok(await has(page, '.land-panel[role="complementary"]', 4_000), 'Your land desktop wing opens non-modally');
  const landBackdrop = await page.evaluate(() => ({
    hasBackdrop: !!document.querySelector('.drawer-backdrop'),
    ariaModal: document.querySelector('.land-panel')?.getAttribute('aria-modal'),
  }));
  assert.equal(landBackdrop.hasBackdrop, false, 'no desktop .drawer-backdrop');
  assert.equal(landBackdrop.ariaModal, null, 'desktop Left Wing omits aria-modal');
  await clickNth(page, '.land-panel .tune-details summary', 0);
  assert.ok(await has(page, '.land-panel .tune-body .tuner-group', 4_000), 'Tune site fields expand cleanly');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.land-panel'), { timeout: 4_000 });
  assert.ok((await horizontalOverflow(page)) <= 1, 'zero horizontal overflow on Design Board');
  assert.deepEqual(await pageErrorsOf(page), [], 'zero console/page errors on Design Board');
});

test('Botanical Picker (761-species search) and Visual Field Dossier (clean provenance, inspected outline, Escape close) @real-data', async () => {
  const page = await openSuggestedPalette({ width: 1280, theme: 'light', hook: true });
  const beforeCount = await page.evaluate(() => window.__ctTest.store.members.value.length);

  // Open Botanical Picker via + Add plant (desktop non-modal Right Wing, no in-wing tab bar)
  await clickNth(page, '.bar-btn-add', 0);
  assert.ok(await has(page, '.right-wing.drawer[role="complementary"]', 8_000), 'Botanical Picker desktop wing opens non-modally');
  const pickerChrome = await page.evaluate(() => ({
    hasBackdrop: !!document.querySelector('.drawer-backdrop'),
    ariaModal: document.querySelector('.right-wing.drawer')?.getAttribute('aria-modal'),
    hasWingTabs: !!document.querySelector('.right-wing .wing-tabs'),
  }));
  assert.equal(pickerChrome.hasBackdrop, false, 'no desktop .drawer-backdrop for Picker');
  assert.equal(pickerChrome.ariaModal, null, 'desktop Right Wing omits aria-modal');
  assert.equal(pickerChrome.hasWingTabs, false, 'Top Bar owns Right Wing switching (no in-wing tab bar)');

  // Search botanical catalog for "olive" + activate Drought-adapted filter chip
  const input = await page.waitForSelector('.drawer #picker-search', { timeout: 6_000 });
  await input.type('olive');
  await page.waitForFunction(() => /Olea|Olive/i.test(document.querySelector('.drawer')?.innerText ?? ''), { timeout: 10_000 });
  await clickNth(page, '.drawer .pf-chips button', 3); // droughtAdapted chip
  assert.equal(
    await page.evaluate(() => document.querySelectorAll('.drawer .pf-chips button')[3]?.getAttribute('aria-pressed')),
    'true',
    'Picker quick filter chip activates before Dossier drill-down',
  );

  // Drill down into Dossier from Picker, then ← Back preserves BOTH Picker search query and active filter
  await clickNth(page, '.picker-row-open', 0);
  assert.ok(await has(page, '.drawer .drawer-back-btn', 6_000), 'Dossier drill-down from Picker renders ← Back button');
  await clickNth(page, '.drawer .drawer-back-btn', 0);
  assert.ok(await has(page, '.drawer #picker-search', 6_000), '← Back returns to Picker');
  const preservedPicker = await page.evaluate(() => ({
    query: document.querySelector('.drawer #picker-search')?.value ?? '',
    chipPressed: document.querySelectorAll('.drawer .pf-chips button')[3]?.getAttribute('aria-pressed') ?? '',
  }));
  assert.equal(preservedPicker.query, 'olive', 'Picker search query preserved across Dossier drill-down and ← Back');
  assert.equal(preservedPicker.chipPressed, 'true', 'Picker active filter chip preserved across Dossier drill-down and ← Back');

  // Add first not-yet-in-palette match
  await clickNth(page, '.picker-row-v7 .btn-primary, .picker-row .btn-primary', 0);
  await closeDrawerWithEscape(page);

  const afterCount = await page.evaluate(() => window.__ctTest.store.members.value.length);
  assert.equal(afterCount, beforeCount + 1, 'adding from Picker increments palette count');

  // Open Visual Field Dossier on first plant and verify active inspected-card outline on Center Board
  await clickNth(page, '.plant-row .plant-open', 0);
  assert.ok(await has(page, '.right-wing.drawer[role="complementary"]', 8_000), 'Field Dossier desktop wing opens');
  const inspectedInfo = await page.evaluate(() => ({
    inspectedRows: document.querySelectorAll('.plant-row[data-inspected="true"]').length,
    ariaCurrentBtns: document.querySelectorAll('.plant-row .plant-open[aria-current="true"]').length,
    dossierText: document.querySelector('.drawer')?.innerText ?? '',
  }));
  assert.ok(inspectedInfo.inspectedRows >= 1, 'Center Board marks active inspected plant row with data-inspected="true"');
  assert.equal(inspectedInfo.ariaCurrentBtns, inspectedInfo.inspectedRows, 'Center Board marks each inspected plant trigger with aria-current="true"');
  assert.ok(inspectedInfo.dossierText.length > 80, 'Field Dossier renders botanical content');
  assert.ok(!PFAF_PATTERN.test(inspectedInfo.dossierText), 'zero PFAF in Field Dossier');
  assert.ok(!RAW_TECH_PATTERN.test(inspectedInfo.dossierText), 'zero KTMPR / llm-knowledge in Field Dossier');

  // Escape closes Dossier and clears inspected state
  await closeDrawerWithEscape(page);
  const afterClose = await page.evaluate(() => ({
    inspectedRows: document.querySelectorAll('.plant-row[data-inspected="true"]').length,
    restoredToRow: !!document.activeElement?.closest('.plant-row'),
  }));
  assert.equal(afterClose.inspectedRows, 0, 'closing Dossier clears inspected-card outline');
  assert.ok(afterClose.restoredToRow, 'closing Dossier keeps/restores focus on opener plant row');
  assert.deepEqual(await pageErrorsOf(page), [], 'zero console/page errors across Picker + Dossier');
});

test('3-Zone Workbench: unified Studio Top Bar (0px shift, site menu, theme, lang, Save in ⋯), dual-wing >=1360px vs auto-park 1280px, Share popover & PhotoLightbox @real-data', async () => {
  const page = await openSuggestedPalette({ width: 1440, theme: 'light' });

  // 1. Unified ~52px full-bleed Studio Top Bar; site header hidden; clean right bar; no dirty dot / Unsaved banner
  const barInfo = await page.evaluate(() => {
    const hdr = document.querySelector('header.site-header, body > header');
    const bar = document.querySelector('.studio-bar');
    const rightBtns = [...document.querySelectorAll('.studio-right > button, .studio-right > .share-popover-wrap > button, .studio-right > .more-menu-wrap > button')]
      .filter((el) => getComputedStyle(el).display !== 'none')
      .map((el) => el.textContent?.trim() ?? '');
    return {
      headerDisplay: hdr ? getComputedStyle(hdr).display : '',
      barHeight: bar ? Math.round(bar.getBoundingClientRect().height) : 0,
      rightBtns,
      hasDirtyDot: !!document.querySelector('.bar-dirty-dot'),
      hasFileStatus: !!document.querySelector('.studio-file-status'),
    };
  });
  assert.equal(barInfo.headerDisplay, 'none', 'site navbar hidden in studio view');
  assert.ok(barInfo.barHeight >= 44 && barInfo.barHeight <= 64, `Studio Top Bar ~52px (got ${barInfo.barHeight}px)`);
  assert.equal(barInfo.rightBtns.length, 4, `ultra-clean right bar has 4 controls (Climate, + Add plant, Share, ⋯), got: ${JSON.stringify(barInfo.rightBtns)}`);
  assert.equal(barInfo.hasDirtyDot, false, 'no dirty dot for unlinked localStorage session');
  assert.equal(barInfo.hasFileStatus, false, 'no Unsaved changes top-bar banner for unlinked session');

  // 2. Measure top-bar button x-positions; open Left Wing then Right Wing at 1440px (>=1360px dual-wing) with 0px bar shift
  const readBarRects = () => page.evaluate(() => {
    const pick = (sel) => {
      const r = document.querySelector(sel)?.getBoundingClientRect();
      return r ? Math.round(r.left) : -1;
    };
    return {
      brand: pick('.studio-brand-btn'),
      place: pick('.place-pill'),
      seg: pick('.studio-center .seg'),
      add: pick('.bar-btn-add'),
      more: pick('.bar-btn-more'),
    };
  });
  const rectsClosed = await readBarRects();

  await clickNth(page, '.place-pill', 0);
  assert.ok(await has(page, '.land-panel[role="complementary"]', 4_000), '1440px Left Wing opens');
  const rectsLeft = await readBarRects();
  for (const k of Object.keys(rectsClosed)) {
    assert.ok(Math.abs(rectsLeft[k] - rectsClosed[k]) <= 1, `0px top-bar shift on Left Wing open (${k}: ${rectsClosed[k]} -> ${rectsLeft[k]})`);
  }

  await clickNth(page, '.bar-btn-add', 0);
  assert.ok(await has(page, '.right-wing.drawer[role="complementary"]', 6_000), '1440px Right Wing opens alongside Left Wing');
  const dualState = await page.evaluate(() => ({
    bothOpen: document.querySelector('.studio-workbench')?.getAttribute('data-both-open'),
    hasLeft: !!document.querySelector('.land-panel'),
    hasRight: !!document.querySelector('.right-wing.drawer'),
    hasBackdrop: !!document.querySelector('.drawer-backdrop'),
  }));
  assert.equal(dualState.bothOpen, 'true', '>=1360px supports dual-wing mode');
  assert.ok(dualState.hasLeft && dualState.hasRight, 'both Left and Right wings remain open at 1440px');
  assert.equal(dualState.hasBackdrop, false, 'zero .drawer-backdrop in dual-wing mode');
  const rectsBoth = await readBarRects();
  for (const k of Object.keys(rectsClosed)) {
    assert.ok(Math.abs(rectsBoth[k] - rectsClosed[k]) <= 1, `0px top-bar shift on dual-wing open (${k}: ${rectsClosed[k]} -> ${rectsBoth[k]})`);
  }

  // 3. Top Bar switches Right Wing both ways (Picker ↔ Climate) with aria-pressed and zero in-wing tabs
  await clickNth(page, '.studio-right .bar-btn:not(.bar-btn-add)', 0);
  assert.ok(await has(page, '.right-wing .shift-passport', 6_000), 'Top Bar Climate button switches Right Wing to Atlas');
  const atlasBarState = await page.evaluate(() => ({
    climatePressed: document.querySelector('.studio-right .bar-btn:not(.bar-btn-add)')?.getAttribute('aria-pressed'),
    addPressed: document.querySelector('.bar-btn-add')?.getAttribute('aria-pressed'),
    hasWingTabs: !!document.querySelector('.right-wing .wing-tabs'),
  }));
  assert.equal(atlasBarState.climatePressed, 'true', 'Climate Top Bar button marked aria-pressed="true"');
  assert.equal(atlasBarState.addPressed, 'false', '+ Add plant Top Bar button marked aria-pressed="false"');
  assert.equal(atlasBarState.hasWingTabs, false, 'Climate wing renders zero in-wing tab bar');

  await clickNth(page, '.bar-btn-add', 0);
  assert.ok(await has(page, '.right-wing #picker-search', 6_000), 'Top Bar + Add plant button switches Right Wing back to Picker');
  await clickNth(page, '.studio-right .bar-btn:not(.bar-btn-add)', 0);
  assert.ok(await has(page, '.right-wing .shift-passport', 6_000), 'Top Bar Climate button switches Right Wing back to Atlas');

  // 4. Non-dimming Share popover opens and dismisses with Escape without closing open wings
  await clickNth(page, '.share-popover-wrap > button', 0);
  assert.ok(await has(page, '.share-popover[role="dialog"][aria-modal="false"]', 4_000), 'non-dimming Share popover opens');
  assert.equal(await page.evaluate(() => !!document.querySelector('.drawer-backdrop')), false, 'Share popover renders zero backdrop');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.share-popover'), { timeout: 4_000 });
  assert.ok(
    await page.evaluate(() => !!document.querySelector('.land-panel') && !!document.querySelector('.right-wing.drawer')),
    'dismissing Share popover leaves open Left and Right wings intact',
  );

  // 5. Canopi leaf site menu opens with nav links and Escape closes it
  await clickNth(page, '.studio-brand-btn', 0);
  assert.ok(await has(page, '.studio-site-menu[role="menu"] .studio-site-home', 4_000), 'Canopi leaf site menu opens');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.studio-site-menu'), { timeout: 4_000 });

  // 6. Overflow menu (⋯) houses Save / Save as / Open, working Theme toggle, and 11-locale Language switcher
  await clickNth(page, '.bar-btn-more', 0);
  assert.ok(await has(page, '.more-menu[role="menu"]', 4_000), 'overflow menu opens');
  const moreInfo = await page.evaluate(() => ({
    text: document.querySelector('.more-menu')?.innerText ?? '',
    hasThemeBtn: !!document.querySelector('.more-menu-theme'),
    hasLangSummary: !!document.querySelector('.more-lang-summary'),
  }));
  assert.match(moreInfo.text, /Save\b/i, 'Save inside ⋯ overflow menu');
  assert.match(moreInfo.text, /Save as/i, 'Save as inside ⋯ overflow menu');
  assert.match(moreInfo.text, /Open/i, 'Open inside ⋯ overflow menu');
  assert.ok(moreInfo.hasThemeBtn, 'theme toggle present in ⋯ menu');
  assert.ok(moreInfo.hasLangSummary, 'language switcher present in ⋯ menu');

  await clickNth(page, '.more-menu-theme', 0);
  assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-theme')), 'dark', 'studio bar theme toggle switches to dark');
  await clickNth(page, '.more-menu-theme', 0);
  assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-theme')), 'light', 'studio bar theme toggle switches back to light');

  await clickNth(page, '.more-lang-summary', 0);
  assert.ok(await has(page, '.more-lang-grid a[role="menuitem"]', 4_000), 'language grid expands inside ⋯ menu');
  const langCount = await page.evaluate(() => document.querySelectorAll('.more-lang-grid a[role="menuitem"]').length);
  assert.equal(langCount, 11, `studio bar language switcher lists all 11 locales (got ${langCount})`);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.more-menu'), { timeout: 4_000 });

  // 7. PhotoLightbox is the sole dimmed modal, sits above .studio-bar, and Escape closes it without closing Dossier
  await clickNth(page, '.plant-row .plant-open', 0);
  assert.ok(await has(page, '.right-wing .herbarium-zoom-btn', 6_000), 'Dossier hero photo zoom button renders');
  await clickNth(page, '.right-wing .herbarium-zoom-btn', 0);
  assert.ok(await has(page, '.photo-lightbox-backdrop', 4_000), 'PhotoLightbox dimmed modal opens');
  const lbCoversBar = await page.evaluate(() => {
    const bar = document.querySelector('.studio-bar');
    if (!bar) return false;
    const r = bar.getBoundingClientRect();
    const hit = document.elementFromPoint(Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2));
    return !!hit?.closest('.photo-lightbox-backdrop');
  });
  assert.ok(lbCoversBar, 'PhotoLightbox sits above and covers .studio-bar');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.photo-lightbox-backdrop'), { timeout: 4_000 });
  assert.ok(await has(page, '.right-wing .herbarium-label', 2_000), 'closing PhotoLightbox leaves underlying Dossier open');
  assert.ok((await horizontalOverflow(page)) <= 1, 'zero horizontal overflow at 1440px');
  assert.deepEqual(await pageErrorsOf(page), [], 'zero console/page errors at 1440px');

  // 8. 960–1359px single-wing auto-park (tested at 1280px)
  const page1280 = await openSuggestedPalette({ width: 1280, theme: 'light' });
  await clickNth(page1280, '.place-pill', 0);
  assert.ok(await has(page1280, '.land-panel[role="complementary"]', 4_000), '1280px Left Wing opens');
  await clickNth(page1280, '.bar-btn-add', 0);
  assert.ok(await has(page1280, '.right-wing.drawer[role="complementary"]', 6_000), '1280px Right Wing opens');
  assert.equal(await page1280.evaluate(() => !!document.querySelector('.land-panel')), false, '1280px opening Right Wing auto-parks Left Wing');
  await clickNth(page1280, '.place-pill', 0);
  assert.ok(await has(page1280, '.land-panel[role="complementary"]', 4_000), '1280px Left Wing re-opens');
  assert.equal(await page1280.evaluate(() => !!document.querySelector('.right-wing.drawer')), false, '1280px opening Left Wing auto-parks Right Wing');
  assert.deepEqual(await pageErrorsOf(page1280), [], 'zero console/page errors at 1280px');
});

test('Stage 3 Polish: Picker hover/focus preview, verdict-delta highlight, keyboard shortcuts & static gallery JSON @real-data', async () => {
  const page = await openSuggestedPalette({ width: 1440, theme: 'light' });

  // 1. Static gallery JSON check: #ct-data carries galleryFile reference (no inline gallery map)
  const pageDataCheck = await page.evaluate(() => {
    const raw = JSON.parse(document.getElementById('ct-data')?.textContent ?? '{}');
    return {
      hasInlineGallery: raw.gallery !== undefined,
      galleryUrl: raw.galleryFile?.url ?? '',
    };
  });
  assert.equal(pageDataCheck.hasInlineGallery, false, '#ct-data does not inline gallery map');
  assert.match(pageDataCheck.galleryUrl, /^\/data\/consortium\/gallery\.r-[0-9a-f]{16}\.[0-9a-f]{12}\.json$/, '#ct-data names digest-bearing static gallery JSON');

  // 2. Top-bar tooltip hints for [, ], /
  const hints = await page.evaluate(() => ({
    place: document.querySelector('.place-pill')?.getAttribute('title') ?? '',
    atlas: document.querySelector('.studio-right .bar-btn:not(.bar-btn-add)')?.getAttribute('title') ?? '',
    add: document.querySelector('.bar-btn-add')?.getAttribute('title') ?? '',
  }));
  assert.ok(hints.place.includes('([)'), `place-pill title hints "[" (got ${JSON.stringify(hints.place)})`);
  assert.ok(hints.atlas.includes('(])'), `Atlas button title hints "]" (got ${JSON.stringify(hints.atlas)})`);
  assert.ok(hints.add.includes('(/)'), `Add plant button title hints "/" (got ${JSON.stringify(hints.add)})`);

  // 3. Keyboard shortcuts: [ toggles Left Wing, ] toggles Right Wing, / opens Picker and focuses #picker-search
  await page.evaluate(() => { (document.activeElement)?.blur?.(); });
  await page.keyboard.press('[');
  assert.ok(await has(page, '.land-panel[role="complementary"]', 4_000), '"[" opens Left Wing');
  await page.keyboard.press('[');
  await page.waitForFunction(() => !document.querySelector('.land-panel'), { timeout: 4_000 });

  await page.keyboard.press(']');
  assert.ok(await has(page, '.right-wing.drawer[role="complementary"]', 4_000), '"]" opens Right Wing');
  await page.keyboard.press(']');
  await page.waitForFunction(() => !document.querySelector('.right-wing.drawer'), { timeout: 4_000 });

  // Modifiers (Ctrl/Alt) must NOT toggle wings
  await page.keyboard.down('Control');
  await page.keyboard.press('[');
  await page.keyboard.up('Control');
  assert.equal(await page.evaluate(() => !!document.querySelector('.land-panel')), false, 'Ctrl+[ does not toggle Left Wing');

  // "/" opens Right Wing to Picker and focuses #picker-search
  await page.keyboard.press('/');
  assert.ok(await has(page, '.right-wing #picker-search', 6_000), '"/" opens Right Wing to Picker');
  await page.waitForFunction(() => document.activeElement?.id === 'picker-search', { timeout: 4_000 });

  // While focus is inside #picker-search (<input>), [ and ] must NOT toggle wings
  await page.keyboard.type('[]');
  const inputGuard = await page.evaluate(() => ({
    val: document.getElementById('picker-search')?.value ?? '',
    landOpen: !!document.querySelector('.land-panel'),
    rightOpen: !!document.querySelector('.right-wing.drawer'),
  }));
  assert.equal(inputGuard.val, '[]', 'typing [ and ] inside #picker-search enters characters normally');
  assert.equal(inputGuard.landOpen, false, '"[" inside #picker-search does not open Left Wing');
  assert.equal(inputGuard.rightOpen, true, '"]" inside #picker-search does not close Right Wing');

  // Clear search so candidate rows with phenology are visible
  await page.evaluate(() => {
    const inp = document.getElementById('picker-search');
    if (inp) {
      inp.value = '';
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await page.waitForFunction(() => document.querySelectorAll('.picker-row-v7 .mini-year').length > 0, { timeout: 6_000 });

  // 4. Picker Hover/Focus Preview -> Center Board (job tiles + Bloom & Fruit calendar, zero layout shift)
  const heightsBefore = await page.evaluate(() => ({
    jobStrip: Math.round(document.querySelector('.job-strip')?.getBoundingClientRect().height ?? 0),
    yearTable: Math.round(document.querySelector('.year-table')?.getBoundingClientRect().height ?? 0),
  }));

  // Find a candidate picker row (not yet in palette) that has a MiniYearRibbon so we verify both job and phenology preview
  const targetIdx = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.picker-row-v7')];
    const candIdx = rows.findIndex((r) => r.querySelector('.mini-year') && r.querySelector('.btn-primary'));
    if (candIdx >= 0) return candIdx;
    const anyIdx = rows.findIndex((r) => r.querySelector('.mini-year'));
    return anyIdx >= 0 ? anyIdx : 0;
  });
  const targetRow = (await page.$$('.picker-row-v7'))[targetIdx];
  assert.ok(targetRow, 'candidate picker row exists');
  await targetRow.hover();

  await page.waitForFunction(
    () => document.querySelectorAll('.job-cell[data-preview-job="true"]').length > 0,
    { timeout: 4_000 },
  );
  const previewOnHover = await page.evaluate(() => ({
    jobCount: document.querySelectorAll('.job-cell[data-preview-job="true"]').length,
    phenoCount: document.querySelectorAll('.yr-sum-cell[data-preview-pheno]').length,
    jobStripH: Math.round(document.querySelector('.job-strip')?.getBoundingClientRect().height ?? 0),
    yearTableH: Math.round(document.querySelector('.year-table')?.getBoundingClientRect().height ?? 0),
  }));
  assert.ok(previewOnHover.jobCount > 0, 'hovering candidate highlights filled job tiles on Center Board');
  assert.ok(previewOnHover.phenoCount > 0, 'hovering candidate previews bloom/fruit months on Bloom & Fruit calendar');
  assert.ok(Math.abs(previewOnHover.jobStripH - heightsBefore.jobStrip) <= 1, 'zero layout shift on job strip during preview');
  assert.ok(Math.abs(previewOnHover.yearTableH - heightsBefore.yearTable) <= 1, 'zero layout shift on calendar during preview');

  // Move mouse away -> preview clears cleanly
  await page.mouse.move(10, 10);
  await page.waitForFunction(
    () => document.querySelectorAll('.job-cell[data-preview-job="true"]').length === 0
      && document.querySelectorAll('.yr-sum-cell[data-preview-pheno]').length === 0,
    { timeout: 4_000 },
  );

  // Keyboard focus on candidate row -> preview activates, then Escape closes Picker and clears preview
  await page.evaluate((idx) => {
    document.querySelectorAll('.picker-row-v7 .picker-row-open')[idx]?.focus();
  }, targetIdx);
  await page.waitForFunction(
    () => document.querySelectorAll('.job-cell[data-preview-job="true"]').length > 0,
    { timeout: 4_000 },
  );
  await closeDrawerWithEscape(page);
  await page.waitForFunction(
    () => document.querySelectorAll('.job-cell[data-preview-job="true"]').length === 0
      && document.querySelectorAll('.yr-sum-cell[data-preview-pheno]').length === 0,
    { timeout: 4_000 },
  );

  // 5. Site-Change Verdict-Delta Highlight (Your Land extreme pH edit flips at least one plant verdict -> ~1.2s highlight)
  await page.keyboard.press('[');
  assert.ok(await has(page, '.land-panel[role="complementary"]', 4_000), 'Left Wing opens for site edit');
  await clickNth(page, '.land-panel .tune-details summary', 0);
  assert.ok(await has(page, '.land-panel .tune-body .tuner-group', 4_000), 'Soil fine-tune expands');
  const rowHBefore = await page.evaluate(() => Math.round(document.querySelector('.plant-row')?.getBoundingClientRect().height ?? 0));
  // Set soil pH to 4.0 (acidic) to trigger fit verdict deltas on Mediterranean/neutral starter plants
  const setPh = (val) => page.evaluate((v) => {
    const phInput = document.getElementById('ph-input');
    if (!phInput) return false;
    phInput.value = v;
    phInput.dispatchEvent(new Event('input', { bubbles: true }));
    phInput.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }, val);
  assert.ok(await setPh('4.0'), 'soil pH numeric input found and edited in Your Land');
  await page.waitForFunction(
    () => document.querySelectorAll('.plant-row[data-verdict-delta="true"]').length > 0,
    { timeout: 4_000 },
  );
  const deltaInfo = await page.evaluate(() => ({
    deltaCount: document.querySelectorAll('.plant-row[data-verdict-delta="true"]').length,
    pulseA: document.querySelectorAll('.plant-row[data-verdict-delta="true"][data-verdict-delta-pulse="a"]').length,
    rowHAfter: Math.round(document.querySelector('.plant-row')?.getBoundingClientRect().height ?? 0),
  }));
  assert.ok(deltaInfo.deltaCount > 0, 'site edit highlights verdict-changed plant rows with data-verdict-delta="true"');
  assert.ok(deltaInfo.pulseA > 0, 'initial verdict delta uses pulse "a"');
  assert.ok(Math.abs(deltaInfo.rowHAfter - rowHBefore) <= 1, 'zero layout shift during verdict-delta highlight');

  // Rapid consecutive edit within 1.2s flips pulse "a" -> "b" to restart the fade animation cleanly
  assert.ok(await setPh('6.8'), 'second rapid soil pH edit');
  await page.waitForFunction(
    () => document.querySelectorAll('.plant-row[data-verdict-delta="true"][data-verdict-delta-pulse="b"]').length > 0,
    { timeout: 4_000 },
  );
  await page.waitForFunction(
    () => document.querySelectorAll('.plant-row[data-verdict-delta="true"]').length === 0,
    { timeout: 3_000 },
  );

  // Under prefers-reduced-motion: reduce, verdict-delta disables animation while keeping ochre border highlight
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  assert.ok(await setPh('4.0'), 'soil pH edit under reduced motion');
  await page.waitForFunction(
    () => document.querySelectorAll('.plant-row[data-verdict-delta="true"]').length > 0,
    { timeout: 4_000 },
  );
  const reducedMotionCheck = await page.evaluate(() => {
    const row = document.querySelector('.plant-row[data-verdict-delta="true"]');
    if (!row) return null;
    const cs = getComputedStyle(row);
    return { animationName: cs.animationName, boxShadow: cs.boxShadow };
  });
  assert.equal(reducedMotionCheck?.animationName, 'none', 'prefers-reduced-motion disables verdict-delta keyframe animation');
  assert.notEqual(reducedMotionCheck?.boxShadow, 'none', 'prefers-reduced-motion keeps static ochre highlight');
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  await page.waitForFunction(
    () => document.querySelectorAll('.plant-row[data-verdict-delta="true"]').length === 0,
    { timeout: 3_000 },
  );

  // 6. Native <dialog open> and [contenteditable] block [, ], / shortcuts
  await page.keyboard.press('['); // close Left Wing
  await page.waitForFunction(() => !document.querySelector('.land-panel'), { timeout: 4_000 });
  await page.evaluate(() => {
    const dlg = document.createElement('dialog');
    dlg.id = 'stage3-test-dialog';
    dlg.setAttribute('open', '');
    document.body.appendChild(dlg);
  });
  await page.keyboard.press('[');
  await page.keyboard.press(']');
  await page.keyboard.press('/');
  assert.equal(await page.evaluate(() => !!document.querySelector('.land-panel') || !!document.querySelector('.right-wing.drawer')), false, 'native <dialog open> blocks [, ], / shortcuts');
  await page.evaluate(() => { document.getElementById('stage3-test-dialog')?.remove(); });

  await page.evaluate(() => {
    const ce = document.createElement('div');
    ce.id = 'stage3-test-ce';
    ce.setAttribute('contenteditable', 'true');
    ce.tabIndex = 0;
    document.body.appendChild(ce);
    ce.focus();
  });
  await page.keyboard.press('[');
  assert.equal(await page.evaluate(() => !!document.querySelector('.land-panel')), false, '[contenteditable] focus blocks "[" shortcut');
  await page.evaluate(() => { document.getElementById('stage3-test-ce')?.remove(); });

  // 7. Static gallery JSON actually fetched & populates multi-role Dossier + PhotoLightbox (blocking shortcuts)
  const galleryFetched = await page.evaluate((url) =>
    performance.getEntriesByType('resource').some((r) => r.name.includes(url)),
    pageDataCheck.galleryUrl,
  );
  assert.ok(galleryFetched, 'static gallery JSON asset was fetched by the browser');
  await clickNth(page, '.plant-row .plant-open', 0);
  assert.ok(await has(page, '.right-wing .herbarium-zoom-btn', 6_000), 'Dossier opens with hero zoom button');
  const dossierImgs = await page.evaluate(() =>
    [...document.querySelectorAll('.right-wing img')].map((img) => img.getAttribute('src') ?? '').filter(Boolean),
  );
  assert.ok(dossierImgs.length > 0 && dossierImgs.every((src) => src.startsWith('/')), `all Dossier images are local-only (got: ${JSON.stringify(dossierImgs)})`);
  await clickNth(page, '.right-wing .herbarium-zoom-btn', 0);
  assert.ok(await has(page, '.photo-lightbox-backdrop', 4_000), 'PhotoLightbox opens');
  await page.keyboard.press('[');
  assert.equal(await page.evaluate(() => !!document.querySelector('.land-panel')), false, '"[" is blocked while PhotoLightbox is open');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.photo-lightbox-backdrop'), { timeout: 4_000 });

  assert.ok((await horizontalOverflow(page)) <= 1, 'zero horizontal overflow across Stage 3 flows');
  assert.deepEqual(await pageErrorsOf(page), [], 'zero console/page errors across Stage 3 flows');
});

test('In-Wing Side-by-Side Plant Comparison: Picker -> Compare, Dossier -> Compare, guild switch, 1-click add/swap, and /fr/ i18n @real-data', async () => {
  const page = await openSuggestedPalette({ width: 1440, theme: 'light', hook: true });
  const initialCount = await page.evaluate(() => window.__ctTest.store.members.value.length);
  assert.ok(initialCount >= 4, `starter guild has >=4 species (got ${initialCount})`);

  // 1. Open Picker and click Compare on the first candidate row
  await clickNth(page, '.bar-btn-add', 0);
  assert.ok(await has(page, '.right-wing .picker-cmp-btn', 8_000), 'Picker renders Compare button on candidate rows');
  await clickNth(page, '.right-wing .picker-cmp-btn', 0);

  assert.ok(await has(page, '.right-wing .compare-body', 6_000), 'Compare view opens right inside the Right Wing');
  const cmpInfo = await page.evaluate(() => ({
    cards: document.querySelectorAll('.compare-card').length,
    options: document.querySelectorAll('#compare-target option').length,
    rows: document.querySelectorAll('.compare-table tbody tr').length,
    hasOverlap: !!document.querySelector('.compare-overlap'),
    hasSwap: !!document.querySelector('.compare-swap-btn'),
    hasAdd: !!document.querySelector('.compare-add-btn'),
    firstTarget: document.querySelector('#compare-target')?.value ?? '',
    secondTarget: document.querySelectorAll('#compare-target option')[1]?.value ?? '',
  }));
  assert.equal(cmpInfo.cards, 2, 'side-by-side Compare renders 2 plant cards');
  assert.equal(cmpInfo.options, initialCount, 'guild member selector lists all existing guild members');
  assert.ok(cmpInfo.rows >= 8, `Compare table renders verdict, climate pins, size, phenology, overlap, soil, jobs, maturity, toxicity (got ${cmpInfo.rows})`);
  assert.ok(cmpInfo.hasOverlap, 'Compare table renders bloom/fruit overlap summary');
  assert.ok(cmpInfo.hasSwap && cmpInfo.hasAdd, 'Compare view offers 1-click Swap and Add actions for non-member candidate');

  // 2. Switch compared guild member via select
  await page.select('#compare-target', cmpInfo.secondTarget);
  const switchedCard = await page.evaluate(() => document.querySelectorAll('.compare-card .compare-name-btn')[0]?.textContent ?? '');
  assert.ok(switchedCard.length > 0, 'switching #compare-target updates left comparison card');

  // 3. 1-click Add to palette keeps both plants
  await clickNth(page, '.compare-add-btn', 0);
  await page.waitForFunction((exp) => window.__ctTest.store.members.value.length === exp, { timeout: 4_000 }, initialCount + 1);
  assert.equal(await page.evaluate(() => !!document.querySelector('.compare-swap-btn')), false, 'after adding, Swap/Add buttons switch to In palette badge');

  // 4. Escape returns to Picker
  await page.keyboard.press('Escape');
  assert.ok(await has(page, '.right-wing #picker-search', 4_000), 'Escape from Compare returns to Picker');

  // 5. Pick next non-added candidate (row whose Add button has .btn-primary) and test 1-click Swap
  const openedSecond = await page.evaluate(() => {
    const row = [...document.querySelectorAll('.right-wing .picker-row-v7')]
      .find((r) => !!r.querySelector('.btn-primary') && !!r.querySelector('.picker-cmp-btn'));
    const cmpBtn = row?.querySelector('.picker-cmp-btn');
    if (cmpBtn) cmpBtn.click();
    return !!cmpBtn;
  });
  assert.ok(openedSecond, 'found second non-member candidate for 1-click swap');
  assert.ok(await has(page, '.right-wing .compare-swap-btn', 6_000), 'Compare opens with Swap button');
  const swapNames = await page.evaluate(() => ({
    outName: document.querySelectorAll('.compare-card .compare-name-btn')[0]?.textContent ?? '',
    inName: document.querySelectorAll('.compare-card .compare-name-btn')[1]?.textContent ?? '',
  }));
  await clickNth(page, '.compare-swap-btn', 0);
  await page.waitForFunction(
    (inName) => [...document.querySelectorAll('.plant-row .plant-open')].some((el) => (el.textContent ?? '').includes(inName)),
    { timeout: 4_000 },
    swapNames.inName,
  );
  assert.equal(await page.evaluate(() => window.__ctTest.store.members.value.length), initialCount + 1, '1-click Swap preserves guild size');
  assert.ok(await has(page, '.ns-toast .ns-toast-undo', 3_000), '1-click Swap shows undo toast');
  await page.waitForFunction(() => !document.querySelector('.right-wing.drawer'), { timeout: 3_000 });

  // 6. Dossier -> Compare -> Back to Specimen
  await clickNth(page, '.plant-row .plant-open', 0);
  assert.ok(await has(page, '.right-wing .drawer-cmp-btn', 6_000), 'Dossier header renders Compare button');
  await clickNth(page, '.right-wing .drawer-cmp-btn', 0);
  assert.ok(await has(page, '.right-wing .compare-body', 6_000), 'Dossier Compare opens Compare view in Right Wing');
  await clickNth(page, '.right-wing .drawer-back-btn', 0);
  assert.ok(await has(page, '.right-wing .unified-plate', 6_000), 'Back button returns cleanly to Dossier');

  // 6b. Climate swaps with Left Wing open: layout, Compare -> Specimen -> Back -> Compare -> Back -> Climate, and Swap Specimen -> Escape -> Climate
  await clickNth(page, '.place-pill', 0);
  await clickNth(page, '.studio-right .bar-btn:not(.bar-btn-add)', 0);
  assert.ok(await has(page, '.right-wing #swap-target', 6_000), 'Climate drawer opens with swap target selector');
  assert.ok(await has(page, '.right-wing .swap-card .swap-cmp-btn', 6_000), 'Climate renders stacked .swap-card with Compare button');
  const swapLayout = await page.evaluate(() => {
    const meta = document.querySelector('.right-wing .swap-card-meta');
    const targetVal = document.querySelector('#swap-target')?.value ?? '';
    return {
      bothOpen: document.querySelector('.studio-workbench')?.getAttribute('data-both-open'),
      metaWidth: meta ? Math.round(meta.getBoundingClientRect().width) : 0,
      targetVal,
    };
  });
  assert.equal(swapLayout.bothOpen, 'true', 'Both Left and Right wings are docked open at 1440px');
  assert.ok(swapLayout.metaWidth >= 260, `Swap card metadata has generous width with Left Wing open (got ${swapLayout.metaWidth}px)`);
  assert.ok((await horizontalOverflow(page)) <= 1, 'zero horizontal overflow with Left Wing + Climate swaps open');

  await clickNth(page, '.right-wing .swap-cmp-btn', 0);
  assert.ok(await has(page, '.right-wing .compare-body', 6_000), 'Climate swap Compare button opens in-wing CompareDrawer');
  const climateCmpState = await page.evaluate(() => ({
    backText: document.querySelector('.right-wing .drawer-back-btn')?.textContent ?? '',
    targetVal: document.querySelector('#compare-target')?.value ?? '',
  }));
  assert.ok(climateCmpState.backText.includes('Back to climate atlas'), `Compare from Climate shows Back to climate atlas (got "${climateCmpState.backText}")`);
  assert.equal(climateCmpState.targetVal, swapLayout.targetVal, 'Compare pre-selects the Climate swap target plant');

  await clickNth(page, '.right-wing .compare-name-btn', 1);
  assert.ok(await has(page, '.right-wing .unified-plate', 6_000), 'Clicking candidate name in Compare opens Specimen');
  await clickNth(page, '.right-wing .drawer-back-btn', 0);
  assert.ok(await has(page, '.right-wing .compare-body', 6_000), 'Back from Specimen returns to Compare');
  await clickNth(page, '.right-wing .drawer-back-btn', 0);
  assert.ok(await has(page, '.right-wing #swap-target', 6_000), 'Back from Compare returns to Climate');

  await clickNth(page, '.right-wing .swap-card-open', 0);
  assert.ok(await has(page, '.right-wing .unified-plate', 6_000), 'Clicking swap card identity opens Specimen');
  await page.evaluate(() => document.querySelector('.right-wing .drawer-back-btn')?.focus());
  await page.keyboard.press('Escape');
  assert.ok(await has(page, '.right-wing #swap-target', 6_000), 'Escape from Specimen opened via Climate returns to Climate');

  assert.ok((await horizontalOverflow(page)) <= 1, 'zero horizontal overflow in Compare view');
  assert.deepEqual(await pageErrorsOf(page), [], 'zero console/page errors in EN Compare flow');

  // 7. /fr/palette/ Compare i18n check (zero English leaks) & zero empty <th> headers
  const frPage = await openSuggestedPalette({ path: '/fr/palette/', width: 1440, theme: 'light' });
  await clickNth(frPage, '.bar-btn-add', 0);
  assert.ok(await has(frPage, '.right-wing .picker-cmp-btn', 8_000), 'FR Picker renders Compare button');
  await clickNth(frPage, '.right-wing .picker-cmp-btn', 0);
  assert.ok(await has(frPage, '.right-wing .compare-body', 6_000), 'FR Compare view opens');
  const frCheck = await frPage.evaluate(() => ({
    text: document.querySelector('.right-wing')?.innerText ?? '',
    emptyHeaders: [...document.querySelectorAll('.compare-table th')].filter((th) => !th.textContent?.trim()).length,
  }));
  assert.equal(frCheck.emptyHeaders, 0, 'Compare table has zero empty <th> headers (axe empty-table-header)');
  for (const enLeak of ['Compare Plants', 'In guild', 'Candidate', 'Climate pins', 'Soil fit', 'Add to palette']) {
    assert.ok(!frCheck.text.includes(enLeak), `FR Compare must not leak "${enLeak}"`);
  }
  assert.deepEqual(await pageErrorsOf(frPage), [], 'zero console/page errors in FR Compare flow');

  // 8. Mobile 390px Compare view (long German strings) has zero horizontal overflow inside .compare-body
  const mobDePage = await openSuggestedPalette({ path: '/de/palette/', width: 390, theme: 'light' });
  await clickNth(mobDePage, '.mobile-fab', 0);
  assert.ok(await has(mobDePage, '.right-wing .picker-cmp-btn', 8_000), 'Mobile DE Picker renders Compare button');
  await clickNth(mobDePage, '.right-wing .picker-cmp-btn', 0);
  assert.ok(await has(mobDePage, '.right-wing .compare-body', 6_000), 'Mobile DE Compare view opens');
  const mobOverflow = await mobDePage.evaluate(() => {
    const body = document.querySelector('.compare-body');
    return body ? body.scrollWidth - body.clientWidth : 999;
  });
  assert.ok(mobOverflow <= 1, `Mobile DE Compare .compare-body has zero horizontal overflow (got ${mobOverflow}px)`);
  assert.ok((await horizontalOverflow(mobDePage)) <= 1, 'Mobile DE Compare page has zero horizontal overflow');
  assert.deepEqual(await pageErrorsOf(mobDePage), [], 'zero console/page errors in Mobile DE Compare flow');
});
