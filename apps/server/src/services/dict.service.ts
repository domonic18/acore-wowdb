import type {
  AchievementCategory,
  AchievementDetail,
  AchievementListQuery,
  AchievementSummary,
  CategoryCount,
  CurrencyDetail,
  CurrencyListQuery,
  EventDetail,
  EventListQuery,
  FactionDetail,
  FactionListQuery,
  ItemSetDetail,
  ItemSetForItem,
  ItemSetListQuery,
  PaginatedResult,
  SkillDetail,
  SkillListQuery,
  TitleDetail,
  TitleListQuery,
} from '@acore-wowdb/shared';

import { AppError } from '../errors/app-error.js';
import * as achievementRepo from '../repositories/achievement.repo.js';
import type {
  AchievementCategoryRow,
  AchievementDetailParts,
} from '../repositories/achievement.repo.js';
import * as currencyRepo from '../repositories/currency.repo.js';
import * as eventRepo from '../repositories/event.repo.js';
import * as factionRepo from '../repositories/faction.repo.js';
import type { FactionDetailRow } from '../repositories/faction.repo.js';
import * as itemSetRepo from '../repositories/item-set.repo.js';
import * as skillRepo from '../repositories/skill.repo.js';
import * as titleRepo from '../repositories/title.repo.js';
import { getOrSetCached } from './cache.service.js';
import { getItemDetail } from './item.service.js';

// ------------------------------------------------------------
// 套装
// ------------------------------------------------------------

export async function listItemSets(query: ItemSetListQuery) {
  return itemSetRepo.listItemSets(query);
}

export async function getItemSetDetail(id: number): Promise<ItemSetDetail> {
  const detail = await getOrSetCached(`item-set:${id}`, async () => {
    const row = await itemSetRepo.findItemSetById(id);
    return row ? itemSetRepo.toItemSetDetail(row) : null;
  });
  if (!detail) {
    throw AppError.notFound(`套装 ${id} 不存在`);
  }
  return detail;
}

/** 物品所属套装：物品行 item_set_id 优先，缺失时按套装部件清单兜底反查；不属于任何套装返回 null */
export async function getItemSetForItem(itemId: number): Promise<ItemSetForItem> {
  const item = await getItemDetail(itemId);
  const itemSet = await getOrSetCached(`item:${itemId}:item-set`, async () => {
    const ownRow =
      (item.itemSetId ?? 0) > 0 ? await itemSetRepo.findItemSetById(item.itemSetId ?? 0) : null;
    const row = ownRow ?? (await itemSetRepo.findItemSetContainingItem(itemId));
    return row ? itemSetRepo.toItemSetDetail(row) : null;
  });
  return { itemSet: itemSet ?? null };
}

// ------------------------------------------------------------
// 成就
// ------------------------------------------------------------

export async function listAchievements(
  query: AchievementListQuery,
): Promise<PaginatedResult<AchievementSummary>> {
  return achievementRepo.listAchievements(query);
}

export function assembleAchievementDetail(parts: AchievementDetailParts): AchievementDetail {
  return {
    ...achievementRepo.toAchievementSummary(parts.row),
    prevAchievement: parts.prev,
    criteria: [...parts.criteria],
    detail: achievementRepo.parseAchievementDetailJson(parts.row),
  };
}

export async function getAchievementDetail(id: number): Promise<AchievementDetail> {
  const detail = await getOrSetCached(`achievement:${id}`, async () => {
    const parts = await achievementRepo.findAchievementDetailParts(id);
    return parts ? assembleAchievementDetail(parts) : null;
  });
  if (!detail) {
    throw AppError.notFound(`成就 ${id} 不存在`);
  }
  return detail;
}

/** 分类树：根分类的 count 沿 categories.parent_id 累加全部直属子分类的可见成就数 */
export function buildAchievementCategories(
  categories: readonly AchievementCategoryRow[],
  visibleCounts: ReadonlyMap<number, number>,
): AchievementCategory[] {
  const totals = new Map<number, number>();
  for (const category of categories) {
    const own = visibleCounts.get(category.id) ?? 0;
    totals.set(category.id, own);
    if (category.parent_id !== null) {
      totals.set(category.parent_id, (totals.get(category.parent_id) ?? 0) + own);
    }
  }
  return categories.map((category) => ({
    id: category.id,
    parentId: category.parent_id,
    nameZh: category.name_zh,
    nameEn: category.name_en,
    uiOrder: category.ui_order,
    count: totals.get(category.id) ?? 0,
  }));
}

