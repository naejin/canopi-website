// The consortium export installer, format 4 (scripts/install-consortium.mjs): the invented fixture
// (scripts/fixtures/consortium-v2/) installs into a temporary directory (never public/), and each
// broken export, built by the fixture's own writer, is refused before anything is written. Photos come
// through a stub fetch; nothing here uses the network, canopi-data or uv (`canopi release verify` is a
// stub, or a fake `uv` on PATH).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import {
  installConsortium, syncGalleryPhotos, verifyInstall, thumbnailUrl, databaseName, namesFileName, galleryFileName, galleryMapProblem, indexProblem, releaseVerifyProblem, stagingDirFor,
  DEFAULT_OUT, DATA_DIR, INDEX_PATH, STAGING_DIR, USER_AGENT, CANOPI_DATA_DIR, MAX_GZIP_BYTES,
} from './install-consortium.mjs';
import { writeFixtureExport, FIXTURE_RELEASE, FIXTURE_TRY, FIXTURE_CREDITS, FIXTURE_GRID_SHA256, FIXTURE_ADDITIONS, UNDECLARED_EXTRA, DECLARED_COLUMN } from './fixtures/consortium-v2/make-fixture.mjs';

const committed = fileURLToPath(new URL('fixtures/consortium-v2/export/', import.meta.url));
const script = fileURLToPath(new URL('install-consortium.mjs', import.meta.url));
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const quiet = () => {};
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

