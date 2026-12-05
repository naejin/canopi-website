// North Star Plant Palette browser tests — Climate & Guild Atlas (Why?), Scenarios, Swaps & Calendar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { has, useHarness } from './helpers.mjs';
import { clickNth, closeDrawerWithEscape, horizontalOverflow, openSuggestedPalette, pageErrorsOf, PFAF_PATTERN, RAW_TECH_PATTERN } from './studio-helpers.mjs';

async function setNativeInput(page, id, value) {
  await page.evaluate((elId, nextVal) => {
    const el = document.getElementById(elId);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, nextVal);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, id, value);
}

useHarness();

test('Climate & Guild Atlas (Why?): Shift Passport, Walter-Lieth SVG, Water Tank, and 10-Scenario Matrix @real-data', async () => {
  const page = await openSuggestedPalette({ width: 1280, theme: 'light' });

  // Open Atlas Right Wing via Climate button
  await clickNth(page, '.studio-right .bar-btn:not(.bar-btn-add)', 0);
  assert.ok(await has(page, '.right-wing.drawer[role="complementary"]', 8_000), 'Climate & Guild Atlas desktop wing opens');

  const atlasInfo = await page.evaluate(() => {
    const wl = document.querySelector('.drawer .wl-svg');
    const rainRects = wl ? [...wl.querySelectorAll('rect[fill="var(--climate-rain)"]')] : [];
    const minRectY = rainRects.length ? Math.min(...rainRects.map((r) => Number(r.getAttribute('y') ?? 999))) : -1;
    const allHaveStroke = rainRects.length > 0 && rainRects.every((r) => r.getAttribute('stroke') === 'var(--climate-rain)');
    const usesGreen = wl ? [...wl.querySelectorAll('[fill]')].some((el) => (el.getAttribute('fill') ?? '').includes('--pal-ok')) : false;
    return {
      hasShiftPassport: !!document.querySelector('.drawer .shift-passport'),
      hasWlSvg: !!wl,
      minRectY,
      allHaveStroke,
      usesGreen,
      scenarioRows: document.querySelectorAll('.drawer .scen-row').length,
      text: document.querySelector('.drawer')?.innerText ?? '',
    };
  });
  assert.ok(atlasInfo.hasShiftPassport, 'Shift Passport renders inside Atlas');
  assert.ok(atlasInfo.hasWlSvg, 'Walter-Lieth SVG renders inside Atlas');
  assert.ok(atlasInfo.minRectY > 28, `Walter-Lieth rain bars stay strictly inside top frame (min y=${atlasInfo.minRectY})`);
  assert.ok(atlasInfo.allHaveStroke, 'Walter-Lieth rain bars have 1px --climate-rain stroke for WCAG 1.4.11 contrast');
  assert.equal(atlasInfo.usesGreen, false, 'Walter-Lieth rain never uses plant-green --pal-ok');
  assert.equal(atlasInfo.scenarioRows, 10, '10-scenario SSP + what-if matrix renders all 10 scenarios');
  assert.ok(!PFAF_PATTERN.test(atlasInfo.text), 'zero PFAF in Atlas');
  assert.ok(!RAW_TECH_PATTERN.test(atlasInfo.text), 'zero raw jargon in Atlas');

  // Select a future 2050s scenario from the 10-scenario matrix
  await clickNth(page, '.drawer .scen-row', 1);
  const activeScenario = await page.evaluate(() => document.querySelector('.scenario-select')?.value ?? '');
  assert.notEqual(activeScenario, 'today', 'clicking a scenario row updates the active studio horizon');

  // Close Atlas via Escape
  await closeDrawerWithEscape(page);
  assert.ok((await horizontalOverflow(page)) <= 1, 'zero horizontal overflow after Atlas scenario switch');
  assert.deepEqual(await pageErrorsOf(page), [], 'zero console/page errors in Atlas');
});

