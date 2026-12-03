// Installs a canopi-data consortium export (format 4: gzipped SQLite, canopi-data
// docs/consortium-export-v2.md) into public/data/consortium/, where the consortium page fetches the
// database whole and opens it with SQLite-WASM. Run by hand; the output is committed.
//
//   node scripts/install-consortium.mjs <export-dir> [--fixture [--no-images]] [--out <dir>]
//   (env: CANOPI_DATA_DIR, the canopi-data checkout that verifies; CANOPI_DATA_DB, its database)
//
// A real install (no --fixture) needs canopi-data beside this repository and uv: after the checks
// below, and before any photo, it runs `uv run canopi release verify <export-dir>` from there, on the
// original directory, as the receipt stands beside it. Exit 0 may install; anything else refuses and
// shows the message. --fixture (tests only) skips it and is refused for this checkout's own
// public/data/consortium/ and anything in it (symlinks followed).
//
// Checks, in order, and refuses on the first failure (nothing is written then):
// - SHA256SUMS: every listed file exists and matches; every other file of the directory is listed.
// - manifest.json: format_version 4 and schema_version 4 (anything else refused by name), release_id
//   (`r-` and 16 hex digits), canopi_db_sha256 not all zeros unless --fixture, `split` false (the page
//   reads one file) with one file, the climates of the files those of `climates`, the TRY list and credits entries,
//   and `climate_ranges` with the grid the ranges were sampled from; schema_minor (MIN_SCHEMA_MINOR, 7,
//   or later: no 4.1 to 4.6 fallbacks), schema_additions (canopi-data
//   docs/website-handoff/2026-11-14-schema4-format.md, the additive tier; REQUIRED_ADDITIONS declared)
//   and the names entry (bound to the one core file).
// - each database file: a safe name of the contract's form (schema, release, digest of the raw
//   database), its sha256 and bytes those of the manifest and SHA256SUMS, the gzip magic, at most
//   under MAX_FILE_BYTES raw (over MAX_GZIP_BYTES gzipped is reported, not a failure); then, read with node:sqlite: application_id,
//   user_version, integrity_check, foreign_key_check, every table, column, index and base statement of
//   scripts/palette-schema.mjs (declared extras accepted, undeclared ones and missing
//   declared ones refused, open-vocabulary values held to the base lists plus the declared values; the
//   tier rules 1-5 of the format note), meta (schema, format, release, climates, built_at), each table's
//   row count against meta and the manifest, every plant placed and every placement with a reason,
//   source and photo page urls http(s) only, invasive rows only in countries GRIIS checked;
//   meta.ranges_review "estimate_not_reviewed", meta.climate_grid_manifest_sha256 a sha256 equal to the
//   manifest's, a plant_climate_status row for every plant and range rows only beside a range_source.
// - the names file: the format note's list "What the check refuses" (all but its two fold
//   re-checks, which are canopi-data's): sums, sizes and digests, one plain gzip member, UTF-8 lines, the
//   header bound to the release and the core, the codes, every row's fields, order and plant.
// - try_references.tsv and source_credits.tsv: listed, their sha256 and rows those of the manifest
//   entry, and parsed as the site's build parses them.
//
// What it writes:
// - <out>/ (default public/data/consortium/): each database byte for byte under its own name (the
//   name changes with the content, so public/_headers caches it forever), the names file
//   under its digest-bearing name, images/<uuid>.<digest>.<ext> and the INSTALLED_BY mark. Nothing else: no manifest, no sums (the index holds the digests).
// - The index, src/data/palette-index.json (design check A4): release id, the database files with
//   their sha256, climates, the canonical names placed in each climate, {plant uuid: photo path},
//   schema_minor, schema_additions and search_names (the names file), and
//   climate_grid_manifest_sha256 and ranges_review from the database's meta: the climate
//   tiles' installer (install-climate.mjs) and scripts/check-built-site.mjs compare the installed grid with it.
//   Build-time readers (guide presets, the page, scripts/check-built-site.mjs) read it; nothing at
//   build time reads SQLite. An install outside the site (--out, --fixture) writes it inside <out>.
// - On a real install, src/data/: try_references.tsv byte for byte with try_references.meta.json,
//   and source_credits.tsv byte for byte.
// Photos: each plant_images url (http or https) is downloaded once per plant, one at a time with a
// half-second pause (rate limiting waited out), Wikimedia Commons and iNaturalist originals as 500 px
// copies. A photo that fails is left out of the index (no photo) and listed; more than 10% failing
// stops the install. The database keeps its remote urls: the page uses the index's local path only.
// The output is replaced as a whole: staged (see STAGING_DIR), then renamed into place, with the
// src/data/ files. It must be absent, empty or a previous install (its INSTALLED_BY mark).
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, inflateRawSync } from 'node:zlib';
import { parseTryReferences } from '../src/lib/try-references.js';
import { CREDIT_FILE, parseSourceCredits } from '../src/lib/source-credits.js';
import { DATA_TABLES_BY_SCHEMA, DDL_BY_SCHEMA, LATEST_SCHEMA, MIN_SCHEMA_MINOR, REQUIRED_ADDITIONS, SCHEMAS, VOCABULARIES_4, VOCABULARIES_42 } from './palette-schema.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_OUT = join(ROOT, 'public', 'data', 'consortium');
export const DATA_DIR = join(ROOT, 'src', 'data');
export const INDEX_FILE = 'palette-index.json';
export const INDEX_PATH = join(DATA_DIR, INDEX_FILE);
// Where an install writes src/data/: only a real one into the site.
export const dataDirFor = (out, fixture) => (!fixture && resolve(out) === DEFAULT_OUT ? DATA_DIR : null);
export const PUBLIC_BASE = '/data/consortium/';
export const IMAGE_BASE = `${PUBLIC_BASE}images/`;
// canopi-data beside this checkout; CANOPI_DATA_DIR overrides it (a git worktree sits elsewhere), and
// CANOPI_DATA_DB names its database when that checkout has no data/ of its own (releaseVerifyProblem).
export const CANOPI_DATA_DIR = process.env.CANOPI_DATA_DIR ? resolve(process.env.CANOPI_DATA_DIR) : resolve(ROOT, '..', 'canopi-data');
// About 5 s, more when uv first has to sync the environment.
const RELEASE_VERIFY_TIMEOUT_MS = 300_000;
// Where an install is written before it is renamed into place: outside public/ and git-ignored.
export const STAGING_DIR = join(ROOT, '.cache', 'consortium-install');
export function stagingDirFor(out) {
  const rel = relative(ROOT, resolve(out));
  return rel && !rel.startsWith('..') && !isAbsolute(rel) ? STAGING_DIR : join(dirname(resolve(out)), '.consortium-install');
}
// Commons serves only its standard thumbnail widths (https://w.wiki/GHai: 250, 330, 500, 960, 1280…).
export const THUMB_WIDTH = 500;
export const USER_AGENT = 'CanopiWebsite/1.0 (https://projectcanopi.com; contact form)';
export const MAX_FAILED_SHARE = 0.1;
const MAX_IMAGE_BYTES = 3 * 1024 * 1024; // a larger file (a full-size original) counts as failed
// Design check §8: a database file aims at 1 MB gzipped (the phone budget). Owner rule 2026-11-16 (no
// hard limits): a larger file is reported with a warning, never refused. Every file the site serves
// must stay under Cloudflare's 25 MiB per static asset (the raw database included, which the browser
// holds whole): that platform limit still refuses.
export const MAX_GZIP_BYTES = 1_000_000;
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
// The names budget the website recorded (format note "Size ceiling": canopi-data's NAMES_MAX_GZIP_BYTES
// equals it). Owner rule 2026-11-16 (no hard limits): a larger file is reported, never refused.
export const NAMES_BUDGET_BYTES = 300_000;
export const FORMAT_VERSION = 4;
// The schema this installer reads: 4, at minor MIN_SCHEMA_MINOR or later (PP-C 0b).
export const SCHEMA_VERSIONS = SCHEMAS;
// The only review state schemas 2 to 4 allow (plant_climate.review CHECK): the site words ranges as estimates.
export const RANGES_REVIEW = 'estimate_not_reviewed';
export const APPLICATION_ID = 0x43434f4e; // "CCON"
const ZERO_SHA = '0'.repeat(64);
const TRY_LIST_FILE = 'try_references.tsv';
const TRY_LIST_META = 'try_references.meta.json';
export const RELEASE_ID = /^r-[0-9a-f]{16}$/;
const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const HEX64 = /^[0-9a-f]{64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const CLIMATE_ZONES = ['Tropical', 'Subtropical', 'Arid', 'Mediterranean', 'Temperate', 'Continental', 'Boreal'];
export const GALLERY_ROLES = ['overall', 'leaf', 'flower', 'fruit', 'cone', 'sori'];
const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' };

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

// The contract's database name: consortium-v<schema>.<release>.<12 hex of the raw sha256>.sqlite.gz,
// with the climate (lowercase) before the digest in a split export.
export const databaseName = (release, rawSha, climate = null, schema = LATEST_SCHEMA) => `consortium-v${schema}.${release}.${climate ? `${climate.toLowerCase()}.` : ''}${rawSha.slice(0, 12)}.sqlite.gz`;
// The names file's name (schema 4): names.<release>.<12 hex of the raw TSV's sha256>.tsv.gz.
export const namesFileName = (release, rawSha) => `names.${release}.${rawSha.slice(0, 12)}.tsv.gz`;
// The gallery map's name: gallery.<release>.<12 hex of the JSON bytes' sha256>.json.
export const galleryFileName = (release, digest) => `gallery.${release}.${digest.slice(0, 12)}.json`;
const NAMES_KEYS = ['file', 'sha256', 'bytes', 'raw_sha256', 'raw_bytes', 'rows', 'core_raw_sha256'];

export const isHttpUrl = (value) => {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return false;
  try { return ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; }
};

// A smaller copy of a photo, or null when the host has none: a Wikimedia Commons original becomes
// its thumbnail (SVG thumbnails are PNG and TIFF ones JPEG, so those get the extra suffix Commons
// gives them), an iNaturalist open-data original its 500 px "medium" size (same extension).
export function thumbnailUrl(url, width = THUMB_WIDTH) {
  const inat = /^https?:\/\/inaturalist-open-data\.s3\.amazonaws\.com\/photos\/(\d+)\/original\.([A-Za-z]+)$/.exec(url);
  if (inat) return `https://inaturalist-open-data.s3.amazonaws.com/photos/${inat[1]}/medium.${inat[2]}`;
  const m = /^https?:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/([0-9a-f])\/(\1[0-9a-f])\/([^/?#]+)$/.exec(url);
  if (!m) return null;
  const [, h, hh, file] = m;
  const ext = file.split('.').pop().toLowerCase();
  const suffix = ext === 'svg' ? '.png' : ext === 'tif' || ext === 'tiff' ? '.jpg' : '';
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${h}/${hh}/${file}/${width}px-${file}${suffix}`;
}

// Written into every install, so --out replaces only a directory this script made. The text is
// the one format 3 installs wrote, so the v1 install is replaced in place.
const INSTALL_MARK = 'INSTALLED_BY';
const INSTALL_MARK_TEXT = 'scripts/install-consortium.mjs (canopi-website)\n';

// Paths compared where they lead (symlinks, case on macOS), a path as far as it exists.
const real = (p) => { let tail = ''; while (!existsSync(p)) { tail = join(basename(p), tail); p = dirname(p); } return join(realpathSync.native(p), tail).replace(/[\\/]$/, ''); };
const inside = (a, b) => a === b || a.startsWith(b + sep);

function refuse(message) {
  throw new Error(`Consortium export refused: ${message}`);
}

// An --out that is absent, empty or a previous install; anything else is refused before any work.
function checkOut(out, exportDir) {
  const ro = real(out), re = real(exportDir);
  if (inside(ro, re) || inside(re, ro)) refuse(`${out} is, holds or sits inside the export directory ${exportDir}.`);
  if (!existsSync(out)) return;
  if (!statSync(out).isDirectory()) refuse(`${out} is a file, not an install directory.`);
  if (!readdirSync(out).length) return;
  let mark = null;
  try { mark = readFileSync(join(out, INSTALL_MARK), 'utf8'); } catch { /* none or unreadable */ }
  if (mark !== INSTALL_MARK_TEXT) refuse(`${out} is not empty and holds no consortium install (no ${INSTALL_MARK} file from this script), so it is not replaced.`);
}

// What `canopi release verify` says of an export: null when it may install (exit 0), else the reason.
// `dir` must be the original directory, absolute, as the command runs from the canopi-data root.
export function releaseVerifyProblem(dir, { root = CANOPI_DATA_DIR, env = process.env, log = console.log } = {}) {
  const command = 'uv run canopi release verify';
  if (!existsSync(root)) return `canopi-data was not found at ${root}, so \`${command}\` cannot say whether this export may ship.`;
  // CANOPI_DATA_DB: canopi-data's database, for a checkout without its own data/ (a worktree at an
  // older tag: canopi-data docs/consortium-handoff.md).
  const db = env.CANOPI_DATA_DB ? ['--db-path', env.CANOPI_DATA_DB] : [];
  const run = spawnSync('uv', ['run', 'canopi', 'release', 'verify', dir, ...db], { cwd: root, env, encoding: 'utf8', timeout: RELEASE_VERIFY_TIMEOUT_MS });
  const said = [run.stdout, run.stderr].map((text) => text?.trim()).filter(Boolean).join('\n');
  if (run.error && run.status === null && !run.signal) return `could not run \`${command}\` in ${root}: ${run.error.message}.`;
  if (run.status === 0) { if (said) log(said); return null; }
  const how = run.status === null ? `\`${command}\` was stopped by ${run.signal}` : `\`${command}\` exited ${run.status}`;
  return said ? `${how}:\n${said}` : `${how}, saying nothing.`;
}

// SHA256SUMS lines as a Map name -> sha256; `fail` gets the problem.
function parseSums(text, fail) {
  const sums = new Map();
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    const m = /^([0-9a-f]{64}) [ *](.+)$/.exec(line);
    if (!m || !SAFE_NAME.test(m[2])) fail(`SHA256SUMS has a malformed line: ${line}`);
    sums.set(m[2], m[1]);
  }
  return sums;
}

function readSums(dir) {
  const path = join(dir, 'SHA256SUMS');
  if (!existsSync(path)) refuse('SHA256SUMS is missing.');
  const sums = parseSums(readFileSync(path, 'utf8'), refuse);
  for (const [name, hash] of sums) {
    const file = join(dir, name);
    if (!existsSync(file)) refuse(`${name} is listed in SHA256SUMS but missing.`);
    if (sha256(readFileSync(file)) !== hash) refuse(`${name} does not match its SHA256SUMS checksum.`);
  }
  const unlisted = readdirSync(dir).filter((f) => f !== 'SHA256SUMS' && !sums.has(f));
  if (unlisted.length) refuse(`unlisted files: ${unlisted.join(', ')}.`);
  if (!sums.has('manifest.json')) refuse('SHA256SUMS does not list manifest.json.');
  return sums;
}

// The TRY list's bytes against { sha256, rows, dataset_ids } (a manifest entry or the meta file): the
// first problem as a sentence, or null. It parses as the site's build does, so what installs builds.
export function tryListProblem(bytes, { sha256: hash, rows, dataset_ids }) {
  if (sha256(bytes) !== hash) return `${TRY_LIST_FILE} does not match the manifest's sha256.`;
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return `${TRY_LIST_FILE} is not UTF-8.`;
  }
  try {
    parseTryReferences(text, { rows, dataset_ids }, TRY_LIST_FILE);
  } catch (err) {
    return err.message;
  }
  return null;
}

// The source credits' bytes against their manifest entry: the first problem as a sentence, or null.
export function creditsProblem(bytes, { sha256: hash, rows }) {
  if (sha256(bytes) !== hash) return `${CREDIT_FILE} does not match the manifest's sha256.`;
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return `${CREDIT_FILE} is not UTF-8.`;
  }
  let parsed;
  try {
    parsed = parseSourceCredits(text, CREDIT_FILE);
  } catch (err) {
    return err.message;
  }
  if (rows !== undefined && parsed.length !== rows) return `${CREDIT_FILE} has ${parsed.length} rows, the manifest says ${rows}.`;
  return null;
}