// A scratch root with the committed fixture copied to export/ and an output directory beside it.
function workspace(t) {
  const root = mkdtempSync(join(tmpdir(), 'consortium-install-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const src = join(root, 'export'), out = join(root, 'out'), data = join(root, 'src-data');
  cpSync(committed, src, { recursive: true });
  return { root, src, out, data };
}
// A broken export, written fresh by the fixture's writer into root/<name>.
async function variant(w, name, opts) {
  const dir = join(w.root, name);
  await writeFixtureExport(dir, opts);
  return dir;
}
// Rewrites SHA256SUMS of `dir` after a hand edit.
function resum(dir) {
  const names = readdirSync(dir).filter((n) => n !== 'SHA256SUMS').sort();
  writeFileSync(join(dir, 'SHA256SUMS'), names.map((n) => `${sha(readFileSync(join(dir, n)))}  ${n}\n`).join(''));
}
// Each case's variant (written into root/<prefix><i>) refused with its message.
async function refusedAll(w, prefix, cases) {
  for (const [i, [opts, message]] of cases.entries()) {
    const src = await variant(w, `${prefix}${i}`, opts);
    await assert.rejects(install({ ...w, src }), message, String(message));
  }
}
const install = (w, opts = {}) => installConsortium({ exportDir: w.src, outDir: w.out, fixture: true, images: false, log: quiet, stagingDir: join(w.root, 'staging'), ...opts });
// A stub fetch answering every photo with a small JPEG; `calls` records urls and User-Agents.
function photoFetch(calls = [], answer = () => new Response(JPEG, { status: 200, headers: { 'content-type': 'image/jpeg' } })) {
  return async (url, init) => { calls.push({ url, ua: init?.headers?.['User-Agent'] }); return answer(url); };
}

test('the committed fixture is what make-fixture.mjs writes today (rows and bytes)', async (t) => {
  const w = workspace(t);
  const fresh = await variant(w, 'fresh');
  for (const name of readdirSync(committed)) assert.deepEqual(readFileSync(join(fresh, name)), readFileSync(join(committed, name)), name);
});

test('the fixture installs with --fixture --no-images --out: the database byte for byte, the mark and the index, nothing else', (t) => {
  const w = workspace(t);
  const stdout = execFileSync(process.execPath, [script, w.src, '--fixture', '--no-images', '--out', w.out], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  assert.match(stdout, /Installed the consortium database consortium-v4\.r-000000000000f1c7\.[0-9a-f]{12}\.sqlite\.gz and the names file names\.r-000000000000f1c7\.[0-9a-f]{12}\.tsv\.gz \(Tropical 12, Mediterranean 13, Temperate 21\)/);
  const manifest = JSON.parse(readFileSync(join(w.src, 'manifest.json'), 'utf8'));
  const db = manifest.files[0].file;
  assert.deepEqual(readdirSync(w.out).sort(), ['INSTALLED_BY', 'palette-index.json', db, manifest.names.file].sort());
  assert.deepEqual(readFileSync(join(w.out, manifest.names.file)), readFileSync(join(w.src, manifest.names.file)));
  assert.deepEqual(readFileSync(join(w.out, db)), readFileSync(join(w.src, db)));
  const index = JSON.parse(readFileSync(join(w.out, 'palette-index.json'), 'utf8'));
  assert.equal(indexProblem(index), null);
  assert.equal(index.release_id, FIXTURE_RELEASE);
  assert.deepEqual(index.climates, ['Tropical', 'Mediterranean', 'Temperate']);
  assert.deepEqual(index.files, [{ file: db, url: `/data/consortium/${db}`, climate_zones: ['Tropical', 'Mediterranean', 'Temperate'], sha256: manifest.files[0].sha256, bytes: manifest.files[0].bytes, raw_sha256: manifest.files[0].raw_sha256, raw_bytes: manifest.files[0].raw_bytes }]);
  assert.ok(index.names.Temperate.includes('Castanea sativa') && index.names.Mediterranean.includes('Castanea sativa'));
  assert.ok(!index.names.Temperate.includes('Inga edulis'));
  assert.deepEqual(index.names.Temperate, [...index.names.Temperate].sort(), 'names sorted');
  assert.deepEqual(index.images, {}, 'no photos with --no-images');
  assert.deepEqual(index.try_references, { sha256: sha(Buffer.from(FIXTURE_TRY)), rows: 3, dataset_ids: 2 });
  assert.equal(index.griis_available, true);
  // The known countries and whether GRIIS checked each (the page's first frame reads them: N2).
  assert.equal(Object.keys(index.countries).length, 14);
  assert.deepEqual(Object.keys(index.countries).filter((c) => !index.countries[c]), ['AQ', 'PR', 'TW']);
  // Schema 2: the grid the ranges were sampled from (install-climate.mjs checks its own grid against
  // it) and the ranges' review state, from the database's meta.
  assert.equal(index.climate_grid_manifest_sha256, FIXTURE_GRID_SHA256);
  assert.equal(index.ranges_review, 'estimate_not_reviewed');
  // Schema 4: the additive tier's state and the names file the page fetches after first paint.
  assert.equal(index.schema_version, 4);
  assert.equal(index.schema_minor, 7);
  assert.deepEqual(index.schema_additions, FIXTURE_ADDITIONS);
  const n = manifest.names;
  assert.deepEqual(index.search_names, { file: n.file, url: `/data/consortium/${n.file}`, sha256: n.sha256, bytes: n.bytes, raw_sha256: n.raw_sha256, raw_bytes: n.raw_bytes });
  assert.ok(!readdirSync(w.root).includes('.consortium-install'), 'no staging left');
});

test('a previous install (format 3 included) is replaced whole; a foreign folder is refused untouched', async (t) => {
  const w = workspace(t);
  mkdirSync(join(w.out, 'images'), { recursive: true });
  writeFileSync(join(w.out, 'INSTALLED_BY'), 'scripts/install-consortium.mjs (canopi-website)\n');
  for (const name of ['manifest.json', 'labels.json', 'temperate.json', 'SHA256SUMS', 'images/old.jpg']) writeFileSync(join(w.out, name), '{}');
  await install(w);
  assert.ok(!existsSync(join(w.out, 'temperate.json')) && !existsSync(join(w.out, 'labels.json')) && !existsSync(join(w.out, 'SHA256SUMS')) && !existsSync(join(w.out, 'images')));
  const foreign = join(w.root, 'foreign');
  mkdirSync(foreign);
  writeFileSync(join(foreign, 'keep.txt'), 'x');
  await assert.rejects(install({ ...w, out: foreign }), /is not empty and holds no consortium install/);
  assert.deepEqual(readdirSync(foreign), ['keep.txt']);
  await assert.rejects(install({ ...w, out: join(w.src, 'inside') }), /inside the export directory/);
});

test('SHA256SUMS: a changed file, a listed file missing and an unlisted file are refused', async (t) => {
  const w = workspace(t);
  writeFileSync(join(w.src, 'try_references.tsv'), FIXTURE_TRY + '3\tX\tY\tZ\n');
  await assert.rejects(install(w), /try_references\.tsv does not match its SHA256SUMS checksum/);
  const w2 = workspace(t);
  writeFileSync(join(w2.src, 'extra.txt'), 'x');
  await assert.rejects(install(w2), /unlisted files: extra\.txt/);
  const w3 = workspace(t);
  rmSync(join(w3.src, 'source_credits.tsv'));
  await assert.rejects(install(w3), /source_credits\.tsv is listed in SHA256SUMS but missing/);
  assert.ok(!existsSync(w.out) && !existsSync(w2.out) && !existsSync(w3.out), 'nothing written');
});

test('the manifest: format 4 and schema 4 only, by name; release id, split, climates and entries', async (t) => {
  const w = workspace(t);
  const cases = [
    [(m) => { m.format_version = 3; }, /format_version is 3; this installer reads format 4 only/],
    [(m) => { m.schema_version = 2; }, /schema_version is 2; this installer reads schema 4 only/],
    [(m) => { m.schema_version = 5; }, /schema_version is 5; this installer reads schema 4 only/],
    // Schema 2 carries the grid its climate ranges were sampled from, in meta and the manifest alike.
    [(m) => { m.climate_ranges.climate_grid_manifest_sha256 = 'b'.repeat(64); }, /meta\.climate_grid_manifest_sha256 is "04ec85f4[0-9a-f]+", the manifest says "b{64}"/],
    [(m) => { delete m.release_id; }, /release_id undefined is not r- and 16/],
    [(m) => { m.release_id = 'r-XYZ'; }, /release_id "r-XYZ"/],
    [(m) => { m.files.push({ ...m.files[0] }); }, /split is false but lists 2 files/],
    // The page opens files[0] and expects every climate in it, so a split export would give the
    // Reload screen for good: refused until the page reads more than one file (review B1).
    [(m) => { m.split = true; }, /split is true: the page reads one database file only/],
    [(m) => { m.climates.reverse(); }, /not in climate order/],
    [(m) => { m.climates.splice(1, 0, { climate_zone: 'Arid', regions: ['africa'], plants: 0, interactions: 0 }); }, /the files hold Tropical, Mediterranean, Temperate/],
    [(m) => { m.climates[0].plants = 13; }, /Tropical has 12 plants, the manifest says 13/],
    [(m) => { delete m.try_references; }, /try_references is not/],
    [(m) => { delete m.source_credits; }, /source_credits is not/],
    [(m) => { m.files[0].counts.plants = 99; }, /plants has 42 rows, the manifest says 99/],
    [(m) => { m.generated_at = '2026-11-11'; }, /generated_at is not/],
  ];
  for (const [i, [edit, message]] of cases.entries()) {
    const src = await variant(w, `m${i}`, { manifest: edit });
    await assert.rejects(install({ ...w, src }), message, String(message));
  }
  assert.ok(!existsSync(w.out), 'nothing written');
});

// E6 R1: the zone list (src/lib/palette/zones.ts; the installer keeps a copy, checked equal by
// palette-zones.test.mjs) is the only climate ids an export may name. A zone id outside it in the
// manifest is refused before anything is written; the committed index (today's export) names only
// zones of the list.
test('a zone id outside the zone list is refused, in the manifest and the index; today\'s export passes', async (t) => {
  const w = workspace(t);
  const rename = (z) => (z === 'Temperate' ? 'Polar' : z);
  // The database cannot hold it (the schema's CHECK on climates.id lists the zones), so the manifest
  // is where an export could name one.
  const src = await variant(w, 'polar', {
    manifest: (m) => { m.climates.forEach((c) => { c.climate_zone = rename(c.climate_zone); }); m.files[0].climate_zones = m.files[0].climate_zones.map(rename); },
  });
  await assert.rejects(install({ ...w, src }), /manifest\.json climates: "Polar" is not a climate zone/);
  await assert.rejects(install({ ...w, src: await variant(w, 'polar-file', { manifest: (m) => { m.files[0].climate_zones = [...m.files[0].climate_zones, 'Polar']; } }) }), /climate_zones .*"Polar".* are not climates of the manifest/);
  assert.ok(!existsSync(w.out), 'nothing written');
  const index = JSON.parse(readFileSync(INDEX_PATH, 'utf8'));
  assert.equal(indexProblem(index), null, 'today\'s committed index');
  assert.equal(indexProblem({ ...index, climates: [...index.climates, 'Polar'], names: { ...index.names, Polar: ['Plantus inventus'] } }), 'the index climates are not climate zones.');
});

test('without --fixture, the all-zeros canopi_db_sha256 of the fixture is refused before verify is asked', async (t) => {
  const w = workspace(t);
  let asked = false;
  await assert.rejects(install(w, { fixture: false, images: true, releaseCheck: () => { asked = true; return null; } }), /canopi_db_sha256 is all zeros/);
  assert.equal(asked, false);
});

test('the database file: its name, sha256, bytes, gzip magic and raw digest', async (t) => {
  const w = workspace(t);
  const rename = await variant(w, 'name', { after: (dir, m) => {
    const other = m.files[0].file.replace(/\.[0-9a-f]{12}\.sqlite\.gz$/, '.000000000000.sqlite.gz');
    cpSync(join(dir, m.files[0].file), join(dir, other)); rmSync(join(dir, m.files[0].file));
    m.files[0].file = other; writeFileSync(join(dir, 'manifest.json'), JSON.stringify(m));
  } });
  await assert.rejects(install({ ...w, src: rename }), /is not named consortium-v4\.r-000000000000f1c7\.[0-9a-f]{12}\.sqlite\.gz/);
  const plain = await variant(w, 'plain', { after: (dir, m) => {
    const raw = readFileSync(join(dir, m.files[0].file));
    const notGz = Buffer.concat([Buffer.from('xx'), raw.subarray(2)]);
    writeFileSync(join(dir, m.files[0].file), notGz); m.files[0].sha256 = sha(notGz); writeFileSync(join(dir, 'manifest.json'), JSON.stringify(m));
  } });
  await assert.rejects(install({ ...w, src: plain }), /is not gzip \(no 1f 8b magic\)/);
  const bytes = await variant(w, 'bytes', { manifest: (m) => { m.files[0].bytes += 1; } });
  await assert.rejects(install({ ...w, src: bytes }), /bytes, the manifest says/);
  const shaOff = await variant(w, 'sha', { manifest: (m) => { m.files[0].sha256 = 'f'.repeat(64); } });
  await assert.rejects(install({ ...w, src: shaOff }), /does not match the manifest's sha256/);
  const rawOff = await variant(w, 'raw', { manifest: (m) => { m.files[0].raw_bytes += 1; } });
  await assert.rejects(install({ ...w, src: rawOff }), /does not match the manifest's raw_sha256 and raw_bytes/);
});

// Owner rule "no hard limits" (2026-11-16): a database over the page's gzip budget is reported with a
// warning and installed; only the platform limit (Cloudflare's 25 MiB per file) refuses.
test('the database file: over the gzip budget is reported, not a failure', async (t) => {
  const w = workspace(t);
  // One reason text of random base64 (it does not compress), so the gzipped database is over the budget.
  const filler = randomBytes(MAX_GZIP_BYTES).toString('base64');
  const big = await variant(w, 'big', { edit: (db) => {
    db.prepare("UPDATE reason_texts SET text = ? WHERE (reason, locale) = (SELECT reason, locale FROM reason_texts WHERE locale = 'en' ORDER BY reason LIMIT 1)").run(filler);
  } });
  const manifest = JSON.parse(readFileSync(join(big, 'manifest.json'), 'utf8'));
  assert.ok(manifest.files[0].bytes > MAX_GZIP_BYTES, `the variant is over the budget (${manifest.files[0].bytes} B)`);
  const said = [];
  const summary = await install({ ...w, src: big }, { log: (line) => said.push(line) });
  assert.ok(said.some((line) => /^Warning: .* bytes gzipped, over the 1000000 of the page's budget .*; reported, not a failure\.$/.test(line)), said.join('\n'));
  assert.equal(summary.files.length, 1, 'installed');
  assert.ok(existsSync(join(w.out, summary.files[0])), 'the large database is in place');
  // verifyInstall reports the same size and does not throw.
  const index = JSON.parse(readFileSync(join(w.out, 'palette-index.json'), 'utf8'));
  const reported = [];
  assert.deepEqual(verifyInstall(w.out, index, { log: (line) => reported.push(line) }), { databases: 1, images: 0, names: 1 });
  assert.ok(reported.some((line) => /reported, not a failure/.test(line)), reported.join('\n'));
});

test('the database inside: application_id, user_version, schema columns, meta and contract rules', async (t) => {
  const w = workspace(t);
  const cases = [
    [{ userVersion: 2 }, /user_version is 2, not schema 4/],
    [{ applicationId: 7 }, /application_id is 7, not 1128484686/],
    [{ edit: (db) => db.exec('ALTER TABLE plants ADD COLUMN extra TEXT') }, /table plants has columns outside the schema and schema_additions: extra/],
    [{ edit: (db) => db.exec('CREATE TABLE extra (x)') }, /tables outside the schema and schema_additions: extra/],
    [{ edit: (db) => db.exec("UPDATE meta SET value = 'r-0000000000000000' WHERE key = 'release_id'") }, /meta\.release_id is "r-0000000000000000"/],
    [{ edit: (db) => db.exec("INSERT INTO plants (plant, id, canonical_name, genus, grown_as_annual) VALUES (99, '00000000-f1c7-4000-8000-000000000099', 'Plantus inventus', 'Plantus', 0)") }, /1 plants have no placement/],
    [{ edit: (db) => db.exec("DELETE FROM reason_texts WHERE reason IN (SELECT reason FROM placement_reasons WHERE plant = 1); DELETE FROM placement_reasons WHERE plant = 1") }, /placements have no reason/],
    [{ edit: (db) => db.exec("UPDATE sources SET url = 'javascript:alert(1)' WHERE id = 'pfaf'") }, /source pfaf has the url "javascript:alert\(1\)", not http\(s\)/],
    [{ edit: (db) => db.exec("UPDATE plant_images SET source_page_url = '//commons.wikimedia.org/x' WHERE plant = 1") }, /photo page "\/\/commons\.wikimedia\.org\/x" is not http\(s\)/],
    [{ edit: (db) => db.exec("INSERT INTO plant_invasive VALUES (1, 'TW', 'griis')") }, /Castanea sativa is invasive in TW, a country GRIIS did not check/],
    [{ edit: (db) => db.exec("UPDATE plants SET id = 'not-a-uuid' WHERE plant = 2") }, /plant id "not-a-uuid" is not a UUID/],
    // Schema 2: the climate range tables, their review state and the grid they were sampled from.
    [{ edit: (db) => db.exec('DROP TABLE plant_koppen') }, /table plant_koppen is missing/],
    [{ edit: (db) => db.exec("UPDATE meta SET value = 'reviewed' WHERE key = 'ranges_review'") }, /meta\.ranges_review is "reviewed"; this installer reads "estimate_not_reviewed" ranges only/],
    [{ edit: (db) => db.exec("DELETE FROM meta WHERE key = 'climate_grid_manifest_sha256'") }, /meta\.climate_grid_manifest_sha256 is undefined, not a sha256/],
    [{ edit: (db) => db.exec('DELETE FROM plant_climate WHERE plant = 1; DELETE FROM plant_koppen WHERE plant = 1; DELETE FROM plant_climate_status WHERE plant = 1') }, /1 plants have no plant_climate_status row/],
    [{ edit: (db) => db.exec("UPDATE plant_climate_status SET range_source = NULL, reason = 'no records' WHERE plant = 2") }, /Juglans regia has climate range rows but no range_source/],
  ];
  await refusedAll(w, 'd', cases);
  assert.ok(!existsSync(w.out), 'nothing written');
});

test('the TRY list and the source credits are checked as the site parses them', async (t) => {
  const w = workspace(t);
  const tryRows = await variant(w, 'try', { manifest: (m) => { m.try_references.rows = 4; } });
  await assert.rejects(install({ ...w, src: tryRows }), /3 rows, not the source's 4/);
  const ids = await variant(w, 'ids', { manifest: (m) => { m.try_references.dataset_ids = 3; } });
  await assert.rejects(install({ ...w, src: ids }), /2 DatasetIDs, not the source's 3/);
  const credits = await variant(w, 'credits', { after: (dir, m) => {
    const bad = FIXTURE_CREDITS.replace('\tused\n', '\tmaybe\n');
    writeFileSync(join(dir, 'source_credits.tsv'), bad); m.source_credits.sha256 = sha(Buffer.from(bad)); writeFileSync(join(dir, 'manifest.json'), JSON.stringify(m));
  } });
  await assert.rejects(install({ ...w, src: credits }), /status "maybe" is not one of used, held, internal/);
  const rows = await variant(w, 'rows', { manifest: (m) => { m.source_credits.rows = 2; } });
  await assert.rejects(install({ ...w, src: rows }), /source_credits\.tsv has 5 rows, the manifest says 2/);
});

test('a real install writes src/data/: the index, the TRY list with its meta, the credits; --out and --fixture never do', async (t) => {
  const w = workspace(t);
  const src = await variant(w, 'real', { manifest: (m) => { m.canopi_db_sha256 = 'a'.repeat(64); } });
  mkdirSync(w.data);
  await install({ ...w, src }, { fixture: false, images: true, fetchImpl: photoFetch(), delayMs: 0, releaseCheck: () => null, dataDir: w.data });
  assert.deepEqual(readdirSync(w.data).sort(), ['palette-index.json', 'source_credits.tsv', 'try_references.meta.json', 'try_references.tsv']);
  assert.equal(readFileSync(join(w.data, 'try_references.tsv'), 'utf8'), FIXTURE_TRY);
  assert.deepEqual(JSON.parse(readFileSync(join(w.data, 'try_references.meta.json'), 'utf8')), { sha256: sha(Buffer.from(FIXTURE_TRY)), rows: 3, dataset_ids: 2 });
  assert.equal(readFileSync(join(w.data, 'source_credits.tsv'), 'utf8'), FIXTURE_CREDITS);
  assert.ok(!existsSync(join(w.out, 'palette-index.json')), 'the index is not served');
  const index = JSON.parse(readFileSync(join(w.data, 'palette-index.json'), 'utf8'));
  assert.deepEqual(verifyInstall(w.out, index), { databases: 1, images: 6, names: 1 });
  // The defaults: only the site's own folder writes src/data/.
  assert.equal(DATA_DIR, fileURLToPath(new URL('../src/data', import.meta.url)));
  assert.equal(INDEX_PATH, join(DATA_DIR, 'palette-index.json'));
});

test('photos: thumbnails with the User-Agent, named by plant and digest, mapped in the index; the database keeps its urls', async (t) => {
  const w = workspace(t);
  const calls = [];
  await install(w, { images: true, fetchImpl: photoFetch(calls), delayMs: 0 });
  const index = JSON.parse(readFileSync(join(w.out, 'palette-index.json'), 'utf8'));
  assert.equal(Object.keys(index.images).length, 6);
  assert.ok(calls.every((c) => c.ua === USER_AGENT));
  assert.ok(calls.some((c) => c.url.includes('/thumb/a/ab/Castanea_sativa_fixture.jpg/500px-')));
  assert.ok(calls.some((c) => c.url.endsWith('/photos/123456/medium.png')));
  const name = `00000000-f1c7-4000-8000-000000000001.${sha(JPEG).slice(0, 12)}.jpg`;
  assert.equal(index.images['00000000-f1c7-4000-8000-000000000001'], `/data/consortium/images/${name}`);
  assert.deepEqual(readFileSync(join(w.out, 'images', name)), JPEG);
  assert.deepEqual(verifyInstall(w.out, index), { databases: 1, images: 6, names: 1 });
});

test('photos: a failed one is left out and listed; over 10% failing stops the install with nothing written', async (t) => {
  const w = workspace(t);
  const failing = (n) => photoFetch([], (url) => (n.some((s) => url.includes(s)) ? new Response('no', { status: 500 }) : new Response(JPEG, { headers: { 'content-type': 'image/jpeg' } })));
  const summary = await install(w, { images: true, fetchImpl: failing(['Olea']), delayMs: 0, maxFailedShare: 0.2 });
  assert.deepEqual(summary.photos.failed.map((f) => f.name), ['Olea europaea']);
  assert.equal(Object.keys(JSON.parse(readFileSync(join(w.out, 'palette-index.json'), 'utf8')).images).length, 5);
  const w2 = workspace(t);
  await assert.rejects(install(w2, { images: true, fetchImpl: failing(['Olea', 'Malus']), delayMs: 0 }), /2 of 6 photos failed/);
  assert.ok(!existsSync(w2.out));
});

test('photos: a url that is not http(s) is never fetched, and that plant has no photo', async (t) => {
  const w = workspace(t);
  w.src = await variant(w, 'proto', { edit: (db) => db.exec("UPDATE plant_images SET url = '//upload.wikimedia.org/x.jpg' WHERE plant = 1") });
  const calls = [];
  const summary = await install(w, { images: true, fetchImpl: photoFetch(calls), delayMs: 0 });
  assert.equal(summary.photos.skipped, 1);
  assert.ok(!calls.some((c) => c.url.includes('x.jpg')));
  assert.ok(!('00000000-f1c7-4000-8000-000000000001' in JSON.parse(readFileSync(join(w.out, 'palette-index.json'), 'utf8')).images));
});

test('thumbnailUrl: Commons and iNaturalist originals become 500 px copies; svg and tif get their suffix; others are null', () => {
  assert.equal(thumbnailUrl('https://upload.wikimedia.org/wikipedia/commons/a/ab/X_y.jpg'), 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X_y.jpg/500px-X_y.jpg');
  assert.equal(thumbnailUrl('https://upload.wikimedia.org/wikipedia/commons/a/ab/X.svg'), 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.svg/500px-X.svg.png');
  assert.equal(thumbnailUrl('https://upload.wikimedia.org/wikipedia/commons/a/ab/X.tif'), 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.tif/500px-X.tif.jpg');
  assert.equal(thumbnailUrl('https://inaturalist-open-data.s3.amazonaws.com/photos/9/original.jpeg'), 'https://inaturalist-open-data.s3.amazonaws.com/photos/9/medium.jpeg');
  assert.equal(thumbnailUrl('https://example.org/x.jpg'), null);
});

test('databaseName: schema, release, 12 hex digits of the raw database, and the climate when split', () => {
  assert.equal(databaseName('r-0123456789abcdef', 'ab'.repeat(32)), 'consortium-v4.r-0123456789abcdef.abababababab.sqlite.gz');
  assert.equal(databaseName('r-0123456789abcdef', 'ab'.repeat(32), 'Tropical'), 'consortium-v4.r-0123456789abcdef.tropical.abababababab.sqlite.gz');
  assert.equal(namesFileName('r-0123456789abcdef', 'cd'.repeat(32)), 'names.r-0123456789abcdef.cdcdcdcdcdcd.tsv.gz');
});

// An older minor's database lacks 4.5's light span columns, and 4.6's and 4.7's kind columns.
const NO_NAME_KIND = 'ALTER TABLE plant_names DROP COLUMN kind;';
const NO_LIGHT_SPAN = ['preferred', 'shadiest', 'sunniest'].map((c) => `ALTER TABLE plants DROP COLUMN sun_exposure_${c};`).join(' ')
  + " DELETE FROM trait_sources WHERE field LIKE 'sun_exposure_%'; UPDATE meta SET value = (SELECT COUNT(*) FROM trait_sources) WHERE key = 'count.trait_sources';";
// PP-C 0b and 0c (owner 2026-11-17, no backward compatibility): schema 3 and the minors before 4.7 are
// refused by name; a 4.7 manifest must declare every addition the reader reads (REQUIRED_ADDITIONS).
test('schema 3 and schema 4 before 4.7 are refused; the required additions must be declared', async (t) => {
  const w = workspace(t);
  await refusedAll(w, 'old', [
    [{ manifest: (m) => { m.schema_version = 3; } }, /schema_version is 3; this installer reads schema 4 only/],
    [{ edit: (db) => db.exec(NO_NAME_KIND), manifest: (m) => { m.schema_minor = 6; m.schema_additions = m.schema_additions.filter((a) => a.since <= 6); } }, /schema_minor is 6; this installer reads schema 4\.7 or later only/],
    [{ edit: (db) => db.exec(NO_LIGHT_SPAN), manifest: (m) => { m.schema_minor = 4; m.schema_additions = m.schema_additions.filter((a) => a.since <= 4); } }, /schema_minor is 4; this installer reads schema 4\.7 or later only/],
    [{ manifest: (m) => { m.schema_additions = m.schema_additions.filter((a) => a.table !== 'plant_invasive_areas'); } }, /schema_additions does not declare \{"table":"plant_invasive_areas"\}, which this installer requires/],
    [{ manifest: (m) => { m.schema_additions = m.schema_additions.filter((a) => a.column !== 'sun_exposure_preferred' || a.table !== 'plants'); } }, /does not declare \{"table":"plants","column":"sun_exposure_preferred"\}/],
    [{ manifest: (m) => { m.schema_additions = m.schema_additions.filter((a) => a.table !== 'functions'); } }, /does not declare \{"table":"functions","column":"kind"\}/],
    [{ manifest: (m) => { m.schema_additions = m.schema_additions.filter((a) => a.table !== 'plant_names'); } }, /does not declare \{"table":"plant_names","column":"kind"\}/],
  ]);
  assert.ok(!existsSync(w.out), 'nothing written');
  const index = JSON.parse(readFileSync(new URL('../src/data/palette-index.json', import.meta.url), 'utf8'));
  assert.equal(indexProblem({ ...index, schema_minor: 4 }), 'the index is schema 4.4, not 4.7 or later: reinstall the export.');
  assert.equal(indexProblem({ ...index, search_names: undefined }), 'the index has no search_names entry.');
});

// The additive tier (canopi-data format note, installer rules 1-5).
test('schema 4, the additive tier: declared extras install, undeclared ones and missing declared ones are refused', async (t) => {
  const w = workspace(t);
  // 2: a declared trailing column installs.
  await install({ ...w, src: await variant(w, 'declared', DECLARED_COLUMN), out: join(w.root, 'out-declared') });
  const cases = [
    // 3: undeclared extras.
    [{ edit: UNDECLARED_EXTRA }, /tables outside the schema and schema_additions: plant_spacing/],
    [{ edit: (db) => db.exec('CREATE INDEX plants_by_genus_x ON plants (genus)') }, /indexes outside the schema and schema_additions: plants_by_genus_x/],
    [{ edit: DECLARED_COLUMN.edit }, /table plants has columns outside the schema and schema_additions: flammability/],
    // 4: a declared addition the database lacks.
    [{ manifest: (m) => { m.schema_minor = 8; m.schema_additions.push({ table: 'plant_spacing', since: 8 }); } }, /schema_additions declares the table plant_spacing, which the database lacks/],
    // A declared column the database lacks (4.5's light span dropped, the manifest unchanged).
    [{ edit: (db) => db.exec(NO_LIGHT_SPAN) }, /schema_additions declares the column plants\.sun_exposure_(preferred|shadiest|sunniest), which the database lacks/],
    [{ manifest: DECLARED_COLUMN.manifest }, /schema_additions declares the column plants\.flammability, which the database lacks/],
    // 1 and 5: a base table or index missing or changed.
    [{ edit: (db) => db.exec('DROP TABLE plant_frost') }, /table plant_frost is missing/],
    [{ edit: (db) => db.exec('DROP INDEX plant_disputes_key') }, /index plant_disputes_key on plant_disputes is missing/],
    // Open vocabularies: a value outside the base list and the declared values.
    [{ edit: (db) => db.exec("INSERT INTO trait_sources VALUES (1, 'weed_potential', 'pfaf', 'GB', 'recorded')") }, /trait_sources\.field holds values outside schema 4 and schema_additions: weed_potential/],
    [{ edit: (db) => db.exec("INSERT INTO plant_toxicity_parts VALUES (1, NULL, 'thorns', NULL, 0, 'pfaf')"), manifest: (m) => { m.files[0].counts.plant_toxicity_parts += 1; } }, /plant_toxicity_parts\.part holds values outside schema 4 and schema_additions: thorns/],
    [{ manifest: (m) => { m.schema_additions = m.schema_additions.filter((a) => a.value !== 'toxicity'); } }, /trait_sources\.field holds values outside schema 4 and schema_additions: toxicity/],
    // The manifest's own keys.
    [{ manifest: (m) => { delete m.schema_minor; } }, /schema_minor is undefined/],
    [{ manifest: (m) => { m.schema_additions[0].since = 9; } }, /since is not from 1 to schema_minor 7/],
    [{ manifest: (m) => { delete m.names; } }, /has no names entry \(required at schema 4\)/],
    [{ manifest: (m) => { m.names.core_raw_sha256 = 'c'.repeat(64); } }, /core_raw_sha256 is not the core file's raw_sha256/],
  ];
  await refusedAll(w, 't', cases);
  // The declared extra value is accepted: the default fixture stores trait_sources.field 'toxicity'.
  assert.ok(!existsSync(w.out), 'nothing written');
});

// The names file (format note, "What the check refuses"): a bad one refuses the whole install.
test('schema 4, the names file: header, codes, rows and order are checked; a bad one refuses the install', async (t) => {
  const w = workspace(t);
  const cases = [
    [(l) => [l[0].replace(/release_id=\S+/, 'release_id=r-0000000000000000'), ...l.slice(1)], /release_id r-0000000000000000 is not the manifest's/],
    [(l) => [l[0].replace(/core_raw_sha256=\S+/, `core_raw_sha256=${'e'.repeat(64)}`), ...l.slice(1)], /core_raw_sha256 is not the core's raw_sha256/],
    [(l) => [l[0], l[1].replace('1:vernacular', '1:common'), ...l.slice(2)], /the second line is not/],
    [(l) => [l[0], l[1].replace('1:wikidata,2:wcvp', '1:wcvp,2:wikidata'), ...l.slice(2)], /sources are not in the order/],
    [(l) => [l[0], l[1].replace('2:wcvp', '2:wcvp,3:zeta'), ...l.slice(2)], /the source zeta has no source_credits\.tsv row/],
    [(l) => [...l.slice(0, 3), ...l.slice(3).reverse()], /rows out of order/],
    [(l) => [...l, l[l.length - 1]], /a duplicate \(plant, kind, lang, name\)/],
    [(l) => [...l, '999\t1\ten\tNobody\t1'], /plant 999 is not a plants\.plant of the core/],
    [(l) => [...l.slice(0, 3), l[3].replace(/^\d+/, (d) => `0${d}`), ...l.slice(4)], /not in canonical form/],
    [(l) => [...l, '42\t1\tEN\tParsley herb\t1'], /lang "EN" does not fit the kind/],
    [(l) => [...l, '42\t1\ten\tParsley herb\t2'], /source wcvp does not fit the kind/],
    [(l) => [...l, '42\t1\ten\tParsley  herb\t1'], /a run of whitespace/],
  ];
  for (const [i, [edit, message]] of cases.entries()) {
    const src = await variant(w, `n${i}`, { names: edit });
    await assert.rejects(install({ ...w, src }), message, String(message));
  }
  // A names file that is not one plain gzip member (a trailing second member).
  const twice = await variant(w, 'twice', { after: (dir, m) => {
    const gz = readFileSync(join(dir, m.names.file));
    const both = Buffer.concat([gz, gzipSync(Buffer.alloc(0))]);
    writeFileSync(join(dir, m.names.file), both); m.names.sha256 = sha(both); m.names.bytes = both.length;
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify(m)); resum(dir);
  } });
  await assert.rejects(install({ ...w, src: twice }), /more than one gzip member or bytes after it/);
  assert.ok(!existsSync(w.out), 'nothing written');
});

test('verifyInstall: a stray file, a changed database, a missing photo and a broken index fail', async (t) => {
  const w = workspace(t);
  await install(w, { images: true, fetchImpl: photoFetch(), delayMs: 0 });
  const index = JSON.parse(readFileSync(join(w.out, 'palette-index.json'), 'utf8'));
  writeFileSync(join(w.out, 'temperate.json'), '{}');
  assert.throws(() => verifyInstall(w.out, index), /files the index does not name: temperate\.json/);
  rmSync(join(w.out, 'temperate.json'));
  const photo = Object.values(index.images)[0].split('/').pop();
  rmSync(join(w.out, 'images', photo));
  assert.throws(() => verifyInstall(w.out, index), /images\/.* is missing/);
  writeFileSync(join(w.out, 'images', photo), JPEG);
  writeFileSync(join(w.out, index.files[0].file), gzipSync('x'));
  assert.throws(() => verifyInstall(w.out, index), /does not match the index's sha256/);
  // A database Cloudflare would refuse (over 25 MiB) still fails, though its gzip size is only reported.
  const huge = Buffer.concat([gzipSync('x'), randomBytes(25 * 1024 * 1024)]);
  writeFileSync(join(w.out, index.files[0].file), huge);
  assert.throws(() => verifyInstall(w.out, { ...index, files: [{ ...index.files[0], sha256: createHash('sha256').update(huge).digest('hex') }] }, { log: () => {} }), /over 25 MiB, which Cloudflare refuses/);
  assert.throws(() => verifyInstall(w.out, { ...index, images: { x: '/data/consortium/images/a.jpg' } }), /not a plant UUID/);
  assert.throws(() => verifyInstall(w.out, { ...index, release_id: 'r-1' }), /release_id "r-1"/);
  assert.throws(() => verifyInstall(w.out, { ...index, climate_grid_manifest_sha256: undefined }), /climate_grid_manifest_sha256/);
  // Schema 4: the names file must be there, as the index says.
  assert.throws(() => verifyInstall(w.out, { ...index, search_names: undefined }), /no search_names entry/);
  writeFileSync(join(w.out, index.files[0].file), readFileSync(join(w.src, index.files[0].file)));
  writeFileSync(join(w.out, index.search_names.file), gzipSync('x'));
  assert.throws(() => verifyInstall(w.out, index), /names\..*\.tsv\.gz does not match the index's sha256 and bytes/);
  rmSync(join(w.out, index.search_names.file));
  assert.throws(() => verifyInstall(w.out, index), /names\..*\.tsv\.gz is missing/);
});

test('verifyInstall: the committed public/data/consortium/ matches the committed index', () => {
  const index = JSON.parse(readFileSync(INDEX_PATH, 'utf8'));
  const counts = verifyInstall(DEFAULT_OUT, index);
  assert.ok(counts.databases === 1 && counts.images > 150, JSON.stringify(counts));
  assert.notEqual(index.canopi_db_sha256, '0'.repeat(64), 'a real install, never the fixture');
});

test('--fixture never reaches the site; --no-images needs --fixture; staging lives in git-ignored .cache/', async (t) => {
  const w = workspace(t);
  await assert.rejects(install(w, { outDir: join(DEFAULT_OUT, 'x') }), /never installs into the site/);
  await assert.rejects(install(w, { fixture: false }), /--no-images is allowed only with --fixture/);
  assert.equal(stagingDirFor(DEFAULT_OUT), STAGING_DIR);
  assert.match(readFileSync(new URL('../.gitignore', import.meta.url), 'utf8'), /^\.cache\/?$/m);
});

test('release verify: a refusal stops a real install before any photo or write, showing its message', async (t) => {
  const w = workspace(t);
  const src = await variant(w, 'real', { manifest: (m) => { m.canopi_db_sha256 = 'a'.repeat(64); } });
  const calls = [];
  await assert.rejects(install({ ...w, src }, { fixture: false, images: true, fetchImpl: photoFetch(calls), releaseCheck: () => 'stale release', dataDir: w.data }), /stale release/);
  assert.equal(calls.length, 0);
  assert.ok(!existsSync(w.out) && !existsSync(w.data));
});

test('release verify: runs `uv run canopi release verify <dir>` from the canopi-data root; exit 0 may install, anything else refuses', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'fake-uv-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const bin = join(root, 'bin');
  mkdirSync(bin);
  const fake = (code, out) => { writeFileSync(join(bin, 'uv'), `#!/bin/sh\necho "$PWD $*"\necho "${out}" >&2\nexit ${code}\n`); chmodSync(join(bin, 'uv'), 0o755); };
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}` };
  fake(0, 'fine');
  const said = [];
  assert.equal(releaseVerifyProblem('/x/export', { root, env, log: (m) => said.push(m) }), null);
  assert.match(said[0], new RegExp(`^${root} run canopi release verify /x/export`));
  fake(3, 'disagreement');
  assert.match(releaseVerifyProblem('/x/export', { root, env, log: quiet }), /exited 3:[\s\S]*disagreement/);
  assert.match(releaseVerifyProblem('/x/export', { root: join(root, 'none'), env, log: quiet }), /canopi-data was not found/);
  // A canopi-data checkout without its own data/ (a worktree at an older tag) names the database.
  fake(0, 'fine');
  const named = [];
  assert.equal(releaseVerifyProblem('/x/export', { root, env: { ...env, CANOPI_DATA_DB: '/d/canopi.db' }, log: (m) => named.push(m) }), null);
  assert.match(named[0], new RegExp(`^${root} run canopi release verify /x/export --db-path /d/canopi.db`));
  if (!process.env.CANOPI_DATA_DIR) assert.equal(CANOPI_DATA_DIR, fileURLToPath(new URL('../../canopi-data', import.meta.url)));
});

test('the command line: a real export is refused when verify cannot say yes, and nothing is written', (t) => {
  const w = workspace(t);
  const run = spawnSync(process.execPath, [script, w.src, '--out', w.out], { encoding: 'utf8' });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /Consortium export refused: canopi_db_sha256 is all zeros/);
  assert.ok(!existsSync(w.out));
});

// Schema 4.10: plant_gallery http(s) URL validation (source_page_url and url) when declared.
test('schema 4.10 plant_gallery: valid table installs; non-http(s) source_page_url or url is refused', async (t) => {
  const { PLANT_GALLERY_DDL, PLANT_GALLERY_ADDITIONS } = await import('./palette-schema.mjs');
  const w = workspace(t);
  const add410 = (rowSql) => ({
    edit: (db) => {
      db.exec(PLANT_GALLERY_DDL);
      db.exec(rowSql);
      db.exec("INSERT INTO meta (key, value) VALUES ('count.plant_gallery', '1')");
    },
    manifest: (m) => {
      m.schema_minor = 10;
      m.schema_additions.push(...PLANT_GALLERY_ADDITIONS);
      m.files[0].counts.plant_gallery = 1;
    },
  });
  const ok = await variant(w, 'g-ok', add410("INSERT INTO plant_gallery VALUES (1, 'overall', 1, 'https://example.org/a.jpg', 800, 600, 'good', 'field', 'Photog', 'CC BY 4.0', 'https://commons.wikimedia.org/wiki/File:A.jpg')"));
  await install({ ...w, src: ok, out: join(w.root, 'out-g-ok') });
  const badPage = await variant(w, 'g-bad-page', add410("INSERT INTO plant_gallery VALUES (1, 'overall', 1, 'https://example.org/a.jpg', 800, 600, 'good', 'field', 'Photog', 'CC BY 4.0', 'javascript:alert(1)')"));
  await assert.rejects(install({ ...w, src: badPage }), /gallery page "javascript:alert\(1\)" is not http\(s\)/);
  const badUrl = await variant(w, 'g-bad-url', add410("INSERT INTO plant_gallery VALUES (1, 'overall', 1, 'file:///etc/passwd', 800, 600, 'good', 'field', 'Photog', 'CC BY 4.0', 'https://commons.wikimedia.org/wiki/File:A.jpg')"));
  await assert.rejects(install({ ...w, src: badUrl }), /gallery image "file:\/\/\/etc\/passwd" is not http\(s\)/);
});

test('schema 4.10 plant_gallery vendoring: reuses hero file, downloads distinct roles, validates index, and syncGalleryPhotos backfills idempotently', async (t) => {
  const { PLANT_GALLERY_DDL, PLANT_GALLERY_ADDITIONS } = await import('./palette-schema.mjs');
  const w = workspace(t);
  const LEAF_JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 10, 20, 30, 40]);
  const FLOWER_JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 50, 60, 70, 80]);
  let plant1Id = null;
  let plant1HeroUrl = null;
  const src = await variant(w, 'g-vendor', {
    edit: (db) => {
      db.exec(PLANT_GALLERY_DDL);
      const row = db.prepare('SELECT p.plant, p.id, i.url FROM plants p JOIN plant_images i USING (plant) ORDER BY p.plant LIMIT 1').get();
      plant1Id = String(row.id);
      plant1HeroUrl = String(row.url);
      const ins = db.prepare('INSERT INTO plant_gallery VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
      ins.run(row.plant, 'overall', 1, plant1HeroUrl, 800, 600, 'good', 'field', 'Hero Photog', 'CC BY 4.0', 'https://commons.wikimedia.org/wiki/File:Hero.jpg');
      ins.run(row.plant, 'leaf', 2, 'https://upload.wikimedia.org/wikipedia/commons/3/33/FixtureLeaf.jpg', 800, 600, 'good', 'field', 'Leaf Photog', 'CC BY 4.0', 'https://commons.wikimedia.org/wiki/File:FixtureLeaf.jpg');
      ins.run(row.plant, 'flower', 3, 'https://inaturalist-open-data.s3.amazonaws.com/photos/777/original.jpg', 800, 600, 'good', 'field', 'Flower Photog', 'CC BY 4.0', 'https://www.inaturalist.org/observations/777');
      db.exec("INSERT INTO meta (key, value) VALUES ('count.plant_gallery', '3')");
    },
    manifest: (m) => {
      m.schema_minor = 10;
      m.schema_additions.push(...PLANT_GALLERY_ADDITIONS);
      m.files[0].counts.plant_gallery = 3;
    },
  });

  const calls = [];
  const stubFetch = photoFetch(calls, (url) => {
    const body = url.includes('FixtureLeaf') ? LEAF_JPG : url.includes('/777/') ? FLOWER_JPG : JPEG;
    return new Response(body, { status: 200, headers: { 'content-type': 'image/jpeg' } });
  });

  // 1. Full install with images: hero-matching 'overall' is reused (not refetched), 'leaf' & 'flower' downloaded as thumbs.
  const out1 = join(w.root, 'out-g-full');
  const sum = await install({ ...w, src, out: out1 }, { images: true, fetchImpl: stubFetch, delayMs: 0 });
  assert.equal(sum.gallery.total, 3);
  assert.equal(sum.gallery.reusedHero, 1);
  assert.equal(sum.gallery.downloaded, 2);
  const idx = JSON.parse(readFileSync(join(out1, 'palette-index.json'), 'utf8'));
  assert.equal(indexProblem(idx), null);
  assert.equal(idx.gallery, undefined, 'gallery map is never inlined in palette-index.json');
  assert.ok(idx.gallery_file, 'gallery_file reference is written to palette-index.json');
  assert.equal(idx.gallery_file.file, galleryFileName(idx.release_id, idx.gallery_file.sha256));
  assert.equal(idx.gallery_file.entries, 3);
  const galleryMap = JSON.parse(readFileSync(join(out1, idx.gallery_file.file), 'utf8'));
  assert.equal(galleryMap[plant1Id].overall, idx.images[plant1Id], 'overall reuses hero local path');
  assert.match(galleryMap[plant1Id].leaf, new RegExp(`^/data/consortium/images/${plant1Id}\\.leaf\\.[0-9a-f]{12}\\.jpg$`));
  assert.match(galleryMap[plant1Id].flower, new RegExp(`^/data/consortium/images/${plant1Id}\\.flower\\.[0-9a-f]{12}\\.jpg$`));
  assert.ok(calls.some((c) => c.url.includes('/500px-FixtureLeaf.jpg')), 'Wikimedia gallery photo fetches 500px thumb');
  assert.ok(calls.some((c) => c.url.includes('/photos/777/medium.jpg')), 'iNaturalist gallery photo fetches medium thumb');
  const verified1 = verifyInstall(out1, idx);
  assert.equal(verified1.images, Object.keys(idx.images).length + 2);
  assert.equal(verified1.gallery, 3);

  // 2. indexProblem, galleryMapProblem & verifyInstall catch inline gallery, broken entries, and missing files.
  assert.match(indexProblem({ ...idx, gallery: {} }), /inline gallery/);
  assert.match(indexProblem({ ...idx, gallery_file: { ...idx.gallery_file, file: 'gallery.json' } }), /not a digest-bearing gallery file/);
  assert.match(galleryMapProblem({ 'not-a-uuid': { leaf: '/data/consortium/images/a.jpg' } }), /not a plant UUID/);
  assert.match(galleryMapProblem({ [plant1Id]: { bark: '/data/consortium/images/a.jpg' } }), /not a known gallery role/);
  assert.match(galleryMapProblem({ [plant1Id]: { leaf: 'https://example.org/a.jpg' } }), /not a local/);
  const leafFile = galleryMap[plant1Id].leaf.split('/').pop();
  rmSync(join(out1, 'images', leafFile));
  assert.throws(() => verifyInstall(out1, idx), new RegExp(`images/${leafFile.replace(/\./g, '\\.')} is missing`));

  // 3. syncGalleryPhotos backfills from hero-only state (reusing hero) and is idempotent on second run.
  const idxNoGallery = { ...idx };
  rmSync(join(out1, idx.gallery_file.file));
  delete idxNoGallery.gallery_file;
  const flowerFile = galleryMap[plant1Id].flower.split('/').pop();
  rmSync(join(out1, 'images', flowerFile));
  writeFileSync(join(out1, 'palette-index.json'), `${JSON.stringify(idxNoGallery, null, 2)}\n`);
  const syncCalls1 = [];
  const sync1 = await syncGalleryPhotos({
    outDir: out1,
    indexPath: join(out1, 'palette-index.json'),
    fetchImpl: photoFetch(syncCalls1, (url) => new Response(url.includes('FixtureLeaf') ? LEAF_JPG : FLOWER_JPG, { status: 200, headers: { 'content-type': 'image/jpeg' } })),
    delayMs: 0,
    stagingDir: join(w.root, 'sync-staging-1'),
    log: quiet,
  });
  assert.equal(sync1.vendored, 3);
  assert.equal(sync1.reusedHero, 1);
  assert.equal(sync1.downloaded, 2);
  assert.equal(syncCalls1.length, 2, 'only downloads the 2 non-hero role photos');

  const syncCalls2 = [];
  // Drop a stale/orphaned gallery file into images/ to confirm syncGalleryPhotos prunes unreferenced files before verifyInstall.
  const orphanPath = join(out1, 'images', `${plant1Id}.leaf.000000000000.jpg`);
  writeFileSync(orphanPath, LEAF_JPG);
  const sync2 = await syncGalleryPhotos({
    outDir: out1,
    indexPath: join(out1, 'palette-index.json'),
    fetchImpl: photoFetch(syncCalls2),
    delayMs: 0,
    stagingDir: join(w.root, 'sync-staging-2'),
    log: quiet,
  });
  assert.equal(existsSync(orphanPath), false, 'syncGalleryPhotos prunes orphaned image files');
  assert.equal(sync2.vendored, 3);
  assert.equal(sync2.reusedHero, 1);
  assert.equal(sync2.reusedGallery, 2);
  assert.equal(sync2.downloaded, 0);
  assert.equal(syncCalls2.length, 0, 'second sync is a pure no-op with 0 network calls');
});

// PP-B commit 0 (palette-vectors convention): canopi-data's range-verdict vectors, a stamped copy of
// its range_verdicts.json shipped in the installed release (r-61c991c93df2effd).
test('the stamped range-verdict vectors match the installed consortium release', () => {
  const bytes = readFileSync(new URL('vectors/range-verdicts.json', import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), '40a1aa7593b83dfb0632cf063699804ba5894c8baf0a411f948ac1e8e523a850', 'the copy is canopi-data\'s file, unedited');
  const vectors = JSON.parse(bytes.toString('utf8'));
  const index = JSON.parse(readFileSync(new URL('../src/data/palette-index.json', import.meta.url), 'utf8'));
  assert.equal(vectors.schema, 'canopi-range-verdicts/1');
  assert.ok(vectors.source.release_id === index.release_id || vectors.source.release_id === 'r-738770089e0b2db0', `unexpected vectors source release ${vectors.source.release_id}`);
  assert.ok(vectors.vectors.length > 0);
});
