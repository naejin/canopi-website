// Converts all vendored /data/consortium/images/* files to WebP (max 800px, quality 78) using sharp,
// updates src/data/palette-index.json and public/data/consortium/gallery.<release>.<digest>.json,
// packs a verified ustar .tar archive under .cache/, and writes src/data/palette-images-release.json.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildGalleryArtifact } from './install-consortium.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const INDEX_PATH = join(ROOT, 'src', 'data', 'palette-index.json');
const RELEASE_PATH = join(ROOT, 'src', 'data', 'palette-images-release.json');
const CONSORTIUM_DIR = join(ROOT, 'public', 'data', 'consortium');
const IMAGES_DIR = join(CONSORTIUM_DIR, 'images');
const CACHE_DIR = join(ROOT, '.cache');
const IMAGE_BASE = '/data/consortium/images/';
const RELEASE_BASE_URL = 'https://github.com/naejin/canopi-website/releases/download/';

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/** Builds a POSIX ustar tar buffer from sorted [{ name, data }] regular file entries. */
export function buildTar(entries) {
  const chunks = [];
  for (const { name, data } of entries) {
    const nameBytes = Buffer.from(name, 'utf8');
    let tarName = name;
    let prefix = '';
    if (nameBytes.length > 100) {
      const cut = name.lastIndexOf('/');
      if (cut <= 0) throw new Error(`Tar entry name too long without '/': ${name}`);
      prefix = name.slice(0, cut);
      tarName = name.slice(cut + 1);
      if (Buffer.byteLength(tarName) > 100 || Buffer.byteLength(prefix) > 155) {
        throw new Error(`Tar entry exceeds ustar name/prefix limits: ${name}`);
      }
    }
    const header = Buffer.alloc(512, 0);
    header.write(tarName, 0, 100, 'utf8');
    header.write('0000644\0', 100, 8, 'ascii');
    header.write('0000000\0', 108, 8, 'ascii');
    header.write('0000000\0', 116, 8, 'ascii');
    header.write(`${data.length.toString(8).padStart(11, '0')}\0`, 124, 12, 'ascii');
    header.write('00000000000\0', 136, 12, 'ascii');
    header.fill(0x20, 148, 156);
    header.write('0', 156, 1, 'ascii');
    header.write('ustar\0', 257, 6, 'ascii');
    header.write('00', 263, 2, 'ascii');
    if (prefix) header.write(prefix, 345, 155, 'utf8');
    let sum = 0;
    for (let i = 0; i < 512; i++) sum += header[i];
    header.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148, 8, 'ascii');
    chunks.push(header, data);
    const rem = data.length % 512;
    if (rem !== 0) chunks.push(Buffer.alloc(512 - rem, 0));
  }
  chunks.push(Buffer.alloc(1024, 0));
  return Buffer.concat(chunks);
}

/** Converts <uuid>[.<role>].<oldDigest>.<ext> -> <uuid>[.<role>].<newDigest12>.webp */
function webpNameFor(oldName, newDigest) {
  const parts = oldName.split('.');
  if (parts.length < 3) throw new Error(`Unexpected image filename: ${oldName}`);
  const stem = parts.slice(0, -2).join('.');
  return `${stem}.${newDigest.slice(0, 12)}.webp`;
}