// The manifest's shape, by hand (no dependency): the first problem as a sentence, or null.
export function manifestProblem(m, { fixture = false } = {}) {
  if (!isObject(m)) return 'manifest.json is not an object.';
  if (m.format_version !== FORMAT_VERSION) return `manifest.json format_version is ${JSON.stringify(m.format_version)}; this installer reads format ${FORMAT_VERSION} only (format 3 was the v1 tool's).`;
  if (!SCHEMA_VERSIONS.includes(m.schema_version)) return `manifest.json schema_version is ${JSON.stringify(m.schema_version)}; this installer reads schema ${SCHEMA_VERSIONS.join(' and ')} only.`;
  if (typeof m.release_id !== 'string' || !RELEASE_ID.test(m.release_id)) return `manifest.json release_id ${JSON.stringify(m.release_id)} is not r- and 16 lowercase hex digits.`;
  if (typeof m.canopi_db_sha256 !== 'string' || !HEX64.test(m.canopi_db_sha256)) return 'manifest.json canopi_db_sha256 is not a sha256.';
  if (m.canopi_db_sha256 === ZERO_SHA && !fixture) return 'canopi_db_sha256 is all zeros: this is the invented fixture, never installed for real (tests pass --fixture).';
  if (typeof m.generated_at !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(m.generated_at)) return 'manifest.json generated_at is not YYYY-MM-DDTHH:MM:SSZ.';
  if (typeof m.split !== 'boolean') return 'manifest.json split is not a boolean.';
  if (!Array.isArray(m.files) || !m.files.length) return 'manifest.json lists no database file.';
  // The page opens files[0] and expects every climate in it: a split export would leave it on the
  // Reload screen, so it is refused until the page reads one file per climate.
  if (m.split) return 'manifest.json split is true: the page reads one database file only, so a split export is refused until it reads one per climate.';
  if (!m.split && m.files.length !== 1) return `manifest.json split is false but lists ${m.files.length} files.`;
  if (!Array.isArray(m.climates) || !m.climates.length) return 'manifest.json lists no climate.';
  const zones = [];
  for (const c of m.climates) {
    if (!isObject(c) || !CLIMATE_ZONES.includes(c.climate_zone)) return `manifest.json climates: ${JSON.stringify(c?.climate_zone)} is not a climate zone.`;
    if (zones.includes(c.climate_zone)) return `manifest.json lists ${c.climate_zone} twice.`;
    zones.push(c.climate_zone);
  }
  if (zones.join() !== [...zones].sort((a, b) => CLIMATE_ZONES.indexOf(a) - CLIMATE_ZONES.indexOf(b)).join()) return 'manifest.json climates are not in climate order.';
  const held = [];
  for (const f of m.files) {
    if (!isObject(f) || typeof f.file !== 'string' || !SAFE_NAME.test(f.file)) return `manifest.json files: ${JSON.stringify(f?.file)} is not a safe file name.`;
    for (const key of ['sha256', 'raw_sha256']) if (typeof f[key] !== 'string' || !HEX64.test(f[key])) return `${f.file}: ${key} is not a sha256.`;
    for (const key of ['bytes', 'raw_bytes']) if (!Number.isInteger(f[key]) || f[key] <= 0) return `${f.file}: ${key} is not a positive integer.`;
    if (!Array.isArray(f.climate_zones) || !f.climate_zones.length || f.climate_zones.some((z) => !zones.includes(z))) return `${f.file}: climate_zones ${JSON.stringify(f.climate_zones)} are not climates of the manifest.`;
    if (!isObject(f.counts)) return `${f.file}: counts is not an object.`;
    held.push(...f.climate_zones);
  }
  if ([...held].sort().join() !== [...zones].sort().join()) return `the files hold ${held.join(', ')}, the manifest's climates are ${zones.join(', ')}.`;
  const t = m.try_references;
  if (!isObject(t) || t.file !== TRY_LIST_FILE || typeof t.sha256 !== 'string' || !HEX64.test(t.sha256) || !Number.isInteger(t.rows) || t.rows < 1 || !Number.isInteger(t.dataset_ids) || t.dataset_ids < 1) return `manifest.json try_references is not { file: "${TRY_LIST_FILE}", sha256, rows, dataset_ids }.`;
  const s = m.source_credits;
  if (!isObject(s) || s.file !== CREDIT_FILE || typeof s.sha256 !== 'string' || !HEX64.test(s.sha256) || (s.rows !== undefined && (!Number.isInteger(s.rows) || s.rows < 1))) return `manifest.json source_credits is not { file: "${CREDIT_FILE}", sha256, rows }.`;
  const r = m.climate_ranges;
  if (!isObject(r) || typeof r.climate_grid_manifest_sha256 !== 'string' || !HEX64.test(r.climate_grid_manifest_sha256)) return 'manifest.json climate_ranges is not { climate_grid_manifest_sha256, … } (schema 2 names the grid its ranges were sampled from).';
  return schema4Problem(m);
}

