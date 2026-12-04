// Installs the pinned WebP plant photo archive (src/data/palette-images-release.json) under
// public/data/consortium/images/, mirroring scripts/install-climate.mjs.
//
//   astro build / npm run build                   # runs it first (scripts/palette-images-integration.mjs)
//   npm run install:palette-images                # by hand
//   npm run install:palette-images -- <archive>   # a local tar (same as CANOPI_PALETTE_IMAGES_ARCHIVE)
import { createHash } from 'node:crypto';
import { closeSync, createWriteStream, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readTar } from './install-climate.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_OUT = join(ROOT, 'public', 'data', 'consortium', 'images');
export const RELEASE_PATH = join(ROOT, 'src', 'data', 'palette-images-release.json');
export const DEFAULT_CACHE = join(ROOT, 'node_modules', '.cache', 'canopi-palette-images');
export const STAGING_DIR = join(ROOT, '.cache', 'palette-images-install');
export const INSTALLED_MARK = join(STAGING_DIR, 'installed.json');
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const STALL_MS = 30_000;
export const TIMEOUT_MS = 10 * 60_000;

const HEX64 = /^[0-9a-f]{64}$/;
const SAFE_IMAGE_PATH = /^images\/([0-9a-f-]+(?:\.[a-z]+)?\.[0-9a-f]{12}\.webp)$/;
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function refuse(message) {
  throw new Error(`Palette images refused: ${message}`);
}

function readRelease(releasePath = RELEASE_PATH) {
  let raw;
  try { raw = JSON.parse(readFileSync(releasePath, 'utf8')); } catch (err) {
    refuse(`cannot read ${releasePath} (${err.message}).`);
  }
  if (!raw || typeof raw !== 'object') refuse('release pin is not an object.');
  if (typeof raw.file !== 'string' || !raw.file.endsWith('.tar')) refuse('release pin file must be a .tar name.');
  if (typeof raw.url !== 'string' || !raw.url.startsWith('https://')) refuse('release pin url must be https.');
  if (!Number.isSafeInteger(raw.bytes) || raw.bytes <= 0) refuse('release pin bytes must be a positive integer.');
  if (typeof raw.sha256 !== 'string' || !HEX64.test(raw.sha256)) refuse('release pin sha256 must be 64 hex chars.');
  if (typeof raw.manifest_sha256 !== 'string' || !HEX64.test(raw.manifest_sha256)) refuse('release pin manifest_sha256 must be 64 hex chars.');
  if (!Number.isSafeInteger(raw.count) || raw.count <= 0) refuse('release pin count must be a positive integer.');
  return raw;
}

function isAlreadyInstalled(outDir, markPath, release) {
  if (!existsSync(outDir) || !existsSync(markPath)) return false;
  let mark;
  try { mark = JSON.parse(readFileSync(markPath, 'utf8')); } catch { return false; }
  if (mark?.manifest_sha256 !== release.manifest_sha256 || !Array.isArray(mark?.files) || mark.files.length !== release.count) {
    return false;
  }
  for (const f of mark.files) {
    const p = join(outDir, f.name);
    if (!existsSync(p)) return false;
    try {
      if (statSync(p).size !== f.bytes) return false;
    } catch { return false; }
  }
  return true;
}

function acquireLock(stagingDir) {
  mkdirSync(stagingDir, { recursive: true });
  const lockPath = join(stagingDir, 'lock');
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = openSync(lockPath, 'wx');
      writeFileSync(fd, `${process.pid}\n`);
      closeSync(fd);
      return () => rmSync(lockPath, { force: true });
    } catch (err) {
      if (err?.code !== 'EEXIST') throw err;
      const pid = Number(readFileSync(lockPath, 'utf8').trim());
      let alive = false;
      if (Number.isInteger(pid) && pid > 0) {
        try { process.kill(pid, 0); alive = true; } catch { alive = false; }
      }
      if (!alive) {
        rmSync(lockPath, { force: true });
        continue;
      }
      refuse(`another palette-images install is running (pid ${pid}, lock ${lockPath}).`);
    }
  }
  refuse(`could not acquire lock ${lockPath}.`);
}

