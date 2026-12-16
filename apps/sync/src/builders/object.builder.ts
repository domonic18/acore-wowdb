import type {
  ItemSourcesTable,
  LootIndexTable,
  ObjectsTable,
  SearchIndexTable,
} from '@acore-wowdb/db';
import {
  CU_FLAGS,
  GAMEOBJECT_TYPES_CHEST,
  GAMEOBJECT_TYPES_FISHINGHOLE,
  getGameObjectTypeName,
  getSourceTypeMask,
  itemSourceExtraSchema,
  objectDetailJsonSchema,
} from '@acore-wowdb/shared';

import type { LiveItemRef, LiveZoneRef } from '../extractors/live.extractor.js';
import type { ObjectLootExtractionResult } from '../extractors/loot.extractor.js';
import type { ObjectLocaleEntry, ObjectTemplateRow } from '../extractors/object.extractor.js';
import type { LockEntry } from '../parsers/lock.js';
import { LOCK_TYPE_SKILL_LINES, resolveLockRequirement } from '../parsers/lock.js';
import { createLootExpander, type ExpandedLootItem } from '../parsers/loot.js';
import { classifyObjectVisibility } from '../parsers/visibility.js';

export type ObjectRecord = ObjectsTable;
export type ObjectSearchIndexRecord = SearchIndexTable;
export type LootIndexRecord = Omit<LootIndexTable, 'id'>;
export type ItemSourceRecord = Omit<ItemSourcesTable, 'id'>;

const NAME_MAX = 160;
const TINYINT_UNSIGNED_MAX = 255;
const SMALLINT_UNSIGNED_MAX = 65535;

/** 钓鱼池无锁，但只有钓鱼技能才能开启：LockType 19 → SkillLine 356 */
const FISHING_HOLE_REQUIREMENT = {
  skillLineId: LOCK_TYPE_SKILL_LINES[19] ?? 0,
  skillValue: 0,
  lockTypeId: 19,
};

export interface ObjectBuildContext {
  readonly locales: ReadonlyMap<number, ObjectLocaleEntry>;
  readonly locks: ReadonlyMap<number, LockEntry>;
  readonly lockTypeNameZh: ReadonlyMap<number, string>;
  readonly zoneIdByEntityId: ReadonlyMap<number, number>;
  readonly entityIdsWithSpawn: ReadonlySet<number>;
}

/** 可掉落物体在 wowdb_item_sources 中的来源类型：草药 / 矿脉 / 钓鱼池独立，其余箱子归 drop */
export type ObjectSourceType = 'drop' | 'herbalism' | 'mining' | 'fishing';

export interface BuildObjectRecordsResult {
  readonly records: ObjectRecord[];
  /** 每个物体一行，未列类型 / 占位命名带 cu_flags 排除标记 */
  readonly searchIndex: ObjectSearchIndexRecord[];
  /** 有掉落模板的箱子 / 钓鱼池 / 采集点：entry → 来源类型 */
  readonly sourceTypeByEntry: ReadonlyMap<number, ObjectSourceType>;
}

function toUnsigned(value: number, max: number): number {
  return Math.min(max, Math.max(0, Math.trunc(Number(value) || 0)));
}

/**
 * 组装 wowdb_objects 与检索行：CHEST.Data0 = 锁、Data1 = 掉落；FISHINGHOLE.Data0 是半径而非锁、Data1 = 掉落；
 * req_skill_* 取锁的技能开启方式（开锁 / 草药学 / 采矿），钓鱼池固定为钓鱼。
 * 纯函数：零数据库 / 零文件 I/O。
 */
