import type {
  PaginatedResult,
  QuestCategoryList,
  QuestDetail,
  QuestListQuery,
  QuestSummary,
} from '@acore-wowdb/shared';

import { apiGet } from '../../lib/api';

export type QuestListParams = Partial<QuestListQuery>;

export function fetchQuests(params: QuestListParams = {}): Promise<PaginatedResult<QuestSummary>> {
  return apiGet<PaginatedResult<QuestSummary>>('/quests', {
    q: params.q,
    category: params.category,
    zoneId: params.zoneId,
    side: params.side,
    type: params.type,
    minQuestLevel: params.minQuestLevel,
    maxQuestLevel: params.maxQuestLevel,
    sort: params.sort,
    page: params.page,
    pageSize: params.pageSize,
  });
}

export function fetchQuestCategories(): Promise<QuestCategoryList> {
  return apiGet<QuestCategoryList>('/quests/categories');
}

export function fetchQuestDetail(id: number): Promise<QuestDetail> {
  return apiGet<QuestDetail>(`/quests/${id}`);
}
