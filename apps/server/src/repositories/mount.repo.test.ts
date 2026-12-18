import { describe, expect, it } from 'vitest';

import { toMountSummary } from './mount.repo.js';

describe('toMountSummary', () => {
  const baseMountRow = {
    spell_id: 33388,
    name_zh: '棕色驭风者',
    name_en: 'Brown Wind Rider',
    icon: 'ability_mount_ridinghorse',
    mount_type: 'flying' as const,
    source_mask: 0,
    speed_ground: 0,
    speed_flying: 280,
    cu_flags: 0,
    item_id: 14242,
    item_name_zh: '棕色驭风者缰绳',
    item_name_en: 'Brown Wind Rider Reins',
    item_quality: 4,
    item_race_mask: 0,
    creature_id: 1234,
    creature_name_zh: '棕色驭风者',
  };

  it('当缰绳物品种族掩码为 0 时应按双方皆可展示并映射物品与生物字段', () => {
    expect(toMountSummary(baseMountRow)).toEqual({
      spellId: 33388,
      nameZh: '棕色驭风者',
      nameEn: 'Brown Wind Rider',
      icon: 'ability_mount_ridinghorse',
      mountType: 'flying',
      speedGround: 0,
      speedFlying: 280,
      sourceMask: 0,
      side: 'both',
      itemId: 14242,
      itemNameZh: '棕色驭风者缰绳',
      itemNameEn: 'Brown Wind Rider Reins',
      itemQuality: 4,
      creatureId: 1234,
      creatureNameZh: '棕色驭风者',
      cuFlags: 0,
    });
  });

  it.each([
    { raceMask: 1, side: 'alliance' },
    { raceMask: 2, side: 'horde' },
    { raceMask: 3, side: 'both' },
  ] as const)('当缰绳物品种族掩码为 $raceMask 时应映射 side=$side', ({ raceMask, side }) => {
    expect(toMountSummary({ ...baseMountRow, item_race_mask: raceMask }).side).toBe(side);
  });

  it('当坐骑无缰绳物品时应把 side 回落为 both 且物品字段取默认值', () => {
    expect(
      toMountSummary({
        ...baseMountRow,
        item_id: null,
        item_name_zh: null,
        item_name_en: null,
        item_quality: null,
        item_race_mask: null,
        creature_id: null,
        creature_name_zh: null,
      }),
    ).toMatchObject({
      side: 'both',
      itemId: null,
      itemNameZh: '',
      itemNameEn: '',
      itemQuality: -1,
      creatureId: null,
      creatureNameZh: '',
    });
  });
});