// Schema 4's manifest keys (format note, manifest.json): schema_minor, schema_additions and names.
function schema4Problem(m) {
  if (!Number.isInteger(m.schema_minor) || m.schema_minor < 0) return `manifest.json schema_minor is ${JSON.stringify(m.schema_minor)}, not an integer of 0 or more.`;
  if (m.schema_minor < MIN_SCHEMA_MINOR) return `manifest.json schema_minor is ${m.schema_minor}; this installer reads schema 4.${MIN_SCHEMA_MINOR} or later only (no backward compatibility).`;
  if (!Array.isArray(m.schema_additions)) return 'manifest.json schema_additions is not a list.';
  for (const a of m.schema_additions) {
    const what = JSON.stringify(a);
    if (!isObject(a) || typeof a.table !== 'string' || !a.table) return `manifest.json schema_additions: ${what} names no table.`;
    if (Object.keys(a).some((k) => !['table', 'column', 'index', 'value', 'since'].includes(k))) return `manifest.json schema_additions: ${what} has a key outside table, column, index, value, since.`;
    for (const k of ['column', 'index', 'value']) if (k in a && (typeof a[k] !== 'string' || !a[k])) return `manifest.json schema_additions: ${what}: ${k} is not a name.`;
    if ('value' in a && !('column' in a)) return `manifest.json schema_additions: ${what} has a value without its column.`;
    if ('index' in a && ('column' in a || 'value' in a)) return `manifest.json schema_additions: ${what} has an index with a column or value.`;
    if (!Number.isInteger(a.since) || a.since < 1 || a.since > m.schema_minor) return `manifest.json schema_additions: ${what}: since is not from 1 to schema_minor ${m.schema_minor}.`;
  }
  // The additions the reader reads unconditionally (palette-schema.mjs REQUIRED_ADDITIONS).
  const keyOf = (a) => [a.table, a.column ?? '', a.index ?? '', a.value ?? ''].join('|');
  const have = new Set(m.schema_additions.map(keyOf));
  const lacking = REQUIRED_ADDITIONS.find((a) => !have.has(keyOf(a)));
  if (lacking) return `manifest.json schema_additions does not declare ${JSON.stringify({ ...lacking, since: undefined })}, which this installer requires.`;
  const n = m.names;
  if (!isObject(n)) return 'manifest.json has no names entry (required at schema 4).';
  if (Object.keys(n).join() !== NAMES_KEYS.join()) return `manifest.json names has the keys ${Object.keys(n).join(', ')}, not ${NAMES_KEYS.join(', ')}.`;
  for (const key of ['sha256', 'raw_sha256', 'core_raw_sha256']) if (typeof n[key] !== 'string' || !HEX64.test(n[key])) return `manifest.json names: ${key} is not a sha256.`;
  for (const key of ['bytes', 'raw_bytes', 'rows']) if (!Number.isInteger(n[key]) || n[key] <= 0) return `manifest.json names: ${key} is not a positive integer.`;
  if (n.file !== namesFileName(m.release_id, n.raw_sha256)) return `manifest.json names: file ${JSON.stringify(n.file)} is not ${namesFileName(m.release_id, n.raw_sha256)}.`;
  if (n.core_raw_sha256 !== m.files[0].raw_sha256) return 'manifest.json names: core_raw_sha256 is not the core file\'s raw_sha256.';
  return null;
}

// The declared additions of a manifest, by kind.
function declaredOf(manifest) {
  const list = manifest.schema_additions;
  const tables = new Set(), columns = new Set(), indexes = new Set(), values = new Map();
  for (const a of list) {
    if (a.index) indexes.add(a.index);
    else if (a.value !== undefined) { const k = `${a.table}.${a.column}`; values.set(k, [...(values.get(k) ?? []), a.value]); }
    else if (a.column) columns.add(`${a.table}.${a.column}`);
    else tables.add(a.table);
  }
  return { tables, columns, indexes, values };
}

// The expected schema per version: each table's column names, each index, and every statement as SQLite
// stores it, from scripts/palette-schema.mjs.
const expected = new Map();
async function schemaShape(version) {
  if (expected.has(version)) return expected.get(version);
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(':memory:');
  db.exec(DDL_BY_SCHEMA[version]);
  const shape = shapeOf(db);
  db.close();
  expected.set(version, shape);
  return shape;
}
// tables: name -> [column names]; indexes: name -> table; sql: name -> stored statement. An index is one
// with a statement (SQLite's sqlite_autoindex_* entries belong to their table: format note, rule 1-5).
const shapeOf = (db) => ({
  tables: new Map(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all()
    .map(({ name }) => [name, db.prepare('SELECT name FROM pragma_table_info(?)').all(name).map((c) => c.name)])),
  indexes: new Map(db.prepare("SELECT name, tbl_name FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL ORDER BY name").all().map((r) => [r.name, r.tbl_name])),
  sql: new Map(db.prepare('SELECT name, sql FROM sqlite_master WHERE sql IS NOT NULL').all().map((r) => [r.name, r.sql])),
});

// The stored schema against the expected one by the additive tier (format
// note, installer rule): 1. every base table, column (in order) and index; 2. an extra table, a trailing
// extra column or an extra index only when declared; 3. an undeclared extra is refused; 4. a declared one
// that is missing is refused; 5. statement text is compared for the base statements only (a base table
// with declared trailing columns is held to its columns: ALTER TABLE rewrites its statement). The first
// problem, or null.
function structureProblem(file, have, want, manifest) {
  const declared = declaredOf(manifest);
  for (const [table, cols] of want.tables) {
    if (!have.tables.has(table)) return `${file}: table ${table} is missing.`;
    const got = have.tables.get(table);
    if (got.slice(0, cols.length).join() !== cols.join()) return `${file}: table ${table} has the columns ${got.join(',')}, the schema says ${cols.join(',')}.`;
    const extra = got.slice(cols.length);
    const undeclared = extra.filter((c) => !declared.columns.has(`${table}.${c}`));
    if (undeclared.length) return `${file}: table ${table} has columns outside the schema and schema_additions: ${undeclared.join(', ')}.`;
    if (!extra.length && have.sql.get(table) !== want.sql.get(table)) return `${file}: table ${table}'s statement differs from the schema's.`;
  }
  for (const [index, table] of want.indexes) {
    if (have.indexes.get(index) !== table) return `${file}: index ${index} on ${table} is missing.`;
    if (have.sql.get(index) !== want.sql.get(index)) return `${file}: index ${index}'s statement differs from the schema's.`;
  }
  const extraTables = [...have.tables.keys()].filter((t) => !want.tables.has(t));
  const outside = extraTables.filter((t) => !declared.tables.has(t));
  if (outside.length) return `${file}: tables outside the schema and schema_additions: ${outside.join(', ')}.`;
  const extraIndexes = [...have.indexes.keys()].filter((i) => !want.indexes.has(i) && !declared.indexes.has(i));
  if (extraIndexes.length) return `${file}: indexes outside the schema and schema_additions: ${extraIndexes.join(', ')}.`;
  for (const t of declared.tables) if (!have.tables.has(t)) return `${file}: schema_additions declares the table ${t}, which the database lacks.`;
  for (const c of declared.columns) {
    const [t, col] = c.split('.');
    if (!(have.tables.get(t) ?? []).includes(col)) return `${file}: schema_additions declares the column ${c}, which the database lacks.`;
  }
  for (const i of declared.indexes) if (!have.indexes.has(i)) return `${file}: schema_additions declares the index ${i}, which the database lacks.`;
  return null;
}

// Schema 4's open vocabularies (palette-schema.mjs VOCABULARIES_4, and VOCABULARIES_42 of the
// required 4.2 table plant_toxicity_parts): a stored value outside the base list and the
// declared values is refused (a declared value may have no rows yet). The first problem, or null.
function vocabularyProblem(file, all, manifest) {
  const declared = declaredOf(manifest).values;
  for (const [key, base] of Object.entries({ ...VOCABULARIES_4, ...VOCABULARIES_42 })) {
    const [table, column] = key.split('.');
    const known = new Set([...base, ...(declared.get(key) ?? [])]);
    const stray = all(`SELECT DISTINCT ${column} v FROM ${table} WHERE ${column} IS NOT NULL ORDER BY 1`).map((r) => String(r.v)).filter((v) => !known.has(v));
    if (stray.length) return `${file}: ${key} holds values outside schema 4 and schema_additions: ${stray.slice(0, 5).join(', ')}.`;
  }
  return null;
}