test('Atlas Like-for-like Swaps and site-scoped Bloom & Fruit Calendar @real-data', async () => {
  const page = await openSuggestedPalette({ width: 1280, theme: 'light' });

  // Open Atlas -> check Like-for-like Swaps section
  await clickNth(page, '.studio-right .bar-btn:not(.bar-btn-add)', 0);
  assert.ok(await has(page, '.right-wing.drawer[role="complementary"]', 8_000), 'Atlas desktop wing opens');
  const swapsInfo = await page.evaluate(() => ({
    text: document.querySelector('.drawer')?.innerText ?? '',
    swapRows: document.querySelectorAll('.drawer .swap-card').length,
  }));
  assert.match(swapsInfo.text, /Like-for-like/i, 'Atlas renders Like-for-like Swaps intro');
  assert.ok(swapsInfo.swapRows >= 1, `Atlas renders at least 1 swap candidate (got ${swapsInfo.swapRows})`);
  assert.ok(!PFAF_PATTERN.test(swapsInfo.text), 'zero PFAF in Swaps');
  await closeDrawerWithEscape(page);

  // Verify A1 Bloom & Fruit Calendar semantic table, ribbons, glyphs, Season Summary, and A1b Mini-Year Ribbon
  assert.ok(await has(page, '.year-table', 6_000), 'site-scoped Bloom & Fruit calendar renders');
  const calInfo = await page.evaluate(() => ({
    monthHeaders: document.querySelectorAll('.year-table thead th[scope="col"]').length,
    colCount: document.querySelectorAll('.year-table colgroup col').length,
    summaryRow: !!document.querySelector('.year-table tbody tr.yr-summary-row'),
    thisMonthTag: document.querySelector('.year-table thead th[aria-current="date"] .yr-now-tag')?.textContent?.trim() ?? '',
    yrCells: document.querySelectorAll('.year-table .yr-cell').length,
    ribbons: document.querySelectorAll('.year-table .yr-ribbon').length,
    glyphs: document.querySelectorAll('.year-card svg.glyph').length,
    miniRibbons: document.querySelectorAll('.plant-row .mini-year .mini-ribbon').length,
    oldMiniDots: document.querySelectorAll('.plant-row .mini-dot').length,
  }));
  assert.equal(calInfo.monthHeaders, 13, `calendar table shows species th + 12 month th (got ${calInfo.monthHeaders})`);
  assert.equal(calInfo.colCount, 13, 'calendar colgroup pins 13 fixed columns');
  assert.ok(calInfo.summaryRow, 'Season summary row renders in calendar');
  assert.ok(calInfo.thisMonthTag.length > 0, '"This month" tag renders in current month column header');
  assert.ok(calInfo.yrCells > 0, 'calendar month cells render');
  assert.ok(calInfo.ribbons > 0, 'seamless seasonal ribbons render');
  assert.ok(calInfo.glyphs >= 3, `shared botanical <Glyph> SVGs render in calendar legend and peaks (got ${calInfo.glyphs})`);
  assert.ok(calInfo.miniRibbons > 0, 'A1b mini-year seasonal ribbons render on plant rows');
  assert.equal(calInfo.oldMiniDots, 0, 'legacy raw mini-dot circles are removed');
  assert.deepEqual(await pageErrorsOf(page), [], 'zero console/page errors across Swaps + Calendar');
});

