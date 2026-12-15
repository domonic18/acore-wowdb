import type { ItemSourcesTable, LootIndexTable } from '@acore-wowdb/db';
import { itemSourceExtraSchema, SOURCE_MASK } from '@acore-wowdb/shared';

import type { CreatureLootRef, LootExtractionResult } from '../extractors/loot.extractor.js';
import { createLootExpander } from '../parsers/loot.js';

export type LootIndexRecord = Omit<LootIndexTable, 'id'>;
export type ItemSourceRecord = Omit<ItemSourcesTable, 'id'>;

export interface BuildItemSourcesResult {
  readonly lootIndexRows: LootIndexRecord[];
  readonly itemSourceRows: ItemSourceRecord[];
  readonly sourceMaskByItemId: Map<number, number>;
}

/**
 * 展开所有生物掉落模板，产出 wowdb_loot_index、wowdb_item_sources 与每个物品的 source_mask。
 * 仅保留在 validItemIds 中的物品，避免抽样模式（--limit）或脏引用产生悬空记录。
 */
export function buildCreatureItemSources(
  loot: LootExtractionResult,
  validItemIds: ReadonlySet<number>,
): BuildItemSourcesResult {
  const expander = createLootExpander(loot.referenceLootById);
  const lootIndexRows: LootIndexRecord[] = [];
  const itemSourceRows: ItemSourceRecord[] = [];
  const sourceMaskByItemId = new Map<number, number>();

  for (const [lootId, creatures] of loot.creaturesByLootId.entries()) {
    const templateEntries = loot.creatureLootByLootId.get(lootId);
    if (!templateEntries || templateEntries.length === 0) continue;

    const expanded = expander.expand(templateEntries).filter((row) => validItemIds.has(row.itemId));
    if (expanded.length === 0) continue;

    // 同一生物在不同 loot_mode 下掉同一物品时，wowdb_item_sources 唯一键合并取最高掉落率
    const maxChanceByItem = new Map<number, number>();
    for (const row of expanded) {
      const prev = maxChanceByItem.get(row.itemId);
      if (prev === undefined || row.dropChance > prev) {
        maxChanceByItem.set(row.itemId, row.dropChance);
      }
    }

    for (const creature of creatures) {
      appendCreatureRows(
        creature,
        expanded,
        maxChanceByItem,
        lootIndexRows,
        itemSourceRows,
        sourceMaskByItemId,
      );
    }
  }

  return { lootIndexRows, itemSourceRows, sourceMaskByItemId };
}

/**
 * 分解产物：item_template.DisenchantID = disenchant_loot_template.Entry，写 loot_index(loot_type='disenchant',
 * source_id = 分解 ID)，并给材料打 SOURCE_MASK.DISENCHANT。
 * 分解模板以互斥组（GroupId > 0，Chance=0 均分）为主，必须走同一展开器按 AC LootGroup::Roll 口径算概率。
 */
export function buildDisenchantLoot(
  loot: LootExtractionResult,
  validItemIds: ReadonlySet<number>,
): Pick<BuildItemSourcesResult, 'lootIndexRows' | 'sourceMaskByItemId'> {
  const expander = createLootExpander(loot.referenceLootById);
  const lootIndexRows: LootIndexRecord[] = [];
  const sourceMaskByItemId = new Map<number, number>();

  for (const [disenchantId, templateEntries] of loot.disenchantLootById.entries()) {
    for (const row of expander.expand(templateEntries)) {
      if (!validItemIds.has(row.itemId)) continue;
      lootIndexRows.push({
        loot_type: 'disenchant',
        source_id: disenchantId,
        item_id: row.itemId,
        drop_chance: row.dropChance,
        min_count: row.minCount,
        max_count: row.maxCount,
        loot_mode: row.lootMode,
        difficulty_tag: row.difficultyTag,
        is_quest_required: row.isQuestRequired ? 1 : 0,
        reference_chain: row.referenceChain,
        condition_desc: null,
      });
      sourceMaskByItemId.set(row.itemId, SOURCE_MASK.DISENCHANT);
    }
  }

  return { lootIndexRows, sourceMaskByItemId };
}

function appendCreatureRows(
  creature: CreatureLootRef,
  expanded: ReturnType<ReturnType<typeof createLootExpander>['expand']>,
  maxChanceByItem: ReadonlyMap<number, number>,
  lootIndexRows: LootIndexRecord[],
  itemSourceRows: ItemSourceRecord[],
  sourceMaskByItemId: Map<number, number>,
): void {
  const extraJson = itemSourceExtraSchema.parse({
    refNameZh: creature.nameZh,
    refNameEn: creature.nameEn,
    refLevel: creature.level,
  });

  for (const row of expanded) {
    lootIndexRows.push({
      loot_type: 'creature',
      source_id: creature.entry,
      item_id: row.itemId,
      drop_chance: row.dropChance,
      min_count: row.minCount,
      max_count: row.maxCount,
      loot_mode: row.lootMode,
      difficulty_tag: row.difficultyTag,
      is_quest_required: row.isQuestRequired ? 1 : 0,
      reference_chain: row.referenceChain,
      condition_desc: null,
    });
  }

  for (const [itemId, dropChance] of maxChanceByItem.entries()) {
    itemSourceRows.push({
      item_id: itemId,
      source_type: 'drop',
      ref_type: 'creature',
      ref_id: creature.entry,
      difficulty_tag: '',
      zone_id: null,
      drop_chance: dropChance,
      extra_json: extraJson,
    });
    sourceMaskByItemId.set(itemId, (sourceMaskByItemId.get(itemId) ?? 0) | SOURCE_MASK.DROP);
  }
}
