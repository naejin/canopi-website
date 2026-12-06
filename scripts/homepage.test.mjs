import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { detectInstaller, isMacDesktop } from '../src/lib/installer.mjs';

test('Mac chip chooser excludes iOS user agents that mention Mac OS X', () => {
  assert.equal(isMacDesktop('iPhone; CPU iPhone OS 18_0 like Mac OS X'), false);
  assert.equal(isMacDesktop('iPad; CPU OS 18_0 like Mac OS X'), false);
  assert.equal(isMacDesktop('Macintosh; Intel Mac OS X', '', 5), false);
  assert.equal(isMacDesktop('Macintosh; Intel Mac OS X', '', 0), true);
});

test('recommend only compatible installers and keep uncertain devices in the chooser', () => {
  const cases = [
    ['Windows NT 10.0; Win64; x64', 'Windows', 'x86', 0, '64', 'windows'],
    ['Windows NT 10.0', 'Windows', 'arm', 0, '64', null],
    ['Windows NT 10.0', 'Windows', 'x86', 0, '32', null],
    ['Macintosh; Intel Mac OS X', 'macOS', 'arm', 0, '64', 'mac-arm'],
    ['Macintosh; Intel Mac OS X', 'macOS', 'x86', 0, '64', 'mac-intel'],
    ['Macintosh; Intel Mac OS X', '', '', 0, '', null],
    ['Macintosh; Intel Mac OS X', '', '', 5, '', null],
    ['Linux x86_64', '', '', 0, '', 'linux'],
    ['Linux aarch64', 'Linux', 'arm', 0, '64', null],
    ['Linux i686', '', '', 0, '', null],
    ['Linux', 'Linux', 'x86', 0, '32', null],
    ['Android; Linux x86_64', '', '', 0, '', null],
    ['CrOS x86_64', '', '', 0, '', null],
    ['iPhone', '', '', 0, '', null],
    ['Unknown', '', '', 0, '', null],
  ];
  for (const [ua, platform, arch, touch, bits, expected] of cases) {
    assert.equal(detectInstaller(ua, platform, arch, touch, bits), expected, `${ua} / ${arch} / ${bits}`);
  }
});

test('every locale supplies the same keys and preserves interpolation placeholders', () => {
  const root = new URL('../src/i18n/translations/', import.meta.url);
  const en = JSON.parse(readFileSync(new URL('en.json', root), 'utf8'));
  const keys = Object.keys(en).sort();
  // The set of placeholders: a plural string repeats them once per form, and zh, ja and ko have one form.
  const placeholders = text => [...new Set(text.match(/\{\w+\}/g) || [])].sort();
  const files = readdirSync(root).filter(file => file.endsWith('.json'));
  assert.equal(files.length, 11);
  for (const file of files) {
    const translated = JSON.parse(readFileSync(new URL(file, root), 'utf8'));
    assert.deepEqual(Object.keys(translated).sort(), keys, file);
    for (const key of keys) {
      assert.ok(translated[key].trim(), `${file}: ${key}`);
      assert.deepEqual(placeholders(translated[key]), placeholders(en[key]), `${file}: ${key}`);
    }
  }
});