async function downloadArchive(url, destPath, expectedBytes, log) {
  mkdirSync(dirname(destPath), { recursive: true });
  const tmpPath = `${destPath}.${process.pid}.part`;
  const ac = new AbortController();
  const totalTimer = setTimeout(() => ac.abort(new Error('download timeout')), TIMEOUT_MS);
  let stallTimer = setTimeout(() => ac.abort(new Error('download stalled')), STALL_MS);
  const bump = () => {
    clearTimeout(stallTimer);
    stallTimer = setTimeout(() => ac.abort(new Error('download stalled')), STALL_MS);
  };
  log(`Downloading ${url} (${(expectedBytes / (1024 * 1024)).toFixed(1)} MB)…`);
  try {
    const res = await fetch(url, { signal: ac.signal, redirect: 'follow' });
    if (!res.ok || !res.body) refuse(`HTTP ${res.status} fetching ${url}`);
    const ws = createWriteStream(tmpPath);
    for await (const chunk of res.body) {
      bump();
      if (!ws.write(chunk)) await new Promise((r) => ws.once('drain', r));
    }
    await new Promise((resolveDone, rejectDone) => {
      ws.end(() => resolveDone());
      ws.on('error', rejectDone);
    });
    renameSync(tmpPath, destPath);
  } catch (err) {
    rmSync(tmpPath, { force: true });
    refuse(`download failed (${err?.message ?? err}).`);
  } finally {
    clearTimeout(totalTimer);
    clearTimeout(stallTimer);
  }
}

export function verifyAndExtractTar(tarBytes, release, stageImagesDir) {
  if (tarBytes.length !== release.bytes) {
    refuse(`archive size is ${tarBytes.length} bytes, expected ${release.bytes}.`);
  }
  const actualSha = sha256(tarBytes);
  if (actualSha !== release.sha256) {
    refuse(`archive sha256 mismatch (got ${actualSha}, expected ${release.sha256}).`);
  }
  const entries = readTar(tarBytes);
  const seen = new Map();
  for (const e of entries) {
    if (e.type !== 'file') refuse(`unexpected tar entry type ${e.type} for ${e.name}.`);
    if (e.name.startsWith('/') || e.name.includes('..') || e.name.includes('\\')) {
      refuse(`unsafe tar path: ${e.name}.`);
    }
    if (seen.has(e.name)) refuse(`duplicate tar entry: ${e.name}.`);
    if (e.data.length > MAX_FILE_BYTES) refuse(`file exceeds 25 MiB: ${e.name}.`);
    seen.set(e.name, e.data);
  }
  const manifestBytes = seen.get('manifest.json');
  const sumsBytes = seen.get('SHA256SUMS');
  if (!manifestBytes || !sumsBytes) refuse('archive is missing manifest.json or SHA256SUMS.');
  const manifestSha = sha256(manifestBytes);
  if (manifestSha !== release.manifest_sha256) {
    refuse(`manifest.json sha256 mismatch (got ${manifestSha}, expected ${release.manifest_sha256}).`);
  }
  const sums = new Map();
  for (const line of sumsBytes.toString('utf8').split('\n')) {
    if (!line.trim()) continue;
    const m = /^([0-9a-f]{64})  (.+)$/.exec(line);
    if (!m) refuse(`malformed SHA256SUMS line: ${line}`);
    sums.set(m[2], m[1]);
  }
  if (sums.size !== seen.size - 1) {
    refuse(`SHA256SUMS lists ${sums.size} files, archive has ${seen.size - 1} non-sum files.`);
  }
  for (const [path, expectedHash] of sums) {
    const data = seen.get(path);
    if (!data) refuse(`SHA256SUMS lists missing file: ${path}`);
    if (sha256(data) !== expectedHash) refuse(`SHA256SUMS mismatch for ${path}`);
  }
  const manifest = JSON.parse(manifestBytes.toString('utf8'));
  if (manifest.format !== 'canopi-palette-images' || manifest.format_version !== 1) {
    refuse(`unexpected manifest format ${manifest.format} v${manifest.format_version}.`);
  }
  if (!Array.isArray(manifest.files) || manifest.files.length !== release.count) {
    refuse(`manifest lists ${manifest.files?.length ?? 0} files, expected ${release.count}.`);
  }
  mkdirSync(stageImagesDir, { recursive: true });
  const imageFiles = new Set();
  for (const f of manifest.files) {
    const rel = `images/${f.name}`;
    if (!SAFE_IMAGE_PATH.test(rel)) refuse(`invalid image path in manifest: ${rel}`);
    const data = seen.get(rel);
    if (!data) refuse(`manifest image missing from tar: ${rel}`);
    if (data.length !== f.bytes || sha256(data) !== f.sha256) {
      refuse(`manifest bytes/sha256 mismatch for ${rel}`);
    }
    writeFileSync(join(stageImagesDir, f.name), data);
    imageFiles.add(rel);
  }
  for (const name of seen.keys()) {
    if (name !== 'manifest.json' && name !== 'SHA256SUMS' && !imageFiles.has(name)) {
      refuse(`unexpected extra file in tar: ${name}`);
    }
  }
  return manifest;
}

