import {
  buildEntityUrl,
  ENTITY_PATH_SEGMENTS,
  getNpcFlagLabels,
  itemListQuerySchema,
  itemSetListQuerySchema,
  MCP_LIMITS,
  mountListQuerySchema,
  npcListQuerySchema,
  NPC_VENDOR_MASK,
  questListQuerySchema,
  type EntityType,
  type ItemSetDetail,
  type ItemSource,
  type ItemSummary,
  type MountSummary,
  type NpcDrop,
  type NpcSpawn,
  type NpcSummary,
  type ObjectDetail,
  type PaginationQuery,
  type QuestDetail,
  type QuestSummary,
  type SpellRef,
  type TrainerSpell,
  type ZoneCreature,
} from '@acore-wowdb/shared';
import type { z } from 'zod';

import { AppError } from '../errors/app-error.js';
import * as dictService from '../services/dict.service.js';
import * as itemService from '../services/item.service.js';
import * as lootService from '../services/loot.service.js';
import * as npcService from '../services/npc.service.js';
import * as objectService from '../services/object.service.js';
import * as questService from '../services/quest.service.js';
import * as searchService from '../services/search.service.js';
import * as siteService from '../services/site.service.js';
import * as spellService from '../services/spell.service.js';
import { peekSystemConfig } from '../services/system-config.service.js';
import * as tooltipService from '../services/tooltip.service.js';
import * as zoneService from '../services/zone.service.js';
import type {
  AnyMcpToolDefinition,
  McpToolContext,
  McpToolDefinition,
  McpToolResult,
} from './context.js';
import {
  getAchievementInputSchema,
  getItemInputSchema,
  getItemSetInputSchema,
  getItemSourcesInputSchema,
  getLootTableInputSchema,
  getMountInputSchema,
  getNpcInputSchema,
  getObjectInputSchema,
  getQuestInputSchema,
  getSpellInputSchema,
  getSyncStatusInputSchema,
  getZoneInputSchema,
  listItemsInputSchema,
  listMountsInputSchema,
  listNpcsInputSchema,
  listQuestsInputSchema,
  listRecipesInputSchema,
  requireAtLeastOneField,
  requireExactlyOneField,
  searchDatabaseInputSchema,
} from './tool-schemas.js';

function defineTool<S extends z.ZodType>(spec: McpToolDefinition<S>): AnyMcpToolDefinition {
  return {
    name: spec.name,
    title: spec.title,
    description: spec.description,
    scope: spec.scope,
    inputSchema: spec.inputSchema,
    ...(spec.preCheck
      ? { preCheck: (input: unknown) => spec.preCheck?.(input as z.infer<S>) }
      : {}),
    execute: (input, context) => spec.execute(input as z.infer<S>, context),
  };
}

function urlFor(entityType: EntityType, id: number): string {
  return buildEntityUrl(peekSystemConfig().publicBaseUrl, ENTITY_PATH_SEGMENTS[entityType], id);
}

const REF_TYPE_ENTITY: Readonly<Record<string, EntityType>> = {
  creature: 'npc',
  npc: 'npc',
  gameobject: 'object',
  object: 'object',
  quest: 'quest',
  spell: 'spell',
  item: 'item',
  zone: 'zone',
  faction: 'faction',
  achievement: 'achievement',
  item_set: 'item_set',
  mount: 'mount',
};

function refUrl(refType: string, refId: number): string | null {
  const entityType = REF_TYPE_ENTITY[refType];
  return entityType ? urlFor(entityType, refId) : null;
}

function compactItem(item: ItemSummary) {
  return {
    id: item.id,
    nameZh: item.nameZh,
    nameEn: item.nameEn,
    icon: item.icon,
    quality: item.quality,
    itemLevel: item.itemLevel,
    requiredLevel: item.requiredLevel,
    itemClass: item.itemClass,
    itemSubclass: item.itemSubclass,
    inventoryType: item.inventoryType,
    url: urlFor('item', item.id),
  };
}

function compactQuest(quest: QuestSummary) {
  return {
    id: quest.id,
    titleZh: quest.titleZh,
    titleEn: quest.titleEn,
    questLevel: quest.questLevel,
    minLevel: quest.minLevel,
    questType: quest.questType,
    typeNameZh: quest.typeNameZh,
    side: quest.side,
    zoneId: quest.zoneId,
    zoneNameZh: quest.zoneNameZh,
    sortNameZh: quest.sortNameZh,
    isDaily: quest.isDaily,
    isWeekly: quest.isWeekly,
    isRepeatable: quest.isRepeatable,
    rewardXp: quest.rewardXp,
    rewardMoney: quest.rewardMoney,
    url: urlFor('quest', quest.id),
  };
}

function compactNpc(npc: NpcSummary) {
  return {
    id: npc.id,
    nameZh: npc.nameZh,
    nameEn: npc.nameEn,
    subNameZh: npc.subNameZh,
    minLevel: npc.minLevel,
    maxLevel: npc.maxLevel,
    rankType: npc.rankType,
    creatureType: npc.creatureType,
    typeNameZh: npc.typeNameZh,
    familyId: npc.familyId,
    familyNameZh: npc.familyNameZh,
    zoneId: npc.zoneId,
    isBoss: npc.isBoss,
    side: npc.side,
    url: urlFor('npc', npc.id),
  };
}

function compactSpellRef(ref: SpellRef) {
  return {
    id: ref.id,
    nameZh: ref.nameZh,
    nameEn: ref.nameEn,
    rankZh: ref.rankZh,
    icon: ref.icon,
    categoryType: ref.categoryType,
    schoolMask: ref.schoolMask,
    spellLevel: ref.spellLevel,
    url: urlFor('spell', ref.id),
  };
}

function withQuestUrl<T extends { id: number }>(ref: T): T & { url: string } {
  return { ...ref, url: urlFor('quest', ref.id) };
}

function compactDrop(drop: NpcDrop, readFull: boolean) {
  return {
    itemId: drop.itemId,
    nameZh: drop.nameZh,
    icon: drop.icon,
    quality: drop.quality,
    itemLevel: drop.itemLevel,
    dropChance: drop.dropChance,
    minCount: drop.minCount,
    maxCount: drop.maxCount,
    isQuestRequired: drop.isQuestRequired,
    ...(readFull
      ? {
          lootMode: drop.lootMode,
          referenceChain: drop.referenceChain,
          conditionDesc: drop.conditionDesc,
        }
      : {}),
    url: urlFor('item', drop.itemId),
  };
}

