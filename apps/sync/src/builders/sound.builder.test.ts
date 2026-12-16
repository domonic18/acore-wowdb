import { describe, expect, it } from 'vitest';

import type { SoundDbcTables } from '../extractors/sound.extractor.js';
import { buildSoundRecords } from './sound.builder.js';

const TABLES: SoundDbcTables = {
  soundEntries: [
    {
      id: 2,
      soundType: 3,
      name: 'Step',
      directoryBase: 'Sound\\Foot\\',
      volume: 0.5,
      flags: 1,
      minDistance: 1,
      distanceCutoff: 10,
      files: [{ slot: 1, fileName: 'Step.wav' }],
    },
    {
      id: 1,
      soundType: 1,
      name: 'Silent',
      directoryBase: '',
      volume: 1,
      flags: 0,
      minDistance: 0,
      distanceCutoff: 0,
      files: [],
    },
  ],
  creatureSoundData: new Map([
    [
      7,
      [
        { activity: 'aggro', soundId: 2 },
        { activity: 'death', soundId: 99 },
      ],
    ],
  ]),
  npcSounds: new Map(),
  creatureDisplays: new Map([[500, { soundId: 7, npcSoundId: 0 }]]),
  spellVisuals: new Map([
    [
      10,
      {
        id: 10,
        kits: [{ activity: 'cast', kitId: 100 }],
        directSounds: [{ activity: 'missile', soundId: 98 }],
      },
    ],
  ]),
  spellVisualKits: new Map([[100, 2]]),
  spellVisualIds: new Map([[501, [10]]]),
  items: new Map([
    [
      1001,
      {
        id: 1001,
        classId: 2,
        subclassId: 1,
        soundOverrideSubclassId: -1,
        material: 1,
        displayInfoId: 1,
        inventoryType: 13,
        sheatheType: 3,
      },
    ],
  ]),
  itemSubclasses: new Map([['2:1', { classId: 2, subclassId: 1, weaponSwingSize: 1 }]]),
  weaponImpacts: new Map([[1, [2, 96]]]),
  weaponSwings: [
    { swingType: 1, crit: 0, soundId: 2 },
    { swingType: 1, crit: 1, soundId: 2 },
  ],
  sheatheLookups: [
    {
      id: 1,
      classId: 2,
      subclassId: 1,
      material: 1,
      checkMaterial: true,
      sheatheSoundId: 1,
      unsheatheSoundId: 93,
    },
  ],
};

const CONTEXT = {
  liveCreatureIds: new Set([300]),
  liveSpellIds: new Set([501]),
  liveItemIds: new Set([1001]),
};

describe('buildSoundRecords', () => {
  it('当输入乱序时应输出按 ID 升序的四张表并跳过不存在的 sound_id 引用', () => {
    const result = buildSoundRecords(
      {
        tables: TABLES,
        creatureDisplays: new Map([[300, 500]]),
        creatureTextSounds: [{ creatureId: 300, soundId: 97 }],
      },
      CONTEXT,
    );

    expect(result.sounds).toEqual([
      {
        id: 1,
        sound_type: 1,
        name: 'Silent',
        directory_base: '',
        volume: 1,
        flags: 0,
        min_distance: 0,
        distance_cutoff: 0,
        files_json: [],
      },
      {
        id: 2,
        sound_type: 3,
        name: 'Step',
        directory_base: 'Sound\\Foot\\',
        volume: 0.5,
        flags: 1,
        min_distance: 1,
        distance_cutoff: 10,
        files_json: [{ slot: 1, path: 'Sound\\Foot\\Step.wav', key: 'sound/foot/step' }],
      },
    ]);
    expect(result.creatureSounds).toEqual([
      { creature_id: 300, sound_id: 2, activity: 'aggro', source: 'sound_data' },
    ]);
    expect(result.spellSounds).toEqual([{ spell_id: 501, sound_id: 2, activity: 'cast' }]);
    expect(result.itemSounds).toEqual([
      { item_id: 1001, sound_id: 2, activity: 'impact' },
      { item_id: 1001, sound_id: 1, activity: 'sheath' },
      { item_id: 1001, sound_id: 2, activity: 'swing' },
    ]);
    // 生物：death 99 + creature_text 97；法术：missile 98；物品：impact 96 + unsheathe 93 + pickup/putdown 不在声音表
    expect(result.skipped).toEqual({
      creatureSoundRefs: 2,
      spellSoundRefs: 1,
      itemSoundRefs: 4,
    });
  });

  it('当线上集合为空时应不产出任何关联行', () => {
    const result = buildSoundRecords(
      {
        tables: TABLES,
        creatureDisplays: new Map([[300, 500]]),
        creatureTextSounds: [{ creatureId: 300, soundId: 2 }],
      },
      {
        liveCreatureIds: new Set(),
        liveSpellIds: new Set(),
        liveItemIds: new Set(),
      },
    );

    expect(result.sounds).toHaveLength(2);
    expect(result.creatureSounds).toEqual([]);
    expect(result.spellSounds).toEqual([]);
    expect(result.itemSounds).toEqual([]);
    expect(result.skipped).toEqual({ creatureSoundRefs: 0, spellSoundRefs: 0, itemSoundRefs: 0 });
  });
});
