import { CU_FLAGS } from '@acore-wowdb/shared';
import { describe, expect, it } from 'vitest';

import type { CreatureDbcData, RawCreatureFields } from '../extractors/creature.extractor.js';
import {
  buildBaseCreatureIdMap,
  buildCreatureRecord,
  buildCreatureRecords,
  type CreatureBuildContext,
} from './creature.builder.js';

function makeRow(overrides: Partial<RawCreatureFields> = {}): RawCreatureFields {
  return {
    entry: 30641,
    name: 'Wintergrasp Demolisher',
    subname: 'Vehicle',
    minlevel: 80,
    maxlevel: 80,
    rank: 0,
    type: 9,
    family: 0,
    faction: 1732,
    npcflag: 0,
    unit_class: 1,
    unit_flags: 0,
    unit_flags2: 0,
    type_flags: 0,
    flags_extra: 0,
    lootid: 0,
    pickpocketloot: 0,
    skinloot: 0,
    mingold: 0,
    maxgold: 0,
    HealthModifier: 1,
    ManaModifier: 1,
    ArmorModifier: 1,
    DamageModifier: 1,
    BaseAttackTime: 2000,
    RangeAttackTime: 0,
    speed_walk: 1,
    speed_run: 1.14286,
    difficulty_entry_1: 0,
    difficulty_entry_2: 0,
    difficulty_entry_3: 0,
    ...overrides,
  };
}

const DBC: CreatureDbcData = {
  portraitByDisplayId: new Map([[1000, 'spell_nature_web']]),
  familyById: new Map([[1, { nameZh: '狼', icon: 'ability_hunter_pet_wolf' }]]),
  typeNameById: new Map([
    [1, '野兽'],
    [9, '机械'],
  ]),
  factionTemplates: new Map([
    [
      1,
      {
        id: 1,
        factionId: 1,
        ourMask: 0b011,
        friendlyMask: 0b010,
        hostileMask: 0b1100,
        enemyFactions: [],
        friendFactions: [],
      },
    ],
    [
      2,
      {
        id: 2,
        factionId: 2,
        ourMask: 0b101,
        friendlyMask: 0b100,
        hostileMask: 0b1010,
        enemyFactions: [],
        friendFactions: [],
      },
    ],
    [
      11,
      {
        id: 11,
        factionId: 72,
        ourMask: 0b011,
        friendlyMask: 0b010,
        hostileMask: 0b1100,
        enemyFactions: [],
        friendFactions: [],
      },
    ],
    [
      20,
      {
        id: 20,
        factionId: 16,
        ourMask: 0b1000,
        friendlyMask: 0,
        hostileMask: 0b0001,
        enemyFactions: [],
        friendFactions: [16],
      },
    ],
  ]),
  factionNameById: new Map([
    [16, '河爪豺狼人'],
    [72, '暴风城'],
  ]),
};

function makeContext(overrides: Partial<CreatureBuildContext> = {}): CreatureBuildContext {
  return {
    locales: new Map([[30641, { nameZh: '冬拥湖攻城车', titleZh: '载具' }]]),
    displayIdByCreatureId: new Map([[30641, 1000]]),
    dbc: DBC,
    zoneIdByEntityId: new Map([[30641, 4197]]),
    baseCreatureIdByEntry: new Map(),
    entityIdsWithSpawn: new Set([30641]),
    ...overrides,
  };
}