function compactSpawn(spawn: NpcSpawn) {
  return {
    mapId: spawn.mapId,
    zoneId: spawn.zoneId,
    zoneNameZh: spawn.zoneNameZh,
    zoneNameEn: spawn.zoneNameEn,
    floor: spawn.floor,
    areaX: spawn.areaX,
    areaY: spawn.areaY,
    respawnSec: spawn.respawnSec,
    spawnMask: spawn.spawnMask,
    phaseMask: spawn.phaseMask,
  };
}

interface LootTableRowLike {
  readonly item_id: number;
  readonly name_zh: string;
  readonly icon: string;
  readonly quality: number;
  readonly item_level: number;
  readonly drop_chance: number;
  readonly min_count: number;
  readonly max_count: number;
  readonly loot_mode: number;
  readonly is_quest_required: boolean;
  readonly reference_chain: string | null;
  readonly condition_desc: string | null;
  readonly difficulty_tag: string;
}

function compactLootTableRow(row: LootTableRowLike, readFull: boolean) {
  return {
    itemId: row.item_id,
    nameZh: row.name_zh,
    icon: row.icon,
    quality: row.quality,
    itemLevel: row.item_level,
    dropChance: row.drop_chance,
    minCount: row.min_count,
    maxCount: row.max_count,
    difficulty: row.difficulty_tag || null,
    isQuestRequired: row.is_quest_required,
    ...(readFull
      ? {
          lootMode: row.loot_mode,
          referenceChain: row.reference_chain,
          conditionDesc: row.condition_desc,
        }
      : {}),
    url: urlFor('item', row.item_id),
  };
}

async function mapSources(sources: readonly ItemSource[]) {
  const zoneIds = [
    ...new Set(
      sources.map((source) => source.zoneId).filter((zoneId): zoneId is number => zoneId !== null),
    ),
  ];
  const zoneNames = zoneIds.length > 0 ? await zoneService.getZoneNames(zoneIds) : new Map();
  return sources.map((source) => {
    const zone = source.zoneId === null ? null : (zoneNames.get(source.zoneId) ?? null);
    return {
      sourceType: source.sourceType,
      refType: source.refType,
      refId: source.refId,
      difficulty: source.difficultyTag || null,
      refNameZh: source.refNameZh,
      refNameEn: source.refNameEn,
      refLevel: source.refLevel,
      dropChance: source.dropChance,
      zoneId: source.zoneId,
      zoneNameZh: zone?.nameZh ?? '',
      zoneNameEn: zone?.nameEn ?? '',
      url: refUrl(source.refType, source.refId),
    };
  });
}

function formatItemSet(set: ItemSetDetail) {
  return {
    id: set.id,
    nameZh: set.nameZh,
    nameEn: set.nameEn,
    classMask: set.classMask,
    setType: set.setType,
    minItemLevel: set.minItemLevel,
    maxItemLevel: set.maxItemLevel,
    pieceCount: set.pieceCount,
    requiredSkillId: set.requiredSkillId,
    requiredSkillRank: set.requiredSkillRank,
    pieces: set.pieces.map((piece) => ({
      ...piece,
      url: urlFor('item', piece.itemId),
    })),
    bonuses: set.bonuses,
    url: urlFor('item_set', set.id),
  };
}

function compactTrainerSpell(spell: TrainerSpell) {
  return {
    id: spell.id,
    nameZh: spell.nameZh,
    nameEn: spell.nameEn,
    rankZh: spell.rankZh,
    cost: spell.cost,
    reqSkillId: spell.reqSkillId,
    reqSkillValue: spell.reqSkillValue,
    reqLevel: spell.reqLevel,
    url: urlFor('spell', spell.id),
  };
}

const NPC_FUNCTION_MASKS = {
  vendor: NPC_VENDOR_MASK,
  trainer: 0x10,
  questgiver: 0x2,
  repair: 0x1000,
  flight: 0x2000,
  innkeeper: 0x10000,
  banker: 0x20000,
  auctioneer: 0x200000,
  stable: 0x400000,
  mailbox: 0x4000000,
} as const;

interface QuestChainNode {
  readonly id: number;
  readonly titleZh: string;
  readonly titleEn: string;
  readonly questLevel: number;
  readonly minLevel: number;
  readonly side: number;
  readonly isCurrent: boolean;
  exclusiveGroup: number;
  readonly requirement: string | null;
  prevIds: number[];
  nextIds: number[];
  readonly url: string;
}

const MAX_CHAIN_NODES = 40;

async function buildQuestChain(
  root: QuestDetail,
): Promise<{ nodes: QuestChainNode[]; truncated: boolean }> {
  const nodes = new Map<number, QuestChainNode>();
  nodes.set(root.id, {
    id: root.id,
    titleZh: root.titleZh,
    titleEn: root.titleEn,
    questLevel: root.questLevel,
    minLevel: root.minLevel,
    side: root.side,
    isCurrent: true,
    exclusiveGroup: root.exclusiveGroup,
    requirement: null,
    prevIds: root.series.prev.map((ref) => ref.id),
    nextIds: root.series.next.map((ref) => ref.id),
    url: urlFor('quest', root.id),
  });
  const queue: QuestDetail[] = [root];
  let cursor = 0;
  let truncated = false;
  while (cursor < queue.length && !truncated) {
    const current = queue[cursor];
    cursor += 1;
    if (!current) continue;
    const refs = [...current.series.prev, ...current.series.next];
    for (const ref of refs) {
      if (nodes.has(ref.id)) continue;
      if (nodes.size >= MAX_CHAIN_NODES) {
        truncated = true;
        break;
      }
      nodes.set(ref.id, {
        id: ref.id,
        titleZh: ref.titleZh,
        titleEn: ref.titleEn,
        questLevel: ref.questLevel,
        minLevel: ref.minLevel,
        side: ref.side,
        isCurrent: false,
        exclusiveGroup: 0,
        requirement: ref.requirement,
        prevIds: [],
        nextIds: [],
        url: urlFor('quest', ref.id),
      });
      try {
        const detail = await questService.getQuestDetail(ref.id);
        const node = nodes.get(ref.id);
        if (node) {
          node.exclusiveGroup = detail.exclusiveGroup;
          node.prevIds = detail.series.prev.map((item) => item.id);
          node.nextIds = detail.series.next.map((item) => item.id);
        }
        queue.push(detail);
      } catch (error) {
        if (!(error instanceof AppError && error.code === 'NOT_FOUND')) throw error;
      }
    }
  }
  const sorted = [...nodes.values()].sort((a, b) => a.questLevel - b.questLevel || a.id - b.id);
  return { nodes: sorted, truncated };
}