test('Live regressions: Studio Top Bar site/overflow menu stacking, anchored overflow menu, and live Guild Pulse tuning @real-data', async () => {
  const page = await openSuggestedPalette({ width: 1440, theme: 'light' });

  // 1. Site header is hidden in studio view; Canopi leaf site menu sits cleanly above studio workbench
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  const headerHidden = await page.evaluate(() => {
    const hdr = document.querySelector('header.site-header, body > header');
    return document.body.dataset.studioActive === 'true' && (!hdr || getComputedStyle(hdr).display === 'none');
  });
  assert.ok(headerHidden, 'site navbar hidden while unified Studio Top Bar is active');
  await page.click('.studio-brand-btn');
  await page.waitForSelector('.studio-site-menu[role="menu"]', { timeout: 4_000 });
  const siteMenuAboveBoard = await page.evaluate(() => {
    const menu = document.querySelector('.studio-site-menu');
    if (!menu) return { ok: false, reason: 'missing menu' };
    const mr = menu.getBoundingClientRect();
    const hit = document.elementFromPoint(mr.left + mr.width / 2, mr.top + mr.height / 2);
    return { ok: !!hit?.closest('.studio-site-menu'), hitClass: hit?.className ?? '' };
  });
  assert.ok(siteMenuAboveBoard.ok, `Canopi leaf site menu must sit above studio board (hit: ${siteMenuAboveBoard.hitClass})`);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.studio-site-menu'), { timeout: 4_000 });

  // 2. Overflow menu (...) is anchored directly beneath its trigger button (not pinned to window right edge)
  await page.click('.more-menu-wrap button');
  assert.ok(await has(page, '.more-menu[role="menu"]', 4_000), 'overflow menu opens');
  const menuAnchor = await page.evaluate(() => {
    const btn = document.querySelector('.more-menu-wrap button').getBoundingClientRect();
    const menu = document.querySelector('.more-menu').getBoundingClientRect();
    return {
      rightDiff: Math.abs(menu.right - btn.right),
      belowTrigger: menu.top >= btn.bottom - 1 && menu.top <= btn.bottom + 16,
      position: getComputedStyle(document.querySelector('.more-menu')).position,
    };
  });
  assert.equal(menuAnchor.position, 'absolute', 'overflow menu uses position: absolute inside .more-menu-wrap');
  assert.ok(menuAnchor.rightDiff <= 16, `overflow menu right edge aligns with trigger (diff ${menuAnchor.rightDiff}px)`);
  assert.ok(menuAnchor.belowTrigger, 'overflow menu opens directly beneath trigger button');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.more-menu'), { timeout: 4_000 });
  assert.ok(await page.evaluate(() => !document.querySelector('.more-menu')), 'Escape closes overflow menu');

  // 3. Tune site controls update Guild Pulse headline live (freeze, pH, dry spell)
  await clickNth(page, '.place-pill', 0);
  await page.waitForSelector('.land-panel[role="complementary"]', { timeout: 4_000 });
  await clickNth(page, '.land-panel .tune-details summary', 0);
  await clickNth(page, '.land-panel .tune-details summary', 1);
  await page.waitForSelector('#ph-input', { timeout: 4_000 });
  const parseFits = async () => page.evaluate(() => {
    const txt = document.querySelector('.pulse-h1')?.textContent?.trim() ?? '';
    const m = txt.match(/^(\d+)\s+of\s+(\d+)/);
    return { txt, fits: m ? Number(m[1]) : -1, total: m ? Number(m[2]) : -1 };
  });
  const waitForFits = async (predicate, arg) => {
    await page.waitForFunction((fnStr, expected) => {
      const txt = document.querySelector('.pulse-h1')?.textContent?.trim() ?? '';
      const m = txt.match(/^(\d+)\s+of\s+(\d+)/);
      if (!m) return false;
      const fits = Number(m[1]);
      return fnStr === 'lt' ? fits < expected : fits === expected;
    }, { timeout: 4_000 }, predicate, arg);
    return parseFits();
  };
  const before = await parseFits();
  assert.ok(before.fits > 0, `starter guild starts with thriving plants (${before.txt})`);

  // Extreme pH (4.5) drops thriving count live
  await setNativeInput(page, 'ph-input', '4.5');
  const afterPh = await waitForFits('lt', before.fits);
  assert.ok(afterPh.fits < before.fits, `tuning pH to 4.5 lowers Guild Pulse count (${before.txt} -> ${afterPh.txt})`);

  // Reset pH -> restores thriving count
  await page.click('.tune-details .edit-reset');
  const afterPhReset = await waitForFits('eq', before.fits);
  assert.equal(afterPhReset.fits, before.fits, `resetting pH restores Guild Pulse count (${afterPhReset.txt})`);

  // Extreme freeze (-30 C) drops thriving count live
  await setNativeInput(page, 'freeze-input', '-30');
  const afterFreeze = await waitForFits('lt', before.fits);
  assert.ok(afterFreeze.fits < before.fits, `tuning freeze to -30 C lowers Guild Pulse count (${before.txt} -> ${afterFreeze.txt})`);

  // Reset freeze, then test extreme dry spell (120 d)
  await page.click('.tune-details .edit-reset');
  await waitForFits('eq', before.fits);
  await setNativeInput(page, 'cdd-input', '120');
  const afterCdd = await waitForFits('lt', before.fits);
  assert.ok(afterCdd.fits < before.fits, `tuning dry spell to 120 d lowers Guild Pulse count (${before.txt} -> ${afterCdd.txt})`);

  assert.ok((await horizontalOverflow(page)) <= 1, 'zero horizontal overflow after live tuning & menu checks');
  assert.deepEqual(await pageErrorsOf(page), [], 'zero console/page errors during live regression checks');
});

