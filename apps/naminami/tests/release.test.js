import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const SITE = 'https://daiki-suzuki-git.github.io/web-apps/naminami/';

/** PNG の幅と高さ（IHDR チャンク） */
function pngSize(buffer) {
  expect(buffer.toString('latin1', 1, 4)).toBe('PNG');
  return [buffer.readUInt32BE(16), buffer.readUInt32BE(20)];
}

describe('公開ファイル', () => {
  let outDir;
  let html;
  const read = (name) => readFileSync(join(outDir, name));
  const meta = (key) => html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`))?.[1];

  beforeAll(async () => {
    outDir = mkdtempSync(join(tmpdir(), 'naminami-'));
    await build({ root, logLevel: 'silent', build: { outDir, emptyOutDir: true } });
    html = read('index.html').toString();
  }, 60_000);
  afterAll(() => rmSync(outDir, { recursive: true, force: true }));

  it('three.js の著作権表示と許諾文を同梱し、画面から開ける', () => {
    const licenses = read('licenses.txt').toString();
    expect(licenses).toMatch(/Copyright © [\d-]+ three\.js authors/);
    expect(licenses).toContain('Permission is hereby granted, free of charge');
    expect(html).toContain('href="./licenses.txt"');
  });

  it('SNSで共有したときに題名・説明・画像が出る', () => {
    expect(meta('og:title')).toBe('なみなみ');
    expect(meta('og:description')).toBeTruthy();
    expect(meta('og:url')).toBe(SITE);
    expect(meta('og:image')).toBe(`${SITE}ogp.png`);
    expect(meta('twitter:card')).toBe('summary_large_image');
    expect(pngSize(read('ogp.png'))).toEqual([1200, 630]);
  });

  it('ホーム画面に追加したときのアイコンがある', () => {
    expect(html).toContain('rel="apple-touch-icon"');
    expect(html).toContain('rel="icon"');
    expect(html).toContain('rel="manifest"');
    expect(pngSize(read('apple-touch-icon.png'))).toEqual([180, 180]);

    const manifest = JSON.parse(read('manifest.webmanifest'));
    expect(manifest.name).toBe('なみなみ');
    expect(manifest.start_url).toBe('./');
    expect(manifest.icons.map((icon) => icon.sizes)).toEqual(['192x192', '512x512']);
    for (const icon of manifest.icons) {
      expect(pngSize(read(icon.src)).join('x')).toBe(icon.sizes);
    }
  });
});

it('初版のバージョンは 1.0.0', () => {
  expect(JSON.parse(readFileSync(join(root, 'package.json'))).version).toBe('1.0.0');
});