const searchDatabaseTool = defineTool({
  name: 'search_database',
  title: '全站检索',
  description:
    '按中英文名称或精确 ID 跨实体类型检索物品 / NPC / 任务 / 法术 / 物体 / 成就 / 区域 / 阵营 / 套装 / 坐骑，返回精简命中列表与站内详情页 URL。read_full 令牌可传 includeHidden=true 包含隐藏条目。',
  scope: 'read_public',
  inputSchema: searchDatabaseInputSchema,
  execute: async (input, context) => {
    const includeHidden = context.scope === 'read_full' && input.includeHidden === true;
    const limit = input.limit ?? MCP_LIMITS.searchDefault;
    const result = await searchService.searchForMcp({
      q: input.q,
      types: input.types,
      includeHidden,
      limit,
    });
    let syncVersion = '';
    try {
      syncVersion = (await siteService.getSyncStatus()).syncVersion;
    } catch {
      syncVersion = '';
    }
    const items = result.items.map((hit) => ({
      entityType: hit.entityType,
      id: hit.entityId,
      nameZh: hit.nameZh,
      nameEn: hit.nameEn,
      subTextZh: hit.subTextZh,
      quality: hit.quality,
      itemLevel: hit.itemLevel,
      url: urlFor(hit.entityType, hit.entityId),
    }));
    return { output: { syncVersion, total: result.total, items }, resultCount: items.length };
  },
});

const getItemTool = defineTool({
  name: 'get_item',
  title: '物品详情',
  description:
    '按物品 id 返回核心属性、纯文本 Tooltip 行、获取途径与关联信息。include 控制展开项（默认 tooltip + sources）：tooltip 为游戏原版纯文本 Tooltip 行；sources 为掉落 / 商人 / 任务 / 制造等途径摘要；usedIn 为制造配方 / 触发法术 / 任务反链；set 为所属套装；sameModel 为同外观物品。',
  scope: 'read_public',
  inputSchema: getItemInputSchema,
  execute: async (input) => {
    const include = new Set(input.include ?? ['tooltip', 'sources']);
    const item = await itemService.getItemDetail(input.id);
    const output: Record<string, unknown> = {
      item: {
        id: item.id,
        nameZh: item.nameZh,
        nameEn: item.nameEn,
        descriptionZh: item.descriptionZh,
        icon: item.icon,
        quality: item.quality,
        itemLevel: item.itemLevel,
        requiredLevel: item.requiredLevel,
        itemClass: item.itemClass,
        itemSubclass: item.itemSubclass,
        inventoryType: item.inventoryType,
        bonding: item.bonding,
        allowableClassMask: item.allowableClassMask,
        allowableRaceMask: item.allowableRaceMask,
        itemSetId: item.itemSetId,
        sourceMask: item.sourceMask,
        armor: item.armor,
        dps: item.dps,
        delay: item.delay,
        stats: item.stats,
        cuFlags: item.cuFlags,
        detail: item.detail,
      },
    };
    if (include.has('tooltip')) {
      output.tooltipLines = tooltipService
        .buildItemTooltipPayload(item, peekSystemConfig().publicBaseUrl)
        .lines.map((line) => line.text);
    }
    if (include.has('sources')) {
      const sources = await itemService.getItemSources(input.id, {
        page: 1,
        pageSize: MCP_LIMITS.sourcePerKindMax,
      });
      const items = await mapSources(sources.items);
      output.sources = {
        total: sources.total,
        hasMore: sources.total > items.length,
        items,
      };
    }
    if (include.has('usedIn')) {
      const [recipes, spells, quests] = await Promise.all([
        spellService.getItemRecipes(input.id),
        spellService.getItemSpells(input.id),
        questService.getItemQuests(input.id),
      ]);
      output.usedIn = {
        craftedBy: recipes.craftedBy.map((recipe) => ({
          ...recipe,
          url: urlFor('spell', recipe.id),
        })),
        reagentFor: recipes.reagentFor.slice(0, MCP_LIMITS.sourcePerKindMax).map((recipe) => ({
          ...recipe,
          url: urlFor('spell', recipe.id),
        })),
        casts: spells.casts,
        teaches: spells.teaches.map(compactSpellRef),
        quests: {
          starts: quests.starts.slice(0, MCP_LIMITS.sourcePerKindMax).map(withQuestUrl),
          rewardedBy: quests.rewardedBy.slice(0, MCP_LIMITS.sourcePerKindMax).map(withQuestUrl),
          requiredBy: quests.requiredBy.slice(0, MCP_LIMITS.sourcePerKindMax).map(withQuestUrl),
          providedFor: quests.providedFor.slice(0, MCP_LIMITS.sourcePerKindMax).map(withQuestUrl),
        },
      };
    }
    if (include.has('set')) {
      const { itemSet } = await dictService.getItemSetForItem(input.id);
      output.set = itemSet ? formatItemSet(itemSet) : null;
    }
    if (include.has('sameModel')) {
      const same = await itemService.getSameModelItems(input.id);
      output.sameModel = same.map(compactItem);
    }
    output.url = urlFor('item', input.id);
    return { output, resultCount: 1 };
  },
});