describe('buildCreatureRecord', () => {
  it('当有 zhCN 译文时应写入中文名与称号', () => {
    const record = buildCreatureRecord(makeRow(), makeContext());
    expect(record.name_zh).toBe('冬拥湖攻城车');
    expect(record.name_en).toBe('Wintergrasp Demolisher');
    expect(record.sub_name_zh).toBe('载具');
    expect(record.sub_name_en).toBe('Vehicle');
  });

  it('当缺失 zhCN 译文时应回落英文名', () => {
    const record = buildCreatureRecord(makeRow(), makeContext({ locales: new Map() }));
    expect(record.name_zh).toBe('Wintergrasp Demolisher');
    expect(record.sub_name_zh).toBe('');
  });

  it('当英文名也为空时应回落占位名以满足守卫非空要求', () => {
    const record = buildCreatureRecord(
      makeRow({ name: '  ' }),
      makeContext({ locales: new Map() }),
    );
    expect(record.name_zh).toBe('Creature #30641');
  });

  it('当 display info 有头像时应优先于家族图标', () => {
    const record = buildCreatureRecord(makeRow({ family: 1 }), makeContext());
    expect(record.icon).toBe('spell_nature_web');
    expect(record.display_id).toBe(1000);
  });

  it('当 display info 无头像时应回落家族图标', () => {
    const record = buildCreatureRecord(
      makeRow({ family: 1 }),
      makeContext({ displayIdByCreatureId: new Map() }),
    );
    expect(record.icon).toBe('ability_hunter_pet_wolf');
    expect(record.display_id).toBeNull();
  });

  it('当既无头像也无家族图标时应为空串', () => {
    const record = buildCreatureRecord(
      makeRow(),
      makeContext({ displayIdByCreatureId: new Map() }),
    );
    expect(record.icon).toBe('');
  });

  it.each([
    ['rank 为 3（世界首领）', { rank: 3 }, true],
    ['type_flags 命中 BOSS_MOB', { type_flags: 0x4 }, true],
    ['rank 与 type_flags 均为普通', { rank: 1, type_flags: 0x8 }, false],
  ])('当 %s 时 is_boss 应为 %s', (_case, overrides, expected) => {
    expect(buildCreatureRecord(makeRow(overrides), makeContext()).is_boss).toBe(expected);
  });

  it('当 flags_extra 命中 TRIGGER 时应排除出列表', () => {
    const record = buildCreatureRecord(makeRow({ flags_extra: 0x80 }), makeContext());
    expect(record.cu_flags).toBe(CU_FLAGS.EXCLUDE_FOR_LISTVIEW);
  });

  it('当既无刷新点也无任何 loot id 时应标记不可获取', () => {
    const record = buildCreatureRecord(makeRow(), makeContext({ entityIdsWithSpawn: new Set() }));
    expect(record.cu_flags).toBe(CU_FLAGS.UNAVAILABLE);
  });

  it('当无刷新点但有 lootid 时不应标记不可获取', () => {
    const record = buildCreatureRecord(
      makeRow({ lootid: 12345 }),
      makeContext({ entityIdsWithSpawn: new Set() }),
    );
    expect(record.cu_flags).toBe(0);
  });

  it('当刷新点存在 zoneId 时应回填区域并记录难度变体', () => {
    const record = buildCreatureRecord(
      makeRow({ difficulty_entry_1: 30642, difficulty_entry_3: 30644 }),
      makeContext({ baseCreatureIdByEntry: new Map([[30641, 30000]]) }),
    );
    expect(record.zone_id).toBe(4197);
    expect(record.base_creature_id).toBe(30000);
    expect(record.difficulty_ids_json).toEqual([30642, 30644]);
  });

  it('当刷新点都没有 zoneId 时区域应为 null', () => {
    const record = buildCreatureRecord(makeRow(), makeContext({ zoneIdByEntityId: new Map() }));
    expect(record.zone_id).toBeNull();
  });

  it('当写入 detail_json 时应带上 DBC 类型名与家族名', () => {
    const record = buildCreatureRecord(makeRow({ family: 1, lootid: 77 }), makeContext());
    expect(record.detail_json).toMatchObject({
      typeNameZh: '机械',
      familyNameZh: '狼',
      lootId: 77,
      healthModifier: 1,
      speedRun: 1.14286,
    });
  });

  it('当类型为 0（CreatureType.dbc 无此行）时类型名应为空串', () => {
    const record = buildCreatureRecord(makeRow({ type: 0 }), makeContext());
    expect((record.detail_json as { typeNameZh: string }).typeNameZh).toBe('');
  });

  it.each([
    ['暴风城卫兵（模板 11）', 11, 1, 'friendly', 'hostile', '暴风城'],
    ['霍格（模板 20，野兽组）', 20, 0, 'hostile', 'hostile', '河爪豺狼人'],
    ['FactionTemplate 中不存在的模板', 1732, 0, 'neutral', 'neutral', ''],
    ['faction 为 0', 0, 0, 'neutral', 'neutral', ''],
  ])(
    '当 faction 为 %s 时 side 应为 %i 且反应为 %s / %s',
    (_case, faction, side, alliance, horde, factionNameZh) => {
      const record = buildCreatureRecord(makeRow({ faction }), makeContext());
      expect(record.side).toBe(side);
      expect(record.detail_json).toMatchObject({
        factionNameZh,
        reaction: { alliance, horde },
      });
    },
  );
});

describe('buildBaseCreatureIdMap', () => {
  it('当变体被多个模板引用时应取 entry 较小的基础模板', () => {
    const map = buildBaseCreatureIdMap([
      makeRow({ entry: 500, difficulty_entry_1: 900 }),
      makeRow({ entry: 300, difficulty_entry_2: 900 }),
      makeRow({ entry: 100, difficulty_entry_1: 0 }),
    ]);
    expect(map.get(900)).toBe(300);
    expect(map.size).toBe(1);
  });

  it('当 difficulty_entry 为 0 时不应写入映射', () => {
    expect(buildBaseCreatureIdMap([makeRow()]).size).toBe(0);
  });
});

describe('buildCreatureRecords', () => {
  it('当批量构建时应与逐条构建结果一致', () => {
    const rows = [makeRow(), makeRow({ entry: 30642, name: 'Wintergrasp Siege Engine' })];
    const ctx = makeContext();
    expect(buildCreatureRecords(rows, ctx)).toEqual(
      rows.map((row) => buildCreatureRecord(row, ctx)),
    );
  });
});
