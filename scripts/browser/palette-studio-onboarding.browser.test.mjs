// North Star Plant Palette browser tests — Arrival (Screen 0).
import test from 'node:test';
import assert from 'node:assert/strict';
import { has, useHarness } from './helpers.mjs';
import { horizontalOverflow, openArrival, pageErrorsOf, PFAF_PATTERN, RAW_TECH_PATTERN } from './studio-helpers.mjs';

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
