import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { ensurePaletteImages, verifyAndExtractTar } from './install-palette-images.mjs';
import { buildTar } from './pack-palette-images.mjs';

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

function makeFixtureTar() {
  const imgData = Buffer.from('RIFF\x1a\x00\x00\x00WEBPVP8 \x0e\x00\x00\x00test-webp-bytes');
  const imgSha = sha256(imgData);
  const imgName = `00000000-0000-4000-8000-000000000001.${imgSha.slice(0, 12)}.webp`;
  const manifest = {
    format: 'canopi-palette-images',
    format_version: 1,
    release_id: 'r-test1234',
    count: 1,
    files: [{ name: imgName, bytes: imgData.length, sha256: imgSha }],
  };
  const manifestBytes = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  const manifestSha = sha256(manifestBytes);
  const sumsBytes = Buffer.from(`${manifestSha}  manifest.json\n${imgSha}  images/${imgName}\n`, 'utf8');
  const tarBytes = buildTar([
    { name: 'manifest.json', data: manifestBytes },
    { name: 'SHA256SUMS', data: sumsBytes },
    { name: `images/${imgName}`, data: imgData },
  ]);
  const release = {
    tag: 'palette-images-r-test1234',
    release_id: 'r-test1234',
    file: 'canopi-palette-images-r-test1234.tar',
    url: 'https://github.com/naejin/canopi-website/releases/download/palette-images-r-test1234/canopi-palette-images-r-test1234.tar',
    bytes: tarBytes.length,
    sha256: sha256(tarBytes),
    manifest_sha256: manifestSha,
    count: 1,
  };
  return { tarBytes, release, imgName, imgData };
}

test('ensurePaletteImages installs a valid tar and no-ops on second run', async () => {
  const work = mkdtempSync(join(tmpdir(), 'canopi-pal-img-'));
  try {
    const { tarBytes, release, imgName, imgData } = makeFixtureTar();
    const tarPath = join(work, release.file);
    const releasePath = join(work, 'release.json');
    const outDir = join(work, 'out');
    const stagingDir = join(work, 'staging');
    writeFileSync(tarPath, tarBytes);
    writeFileSync(releasePath, JSON.stringify(release));

    const first = await ensurePaletteImages({
      archive: tarPath,
      outDir,
      releasePath,
      stagingDir,
      allowDownload: false,
      log: () => {},
    });
    assert.equal(first.installed, true);
    assert.equal(first.count, 1);
    assert.ok(existsSync(join(outDir, imgName)));
    assert.deepEqual(readFileSync(join(outDir, imgName)), imgData);

    const second = await ensurePaletteImages({
      archive: tarPath,
      outDir,
      releasePath,
      stagingDir,
      allowDownload: false,
      log: () => {},
    });
    assert.equal(second.installed, false);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('verifyAndExtractTar refuses sha256 mismatch and unsafe paths', () => {
  const work = mkdtempSync(join(tmpdir(), 'canopi-pal-img-bad-'));
  try {
    const { tarBytes, release } = makeFixtureTar();
    assert.throws(
      () => verifyAndExtractTar(tarBytes, { ...release, sha256: '0'.repeat(64) }, join(work, 's1')),
      /sha256 mismatch/i,
    );
    const badTar = buildTar([{ name: '../evil.webp', data: Buffer.from('x') }]);
    assert.throws(
      () => verifyAndExtractTar(badTar, { ...release, bytes: badTar.length, sha256: sha256(badTar) }, join(work, 's2')),
      /unsafe tar path/i,
    );
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});
