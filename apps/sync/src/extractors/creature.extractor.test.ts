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

/** FactionTemplate 14 列：ID / Faction / Flags / OurMask / FriendlyMask / HostileMask / Enemy×4 / Friend×4 */
const FACTION_TEMPLATE = encodeWdbc([
  [1, 1, 72, 0b011, 0b010, 0b1100, 0, 0, 0, 0, 0, 0, 0, 0],
  [2, 2, 72, 0b101, 0b100, 0b1010, 0, 0, 0, 0, 0, 0, 0, 0],
  [11, 72, 2081, 0b011, 0b010, 0b1100, 0, 0, 0, 0, 72, 0, 0, 0],
  [20, 16, 1, 0b1000, 0, 1, 0, 0, 0, 0, 16, 0, 0, 0],
]);

/** Faction 57 列：0–22 为 ID / 声望索引 / 基础声望×16 / 父阵营 / spillover×4，Name_lang 自 23 起 */
function factionRow(id: number, nameZh: string): WdbcCellInput[] {
  const head: WdbcCellInput[] = Array.from({ length: 23 }, () => 0);
  head[0] = id;
  head[1] = { int32: -1 };
  return [...head, ...locstring(nameZh), ...Array.from({ length: 17 }, () => '')];
}

const FACTION = encodeWdbc([
  factionRow(16, '河爪豺狼人'),
  factionRow(72, '暴风城'),
  factionRow(999, ''),
]);

function makeSource(): InMemoryDbcSource {
  return new InMemoryDbcSource({
    CreatureDisplayInfo: DISPLAY_INFO,
    CreatureFamily: FAMILY,
    CreatureType: TYPE,
    FactionTemplate: FACTION_TEMPLATE,
    Faction: FACTION,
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

  it('当生成指纹时应串接五个文件指纹且不超过 64 字符', async () => {
    const { fingerprint } = await extractCreatureDbc(makeSource());
    expect(fingerprint).toMatch(
      /^CDI:[0-9a-f]{8},CF:[0-9a-f]{8},CT:[0-9a-f]{8},FT:[0-9a-f]{8},FC:[0-9a-f]{8}$/,
    );
    expect(fingerprint.length).toBeLessThanOrEqual(64);
  });

  it('当读取阵营模板时应解析掩码并剔除空的敌友槽位', async () => {
    const { data } = await extractCreatureDbc(makeSource());
    expect(data.factionTemplates.get(1)).toEqual({
      id: 1,
      factionId: 1,
      ourMask: 0b011,
      friendlyMask: 0b010,
      hostileMask: 0b1100,
      enemyFactions: [],
      friendFactions: [],
    });
    expect(data.factionTemplates.get(11)?.friendFactions).toEqual([72]);
    expect(data.factionTemplates.get(20)?.friendFactions).toEqual([16]);
    expect(data.factionTemplates.size).toBe(4);
  });

  it('当读取阵营名时应以 zhCN 为键且跳过空名', async () => {
    const { data } = await extractCreatureDbc(makeSource());
    expect(data.factionNameById.get(72)).toBe('暴风城');
    expect(data.factionNameById.get(16)).toBe('河爪豺狼人');
    expect(data.factionNameById.has(999)).toBe(false);
  });

  it('当 DBC 文件缺失时应拒绝', async () => {
    const source = new InMemoryDbcSource({ CreatureDisplayInfo: DISPLAY_INFO });
    await expect(extractCreatureDbc(source)).rejects.toThrow(/CreatureFamily\.dbc/);
  });
});
