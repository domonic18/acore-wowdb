import type { ItemDetail, TooltipBatchSummary, TooltipEntityType } from '@acore-wowdb/shared';

import { getDb } from '../db/kysely.js';
import { findItemById } from './item.repo.js';

export interface ParsedTooltipKey {
  readonly entityType: TooltipEntityType;
  readonly id: number;
}

export async function findItemForTooltip(id: number): Promise<ItemDetail | null> {
  return findItemById(id);
}

/** 物品 Tooltip 文案所需的最小法术引用（法术槽描述 / 需求法术名） */
export interface TooltipSpellRef {
  readonly id: number;
  readonly nameZh: string;
  readonly descriptionParsedZh: string | null;
}

export async function findTooltipSpellRefs(
  ids: readonly number[],
): Promise<Map<number, TooltipSpellRef>> {
  if (ids.length === 0) return new Map();
  const rows = await getDb()
    .selectFrom('wowdb_spells')
    .select(['id', 'name_zh', 'description_parsed_zh'])
    .where('id', 'in', [...ids])
    .execute();
  return new Map(
    rows.map((row) => [
      row.id,
      { id: row.id, nameZh: row.name_zh, descriptionParsedZh: row.description_parsed_zh },
    ]),
  );
}

/** SpellItemEnchantment 引用（插槽奖励 / 动态附魔参数的名称） */
export interface TooltipEnchantRef {
  readonly id: number;
  readonly nameZh: string;
}

export async function findEnchantRefs(
  ids: readonly number[],
): Promise<Map<number, TooltipEnchantRef>> {
  if (ids.length === 0) return new Map();
  const rows = await getDb()
    .selectFrom('wowdb_item_enchants')
    .select(['id', 'name_zh'])
    .where('id', 'in', [...ids])
    .execute();
  return new Map(rows.map((row) => [row.id, { id: row.id, nameZh: row.name_zh }]));
}

/** 动态宝石参数引用：按宝石品质色渲染 */
export interface TooltipGemRef {
  readonly id: number;
  readonly nameZh: string;
  readonly quality: number;
}

export async function findTooltipGemRefs(
  ids: readonly number[],
): Promise<Map<number, TooltipGemRef>> {
  if (ids.length === 0) return new Map();
  const rows = await getDb()
    .selectFrom('wowdb_items')
    .select(['id', 'name_zh', 'quality'])
    .where('id', 'in', [...ids])
    .execute();
  return new Map(
    rows.map((row) => [row.id, { id: row.id, nameZh: row.name_zh, quality: row.quality }]),
  );
}

/** 批量摘要查询：已同步 item / npc / object / quest / spell，其余实体类型待后续里程碑接入 */
export async function findTooltipBatchSummaries(
  keys: readonly ParsedTooltipKey[],
): Promise<TooltipBatchSummary[]> {
  const itemIds = [...new Set(keys.filter((k) => k.entityType === 'item').map((k) => k.id))];
  const npcIds = [...new Set(keys.filter((k) => k.entityType === 'npc').map((k) => k.id))];
  const objectIds = [...new Set(keys.filter((k) => k.entityType === 'object').map((k) => k.id))];
  const questIds = [...new Set(keys.filter((k) => k.entityType === 'quest').map((k) => k.id))];
  const spellIds = [...new Set(keys.filter((k) => k.entityType === 'spell').map((k) => k.id))];
  if (
    itemIds.length === 0 &&
    npcIds.length === 0 &&
    objectIds.length === 0 &&
    questIds.length === 0 &&
    spellIds.length === 0
  ) {
    return [];
  }

  const db = getDb();
  const [itemRows, npcRows, objectRows, questRows, spellRows] = await Promise.all([
    itemIds.length > 0
      ? db
          .selectFrom('wowdb_items')
          .select(['id', 'name_zh', 'quality', 'icon'])
          .where('id', 'in', itemIds)
          .execute()
      : Promise.resolve([]),
    npcIds.length > 0
      ? db
          .selectFrom('wowdb_creatures')
          .select(['id', 'name_zh', 'icon'])
          .where('id', 'in', npcIds)
          .execute()
      : Promise.resolve([]),
    objectIds.length > 0
      ? db
          .selectFrom('wowdb_objects')
          .select(['id', 'name_zh'])
          .where('id', 'in', objectIds)
          .execute()
      : Promise.resolve([]),
    questIds.length > 0
      ? db
          .selectFrom('wowdb_quests')
          .select(['id', 'title_zh'])
          .where('id', 'in', questIds)
          .execute()
      : Promise.resolve([]),
    spellIds.length > 0
      ? db
          .selectFrom('wowdb_spells')
          .select(['id', 'name_zh', 'icon'])
          .where('id', 'in', spellIds)
          .execute()
      : Promise.resolve([]),
  ]);

  const itemById = new Map(itemRows.map((row) => [row.id, row]));
  const npcById = new Map(npcRows.map((row) => [row.id, row]));
  const objectById = new Map(objectRows.map((row) => [row.id, row]));
  const questById = new Map(questRows.map((row) => [row.id, row]));
  const spellById = new Map(spellRows.map((row) => [row.id, row]));

  const result: TooltipBatchSummary[] = [];
  for (const key of keys) {
    if (key.entityType === 'item') {
      const row = itemById.get(key.id);
      if (row) {
        result.push({
          key: `item:${row.id}`,
          nameZh: row.name_zh,
          quality: row.quality,
          icon: row.icon,
        });
      }
    } else if (key.entityType === 'npc') {
      const row = npcById.get(key.id);
      if (row) {
        // NPC 无品质概念，与 Tooltip 载荷保持一致恒为 -1
        result.push({ key: `npc:${row.id}`, nameZh: row.name_zh, quality: -1, icon: row.icon });
      }
    } else if (key.entityType === 'object') {
      const row = objectById.get(key.id);
      if (row) {
        result.push({ key: `object:${row.id}`, nameZh: row.name_zh, quality: -1, icon: '' });
      }
    } else if (key.entityType === 'quest') {
      const row = questById.get(key.id);
      if (row) {
        result.push({ key: `quest:${row.id}`, nameZh: row.title_zh, quality: -1, icon: '' });
      }
    } else if (key.entityType === 'spell') {
      const row = spellById.get(key.id);
      if (row) {
        result.push({ key: `spell:${row.id}`, nameZh: row.name_zh, quality: -1, icon: row.icon });
      }
    }
  }
  return result;
}