export async function getAchievementCategories(): Promise<AchievementCategory[]> {
  const categories = await getOrSetCached('achievement-categories', async () => {
    const [rows, counts] = await Promise.all([
      achievementRepo.findAchievementCategories(),
      achievementRepo.countVisibleAchievementsByCategory(),
    ]);
    return buildAchievementCategories(rows, counts);
  });
  return categories ?? [];
}

// ------------------------------------------------------------
// 阵营
// ------------------------------------------------------------

export async function listFactions(query: FactionListQuery) {
  return factionRepo.listFactions(query);
}

export function assembleFactionDetail(row: FactionDetailRow): FactionDetail {
  return {
    ...factionRepo.toFactionSummary(row),
    descriptionZh: row.description_zh,
    detail: factionRepo.parseFactionDetailJson(row),
  };
}

export async function getFactionDetail(id: number): Promise<FactionDetail> {
  const detail = await getOrSetCached(`faction:${id}`, async () => {
    const row = await factionRepo.findFactionDetailRow(id);
    return row ? assembleFactionDetail(row) : null;
  });
  if (!detail) {
    throw AppError.notFound(`阵营 ${id} 不存在`);
  }
  return detail;
}

// ------------------------------------------------------------
// 专业
// ------------------------------------------------------------

export async function listSkills(query: SkillListQuery) {
  return skillRepo.listSkills(query);
}

export async function getSkillCategories(): Promise<CategoryCount[]> {
  const categories = await getOrSetCached('skill-categories', skillRepo.findSkillCategories);
  return categories ?? [];
}

export async function getSkillDetail(id: number): Promise<SkillDetail> {
  const detail = await getOrSetCached(`skill:${id}`, async () => {
    const row = await skillRepo.findSkillLineById(id);
    return row ? skillRepo.toSkillDetail(row) : null;
  });
  if (!detail) {
    throw AppError.notFound(`专业 ${id} 不存在`);
  }
  return detail;
}

// ------------------------------------------------------------
// 事件
// ------------------------------------------------------------

export async function listEvents(query: EventListQuery) {
  return eventRepo.listEvents(query);
}

export async function getEventDetail(id: number): Promise<EventDetail> {
  const detail = await getOrSetCached(`event:${id}`, async () => {
    const row = await eventRepo.findEventById(id);
    return row ? eventRepo.toEventSummary(row) : null;
  });
  if (!detail) {
    throw AppError.notFound(`事件 ${id} 不存在`);
  }
  return detail;
}

// ------------------------------------------------------------
// 头衔
// ------------------------------------------------------------

export async function listTitles(query: TitleListQuery) {
  return titleRepo.listTitles(query);
}

export async function getTitleDetail(id: number): Promise<TitleDetail> {
  const detail = await getOrSetCached(`title:${id}`, async () => {
    const row = await titleRepo.findTitleById(id);
    return row ? titleRepo.toTitleDetail(row) : null;
  });
  if (!detail) {
    throw AppError.notFound(`头衔 ${id} 不存在`);
  }
  return detail;
}

// ------------------------------------------------------------
// 货币
// ------------------------------------------------------------

export async function listCurrencies(query: CurrencyListQuery) {
  return currencyRepo.listCurrencies(query);
}

export async function getCurrencyCategories(): Promise<CategoryCount[]> {
  const categories = await getOrSetCached(
    'currency-categories',
    currencyRepo.findCurrencyCategories,
  );
  return categories ?? [];
}

export async function getCurrencyDetail(id: number): Promise<CurrencyDetail> {
  const detail = await getOrSetCached(`currency:${id}`, async () => {
    const row = await currencyRepo.findCurrencyById(id);
    return row ? currencyRepo.toCurrencySummary(row) : null;
  });
  if (!detail) {
    throw AppError.notFound(`货币 ${id} 不存在`);
  }
  return detail;
}
