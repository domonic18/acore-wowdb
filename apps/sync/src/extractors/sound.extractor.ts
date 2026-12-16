import { createHash } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';

import type { DbcSource, OpenedDbc } from './dbc/dbc-source.js';
import {
  CREATURE_DISPLAY_INFO_FIELDS,
  CREATURE_DISPLAY_INFO_LAYOUT,
  CREATURE_SOUND_DATA_FIELDS,
  CREATURE_SOUND_DATA_LAYOUT,
  ITEM_FIELDS,
  ITEM_LAYOUT,
  ITEM_SUBCLASS_FIELDS,
  ITEM_SUBCLASS_LAYOUT,
  NPC_SOUNDS_FIELDS,
  NPC_SOUNDS_LAYOUT,
  SHEATHE_SOUND_LOOKUPS_FIELDS,
  SHEATHE_SOUND_LOOKUPS_LAYOUT,
  SOUND_ENTRIES_FIELDS,
  SOUND_ENTRIES_LAYOUT,
  SPELL_FIELDS,
  SPELL_LAYOUT,
  SPELL_VISUAL_FIELDS,
  SPELL_VISUAL_KIT_FIELDS,
  SPELL_VISUAL_KIT_LAYOUT,
  SPELL_VISUAL_LAYOUT,
  WEAPON_IMPACT_SOUNDS_FIELDS,
  WEAPON_IMPACT_SOUNDS_LAYOUT,
  WEAPON_SWING_SOUNDS2_FIELDS,
  WEAPON_SWING_SOUNDS2_LAYOUT,
} from './dbc/layouts.js';
import type { WorldDbClient } from './world-db.js';

export interface SoundEntryFile {
  /** SoundEntries File_1..10 的 1 起序号（保留原始槽位，跳过空串） */
  readonly slot: number;
  readonly fileName: string;
}

export interface SoundEntryRow {
  readonly id: number;
  readonly soundType: number;
  readonly name: string;
  readonly directoryBase: string;
  readonly volume: number;
  readonly flags: number;
  readonly minDistance: number;
  readonly distanceCutoff: number;
  readonly files: readonly SoundEntryFile[];
}

export interface ActivitySound {
  readonly activity: string;
  readonly soundId: number;
}

export interface CreatureDisplaySound {
  /** 指向 CreatureSoundData.dbc ID */
  readonly soundId: number;
  /** 指向 NPCSounds.dbc ID */
  readonly npcSoundId: number;
}

export interface SpellVisualRow {
  readonly id: number;
  readonly kits: readonly { readonly activity: string; readonly kitId: number }[];
  readonly directSounds: readonly ActivitySound[];
}

export interface ItemDbcRow {
  readonly id: number;
  readonly classId: number;
  readonly subclassId: number;
  /** -1 哨兵表示无覆盖 */
  readonly soundOverrideSubclassId: number;
  readonly material: number;
  readonly displayInfoId: number;
  readonly inventoryType: number;
  readonly sheatheType: number;
}

export interface ItemSubclassRow {
  readonly classId: number;
  readonly subclassId: number;
  readonly weaponSwingSize: number;
}

export interface WeaponSwingRow {
  readonly swingType: number;
  readonly crit: number;
  readonly soundId: number;
}

export interface SheatheLookupRow {
  readonly id: number;
  readonly classId: number;
  readonly subclassId: number;
  readonly material: number;
  readonly checkMaterial: boolean;
  readonly sheatheSoundId: number;
  readonly unsheatheSoundId: number;
}

