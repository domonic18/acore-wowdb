import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { encodeWdbc } from '../../../tests/helpers/wdbc-builder.js';
import { checkDbcDir, summarizeDbcCheck, type DbcCheckReport } from './dbc-check.js';
import { MAP_LAYOUT, SPELL_ICON_LAYOUT, WORLD_MAP_AREA_LAYOUT } from './layouts.js';

const tempDirs: string[] = [];
let dir: string;

/** 非 ok 报告的原因（ok 变体没有 detail，返回空串便于断言） */
const detailOf = (report: DbcCheckReport | undefined): string =>
  report && report.status !== 'ok' ? report.detail : '';

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'wowdb-dbc-check-'));
  tempDirs.push(dir);
});

afterEach(async () => {
  for (const item of tempDirs.splice(0)) {
    await rm(item, { recursive: true, force: true });
  }
});

/** SpellIcon（2 字段）合法样本 */
const spellIconBytes = encodeWdbc([[1, 'Spell_Holy_FistOfJustice']]);

describe('checkDbcDir', () => {
  it('当目录内文件与布局一致时应报告 ok 且带记录数与指纹', async () => {
    await writeFile(join(dir, 'SpellIcon.dbc'), spellIconBytes);
    await writeFile(
      join(dir, 'WorldMapArea.dbc'),
      encodeWdbc([
        [1, 0, 12, 0, 0, 0, 0, 0, 0, 0, 0],
        [2, 0, 12, 0, 0, 0, 0, 0, 0, 0, 0],
      ]),
    );

    const reports = await checkDbcDir(dir, [SPELL_ICON_LAYOUT, WORLD_MAP_AREA_LAYOUT]);

    expect(reports).toHaveLength(2);
    expect(reports[0]).toMatchObject({ name: 'SpellIcon', status: 'ok', recordCount: 1 });
    expect(reports[0]?.status === 'ok' && reports[0].fingerprint).toMatch(/^[0-9a-f]{16}$/);
    expect(reports[1]).toMatchObject({ name: 'WorldMapArea', status: 'ok', recordCount: 2 });
    expect(reports[1]?.filePath).toBe(join(dir, 'WorldMapArea.dbc'));
  });

  it('当文件不存在时应报告 missing 且不读取其它布局', async () => {
    const reports = await checkDbcDir(dir, [SPELL_ICON_LAYOUT, MAP_LAYOUT]);

    expect(reports.map((report) => report.status)).toEqual(['missing', 'missing']);
    expect(reports[0]).toMatchObject({ name: 'SpellIcon', filePath: join(dir, 'SpellIcon.dbc') });
    expect(detailOf(reports[0])).toBe('文件不存在');
  });

  it('当字段数与布局不符时应报告 mismatch 并带布局差异', async () => {
    await writeFile(
      join(dir, 'SpellIcon.dbc'),
      encodeWdbc([[1, 'Spell_Holy_FistOfJustice', 0]], SPELL_ICON_LAYOUT.fieldCount + 1),
    );

    const [report] = await checkDbcDir(dir, [SPELL_ICON_LAYOUT]);

    expect(report).toMatchObject({ status: 'mismatch' });
    expect(detailOf(report)).toMatch(/期望 2 字段.*实际 3 字段/);
  });

  it('当文件不是 WDBC 时应报告 invalid', async () => {
    await writeFile(join(dir, 'SpellIcon.dbc'), Buffer.from('not a dbc file at all.....'));

    const [report] = await checkDbcDir(dir, [SPELL_ICON_LAYOUT]);

    expect(report).toMatchObject({ status: 'invalid' });
    expect(detailOf(report)).toMatch(/不是 WDBC 文件/);
  });

  it('当读取出现非 ENOENT 错误时应原样抛出', async () => {
    await mkdir(join(dir, 'SpellIcon.dbc'));

    await expect(checkDbcDir(dir, [SPELL_ICON_LAYOUT])).rejects.toMatchObject({ code: 'EISDIR' });
  });

  it('当传入空布局列表时应返回空报告', async () => {
    expect(await checkDbcDir(dir, [])).toEqual([]);
  });
});

describe('summarizeDbcCheck', () => {
  it('当汇总各类状态时应按状态计数', async () => {
    await writeFile(join(dir, 'SpellIcon.dbc'), spellIconBytes);
    await writeFile(join(dir, 'WorldMapArea.dbc'), Buffer.from('garbage!'));

    const reports = await checkDbcDir(dir, [SPELL_ICON_LAYOUT, WORLD_MAP_AREA_LAYOUT, MAP_LAYOUT]);
    const summary = summarizeDbcCheck(dir, reports);

    expect(summary).toEqual({
      dir,
      total: 3,
      passed: 1,
      missing: 1,
      invalid: 1,
      mismatch: 0,
    });
  });

  it('当校验通过时不应改动源文件', async () => {
    await writeFile(join(dir, 'SpellIcon.dbc'), spellIconBytes);

    await checkDbcDir(dir, [SPELL_ICON_LAYOUT]);

    expect(await readFile(join(dir, 'SpellIcon.dbc'))).toEqual(spellIconBytes);
  });
});
