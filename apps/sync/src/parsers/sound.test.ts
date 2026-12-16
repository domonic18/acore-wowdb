import { describe, expect, it } from 'vitest';

import type {
  ActivitySound,
  ItemDbcRow,
  ItemSubclassRow,
  SheatheLookupRow,
  SpellVisualRow,
  WeaponSwingRow,
} from '../extractors/sound.extractor.js';
import {
  buildSoundFiles,
  deriveCreatureSounds,
  deriveItemSounds,
  deriveSpellSounds,
} from './sound.js';

function item(id: number, overrides: Partial<ItemDbcRow> = {}): ItemDbcRow {
  return {
    id,
    classId: 2,
    subclassId: 1,
    soundOverrideSubclassId: -1,
    material: 1,
    displayInfoId: 1,
    inventoryType: 13,
    sheatheType: 3,
    ...overrides,
  };
}

describe('buildSoundFiles', () => {
  it('当目录带首尾反斜杠时应拼接去重并跳过空文件槽', () => {
    expect(
      buildSoundFiles('Sound\\Item\\', [
        { slot: 1, fileName: 'Weapons\\Axe.wav' },
        { slot: 2, fileName: '   ' },
        { slot: 4, fileName: 'Other.MP3' },
      ]),
    ).toEqual([
      { slot: 1, path: 'Sound\\Item\\Weapons\\Axe.wav', key: 'sound/item/weapons/axe' },
      { slot: 4, path: 'Sound\\Item\\Other.MP3', key: 'sound/item/other' },
    ]);
  });

  it('当目录为空时应保留文件名作为路径', () => {
    expect(buildSoundFiles('', [{ slot: 1, fileName: 'Simple.wav' }])).toEqual([
      { slot: 1, path: 'Simple.wav', key: 'simple' },
    ]);
  });
});

describe('deriveCreatureSounds', () => {
  const csdActivities = new Map<number, readonly ActivitySound[]>([
    [
      7,
      [
        { activity: 'aggro', soundId: 11 },
        { activity: 'death', soundId: 12 },
        { activity: 'stand', soundId: 0 },
      ],
    ],
  ]);
  const npcSounds = new Map<number, readonly ActivitySound[]>([
    [9, [{ activity: 'greeting', soundId: 21 }]],
  ]);
  const displaySounds = new Map([
    [500, { soundId: 7, npcSoundId: 9 }],
    [600, { soundId: 7, npcSoundId: 0 }],
  ]);

  it('当生物有 display 映射时应汇总 sound_data / npc_sounds / creature_text 三类来源并去重排序', () => {
    const records = deriveCreatureSounds({
      creatureIds: [100, 101, 102, 999],
      creatureDisplays: new Map([
        [100, 500],
        [101, 600],
        [999, 999],
      ]),
      displaySounds,
      csdActivities,
      npcSounds,
      textSounds: [
        { creatureId: 100, soundId: 31 },
        { creatureId: 100, soundId: 31 },
        { creatureId: 102, soundId: 32 },
      ],
    });

    expect(records).toEqual([
      { creatureId: 100, soundId: 31, activity: '', source: 'creature_text' },
      { creatureId: 100, soundId: 21, activity: 'greeting', source: 'npc_sounds' },
      { creatureId: 100, soundId: 11, activity: 'aggro', source: 'sound_data' },
      { creatureId: 100, soundId: 12, activity: 'death', source: 'sound_data' },
      { creatureId: 101, soundId: 11, activity: 'aggro', source: 'sound_data' },
      { creatureId: 101, soundId: 12, activity: 'death', source: 'sound_data' },
      { creatureId: 102, soundId: 32, activity: '', source: 'creature_text' },
    ]);
  });

  it('当生物不在线上集合中时不应产生记录', () => {
    const records = deriveCreatureSounds({
      creatureIds: [100],
      creatureDisplays: new Map([[999, 500]]),
      displaySounds,
      csdActivities,
      npcSounds,
      textSounds: [{ creatureId: 999, soundId: 31 }],
    });
    expect(records).toEqual([]);
  });
});

describe('deriveSpellSounds', () => {
  const visuals = new Map<number, SpellVisualRow>([
    [
      10,
      {
        id: 10,
        kits: [
          { activity: 'cast', kitId: 100 },
          { activity: 'impact', kitId: 101 },
          { activity: 'state', kitId: 102 },
        ],
        directSounds: [
          { activity: 'missile', soundId: 500 },
          { activity: 'animation', soundId: 0 },
        ],
      },
    ],
    [
      11,
      {
        id: 11,
        kits: [{ activity: 'cast', kitId: 103 }],
        directSounds: [],
      },
    ],
  ]);
  const kits = new Map([
    [100, 7],
    [101, 8],
    [103, 7],
  ]);

  it('当法术有多个视觉 ID 时应沿 kit 链与直接声音列展开并去重', () => {
    const records = deriveSpellSounds({
      spellIds: [1, 2],
      spellVisualIds: new Map([
        [1, [10, 11]],
        [2, [99]],
      ]),
      visuals,
      kits,
    });

    expect(records).toEqual([
      { spellId: 1, soundId: 7, activity: 'cast' },
      { spellId: 1, soundId: 8, activity: 'impact' },
      { spellId: 1, soundId: 500, activity: 'missile' },
    ]);
  });

  it('当视觉 / kit 不在表中时应静默跳过', () => {
    const records = deriveSpellSounds({
      spellIds: [1],
      spellVisualIds: new Map([[1, [99]]]),
      visuals,
      kits,
    });
    expect(records).toEqual([]);
  });
});