export interface SoundDbcTables {
  readonly soundEntries: readonly SoundEntryRow[];
  /** CreatureSoundData ID → 非零活动音效（字段名到 activity 的映射见 CREATURE_SOUND_DATA_ACTIVITY_MAP） */
  readonly creatureSoundData: ReadonlyMap<number, readonly ActivitySound[]>;
  /** NPCSounds ID → greeting / farewell / angry */
  readonly npcSounds: ReadonlyMap<number, readonly ActivitySound[]>;
  /** CreatureDisplayInfo ID → CreatureSoundData / NPCSounds 引用 */
  readonly creatureDisplays: ReadonlyMap<number, CreatureDisplaySound>;
  readonly spellVisuals: ReadonlyMap<number, SpellVisualRow>;
  /** SpellVisualKit ID → SoundEntries ID（0 表示无声） */
  readonly spellVisualKits: ReadonlyMap<number, number>;
  /** Spell ID → 非零视觉 ID（SpellVisualID_1 / _2） */
  readonly spellVisualIds: ReadonlyMap<number, readonly number[]>;
  readonly items: ReadonlyMap<number, ItemDbcRow>;
  /** key `${classId}:${subclassId}` */
  readonly itemSubclasses: ReadonlyMap<string, ItemSubclassRow>;
  /** WeaponSubClassID → 全部命中 + 暴击音效的并集（多行 parry 0/1 合并去重） */
  readonly weaponImpacts: ReadonlyMap<number, readonly number[]>;
  readonly weaponSwings: readonly WeaponSwingRow[];
  readonly sheatheLookups: readonly SheatheLookupRow[];
}

export interface SoundSourceCounts {
  readonly sounds: number;
}

export interface SoundExtractionResult {
  readonly tables: SoundDbcTables;
  readonly dbcFingerprint: string;
  readonly sourceCounts: SoundSourceCounts;
}

const CREATURE_SOUND_DATA_ACTIVITY_MAP: readonly (readonly [number, string])[] = [
  [CREATURE_SOUND_DATA_FIELDS.EXERTION, 'exertion'],
  [CREATURE_SOUND_DATA_FIELDS.EXERTION_CRITICAL, 'exertioncritical'],
  [CREATURE_SOUND_DATA_FIELDS.INJURY, 'injury'],
  [CREATURE_SOUND_DATA_FIELDS.INJURY_CRITICAL, 'injurycritical'],
  [CREATURE_SOUND_DATA_FIELDS.INJURY_CRUSHING_BLOW, 'injurycrushingblow'],
  [CREATURE_SOUND_DATA_FIELDS.DEATH, 'death'],
  [CREATURE_SOUND_DATA_FIELDS.STUN, 'stun'],
  [CREATURE_SOUND_DATA_FIELDS.STAND, 'stand'],
  [CREATURE_SOUND_DATA_FIELDS.AGGRO, 'aggro'],
  [CREATURE_SOUND_DATA_FIELDS.WING_FLAP, 'wingflap'],
  [CREATURE_SOUND_DATA_FIELDS.WING_GLIDE, 'wingglide'],
  [CREATURE_SOUND_DATA_FIELDS.ALERT, 'alert'],
  [CREATURE_SOUND_DATA_FIELDS.LOOP, 'loop'],
  [CREATURE_SOUND_DATA_FIELDS.JUMP_START, 'jumpstart'],
  [CREATURE_SOUND_DATA_FIELDS.JUMP_END, 'jumpend'],
  [CREATURE_SOUND_DATA_FIELDS.PET_ATTACK, 'petattack'],
  [CREATURE_SOUND_DATA_FIELDS.PET_ORDER, 'petorder'],
  [CREATURE_SOUND_DATA_FIELDS.PET_DISMISS, 'petdismiss'],
  [CREATURE_SOUND_DATA_FIELDS.BIRTH, 'birth'],
  [CREATURE_SOUND_DATA_FIELDS.SPELL_CAST_DIRECTED, 'spellcastdirected'],
  [CREATURE_SOUND_DATA_FIELDS.SUBMERGE, 'submerge'],
  [CREATURE_SOUND_DATA_FIELDS.SUBMERGED, 'submerged'],
];

/** SpellVisual 的 kit 列 → activity；直接声音列（MissileSound / AnimEventSoundID）另列 */
const SPELL_VISUAL_KIT_FIELDS_AND_ACTIVITY: readonly (readonly [number, string])[] = [
  [SPELL_VISUAL_FIELDS.PRECAST_KIT, 'precast'],
  [SPELL_VISUAL_FIELDS.CAST_KIT, 'cast'],
  [SPELL_VISUAL_FIELDS.IMPACT_KIT, 'impact'],
  [SPELL_VISUAL_FIELDS.STATE_KIT, 'state'],
  [SPELL_VISUAL_FIELDS.STATE_DONE_KIT, 'statedone'],
  [SPELL_VISUAL_FIELDS.CHANNEL_KIT, 'channel'],
  [SPELL_VISUAL_FIELDS.CASTER_IMPACT_KIT, 'casterimpact'],
  [SPELL_VISUAL_FIELDS.TARGET_IMPACT_KIT, 'targetimpact'],
  [SPELL_VISUAL_FIELDS.MISSILE_TARGETING_KIT, 'missiletargeting'],
  [SPELL_VISUAL_FIELDS.INSTANT_AREA_KIT, 'instantarea'],
  [SPELL_VISUAL_FIELDS.IMPACT_AREA_KIT, 'impactarea'],
  [SPELL_VISUAL_FIELDS.PERSISTENT_AREA_KIT, 'persistentarea'],
];