test('the data sources page has its own words in every locale, with no licence claim for TRY', () => {
  const root = new URL('../src/i18n/translations/', import.meta.url);
  const en = JSON.parse(readFileSync(new URL('en.json', root), 'utf8'));
  const keys = Object.keys(en).filter((key) => key.startsWith('dataSources.')).sort();
  assert.deepEqual(keys, [
    'dataSources.credits.held', 'dataSources.credits.lede',
    'dataSources.credits.licence.confirmed', 'dataSources.credits.licence.per_item', 'dataSources.credits.licence.permission', 'dataSources.credits.licence.terms', 'dataSources.credits.licence.unconfirmed',
    'dataSources.credits.title', 'dataSources.credits.used',
    'dataSources.guidelines', 'dataSources.lede', 'dataSources.ledger.colGives', 'dataSources.ledger.colLicence', 'dataSources.ledger.colSource', 'dataSources.list.count', 'dataSources.list.lost', 'dataSources.list.partial', 'dataSources.list.title', 'dataSources.notices', 'dataSources.title',
    'dataSources.tool.gbifUse', 'dataSources.tool.gridUse', 'dataSources.tool.lede', 'dataSources.tool.mapUse', 'dataSources.tool.privacy', 'dataSources.tool.searchUse', 'dataSources.tool.servedUse', 'dataSources.tool.title',
  ]);
  assert.equal(en['dataSources.guidelines'], 'Used under the TRY Intellectual Property Guidelines');
  for (const file of readdirSync(root).filter((name) => name.endsWith('.json'))) {
    const translated = JSON.parse(readFileSync(new URL(file, root), 'utf8'));
    const frCognates = new Set(['dataSources.ledger.colSource', 'dataSources.ledger.colLicence']);
    for (const key of keys) {
      assert.ok(translated[key]?.trim(), `${file}: ${key}`);
      if (file !== 'en.json' && !(file === 'fr.json' && frCognates.has(key))) {
        assert.notEqual(translated[key], en[key], `${file}: ${key} is translated`);
      }
      assert.ok(!translated[key].includes('CC BY'), `${file}: ${key}`);
    }
    assert.ok(translated['dataSources.list.lost'].includes('\ufffd'), `${file}: the lost character is shown as it appears in the list`);
    assert.ok(translated['dataSources.guidelines'].includes('TRY Intellectual Property Guidelines'), `${file}: the guidelines keep their name`);
    assert.equal(translated['dataSources.notices'].split('{link}').length, 2, `${file}: the notices sentence holds one {link}`);
  }
});