const listItemsTool = defineTool({
  name: 'list_items',
  title: '物品列表',
  description:
    '按大类 / 子类 / 槽位 / 品质 / 装等区间 / 需求等级 / 阵营筛选并排序物品（可传关键词 q），返回精简列表与详情页 URL。',
  scope: 'read_public',
  inputSchema: listItemsInputSchema,
  execute: async (input) => {
    const query = itemListQuerySchema.parse({
      q: input.q,
      class: input.class,
      subclass: input.subclass,
      glyphType: input.glyphType,
      quality: input.quality,
      slot: input.slot,
      bonding: input.bonding,
      minIlvl: input.minIlvl,
      maxIlvl: input.maxIlvl,
      minReqLevel: input.minReqLevel,
      maxReqLevel: input.maxReqLevel,
      side: input.side,
      sort: input.sort,
      page: input.page,
      pageSize: input.pageSize,
    });
    const result = await itemService.listItems(query);
    const items = result.items.map(compactItem);
    return {
      output: {
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        hasMore: result.page * result.pageSize < result.total,
        items,
      },
      resultCount: items.length,
    };
  },
});

const getItemSourcesTool = defineTool({
  name: 'get_item_sources',
  title: '物品获取途径',
  description:
    '按 itemId 反查全量获取途径（掉落 + 难度 + 精确掉率、商人、任务奖励、制造配方、成就 / 宝箱 / 钓鱼等），带区域名与详情页 URL。',
  scope: 'read_public',
  inputSchema: getItemSourcesInputSchema,
  execute: async (input) => {
    const item = await itemService.getItemDetail(input.itemId);
    const sources = await itemService.getItemSources(input.itemId, {
      page: 1,
      pageSize: MCP_LIMITS.sourcePerKindMax,
    });
    const items = await mapSources(sources.items);
    return {
      output: {
        item: compactItem(item),
        total: sources.total,
        hasMore: sources.total > items.length,
        items,
      },
      resultCount: items.length,
    };
  },
});

const getItemSetTool = defineTool({
  name: 'get_item_set',
  title: '套装详情',
  description:
    '按 id 或关键字 q（二选一，at least one）取套装详情：全部件列表（含物品详情页 URL）、2 / 4 / 6 / 8 件套装加成法术。多个关键字命中时返回候选列表。',
  scope: 'read_public',
  inputSchema: getItemSetInputSchema,
  preCheck: (input) => requireAtLeastOneField(input, ['id', 'q'], 'id 与 q 至少提供一个'),
  execute: async (input) => {
    if (input.id !== undefined) {
      const detail = await dictService.getItemSetDetail(input.id);
      return { output: formatItemSet(detail), resultCount: 1 };
    }
    const list = await dictService.listItemSets(
      itemSetListQuerySchema.parse({ q: input.q, page: 1, pageSize: 10 }),
    );
    if (list.total === 0) {
      throw AppError.notFound(`未找到匹配套装：${input.q ?? ''}`);
    }
    const first = list.items[0];
    if (list.total === 1 && first) {
      const detail = await dictService.getItemSetDetail(first.id);
      return { output: formatItemSet(detail), resultCount: 1 };
    }
    return {
      output: {
        total: list.total,
        matches: list.items.map((summary) => ({
          ...summary,
          url: urlFor('item_set', summary.id),
        })),
        hint: '匹配到多个套装，请改用 id 查询详情',
      },
      resultCount: list.items.length,
    };
  },
});

const listRecipesTool = defineTool({
  name: 'list_recipes',
  title: '配方列表',
  description:
    '按专业技能名、产物关键字、材料 itemId（反查某材料能做什么装备）或技能 / 物品等级筛选制造配方，返回产物、技能要求与材料清单。',
  scope: 'read_public',
  inputSchema: listRecipesInputSchema,
  execute: async (input) => {
    const pagination: PaginationQuery = {
      page: input.page ?? 1,
      pageSize: input.pageSize ?? 20,
    };
    const result = await spellService.listRecipes(
      {
        skillLine: input.skillLine,
        productQ: input.productQ,
        reagentItemId: input.reagentItemId,
        minSkill: input.minSkill,
        maxSkill: input.maxSkill,
        minItemLevel: input.minItemLevel,
      },
      pagination,
    );
    const items = result.items.map((row) => ({
      spellId: row.id,
      nameZh: row.name_zh,
      nameEn: row.name_en,
      rankZh: row.rank_zh,
      icon: row.icon,
      skillLineId: row.skill_line_id,
      skillLineNameZh: row.skill_line_name_zh ?? '',
      skillLineNameEn: row.skill_line_name_en ?? '',
      productItemId: row.product_item_id,
      productNameZh: row.product_name_zh,
      productNameEn: row.product_name_en,
      productCount: row.product_count,
      productQuality: row.product_quality,
      productItemLevel: row.product_item_level,
      reqSkillValue: row.req_skill_value,
      orangeLevel: row.orange_level,
      yellowLevel: row.yellow_level,
      greenLevel: row.green_level,
      grayLevel: row.gray_level,
      reagents: row.reagents,
      url: urlFor('item', row.product_item_id),
    }));
    return {
      output: {
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        hasMore: result.page * result.pageSize < result.total,
        items,
      },
      resultCount: items.length,
    };
  },
});

