import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { encodeWdbc } from '../../../tests/helpers/wdbc-builder.js';
import { DbcLayoutError, FileDbcSource, InMemoryDbcSource, openDbcBuffer } from './dbc-source.js';
import type { DbcLayout } from './layouts.js';
import { ITEM_DISPLAY_INFO_LAYOUT } from './layouts.js';

const MINIMAL_LAYOUT: DbcLayout = {
  name: 'TestDb',
  build: '3.3.5.12340',
  source: 'test fixture',
  license: 'CC BY-SA 4.0',
  fieldCount: 2,
  recordSize: 8,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'Icon', type: 'string' },
  ],
};

const VALID_BUFFER = encodeWdbc([
  [1, 'inv_sword_01'],
  [2, ''],
]);
const MISMATCH_BUFFER = encodeWdbc([[1, 2, 3]]);

describe('openDbcBuffer', () => {
  it('当文件头与布局一致时应返回表与 16 位 SHA-256 指纹', () => {
    const opened = openDbcBuffer(MINIMAL_LAYOUT, VALID_BUFFER);
    expect(opened.table.rowCount).toBe(2);
    expect(opened.table.string(0, 1)).toBe('inv_sword_01');
    expect(opened.fingerprint).toBe(
      createHash('sha256').update(VALID_BUFFER).digest('hex').slice(0, 16),
    );
    expect(opened.fingerprint).toHaveLength(16);
  });

  it('当文件头字段数或记录大小与布局不符时应抛 DbcLayoutError', () => {
    expect(() => openDbcBuffer(MINIMAL_LAYOUT, MISMATCH_BUFFER)).toThrow(DbcLayoutError);
    expect(() => openDbcBuffer(MINIMAL_LAYOUT, MISMATCH_BUFFER)).toThrow(/TestDb 布局不匹配/);
  });

  it('当缓冲区不是 WDBC 时应抛错而非 DbcLayoutError', () => {
    expect(() => openDbcBuffer(MINIMAL_LAYOUT, Buffer.alloc(30))).toThrow(/不是 WDBC/);
  });
});

describe('InMemoryDbcSource', () => {
  it('当以 Map 提供带扩展名文件时应能打开并读取', async () => {
    const source = new InMemoryDbcSource(new Map([['TestDb.dbc', VALID_BUFFER]]));
    const opened = await source.open(MINIMAL_LAYOUT);
    expect(opened.table.uint32(0, 0)).toBe(1);
  });

  it('当以对象字面量提供不带扩展名文件时应能打开', async () => {
    const source = new InMemoryDbcSource({ TestDb: VALID_BUFFER });
    const opened = await source.open(MINIMAL_LAYOUT);
    expect(opened.table.uint32(1, 0)).toBe(2);
  });

  it('当请求的 DBC 不存在时应拒绝并提示文件名', async () => {
    const source = new InMemoryDbcSource({ Other: VALID_BUFFER });
    await expect(source.open(MINIMAL_LAYOUT)).rejects.toThrow(/缺少 TestDb\.dbc/);
  });

  it('当布局不匹配时应拒绝', async () => {
    const source = new InMemoryDbcSource({ TestDb: MISMATCH_BUFFER });
    await expect(source.open(MINIMAL_LAYOUT)).rejects.toThrow(DbcLayoutError);
  });
});

describe('FileDbcSource', () => {
  let dir: string;

  afterAll(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  it('当目录下存在同名 .dbc 时应读取并校验布局', async () => {
    dir = await mkdtemp(join(tmpdir(), 'wowdb-dbc-test-'));
    await writeFile(join(dir, 'TestDb.dbc'), VALID_BUFFER);
    const opened = await new FileDbcSource(dir).open(MINIMAL_LAYOUT);
    expect(opened.table.string(0, 1)).toBe('inv_sword_01');
    expect(opened.layout).toBe(MINIMAL_LAYOUT);
  });

  it('当文件缺失时应抛 ENOENT', async () => {
    await expect(new FileDbcSource('/nonexistent-dbc-dir').open(MINIMAL_LAYOUT)).rejects.toThrow(
      /ENOENT/,
    );
  });
});

describe('ITEM_DISPLAY_INFO_LAYOUT 与真实文件头', () => {
  it('当用 25 列空表模拟真实文件头时应通过布局校验', () => {
    const headerOnly = encodeWdbc(
      Array.from({ length: 3 }, (_, i) => [i + 1, ...Array(24).fill(0)]),
    );
    const opened = openDbcBuffer(ITEM_DISPLAY_INFO_LAYOUT, headerOnly);
    expect(opened.table.header.recordSize).toBe(100);
  });
});