test('Walter-Lieth wet sites (Belém & Kyoto): true 1:10 scale never clamps rain bars flat @real-data', async () => {
  for (const presetIndex of [2, 5]) { // 2 = Kyoto, 5 = Belém
    const page = await openSuggestedPalette({ width: 1280, theme: 'light', presetIndex });
    await clickNth(page, '.studio-right .bar-btn:not(.bar-btn-add)', 0);
    assert.ok(await has(page, '.drawer .wl-svg', 8_000), `Atlas Walter-Lieth renders for preset ${presetIndex}`);
    const wl = await page.evaluate(() => {
      const svg = document.querySelector('.drawer .wl-svg');
      const rainRects = [...svg.querySelectorAll('rect[fill="var(--climate-rain)"]')];
      const ys = rainRects.map((r) => Number(r.getAttribute('y')));
      const over100Ys = rainRects.filter((r) => Number(r.getAttribute('fill-opacity')) > 0.8).map((r) => Number(r.getAttribute('y')));
      return {
        minY: Math.min(...ys),
        distinctOver100: new Set(over100Ys).size,
        over100Count: over100Ys.length,
        allStroked: rainRects.every((r) => r.getAttribute('stroke') === 'var(--climate-rain)'),
      };
    });
    assert.ok(wl.minY > 28, `preset ${presetIndex}: no rain bar clamped at padT (minY=${wl.minY})`);
    assert.ok(wl.over100Count > 0, `preset ${presetIndex}: renders solid >100 mm compressed cap(s)`);
    if (wl.over100Count >= 2) {
      assert.ok(wl.distinctOver100 >= 2, `preset ${presetIndex}: >100 mm rain bars have distinct heights (got ${wl.distinctOver100})`);
    }
    assert.ok(wl.allStroked, `preset ${presetIndex}: all rain bars stroked with --climate-rain`);
    assert.deepEqual(await pageErrorsOf(page), [], `preset ${presetIndex}: zero page errors`);
  }
});

test('Wave 2: A2 Guild Elevation silhouettes & canopy light bands + A7 Herbarium Dossier @real-data', async () => {
  const page = await openSuggestedPalette({ width: 1440, theme: 'light' });

  // 1. A2 Elevation profile: scrollable SVG, canopy light bands, horizontal wrapped labels (zero ellipsis truncation)
  const elev = await page.evaluate(() => {
    const plate = document.querySelector('.guild-profile-plate');
    const scroll = plate?.querySelector('.guild-profile-scroll');
    const svg = scroll?.querySelector('.guild-profile-svg');
    const svgRect = svg?.getBoundingClientRect();
    const textEls = [...(svg?.querySelectorAll('text') ?? [])];
    const texts = textEls.map((t) => t.textContent?.trim() ?? '');
    const clipped = svgRect
      ? textEls.filter((t) => {
          const r = t.getBoundingClientRect();
          return r.width > 0 && (r.left < svgRect.left - 1 || r.right > svgRect.right + 1);
        }).map((t) => t.textContent?.trim() ?? '')
      : [];
    return {
      hasScroll: Boolean(scroll),
      hasSvg: Boolean(svg),
      hasFullSun: texts.some((t) => t.includes('Full sun')),
      hasTallerThanRoom: texts.some((t) => t.includes('Taller than your room')),
      hasEllipsis: texts.some((t) => t.includes('…')),
      clipped,
      silButtons: svg?.querySelectorAll('.guild-sil-btn').length ?? 0,
    };
  });
  assert.ok(elev.hasScroll && elev.hasSvg, 'A2 Elevation renders inside .guild-profile-scroll');
  assert.ok(elev.hasFullSun, 'A2 Elevation labels Full sun light band in words');
  assert.ok(elev.hasTallerThanRoom, 'A2 Elevation flags plants taller than site room in words');
  assert.equal(elev.hasEllipsis, false, 'A2 Elevation never truncates species names with ellipsis');
  assert.deepEqual(elev.clipped, [], `A2 Elevation text stays inside SVG bounds (${elev.clipped.join(', ')})`);
  assert.ok(elev.silButtons > 0, 'A2 Elevation renders interactive botanical silhouettes');

  // 2. Open A7 Herbarium Dossier via first silhouette click
  await page.click('.guild-profile-svg .guild-sil-btn');
  assert.ok(await has(page, '.drawer .herbarium-label', 6_000), 'A7 Herbarium Dossier specimen label renders');
  const dossier = await page.evaluate(() => {
    const dr = document.querySelector('.drawer');
    const label = dr?.querySelector('.herbarium-label')?.textContent?.trim() ?? '';
    const frame = dr?.querySelector('.herbarium-frame');
    const credit = dr?.querySelector('.herbarium-credit')?.textContent?.trim() ?? '';
    const pinsText = [...(dr?.querySelectorAll('.fp-pins-row') ?? [])].map((el) => el.textContent?.trim() ?? '').join(' | ');
    const oldPinTags = dr?.querySelectorAll('.pin-tag').length ?? 0;
    const phMarkers = dr?.querySelectorAll('.ph-marker polygon').length ?? 0;
    const scaleMeta = [...(dr?.querySelectorAll('.scale-meta') ?? [])].map((el) => el.textContent?.trim() ?? '').join(' | ');
    return { label, hasFrame: Boolean(frame), credit, pinsText, oldPinTags, phMarkers, scaleMeta };
  });
  assert.ok(dossier.label.length > 0, `A7 specimen label has text (${dossier.label})`);
  assert.ok(dossier.hasFrame, 'A7 photo wrapped in 1 px ink keyline .herbarium-frame');
  assert.ok(dossier.credit.length > 0, `A7 photo credit set in margin (${dossier.credit})`);
  assert.ok(dossier.pinsText.includes('Your site today') && dossier.pinsText.includes('2050s'), `A7 Fit-Plate pins carry words (${dossier.pinsText})`);
  assert.ok(dossier.pinsText.includes('Topsoil pH'), `A7 Soil pH pins carry words (${dossier.pinsText})`);
  assert.equal(dossier.oldPinTags, 0, 'legacy cryptic T/50/Top/Sub .pin-tag labels removed from Dossier');
  assert.ok(dossier.phMarkers >= 1, 'distinct triangle .ph-marker polygons render on pH track');
  assert.ok(/Height|unknown/i.test(dossier.scaleMeta), `A7 Scale & Root HTML captions carry words (${dossier.scaleMeta})`);
  assert.deepEqual(await pageErrorsOf(page), [], 'zero console/page errors across Wave 2 A2 + A7');
});