const getQuestTool = defineTool({
  name: 'get_quest',
  title: '任务详情与任务链',
  description:
    '按任务 id 返回正文 / 目标 / 起止 NPC 与物体 / 奖励明细 / 地图标记点；默认 includeChain=true 时一次展开完整前后置与互斥分支任务链 DAG（含 exclusiveGroup 标注）。',
  scope: 'read_public',
  inputSchema: getQuestInputSchema,
  execute: async (input) => {
    const quest = await questService.getQuestDetail(input.id);
    const includeChain = input.includeChain !== false;
    const output: Record<string, unknown> = {
      id: quest.id,
      titleZh: quest.titleZh,
      titleEn: quest.titleEn,
      questLevel: quest.questLevel,
      minLevel: quest.minLevel,
      questType: quest.questType,
      typeNameZh: quest.typeNameZh,
      side: quest.side,
      zoneOrSort: quest.zoneOrSort,
      zoneId: quest.zoneId,
      zoneNameZh: quest.zoneNameZh,
      zoneNameEn: quest.zoneNameEn,
      sortNameZh: quest.sortNameZh,
      isDaily: quest.isDaily,
      isWeekly: quest.isWeekly,
      isRepeatable: quest.isRepeatable,
      exclusiveGroup: quest.exclusiveGroup,
      excluded: quest.excluded,
      texts: quest.detail.text,
      objectives: quest.objectives.map((objective) => ({
        ...objective,
        ref: objective.ref
          ? { ...objective.ref, url: urlFor(objective.ref.entityType, objective.ref.id) }
          : null,
      })),
      requirements: quest.detail.requirements,
      rewards: {
        xp: quest.rewardXp,
        money: quest.rewardMoney,
        moneyAtQuestLevel: quest.detail.rewards.moneyAtQuestLevel,
        moneyMaxLevel: quest.detail.rewards.moneyMaxLevel,
        titleId: quest.detail.rewards.titleId,
        bonusTalents: quest.detail.rewards.bonusTalents,
        arenaPoints: quest.detail.rewards.arenaPoints,
        fixedItems: quest.rewardItems.map((item) => ({
          ...item,
          url: urlFor('item', item.id),
        })),
        choiceItems: quest.choiceItems.map((item) => ({
          ...item,
          url: urlFor('item', item.id),
        })),
        reputation: quest.detail.repRewards,
      },
      providedBy: quest.providedBy.map((ref) => ({
        ...ref,
        url: urlFor(ref.entityType, ref.id),
      })),
      providedItem: quest.providedItem
        ? { ...quest.providedItem, url: urlFor('item', quest.providedItem.id) }
        : null,
      turnedInBy: quest.turnedInBy.map((ref) => ({
        ...ref,
        url: urlFor(ref.entityType, ref.id),
      })),
      counterpart: quest.counterpart ? withQuestUrl(quest.counterpart) : null,
      poi: quest.detail.poi.map((poi) => ({
        objectiveIndex: poi.objectiveIndex,
        mapId: poi.mapId,
        zoneId: poi.zoneId,
        floor: poi.floor,
        priority: poi.priority,
        points: poi.points.map((point) => ({
          areaX: point.areaX,
          areaY: point.areaY,
          x: point.x,
          y: point.y,
        })),
      })),
      series: {
        prev: quest.series.prev.map(withQuestUrl),
        next: quest.series.next.map(withQuestUrl),
      },
      url: urlFor('quest', quest.id),
    };
    let chainCount = 1;
    if (includeChain) {
      const chain = await buildQuestChain(quest);
      output.chain = {
        nodes: chain.nodes,
        nodeCount: chain.nodes.length,
        truncated: chain.truncated,
      };
      chainCount = chain.nodes.length;
    }
    return { output, resultCount: chainCount };
  },
});

const listQuestsTool = defineTool({
  name: 'list_quests',
  title: '任务列表',
  description:
    '按关键词、区域、阵营、等级区间、任务类型（日常 / 地下城 / 团队等）、起始 NPC 或奖励物品多维筛选任务，返回精简列表与详情页 URL。',
  scope: 'read_public',
  inputSchema: listQuestsInputSchema,
  execute: async (input) => {
    const sideMap = { alliance: 1, horde: 2, both: 3 } as const;
    const query = questListQuerySchema.parse({
      q: input.q,
      zoneId: input.zoneId,
      side: input.side !== undefined ? sideMap[input.side] : undefined,
      minQuestLevel: input.minLevel,
      maxQuestLevel: input.maxLevel,
      typeName: input.questType,
      starterNpcId: input.starterNpcId,
      rewardItemId: input.rewardItemId,
      page: input.page,
      pageSize: input.pageSize,
    });
    const result = await questService.listQuests(query);
    const items = result.items.map(compactQuest);
    return {
      output: {
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        hasMore: result.page * result.pageSize < result.total,
        items,
      },
      resultCount: items.length,
    };
  },
});

const listMountsTool = defineTool({
  name: 'list_mounts',
  title: '坐骑列表',
  description:
    '按关键词、坐骑类型（陆地 / 飞行 / 水下 / 多人载具）与获取来源（掉落 / 商人 / 任务 / 成就 / 制造）筛选坐骑，返回名称、速度、类型与详情页 URL。',
  scope: 'read_public',
  inputSchema: listMountsInputSchema,
  execute: async (input) => {
    const query = mountListQuerySchema.parse({
      q: input.q,
      mountType: input.mountType,
      sourceType: input.sourceType,
      side: input.side,
      sort: input.sort,
      page: input.page,
      pageSize: input.pageSize,
    });
    const result = await spellService.listMounts(query);
    const items = result.items.map((mount: MountSummary) => ({
      spellId: mount.spellId,
      nameZh: mount.nameZh,
      nameEn: mount.nameEn,
      icon: mount.icon,
      mountType: mount.mountType,
      speedGround: mount.speedGround,
      speedFlying: mount.speedFlying,
      sourceMask: mount.sourceMask,
      side: mount.side,
      itemId: mount.itemId,
      itemNameZh: mount.itemNameZh,
      itemQuality: mount.itemQuality,
      creatureId: mount.creatureId,
      creatureNameZh: mount.creatureNameZh,
      url: urlFor('mount', mount.spellId),
    }));
    return {
      output: {
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        hasMore: result.page * result.pageSize < result.total,
        items,
      },
      resultCount: items.length,
    };
  },
});