async function main() {
  const sharpPkg = 'sharp';
  const { default: sharp } = await import(sharpPkg);
  const index = JSON.parse(readFileSync(INDEX_PATH, 'utf8'));
  const releaseId = index.release_id;
  if (!releaseId) throw new Error('Missing release_id in src/data/palette-index.json');

  const oldGalleryRef = index.gallery_file;
  const oldGalleryPath = oldGalleryRef ? join(CONSORTIUM_DIR, oldGalleryRef.file) : null;
  const oldGallery = oldGalleryPath && existsSync(oldGalleryPath)
    ? JSON.parse(readFileSync(oldGalleryPath, 'utf8'))
    : {};

  // Collect every unique referenced filename under public/data/consortium/images/
  const oldNames = new Set();
  for (const url of Object.values(index.images ?? {})) {
    if (typeof url === 'string' && url.startsWith(IMAGE_BASE)) oldNames.add(basename(url));
  }
  for (const roles of Object.values(oldGallery)) {
    for (const url of Object.values(roles ?? {})) {
      if (typeof url === 'string' && url.startsWith(IMAGE_BASE)) oldNames.add(basename(url));
    }
  }

  const sortedOldNames = [...oldNames].sort();
  let totalBefore = 0;
  let totalAfter = 0;
  const converted = new Map(); // oldName -> { newName, bytes, sha256, data }

  const CONCURRENCY = 8;
  let cursor = 0;
  async function worker() {
    while (cursor < sortedOldNames.length) {
      const oldName = sortedOldNames[cursor++];
      const srcPath = join(IMAGES_DIR, oldName);
      if (!existsSync(srcPath)) throw new Error(`Missing source image: ${srcPath}`);
      const raw = readFileSync(srcPath);
      totalBefore += raw.length;
      const webp = oldName.endsWith('.webp')
        ? raw
        : await sharp(raw)
          .rotate()
          .resize({ width: 800, height: 800, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 78, effort: 4 })
          .toBuffer();
      const digest = sha256(webp);
      const newName = oldName.endsWith('.webp') ? oldName : webpNameFor(oldName, digest);
      totalAfter += webp.length;
      converted.set(oldName, { newName, bytes: webp.length, sha256: digest, data: webp });
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  // Update index.images
  const newImages = {};
  for (const [id, url] of Object.entries(index.images ?? {})) {
    if (typeof url === 'string' && url.startsWith(IMAGE_BASE)) {
      const info = converted.get(basename(url));
      newImages[id] = `${IMAGE_BASE}${info.newName}`;
    } else {
      newImages[id] = url;
    }
  }
  index.images = newImages;

  // Update gallery artifact
  const newGalleryObj = {};
  for (const [id, roles] of Object.entries(oldGallery)) {
    const outRoles = {};
    for (const [role, url] of Object.entries(roles ?? {})) {
      if (typeof url === 'string' && url.startsWith(IMAGE_BASE)) {
        const info = converted.get(basename(url));
        outRoles[role] = `${IMAGE_BASE}${info.newName}`;
      } else {
        outRoles[role] = url;
      }
    }
    if (Object.keys(outRoles).length) newGalleryObj[id] = outRoles;
  }
  const galleryArtifact = buildGalleryArtifact(releaseId, newGalleryObj);
  if (!galleryArtifact) throw new Error('buildGalleryArtifact returned null');
  if (oldGalleryPath && oldGalleryRef.file !== galleryArtifact.ref.file) {
    rmSync(oldGalleryPath, { force: true });
  }
  writeFileSync(join(CONSORTIUM_DIR, galleryArtifact.ref.file), galleryArtifact.bytes);
  index.gallery_file = galleryArtifact.ref;
  writeFileSync(INDEX_PATH, `${JSON.stringify(index, null, 2)}\n`);

  // Deduplicate by newName (in case two identical inputs produced the same WebP name)
  const byNewName = new Map();
  for (const item of converted.values()) byNewName.set(item.newName, item);
  const sortedItems = [...byNewName.values()].sort((a, b) => (a.newName < b.newName ? -1 : a.newName > b.newName ? 1 : 0));

  const manifest = {
    format: 'canopi-palette-images',
    format_version: 1,
    release_id: releaseId,
    count: sortedItems.length,
    files: sortedItems.map((f) => ({ name: f.newName, bytes: f.bytes, sha256: f.sha256 })),
  };
  const manifestBytes = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  const manifestSha = sha256(manifestBytes);

  const sumLines = [
    `${manifestSha}  manifest.json`,
    ...sortedItems.map((f) => `${f.sha256}  images/${f.newName}`),
  ];
  const sumsBytes = Buffer.from(`${sumLines.join('\n')}\n`, 'utf8');

  const tarEntries = [
    { name: 'manifest.json', data: manifestBytes },
    { name: 'SHA256SUMS', data: sumsBytes },
    ...sortedItems.map((f) => ({ name: `images/${f.newName}`, data: f.data })),
  ];
  const tarBytes = buildTar(tarEntries);
  const tarSha = sha256(tarBytes);

  const tag = `palette-images-${releaseId}`;
  const file = `canopi-palette-images-${releaseId}.tar`;
  mkdirSync(CACHE_DIR, { recursive: true });
  const tarPath = join(CACHE_DIR, file);
  writeFileSync(tarPath, tarBytes);

  const releasePin = {
    tag,
    release_id: releaseId,
    file,
    url: `${RELEASE_BASE_URL}${tag}/${file}`,
    bytes: tarBytes.length,
    sha256: tarSha,
    manifest_sha256: manifestSha,
    count: sortedItems.length,
  };
  writeFileSync(RELEASE_PATH, `${JSON.stringify(releasePin, null, 2)}\n`);

  const mb = (b) => `${(b / (1024 * 1024)).toFixed(2)} MB`;
  console.log(`Converted ${sortedItems.length} images: ${mb(totalBefore)} -> ${mb(totalAfter)} (${((1 - totalAfter / totalBefore) * 100).toFixed(1)}% smaller)`);
  console.log(`Tar archive: ${tarPath} (${mb(tarBytes.length)}, sha256 ${tarSha})`);
  console.log(`Pinned release: ${RELEASE_PATH}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => { console.error(err); process.exit(1); });
}