// One database, already gunzipped and written at `path`: the first problem as a sentence, or the
// facts the index needs ({ climates, names, images, griis, countries }).
export async function readDatabase(path, entry, manifest) {
  const { DatabaseSync } = await import('node:sqlite');
  const schema = manifest.schema_version;
  const want = await schemaShape(schema);
  let db;
  try {
    db = new DatabaseSync(path, { readOnly: true });
  } catch (err) {
    return { problem: `${entry.file} does not open as SQLite (${err.message}).` };
  }
  try {
    const one = (sql, ...args) => db.prepare(sql).get(...args);
    const all = (sql, ...args) => db.prepare(sql).all(...args);
    let appId;
    try { appId = one('PRAGMA application_id').application_id; } catch (err) { return { problem: `${entry.file} is not a SQLite database (${err.message}).` }; }
    if (appId !== APPLICATION_ID) return { problem: `${entry.file}: application_id is ${appId}, not ${APPLICATION_ID} ("CCON").` };
    const uv = one('PRAGMA user_version').user_version;
    if (uv !== schema) return { problem: `${entry.file}: user_version is ${uv}, not schema ${schema}.` };
    const integrity = all('PRAGMA integrity_check').map((r) => r.integrity_check);
    if (integrity.join() !== 'ok') return { problem: `${entry.file}: integrity_check says ${integrity.slice(0, 3).join('; ')}.` };
    const fk = all('PRAGMA foreign_key_check');
    if (fk.length) return { problem: `${entry.file}: foreign_key_check finds ${fk.length} rows, first in ${fk[0].table}.` };
    const shape = structureProblem(entry.file, shapeOf(db), want, manifest) ?? vocabularyProblem(entry.file, all, manifest);
    if (shape) return { problem: shape };
    const meta = Object.fromEntries(all('SELECT key, value FROM meta').map((r) => [r.key, r.value]));
    if (meta.schema_version !== String(schema)) return { problem: `${entry.file}: meta.schema_version is ${JSON.stringify(meta.schema_version)}.` };
    if (meta.format_version !== String(FORMAT_VERSION)) return { problem: `${entry.file}: meta.format_version is ${JSON.stringify(meta.format_version)}.` };
    if (meta.release_id !== manifest.release_id) return { problem: `${entry.file}: meta.release_id is ${JSON.stringify(meta.release_id)}, the manifest says ${manifest.release_id}.` };
    if (meta.built_at !== manifest.generated_at) return { problem: `${entry.file}: meta.built_at is ${JSON.stringify(meta.built_at)}, the manifest says ${manifest.generated_at}.` };
    if (meta.climates !== entry.climate_zones.join(',')) return { problem: `${entry.file}: meta.climates is ${JSON.stringify(meta.climates)}, the manifest says ${entry.climate_zones.join(',')}.` };
    // The ranges' review state and the grid they were sampled from (an empty value is missing).
    if (meta.ranges_review !== RANGES_REVIEW) return { problem: `${entry.file}: meta.ranges_review is ${JSON.stringify(meta.ranges_review)}; this installer reads "${RANGES_REVIEW}" ranges only.` };
    const grid = meta.climate_grid_manifest_sha256 || undefined;
    if (typeof grid !== 'string' || !HEX64.test(grid)) return { problem: `${entry.file}: meta.climate_grid_manifest_sha256 is ${JSON.stringify(grid)}, not a sha256.` };
    if (grid !== manifest.climate_ranges.climate_grid_manifest_sha256) return { problem: `${entry.file}: meta.climate_grid_manifest_sha256 is ${JSON.stringify(grid)}, the manifest says ${JSON.stringify(manifest.climate_ranges.climate_grid_manifest_sha256)}.` };
    const climates = all('SELECT id FROM climates ORDER BY ord').map((r) => r.id);
    if (climates.join() !== entry.climate_zones.join()) return { problem: `${entry.file}: holds the climates ${climates.join(', ')}, the manifest says ${entry.climate_zones.join(', ')}.` };
    // The counted tables, and a declared table whose count key is declared too (4.2:
    // count.plant_toxicity_parts), each against meta and the manifest.
    const declared = declaredOf(manifest);
    const counted = [...DATA_TABLES_BY_SCHEMA[schema], ...[...declared.tables].filter((t) => (declared.values.get('meta.key') ?? []).includes(`count.${t}`))];
    for (const table of counted) {
      const n = one(`SELECT count(*) n FROM "${table.replaceAll('"', '""')}"`).n;
      if (String(n) !== meta[`count.${table}`]) return { problem: `${entry.file}: ${table} has ${n} rows, meta says ${meta[`count.${table}`]}.` };
      if (n !== entry.counts[table]) return { problem: `${entry.file}: ${table} has ${n} rows, the manifest says ${entry.counts[table]}.` };
    }
    const unplaced = one('SELECT count(*) n FROM plants WHERE plant NOT IN (SELECT plant FROM placements)').n;
    if (unplaced) return { problem: `${entry.file}: ${unplaced} plants have no placement.` };
    const reasonless = one('SELECT count(*) n FROM placements x WHERE NOT EXISTS (SELECT 1 FROM placement_reasons r WHERE r.plant = x.plant AND r.climate_zone = x.climate_zone)').n;
    if (reasonless) return { problem: `${entry.file}: ${reasonless} placements have no reason.` };
    const statusless = one('SELECT count(*) n FROM plants WHERE plant NOT IN (SELECT plant FROM plant_climate_status)').n;
    if (statusless) return { problem: `${entry.file}: ${statusless} plants have no plant_climate_status row.` };
    const sourceless = one(`SELECT p.canonical_name name FROM plant_climate_status s JOIN plants p USING (plant) WHERE s.range_source IS NULL
      AND (EXISTS (SELECT 1 FROM plant_climate c WHERE c.plant = s.plant) OR EXISTS (SELECT 1 FROM plant_koppen k WHERE k.plant = s.plant))`);
    if (sourceless) return { problem: `${entry.file}: ${sourceless.name} has climate range rows but no range_source.` };
    const badIds = all('SELECT id FROM plants').filter((r) => !UUID.test(r.id));
    if (badIds.length) return { problem: `${entry.file}: plant id ${JSON.stringify(badIds[0].id)} is not a UUID.` };
    // prepush m1: the page links these, so only http(s) (the page's safeHref is the second wall).
    for (const r of all('SELECT id, url FROM sources WHERE url IS NOT NULL')) if (!isHttpUrl(r.url)) return { problem: `${entry.file}: source ${r.id} has the url ${JSON.stringify(r.url)}, not http(s).` };
    for (const r of all('SELECT p.canonical_name, i.source_page_url u FROM plant_images i JOIN plants p USING (plant) WHERE i.source_page_url IS NOT NULL')) if (!isHttpUrl(r.u)) return { problem: `${entry.file}: ${r.canonical_name}'s photo page ${JSON.stringify(r.u)} is not http(s).` };
    if (declared.tables.has('plant_gallery')) {
      for (const r of all('SELECT p.canonical_name, g.source_page_url u FROM plant_gallery g JOIN plants p USING (plant) WHERE g.source_page_url IS NOT NULL')) if (!isHttpUrl(r.u)) return { problem: `${entry.file}: ${r.canonical_name}'s gallery page ${JSON.stringify(r.u)} is not http(s).` };
      for (const r of all('SELECT p.canonical_name, g.url u FROM plant_gallery g JOIN plants p USING (plant) WHERE g.url IS NOT NULL')) if (!isHttpUrl(r.u)) return { problem: `${entry.file}: ${r.canonical_name}'s gallery image ${JSON.stringify(r.u)} is not http(s).` };
    }
    // The page's "not checked, never none" rests on it.
    const unchecked = one('SELECT p.canonical_name name, v.country FROM plant_invasive v JOIN plants p USING (plant) JOIN countries c ON c.code = v.country WHERE c.invasive_checked = 0');
    if (unchecked) return { problem: `${entry.file}: ${unchecked.name} is invasive in ${unchecked.country}, a country GRIIS did not check.` };
    const names = Object.fromEntries(climates.map((c) => [c, all('SELECT p.canonical_name n FROM placements x JOIN plants p USING (plant) WHERE x.climate_zone = ? ORDER BY p.canonical_name', c).map((r) => r.n)]));
    const images = all('SELECT p.id, p.canonical_name name, i.url FROM plant_images i JOIN plants p USING (plant) ORDER BY p.id');
    const gallery = declared.tables.has('plant_gallery')
      ? all('SELECT p.id, p.canonical_name name, g.role, g.rank, g.url FROM plant_gallery g JOIN plants p USING (plant) ORDER BY p.id, g.role, g.rank')
      : [];
    // The known countries and whether GRIIS checked each: the page guesses the reader's country and
    // says "not checked" from its first frame, before the database opens (layout stability, N2).
    const countries = Object.fromEntries(all('SELECT code, invasive_checked FROM countries ORDER BY code').map((r) => [String(r.code), Number(r.invasive_checked) === 1]));
    // The core's plant integers and source ids, for the names file's checks (schema 4).
    const plants = new Set(all('SELECT plant FROM plants').map((r) => Number(r.plant)));
    const sources = new Set(all('SELECT id FROM sources').map((r) => String(r.id)));
    return { climates, names, images, gallery, griis: meta.griis_available === '1', grid, rangesReview: meta.ranges_review, countries, plants, sources };
  } finally {
    db.close();
  }
}

// The names file's lines (format note, "The names file"): its rules as code. The `lang` rule: a BCP-47
// langtag in canonical case, less what the data never gives.
const NAMES_HEADER = /^#canopi-names\/1 release_id=(r-[0-9a-f]{16}) core_raw_sha256=([0-9a-f]{64})$/;
const NAMES_KINDS = 'kind=1:vernacular,2:scientific_synonym,3:accepted_name';
const NAMES_COLUMNS = 'plant\tkind\tlang\tname\tsource';
const NAMES_SOURCE_ORDER = ['wikidata', 'gbif', 'plantatlas', 'pfaf'];
const CANONICAL_INT = /^[1-9][0-9]*$/;
const LANG = /^[a-z]{2,3}(-[A-Z][a-z]{3})?(-([A-Z]{2}|[0-9]{3}))?((-([a-z0-9]{5,8}|[0-9][a-z0-9]{3}))*)$/;
const langOk = (lang) => {
  const m = LANG.exec(lang);
  if (!m) return false;
  const variants = m[4].split('-').filter(Boolean);
  return new Set(variants).size === variants.length;
};
const utf8Order = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b));

// One plain gzip member as canopi-data's writer makes it (no flag, mtime 0, nothing after it): a
// browser's DecompressionStream may refuse what a lenient reader takes. The first problem, or null.
function gzipMemberProblem(gz, what) {
  if (gz.length < 18 || gz[0] !== 0x1f || gz[1] !== 0x8b) return `${what} is not gzip (no 1f 8b magic).`;
  if (gz[2] !== 8 || gz[3] !== 0) return `${what} has a gzip header with flags set (${gz[3]}); the writer sets none.`;
  if (gz.readUInt32LE(4) !== 0) return `${what} has a gzip mtime other than 0.`;
  let used;
  try { used = inflateRawSync(gz.subarray(10), { info: true }).engine.bytesWritten; } catch (err) { return `${what} does not gunzip (${err.code ?? err.message}).`; }
  if (10 + used + 8 !== gz.length) return `${what} has more than one gzip member or bytes after it.`;
  return null;
}

// The names file of a schema-4 export against its manifest entry, the core it binds to (plant integers,
// source ids), the release and the source credits: the first problem as a sentence, or null.
export function namesProblem(gz, entry, { releaseId, coreRawSha, plants, sources, credits }) {
  const f = entry.file;
  if (sha256(gz) !== entry.sha256) return `${f} does not match the manifest's sha256.`;
  if (gz.length !== entry.bytes) return `${f} is ${gz.length} bytes, the manifest says ${entry.bytes}.`;
  if (gz.length > MAX_FILE_BYTES) return `${f} is over 25 MiB, which Cloudflare refuses to serve.`;
  const member = gzipMemberProblem(gz, f);
  if (member) return member;
  let raw;
  try { raw = gunzipSync(gz, { maxOutputLength: MAX_FILE_BYTES + 1 }); } catch (err) { return `${f} does not gunzip (${err.code ?? err.message}).`; }
  if (sha256(raw) !== entry.raw_sha256 || raw.length !== entry.raw_bytes) return `${f}: the TSV inside does not match the manifest's raw_sha256 and raw_bytes.`;
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(raw); } catch { return `${f} is not UTF-8.`; }
  if (text.startsWith('\uFEFF')) return `${f} starts with a byte order mark.`;
  if (text.includes('\r')) return `${f} has a carriage return; lines end in LF.`;
  if (!text.endsWith('\n')) return `${f}: the last line has no LF.`;
  const lines = text.slice(0, -1).split('\n');
  if (lines.some((l) => l === '')) return `${f} has a blank line.`;
  const head = NAMES_HEADER.exec(lines[0] ?? '');
  if (!head) return `${f}: the first line is not "#canopi-names/1 release_id=<id> core_raw_sha256=<hex>".`;
  if (head[1] !== releaseId) return `${f}: release_id ${head[1]} is not the manifest's ${releaseId}.`;
  if (head[2] !== coreRawSha || entry.core_raw_sha256 !== coreRawSha) return `${f}: core_raw_sha256 is not the core's raw_sha256.`;
  const codes = /^#codes (\S+) source=(\S+)$/.exec(lines[1] ?? '');
  if (!codes || codes[1] !== NAMES_KINDS) return `${f}: the second line is not "#codes ${NAMES_KINDS} source=…".`;
  const sourceOf = new Map();
  const declared = codes[2].split(',').map((part) => /^([1-9][0-9]*):([a-z0-9_-]+)$/.exec(part));
  if (declared.some((m) => !m)) return `${f}: the source codes are not <code>:<id>,…`;
  declared.forEach((m) => sourceOf.set(m[1], m[2]));
  const ids = declared.map((m) => m[2]);
  if (sourceOf.size !== declared.length || new Set(ids).size !== ids.length) return `${f}: a source code or id is declared twice.`;
  if (declared.some((m, i) => m[1] !== String(i + 1))) return `${f}: the source codes are not numbered 1, 2, 3, … with no gap.`;
  const order = [...NAMES_SOURCE_ORDER.filter((id) => ids.includes(id)), ...ids.filter((id) => !NAMES_SOURCE_ORDER.includes(id)).sort(utf8Order)];
  if (order.join() !== ids.join()) return `${f}: the sources are not in the order ${NAMES_SOURCE_ORDER.join(', ')}, then the others by id.`;
  const credited = new Set(credits.map((c) => c.source));
  for (const id of ids) if (!credited.has(id) || !sources.has(id)) return `${f}: the source ${id} has no source_credits.tsv row or is not in the core's sources.`;
  if (lines[2] !== NAMES_COLUMNS) return `${f}: the column line is not "plant kind lang name source".`;
  const rows = lines.slice(3);
  if (rows.length !== entry.rows) return `${f} has ${rows.length} rows, the manifest says ${entry.rows}.`;
  let prev = null;
  for (const [i, line] of rows.entries()) {
    const at = `${f}:${i + 4}`;
    const cells = line.split('\t');
    if (cells.length !== 5) return `${at}: ${cells.length} fields, not 5.`;
    const [plant, kind, lang, name, source] = cells;
    if (![plant, kind, source].every((v) => CANONICAL_INT.test(v))) return `${at}: an integer is not in canonical form.`;
    if (!plants.has(Number(plant))) return `${at}: plant ${plant} is not a plants.plant of the core.`;
    if (!['1', '2', '3'].includes(kind)) return `${at}: kind ${kind} is not declared.`;
    if (!sourceOf.has(source)) return `${at}: source ${source} is not declared.`;
    if (kind === '1' ? !langOk(lang) : lang !== '') return `${at}: lang ${JSON.stringify(lang)} does not fit the kind (the lang rule on vernacular rows, empty on the others).`;
    if ((kind === '1') === (sourceOf.get(source) === 'wcvp')) return `${at}: source ${sourceOf.get(source)} does not fit the kind.`;
    if (!name || name.trim() !== name || /\s{2,}/.test(name)) return `${at}: the name is empty, has whitespace at an end or a run of whitespace.`;
    const key = [Number(plant), Number(kind), lang, name];
    if (prev) {
      const c = prev[0] - key[0] || prev[1] - key[1] || utf8Order(prev[2], key[2]) || utf8Order(prev[3], key[3]);
      if (c > 0) return `${at}: rows out of order.`;
      if (c === 0) return `${at}: a duplicate (plant, kind, lang, name).`;
    }
    prev = key;
  }
  return null;
}

