/**
 * 声音域纯函数：SoundEntries 文件列表整理、生物 / 法术 / 物品音效推导。
 * 全部为纯函数：零数据库 / 零文件 I/O。
 */

import type { SoundFile } from '@acore-wowdb/shared';
import { resolveSoundPath, soundAudioKey } from '@acore-wowdb/shared';

import type {
  ActivitySound,
  CreatureDisplaySound,
  CreatureTextSoundRow,
  ItemDbcRow,
  ItemSubclassRow,
  SheatheLookupRow,
  SoundEntryFile,
  SpellVisualRow,
  WeaponSwingRow,
} from '../extractors/sound.extractor.js';

export interface CreatureSoundRecord {
  readonly creatureId: number;
  readonly soundId: number;
  readonly activity: string;
  readonly source: string;
}

export interface SpellSoundRecord {
  readonly spellId: number;
  readonly soundId: number;
  readonly activity: string;
}

export interface ItemSoundRecord {
  readonly itemId: number;
  readonly soundId: number;
  readonly activity: string;
}

/** SoundEntries 的 DirectoryBase + File_1..10 → files_json 元素（跳过空文件名） */
export function buildSoundFiles(
  directoryBase: string,
  files: readonly SoundEntryFile[],
): SoundFile[] {
  const result: SoundFile[] = [];
  for (const file of files) {
    if (file.fileName.trim() === '') continue;
    const path = resolveSoundPath(directoryBase, file.fileName);
    if (path === '') continue;
    result.push({ slot: file.slot, path, key: soundAudioKey(path) });
  }
  return result;
}

export interface DeriveCreatureSoundsInput {
  /** 线上已有的生物 ID（只为其生成关联行） */
  readonly creatureIds: Iterable<number>;
  /** creature_template_model：每个 CreatureID 取最小 Idx 的 display ID */
  readonly creatureDisplays: ReadonlyMap<number, number>;
  /** CreatureDisplayInfo ID → CSD / NPCSounds 引用 */
  readonly displaySounds: ReadonlyMap<number, CreatureDisplaySound>;
  readonly csdActivities: ReadonlyMap<number, readonly ActivitySound[]>;
  readonly npcSounds: ReadonlyMap<number, readonly ActivitySound[]>;
  readonly textSounds: readonly CreatureTextSoundRow[];
}

/**
 * 生物音效来源三条：
 * - `sound_data`：CreatureDisplayInfo.SoundID → CreatureSoundData 的各活动槽（字段名 → activity）；
 * - `npc_sounds`：CreatureDisplayInfo.NPCSoundID → NPCSounds 的 greeting / farewell / angry；
 * - `creature_text`：creature_text.Sound 台词音效（activity 为空）。
 */
export function deriveCreatureSounds(input: DeriveCreatureSoundsInput): CreatureSoundRecord[] {
  const textByCreature = new Map<number, Set<number>>();
  for (const row of input.textSounds) {
    const set = textByCreature.get(row.creatureId) ?? new Set<number>();
    set.add(row.soundId);
    textByCreature.set(row.creatureId, set);
  }

  const records: CreatureSoundRecord[] = [];
  const seen = new Set<string>();
  const push = (creatureId: number, soundId: number, activity: string, source: string): void => {
    if (soundId <= 0) return;
    const key = `${creatureId}|${soundId}|${activity}|${source}`;
    if (seen.has(key)) return;
    seen.add(key);
    records.push({ creatureId, soundId, activity, source });
  };

  for (const creatureId of input.creatureIds) {
    const displayId = input.creatureDisplays.get(creatureId);
    if (displayId !== undefined) {
      const display = input.displaySounds.get(displayId);
      if (display) {
        for (const item of input.csdActivities.get(display.soundId) ?? []) {
          push(creatureId, item.soundId, item.activity, 'sound_data');
        }
        for (const item of input.npcSounds.get(display.npcSoundId) ?? []) {
          push(creatureId, item.soundId, item.activity, 'npc_sounds');
        }
      }
    }
    for (const soundId of textByCreature.get(creatureId) ?? []) {
      push(creatureId, soundId, '', 'creature_text');
    }
  }

  records.sort(
    (a, b) =>
      a.creatureId - b.creatureId ||
      a.source.localeCompare(b.source) ||
      a.activity.localeCompare(b.activity) ||
      a.soundId - b.soundId,
  );
  return records;
}