test('Climate Quatrefoil sync: petal colours, Design Board weakest-pillar agreement, scale ordering, and 1..4 markers @real-data', async () => {
  const inspectQuatrefoil = async (page) => page.evaluate(() => {
    const pill = document.querySelector('.pulse-chips button[data-weakest-pillar]');
    const pillText = pill?.textContent?.trim() ?? '';
    const pillMatch = pillText.match(/(\d)\s*(?:\/|of)\s*4/i);
    const strongCount = pillMatch ? Number(pillMatch[1]) : -1;
    const pillWeakest = pill?.getAttribute('data-weakest-pillar') ?? '';
    const qf = document.querySelector('.drawer .qf-layout');
    const qfWeakest = qf?.getAttribute('data-weakest-pillar') ?? '';
    const weakCardHead = qf?.querySelector('.qf-quad.weak .qf-q-head span')?.textContent?.trim() ?? '';
    const petals = [...document.querySelectorAll('.drawer .qf-svg [data-qf-petal]')].map((el) => ({
      key: el.getAttribute('data-qf-petal'),
      status: el.getAttribute('data-qf-status'),
      weakest: el.getAttribute('data-qf-weakest') === 'true',
      scale: Number(el.getAttribute('data-qf-scale')),
      stroke: el.getAttribute('stroke'),
      strokeWidth: Number(el.getAttribute('stroke-width')),
      vectorEffect: el.getAttribute('vector-effect') ?? '',
    }));
    const markers = [...document.querySelectorAll('.drawer .qf-svg .qf-marker')].map((g) => {
      const r = g.getBoundingClientRect();
      return {
        num: g.getAttribute('data-qf-marker'),
        pillar: g.getAttribute('data-qf-pillar'),
        text: g.querySelector('text')?.textContent?.trim() ?? '',
        visible: r.width > 0 && r.height > 0,
      };
    });
    return { pillText, strongCount, pillWeakest, qfWeakest, weakCardHead, petals, markers };
  });

  const assertQuatrefoilInvariants = (info, label) => {
    assert.ok(info.strongCount >= 0 && info.strongCount <= 4, `${label}: valid strongCount (${info.pillText})`);
    assert.equal(info.pillWeakest, info.qfWeakest, `${label}: Design Board pill and Atlas Quatrefoil agree on weakestPillar`);
    if (info.qfWeakest) {
      const cleanCardName = info.weakCardHead.replace(/^\d+\.\s*/, '');
      assert.ok(
        info.pillText.toLowerCase().includes(cleanCardName.toLowerCase()),
        `${label}: Design Board pill (${info.pillText}) matches Atlas weakest card (${info.weakCardHead})`,
      );
    }
    assert.equal(info.petals.length, 4, `${label}: renders all 4 pillar petals`);
    const okPetals = info.petals.filter((p) => p.status === 'ok');
    const failPetals = info.petals.filter((p) => p.status === 'check');
    assert.equal(okPetals.length, info.strongCount, `${label}: strongCount (${info.strongCount}) green petals`);
    assert.equal(failPetals.length, 4 - info.strongCount, `${label}: 4 - strongCount ochre petals`);
    assert.ok(okPetals.every((p) => p.stroke === 'var(--plant-green)'), `${label}: every Fits petal uses --plant-green`);
    assert.ok(failPetals.every((p) => p.stroke === 'var(--accent)'), `${label}: every Check petal uses --accent (ochre)`);
    assert.ok(
      info.petals.filter((p) => p.scale > 0).every((p) => p.vectorEffect === 'non-scaling-stroke'),
      `${label}: scaled petals preserve stroke weight via non-scaling-stroke`,
    );
    if (failPetals.length > 0) {
      const weakOnes = failPetals.filter((p) => p.weakest);
      assert.equal(weakOnes.length, 1, `${label}: exactly 1 weakest failing petal`);
      for (const other of failPetals.filter((p) => !p.weakest)) {
        assert.ok(
          weakOnes[0].strokeWidth > other.strokeWidth,
          `${label}: weakest petal stroke (${weakOnes[0].strokeWidth}) > non-weakest failing petal (${other.strokeWidth})`,
        );
      }
    }
    if (okPetals.length > 0 && failPetals.length > 0) {
      const maxFail = Math.max(...failPetals.map((p) => p.scale));
      const minOk = Math.min(...okPetals.map((p) => p.scale));
      assert.ok(maxFail < minOk, `${label}: failing scale (${maxFail}) < passing scale (${minOk})`);
    }
    assert.deepEqual(
      info.markers.map((m) => [m.num, m.pillar, m.text, m.visible]),
      [
        ['1', 'jobs', '1', true],
        ['2', 'families', '2', true],
        ['3', 'shocks', '3', true],
        ['4', 'months', '4', true],
      ],
      `${label}: 1..4 quadrant SVG markers render visibly for jobs/families/shocks/months`,
    );
  };

  // 1. Desktop (1280px, docked Right Wing)
  const desktop = await openSuggestedPalette({ width: 1280, theme: 'light' });
  await clickNth(desktop, '.studio-right .bar-btn:not(.bar-btn-add)', 0);
  assert.ok(await has(desktop, '.drawer .qf-svg', 8_000), 'Quatrefoil SVG renders in desktop Atlas wing');
  assertQuatrefoilInvariants(await inspectQuatrefoil(desktop), 'desktop-1280-initial');

  // Tune freeze to -30 C (Left Wing auto-parks Right Wing at 1280px), then re-open Atlas to verify multi-failing ochre sync
  await clickNth(desktop, '.place-pill', 0);
  await desktop.waitForSelector('.land-panel[role="complementary"]', { timeout: 4_000 });
  await clickNth(desktop, '.land-panel .tune-details summary', 0);
  await desktop.waitForSelector('#freeze-input', { timeout: 4_000 });
  await setNativeInput(desktop, 'freeze-input', '-30');
  await clickNth(desktop, '.studio-right .bar-btn:not(.bar-btn-add)', 0);
  assert.ok(await has(desktop, '.drawer .qf-svg', 8_000), 'Quatrefoil SVG re-opens after tuning freeze');
  await desktop.waitForFunction(
    () => document.querySelectorAll('.drawer .qf-svg [data-qf-petal][data-qf-status="check"]').length >= 2,
    { timeout: 4_000 },
  );
  assertQuatrefoilInvariants(await inspectQuatrefoil(desktop), 'desktop-1280-multi-fail');
  assert.ok((await horizontalOverflow(desktop)) <= 1, 'zero horizontal overflow on desktop Atlas');
  assert.deepEqual(await pageErrorsOf(desktop), [], 'zero console/page errors on desktop Atlas');

  // 2. Mobile (390px, full-screen Atlas drawer where .qf-leader is hidden)
  const mobile = await openSuggestedPalette({ width: 390, theme: 'dark' });
  await clickNth(mobile, '.pulse-chips button[data-weakest-pillar]', 0);
  assert.ok(await has(mobile, '.drawer .qf-svg', 8_000), 'Quatrefoil SVG renders on mobile Atlas');
  assertQuatrefoilInvariants(await inspectQuatrefoil(mobile), 'mobile-390-dark');
  assert.ok((await horizontalOverflow(mobile)) <= 1, 'zero horizontal overflow on mobile Atlas');
  assert.deepEqual(await pageErrorsOf(mobile), [], 'zero console/page errors on mobile Atlas');
});