describe('deriveItemSounds', () => {
  const itemSubclasses = new Map<string, ItemSubclassRow>([
    ['2:1', { classId: 2, subclassId: 1, weaponSwingSize: 1 }],
    ['2:6', { classId: 2, subclassId: 6, weaponSwingSize: 2 }],
    ['4:1', { classId: 4, subclassId: 1, weaponSwingSize: 0 }],
  ]);
  const weaponImpacts = new Map<number, readonly number[]>([
    [1, [10, 11]],
    [6, [40]],
  ]);
  const weaponSwings: WeaponSwingRow[] = [
    { swingType: 1, crit: 0, soundId: 20 },
    { swingType: 1, crit: 1, soundId: 21 },
    { swingType: 2, crit: 0, soundId: 22 },
    { swingType: 2, crit: 1, soundId: 23 },
  ];
  const sheatheLookups: SheatheLookupRow[] = [
    {
      id: 1,
      classId: 2,
      subclassId: 1,
      material: 1,
      checkMaterial: true,
      sheatheSoundId: 30,
      unsheatheSoundId: 31,
    },
    {
      id: 2,
      classId: 2,
      subclassId: 1,
      material: 0,
      checkMaterial: false,
      sheatheSoundId: 32,
      unsheatheSoundId: 33,
    },
    {
      id: 3,
      classId: 2,
      subclassId: 6,
      material: 2,
      checkMaterial: true,
      sheatheSoundId: 50,
      unsheatheSoundId: 51,
    },
  ];
  const items = new Map<number, ItemDbcRow>([
    [1001, item(1001)],
    [1002, item(1002, { subclassId: 14, soundOverrideSubclassId: 6, material: 2 })],
    [1003, item(1003, { classId: 4, subclassId: 1, material: 1 })],
  ]);

  it('当武器无覆盖子类时应按子类 / 材质 / 挥击尺寸推导 impact / swing / sheath / pickup 等音效', () => {
    const records = deriveItemSounds({
      itemIds: [1001],
      items,
      itemSubclasses,
      weaponImpacts,
      weaponSwings,
      sheatheLookups,
    });

    expect(records).toEqual([
      { itemId: 1001, soundId: 10, activity: 'impact' },
      { itemId: 1001, soundId: 11, activity: 'impact' },
      { itemId: 1001, soundId: 1191, activity: 'pickup' },
      { itemId: 1001, soundId: 1213, activity: 'putdown' },
      { itemId: 1001, soundId: 30, activity: 'sheath' },
      { itemId: 1001, soundId: 20, activity: 'swing' },
      { itemId: 1001, soundId: 21, activity: 'swing' },
      { itemId: 1001, soundId: 31, activity: 'unsheathe' },
    ]);
  });

  it('当 Item 有 Sound_override_subclassID 时应以覆盖子类替代参与全部查找', () => {
    const records = deriveItemSounds({
      itemIds: [1002],
      items,
      itemSubclasses,
      weaponImpacts,
      weaponSwings,
      sheatheLookups,
    });

    expect(records).toEqual([
      { itemId: 1002, soundId: 40, activity: 'impact' },
      { itemId: 1002, soundId: 1199, activity: 'pickup' },
      { itemId: 1002, soundId: 1216, activity: 'putdown' },
      { itemId: 1002, soundId: 50, activity: 'sheath' },
      { itemId: 1002, soundId: 22, activity: 'swing' },
      { itemId: 1002, soundId: 23, activity: 'swing' },
      { itemId: 1002, soundId: 51, activity: 'unsheathe' },
    ]);
  });

  it('当护甲无武器映射时应只产出拾取启发式音效', () => {
    const records = deriveItemSounds({
      itemIds: [1003],
      items,
      itemSubclasses,
      weaponImpacts,
      weaponSwings,
      sheatheLookups,
    });

    expect(records).toEqual([
      { itemId: 1003, soundId: 1185, activity: 'pickup' },
      { itemId: 1003, soundId: 1202, activity: 'putdown' },
    ]);
  });

  it('当 SheatheSoundLookups 无精确材质行时应回退到不校验材质的兜底行', () => {
    const lookupFallbackOnly: SheatheLookupRow[] = [
      {
        id: 2,
        classId: 2,
        subclassId: 1,
        material: 0,
        checkMaterial: false,
        sheatheSoundId: 32,
        unsheatheSoundId: 33,
      },
    ];
    const records = deriveItemSounds({
      itemIds: [1001],
      items,
      itemSubclasses,
      weaponImpacts: new Map(),
      weaponSwings: [],
      sheatheLookups: lookupFallbackOnly,
    });

    expect(records).toEqual([
      { itemId: 1001, soundId: 1191, activity: 'pickup' },
      { itemId: 1001, soundId: 1213, activity: 'putdown' },
      { itemId: 1001, soundId: 32, activity: 'sheath' },
      { itemId: 1001, soundId: 33, activity: 'unsheathe' },
    ]);
  });

  it('当物品不在 Item.dbc 中时应跳过', () => {
    const records = deriveItemSounds({
      itemIds: [9999],
      items,
      itemSubclasses,
      weaponImpacts,
      weaponSwings,
      sheatheLookups,
    });
    expect(records).toEqual([]);
  });
});