// Reads and checks a whole export directory (the databases read from a scratch copy in `work`).
export async function verifyExport(dir, { fixture = false, work, log = console.log }) {
  const sums = readSums(dir);
  let manifest;
  try { manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')); } catch (err) { refuse(`manifest.json is not valid JSON (${err.message}).`); }
  const problem = manifestProblem(manifest, { fixture });
  if (problem) refuse(problem);
  const tryEntry = manifest.try_references;
  if (!sums.has(tryEntry.file)) refuse(`${tryEntry.file} is not listed in SHA256SUMS.`);
  const tryBytes = readFileSync(join(dir, tryEntry.file));
  const tryProblem = tryListProblem(tryBytes, tryEntry);
  if (tryProblem) refuse(tryProblem);
  const creditEntry = manifest.source_credits;
  if (!sums.has(creditEntry.file)) refuse(`${creditEntry.file} is not listed in SHA256SUMS.`);
  const creditBytes = readFileSync(join(dir, creditEntry.file));
  const creditProblem = creditsProblem(creditBytes, creditEntry);
  if (creditProblem) refuse(creditProblem);

  const databases = [];
  const facts = { names: {}, images: new Map(), gallery: new Map(), griis: true, grid: null, rangesReview: null, countries: {}, plants: new Set(), sources: new Set() };
  for (const entry of manifest.files) {
    if (!sums.has(entry.file)) refuse(`${entry.file} is not listed in SHA256SUMS.`);
    const gz = readFileSync(join(dir, entry.file));
    if (sha256(gz) !== entry.sha256 || sums.get(entry.file) !== entry.sha256) refuse(`${entry.file} does not match the manifest's sha256.`);
    if (gz.length !== entry.bytes) refuse(`${entry.file} is ${gz.length} bytes, the manifest says ${entry.bytes}.`);
    if (gz[0] !== 0x1f || gz[1] !== 0x8b) refuse(`${entry.file} is not gzip (no 1f 8b magic).`);
    if (gz.length > MAX_GZIP_BYTES) log(`Warning: ${entry.file} is ${gz.length} bytes gzipped, over the ${MAX_GZIP_BYTES} of the page's budget (design check §8); reported, not a failure.`);
    let raw;
    try { raw = gunzipSync(gz, { maxOutputLength: MAX_FILE_BYTES + 1 }); } catch (err) { refuse(`${entry.file} does not gunzip (${err.code ?? err.message}).`); }
    if (raw.length > MAX_FILE_BYTES) refuse(`${entry.file} is over 25 MiB uncompressed.`);
    if (sha256(raw) !== entry.raw_sha256 || raw.length !== entry.raw_bytes) refuse(`${entry.file}: the database inside does not match the manifest's raw_sha256 and raw_bytes.`);
    const expected = databaseName(manifest.release_id, entry.raw_sha256, manifest.split ? entry.climate_zones[0] : null, manifest.schema_version);
    if (entry.file !== expected) refuse(`${entry.file} is not named ${expected} (schema, release and digest of its content).`);
    const path = join(work, `check-${databases.length}.sqlite`);
    writeFileSync(path, raw);
    const read = await readDatabase(path, entry, manifest);
    rmSync(path, { force: true });
    if (read.problem) refuse(read.problem);
    Object.assign(facts.names, read.names);
    for (const img of read.images) if (!facts.images.has(img.id)) facts.images.set(img.id, img);
    for (const g of read.gallery ?? []) {
      const key = `${g.id}:${g.role}`;
      if (!facts.gallery.has(key)) facts.gallery.set(key, g);
    }
    facts.griis &&= read.griis;
    Object.assign(facts.countries, read.countries);
    facts.grid = read.grid;
    facts.rangesReview = read.rangesReview;
    for (const p of read.plants) facts.plants.add(p);
    for (const id of read.sources) facts.sources.add(id);
    databases.push({ entry, gz });
  }
  for (const c of manifest.climates) {
    if ((facts.names[c.climate_zone] ?? []).length !== c.plants) refuse(`${c.climate_zone} has ${(facts.names[c.climate_zone] ?? []).length} plants, the manifest says ${c.plants}.`);
  }
  // The names file: a bad one refuses the whole install (format note Q9, accepted).
  let names;
  {
    const entry = manifest.names;
    if (!sums.has(entry.file) || sums.get(entry.file) !== entry.sha256) refuse(`${entry.file} is not listed in SHA256SUMS with the manifest's sha256.`);
    const gz = readFileSync(join(dir, entry.file));
    const bad = namesProblem(gz, entry, { releaseId: manifest.release_id, coreRawSha: manifest.files[0].raw_sha256, plants: facts.plants, sources: facts.sources, credits: parseSourceCredits(creditBytes.toString('utf8'), CREDIT_FILE) });
    if (bad) refuse(bad);
    if (gz.length > NAMES_BUDGET_BYTES) log(`Warning: ${entry.file} is ${gz.length} bytes gzipped, over the recorded names budget of ${NAMES_BUDGET_BYTES}; reported, not a failure.`);
    names = { entry, bytes: gz };
  }
  return { manifest, databases, facts, names, tryList: { entry: tryEntry, bytes: tryBytes }, credits: { entry: creditEntry, bytes: creditBytes } };
}

// Builds the digest-named static gallery JSON artifact from a Map(uuid:role -> { name }) or plain object.
export function buildGalleryArtifact(releaseId, galleryInput = new Map()) {
  const gallery = {};
  if (galleryInput instanceof Map) {
    for (const [key, file] of [...galleryInput].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const [id, role] = key.split(':');
      (gallery[id] ??= {})[role] = `${IMAGE_BASE}${file.name}`;
    }
  } else if (isObject(galleryInput)) {
    for (const id of Object.keys(galleryInput).sort()) {
      const roles = galleryInput[id];
      if (!isObject(roles)) continue;
      const sortedRoles = {};
      for (const role of Object.keys(roles).sort()) sortedRoles[role] = roles[role];
      if (Object.keys(sortedRoles).length) gallery[id] = sortedRoles;
    }
  }
  const entries = Object.values(gallery).reduce((n, roles) => n + Object.keys(roles).length, 0);
  if (!entries) return null;
  const bytes = Buffer.from(JSON.stringify(gallery));
  const digest = sha256(bytes);
  const file = galleryFileName(releaseId, digest);
  return {
    gallery,
    bytes,
    ref: { file, url: `${PUBLIC_BASE}${file}`, sha256: digest, bytes: bytes.length, entries },
  };
}

// Validates the shape of a parsed gallery JSON map ({ uuid: { role: "/data/consortium/images/..." } }).
export function galleryMapProblem(gallery) {
  if (!isObject(gallery)) return 'the gallery map is not an object.';
  for (const [id, roles] of Object.entries(gallery)) {
    if (!UUID.test(id)) return `the gallery key ${JSON.stringify(id)} is not a plant UUID.`;
    if (!isObject(roles)) return `the gallery entry for ${id} is not an object.`;
    for (const [role, path] of Object.entries(roles)) {
      if (!GALLERY_ROLES.includes(role)) return `the gallery role ${JSON.stringify(role)} for ${id} is not a known gallery role.`;
      if (typeof path !== 'string' || !path.startsWith(IMAGE_BASE) || !SAFE_NAME.test(path.slice(IMAGE_BASE.length))) return `the gallery image ${JSON.stringify(path)} is not a local ${IMAGE_BASE} file.`;
    }
  }
  return null;
}

// The index the site reads at build time (design check A4). Plain data, stable key order.
export function buildIndex(manifest, facts, photos, galleryPhotos = new Map()) {
  const galleryArtifact = galleryPhotos && typeof galleryPhotos === 'object' && 'ref' in galleryPhotos
    ? galleryPhotos
    : buildGalleryArtifact(manifest.release_id, galleryPhotos);
  return {
    format_version: manifest.format_version,
    schema_version: manifest.schema_version,
    release_id: manifest.release_id,
    generated_at: manifest.generated_at,
    canopi_db_sha256: manifest.canopi_db_sha256,
    files: manifest.files.map((f) => ({ file: f.file, url: `${PUBLIC_BASE}${f.file}`, climate_zones: f.climate_zones, sha256: f.sha256, bytes: f.bytes, raw_sha256: f.raw_sha256, raw_bytes: f.raw_bytes })),
    climates: manifest.climates.map((c) => c.climate_zone),
    griis_available: facts.griis,
    countries: Object.fromEntries(Object.entries(facts.countries).sort(([a], [b]) => (a < b ? -1 : 1))),
    names: Object.fromEntries(manifest.climates.map((c) => [c.climate_zone, facts.names[c.climate_zone]])),
    images: Object.fromEntries([...photos].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, file]) => [id, `${IMAGE_BASE}${file.name}`])),
    ...(galleryArtifact ? { gallery_file: galleryArtifact.ref } : {}),
    try_references: { sha256: manifest.try_references.sha256, rows: manifest.try_references.rows, dataset_ids: manifest.try_references.dataset_ids },
    source_credits: { sha256: manifest.source_credits.sha256, ...(manifest.source_credits.rows !== undefined ? { rows: manifest.source_credits.rows } : {}) },
    climate_grid_manifest_sha256: facts.grid,
    ranges_review: facts.rangesReview,
    // Format note, answer 1: schema_minor and schema_additions copied into the index; the names file the
    // page fetches after first paint, its own key since `names` holds each climate's plants.
    schema_minor: manifest.schema_minor,
    schema_additions: manifest.schema_additions,
    search_names: { file: manifest.names.file, url: `${PUBLIC_BASE}${manifest.names.file}`, sha256: manifest.names.sha256, bytes: manifest.names.bytes, raw_sha256: manifest.names.raw_sha256, raw_bytes: manifest.names.raw_bytes },
  };
}

