import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { buildMpq, type MpqFixtureFile } from '../../../tests/helpers/mpq-builder.js';
import { extractDbcFromClient } from './dbc-extract.js';
import { GLYPH_SLOT_LAYOUT, LOCK_TYPE_LAYOUT, MAP_LAYOUT, SPELL_ICON_LAYOUT } from './layouts.js';

const tempDirs: string[] = [];

afterEach(async () => {
  for (const dir of tempDirs.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

const oldSpellIcon = Buffer.from('old spell icon bytes');
const newSpellIcon = Buffer.from('new spell icon bytes from patch');
const mapBytes = Buffer.from('map bytes from common');

/** base 归档含旧 SpellIcon + Map + 加密的 GlyphSlot；patch 归档覆盖 SpellIcon；LockType 两边都没有 */
async function makeClientDir(): Promise<string> {
  const mpqDir = await makeTempDir('wowdb-dbc-extract-mpq-');
  const baseFiles: readonly MpqFixtureFile[] = [
    {
      name: '(listfile)',
      data: Buffer.from(
        'DBFilesClient\\SpellIcon.dbc\r\nDBFilesClient\\Map.dbc\r\nDBFilesClient\\GlyphSlot.dbc\r\n',
        'latin1',
      ),
      encoding: 'zlib',
    },
    { name: 'DBFilesClient\\SpellIcon.dbc', data: oldSpellIcon, encoding: 'zlib' },
    { name: 'DBFilesClient\\Map.dbc', data: mapBytes },
    { name: 'DBFilesClient\\GlyphSlot.dbc', data: Buffer.from('locked'), encoding: 'encrypted' },
  ];
  const patchFiles: readonly MpqFixtureFile[] = [
    {
      name: '(listfile)',
      data: Buffer.from('DBFilesClient\\SpellIcon.dbc\r\n', 'latin1'),
    },
    { name: 'DBFilesClient\\SpellIcon.dbc', data: newSpellIcon, encoding: 'stored-single' },
  ];
  await writeFile(join(mpqDir, 'common.MPQ'), buildMpq(baseFiles));
  await writeFile(join(mpqDir, 'patch.MPQ'), buildMpq(patchFiles));
  return mpqDir;
}

const layouts = [SPELL_ICON_LAYOUT, MAP_LAYOUT, GLYPH_SLOT_LAYOUT, LOCK_TYPE_LAYOUT];

describe('extractDbcFromClient', () => {
  it('当 base 与 patch 都含同一 DBC 时应取后加载归档的字节并按 last-wins 落盘', async () => {
    const mpqDir = await makeClientDir();
    const outDir = await makeTempDir('wowdb-dbc-extract-out-');

    const result = await extractDbcFromClient({ mpqDir, outDir, layouts });

    expect(result.archives).toHaveLength(2);
    expect(result.listfileAvailable).toBe(true);
    expect(result).toMatchObject({ extracted: 2, skipped: 0, missing: 1, unsupported: 1 });
    expect(result.entries.map((entry) => [entry.name, entry.status])).toEqual([
      ['SpellIcon', 'extracted'],
      ['Map', 'extracted'],
      ['GlyphSlot', 'unsupported'],
      ['LockType', 'missing'],
    ]);
    expect(await readFile(join(outDir, 'SpellIcon.dbc'))).toEqual(newSpellIcon);
    expect(await readFile(join(outDir, 'Map.dbc'))).toEqual(mapBytes);
    await expect(readFile(join(outDir, 'GlyphSlot.dbc'))).rejects.toMatchObject({ code: 'ENOENT' });
    await expect(readFile(join(outDir, 'LockType.dbc'))).rejects.toMatchObject({ code: 'ENOENT' });
    await expect(readFile(join(outDir, 'SpellIcon.dbc.tmp'))).rejects.toMatchObject({
      code: 'ENOENT',
    });
  });

  it('当输出文件已存在且未指定 overwrite 时应跳过且不改动原文件', async () => {
    const mpqDir = await makeClientDir();
    const outDir = await makeTempDir('wowdb-dbc-extract-out-');
    const existing = Buffer.from('already here');
    await writeFile(join(outDir, 'SpellIcon.dbc'), existing);

    const result = await extractDbcFromClient({ mpqDir, outDir, layouts });

    expect(result.entries[0]).toMatchObject({ name: 'SpellIcon', status: 'skipped' });
    expect(await readFile(join(outDir, 'SpellIcon.dbc'))).toEqual(existing);
  });

  it('当指定 overwrite 时应重写已存在的输出文件', async () => {
    const mpqDir = await makeClientDir();
    const outDir = await makeTempDir('wowdb-dbc-extract-out-');
    await writeFile(join(outDir, 'SpellIcon.dbc'), Buffer.from('stale'));

    const result = await extractDbcFromClient({ mpqDir, outDir, layouts, overwrite: true });

    expect(result.entries[0]?.status).toBe('extracted');
    expect(await readFile(join(outDir, 'SpellIcon.dbc'))).toEqual(newSpellIcon);
  });

  it('当输出目录不存在时应自动创建', async () => {
    const mpqDir = await makeClientDir();
    const root = await makeTempDir('wowdb-dbc-extract-out-');
    const outDir = join(root, 'nested', 'dbc');

    const result = await extractDbcFromClient({ mpqDir, outDir, layouts: [SPELL_ICON_LAYOUT] });

    expect(result.extracted).toBe(1);
    expect(await readFile(join(outDir, 'SpellIcon.dbc'))).toEqual(newSpellIcon);
  });

  it('当所有归档都读不到 listfile 时应标记不可用并把读不出的文件归为 missing', async () => {
    const mpqDir = await makeTempDir('wowdb-dbc-extract-mpq-');
    await writeFile(
      join(mpqDir, 'patch.MPQ'),
      buildMpq([
        { name: 'DBFilesClient\\GlyphSlot.dbc', data: Buffer.from('x'), encoding: 'encrypted' },
      ]),
    );
    const outDir = await makeTempDir('wowdb-dbc-extract-out-');

    const result = await extractDbcFromClient({ mpqDir, outDir, layouts: [GLYPH_SLOT_LAYOUT] });

    expect(result.listfileAvailable).toBe(false);
    expect(result).toMatchObject({ missing: 1, unsupported: 0 });
  });

  it('当没有任何可加载归档时应抛错', async () => {
    const mpqDir = await makeTempDir('wowdb-dbc-extract-mpq-');
    await writeFile(join(mpqDir, 'backup.MPQ'), buildMpq([]));

    await expect(
      extractDbcFromClient({ mpqDir, outDir: mpqDir, layouts: [SPELL_ICON_LAYOUT] }),
    ).rejects.toThrow(/没有可用的归档/);
  });

  it('当传入空布局列表时应不读任何文件并返回空结果', async () => {
    const mpqDir = await makeClientDir();
    const outDir = await makeTempDir('wowdb-dbc-extract-out-');

    const result = await extractDbcFromClient({ mpqDir, outDir, layouts: [] });

    expect(result.entries).toEqual([]);
    expect(result).toMatchObject({ extracted: 0, skipped: 0, missing: 0, unsupported: 0 });
  });
});