export interface DeriveSpellSoundsInput {
  readonly spellIds: Iterable<number>;
  readonly spellVisualIds: ReadonlyMap<number, readonly number[]>;
  readonly visuals: ReadonlyMap<number, SpellVisualRow>;
  readonly kits: ReadonlyMap<number, number>;
}

/** 法术音效：Spell.SpellVisualID_1/2 → SpellVisual 的 kit 槽 → SpellVisualKit.SoundID + 直接声音列 */
export function deriveSpellSounds(input: DeriveSpellSoundsInput): SpellSoundRecord[] {
  const records: SpellSoundRecord[] = [];
  const seen = new Set<string>();
  const push = (spellId: number, soundId: number, activity: string): void => {
    if (soundId <= 0) return;
    const key = `${spellId}|${soundId}|${activity}`;
    if (seen.has(key)) return;
    seen.add(key);
    records.push({ spellId, soundId, activity });
  };

  for (const spellId of input.spellIds) {
    for (const visualId of input.spellVisualIds.get(spellId) ?? []) {
      const visual = input.visuals.get(visualId);
      if (!visual) continue;
      for (const kit of visual.kits) {
        const soundId = input.kits.get(kit.kitId);
        if (soundId !== undefined) {
          push(spellId, soundId, kit.activity);
        }
      }
      for (const direct of visual.directSounds) {
        push(spellId, direct.soundId, direct.activity);
      }
    }
  }

  records.sort(
    (a, b) =>
      a.spellId - b.spellId || a.activity.localeCompare(b.activity) || a.soundId - b.soundId,
  );
  return records;
}

interface PickupPair {
  readonly pickup: number;
  readonly putdown: number;
}

/** SoundEntries SoundType 9（物品拾取）成对音效 */
const PICKUP_PAIRS = {
  bag: { pickup: 1183, putdown: 1200 },
  book: { pickup: 1184, putdown: 1201 },
  cloth: { pickup: 1185, putdown: 1202 },
  food: { pickup: 1186, putdown: 1203 },
  herb: { pickup: 1187, putdown: 1205 },
  meat: { pickup: 1189, putdown: 1208 },
  metalLarge: { pickup: 1190, putdown: 1207 },
  metalSmall: { pickup: 1191, putdown: 1213 },
  parchment: { pickup: 1192, putdown: 1209 },
  gems: { pickup: 1221, putdown: 1204 },
  rocksOre: { pickup: 1194, putdown: 1211 },
  smallChain: { pickup: 1195, putdown: 1212 },
  wand: { pickup: 1196, putdown: 1214 },
  water: { pickup: 1197, putdown: 1215 },
  woodSmall: { pickup: 1198, putdown: 1217 },
  woodLarge: { pickup: 1199, putdown: 1216 },
} as const satisfies Record<string, PickupPair>;

function resolvePickupPair(
  item: ItemDbcRow,
  effectiveSubclass: number,
  swingSize: number | null,
): PickupPair | null {
  switch (item.classId) {
    case 0: // 消耗品
      switch (effectiveSubclass) {
        case 1:
        case 2:
        case 3:
          return PICKUP_PAIRS.water;
        case 5:
          return PICKUP_PAIRS.food;
        case 7:
          return PICKUP_PAIRS.cloth;
        default:
          return PICKUP_PAIRS.parchment;
      }
    case 1: // 容器
      return PICKUP_PAIRS.bag;
    case 2: // 武器
      if (effectiveSubclass === 19) return PICKUP_PAIRS.wand;
      if (item.material === 2) {
        return swingSize === 2 ? PICKUP_PAIRS.woodLarge : PICKUP_PAIRS.woodSmall;
      }
      return swingSize === 2 ? PICKUP_PAIRS.metalLarge : PICKUP_PAIRS.metalSmall;
    case 3: // 宝石
      return PICKUP_PAIRS.gems;
    case 4: // 护甲
      switch (effectiveSubclass) {
        case 5:
        case 6:
          return PICKUP_PAIRS.metalLarge;
        case 3:
          return PICKUP_PAIRS.smallChain;
        case 4:
          return PICKUP_PAIRS.metalLarge;
        case 7:
        case 8:
        case 9:
        case 10:
          return PICKUP_PAIRS.book;
        default:
          return PICKUP_PAIRS.cloth;
      }
    case 5: // 材料
      return PICKUP_PAIRS.parchment;
    case 6: // 弹药 / 投掷物
      return PICKUP_PAIRS.rocksOre;
    case 7: // 贸易商品
      switch (effectiveSubclass) {
        case 4:
          return PICKUP_PAIRS.gems;
        case 5:
        case 6:
          return PICKUP_PAIRS.cloth;
        case 7:
          return PICKUP_PAIRS.rocksOre;
        case 8:
          return PICKUP_PAIRS.meat;
        case 9:
          return PICKUP_PAIRS.herb;
        case 10:
          return PICKUP_PAIRS.rocksOre;
        default:
          return PICKUP_PAIRS.parchment;
      }
    case 9: // 配方
    case 12: // 任务物品
    case 16: // 雕文
      return PICKUP_PAIRS.parchment;
    case 11: // 箭袋
      return PICKUP_PAIRS.woodSmall;
    case 13: // 钥匙
      return PICKUP_PAIRS.metalSmall;
    case 15: // 杂项
      switch (effectiveSubclass) {
        case 2:
          return PICKUP_PAIRS.meat;
        case 5:
          return PICKUP_PAIRS.cloth;
        default:
          return PICKUP_PAIRS.parchment;
      }
    default:
      return null;
  }
}

