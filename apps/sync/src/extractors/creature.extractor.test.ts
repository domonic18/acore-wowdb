import { describe, expect, it } from 'vitest';

import { encodeWdbc, type WdbcCellInput } from '../../tests/helpers/wdbc-builder.js';
import { InMemoryDbcSource } from './dbc/dbc-source.js';
import { extractCreatureDbc } from './creature.extractor.js';

/** locstring 展开：16 个 locale 字段 + mask，仅 zhCN（index 4）有值 */
function locstring(zhCn: string, enUs = ''): WdbcCellInput[] {
  return [enUs, '', '', '', zhCn, ...Array.from({ length: 11 }, () => ''), 16712190];
}

const DISPLAY_INFO = encodeWdbc([
  [
    4,
    100,
    0,
    0,
    { float: 1 },
    255,
    'tex1',
    '',
    '',
    'Spell_Nature_Web',
    { int32: 1 },
    0,
    0,
    0,
    0,
    0,
  ],
  [13, 101, 0, 0, { float: 1 }, 255, 'tex1', '', '', '', { int32: 0 }, 0, 0, 0, 0, 0],
]);

const FAMILY = encodeWdbc([
  [
    1,
    { float: 0.7 },
    1,
    { float: 1 },
    60,
    208,
    270,
    1,
    0,
    23,
    ...locstring('狼'),
    'Interface\\Icons\\Ability_Hunter_Pet_Wolf',
  ],
  [2, { float: 0.7 }, 1, { float: 1.1 }, 60, 209, 270, 3, 0, 5, ...locstring('豹'), ''],
]);

const TYPE = encodeWdbc([
  [1, ...locstring('野兽'), 0],
  [10, ...locstring('未指定'), 0],
]);

function makeSource(): InMemoryDbcSource {
  return new InMemoryDbcSource({
    CreatureDisplayInfo: DISPLAY_INFO,
    CreatureFamily: FAMILY,
    CreatureType: TYPE,
  });
}

describe('extractCreatureDbc', () => {
  it('当读取头像字段时应保留裸名并转小写', async () => {
    const { data } = await extractCreatureDbc(makeSource());
    expect(data.portraitByDisplayId.get(4)).toBe('spell_nature_web');
  });

  it('当头像字段为空时不应写入映射', async () => {
    const { data } = await extractCreatureDbc(makeSource());
    expect(data.portraitByDisplayId.has(13)).toBe(false);
    expect(data.portraitByDisplayId.size).toBe(1);
  });

  it('当读取家族时应取 zhCN 名并剥离 Interface\\Icons\\ 前缀', async () => {
    const { data } = await extractCreatureDbc(makeSource());
    expect(data.familyById.get(1)).toEqual({
      nameZh: '狼',
      icon: 'ability_hunter_pet_wolf',
    });
    expect(data.familyById.get(2)).toEqual({ nameZh: '豹', icon: '' });
  });

  it('当读取类型时应以 ID（1..13）为键返回 zhCN 名', async () => {
    const { data } = await extractCreatureDbc(makeSource());
    expect(data.typeNameById.get(1)).toBe('野兽');
    expect(data.typeNameById.get(10)).toBe('未指定');
  });

  it('当生成指纹时应串接三个文件指纹且不超过 64 字符', async () => {
    const { fingerprint } = await extractCreatureDbc(makeSource());
    expect(fingerprint).toMatch(/^CDI:[0-9a-f]{10},CF:[0-9a-f]{10},CT:[0-9a-f]{10}$/);
    expect(fingerprint.length).toBeLessThanOrEqual(64);
  });

  it('当 DBC 文件缺失时应拒绝', async () => {
    const source = new InMemoryDbcSource({ CreatureDisplayInfo: DISPLAY_INFO });
    await expect(extractCreatureDbc(source)).rejects.toThrow(/CreatureFamily\.dbc/);
  });
});