const getMountTool = defineTool({
  name: 'get_mount',
  title: '坐骑一站式详情',
  description:
    '按 itemId 或 spellId（二选一必填）一站式聚合返回坐骑名称、类型、速度、召唤法术、对应物品与 Tooltip、关联生物模型以及完整获取途径列表与详情页 URL。',
  scope: 'read_public',
  inputSchema: getMountInputSchema,
  preCheck: (input) =>
    requireExactlyOneField(input, ['itemId', 'spellId'], 'itemId 与 spellId 必须且只能提供一个'),
  execute: async (input) => {
    let mount: MountSummary;
    if (input.itemId !== undefined) {
      mount = await spellService.getMountByCriteria({ itemId: input.itemId });
    } else if (input.spellId !== undefined) {
      mount = await spellService.getMountByCriteria({ spellId: input.spellId });
    } else {
      throw AppError.invalidParams('itemId 与 spellId 必须且只能提供一个');
    }
    const output: Record<string, unknown> = {
      mount: {
        spellId: mount.spellId,
        nameZh: mount.nameZh,
        nameEn: mount.nameEn,
        icon: mount.icon,
        mountType: mount.mountType,
        speedGround: mount.speedGround,
        speedFlying: mount.speedFlying,
        sourceMask: mount.sourceMask,
        side: mount.side,
        itemId: mount.itemId,
        itemNameZh: mount.itemNameZh,
        itemNameEn: mount.itemNameEn,
        itemQuality: mount.itemQuality,
        creatureId: mount.creatureId,
        creatureNameZh: mount.creatureNameZh,
      },
      url: urlFor('mount', mount.spellId),
    };
    if (mount.itemId !== null) {
      let itemDetail = null;
      try {
        itemDetail = await itemService.getItemDetail(mount.itemId);
      } catch (error) {
        if (!(error instanceof AppError && error.code === 'NOT_FOUND')) throw error;
      }
      if (itemDetail) {
        output.item = {
          ...compactItem(itemDetail),
          descriptionZh: itemDetail.descriptionZh,
          detail: itemDetail.detail,
          tooltipLines: tooltipService
            .buildItemTooltipPayload(itemDetail, peekSystemConfig().publicBaseUrl)
            .lines.map((line) => line.text),
        };
        const sources = await itemService.getItemSources(itemDetail.id, {
          page: 1,
          pageSize: MCP_LIMITS.sourcePerKindMax,
        });
        const items = await mapSources(sources.items);
        output.sources = {
          total: sources.total,
          hasMore: sources.total > items.length,
          items,
        };
      }
    }
    if (mount.creatureId !== null) {
      try {
        const npc = await npcService.getNpcDetail(mount.creatureId);
        output.creature = compactNpc(npc);
      } catch (error) {
        if (!(error instanceof AppError && error.code === 'NOT_FOUND')) throw error;
      }
    }
    return { output, resultCount: 1 };
  },
});

const getNpcTool = defineTool({
  name: 'get_npc',
  title: 'NPC 详情',
  description:
    '按 NPC id 返回等级 / 类型 / 阵营 / 职能标签 / 刷新区域等基础信息；include 可按需展开 drops（掉落）、sells（货架）、trains（训练）、quests（任务）、spells（施放法术）、spawns（刷新点地图百分比坐标）。',
  scope: 'read_public',
  inputSchema: getNpcInputSchema,
  execute: async (input, context) => {
    const include = new Set(input.include ?? []);
    const readFull = context.scope === 'read_full';
    const npc = await npcService.getNpcDetail(input.id);
    const output: Record<string, unknown> = {
      npc: {
        id: npc.id,
        nameZh: npc.nameZh,
        nameEn: npc.nameEn,
        subNameZh: npc.subNameZh,
        subNameEn: npc.subNameEn,
        icon: npc.icon,
        minLevel: npc.minLevel,
        maxLevel: npc.maxLevel,
        rankType: npc.rankType,
        creatureType: npc.creatureType,
        typeNameZh: npc.typeNameZh,
        familyId: npc.familyId,
        familyNameZh: npc.familyNameZh,
        factionId: npc.factionId,
        npcFlags: npc.npcFlags,
        npcFlagLabels: getNpcFlagLabels(npc.npcFlags, 'zh-CN'),
        zoneId: npc.zoneId,
        baseCreatureId: npc.baseCreatureId,
        difficultyIds: npc.difficultyIds,
        isBoss: npc.isBoss,
        side: npc.side,
        cuFlags: npc.cuFlags,
        detail: npc.detail,
      },
      spawnZones: npc.spawnZones,
      url: urlFor('npc', npc.id),
    };
    if (include.has('drops')) {
      const drops = await npcService.getNpcDrops(npc.id, {
        page: 1,
        pageSize: MCP_LIMITS.sourcePerKindMax,
      });
      output.drops = {
        total: drops.total,
        hasMore: drops.total > drops.items.length,
        items: drops.items.map((drop) => compactDrop(drop, readFull)),
      };
    }
    if (include.has('sells')) {
      const sells = await npcService.getNpcSells(npc.id, {
        page: 1,
        pageSize: MCP_LIMITS.sourcePerKindMax,
      });
      output.sells = {
        total: sells.total,
        hasMore: sells.total > sells.items.length,
        items: sells.items.map((sell) => ({
          itemId: sell.itemId,
          nameZh: sell.nameZh,
          nameEn: sell.nameEn,
          icon: sell.icon,
          quality: sell.quality,
          itemLevel: sell.itemLevel,
          buyPrice: sell.buyPrice,
          honorPoints: sell.honorPoints,
          arenaPoints: sell.arenaPoints,
          reqArenaRating: sell.reqArenaRating,
          reqItems: sell.reqItems,
          maxCount: sell.maxCount,
          incrTimeSec: sell.incrTimeSec,
          url: urlFor('item', sell.itemId),
        })),
      };
    }
    if (include.has('trains')) {
      const trains = await spellService.getNpcTrains(npc.id);
      output.trains = {
        trainerType: trains.trainerType,
        requirement: trains.requirement,
        greetingZh: trains.greetingZh,
        total: trains.spells.length,
        spells: trains.spells.slice(0, MCP_LIMITS.sourcePerKindMax).map(compactTrainerSpell),
      };
    }
    if (include.has('quests')) {
      const quests = await questService.getNpcQuests(npc.id);
      output.quests = {
        starts: quests.starts.slice(0, MCP_LIMITS.sourcePerKindMax).map(withQuestUrl),
        ends: quests.ends.slice(0, MCP_LIMITS.sourcePerKindMax).map(withQuestUrl),
        objectiveOf: quests.objectiveOf.slice(0, MCP_LIMITS.sourcePerKindMax).map(withQuestUrl),
      };
    }
    if (include.has('spells')) {
      const spells = await spellService.getNpcCastSpells(npc.id);
      output.spells = spells.slice(0, MCP_LIMITS.sourcePerKindMax).map(compactSpellRef);
    }
    if (include.has('spawns')) {
      const spawns = await npcService.getNpcSpawns(npc.id, {
        page: 1,
        pageSize: MCP_LIMITS.sourcePerKindMax,
      });
      output.spawns = {
        total: spawns.total,
        hasMore: spawns.total > spawns.items.length,
        items: spawns.items.map(compactSpawn),
      };
    }
    return { output, resultCount: 1 };
  },
});