const SPELL_VISUAL_DIRECT_FIELDS_AND_ACTIVITY: readonly (readonly [number, string])[] = [
  [SPELL_VISUAL_FIELDS.MISSILE_SOUND, 'missile'],
  [SPELL_VISUAL_FIELDS.ANIM_EVENT_SOUND_ID, 'animation'],
];

const NPC_SOUND_SLOTS: readonly (readonly [number, string])[] = [
  [NPC_SOUNDS_FIELDS.SOUND_ID_1, 'greeting'],
  [NPC_SOUNDS_FIELDS.SOUND_ID_2, 'farewell'],
  [NPC_SOUNDS_FIELDS.SOUND_ID_3, 'angry'],
];

/** 解析声音域 DBC 为纯内存表。纯函数：零数据库 / 零文件 I/O。 */
export function parseSoundDbcTables(
  soundEntries: OpenedDbc,
  creatureSoundData: OpenedDbc,
  npcSounds: OpenedDbc,
  creatureDisplayInfo: OpenedDbc,
  spellVisual: OpenedDbc,
  spellVisualKit: OpenedDbc,
  item: OpenedDbc,
  itemSubClass: OpenedDbc,
  weaponImpactSounds: OpenedDbc,
  weaponSwingSounds2: OpenedDbc,
  sheatheSoundLookups: OpenedDbc,
  spell: OpenedDbc,
): SoundDbcTables {
  const soundRows: SoundEntryRow[] = [];
  for (let row = 0; row < soundEntries.table.rowCount; row++) {
    const files: SoundEntryFile[] = [];
    for (let i = 0; i < 10; i++) {
      const fileName = soundEntries.table.string(row, SOUND_ENTRIES_FIELDS.FILE_START + i).trim();
      if (fileName) {
        files.push({ slot: i + 1, fileName });
      }
    }
    soundRows.push({
      id: soundEntries.table.uint32(row, SOUND_ENTRIES_FIELDS.ID),
      soundType: soundEntries.table.uint32(row, SOUND_ENTRIES_FIELDS.SOUND_TYPE),
      name: soundEntries.table.string(row, SOUND_ENTRIES_FIELDS.NAME).trim(),
      directoryBase: soundEntries.table.string(row, SOUND_ENTRIES_FIELDS.DIRECTORY_BASE).trim(),
      volume: soundEntries.table.float(row, SOUND_ENTRIES_FIELDS.VOLUME_FLOAT),
      flags: soundEntries.table.uint32(row, SOUND_ENTRIES_FIELDS.FLAGS),
      minDistance: soundEntries.table.float(row, SOUND_ENTRIES_FIELDS.MIN_DISTANCE),
      distanceCutoff: soundEntries.table.float(row, SOUND_ENTRIES_FIELDS.DISTANCE_CUTOFF),
      files,
    });
  }

  const creatureSounds = new Map<number, ActivitySound[]>();
  for (let row = 0; row < creatureSoundData.table.rowCount; row++) {
    const list: ActivitySound[] = [];
    for (const [field, activity] of CREATURE_SOUND_DATA_ACTIVITY_MAP) {
      const soundId = creatureSoundData.table.uint32(row, field);
      if (soundId > 0) {
        list.push({ activity, soundId });
      }
    }
    for (let i = 0; i < 5; i++) {
      const soundId = creatureSoundData.table.uint32(
        row,
        CREATURE_SOUND_DATA_FIELDS.FIDGET_START + i,
      );
      if (soundId > 0) {
        list.push({ activity: 'fidget', soundId });
      }
    }
    for (let i = 0; i < 4; i++) {
      const soundId = creatureSoundData.table.uint32(
        row,
        CREATURE_SOUND_DATA_FIELDS.CUSTOM_ATTACK_START + i,
      );
      if (soundId > 0) {
        list.push({ activity: 'customattack', soundId });
      }
    }
    if (list.length > 0) {
      creatureSounds.set(creatureSoundData.table.uint32(row, CREATURE_SOUND_DATA_FIELDS.ID), list);
    }
  }

  const npcSoundMap = new Map<number, ActivitySound[]>();
  for (let row = 0; row < npcSounds.table.rowCount; row++) {
    const list: ActivitySound[] = [];
    for (const [field, activity] of NPC_SOUND_SLOTS) {
      const soundId = npcSounds.table.uint32(row, field);
      if (soundId > 0) {
        list.push({ activity, soundId });
      }
    }
    if (list.length > 0) {
      npcSoundMap.set(npcSounds.table.uint32(row, NPC_SOUNDS_FIELDS.ID), list);
    }
  }

  const displays = new Map<number, CreatureDisplaySound>();
  for (let row = 0; row < creatureDisplayInfo.table.rowCount; row++) {
    const soundId = creatureDisplayInfo.table.uint32(row, CREATURE_DISPLAY_INFO_FIELDS.SOUND_ID);
    const npcSoundId = creatureDisplayInfo.table.uint32(
      row,
      CREATURE_DISPLAY_INFO_FIELDS.NPC_SOUND_ID,
    );
    if (soundId > 0 || npcSoundId > 0) {
      displays.set(creatureDisplayInfo.table.uint32(row, CREATURE_DISPLAY_INFO_FIELDS.ID), {
        soundId,
        npcSoundId,
      });
    }
  }

  const kits = new Map<number, number>();
  for (let row = 0; row < spellVisualKit.table.rowCount; row++) {
    const soundId = spellVisualKit.table.uint32(row, SPELL_VISUAL_KIT_FIELDS.SOUND_ID);
    if (soundId > 0) {
      kits.set(spellVisualKit.table.uint32(row, SPELL_VISUAL_KIT_FIELDS.ID), soundId);
    }
  }

  const visuals = new Map<number, SpellVisualRow>();
  for (let row = 0; row < spellVisual.table.rowCount; row++) {
    const visualKits: { activity: string; kitId: number }[] = [];
    for (const [field, activity] of SPELL_VISUAL_KIT_FIELDS_AND_ACTIVITY) {
      const kitId = spellVisual.table.uint32(row, field);
      if (kitId > 0) {
        visualKits.push({ activity, kitId });
      }
    }
    const directSounds: ActivitySound[] = [];
    for (const [field, activity] of SPELL_VISUAL_DIRECT_FIELDS_AND_ACTIVITY) {
      const soundId = spellVisual.table.uint32(row, field);
      if (soundId > 0) {
        directSounds.push({ activity, soundId });
      }
    }
    if (visualKits.length > 0 || directSounds.length > 0) {
      visuals.set(spellVisual.table.uint32(row, SPELL_VISUAL_FIELDS.ID), {
        id: spellVisual.table.uint32(row, SPELL_VISUAL_FIELDS.ID),
        kits: visualKits,
        directSounds,
      });
    }
  }

  const spellVisualIds = new Map<number, number[]>();
  for (let row = 0; row < spell.table.rowCount; row++) {
    const ids: number[] = [];
    const first = spell.table.uint32(row, SPELL_FIELDS.SPELL_VISUAL_ID_1);
    const second = spell.table.uint32(row, SPELL_FIELDS.SPELL_VISUAL_ID_2);
    if (first > 0) ids.push(first);
    if (second > 0 && second !== first) ids.push(second);
    if (ids.length > 0) {
      spellVisualIds.set(spell.table.uint32(row, SPELL_FIELDS.ID), ids);
    }
  }

  const items = new Map<number, ItemDbcRow>();
  for (let row = 0; row < item.table.rowCount; row++) {
    const id = item.table.uint32(row, ITEM_FIELDS.ID);
    items.set(id, {
      id,
      classId: item.table.uint32(row, ITEM_FIELDS.CLASS_ID),
      subclassId: item.table.uint32(row, ITEM_FIELDS.SUBCLASS_ID),
      soundOverrideSubclassId: item.table.int32(row, ITEM_FIELDS.SOUND_OVERRIDE_SUBCLASS_ID),
      material: item.table.int32(row, ITEM_FIELDS.MATERIAL),
      displayInfoId: item.table.uint32(row, ITEM_FIELDS.DISPLAY_INFO_ID),
      inventoryType: item.table.uint32(row, ITEM_FIELDS.INVENTORY_TYPE),
      sheatheType: item.table.uint32(row, ITEM_FIELDS.SHEATHE_TYPE),
    });
  }

  const itemSubclasses = new Map<string, ItemSubclassRow>();
  for (let row = 0; row < itemSubClass.table.rowCount; row++) {
    const classId = itemSubClass.table.uint32(row, ITEM_SUBCLASS_FIELDS.CLASS_ID);
    const subclassId = itemSubClass.table.uint32(row, ITEM_SUBCLASS_FIELDS.SUB_CLASS_ID);
    itemSubclasses.set(`${classId}:${subclassId}`, {
      classId,
      subclassId,
      weaponSwingSize: itemSubClass.table.uint32(row, ITEM_SUBCLASS_FIELDS.WEAPON_SWING_SIZE),
    });
  }

  const weaponImpacts = new Map<number, number[]>();
  for (let row = 0; row < weaponImpactSounds.table.rowCount; row++) {
    const subclassId = weaponImpactSounds.table.uint32(
      row,
      WEAPON_IMPACT_SOUNDS_FIELDS.WEAPON_SUB_CLASS_ID,
    );
    const list = weaponImpacts.get(subclassId) ?? [];
    for (let i = 0; i < 10; i++) {
      const normal = weaponImpactSounds.table.uint32(
        row,
        WEAPON_IMPACT_SOUNDS_FIELDS.IMPACT_SOUND_START + i,
      );
      if (normal > 0 && !list.includes(normal)) list.push(normal);
      const crit = weaponImpactSounds.table.uint32(
        row,
        WEAPON_IMPACT_SOUNDS_FIELDS.CRIT_IMPACT_SOUND_START + i,
      );
      if (crit > 0 && !list.includes(crit)) list.push(crit);
    }
    if (list.length > 0) {
      weaponImpacts.set(subclassId, list);
    }
  }

  const weaponSwings: WeaponSwingRow[] = [];
  for (let row = 0; row < weaponSwingSounds2.table.rowCount; row++) {
    weaponSwings.push({
      swingType: weaponSwingSounds2.table.uint32(row, WEAPON_SWING_SOUNDS2_FIELDS.SWING_TYPE),
      crit: weaponSwingSounds2.table.uint32(row, WEAPON_SWING_SOUNDS2_FIELDS.CRIT),
      soundId: weaponSwingSounds2.table.uint32(row, WEAPON_SWING_SOUNDS2_FIELDS.SOUND_ID),
    });
  }

  const sheatheLookups: SheatheLookupRow[] = [];
  for (let row = 0; row < sheatheSoundLookups.table.rowCount; row++) {
    sheatheLookups.push({
      id: sheatheSoundLookups.table.uint32(row, SHEATHE_SOUND_LOOKUPS_FIELDS.ID),
      classId: sheatheSoundLookups.table.uint32(row, SHEATHE_SOUND_LOOKUPS_FIELDS.CLASS_ID),
      subclassId: sheatheSoundLookups.table.uint32(row, SHEATHE_SOUND_LOOKUPS_FIELDS.SUBCLASS_ID),
      material: sheatheSoundLookups.table.uint32(row, SHEATHE_SOUND_LOOKUPS_FIELDS.MATERIAL),
      checkMaterial:
        sheatheSoundLookups.table.uint32(row, SHEATHE_SOUND_LOOKUPS_FIELDS.CHECK_MATERIAL) !== 0,
      sheatheSoundId: sheatheSoundLookups.table.uint32(
        row,
        SHEATHE_SOUND_LOOKUPS_FIELDS.SHEATHE_SOUND,
      ),
      unsheatheSoundId: sheatheSoundLookups.table.uint32(
        row,
        SHEATHE_SOUND_LOOKUPS_FIELDS.UNSHEATHE_SOUND,
      ),
    });
  }

  return {
    soundEntries: soundRows,
    creatureSoundData: creatureSounds,
    npcSounds: npcSoundMap,
    creatureDisplays: displays,
    spellVisuals: visuals,
    spellVisualKits: kits,
    spellVisualIds,
    items,
    itemSubclasses,
    weaponImpacts,
    weaponSwings,
    sheatheLookups,
  };
}