export function buildObjectRecords(
  templates: readonly ObjectTemplateRow[],
  ctx: ObjectBuildContext,
): BuildObjectRecordsResult {
  const records: ObjectRecord[] = [];
  const searchIndex: ObjectSearchIndexRecord[] = [];
  const sourceTypeByEntry = new Map<number, ObjectSourceType>();

  for (const row of templates) {
    const nameEn = row.name.trim().slice(0, NAME_MAX);
    const locale = ctx.locales.get(row.entry);
    const nameZh = (locale?.nameZh || nameEn || `物体 #${row.entry}`).slice(0, NAME_MAX);

    const isChest = row.type === GAMEOBJECT_TYPES_CHEST;
    const isFishingHole = row.type === GAMEOBJECT_TYPES_FISHINGHOLE;
    const lockId = isChest ? toUnsigned(row.data[0] ?? 0, SMALLINT_UNSIGNED_MAX) : 0;
    const lootId =
      isChest || isFishingHole ? toUnsigned(row.data[1] ?? 0, SMALLINT_UNSIGNED_MAX) : 0;
    const requirement = isFishingHole
      ? FISHING_HOLE_REQUIREMENT
      : resolveLockRequirement(ctx.locks.get(lockId));
    const reqSkillNameZh = requirement.lockTypeId
      ? (ctx.lockTypeNameZh.get(requirement.lockTypeId) ?? '')
      : '';

    const hasSpawn = ctx.entityIdsWithSpawn.has(row.entry);
    const visibility = classifyObjectVisibility({
      name: nameZh,
      type: row.type,
      hasSource: hasSpawn || lootId > 0,
    });

    if (lootId > 0) {
      let sourceType: ObjectSourceType = 'drop';
      if (isFishingHole) sourceType = 'fishing';
      else if (requirement.skillLineId === LOCK_TYPE_SKILL_LINES[2]) sourceType = 'herbalism';
      else if (requirement.skillLineId === LOCK_TYPE_SKILL_LINES[3]) sourceType = 'mining';
      sourceTypeByEntry.set(row.entry, sourceType);
    }

    const record: ObjectRecord = {
      id: row.entry,
      name_zh: nameZh,
      name_en: nameEn,
      object_type: toUnsigned(row.type, TINYINT_UNSIGNED_MAX),
      display_id: toUnsigned(row.displayId, 2 ** 32 - 1),
      req_skill_id: requirement.skillLineId,
      req_skill_value: toUnsigned(requirement.skillValue, SMALLINT_UNSIGNED_MAX),
      zone_id: ctx.zoneIdByEntityId.get(row.entry) ?? null,
      cu_flags: visibility.cuFlags,
      detail_json: objectDetailJsonSchema.parse({
        faction: toUnsigned(row.faction, SMALLINT_UNSIGNED_MAX),
        flags: toUnsigned(row.flags, 2 ** 32 - 1),
        minGold: toUnsigned(row.minGold, 2 ** 32 - 1),
        maxGold: toUnsigned(row.maxGold, 2 ** 32 - 1),
        size: Math.max(0, Number(row.size) || 0),
        data: row.data.slice(0, 10).map((value) => Math.trunc(Number(value) || 0)),
        iconName: row.iconName.trim(),
        castBarCaptionZh: locale?.castBarCaptionZh ?? '',
        lockId,
        lootId,
        reqSkillNameZh,
      }),
    };
    records.push(record);

    // 搜索排序实用度分：有掉落的箱子 / 采集点最有查阅价值，其次是有刷新点的物体；未列类型置 0
    searchIndex.push({
      entity_type: 'object',
      entity_id: row.entry,
      name_zh: nameZh,
      name_en: nameEn,
      sub_text_zh: getGameObjectTypeName(record.object_type, 'zh-CN').slice(0, 255),
      icon: '',
      quality: -1,
      item_level: 0,
      req_level: 0,
      cu_flags: visibility.cuFlags,
      popularity:
        (visibility.cuFlags & CU_FLAGS.EXCLUDE_FOR_LISTVIEW) !== 0
          ? 0
          : (lootId > 0 ? 100 : 0) + (hasSpawn ? 50 : 0),
    });
  }

  records.sort((a, b) => a.id - b.id);
  searchIndex.sort((a, b) => a.entity_id - b.entity_id);
  return { records, searchIndex, sourceTypeByEntry };
}

export interface BuildObjectSourcesContext {
  readonly loot: ObjectLootExtractionResult;
  readonly liveItems: ReadonlyMap<number, LiveItemRef>;
  readonly liveZones: ReadonlyMap<number, LiveZoneRef>;
}

export interface BuildObjectSourcesResult {
  readonly lootIndexRows: LootIndexRecord[];
  readonly itemSourceRows: ItemSourceRecord[];
  readonly sourceMaskByItemId: Map<number, number>;
}

function toLootIndexRow(
  lootType: LootIndexRecord['loot_type'],
  sourceId: number,
  row: ExpandedLootItem,
): LootIndexRecord {
  return {
    loot_type: lootType,
    source_id: sourceId,
    item_id: row.itemId,
    drop_chance: row.dropChance,
    min_count: row.minCount,
    max_count: row.maxCount,
    loot_mode: row.lootMode,
    difficulty_tag: row.difficultyTag,
    is_quest_required: row.isQuestRequired ? 1 : 0,
    reference_chain: row.referenceChain,
    condition_desc: null,
  };
}

/** 同一物品在不同 loot_mode 下重复出现时，item_sources 唯一键合并取最高掉落率 */
function maxChanceByItem(expanded: readonly ExpandedLootItem[]): Map<number, number> {
  const result = new Map<number, number>();
  for (const row of expanded) {
    const prev = result.get(row.itemId);
    if (prev === undefined || row.dropChance > prev) result.set(row.itemId, row.dropChance);
  }
  return result;
}