// The index's shape, as the build and the built-site check rely on it: the first problem, or null.
export function indexProblem(index) {
  if (!isObject(index)) return 'the index is not an object.';
  if (index.format_version !== FORMAT_VERSION || !SCHEMA_VERSIONS.includes(index.schema_version)) return `the index is format ${index.format_version}, schema ${index.schema_version}.`;
  if (!Number.isInteger(index.schema_minor) || index.schema_minor < MIN_SCHEMA_MINOR) return `the index is schema 4.${index.schema_minor}, not 4.${MIN_SCHEMA_MINOR} or later: reinstall the export.`;
  if (typeof index.release_id !== 'string' || !RELEASE_ID.test(index.release_id)) return `the index release_id ${JSON.stringify(index.release_id)} is not r- and 16 hex digits.`;
  if (!Array.isArray(index.files) || !index.files.length) return 'the index lists no database file.';
  for (const f of index.files) {
    if (typeof f.file !== 'string' || !SAFE_NAME.test(f.file) || f.url !== `${PUBLIC_BASE}${f.file}`) return `the index file ${JSON.stringify(f.file)} is not a safe name under ${PUBLIC_BASE}.`;
    if (!HEX64.test(f.sha256 ?? '')) return `the index file ${f.file} has no sha256.`;
  }
  if (!Array.isArray(index.climates) || !index.climates.length || index.climates.some((c) => !CLIMATE_ZONES.includes(c))) return 'the index climates are not climate zones.';
  for (const c of index.climates) if (!Array.isArray(index.names?.[c]) || !index.names[c].length) return `the index has no names for ${c}.`;
  if (!isObject(index.countries) || !Object.keys(index.countries).length || Object.entries(index.countries).some(([c, v]) => !/^[A-Z]{2}$/.test(c) || typeof v !== 'boolean')) return 'the index countries is not { ISO code: invasive checked }.';
  if (!isObject(index.images)) return 'the index images is not an object.';
  if (typeof index.climate_grid_manifest_sha256 !== 'string' || !HEX64.test(index.climate_grid_manifest_sha256)) return `the index climate_grid_manifest_sha256 ${JSON.stringify(index.climate_grid_manifest_sha256)} is not a sha256 (schema 2 names the grid of its ranges).`;
  for (const [id, path] of Object.entries(index.images)) {
    if (!UUID.test(id)) return `the index image key ${JSON.stringify(id)} is not a plant UUID.`;
    if (typeof path !== 'string' || !path.startsWith(IMAGE_BASE) || !SAFE_NAME.test(path.slice(IMAGE_BASE.length))) return `the index image ${JSON.stringify(path)} is not a local ${IMAGE_BASE} file.`;
  }
  if (index.gallery !== undefined) return 'the index carries inline gallery entries; move them to gallery_file.';
  if (index.gallery_file !== undefined) {
    const g = index.gallery_file;
    if (!isObject(g)) return 'the index gallery_file is not an object.';
    if (typeof g.file !== 'string' || g.file !== galleryFileName(index.release_id, g.sha256 ?? '') || g.url !== `${PUBLIC_BASE}${g.file}`) return `the index gallery_file ${JSON.stringify(g.file)} is not a digest-bearing gallery file under ${PUBLIC_BASE}.`;
    if (!HEX64.test(g.sha256 ?? '')) return 'the index gallery_file has no sha256.';
    if (!Number.isInteger(g.bytes) || g.bytes <= 0 || g.bytes > MAX_FILE_BYTES) return 'the index gallery_file bytes is not a positive integer under 25 MiB.';
    if (!Number.isInteger(g.entries) || g.entries <= 0) return 'the index gallery_file entries is not a positive integer.';
  }
  // The names file: always named (a bad one refuses the install).
  const n = index.search_names;
  if (!isObject(n)) return 'the index has no search_names entry.';
  if (typeof n.file !== 'string' || n.file !== namesFileName(index.release_id, n.raw_sha256 ?? '') || n.url !== `${PUBLIC_BASE}${n.file}`) return `the index search_names ${JSON.stringify(n.file)} is not a digest-bearing names file under ${PUBLIC_BASE}.`;
  if (!HEX64.test(n.sha256 ?? '') || !HEX64.test(n.raw_sha256 ?? '')) return 'the index search_names has no sha256 or raw_sha256.';
  if (!Number.isInteger(n.bytes) || n.bytes <= 0 || n.bytes > MAX_FILE_BYTES || !Number.isInteger(n.raw_bytes) || n.raw_bytes <= 0) return 'the index search_names sizes are not positive integers under 25 MiB.';
  return null;
}

// Checks an installed directory as the site serves it (scripts/check-built-site.mjs runs it on
// dist/client/data/consortium/, the tests on public/data/consortium/) against its index: the mark,
// each database byte for byte by its sha256, the gzip magic (its gzip size over the budget is only
// reported), the 25 MiB limit on each database and photo, every photo of the index
// present, and nothing else in the directory. Throws on the first problem; returns the counts.
export function verifyInstall(dir, index, { log = console.log } = {}) {
  const broken = (message) => { throw new Error(`Consortium install broken (${dir}): ${message}`); };
  const problem = indexProblem(index);
  if (problem) broken(problem);
  if (!existsSync(join(dir, INSTALL_MARK))) broken(`${INSTALL_MARK} is missing.`);
  const namesFile = index.search_names?.file;
  const galleryFile = index.gallery_file?.file;
  const allowed = new Set([
    INSTALL_MARK,
    'images',
    INDEX_FILE,
    ...index.files.map((f) => f.file),
    ...(namesFile ? [namesFile] : []),
    ...(galleryFile ? [galleryFile] : []),
  ]);
  const stray = readdirSync(dir).filter((n) => !allowed.has(n));
  if (stray.length) broken(`files the index does not name: ${stray.join(', ')}.`);
  for (const f of index.files) {
    let gz;
    try { gz = readFileSync(join(dir, f.file)); } catch { broken(`${f.file} is missing.`); }
    if (sha256(gz) !== f.sha256) broken(`${f.file} does not match the index's sha256.`);
    if (gz[0] !== 0x1f || gz[1] !== 0x8b) broken(`${f.file} is not gzip.`);
    if (gz.length > MAX_FILE_BYTES) broken(`${f.file} is over 25 MiB, which Cloudflare refuses to serve.`);
    if (gz.length > MAX_GZIP_BYTES) log(`Warning: ${f.file} is ${gz.length} bytes gzipped, over the ${MAX_GZIP_BYTES} of the page's budget; reported, not a failure.`);
  }
  if (namesFile) {
    let gz;
    try { gz = readFileSync(join(dir, namesFile)); } catch { broken(`${namesFile} is missing.`); }
    if (sha256(gz) !== index.search_names.sha256 || gz.length !== index.search_names.bytes) broken(`${namesFile} does not match the index's sha256 and bytes.`);
    if (gz[0] !== 0x1f || gz[1] !== 0x8b) broken(`${namesFile} is not gzip.`);
    if (gz.length > MAX_FILE_BYTES) broken(`${namesFile} is over 25 MiB, which Cloudflare refuses to serve.`);
    if (gz.length > NAMES_BUDGET_BYTES) log(`Warning: ${namesFile} is ${gz.length} bytes gzipped, over the recorded names budget of ${NAMES_BUDGET_BYTES}; reported, not a failure.`);
  }
  let galleryPaths = [];
  if (galleryFile) {
    let raw;
    try { raw = readFileSync(join(dir, galleryFile)); } catch { broken(`${galleryFile} is missing.`); }
    if (sha256(raw) !== index.gallery_file.sha256 || raw.length !== index.gallery_file.bytes) broken(`${galleryFile} does not match the index's sha256 and bytes.`);
    if (raw.length > MAX_FILE_BYTES) broken(`${galleryFile} is over 25 MiB, which Cloudflare refuses to serve.`);
    let parsed;
    try { parsed = JSON.parse(raw.toString('utf8')); } catch { broken(`${galleryFile} is not valid JSON.`); }
    const gProblem = galleryMapProblem(parsed);
    if (gProblem) broken(`${galleryFile}: ${gProblem}`);
    galleryPaths = Object.values(parsed).flatMap((roles) => Object.values(roles));
    if (galleryPaths.length !== index.gallery_file.entries) broken(`${galleryFile} has ${galleryPaths.length} entries, expected ${index.gallery_file.entries}.`);
  }
  const wanted = new Set([...Object.values(index.images), ...galleryPaths].map((p) => p.slice(IMAGE_BASE.length)));
  const present = existsSync(join(dir, 'images')) ? readdirSync(join(dir, 'images')) : [];
  for (const name of wanted) if (!present.includes(name)) broken(`images/${name} is missing.`);
  const extra = present.filter((n) => !wanted.has(n));
  if (extra.length) broken(`images the index does not name: ${extra.slice(0, 5).join(', ')}.`);
  for (const name of present) if (statSync(join(dir, 'images', name)).size > MAX_FILE_BYTES) broken(`images/${name} is over 25 MiB.`);
  return { databases: index.files.length, images: wanted.size, names: namesFile ? 1 : 0, ...(galleryFile ? { gallery: galleryPaths.length } : {}) };
}

// Hosts a photo may be fetched from after a redirect, besides the host first asked.
const PHOTO_HOSTS = ['upload.wikimedia.org', 'inaturalist-open-data.s3.amazonaws.com'];
const MAX_REDIRECTS = 5;

// Throws away a body we will not read, so its connection is freed before the next request.
const discard = async (res) => { try { await res.body?.cancel(); } catch { /* already closed */ } };

// One request, following redirects by hand: only to the same host or a photo host, at most
// MAX_REDIRECTS times. Returns the final response.
async function get(url, fetchImpl) {
  const first = new URL(url).host;
  let current = url;
  for (let hop = 0; ; hop++) {
    const res = await fetchImpl(current, { headers: { 'User-Agent': USER_AGENT }, redirect: 'manual', signal: AbortSignal.timeout(30_000) });
    if (res.status < 300 || res.status > 399 || !res.headers.get('location')) return res;
    await discard(res);
    const next = new URL(res.headers.get('location'), current);
    if (next.protocol !== 'https:' && next.protocol !== 'http:') throw new Error(`a redirect to ${next.protocol} for ${url}`);
    if (next.host !== first && !PHOTO_HOSTS.includes(next.host)) throw new Error(`a redirect to another host (${next.host}) for ${url}`);
    if (hop === MAX_REDIRECTS) throw new Error(`more than ${MAX_REDIRECTS} redirects for ${url}`);
    current = next.href;
  }
}

// A body read with a running byte cap: past MAX_IMAGE_BYTES the stream is cancelled and null is
// returned, so a full-size original never sits in memory.
async function readCapped(res) {
  const declared = Number(res.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_IMAGE_BYTES) { await discard(res); return null; }
  if (!res.body) return Buffer.alloc(0);
  const reader = res.body.getReader(), chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_IMAGE_BYTES) { await reader.cancel().catch(() => {}); return null; }
    chunks.push(value);
  }
  return Buffer.concat(chunks, size);
}

// One photo: the thumbnail first, then the original only when the thumbnail does not exist (400,
// 403 or 404). Rate limiting (429, 503) is waited out, up to RETRIES times: Retry-After when the
// server gives it, else backoffMs doubling. Returns { bytes, ext } or throws.
const RETRIES = 4;
async function download(url, { fetchImpl, delayMs, backoffMs }) {
  const thumb = thumbnailUrl(url);
  const tries = thumb ? [thumb, url] : [url];
  let last = null;
  for (const [n, candidate] of tries.entries()) {
    if (n) await sleep(delayMs);
    let res;
    for (let attempt = 0; ; attempt++) {
      res = await get(candidate, fetchImpl);
      if ((res.status !== 429 && res.status !== 503) || attempt === RETRIES) break;
      await discard(res);
      const after = Number(res.headers.get('retry-after'));
      await sleep(Number.isFinite(after) && after > 0 ? Math.min(after, 120) * 1000 : backoffMs * 2 ** attempt);
    }
    if (!res.ok) {
      await discard(res);
      last = `HTTP ${res.status} for ${candidate}`;
      if (res.status === 400 || res.status === 403 || res.status === 404) continue; // no such thumbnail: try the original
      break;
    }
    const type = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    const ext = IMAGE_TYPES[type];
    if (!ext) { await discard(res); last = `unsupported type "${type}" for ${candidate}`; break; }
    const bytes = await readCapped(res);
    if (!bytes?.length) { last = bytes ? `an empty body for ${candidate}` : `more than ${MAX_IMAGE_BYTES} bytes for ${candidate}`; break; }
    return { bytes, ext };
  }
  throw new Error(last ?? `no URL for ${url}`);
}