const listNpcsTool = defineTool({
  name: 'list_npcs',
  title: 'NPC 列表',
  description:
    '按名称、区域 / 副本、等级、精英级别、生物类型 / 家族、阵营、是否 Boss 与 NPC 职能（商人 / 训练师 / 修理 / 飞行点 / 旅店老板等）筛选 NPC，返回精简列表与详情页 URL。',
  scope: 'read_public',
  inputSchema: listNpcsInputSchema,
  execute: async (input) => {
    const npcFlags = input.function !== undefined ? NPC_FUNCTION_MASKS[input.function] : undefined;
    const query = npcListQuerySchema.parse({
      q: input.q,
      zoneId: input.zoneId,
      type: input.type,
      family: input.family,
      rank: input.rank,
      minLevel: input.minLevel,
      maxLevel: input.maxLevel,
      isBoss: input.isBoss,
      side: input.side,
      npcFlags,
      sort: input.sort,
      page: input.page,
      pageSize: input.pageSize,
    });
    const result = await npcService.listNpcs(query);
    const items = result.items.map(compactNpc);
    return {
      output: {
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        hasMore: result.page * result.pageSize < result.total,
        items,
      },
      resultCount: items.length,
    };
  },
});

const getZoneTool = defineTool({
  name: 'get_zone',
  title: '区域 / 副本详情',
  description:
    '按 zoneId 或 mapId（二选一必填）取区域 / 副本详情：等级区间、资料片、楼层与地图贴图信息；include 可按需展开 bosses（副本 Boss 与关键掉落）与 quests（关联任务）。',
  scope: 'read_public',
  inputSchema: getZoneInputSchema,
  preCheck: (input) =>
    requireExactlyOneField(input, ['zoneId', 'mapId'], 'zoneId 与 mapId 必须且只能提供一个'),
  execute: async (input, context) => {
    let zoneId: number;
    if (input.zoneId !== undefined) {
      zoneId = input.zoneId;
    } else if (input.mapId !== undefined) {
      zoneId = await zoneService.getZoneIdByMapId(input.mapId);
    } else {
      throw AppError.invalidParams('zoneId 与 mapId 必须且只能提供一个');
    }
    const include = new Set(input.include ?? ['bosses', 'quests']);
    const readFull = context.scope === 'read_full';
    const zone = await zoneService.getZoneDetail(zoneId);
    const output: Record<string, unknown> = {
      zone: {
        id: zone.id,
        nameZh: zone.nameZh,
        nameEn: zone.nameEn,
        parentId: zone.parentId,
        parentNameZh: zone.parentNameZh,
        parentNameEn: zone.parentNameEn,
        mapId: zone.mapId,
        mapNameZh: zone.mapNameZh,
        zoneType: zone.zoneType,
        continentId: zone.continentId,
        minLevel: zone.minLevel,
        maxLevel: zone.maxLevel,
        floorCount: zone.floorCount,
        expansion: zone.expansion,
        childCount: zone.childCount,
        hasMapTexture: zone.detail.hasMapTexture,
        worldMapAreaIds: zone.detail.worldMapAreaIds,
        bounds: zone.detail.bounds,
        floorBounds: zone.detail.floorBounds,
        url: urlFor('zone', zone.id),
      },
    };
    let bosses: ZoneCreature[] | null = null;
    if (include.has('bosses') || include.has('drops')) {
      bosses = await zoneService.getZoneBosses(zone.id, include.has('drops') ? 5 : 10);
    }
    if (include.has('bosses') && bosses) {
      output.bosses = bosses.map((boss) => ({
        id: boss.id,
        nameZh: boss.nameZh,
        nameEn: boss.nameEn,
        subNameZh: boss.subNameZh,
        minLevel: boss.minLevel,
        maxLevel: boss.maxLevel,
        rankType: boss.rankType,
        isBoss: boss.isBoss,
        spawnCount: boss.spawnCount,
        url: urlFor('npc', boss.id),
      }));
    }
    if (include.has('drops') && bosses) {
      output.drops = await Promise.all(
        bosses.map(async (boss) => {
          const table = await lootService.getLootTable(
            'creature',
            boss.id,
            {},
            { page: 1, pageSize: 5 },
          );
          return {
            npcId: boss.id,
            nameZh: boss.nameZh,
            total: table.total,
            items: table.items.map((row) => compactLootTableRow(row, readFull)),
          };
        }),
      );
    }
    if (include.has('quests')) {
      const quests = await questService.listQuests(
        questListQuerySchema.parse({ zoneId: zone.id, page: 1, pageSize: 20 }),
      );
      output.quests = {
        total: quests.total,
        hasMore: quests.total > quests.items.length,
        items: quests.items.map(compactQuest),
      };
    }
    return { output, resultCount: 1 };
  },
});

const getLootTableTool = defineTool({
  name: 'get_loot_table',
  title: '掉落表查询',
  description:
    '按 (lootType, sourceId, difficulty?) 直接查询递归展开后的完整精确掉落表，支持按最低品质与最低掉率过滤分页；read_full 令牌额外返回 lootMode 与 referenceChain。',
  scope: 'read_public',
  inputSchema: getLootTableInputSchema,
  execute: async (input, context) => {
    const readFull = context.scope === 'read_full';
    const pagination: PaginationQuery = {
      page: input.page ?? 1,
      pageSize: input.pageSize ?? MCP_LIMITS.lootPageDefault,
    };
    const result = await lootService.getLootTable(
      input.lootType,
      input.sourceId,
      {
        difficultyTag: input.difficulty,
        minQuality: input.minQuality,
        minChance: input.minChance,
      },
      pagination,
    );
    const items = result.items.map((row) => compactLootTableRow(row, readFull));
    const sourceEntity: Partial<Record<string, EntityType>> = {
      creature: 'npc',
      gameobject: 'object',
      item: 'item',
      spell: 'spell',
      fishing: 'zone',
    };
    const sourceType = sourceEntity[result.source.lootType];
    return {
      output: {
        source: {
          lootType: result.source.lootType,
          sourceId: result.source.sourceId,
          nameZh: result.source.nameZh,
          nameEn: result.source.nameEn,
          url: sourceType ? urlFor(sourceType, result.source.sourceId) : null,
        },
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        hasMore: result.page * result.pageSize < result.total,
        items,
      },
      resultCount: items.length,
    };
  },
});