test('Audit wave: Walter-Lieth 0°C anchor, Share URL land edits, extreme inputs, empty matrix, Picker sort a11y, and Arrival cleanup', async () => {
  const page = await openSuggestedPalette({ width: 1280, theme: 'light' });

  // 1. P0 #1: Walter-Lieth rain bars never extend below the 0°C dashed baseline
  await clickNth(page, '.studio-right .bar-btn:not(.bar-btn-add)', 0);
  await page.waitForSelector('.drawer .wl-svg', { timeout: 6_000 });
  const wlCheck = await page.evaluate(() => {
    const svg = document.querySelector('.drawer .wl-svg');
    if (!svg) return null;
    const zeroLine = svg.querySelector('line[stroke-dasharray="3 3"]');
    const yZero = zeroLine ? Number(zeroLine.getAttribute('y1')) : NaN;
    const rainBars = [...svg.querySelectorAll('rect[fill="var(--climate-rain)"]')].map((r) => ({
      y: Number(r.getAttribute('y')),
      h: Number(r.getAttribute('height')),
      bottom: Number(r.getAttribute('y')) + Number(r.getAttribute('height')),
    }));
    return { yZero, rainBars };
  });
  assert.ok(wlCheck && Number.isFinite(wlCheck.yZero), 'Walter-Lieth renders 0°C baseline');
  assert.ok(wlCheck.rainBars.length > 0, 'Walter-Lieth renders rain bars');
  for (const bar of wlCheck.rainBars) {
    assert.ok(
      bar.bottom <= wlCheck.yZero + 0.5,
      `rain bar bottom (${bar.bottom}) must not extend below 0°C baseline (${wlCheck.yZero})`,
    );
  }

  // 2. P1 #14 & P0 #4 & UX #18: Extreme inputs, per-field "Reset" label, and Share URL includes land soilPh (b=)
  await clickNth(page, '.place-pill', 0);
  await page.waitForSelector('.land-panel[role="complementary"]', { timeout: 4_000 });
  // Open Soil & Drainage and Microclimate details
  const detailsCount = await page.evaluate(() => document.querySelectorAll('.land-panel .tune-details summary').length);
  for (let i = 0; i < detailsCount; i++) {
    const isOpen = await page.evaluate((idx) => document.querySelectorAll('.land-panel .tune-details')[idx]?.hasAttribute('open'), i);
    if (!isOpen) await clickNth(page, '.land-panel .tune-details summary', i);
  }
  await page.waitForSelector('#ph-input', { timeout: 4_000 });
  await page.evaluate(() => {
    const el = document.getElementById('ph-input');
    if (!el) return;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(el, '6.2');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForSelector('.land-panel .edit-badge .edit-reset', { timeout: 4_000 });
  const resetLabels = await page.evaluate(() => ({
    badge: document.querySelector('.land-panel .edit-badge .edit-reset')?.textContent?.trim(),
    all: document.querySelector('.land-panel .land-section-head .edit-reset')?.textContent?.trim(),
  }));
  assert.equal(resetLabels.badge, 'Reset', 'per-field reset button says Reset (not Reset overrides)');
  assert.notEqual(resetLabels.badge, resetLabels.all, 'per-field reset is distinct from Reset all edits');

  await page.waitForSelector('#freeze-input', { timeout: 4_000 });
  await setNativeInput(page, 'freeze-input', '-50');
  await setNativeInput(page, 'cdd-input', '200');
  const extremeVals = await page.evaluate(() => ({
    freeze: document.getElementById('freeze-input')?.value,
    cdd: document.getElementById('cdd-input')?.value,
  }));
  assert.equal(extremeVals.freeze, '-50', 'freeze-input accepts -50°C');
  assert.equal(extremeVals.cdd, '200', 'cdd-input accepts 200 days');

  // Open Share popover, tick "Include my place", verify b=62 is in the Share URL
  await clickNth(page, '.share-popover-wrap > button', 0);
  await page.waitForSelector('.share-popover #ns-share-url', { timeout: 4_000 });
  await page.click('.share-popover .share-place-toggle input[type="checkbox"]');
  const shareUrlVal = await page.evaluate(() => document.getElementById('ns-share-url')?.value ?? '');
  assert.ok(shareUrlVal.includes('b=62'), `Share URL with place includes soilPh b=62, got: ${shareUrlVal}`);

  // 3. UX #21: Picker sort select has non-empty aria-label
  await clickNth(page, '.studio-right .bar-btn-add', 0);
  await page.waitForSelector('#picker-sort', { timeout: 10_000 });
  const sortAria = await page.evaluate(() => document.getElementById('picker-sort')?.getAttribute('aria-label')?.trim() ?? '');
  assert.ok(sortAria.length > 0, 'Picker sort select has non-empty aria-label');

  // 4. UX #19: Returning to Arrival via Change place clears data-studio-active
  await clickNth(page, '.place-pill', 0);
  await page.waitForSelector('.land-panel .land-head-acts button', { timeout: 4_000 });
  await clickNth(page, '.land-panel .land-head-acts button', 0);
  await page.waitForSelector('.land-change-box .tap-link', { timeout: 4_000 });
  await page.click('.land-change-box .tap-link');
  await page.waitForSelector('.arrival-card', { timeout: 6_000 });
  const studioAttr = await page.evaluate(() => document.body.dataset.studioActive ?? null);
  assert.equal(studioAttr, null, 'data-studio-active is cleared on Arrival');

  // 5. P1 #13 (UI parity): Southern Hemisphere (Cape Town) Sun-facing aspect maps to north (+1 °C, not -1 °C)
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('.sample-strip button')].find((b) => /cape town/i.test(b.textContent ?? ''));
    if (!btn) throw new Error('Cape Town preset button not found');
    btn.click();
  });
  await page.waitForFunction(
    () => /cape town/i.test(document.querySelector('.arrival-card')?.textContent ?? ''),
    { timeout: 8_000 },
  );

  // 6. P1 #12: Start empty -> Atlas 10-Scenario Matrix has no green ✓ 0/0 bars
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('.place-actions button')].find((b) => /scratch/i.test(b.textContent ?? ''));
    if (!btn) throw new Error('Start from scratch button not found');
    btn.click();
  });
  await page.waitForSelector('.studio-bar', { timeout: 6_000 });
  await clickNth(page, '.place-pill', 0);
  await page.waitForSelector('.land-panel[role="complementary"]', { timeout: 4_000 });
  const ctDetails = await page.evaluate(() => document.querySelectorAll('.land-panel .tune-details summary').length);
  for (let i = 0; i < ctDetails; i++) {
    const isOpen = await page.evaluate((idx) => document.querySelectorAll('.land-panel .tune-details')[idx]?.hasAttribute('open'), i);
    if (!isOpen) await clickNth(page, '.land-panel .tune-details summary', i);
  }
  await page.waitForSelector('#aspect-select', { timeout: 4_000 });
  const southAspectCheck = await page.evaluate(() => {
    const sel = document.getElementById('aspect-select');
    if (!sel) return null;
    const warmOpt = [...sel.options].find((o) => /\+1/.test(o.textContent ?? ''));
    if (!warmOpt) return null;
    sel.value = warmOpt.value;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    return { warmValue: warmOpt.value };
  });
  assert.equal(southAspectCheck?.warmValue, 'north', 'Cape Town warm sun-facing option maps to north');
  await page.waitForFunction(
    () => /\+1/.test(document.querySelector('#aspect-select')?.closest('.tuner-group')?.querySelector('.edit-badge')?.textContent ?? ''),
    { timeout: 4_000 },
  );

  await clickNth(page, '.studio-right .bar-btn:not(.bar-btn-add)', 0);
  await page.waitForSelector('.drawer .scen-matrix .scen-row', { timeout: 6_000 });
  const emptyMatrix = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.drawer .scen-matrix .scen-row')];
    return rows.map((r) => ({
      text: r.textContent ?? '',
      okBars: r.querySelectorAll('.scen-bar-ok').length,
    }));
  });
  assert.ok(emptyMatrix.length > 0, '10-Scenario Matrix renders rows on empty palette');
  assert.ok(emptyMatrix.every((r) => r.okBars === 0 && !r.text.includes('✓')), 'empty palette shows 0 green bars and no ✓ checkmark');
  assert.deepEqual(await pageErrorsOf(page), [], 'zero console/page errors across audit wave browser test');
});