export async function ensurePaletteImages({
  log = console.log,
  allowDownload = true,
  archive = process.env.CANOPI_PALETTE_IMAGES_ARCHIVE,
  cacheDir = process.env.CANOPI_PALETTE_IMAGES_CACHE || DEFAULT_CACHE,
  outDir = DEFAULT_OUT,
  releasePath = RELEASE_PATH,
  stagingDir = STAGING_DIR,
} = {}) {
  const release = readRelease(releasePath);
  const markPath = join(stagingDir, 'installed.json');
  if (isAlreadyInstalled(outDir, markPath, release)) {
    log(`Palette images ${release.release_id} (${release.count} WebP files) already installed in ${outDir}.`);
    return { installed: false, count: release.count, release_id: release.release_id };
  }

  const unlock = acquireLock(stagingDir);
  try {
    if (isAlreadyInstalled(outDir, markPath, release)) {
      log(`Palette images ${release.release_id} (${release.count} WebP files) already installed in ${outDir}.`);
      return { installed: false, count: release.count, release_id: release.release_id };
    }

    let tarPath;
    if (archive) {
      if (!existsSync(archive)) refuse(`CANOPI_PALETTE_IMAGES_ARCHIVE does not exist: ${archive}`);
      tarPath = archive;
    } else {
      const cached = join(cacheDir, release.file);
      if (existsSync(cached) && statSync(cached).size === release.bytes && sha256(readFileSync(cached)) === release.sha256) {
        tarPath = cached;
      } else if (!allowDownload) {
        refuse(`archive not in cache (${cached}) and downloads are disabled.`);
      } else {
        await downloadArchive(release.url, cached, release.bytes, log);
        tarPath = cached;
      }
    }

    const tarBytes = readFileSync(tarPath);
    const work = mkdtempSync(join(stagingDir, 'work-'));
    try {
      const stageImages = join(work, 'images');
      const manifest = verifyAndExtractTar(tarBytes, release, stageImages);
      mkdirSync(dirname(outDir), { recursive: true });
      const backup = existsSync(outDir) ? `${outDir}.old.${process.pid}` : null;
      if (backup) renameSync(outDir, backup);
      try {
        renameSync(stageImages, outDir);
      } catch (err) {
        if (backup && existsSync(backup)) renameSync(backup, outDir);
        throw err;
      }
      if (backup) rmSync(backup, { recursive: true, force: true });
      writeFileSync(markPath, `${JSON.stringify({
        release_id: release.release_id,
        manifest_sha256: release.manifest_sha256,
        files: manifest.files.map((f) => ({ name: f.name, bytes: f.bytes })),
      })}\n`);
      log(`Installed ${release.count} WebP palette images (${release.release_id}) into ${outDir}.`);
      return { installed: true, count: release.count, release_id: release.release_id };
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  } finally {
    unlock();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cliArchive = process.argv[2] && !process.argv[2].startsWith('-') ? process.argv[2] : undefined;
  ensurePaletteImages({ archive: cliArchive || process.env.CANOPI_PALETTE_IMAGES_ARCHIVE })
    .catch((err) => { console.error(err.message); process.exit(1); });
}