const getSpellTool = defineTool({
  name: 'get_spell',
  title: '法术详情',
  description:
    '按法术 id 返回已解析中文描述、施法 / 冷却 / 消耗 / 持续 / 射程、Effect 1–3 明细、施法材料，以及触发物品、教学 / 触发法术、施放 NPC、训练师与天赋关联摘要。',
  scope: 'read_public',
  inputSchema: getSpellInputSchema,
  execute: async (input) => {
    const spell = await spellService.getSpellDetail(input.id);
    const related = await spellService.getSpellRelated(input.id);
    const cap = MCP_LIMITS.sourcePerKindMax;
    return {
      output: {
        spell: {
          id: spell.id,
          nameZh: spell.nameZh,
          nameEn: spell.nameEn,
          rankZh: spell.rankZh,
          icon: spell.icon,
          categoryType: spell.categoryType,
          schoolMask: spell.schoolMask,
          mechanic: spell.mechanic,
          dispelType: spell.dispelType,
          spellLevel: spell.spellLevel,
          classMask: spell.classMask,
          skillLineId: spell.skillLineId,
          castTimeMs: spell.castTimeMs,
          cooldownMs: spell.cooldownMs,
          durationMs: spell.durationMs,
          isMount: spell.isMount,
          trainingCost: spell.trainingCost,
          cuFlags: spell.cuFlags,
          descriptionRawZh: spell.descriptionRawZh,
          descriptionParsedZh: spell.descriptionParsedZh,
          auraParsedZh: spell.auraParsedZh,
          detail: spell.detail,
          effects: spell.effects,
          reagents: spell.reagents,
        },
        related: {
          triggeredByItems: related.triggeredByItems.slice(0, cap).map((item) => ({
            ...item,
            url: urlFor('item', item.id),
          })),
          taughtByItems: related.taughtByItems.map((item) => ({
            ...item,
            url: urlFor('item', item.id),
          })),
          taughtBySpells: related.taughtBySpells.slice(0, cap).map(compactSpellRef),
          teaches: related.teaches.map(compactSpellRef),
          triggers: related.triggers.map(compactSpellRef),
          triggeredBy: related.triggeredBy.slice(0, cap).map(compactSpellRef),
          castByNpcs: related.castByNpcs.slice(0, cap).map((npc) => ({
            ...npc,
            url: urlFor('npc', npc.id),
          })),
          taughtByTrainers: related.taughtByTrainers.map((trainer) => ({
            ...trainer,
            url: urlFor('npc', trainer.id),
          })),
          talent: related.talent,
        },
        url: urlFor('spell', spell.id),
      },
      resultCount: 1,
    };
  },
});

const getObjectTool = defineTool({
  name: 'get_object',
  title: '物体详情',
  description:
    '按物体 id 返回对象类型、技能需求与模板细节；默认展开 loot（掉落表）与 spawns（刷新点地图百分比坐标，最多 30 条）。',
  scope: 'read_public',
  inputSchema: getObjectInputSchema,
  execute: async (input, context) => {
    const include = new Set(input.include ?? ['loot', 'spawns']);
    const readFull = context.scope === 'read_full';
    const object: ObjectDetail = await objectService.getObjectDetail(input.id);
    const output: Record<string, unknown> = {
      object: {
        id: object.id,
        nameZh: object.nameZh,
        nameEn: object.nameEn,
        objectType: object.objectType,
        displayId: object.displayId,
        reqSkillId: object.reqSkillId,
        reqSkillValue: object.reqSkillValue,
        zoneId: object.zoneId,
        zoneNameZh: object.zoneNameZh,
        zoneNameEn: object.zoneNameEn,
        cuFlags: object.cuFlags,
        detail: object.detail,
      },
      url: urlFor('object', object.id),
    };
    if (include.has('loot')) {
      const loot = await objectService.getObjectLoot(object.id, {
        page: 1,
        pageSize: MCP_LIMITS.sourcePerKindMax,
      });
      output.loot = {
        total: loot.total,
        hasMore: loot.total > loot.items.length,
        items: loot.items.map((drop) => compactDrop(drop, readFull)),
      };
    }
    if (include.has('spawns')) {
      const spawns = await objectService.getObjectSpawns(object.id, {
        page: 1,
        pageSize: MCP_LIMITS.sourcePerKindMax,
      });
      output.spawns = {
        total: spawns.total,
        hasMore: spawns.total > spawns.items.length,
        items: spawns.items.map(compactSpawn),
      };
    }
    return { output, resultCount: 1 };
  },
});

const getAchievementTool = defineTool({
  name: 'get_achievement',
  title: '成就详情',
  description: '按成就 id 返回分类、点数、阵营、Criteria 达成条件列表、前置成就与奖励文本。',
  scope: 'read_public',
  inputSchema: getAchievementInputSchema,
  execute: async (input) => {
    const achievement = await dictService.getAchievementDetail(input.id);
    return {
      output: { ...achievement, url: urlFor('achievement', achievement.id) },
      resultCount: 1,
    };
  },
});

const getSyncStatusTool = defineTool({
  name: 'get_sync_status',
  title: '同步状态',
  description:
    '返回当前 wowdb_sys_sync_runs 最新同步版本号、完成时间、各实体总数与源 acore_world 更新锚点（需要 read_full 作用域）。',
  scope: 'read_full',
  inputSchema: getSyncStatusInputSchema,
  execute: async () => {
    const status = await siteService.getSyncStatus();
    return { output: status, resultCount: null };
  },
});

export const MCP_TOOL_DEFINITIONS: readonly AnyMcpToolDefinition[] = [
  searchDatabaseTool,
  getItemTool,
  listItemsTool,
  getItemSourcesTool,
  getItemSetTool,
  listRecipesTool,
  getQuestTool,
  listQuestsTool,
  listMountsTool,
  getMountTool,
  getNpcTool,
  listNpcsTool,
  getZoneTool,
  getLootTableTool,
  getSpellTool,
  getObjectTool,
  getAchievementTool,
  getSyncStatusTool,
];

export const MCP_TOOL_BY_NAME: ReadonlyMap<string, AnyMcpToolDefinition> = new Map(
  MCP_TOOL_DEFINITIONS.map((definition) => [definition.name, definition]),
);

export type { McpToolContext, McpToolResult };