export async function extractSoundDbcTables(dbcSource: DbcSource): Promise<SoundExtractionResult> {
  const [
    soundEntries,
    creatureSoundData,
    npcSounds,
    creatureDisplayInfo,
    spellVisual,
    spellVisualKit,
    item,
    itemSubClass,
    weaponImpactSounds,
    weaponSwingSounds2,
    sheatheSoundLookups,
    spell,
  ] = await Promise.all([
    dbcSource.open(SOUND_ENTRIES_LAYOUT),
    dbcSource.open(CREATURE_SOUND_DATA_LAYOUT),
    dbcSource.open(NPC_SOUNDS_LAYOUT),
    dbcSource.open(CREATURE_DISPLAY_INFO_LAYOUT),
    dbcSource.open(SPELL_VISUAL_LAYOUT),
    dbcSource.open(SPELL_VISUAL_KIT_LAYOUT),
    dbcSource.open(ITEM_LAYOUT),
    dbcSource.open(ITEM_SUBCLASS_LAYOUT),
    dbcSource.open(WEAPON_IMPACT_SOUNDS_LAYOUT),
    dbcSource.open(WEAPON_SWING_SOUNDS2_LAYOUT),
    dbcSource.open(SHEATHE_SOUND_LOOKUPS_LAYOUT),
    dbcSource.open(SPELL_LAYOUT),
  ]);

  // 指纹列宽 64：SoundEntries 全量指纹 + 其余 11 个文件各自前 8 位再整体哈希
  const miscFingerprint = createHash('sha256')
    .update(
      [
        creatureSoundData,
        npcSounds,
        creatureDisplayInfo,
        spellVisual,
        spellVisualKit,
        item,
        itemSubClass,
        weaponImpactSounds,
        weaponSwingSounds2,
        sheatheSoundLookups,
        spell,
      ]
        .map((opened) => `${opened.layout.name}=${opened.fingerprint.slice(0, 8)}`)
        .join(','),
    )
    .digest('hex')
    .slice(0, 24);

  return {
    tables: parseSoundDbcTables(
      soundEntries,
      creatureSoundData,
      npcSounds,
      creatureDisplayInfo,
      spellVisual,
      spellVisualKit,
      item,
      itemSubClass,
      weaponImpactSounds,
      weaponSwingSounds2,
      sheatheSoundLookups,
      spell,
    ),
    dbcFingerprint: `SD:${soundEntries.fingerprint},misc:${miscFingerprint}`,
    sourceCounts: {
      sounds: soundEntries.table.rowCount,
    },
  };
}

