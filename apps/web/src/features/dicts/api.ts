import type {
  AchievementCategoryList,
  AchievementDetail,
  AchievementListQuery,
  AchievementSummary,
  CategoryCountList,
  CurrencyDetail,
  CurrencyListQuery,
  CurrencySummary,
  EventDetail,
  EventListQuery,
  EventSummary,
  FactionDetail,
  FactionListQuery,
  FactionSummary,
  ItemSetDetail,
  ItemSetListQuery,
  ItemSetSummary,
  PaginatedResult,
  SkillDetail,
  SkillListQuery,
  SkillSummary,
  TitleDetail,
  TitleListQuery,
  TitleSummary,
} from '@acore-wowdb/shared';

import { apiGet } from '../../lib/api';

export type ItemSetListParams = Partial<ItemSetListQuery>;
export type AchievementListParams = Partial<AchievementListQuery>;
export type FactionListParams = Partial<FactionListQuery>;
export type SkillListParams = Partial<SkillListQuery>;
export type EventListParams = Partial<EventListQuery>;
export type TitleListParams = Partial<TitleListQuery>;
export type CurrencyListParams = Partial<CurrencyListQuery>;

// ------------------------------------------------------------
// 套装
// ------------------------------------------------------------

export function fetchItemSets(
  params: ItemSetListParams = {},
): Promise<PaginatedResult<ItemSetSummary>> {
  return apiGet<PaginatedResult<ItemSetSummary>>('/item-sets', {
    q: params.q,
    class: params.class,
    setType: params.setType,
    sort: params.sort,
    page: params.page,
    pageSize: params.pageSize,
  });
}

export function fetchItemSetDetail(id: number): Promise<ItemSetDetail> {
  return apiGet<ItemSetDetail>(`/item-sets/${id}`);
}

// ------------------------------------------------------------
// 成就
// ------------------------------------------------------------

export function fetchAchievements(
  params: AchievementListParams = {},
): Promise<PaginatedResult<AchievementSummary>> {
  return apiGet<PaginatedResult<AchievementSummary>>('/achievements', {
    q: params.q,
    category: params.category,
    side: params.side,
    sort: params.sort,
    page: params.page,
    pageSize: params.pageSize,
  });
}

export function fetchAchievementCategories(): Promise<AchievementCategoryList> {
  return apiGet<AchievementCategoryList>('/achievements/categories');
}

export function fetchAchievementDetail(id: number): Promise<AchievementDetail> {
  return apiGet<AchievementDetail>(`/achievements/${id}`);
}

// ------------------------------------------------------------
// 阵营
// ------------------------------------------------------------

export function fetchFactions(
  params: FactionListParams = {},
): Promise<PaginatedResult<FactionSummary>> {
  return apiGet<PaginatedResult<FactionSummary>>('/factions', {
    q: params.q,
    side: params.side,
    parentFactionId: params.parentFactionId,
    sort: params.sort,
    page: params.page,
    pageSize: params.pageSize,
  });
}

export function fetchFactionDetail(id: number): Promise<FactionDetail> {
  return apiGet<FactionDetail>(`/factions/${id}`);
}

// ------------------------------------------------------------
// 专业
// ------------------------------------------------------------

export function fetchSkills(params: SkillListParams = {}): Promise<PaginatedResult<SkillSummary>> {
  return apiGet<PaginatedResult<SkillSummary>>('/skills', {
    q: params.q,
    category: params.category,
    sort: params.sort,
    page: params.page,
    pageSize: params.pageSize,
  });
}

export function fetchSkillCategories(): Promise<CategoryCountList> {
  return apiGet<CategoryCountList>('/skills/categories');
}

export function fetchSkillDetail(id: number): Promise<SkillDetail> {
  return apiGet<SkillDetail>(`/skills/${id}`);
}

// ------------------------------------------------------------
// 事件
// ------------------------------------------------------------

export function fetchEvents(params: EventListParams = {}): Promise<PaginatedResult<EventSummary>> {
  return apiGet<PaginatedResult<EventSummary>>('/events', {
    q: params.q,
    page: params.page,
    pageSize: params.pageSize,
  });
}

export function fetchEventDetail(id: number): Promise<EventDetail> {
  return apiGet<EventDetail>(`/events/${id}`);
}

// ------------------------------------------------------------
// 头衔
// ------------------------------------------------------------

export function fetchTitles(params: TitleListParams = {}): Promise<PaginatedResult<TitleSummary>> {
  return apiGet<PaginatedResult<TitleSummary>>('/titles', {
    q: params.q,
    side: params.side,
    page: params.page,
    pageSize: params.pageSize,
  });
}

export function fetchTitleDetail(id: number): Promise<TitleDetail> {
  return apiGet<TitleDetail>(`/titles/${id}`);
}

// ------------------------------------------------------------
// 货币
// ------------------------------------------------------------

export function fetchCurrencies(
  params: CurrencyListParams = {},
): Promise<PaginatedResult<CurrencySummary>> {
  return apiGet<PaginatedResult<CurrencySummary>>('/currencies', {
    q: params.q,
    category: params.category,
    page: params.page,
    pageSize: params.pageSize,
  });
}

export function fetchCurrencyCategories(): Promise<CategoryCountList> {
  return apiGet<CategoryCountList>('/currencies/categories');
}

export function fetchCurrencyDetail(id: number): Promise<CurrencyDetail> {
  return apiGet<CurrencyDetail>(`/currencies/${id}`);
}
