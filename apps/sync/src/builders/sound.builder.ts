import type {
  CreatureSoundsTable,
  ItemSoundsTable,
  SoundsTable,
  SpellSoundsTable,
} from '@acore-wowdb/db';
import { soundFilesSchema } from '@acore-wowdb/shared';

import type { CreatureTextSoundRow, SoundDbcTables } from '../extractors/sound.extractor.js';
import {
  buildSoundFiles,
  deriveCreatureSounds,
  deriveItemSounds,
  deriveSpellSounds,
} from '../parsers/sound.js';

export type SoundRecord = SoundsTable;
export type CreatureSoundRecord = Omit<CreatureSoundsTable, 'id'>;
export type SpellSoundRecord = Omit<SpellSoundsTable, 'id'>;
export type ItemSoundRecord = Omit<ItemSoundsTable, 'id'>;

export interface SoundBuildContext {
  readonly liveCreatureIds: ReadonlySet<number>;
  readonly liveSpellIds: ReadonlySet<number>;
  readonly liveItemIds: ReadonlySet<number>;
}

export interface SoundBuildSkipped {
  /** CreatureSoundData / NPCSounds / creature_text 引用了不在 wowdb_sounds 的声音 */
  readonly creatureSoundRefs: number;
  /** SpellVisual / SpellVisualKit 引用了不在 wowdb_sounds 的声音 */
  readonly spellSoundRefs: number;
  /** WeaponImpactSounds / WeaponSwingSounds2 / SheatheSoundLookups / 启发式音效不在 wowdb_sounds */
  readonly itemSoundRefs: number;
}

export interface BuildSoundRecordsResult {
  readonly sounds: SoundRecord[];
  readonly creatureSounds: CreatureSoundRecord[];
  readonly spellSounds: SpellSoundRecord[];
  readonly itemSounds: ItemSoundRecord[];
  readonly skipped: SoundBuildSkipped;
}

export interface BuildSoundRecordsInput {
  readonly tables: SoundDbcTables;
  /** creature_template_model：CreatureID → 最小 Idx 的 display ID */
  readonly creatureDisplays: ReadonlyMap<number, number>;
  readonly creatureTextSounds: readonly CreatureTextSoundRow[];
}

/**
 * 组装声音域四张表：全部 SoundEntries + 仅线上已有生物 / 法术 / 物品的关联行。
 * 关联行引用的 sound_id 必须存在于本次物化的 wowdb_sounds（缺则跳过并计数，保证外键闭合）。
 */
export function buildSoundRecords(
  input: BuildSoundRecordsInput,
  context: SoundBuildContext,
): BuildSoundRecordsResult {
  const { tables } = input;

  const sounds: SoundRecord[] = [...tables.soundEntries]
    .sort((a, b) => a.id - b.id)
    .map((entry) => ({
      id: entry.id,
      sound_type: entry.soundType,
      name: entry.name,
      directory_base: entry.directoryBase,
      volume: entry.volume,
      flags: entry.flags,
      min_distance: entry.minDistance,
      distance_cutoff: entry.distanceCutoff,
      files_json: soundFilesSchema.parse(buildSoundFiles(entry.directoryBase, entry.files)),
    }));
  const soundIds = new Set(sounds.map((sound) => sound.id));

  const derivedCreatureSounds = deriveCreatureSounds({
    creatureIds: context.liveCreatureIds,
    creatureDisplays: input.creatureDisplays,
    displaySounds: tables.creatureDisplays,
    csdActivities: tables.creatureSoundData,
    npcSounds: tables.npcSounds,
    textSounds: input.creatureTextSounds,
  });
  let creatureSoundRefs = 0;
  const creatureSounds: CreatureSoundRecord[] = [];
  for (const record of derivedCreatureSounds) {
    if (!soundIds.has(record.soundId)) {
      creatureSoundRefs++;
      continue;
    }
    creatureSounds.push({
      creature_id: record.creatureId,
      sound_id: record.soundId,
      activity: record.activity,
      source: record.source,
    });
  }

  const derivedSpellSounds = deriveSpellSounds({
    spellIds: context.liveSpellIds,
    spellVisualIds: tables.spellVisualIds,
    visuals: tables.spellVisuals,
    kits: tables.spellVisualKits,
  });
  let spellSoundRefs = 0;
  const spellSounds: SpellSoundRecord[] = [];
  for (const record of derivedSpellSounds) {
    if (!soundIds.has(record.soundId)) {
      spellSoundRefs++;
      continue;
    }
    spellSounds.push({
      spell_id: record.spellId,
      sound_id: record.soundId,
      activity: record.activity,
    });
  }

  const derivedItemSounds = deriveItemSounds({
    itemIds: context.liveItemIds,
    items: tables.items,
    itemSubclasses: tables.itemSubclasses,
    weaponImpacts: tables.weaponImpacts,
    weaponSwings: tables.weaponSwings,
    sheatheLookups: tables.sheatheLookups,
  });
  let itemSoundRefs = 0;
  const itemSounds: ItemSoundRecord[] = [];
  for (const record of derivedItemSounds) {
    if (!soundIds.has(record.soundId)) {
      itemSoundRefs++;
      continue;
    }
    itemSounds.push({
      item_id: record.itemId,
      sound_id: record.soundId,
      activity: record.activity,
    });
  }

  return {
    sounds,
    creatureSounds,
    spellSounds,
    itemSounds,
    skipped: { creatureSoundRefs, spellSoundRefs, itemSoundRefs },
  };
}
