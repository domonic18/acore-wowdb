import { useQuery } from '@tanstack/react-query';

import { fetchQuestCategories, fetchQuestDetail, fetchQuests, type QuestListParams } from './api';

export function useQuests(params: QuestListParams) {
  return useQuery({
    queryKey: ['quests', params],
    queryFn: () => fetchQuests(params),
  });
}

export function useQuestCategories() {
  return useQuery({
    queryKey: ['quest-categories'],
    queryFn: () => fetchQuestCategories(),
    staleTime: 10 * 60 * 1000,
  });
}

export function useQuestDetail(id: number) {
  return useQuery({
    queryKey: ['quest', id],
    queryFn: () => fetchQuestDetail(id),
    enabled: Number.isInteger(id) && id > 0,
  });
}