test('every English key is used by a page or a script, and every script string reaches the page', () => {
  const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
  // Every file under the folder, subfolders included (src/components/guides/…).
  const dir = (path) => readdirSync(new URL(`../src/${path}`, import.meta.url), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => readFileSync(join(entry.parentPath, entry.name), 'utf8'));
  const en = JSON.parse(read('i18n/translations/en.json'));
  const source = [...dir('components'), ...dir('scripts'), read('layouts/Base.astro')].join('\n');
  // Keys built from a prefix in components (installer names, bibliography themes, climate zones).
  // consortium.* and correction.* keys are asked for by the island (T('…'), src/islands/palette/);
  // scripts/palette-keys.test.mjs checks those are all used and all present.
  const dynamic = ['edition.installer.', 'bibliography.theme.', 'climate.', 'consortium.', 'correction.'];
  for (const key of Object.keys(en)) {
    const used = source.includes(`'${key}'`) || dynamic.some((prefix) => key.startsWith(prefix));
    assert.ok(used, `unused translation key: ${key}`);
  }
  // Strings the scripts show come from the page data that Home.astro, PageData.astro and ContactPage.astro write.
  const pageKeys = read('components/Home.astro') + read('components/PageData.astro') + read('components/ContactPage.astro');
  for (const script of dir('scripts')) {
    for (const [, key] of script.matchAll(/\btext\('([\w.]+)'/g)) assert.ok(pageKeys.includes(`'${key}'`), `script string missing from page data: ${key}`);
  }
});

test('every bibliography theme has a translated label, and every theme label names a theme', () => {
  const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
  const en = JSON.parse(read('i18n/translations/en.json'));
  // The slug rule of src/data/bibliography.ts.
  const slugs = [...read('data/bibliography.md').matchAll(/^## (.+)$/gm)].map(([, heading]) =>
    heading.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
  for (const slug of slugs) assert.ok(en[`bibliography.theme.${slug}`], `missing translation key: bibliography.theme.${slug}`);
  for (const key of Object.keys(en).filter((key) => key.startsWith('bibliography.theme.'))) {
    assert.ok(slugs.includes(key.slice('bibliography.theme.'.length)), `unused translation key: ${key}`);
  }
});

test('every climate zone has a name, a line about it and a few places in it, and no climate string names another zone', () => {
  const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
  const en = JSON.parse(read('i18n/translations/en.json'));
  const climates = [...read('data/climates.ts').match(/export const climates = \[(.*)\] as const;/)[1].matchAll(/'([a-z]+)'/g)].map(([, climate]) => climate);
  assert.deepEqual(climates, ['tropical', 'subtropical', 'mediterranean', 'arid', 'temperate', 'continental', 'boreal'], 'the Canopi app\'s seven zones');
  for (const climate of climates) {
    for (const key of [`climate.${climate}`, `climate.${climate}.about`, `climate.${climate}.places`]) assert.ok(en[key], `missing translation key: ${key}`);
  }
  const shared = ['zone', 'yours', 'chip', 'notSet', 'title', 'lede', 'none', 'none.about'];
  for (const key of Object.keys(en).filter((key) => key.startsWith('climate.'))) {
    const [zone, part] = key.slice('climate.'.length).split(/\.(.*)/);
    assert.ok(shared.includes(key.slice('climate.'.length)) || (climates.includes(zone) && [undefined, 'about', 'places'].includes(part)), `unused translation key: ${key}`);
  }
  assert.ok(!Object.keys(en).some((key) => key.startsWith('bibliography.climate')), 'climate labels live under climate.*, shared by every page');
});

test('the climate badge marks each of the seven zones as the reader\'s, and the head script knows them', () => {
  const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
  const css = read('styles/global.css');
  for (const climate of ['tropical', 'subtropical', 'mediterranean', 'arid', 'temperate', 'continental', 'boreal']) {
    assert.ok(css.includes(`:root[data-climate="${climate}"] .climate-badge[data-zone="${climate}"]`), `global.css fills the ${climate} badge`);
    assert.ok(css.includes(`:root[data-climate="${climate}"] [data-zone="${climate}"] .climate-badge-yours`), `global.css names the ${climate} badge as the reader's`);
  }
  assert.match(read('layouts/Base.astro'), /localStorage\.getItem\('canopi-climate'\)[\s\S]*?JSON\.stringify\(climates\)/, 'Base.astro sets data-climate before the first paint, from the shared list');
  assert.match(read('scripts/climate.js'), /localStorage\.setItem\(key, zone\)/, 'climate.js keeps the choice');
  assert.match(read('scripts/climate.js'), /const key = 'canopi-climate'/, 'one storage key');
});

test('the header labels exist in every locale: Books (the bibliography) and the phone Menu', () => {
  const root = new URL('../src/i18n/translations/', import.meta.url);
  for (const file of readdirSync(root).filter((name) => name.endsWith('.json'))) {
    const strings = JSON.parse(readFileSync(new URL(file, root), 'utf8'));
    for (const key of ['header.books', 'header.menu']) assert.ok(strings[key]?.trim(), `${file}: ${key}`);
  }
  for (const lang of ['en', 'fr']) {
    const guides = JSON.parse(readFileSync(new URL(`../src/i18n/guides/${lang}.json`, import.meta.url), 'utf8'));
    assert.ok(guides['section.books']?.trim(), `guides/${lang}.json: section.books`);
  }
});

// The rules inside each width @media or @container block: [selector, declarations].
function widthRules(css) {
  const rules = [];
  for (const match of css.matchAll(/@(?:media|container)[^{]*width[^{]*\{/g)) {
    let depth = 1, i = match.index + match[0].length;
    const from = i;
    while (depth && i < css.length) depth += css[i] === '{' ? 1 : css[i] === '}' ? -1 : 0, i++;
    const block = css.slice(from, i - 1).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, selector, body] of block.matchAll(/([^{}]+)\{([^{}]*)\}/g)) rules.push([selector.trim(), body]);
  }
  return rules;
}

test('no header item is hidden by width except the one inline/Menu swap, and width queries use 639/960', () => {
  // Every stylesheet and every component's scoped <style>.
  const files = [
    ...readdirSync(new URL('../src/styles/', import.meta.url)).filter((name) => name.endsWith('.css')).map((name) => `styles/${name}`),
    ...readdirSync(new URL('../src/components/', import.meta.url), { recursive: true }).filter((name) => name.endsWith('.astro')).map((name) => `components/${name}`),
  ];
  // Every class the header's markup uses (its links, the language menu, the Menu panel), except the page-wide .wrap.
  const header = readFileSync(new URL('../src/components/Header.astro', import.meta.url), 'utf8');
  const classes = [...new Set([...header.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/)))].filter((name) => name !== 'wrap');
  const headerItem = new RegExp(`\\.(?:${classes.join('|')})(?![\\w-])`);
  // 1200px picks the hero painting's file size (which image downloads), not a layout breakpoint.
  const allowed = new Set(['639px', '640px', '959px', '960px', '1200px']);
  let swaps = 0;
  for (const file of files) {
    const css = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
    // A window width query uses the two breakpoints. The one exemption is the plant list's own
    // container (`plants`): it sizes the list's columns to the list's box, beside the side panel or
    // not, never the window. Any other container query is checked like a window query.
    const windowQueries = css.replace(/@container plants \((?:max|min)-width:\s*[\d.]+px\)\s*\{/g, '{');
    for (const [, width] of windowQueries.matchAll(/\((?:max|min)-width:\s*([\d.]+px)\)/g)) assert.ok(allowed.has(width), `${file}: width query ${width}`);
    for (const [selector, body] of widthRules(css)) {
      if (!/display:\s*none/.test(body) || !headerItem.test(selector)) continue;
      // The one swap: below 640px the inline links give way to the Menu (hidden by default from 640px).
      assert.equal(selector, '.nav-inline', `${file}: "${selector}" hides a header item by width`);
      swaps++;
    }
  }
  assert.equal(swaps, 1, 'global.css swaps the inline links for the Menu below 640px');
});

test('the menus chrome.js closes are the ones the header renders', () => {
  const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
  const header = read('components/Header.astro');
  const chrome = read('scripts/chrome.js');
  for (const attribute of ['data-lang-menu', 'data-nav-menu']) {
    assert.ok(chrome.includes(`[${attribute}]`), `chrome.js handles [${attribute}]`);
    assert.match(header, new RegExp(`<details[^>]*\\s${attribute}[\\s>]`), `Header.astro renders <details ${attribute}>`);
  }
});

test('the consortium tool\'s header item is its full name, or one short word where the name does not fit at 640px', () => {
  const root = new URL('../src/i18n/translations/', import.meta.url);
  // Report #29 (PP-C commit 0): the header says "Plant palette" in every locale whose full name keeps
  // the inline row on one line beside the logo from 640px (Header.astro), measured on the built pages
  // at 640 to 960px in steps of 20 (2026-11-17): French "Palette végétale" and Russian "Палитра
  // растений" push the links under the logo at 640 and 660px, so those two keep one short word.
  const SHORT = { 'fr.json': 'Palette', 'ru.json': 'Палитра' };
  for (const file of readdirSync(root).filter((name) => name.endsWith('.json'))) {
    const strings = JSON.parse(readFileSync(new URL(file, root), 'utf8'));
    const word = strings['nav.consortium'], full = strings['nav.consortium.full'];
    if (SHORT[file]) {
      assert.equal(word, SHORT[file], `${file}: the short header word`);
      assert.ok(!/\s/.test(word) && [...word].length <= 12, `${file}: nav.consortium is one short word`);
      assert.ok(full.toLowerCase().includes(word.toLowerCase()), `${file}: the full name "${full}" uses the header word "${word}"`);
    } else assert.equal(word, full, `${file}: the header says the full name (#29)`);
    assert.ok(strings['learn.consortium.link'].startsWith(full), `${file}: the Learn link starts with the full name "${full}"`);
  }
  const strings = (lang) => JSON.parse(readFileSync(new URL(`${lang}.json`, root), 'utf8'));
  // Owner row "Plant palette name" (2026-11-13) updated to North Star title case "Plant Palette".
  assert.equal(strings('en')['nav.consortium'], 'Plant Palette', '#29');
  assert.equal(strings('fr')['nav.consortium.full'], 'Palette végétale', 'the owner\'s French name');
  assert.equal(strings('en')['nav.consortium.full'], 'Plant Palette', 'the owner\'s name');
  // The header, the footer and the home section name the tool exactly as its own page's title does.
  for (const file of readdirSync(root).filter((name) => name.endsWith('.json'))) {
    const all = JSON.parse(readFileSync(new URL(file, root), 'utf8'));
    assert.equal(all['nav.consortium.full'], all['consortium.title'], `${file}: nav.consortium.full is the tool page's title`);
  }
});

test('the header\'s styles are global, and Home.astro & Hero.astro render the North Star bands and 11 locale paintings', () => {
  const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
  // A scoped <style> would stamp data-astro-cid attributes on the header markup that check-built-site.mjs reads.
  assert.doesNotMatch(read('components/Header.astro'), /<style(?![^>]*is:global)/, 'Header.astro styles are global');
  const home = read('components/Home.astro');
  for (const marker of ['id="tools"', 'id="strata-svg"', 'id="canopy-svg"', 'id="guides"', 'id="support"', 'class="support-band"']) {
    assert.ok(home.includes(marker), `Home.astro renders ${marker}`);
  }
  const hero = read('components/Hero.astro');
  for (const v of ['--hero-day', '--hero-night', '--hero-day-small', '--hero-night-small']) {
    assert.ok(hero.includes(v), `Hero.astro sets ${v} for the locale painting`);
  }
  const locales = ['en', 'fr', 'es', 'pt', 'it', 'zh', 'de', 'ja', 'ko', 'nl', 'ru'];
  for (const lang of locales) {
    assert.ok(readFileSync(new URL(`../public/hero/hero-${lang}.jpg`, import.meta.url)).byteLength > 0, `hero-${lang}.jpg exists`);
  }
});

test('the consortium keys sit with their families, apart from the tool page\'s consortium.* keys at the end', () => {
  const root = new URL('../src/i18n/translations/', import.meta.url);
  for (const file of readdirSync(root).filter((name) => name.endsWith('.json'))) {
    const keys = Object.keys(JSON.parse(readFileSync(new URL(file, root), 'utf8')));
    const at = (key) => keys.indexOf(key);
    assert.equal(at('nav.consortium'), at('header.menu') + 1, `${file}: nav.consortium follows the header keys`);
    assert.equal(at('nav.consortium.full'), at('nav.consortium') + 1, `${file}: nav.consortium.full follows nav.consortium`);
    assert.equal(at('learn.consortium.link'), at('bibliography.guides') + 1, `${file}: learn.consortium.link follows bibliography.guides`);
  }
});

// Review C2: each consortium stream appends its keys in its own block, after its block key, so no
// two streams edit the same lines. The block keys close each file's consortium.* keys, in order: the
// four P2 streams, then the five P5 streams (P5 commit 0); S1's keys (consortium.load.*) sit between
// consortium.block.s1 and consortium.block.s2. S5f's block may also hold its privacy.* and new
// dataSources.* keys (the /privacy page and the credits). consortium.block.end closes the file, so
// every stream appends before a line it does not own and never edits another stream's last line.
test('the consortium stream blocks: nine block keys in order, closed by consortium.block.end, at the end of every locale file', () => {
  const root = new URL('../src/i18n/translations/', import.meta.url);
  const blocks = ['consortium.block.s1', 'consortium.block.s2', 'consortium.block.s3', 'consortium.block.s4', 'consortium.block.s5b', 'consortium.block.s5c', 'consortium.block.s5d', 'consortium.block.s5e', 'consortium.block.s5f', 'consortium.block.end'];
  for (const file of readdirSync(root).filter((name) => name.endsWith('.json'))) {
    const keys = Object.keys(JSON.parse(readFileSync(new URL(file, root), 'utf8')));
    const at = blocks.map((k) => keys.indexOf(k));
    assert.ok(at.every((i) => i >= 0), `${file}: every block key is there`);
    assert.deepEqual([...at].sort((a, b) => a - b), at, `${file}: block keys in stream order`);
    const s1 = keys.slice(at[0] + 1, at[1]);
    assert.ok(s1.length && s1.every((k) => k.startsWith('consortium.load.')), `${file}: S1's block holds its consortium.load.* keys`);
    assert.ok(keys.slice(0, at[0]).every((k) => !k.startsWith('consortium.load.')), `${file}: no consortium.load.* key before S1's block`);
    for (const k of keys.slice(at[0], at[8])) assert.ok(k.startsWith('consortium.') || k.startsWith('correction.'), `${file}: ${k} inside the consortium stream blocks`);
    for (const k of keys.slice(at[8], at[9])) assert.ok(/^(consortium|privacy|dataSources)\./.test(k), `${file}: ${k} inside S5f's block`);
    assert.equal(at[9], keys.length - 1, `${file}: consortium.block.end is the last key`);
  }
});
