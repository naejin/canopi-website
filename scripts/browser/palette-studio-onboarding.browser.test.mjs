// North Star Plant Palette browser tests — Arrival (Screen 0).
import test from 'node:test';
import assert from 'node:assert/strict';
import { has, useHarness } from './helpers.mjs';
import { clickNth, closeDrawerWithEscape, horizontalOverflow, openArrival, openSuggestedPalette, pageErrorsOf, PFAF_PATTERN, RAW_TECH_PATTERN } from './studio-helpers.mjs';

useHarness();

test('P1: SQLite-WASM + climate tiles load ready on Arrival, Header.astro intact, 6 presets, Land Brief, 2050s Shift Line, and Starter Preview @real-data', async () => {
  const page = await openArrival({ width: 1280, theme: 'light' });

  const info = await page.evaluate(() => {
    const hdr = document.querySelector('header.site-header, body > header');
    return {
      hasHeader: !!hdr,
      headerDisplay: hdr ? getComputedStyle(hdr).display : '',
      studioActive: document.body.dataset.studioActive ?? '',
      hasStudioBar: !!document.querySelector('.studio-bar'),
      presets: document.querySelectorAll('.sample-strip .sample-chip').length,
      starterMinis: document.querySelectorAll('.starter-mini').length,
      hasShiftLine: !!document.querySelector('.arrival-shift-line'),
      text: document.querySelector('main')?.innerText ?? '',
    };
  });

  assert.ok(info.hasHeader && info.headerDisplay !== 'none', `site Header.astro is visible on Arrival (display=${info.headerDisplay})`);
  assert.equal(info.studioActive, '', 'body[data-studio-active] is unset on Arrival');
  assert.equal(info.hasStudioBar, false, 'studio bar stays hidden on Arrival');
  assert.ok(info.presets >= 6, `at least 6 global presets render (got ${info.presets})`);
  assert.equal(info.starterMinis, 8, `photo-rich 8-plant multi-layer starter preview renders (got ${info.starterMinis})`);
  assert.ok(info.hasShiftLine, '2050s SSP2-4.5 Shift Line renders on Arrival');
  assert.ok(!PFAF_PATTERN.test(info.text), 'zero PFAF mentions on Arrival');
  assert.ok(!RAW_TECH_PATTERN.test(info.text), 'zero raw technical jargon on Arrival');
  assert.ok((await horizontalOverflow(page)) <= 1, 'zero horizontal overflow on Arrival');
  assert.deepEqual(await pageErrorsOf(page), [], 'zero console/page errors on Arrival');
});

test('Arrival: switching site preset updates Land Brief and launches populated Studio @real-data', async () => {
  const page = await openArrival({ width: 1280, theme: 'light' });

  // Switch from preset 0 (Montpellier) to preset 1 (Lyon)
  await page.evaluate(() => {
    const pills = document.querySelectorAll('.sample-strip .sample-chip');
    if (pills[1]) pills[1].click();
  });
  await page.waitForFunction(() => /Lyon/i.test(document.querySelector('.arrival-wrap')?.innerText ?? ''), { timeout: 15_000 });
  assert.ok(await has(page, '.arrival-card .btn-primary:not([disabled])', 15_000), 'starter CTA ready for Lyon');

  // Launch studio
  await page.locator('.arrival-card .btn-primary').click();
  assert.ok(await has(page, '.studio-shell .plant-row', 15_000), 'Studio opens with Lyon starter plants');
  const studioInfo = await page.evaluate(() => {
    const hdr = document.querySelector('header.site-header, body > header');
    const bar = document.querySelector('.studio-bar');
    return {
      text: document.querySelector('main')?.innerText ?? '',
      studioActive: document.body.dataset.studioActive ?? '',
      headerDisplay: hdr ? getComputedStyle(hdr).display : '',
      barHeight: bar ? Math.round(bar.getBoundingClientRect().height) : 0,
    };
  });
  assert.match(studioInfo.text, /Lyon/i, 'Studio bar / Land Panel shows selected place Lyon');
  assert.equal(studioInfo.studioActive, 'true', 'body[data-studio-active="true"] set in Studio');
  assert.equal(studioInfo.headerDisplay, 'none', 'site Header.astro hidden in Studio view');
  assert.ok(studioInfo.barHeight >= 44 && studioInfo.barHeight <= 64, `unified Studio Top Bar ~52px (got ${studioInfo.barHeight}px)`);
  assert.ok((await horizontalOverflow(page)) <= 1, 'zero horizontal overflow after launch');
  assert.deepEqual(await pageErrorsOf(page), [], 'zero console/page errors after launch');

  // Navigating away from Studio via Canopi leaf site menu restores site Header.astro
  await page.click('.studio-brand-btn');
  await page.waitForSelector('.studio-site-menu .studio-site-home', { timeout: 4_000 });
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 10_000 }),
    page.click('.studio-site-menu .studio-site-home'),
  ]);
  const homeInfo = await page.evaluate(() => {
    const hdr = document.querySelector('header.site-header, body > header');
    return {
      path: window.location.pathname,
      studioActive: document.body.dataset.studioActive ?? '',
      headerDisplay: hdr ? getComputedStyle(hdr).display : '',
    };
  });
  assert.equal(homeInfo.path, '/', 'Canopi leaf Home link navigates to /');
  assert.equal(homeInfo.studioActive, '', 'body[data-studio-active] unset on other pages');
  assert.ok(homeInfo.headerDisplay && homeInfo.headerDisplay !== 'none', `site Header.astro restored on / (display=${homeInfo.headerDisplay})`);
});