// Reuses verified local hero and gallery images from an existing install when the remote URL is
// unchanged, avoiding redundant network hits while still verifying SHA-256 integrity of every reused file.
async function loadReusablePhotos(outDir, listDir, work, indexPath = null) {
  const reusable = { images: new Map(), gallery: new Map() };
  const idxPath = indexPath ?? join(listDir ?? outDir, INDEX_FILE);
  if (!existsSync(idxPath) || !existsSync(join(outDir, 'images'))) return reusable;
  try {
    const prevIdx = JSON.parse(readFileSync(idxPath, 'utf8'));
    if (!Array.isArray(prevIdx?.files) || !prevIdx.files[0]?.file || !isObject(prevIdx?.images)) return reusable;
    const dbGzPath = join(outDir, prevIdx.files[0].file);
    if (!existsSync(dbGzPath)) return reusable;
    const tmpDb = join(work, 'prev-reuse.sqlite');
    writeFileSync(tmpDb, gunzipSync(readFileSync(dbGzPath), { maxOutputLength: MAX_FILE_BYTES + 1 }));
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(tmpDb, { readOnly: true });
    let rows = [];
    let galleryRows = [];
    try {
      rows = db.prepare('SELECT p.id, i.url FROM plant_images i JOIN plants p USING (plant)').all();
      const hasGallery = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'plant_gallery'").get();
      if (hasGallery) {
        galleryRows = db.prepare('SELECT p.id, g.role, g.rank, g.url FROM plant_gallery g JOIN plants p USING (plant) ORDER BY p.id, g.role, g.rank').all();
      }
    } finally {
      db.close();
      rmSync(tmpDb, { force: true });
    }
    const readVerified = (localPath, expectedPrefix) => {
      if (typeof localPath !== 'string' || !localPath.startsWith(IMAGE_BASE)) return null;
      const name = localPath.slice(IMAGE_BASE.length);
      const full = join(outDir, 'images', name);
      if (!existsSync(full)) return null;
      const bytes = readFileSync(full);
      if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) return null;
      const m = /^(.+)\.([0-9a-f]{12})\.([a-z]+)$/.exec(name);
      if (!m || !expectedPrefix.includes(m[1]) || m[2] !== sha256(bytes).slice(0, 12)) return null;
      return { name, bytes };
    };
    for (const r of rows) {
      const id = String(r.id), url = String(r.url);
      const hit = readVerified(prevIdx.images[id], [id]);
      if (hit) reusable.images.set(id, { url, ...hit });
    }
    let prevGallery = isObject(prevIdx.gallery) ? prevIdx.gallery : null;
    if (!prevGallery && typeof prevIdx.gallery_file?.file === 'string' && SAFE_NAME.test(prevIdx.gallery_file.file)) {
      const gfPath = join(outDir, prevIdx.gallery_file.file);
      if (existsSync(gfPath)) {
        try {
          const parsed = JSON.parse(readFileSync(gfPath, 'utf8'));
          if (isObject(parsed)) prevGallery = parsed;
        } catch { /* ignore unreadable gallery cache */ }
      }
    }
    if (prevGallery) {
      for (const r of galleryRows) {
        const id = String(r.id), role = String(r.role), url = String(r.url);
        const key = `${id}:${role}`;
        if (reusable.gallery.has(key)) continue;
        const hit = readVerified(prevGallery[id]?.[role], [id, `${id}.${role}`]);
        if (hit) reusable.gallery.set(key, { url, ...hit });
      }
    }
  } catch {
    // Best-effort cache: any failure simply falls back to fresh download.
  }
  return reusable;
}

// Downloads every photo once per plant. A url that is not http(s) is never fetched (no photo).
// Returns { files: Map(uuid -> { name, bytes }), failed, total, reused }.
async function fetchImages(images, { fetchImpl, delayMs, backoffMs, log, maxFailedShare, reusable = new Map() }) {
  const wanted = [...images.values()].filter((img) => isHttpUrl(img.url));
  const files = new Map(), failed = [];
  let fetched = 0, reused = 0;
  for (const { id, name, url } of wanted) {
    const cached = reusable.get(id);
    if (cached && cached.url === url) {
      files.set(id, { name: cached.name, bytes: cached.bytes });
      reused++;
      continue;
    }
    if (fetched) await sleep(delayMs);
    fetched++;
    try {
      const { bytes, ext } = await download(url, { fetchImpl, delayMs, backoffMs });
      // The digest in the name lets public/_headers cache the photo forever: new bytes, new url.
      files.set(id, { name: `${id}.${sha256(bytes).slice(0, 12)}.${ext}`, bytes });
    } catch (err) {
      failed.push({ id, name, url, error: err.message });
      log(`  no photo for ${name}: ${err.message}`);
    }
  }
  if (wanted.length && failed.length / wanted.length > maxFailedShare)
    refuse(`${failed.length} of ${wanted.length} photos failed (more than ${maxFailedShare * 100}%): ${failed.slice(0, 5).map((f) => f.name).join(', ')}…`);
  return { files, failed, total: wanted.length, skipped: images.size - wanted.length, reused };
}

// Downloads every plant_gallery role photo once per (plant, role), reusing the plant's hero file
// whenever the remote URL matches plant_images.url and reusing verified cached gallery files when
// unchanged. Uses one polite sequential queue per remote host (so Wikimedia Commons and iNaturalist
// S3 never hammer a single host while still making steady progress).
async function fetchGalleryImages(
  galleryMap,
  heroFiles,
  heroMeta,
  { fetchImpl, delayMs, backoffMs, log, maxFailedShare, reusable = new Map(), perHostParallel = false, onDownloaded = null },
) {
  const wanted = [...galleryMap.values()].filter((g) => isHttpUrl(g.url));
  const files = new Map(), failed = [];
  const toDownload = [];
  let reusedHero = 0, reusedGallery = 0;
  for (const item of wanted) {
    const { id, role, url } = item;
    const key = `${id}:${role}`;
    const heroFile = heroFiles.get(id);
    const heroUrl = heroMeta.get(id)?.url;
    if (heroFile && heroUrl && heroUrl === url) {
      files.set(key, heroFile);
      reusedHero++;
      continue;
    }
    const cached = reusable.get(key);
    if (cached && cached.url === url) {
      files.set(key, { name: cached.name, bytes: cached.bytes });
      reusedGallery++;
      continue;
    }
    toDownload.push(item);
  }

  let downloaded = 0;
  const runQueue = async (queue) => {
    let fetchedInQueue = 0;
    for (const { id, name, role, url } of queue) {
      if (fetchedInQueue && delayMs > 0) await sleep(delayMs);
      fetchedInQueue++;
      const key = `${id}:${role}`;
      try {
        const { bytes, ext } = await download(url, { fetchImpl, delayMs, backoffMs });
        const file = { name: `${id}.${role}.${sha256(bytes).slice(0, 12)}.${ext}`, bytes };
        files.set(key, file);
        downloaded++;
        onDownloaded?.({ key, id, role, file, files, downloaded, totalToDownload: toDownload.length });
      } catch (err) {
        failed.push({ id, name, role, url, error: err.message });
        log(`  no ${role} gallery photo for ${name}: ${err.message}`);
      }
    }
  };

  if (perHostParallel && toDownload.length > 1) {
    const byHost = new Map();
    for (const item of toDownload) {
      const host = new URL(item.url).host;
      if (!byHost.has(host)) byHost.set(host, []);
      byHost.get(host).push(item);
    }
    await Promise.all([...byHost.values()].map(runQueue));
  } else {
    await runQueue(toDownload);
  }

  if (wanted.length && failed.length / wanted.length > maxFailedShare)
    refuse(`${failed.length} of ${wanted.length} gallery photos failed (more than ${maxFailedShare * 100}%): ${failed.slice(0, 5).map((f) => `${f.name} (${f.role})`).join(', ')}…`);
  return { files, failed, total: wanted.length, skipped: galleryMap.size - wanted.length, reusedHero, reusedGallery, downloaded };
}

