import { describe, expect, it } from 'vitest';

import type { FactionTemplateEntry } from './faction.js';
import { resolveCreatureFaction, resolveFactionSide } from './faction.js';

function template(
  id: number,
  factionId: number,
  ourMask: number,
  friendlyMask: number,
  hostileMask: number,
  extra: Partial<Pick<FactionTemplateEntry, 'enemyFactions' | 'friendFactions'>> = {},
): FactionTemplateEntry {
  return {
    id,
    factionId,
    ourMask,
    friendlyMask,
    hostileMask,
    enemyFactions: [],
    friendFactions: [],
    ...extra,
  };
}

/** 真实 FactionTemplate 1 / 2：联盟玩家 OurMask 3、部落玩家 OurMask 5 */
const players: readonly FactionTemplateEntry[] = [
  template(1, 1, 0b011, 0b010, 0b1100),
  template(2, 2, 0b101, 0b100, 0b1010),
];

describe('resolveCreatureFaction', () => {
  it('当 faction 为 0 或模板不存在时应为中立且对双方中立', () => {
    const templates = new Map(players.map((row) => [row.id, row]));
    expect(resolveCreatureFaction(0, templates)).toEqual({
      side: 0,
      alliance: 'neutral',
      horde: 'neutral',
    });
    expect(resolveCreatureFaction(999999, templates).alliance).toBe('neutral');
  });

  it('当为暴风城卫兵（模板 11）时应归联盟且对部落敌对', () => {
    const templates = new Map(
      [...players, template(11, 72, 0b011, 0b010, 0b1100)].map((row) => [row.id, row]),
    );
    expect(resolveCreatureFaction(11, templates)).toEqual({
      side: 1,
      alliance: 'friendly',
      horde: 'hostile',
    });
  });

  it('当为奥格瑞玛步兵（模板 85）时应归部落且对联盟敌对', () => {
    const templates = new Map(
      [...players, template(85, 76, 0b101, 0b100, 0b1010)].map((row) => [row.id, row]),
    );
    expect(resolveCreatureFaction(85, templates)).toEqual({
      side: 2,
      alliance: 'hostile',
      horde: 'friendly',
    });
  });

  it('当为灵魂医者（模板 35）时应对双方友善并归双方', () => {
    const templates = new Map(
      [...players, template(35, 31, 0, 0b0001, 0, { friendFactions: [31] })].map((row) => [
        row.id,
        row,
      ]),
    );
    expect(resolveCreatureFaction(35, templates)).toEqual({
      side: 3,
      alliance: 'friendly',
      horde: 'friendly',
    });
  });

  it('当为霍格（模板 20，野兽组）时应对双方敌对且 side 为 0', () => {
    const templates = new Map(
      [...players, template(20, 16, 0b1000, 0, 0b0001, { friendFactions: [16] })].map((row) => [
        row.id,
        row,
      ]),
    );
    expect(resolveCreatureFaction(20, templates)).toEqual({
      side: 0,
      alliance: 'hostile',
      horde: 'hostile',
    });
  });

  it('当为无掩码生物（模板 7）时应保持中立', () => {
    const templates = new Map([...players, template(7, 7, 0, 0, 0)].map((row) => [row.id, row]));
    expect(resolveCreatureFaction(7, templates)).toEqual({
      side: 0,
      alliance: 'neutral',
      horde: 'neutral',
    });
  });

  it('当为部落友军（模板 83）时应在缺玩家模板 2 时不凭单侧敌对判定 side', () => {
    const onlyAlliance = new Map(
      [players[0]!, template(83, 66, 0b100, 0b100, 0b010)].map((row) => [row.id, row]),
    );
    const result = resolveCreatureFaction(83, onlyAlliance);
    expect(result).toEqual({ side: 0, alliance: 'hostile', horde: 'neutral' });
  });

  it('当为声望阵营（模板 1254）时应按默认声望对双方中立', () => {
    const templates = new Map(
      [...players, template(1254, 609, 0b0001, 0, 0b1000, { friendFactions: [609] })].map((row) => [
        row.id,
        row,
      ]),
    );
    expect(resolveCreatureFaction(1254, templates)).toEqual({
      side: 0,
      alliance: 'neutral',
      horde: 'neutral',
    });
  });

  it('当同阵营或列入友好列表时应为友善', () => {
    const templates = new Map(
      [
        ...players,
        template(500, 1, 0, 0, 0),
        template(501, 999, 0, 0, 0, { friendFactions: [1] }),
        template(502, 998, 0, 0, 0, { enemyFactions: [2] }),
      ].map((row) => [row.id, row]),
    );
    expect(resolveCreatureFaction(500, templates).alliance).toBe('friendly');
    expect(resolveCreatureFaction(501, templates).alliance).toBe('friendly');
    expect(resolveCreatureFaction(502, templates).horde).toBe('hostile');
  });
});

describe('resolveFactionSide', () => {
  // 真实 Faction.dbc 样本：铁炉堡 47 / 幽暗城 68 / 奥尔多 932 / 库雷尼 978 / 血帆海盗 87 / 黑锋骑士团 1098 / 藏宝海湾 21
  it.each([
    ['联盟主城：联盟 3100、部落 -42000', 1, [1097, 690, 4, 0], [3100, -42000, 4000, 0]],
    ['部落主城：部落 3100、联盟 -42000', 2, [162, 1101, 16, 512], [500, -42000, 4000, 3100]],
    ['通用槽位全员 0 被德莱尼 / 血精灵特化覆盖', 1, [255, 1024, 512, 0], [0, 3500, -3500, 0]],
    ['库雷尼：联盟冷淡可修、部落敌对', 1, [1101, 690, 0, 0], [-1200, -42000, 0, 0]],
    ['血帆海盗：全员敌对', 3, [1791, 0, 0, 0], [-6500, 0, 0, 0]],
    ['藏宝海湾：全员 500', 3, [1791, 0, 0, 0], [500, 0, 0, 0]],
    ['黑锋骑士团：无种族槽位', 3, [0, 0, 0, 0], [3200, 0, 0, 0]],
    ['部落先遣军：部落 0、联盟 -42000', 2, [690, 1101, 0, 0], [0, -42000, 0, 0]],
  ])('当 %s 时应归 %i', (_label, expected, raceMasks, baseRepValues) => {
    expect(resolveFactionSide(raceMasks, baseRepValues)).toBe(expected);
  });
});
