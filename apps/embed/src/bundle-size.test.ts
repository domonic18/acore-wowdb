// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

import { GZIP_LIMIT } from '../scripts/limits.mjs';

const bundlePath = fileURLToPath(new URL('../dist/power.js', import.meta.url));

describe('power.js 产物体积与安全特征', () => {
  const source = readFileSync(bundlePath);

  it('gzip 后不超过 15KB', () => {
    expect(gzipSync(source, { level: 9 }).byteLength).toBeLessThanOrEqual(GZIP_LIMIT);
  });

  it('产物为自包含 IIFE，不含被禁用的 DOM 写入 API', () => {
    const text = source.toString('utf8');
    expect(text).not.toContain('innerHTML');
    expect(text).not.toContain('outerHTML');
    expect(text).not.toContain('document.write');
    expect(text).not.toContain('dangerouslySetInnerHTML');
  });
});