// Backfills/syncs local plant_gallery role photos for an already-installed consortium export
// (public/data/consortium/ + src/data/palette-index.json), reusing all verified hero images and any
// previously-vendored gallery images, checkpointing index updates periodically, and running
// verifyInstall() before returning.
export async function syncGalleryPhotos({
  outDir = DEFAULT_OUT,
  indexPath = INDEX_PATH,
  fetchImpl = globalThis.fetch,
  delayMs = 250,
  backoffMs = 5000,
  maxFailedShare = MAX_FAILED_SHARE,
  checkpointEvery = 100,
  stagingDir = null,
  log = console.log,
} = {}) {
  const out = resolve(outDir);
  const idxPath = resolve(indexPath);
  if (!existsSync(idxPath)) refuse(`index file ${idxPath} does not exist.`);
  const index = JSON.parse(readFileSync(idxPath, 'utf8'));
  const problem = indexProblem(index);
  if (problem) refuse(problem);
  const dbGzPath = join(out, index.files[0].file);
  if (!existsSync(dbGzPath)) refuse(`installed database ${dbGzPath} is missing.`);

  const staging = resolve(stagingDir ?? stagingDirFor(out));
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(staging, { recursive: true });
  try {
    const tmpDb = join(staging, 'sync-gallery.sqlite');
    writeFileSync(tmpDb, gunzipSync(readFileSync(dbGzPath), { maxOutputLength: MAX_FILE_BYTES + 1 }));
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(tmpDb, { readOnly: true });
    let heroRows = [];
    let galleryRows = [];
    try {
      const hasGallery = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'plant_gallery'").get();
      if (!hasGallery) refuse(`${index.files[0].file} has no plant_gallery table.`);
      heroRows = db.prepare('SELECT p.id, p.canonical_name name, i.url FROM plant_images i JOIN plants p USING (plant) ORDER BY p.id').all();
      galleryRows = db.prepare('SELECT p.id, p.canonical_name name, g.role, g.rank, g.url FROM plant_gallery g JOIN plants p USING (plant) ORDER BY p.id, g.role, g.rank').all();
    } finally {
      db.close();
      rmSync(tmpDb, { force: true });
    }

    const heroMeta = new Map(heroRows.map((r) => [String(r.id), { id: String(r.id), name: String(r.name), url: String(r.url) }]));
    const galleryMap = new Map();
    for (const r of galleryRows) {
      const key = `${r.id}:${r.role}`;
      if (!galleryMap.has(key)) galleryMap.set(key, { id: String(r.id), name: String(r.name), role: String(r.role), rank: Number(r.rank), url: String(r.url) });
    }

    // Load verified hero images from disk + any already-vendored gallery images from disk.
    const reusable = await loadReusablePhotos(out, dirname(idxPath), staging, idxPath);
    const heroFiles = new Map();
    for (const [id, entry] of reusable.images) heroFiles.set(id, { name: entry.name, bytes: entry.bytes });

    const imagesDir = join(out, 'images');
    mkdirSync(imagesDir, { recursive: true });

    const writeGalleryIndex = (filesMap) => {
      const artifact = buildGalleryArtifact(index.release_id, filesMap);
      const next = { ...index };
      delete next.gallery;
      for (const name of readdirSync(out)) {
        if (/^gallery\.r-[0-9a-f]{16}\.[0-9a-f]{12}\.json$/.test(name) && name !== artifact?.ref.file) {
          rmSync(join(out, name), { force: true });
        }
      }
      if (artifact) {
        writeFileSync(join(out, artifact.ref.file), artifact.bytes);
        next.gallery_file = artifact.ref;
      } else {
        delete next.gallery_file;
      }
      writeFileSync(idxPath, `${JSON.stringify(next, null, 2)}\n`);
      return { index: next, gallery: artifact?.gallery ?? {} };
    };

    const result = await fetchGalleryImages(galleryMap, heroFiles, heroMeta, {
      fetchImpl,
      delayMs,
      backoffMs,
      log,
      maxFailedShare,
      reusable: reusable.gallery,
      perHostParallel: fetchImpl === globalThis.fetch,
      onDownloaded: ({ file, files, downloaded, totalToDownload }) => {
        writeFileSync(join(imagesDir, file.name), file.bytes);
        if (checkpointEvery > 0 && downloaded % checkpointEvery === 0) {
          writeGalleryIndex(files);
          log(`  gallery sync progress: ${downloaded}/${totalToDownload} downloaded…`);
        }
      },
    });
    // Ensure any newly downloaded files are on disk, write final sorted index, and prune any
    // orphaned image files no longer referenced by either hero images or gallery roles.
    for (const { name, bytes } of result.files.values()) {
      const dest = join(imagesDir, name);
      if (!existsSync(dest)) writeFileSync(dest, bytes);
    }
    const { index: updatedIndex, gallery: updatedGallery } = writeGalleryIndex(result.files);
    const galleryPaths = Object.values(updatedGallery).flatMap((roles) => Object.values(roles));
    const wanted = new Set([...Object.values(updatedIndex.images), ...galleryPaths].map((p) => p.slice(IMAGE_BASE.length)));
    for (const name of readdirSync(imagesDir)) {
      if (!wanted.has(name)) rmSync(join(imagesDir, name), { force: true });
    }
    verifyInstall(out, updatedIndex, { log });
    log(`Gallery photos synced: ${result.files.size} of ${result.total} vendored (${result.reusedHero} reused hero, ${result.reusedGallery} reused gallery, ${result.downloaded} downloaded${result.failed.length ? `, ${result.failed.length} failed` : ''}).`);
    return {
      total: result.total,
      vendored: result.files.size,
      reusedHero: result.reusedHero,
      reusedGallery: result.reusedGallery,
      downloaded: result.downloaded,
      failed: result.failed,
    };
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

export async function installConsortium({ exportDir, outDir = DEFAULT_OUT, fixture = false, images = true, fetchImpl = globalThis.fetch, delayMs = 500, backoffMs = 5000, maxFailedShare = MAX_FAILED_SHARE, stagingDir = null, dataDir = null, releaseCheck = releaseVerifyProblem, siteDir = DEFAULT_OUT, log = console.log } = {}) {
  if (!exportDir) refuse('no export directory given.');
  if (!images && !fixture) refuse('--no-images is allowed only with --fixture: a real install copies its photos into the site.');
  const dir = resolve(exportDir), out = resolve(outDir);
  checkOut(out, dir);
  if (fixture && inside(real(out), real(resolve(siteDir)))) refuse(`--fixture is for tests and never installs into the site (${out}).`);
  // What a killed run left: the whole staging directory.
  const staging = resolve(stagingDir ?? stagingDirFor(out));
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(staging, { recursive: true });
  try {
    const { manifest, databases, facts, names, tryList, credits } = await verifyExport(dir, { fixture, work: staging, log });
    if (!fixture) {
      const problem = releaseCheck(dir, { log });
      if (problem) refuse(problem);
    }
    // dataDir stands in for src/data/ in tests; a fixture never writes there.
    const listDir = fixture ? null : dataDir ?? dataDirFor(out, fixture);
    const reusable = images && !fixture ? await loadReusablePhotos(out, listDir, staging) : { images: new Map(), gallery: new Map() };
    const photos = images ? await fetchImages(facts.images, { fetchImpl, delayMs, backoffMs, log, maxFailedShare, reusable: reusable.images }) : { files: new Map(), failed: [], total: 0, skipped: 0, reused: 0 };
    const galleryPhotos = images && facts.gallery.size
      ? await fetchGalleryImages(facts.gallery, photos.files, facts.images, { fetchImpl, delayMs, backoffMs, log, maxFailedShare, reusable: reusable.gallery, perHostParallel: fetchImpl === globalThis.fetch })
      : { files: new Map(), failed: [], total: 0, skipped: 0, reusedHero: 0, reusedGallery: 0, downloaded: 0 };
    const galleryArtifact = buildGalleryArtifact(manifest.release_id, galleryPhotos.files);
    const index = buildIndex(manifest, facts, photos.files, galleryArtifact);
    const indexBytes = Buffer.from(`${JSON.stringify(index, null, 2)}\n`);

    const written = new Map();
    for (const { entry, gz } of databases) written.set(entry.file, gz);
    if (names) written.set(names.entry.file, names.bytes);
    if (galleryArtifact) written.set(galleryArtifact.ref.file, galleryArtifact.bytes);
    written.set(INSTALL_MARK, Buffer.from(INSTALL_MARK_TEXT));
    for (const { name, bytes } of photos.files.values()) written.set(`images/${name}`, bytes);
    for (const { name, bytes } of galleryPhotos.files.values()) if (!written.has(`images/${name}`)) written.set(`images/${name}`, bytes);
    if (!listDir) written.set(INDEX_FILE, indexBytes);
    for (const [name, bytes] of written) if (bytes.length > MAX_FILE_BYTES) refuse(`${name} is over 25 MiB.`);

    const tmp = join(staging, `new-${process.pid}`), old = join(staging, `old-${process.pid}`);
    mkdirSync(dirname(out), { recursive: true });
    // The src/data/ files go in with the install, staged with it: git-ignored, swept by the next run.
    const listFiles = !listDir ? [] : [
      [INDEX_FILE, indexBytes],
      [TRY_LIST_FILE, tryList.bytes],
      [TRY_LIST_META, Buffer.from(`${JSON.stringify({ sha256: tryList.entry.sha256, rows: tryList.entry.rows, dataset_ids: tryList.entry.dataset_ids }, null, 2)}\n`)],
      [CREDIT_FILE, credits.bytes],
    ].map(([name, bytes]) => {
      const path = join(listDir, name);
      let previous = null;
      try { previous = readFileSync(path); } catch { /* none yet */ }
      return { path, staged: join(staging, `${name}-${process.pid}`), bytes, previous };
    });
    for (const [name, bytes] of written) {
      mkdirSync(dirname(join(tmp, name)), { recursive: true });
      writeFileSync(join(tmp, name), bytes);
    }
    for (const file of listFiles) writeFileSync(file.staged, file.bytes);
    const hadOut = existsSync(out);
    if (hadOut) renameSync(out, old);
    const moved = [];
    try {
      renameSync(tmp, out);
      for (const file of listFiles) { mkdirSync(dirname(file.path), { recursive: true }); renameSync(file.staged, file.path); moved.push(file); }
    } catch (err) {
      // Put back what was there: the src/data/ files already moved and the previous install.
      for (const file of moved) { if (file.previous) writeFileSync(file.path, file.previous); else rmSync(file.path, { force: true }); }
      rmSync(out, { recursive: true, force: true });
      if (hadOut) renameSync(old, out);
      throw err;
    }

    const summary = {
      out, index: listDir ? join(listDir, INDEX_FILE) : join(out, INDEX_FILE),
      files: databases.map((d) => d.entry.file),
      names: names?.entry.file ?? null,
      climates: index.climates.map((c) => ({ climate: c, plants: index.names[c].length })),
      photos: { total: photos.total, downloaded: photos.files.size, failed: photos.failed, skipped: photos.skipped },
      gallery: { total: galleryPhotos.total, vendored: galleryPhotos.files.size, reusedHero: galleryPhotos.reusedHero, reusedGallery: galleryPhotos.reusedGallery, downloaded: galleryPhotos.downloaded, failed: galleryPhotos.failed },
    };
    log(`Installed the consortium database ${summary.files.join(', ')}${names ? ` and the names file ${names.entry.file}` : ''} (${summary.climates.map((c) => `${c.climate} ${c.plants}`).join(', ')}) in ${out}`);
    if (images) log(`Photos: ${photos.files.size} of ${photos.total} downloaded${photos.failed.length ? `; no photo for ${photos.failed.map((f) => f.name).join(', ')}` : ''}${photos.skipped ? `; ${photos.skipped} not http(s), left out` : ''}.`);
    else log('Photos: skipped (--no-images).');
    if (images && galleryPhotos.total) log(`Gallery photos: ${galleryPhotos.files.size} of ${galleryPhotos.total} vendored (${galleryPhotos.reusedHero} reused hero, ${galleryPhotos.reusedGallery} reused gallery, ${galleryPhotos.downloaded} downloaded${galleryPhotos.failed.length ? `, ${galleryPhotos.failed.length} failed` : ''}).`);
    log(`Index: ${summary.index}.`);
    if (listDir) log(`TRY list (${tryList.entry.rows} rows, ${tryList.entry.dataset_ids} DatasetIDs) and ${CREDIT_FILE} written to ${listDir}.`);
    log(`Data release: ${manifest.release_id}.`);
    return summary;
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

export function parseArgs(argv) {
  const opts = { fixture: false, images: true, syncGallery: false, outDir: DEFAULT_OUT, indexPath: INDEX_PATH, exportDir: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--fixture') opts.fixture = true;
    else if (a === '--no-images') opts.images = false;
    else if (a === '--sync-gallery') opts.syncGallery = true;
    else if (a === '--out') opts.outDir = argv[++i] ?? refuse('--out needs a directory.');
    else if (a === '--index') opts.indexPath = argv[++i] ?? refuse('--index needs a file path.');
    else if (a === '--delay') {
      const ms = Number(argv[++i]);
      if (!Number.isFinite(ms) || ms < 0) refuse('--delay needs a non-negative number of milliseconds.');
      opts.delayMs = ms;
    }
    else if (a.startsWith('--')) refuse(`unknown option ${a}.`);
    else if (opts.exportDir) refuse(`one export directory only (got ${basename(a)} too).`);
    else opts.exportDir = a;
  }
  if (opts.syncGallery) {
    if (opts.exportDir) refuse('--sync-gallery operates on an installed directory and takes no export directory.');
    return opts;
  }
  if (!opts.exportDir) refuse('usage: node scripts/install-consortium.mjs <export-dir> [--fixture [--no-images]] [--out <dir>] | --sync-gallery [--out <dir>] [--index <path>] [--delay <ms>]');
  if (!opts.images && !opts.fixture) refuse('--no-images is allowed only with --fixture: a real install copies its photos into the site.');
  return opts;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.syncGallery) await syncGalleryPhotos(opts);
    else await installConsortium(opts);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