/**
 * 展开箱子 / 钓鱼池 / 容器物品 / 区域钓鱼四类掉落模板，产出 loot_index 与 item_sources 行。
 * 仅保留线上 wowdb_items 已有的物品（守卫要求外键命中；抽样或物品尚未同步时宁缺毋滥）。
 * 纯函数：零数据库 / 零文件 I/O。
 */
export function buildObjectItemSources(
  records: readonly ObjectRecord[],
  sourceTypeByEntry: ReadonlyMap<number, ObjectSourceType>,
  ctx: BuildObjectSourcesContext,
): BuildObjectSourcesResult {
  const expander = createLootExpander(ctx.loot.referenceLootById);
  const lootIndexRows: LootIndexRecord[] = [];
  const itemSourceRows: ItemSourceRecord[] = [];
  const sourceMaskByItemId = new Map<number, number>();

  const recordById = new Map(records.map((record) => [record.id, record]));
  for (const [entry, sourceType] of sourceTypeByEntry) {
    const record = recordById.get(entry);
    const templateEntries = ctx.loot.gameobjectLootByLootId.get(
      objectDetailJsonSchema.parse(record?.detail_json).lootId,
    );
    if (!record || !templateEntries || templateEntries.length === 0) continue;

    const expanded = expander
      .expand(templateEntries)
      .filter((row) => ctx.liveItems.has(row.itemId));
    if (expanded.length === 0) continue;

    for (const row of expanded) lootIndexRows.push(toLootIndexRow('gameobject', entry, row));

    const extraJson = itemSourceExtraSchema.parse({
      refNameZh: record.name_zh,
      refNameEn: record.name_en,
      refLevel: 0,
    });
    const mask = getSourceTypeMask(sourceType);
    for (const [itemId, dropChance] of maxChanceByItem(expanded)) {
      itemSourceRows.push({
        item_id: itemId,
        source_type: sourceType,
        ref_type: 'gameobject',
        ref_id: entry,
        difficulty_tag: '',
        zone_id: record.zone_id,
        drop_chance: dropChance,
        extra_json: extraJson,
      });
      sourceMaskByItemId.set(itemId, (sourceMaskByItemId.get(itemId) ?? 0) | mask);
    }
  }

  // 容器物品（锁盒 / 包裹）：Entry = 容器 item_template.ID
  for (const [containerId, templateEntries] of ctx.loot.itemLootById) {
    const container = ctx.liveItems.get(containerId);
    if (!container) continue;
    const expanded = expander
      .expand(templateEntries)
      .filter((row) => ctx.liveItems.has(row.itemId));
    if (expanded.length === 0) continue;

    for (const row of expanded) lootIndexRows.push(toLootIndexRow('item', containerId, row));

    const extraJson = itemSourceExtraSchema.parse({
      refNameZh: container.nameZh,
      refNameEn: container.nameEn,
      refLevel: container.itemLevel,
    });
    for (const [itemId, dropChance] of maxChanceByItem(expanded)) {
      itemSourceRows.push({
        item_id: itemId,
        source_type: 'container',
        ref_type: 'item',
        ref_id: containerId,
        difficulty_tag: '',
        zone_id: null,
        drop_chance: dropChance,
        extra_json: extraJson,
      });
      sourceMaskByItemId.set(
        itemId,
        (sourceMaskByItemId.get(itemId) ?? 0) | getSourceTypeMask('container'),
      );
    }
  }

  // 区域钓鱼：Entry = AreaTable ID，来源按区域归档
  for (const [zoneId, templateEntries] of ctx.loot.fishingLootByZoneId) {
    const expanded = expander
      .expand(templateEntries)
      .filter((row) => ctx.liveItems.has(row.itemId));
    if (expanded.length === 0) continue;

    for (const row of expanded) lootIndexRows.push(toLootIndexRow('fishing', zoneId, row));

    const zone = ctx.liveZones.get(zoneId);
    const extraJson = itemSourceExtraSchema.parse({
      refNameZh: zone?.nameZh ?? `区域 #${zoneId}`,
      refNameEn: zone?.nameEn ?? '',
      refLevel: 0,
    });
    for (const [itemId, dropChance] of maxChanceByItem(expanded)) {
      itemSourceRows.push({
        item_id: itemId,
        source_type: 'fishing',
        ref_type: 'zone',
        ref_id: zoneId,
        difficulty_tag: '',
        zone_id: zoneId,
        drop_chance: dropChance,
        extra_json: extraJson,
      });
      sourceMaskByItemId.set(
        itemId,
        (sourceMaskByItemId.get(itemId) ?? 0) | getSourceTypeMask('fishing'),
      );
    }
  }

  return { lootIndexRows, itemSourceRows, sourceMaskByItemId };
}
