import type { CreaturesTable } from '@acore-wowdb/db';
import type { Selectable } from 'kysely';
import { describe, expect, it } from 'vitest';

import { toNpcDetail, toNpcSpawn, toNpcSummary, type SpawnWithZoneRow } from './npc.repo.js';

function makeCreatureRow(
  overrides: Partial<Selectable<CreaturesTable>> = {},
): Selectable<CreaturesTable> {
  return {
    id: 30641,
    name_zh: '辛达苟斯',
    name_en: 'Sindragosa',
    sub_name_zh: '冰霜女王',
    sub_name_en: 'The Frost Queen',
    icon: 'ability_boss_sindragosa',
    display_id: 30842,
    min_level: 80,
    max_level: 83,
    rank_type: 3,
    creature_type: 2,
    family_id: 0,
    faction_id: 14,
    side: 0,
    npc_flags: 0,
    zone_id: 4812,
    base_creature_id: null,
    difficulty_ids_json: [36853, 38435],
    is_boss: true,
    cu_flags: 0,
    detail_json: {
      typeNameZh: '龙类',
      familyNameZh: '',
      unitClass: 1,
      healthModifier: 1250,
      lootId: 36497,
    },
    ...overrides,
  };
}

describe('toNpcSummary', () => {
  it('当数据库行齐全时应映射为 camelCase 并从 detail_json 拍平类型与家族中文名', () => {
    const summary = toNpcSummary(makeCreatureRow());

    expect(summary).toMatchObject({
      id: 30641,
      nameZh: '辛达苟斯',
      nameEn: 'Sindragosa',
      subNameZh: '冰霜女王',
      icon: 'ability_boss_sindragosa',
      displayId: 30842,
      minLevel: 80,
      maxLevel: 83,
      rankType: 3,
      creatureType: 2,
      typeNameZh: '龙类',
      familyId: 0,
      familyNameZh: '',
      zoneId: 4812,
      baseCreatureId: null,
      difficultyIds: [36853, 38435],
      isBoss: true,
      cuFlags: 0,
      side: 0,
    });
  });

  it('当行带阵营归属时应映射 side', () => {
    expect(toNpcSummary(makeCreatureRow({ side: 2 })).side).toBe(2);
  });

  it('当 detail_json / difficulty_ids_json 为 null 时应回落到契约默认值', () => {
    const summary = toNpcSummary(
      makeCreatureRow({
        detail_json: null,
        difficulty_ids_json: null,
        display_id: null,
        zone_id: null,
        is_boss: false,
      }),
    );

    expect(summary.typeNameZh).toBe('');
    expect(summary.familyNameZh).toBe('');
    expect(summary.difficultyIds).toEqual([]);
    expect(summary.displayId).toBeNull();
    expect(summary.zoneId).toBeNull();
    expect(summary.isBoss).toBe(false);
  });

  it('当 difficulty_ids_json 为 JSON 字符串或含非正整数时应只保留合法变体 ID', () => {
    expect(
      toNpcSummary(makeCreatureRow({ difficulty_ids_json: '[36853,0,-1,1.5]' })).difficultyIds,
    ).toEqual([36853]);
  });
});

describe('toNpcDetail', () => {
  it('当 detail_json 仅有部分字段时应由 npcDetailJsonSchema 补齐默认值', () => {
    const detail = toNpcDetail(makeCreatureRow());

    expect(detail.detail.typeNameZh).toBe('龙类');
    expect(detail.detail.lootId).toBe(36497);
    expect(detail.detail.healthModifier).toBe(1250);
    expect(detail.detail.manaModifier).toBe(1);
    expect(detail.detail.speedWalk).toBe(1);
    expect(detail.detail.unitFlags).toBe(0);
  });
});

describe('toNpcSpawn', () => {
  it('当刷新点行齐全时应映射为 NpcSpawn 并保留可空列', () => {
    const row: SpawnWithZoneRow = {
      id: 42,
      entity_type: 'creature',
      entity_id: 30641,
      guid: 123456,
      map_id: 631,
      zone_id: 4812,
      zone_name_zh: null,
      zone_name_en: null,
      floor: 0,
      area_x: null,
      area_y: null,
      world_x: 5853.2,
      world_y: 1621.4,
      world_z: 621.5,
      respawn_sec: 604800,
      spawn_mask: 1,
      phase_mask: 1,
    };

    expect(toNpcSpawn(row)).toEqual({
      id: 42,
      guid: 123456,
      mapId: 631,
      zoneId: 4812,
      zoneNameZh: '',
      zoneNameEn: '',
      floor: 0,
      areaX: null,
      areaY: null,
      worldX: 5853.2,
      worldY: 1621.4,
      worldZ: 621.5,
      respawnSec: 604800,
      spawnMask: 1,
      phaseMask: 1,
    });
  });

  it('当刷新点带百分比投影坐标时应映射为 areaX / areaY', () => {
    const spawn = toNpcSpawn({ ...makeSpawnRow(), area_x: 42.5, area_y: 88.25 });

    expect(spawn.areaX).toBe(42.5);
    expect(spawn.areaY).toBe(88.25);
  });

  it('当刷新点 join 到区域名时应随行输出', () => {
    const spawn = toNpcSpawn({
      ...makeSpawnRow(),
      zone_name_zh: '冰冠堡垒',
      zone_name_en: 'Icecrown Citadel',
    });
    expect(spawn.zoneNameZh).toBe('冰冠堡垒');
    expect(spawn.zoneNameEn).toBe('Icecrown Citadel');
  });
});

function makeSpawnRow(): SpawnWithZoneRow {
  return {
    id: 42,
    entity_type: 'creature',
    entity_id: 30641,
    guid: 123456,
    map_id: 631,
    zone_id: 4812,
    zone_name_zh: null,
    zone_name_en: null,
    floor: 0,
    area_x: null,
    area_y: null,
    world_x: 5853.2,
    world_y: 1621.4,
    world_z: 621.5,
    respawn_sec: 604800,
    spawn_mask: 1,
    phase_mask: 1,
  };
}