export interface DeriveItemSoundsInput {
  readonly itemIds: Iterable<number>;
  readonly items: ReadonlyMap<number, ItemDbcRow>;
  /** key `${classId}:${subclassId}` */
  readonly itemSubclasses: ReadonlyMap<string, ItemSubclassRow>;
  readonly weaponImpacts: ReadonlyMap<number, readonly number[]>;
  readonly weaponSwings: readonly WeaponSwingRow[];
  readonly sheatheLookups: readonly SheatheLookupRow[];
}

/**
 * 物品音效：
 * - 武器（ClassID 2）：WeaponImpactSounds（按覆盖后子类取并集）→ `impact`；
 *   WeaponSwingSounds2（按 ItemSubClass.WeaponSwingSize 选 SwingType，普通 + 暴击）→ `swing`；
 * - 全部物品：SheatheSoundLookups（同职业 / 子类，优先精确材质行，其次任意材质兜底行）→ `sheath` / `unsheathe`；
 * - 全部物品：按职业 / 子类启发式选 SoundType 9 拾取 / 放下音效 → `pickup` / `putdown`。
 * Item.Sound_override_subclassID ≥ 0 时以覆盖值替代 SubclassID 参与全部子类查找。
 */
export function deriveItemSounds(input: DeriveItemSoundsInput): ItemSoundRecord[] {
  const records: ItemSoundRecord[] = [];
  const seen = new Set<string>();
  const push = (itemId: number, soundId: number, activity: string): void => {
    if (soundId <= 0) return;
    const key = `${itemId}|${soundId}|${activity}`;
    if (seen.has(key)) return;
    seen.add(key);
    records.push({ itemId, soundId, activity });
  };

  for (const itemId of input.itemIds) {
    const item = input.items.get(itemId);
    if (!item) continue;
    const effectiveSubclass =
      item.soundOverrideSubclassId >= 0 ? item.soundOverrideSubclassId : item.subclassId;
    const swingSize =
      input.itemSubclasses.get(`${item.classId}:${effectiveSubclass}`)?.weaponSwingSize ?? null;

    if (item.classId === 2) {
      for (const soundId of input.weaponImpacts.get(effectiveSubclass) ?? []) {
        push(itemId, soundId, 'impact');
      }
      if (swingSize !== null) {
        for (const row of input.weaponSwings) {
          if (row.swingType === swingSize) {
            push(itemId, row.soundId, 'swing');
          }
        }
      }
    }

    const candidates = input.sheatheLookups.filter(
      (row) => row.classId === item.classId && row.subclassId === effectiveSubclass,
    );
    const match =
      candidates.find((row) => row.checkMaterial && row.material === item.material) ??
      candidates.find((row) => !row.checkMaterial);
    if (match) {
      push(itemId, match.sheatheSoundId, 'sheath');
      push(itemId, match.unsheatheSoundId, 'unsheathe');
    }

    const pickupPair = resolvePickupPair(item, effectiveSubclass, swingSize);
    if (pickupPair) {
      push(itemId, pickupPair.pickup, 'pickup');
      push(itemId, pickupPair.putdown, 'putdown');
    }
  }

  records.sort(
    (a, b) => a.itemId - b.itemId || a.activity.localeCompare(b.activity) || a.soundId - b.soundId,
  );
  return records;
}