test('Arrival: Dark theme renders with zero overflow and zero console errors @real-data', async () => {
  const page = await openArrival({ width: 1280, theme: 'dark' });
  const theme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  assert.equal(theme, 'dark', 'dark theme active on Arrival');
  assert.ok((await horizontalOverflow(page)) <= 1, 'zero horizontal overflow on Dark Arrival');
  assert.deepEqual(await pageErrorsOf(page), [], 'zero console/page errors on Dark Arrival');
});

test('By job Lenses & 200-Species Scale: Job Strip live filter, All jobs 6-row preview + collapse, focused sub-filters + Show 40 more, and Compact/Detailed toggle @real-data', async () => {
  const page = await openSuggestedPalette({ width: 1440, theme: 'light', hook: true });

  // 1. Starter palette (< 10 species): density toggle hidden, Detailed rows by default
  const starterState = await page.evaluate(() => ({
    hasDensityToggle: !!document.querySelector('.density-seg'),
    compactRows: document.querySelectorAll('.plant-row[data-compact="true"]').length,
    detailedRows: document.querySelectorAll('.plant-row[data-compact="false"]').length,
    jobGroups: document.querySelectorAll('.job-group').length,
  }));
  assert.equal(starterState.hasDensityToggle, false, 'density toggle stays hidden under 10 species');
  assert.equal(starterState.compactRows, 0, 'starter palette defaults to Detailed rows');
  assert.ok(starterState.detailedRows >= 8, 'starter palette shows true ecological membership rows');
  assert.equal(starterState.jobGroups, 6, 'All jobs shows all 6 job sections');

  // 2. Job Strip live filter: click first job card -> focused view; click again -> All jobs
  await clickNth(page, '.job-cell-btn', 0);
  assert.ok(await has(page, '.job-focus-head', 4_000), 'clicking a Job Strip card enters focused single-job view');
  const focusedStarter = await page.evaluate(() => ({
    pressed: document.querySelectorAll('.job-cell-btn')[0]?.getAttribute('aria-pressed'),
    activeCells: document.querySelectorAll('.job-cell[data-active="true"]').length,
    groups: document.querySelectorAll('.job-group').length,
    subchips: document.querySelectorAll('.job-subchip').length,
  }));
  assert.equal(focusedStarter.pressed, 'true', 'active Job Strip card has aria-pressed="true"');
  assert.equal(focusedStarter.activeCells, 1, 'exactly one Job Strip card marked data-active="true"');
  assert.equal(focusedStarter.groups, 1, 'focused view renders only the selected job section');
  assert.ok(focusedStarter.subchips >= 3, 'focused view renders role sub-filter chips');

  // Click same Job Strip card again -> returns to All jobs
  await clickNth(page, '.job-cell-btn', 0);
  await page.waitForFunction(() => document.querySelectorAll('.job-group').length === 6, { timeout: 4_000 });
  assert.equal(
    await page.evaluate(() => document.querySelectorAll('.job-cell-btn')[0]?.getAttribute('aria-pressed')),
    'false',
    'clicking active Job Strip card again returns to All jobs',
  );

  // 3. Clicking a Job Strip card from Sun x Succession switches to By job focused on that job
  await clickNth(page, '.board-bar .seg button', 1);
  assert.ok(await has(page, '.matrix-grid', 4_000), 'switched to Sun x Succession');
  await clickNth(page, '.job-cell-btn', 1);
  assert.ok(await has(page, '.job-focus-head', 4_000), 'clicking Job Strip from Matrix switches to By job focused on that job');
  assert.equal(
    await page.evaluate(() => document.querySelector('.job-group-focused')?.getAttribute('data-job')),
    'feeds_soil',
    'focused job matches clicked Job Strip card (feeds_soil)',
  );

  // Return to All jobs via <- All jobs button
  await clickNth(page, '.job-back-btn', 0);
  await page.waitForFunction(() => document.querySelectorAll('.job-group').length === 6, { timeout: 4_000 });

  // 4. Gap / no-backup card inline + Add button opens Picker for that job without nesting buttons
  const hasGapAdd = await page.evaluate(() => {
    const addBtn = document.querySelector('.job-cell-add');
    if (!addBtn) return { present: false, nested: false };
    return { present: true, nested: !!addBtn.parentElement?.closest('button') };
  });
  if (hasGapAdd.present) {
    assert.equal(hasGapAdd.nested, false, '.job-cell-add is a sibling button, never nested inside another button');
    await clickNth(page, '.job-cell-add', 0);
    assert.ok(await has(page, '.right-wing #picker-search', 6_000), 'inline + Add on gap/no-backup Job Strip card opens Picker');
    await closeDrawerWithEscape(page);
  }

  // 4b. 10-19 species threshold: toggle shown & defaults to Detailed; shrinking < 10 exits Compact cleanly
  await page.evaluate(async () => {
    const st = window.__ctTest.store;
    await st.loadAllPools();
    st.members.value = st.allCatalog.value.slice(0, 12).map((t) => t.id);
  });
  await page.waitForFunction(() => !!document.querySelector('.density-seg'), { timeout: 6_000 });
  const midThreshold = await page.evaluate(() => ({
    compact: document.querySelectorAll('.plant-row[data-compact="true"]').length,
    detailed: document.querySelectorAll('.plant-row[data-compact="false"]').length,
    detailedPressed: document.querySelectorAll('.density-seg button')[1]?.getAttribute('aria-pressed'),
  }));
  assert.equal(midThreshold.compact, 0, '12 species (10-19 range) defaults to Detailed rows');
  assert.ok(midThreshold.detailed > 0, '12 species renders Detailed rows');
  assert.equal(midThreshold.detailedPressed, 'true', 'Detailed button is aria-pressed="true" at 12 species');
  await clickNth(page, '.density-seg button', 0); // Switch to Compact
  await page.waitForFunction(() => document.querySelectorAll('.plant-row[data-compact="true"]').length > 0, { timeout: 4_000 });
  // Shrink palette below 10 species -> toggle hides and rows return to Detailed (never trapped in Compact)
  await page.evaluate(() => {
    const st = window.__ctTest.store;
    st.members.value = st.members.value.slice(0, 8);
  });
  await page.waitForFunction(() => !document.querySelector('.density-seg'), { timeout: 4_000 });
  const shrunkState = await page.evaluate(() => ({
    compact: document.querySelectorAll('.plant-row[data-compact="true"]').length,
    detailed: document.querySelectorAll('.plant-row[data-compact="false"]').length,
  }));
  assert.equal(shrunkState.compact, 0, 'shrinking below 10 species exits Compact mode so user is never trapped');
  assert.ok(shrunkState.detailed > 0, 'shrinking below 10 species restores Detailed rows');

  // 5. Load 200 real species from SQLite catalog and verify scale behavior
  const loadedCount = await page.evaluate(async () => {
    const st = window.__ctTest.store;
    const ids = st.allCatalog.value.slice(0, 200).map((t) => t.id);
    st.members.value = ids;
    return ids.length;
  });
  assert.equal(loadedCount, 200, 'loaded 200 real species into the palette');
  await page.waitForFunction(
    () => document.querySelectorAll('.plant-row[data-compact="true"]').length > 0 && document.querySelectorAll('.job-view-all-btn').length > 0,
    { timeout: 10_000 },
  );

  const scaleAllJobs = await page.evaluate(() => {
    const groups = [...document.querySelectorAll('.job-group')];
    const perGroupCounts = groups.map((g) => g.querySelectorAll('.plant-row').length);
    return {
      groupCount: groups.length,
      totalRows: document.querySelectorAll('.plant-row').length,
      maxPerGroup: Math.max(...perGroupCounts),
      compactRows: document.querySelectorAll('.plant-row[data-compact="true"]').length,
      viewAllBtns: document.querySelectorAll('.job-view-all-btn').length,
      hasDensityToggle: !!document.querySelector('.density-seg'),
      compactPressed: document.querySelectorAll('.density-seg button')[0]?.getAttribute('aria-pressed'),
    };
  });
  assert.equal(scaleAllJobs.groupCount, 6, '200-species All jobs shows all 6 collapsible job sections');
  assert.ok(scaleAllJobs.maxPerGroup <= 6, `each job preview capped at 6 rows (got max ${scaleAllJobs.maxPerGroup})`);
  assert.ok(scaleAllJobs.totalRows <= 36, `total rendered rows capped at <= 36 at 200 species (got ${scaleAllJobs.totalRows})`);
  assert.equal(scaleAllJobs.compactRows, scaleAllJobs.totalRows, 'auto-defaults to Compact Ledger rows at >= 20 species');
  assert.ok(scaleAllJobs.viewAllBtns >= 4, `View all N -> buttons shown for >6-species jobs (got ${scaleAllJobs.viewAllBtns})`);
  assert.equal(scaleAllJobs.hasDensityToggle, true, 'Compact / Detailed toggle shown at >= 10 species');
  assert.equal(scaleAllJobs.compactPressed, 'true', 'Compact button is aria-pressed="true" by default at 200 species');

  // 6. Collapsible job section toggle (and no dangling aria-controls when collapsed)
  await clickNth(page, '.job-group-toggle', 0);
  const collapsedCheck = await page.evaluate(() => {
    const btn = document.querySelectorAll('.job-group-toggle')[0];
    return {
      expanded: btn?.getAttribute('aria-expanded'),
      controls: btn?.getAttribute('aria-controls'),
      bodyExists: !!document.querySelector('#job-body-feeds_you'),
    };
  });
  assert.equal(collapsedCheck.expanded, 'false', 'clicking section header collapses job section');
  assert.equal(collapsedCheck.controls, null, 'collapsed section omits aria-controls rather than leaving a dangling IDREF');
  assert.equal(collapsedCheck.bodyExists, false, 'collapsed job section hides its body');
  await clickNth(page, '.job-group-toggle', 0);
  assert.equal(
    await page.evaluate(() => document.querySelectorAll('.job-group-toggle')[0]?.getAttribute('aria-expanded')),
    'true',
    'clicking section header again expands job section',
  );

  // 7. Search in "Filter your palette..." lifts the 6-row preview cap
  const filterInp = await page.waitForSelector('#palette-filter', { timeout: 4_000 });
  await filterInp.type('a');
  await page.waitForFunction(
    () => [...document.querySelectorAll('.job-group')].some((g) => g.querySelectorAll('.plant-row').length > 6),
    { timeout: 6_000 },
  );
  // Clear search -> 6-row cap restored
  await page.evaluate(() => {
    const inp = document.getElementById('palette-filter');
    if (inp) {
      inp.value = '';
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await page.waitForFunction(
    () => [...document.querySelectorAll('.job-group')].every((g) => g.querySelectorAll('.plant-row').length <= 6),
    { timeout: 6_000 },
  );

  // 8. Click View all N -> on Feeds you: focused view, Multi-role / Food only sub-filters, Show 40 more batching
  await clickNth(page, '#job-feeds_you .job-view-all-btn', 0);
  assert.ok(await has(page, '.job-focus-head', 4_000), 'View all N -> activates focused job view');
  const focused200 = await page.evaluate(() => ({
    job: document.querySelector('.job-group-focused')?.getAttribute('data-job'),
    rows: document.querySelectorAll('.plant-row').length,
    hasMultiRole: !!document.querySelector('.job-subchip[data-subfilter="multi_role"]'),
    hasFoodOnly: !!document.querySelector('.job-subchip[data-subfilter="food_only"]'),
    hasLoadMore: !!document.querySelector('.job-load-more-btn'),
  }));
  assert.equal(focused200.job, 'feeds_you', 'focused on feeds_you');
  assert.equal(focused200.rows, 40, `initial batch renders 40 rows (got ${focused200.rows})`);
  assert.equal(focused200.hasMultiRole, true, 'Feeds you offers Multi-role sub-filter chip');
  assert.equal(focused200.hasFoodOnly, true, 'Feeds you offers Food only sub-filter chip');
  assert.equal(focused200.hasLoadMore, true, 'Show 40 more progressive batching button renders');

  // Click Show 40 more -> visible rows increase past 40
  await clickNth(page, '.job-load-more-btn', 0);
  await page.waitForFunction(() => document.querySelectorAll('.plant-row').length > 40, { timeout: 4_000 });
  const afterLoadMore = await page.evaluate(() => document.querySelectorAll('.plant-row').length);
  assert.ok(afterLoadMore > 40 && afterLoadMore <= 80, `Show 40 more loads next batch (got ${afterLoadMore})`);

  // Click Food only sub-filter chip -> filters and updates aria-pressed
  await clickNth(page, '.job-subchip[data-subfilter="food_only"]', 0);
  assert.equal(
    await page.evaluate(() => document.querySelector('.job-subchip[data-subfilter="food_only"]')?.getAttribute('aria-pressed')),
    'true',
    'Food only sub-filter chip activates',
  );

  // Switch to a non-food job (helpers) via Job Strip -> Also edible / Support only chips render
  await clickNth(page, '.job-cell[data-job="helpers"] .job-cell-btn', 0);
  await page.waitForFunction(
    () => document.querySelector('.job-group-focused')?.getAttribute('data-job') === 'helpers',
    { timeout: 4_000 },
  );
  const nonFoodChips = await page.evaluate(() => ({
    hasAlsoEdible: !!document.querySelector('.job-subchip[data-subfilter="also_edible"]'),
    hasSupportOnly: !!document.querySelector('.job-subchip[data-subfilter="support_only"]'),
  }));
  assert.equal(nonFoodChips.hasAlsoEdible, true, 'non-food job offers Also edible sub-filter chip');
  assert.equal(nonFoodChips.hasSupportOnly, true, 'non-food job offers Support only sub-filter chip');

  // 9. Compact / Detailed density toggle switches row mode live
  await clickNth(page, '.density-seg button', 1); // Detailed
  await page.waitForFunction(() => document.querySelectorAll('.plant-row[data-compact="false"]').length > 0, { timeout: 4_000 });
  assert.equal(
    await page.evaluate(() => document.querySelectorAll('.plant-row[data-compact="true"]').length),
    0,
    'Detailed toggle switches all rows to data-compact="false"',
  );
  await clickNth(page, '.density-seg button', 0); // Back to Compact
  await page.waitForFunction(() => document.querySelectorAll('.plant-row[data-compact="true"]').length > 0, { timeout: 4_000 });

  assert.ok((await horizontalOverflow(page)) <= 1, 'zero horizontal overflow at 200-species scale');

  // 10. Mobile 390px compact ledger legibility: plant names never crushed below 80px and zero overflow
  await page.setViewport({ width: 390, height: 844 });
  const mobileCompact = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.plant-row[data-compact="true"]')].slice(0, 10);
    return {
      rowCount: rows.length,
      minNameWidth: Math.min(...rows.map((r) => Math.round(r.querySelector('.plant-name')?.getBoundingClientRect().width ?? 0))),
      anyClipped: rows.some((r) => {
        const main = r.querySelector('.plant-main');
        return (main?.scrollWidth ?? 0) > (main?.clientWidth ?? 0) + 2;
      }),
    };
  });
  assert.ok(mobileCompact.rowCount > 0, 'mobile viewport renders compact rows at 200 species');
  assert.ok(mobileCompact.minNameWidth >= 80, `mobile compact plant names remain legible >= 80px (got min ${mobileCompact.minNameWidth}px)`);
  assert.equal(mobileCompact.anyClipped, false, 'mobile compact rows do not clip right-hand badges');
  assert.ok((await horizontalOverflow(page)) <= 1, 'zero horizontal overflow on mobile 390px at 200-species scale');
  assert.deepEqual(await pageErrorsOf(page), [], 'zero console/page errors across 200-species Job Lenses flow');
});

test('Arrival UX polish & OpenFreeMap MapPickerDialog on Arrival and Studio @real-data', async () => {
  const page = await openArrival({ width: 1440, theme: 'light' });
  await has(page, '.arrival-card-head-cta .btn-primary:not([disabled])', 15_000);

  // 1. Arrival starts with EXAMPLE SITE badge and primary CTA above the fold
  const arrivalInit = await page.evaluate(() => {
    const badge = document.querySelector('.arrival-badge');
    const cta = document.querySelector('.arrival-card-head-cta .btn-primary');
    const ctaRect = cta?.getBoundingClientRect();
    return {
      isExample: badge?.classList.contains('arrival-badge-example') ?? false,
      ctaBottom: ctaRect ? Math.round(ctaRect.bottom) : 9999,
      ctaText: cta?.textContent?.trim() ?? '',
    };
  });
  assert.equal(arrivalInit.isExample, true, 'Arrival shows EXAMPLE SITE badge before user picks their own site');
  assert.ok(arrivalInit.ctaBottom <= 900, `Primary CTA is above the fold on 1440x900 (bottom=${arrivalInit.ctaBottom}px)`);
  assert.ok((await horizontalOverflow(page)) <= 1, 'zero horizontal overflow on Arrival');

  const openMapDialog = async (scope) => {
    await page.evaluate((sel) => {
      [...document.querySelectorAll(`${sel} button`)].find((b) => /Pick on a map/i.test(b.textContent ?? ''))?.click();
    }, scope);
    await page.waitForFunction(() => document.querySelector('dialog.map-picker-dialog')?.hasAttribute('open'), { timeout: 6_000 });
  };

  // 2. Open MapPickerDialog on Arrival and use coordinate fallback -> switches to YOUR LAND
  await openMapDialog('.place-bar');

  // Reveal coordinate fallback form if not already visible, enter Lyon coordinates, and submit
  await page.evaluate(() => {
    const form = document.querySelector('.map-picker-coords');
    if (!form) {
      const toggle = [...document.querySelectorAll('.map-picker-head-actions button')].find((b) => /Enter coordinates/i.test(b.textContent ?? ''));
      toggle?.click();
    }
  });
  await has(page, '.map-picker-coords input[type="number"]', 4_000);
  await page.evaluate(() => {
    const inputs = [...document.querySelectorAll('.map-picker-coords input[type="number"]')];
    const setVal = (el, val) => {
      el.value = val;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    if (inputs[0]) setVal(inputs[0], '45.76');
    if (inputs[1]) setVal(inputs[1], '4.84');
    document.querySelector('.map-picker-coords button[type="submit"]')?.click();
  });
  await page.waitForFunction(() => !document.querySelector('dialog.map-picker-dialog')?.hasAttribute('open'), { timeout: 6_000 });
  await has(page, '.arrival-badge-yours', 8_000);

  // 3. Enter Studio and open MapPickerDialog from Your Land -> Change place
  await clickNth(page, '.arrival-card-head-cta .btn-primary', 0);
  await has(page, '.studio-shell', 15_000);
  await page.evaluate(() => {
    const landBtn = [...document.querySelectorAll('button')].find((b) => /Your land|Change place/i.test(b.textContent ?? ''));
    landBtn?.click();
  });
  await page.waitForFunction(
    () => [...document.querySelectorAll('button')].some((b) => /Change place/i.test(b.textContent ?? '')),
    { timeout: 6_000 },
  );
  await page.evaluate(() => {
    const chg = [...document.querySelectorAll('button')].find((b) => /Change place/i.test(b.textContent ?? ''));
    chg?.click();
  });
  await has(page, '.land-change-box', 6_000);
  await openMapDialog('.land-change-box');
  await clickNth(page, '.map-picker-close', 0);
  await page.waitForFunction(() => !document.querySelector('dialog.map-picker-dialog')?.hasAttribute('open'), { timeout: 4_000 });

  assert.ok((await horizontalOverflow(page)) <= 1, 'zero horizontal overflow in Studio after closing MapPickerDialog');
  assert.deepEqual(await pageErrorsOf(page), [], 'zero console/page errors across Arrival & Studio MapPickerDialog flow');
});