interface RawCreatureModelRow extends RowDataPacket {
  CreatureID: number;
  Idx: number;
  CreatureDisplayID: number;
}

/** 源库 creature_template_model：每个 CreatureID 取最小 Idx 的 display ID（与生物管道同口径） */
export async function extractCreatureModelDisplays(
  worldDb: WorldDbClient,
): Promise<ReadonlyMap<number, number>> {
  const rows = await worldDb.query<RawCreatureModelRow>(
    'SELECT CreatureID, Idx, CreatureDisplayID FROM creature_template_model ORDER BY CreatureID ASC, Idx ASC',
  );
  const displays = new Map<number, number>();
  for (const row of rows) {
    const creatureId = Number(row.CreatureID);
    if (!displays.has(creatureId)) {
      displays.set(creatureId, Number(row.CreatureDisplayID));
    }
  }
  return displays;
}

interface RawCreatureTextSoundRow extends RowDataPacket {
  CreatureID: number;
  Sound: number;
}

export interface CreatureTextSoundRow {
  readonly creatureId: number;
  readonly soundId: number;
}

/** 源库 creature_text（Sound <> 0）的 distinct (CreatureID, Sound) */
export async function extractCreatureTextSounds(
  worldDb: WorldDbClient,
): Promise<CreatureTextSoundRow[]> {
  const rows = await worldDb.query<RawCreatureTextSoundRow>(
    'SELECT DISTINCT CreatureID, Sound FROM creature_text WHERE Sound <> 0 ORDER BY CreatureID ASC, Sound ASC',
  );
  return rows.map((row) => ({
    creatureId: Number(row.CreatureID),
    soundId: Number(row.Sound),
  }));
}
