import { useQuery } from '@tanstack/react-query';

import {
  fetchAchievementCategories,
  fetchAchievementDetail,
  fetchAchievements,
  fetchCurrencyCategories,
  fetchCurrencyDetail,
  fetchCurrencies,
  fetchEventDetail,
  fetchEvents,
  fetchFactionDetail,
  fetchFactions,
  fetchItemSetDetail,
  fetchItemSets,
  fetchSkillCategories,
  fetchSkillDetail,
  fetchSkills,
  fetchTitleDetail,
  fetchTitles,
  type AchievementListParams,
  type CurrencyListParams,
  type EventListParams,
  type FactionListParams,
  type ItemSetListParams,
  type SkillListParams,
  type TitleListParams,
} from './api';

const isEnabled = (id: number) => Number.isInteger(id) && id > 0;

export function useItemSets(params: ItemSetListParams) {
  return useQuery({ queryKey: ['item-sets', params], queryFn: () => fetchItemSets(params) });
}

export function useItemSetDetail(id: number) {
  return useQuery({
    queryKey: ['item-set', id],
    queryFn: () => fetchItemSetDetail(id),
    enabled: isEnabled(id),
  });
}

export function useAchievements(params: AchievementListParams) {
  return useQuery({
    queryKey: ['achievements', params],
    queryFn: () => fetchAchievements(params),
  });
}

export function useAchievementCategories() {
  return useQuery({
    queryKey: ['achievement-categories'],
    queryFn: fetchAchievementCategories,
    staleTime: 5 * 60_000,
  });
}

export function useAchievementDetail(id: number) {
  return useQuery({
    queryKey: ['achievement', id],
    queryFn: () => fetchAchievementDetail(id),
    enabled: isEnabled(id),
  });
}

export function useFactions(params: FactionListParams) {
  return useQuery({ queryKey: ['factions', params], queryFn: () => fetchFactions(params) });
}

export function useFactionDetail(id: number) {
  return useQuery({
    queryKey: ['faction', id],
    queryFn: () => fetchFactionDetail(id),
    enabled: isEnabled(id),
  });
}

export function useSkills(params: SkillListParams) {
  return useQuery({ queryKey: ['skills', params], queryFn: () => fetchSkills(params) });
}

export function useSkillCategories() {
  return useQuery({
    queryKey: ['skill-categories'],
    queryFn: fetchSkillCategories,
    staleTime: 5 * 60_000,
  });
}

export function useSkillDetail(id: number) {
  return useQuery({
    queryKey: ['skill', id],
    queryFn: () => fetchSkillDetail(id),
    enabled: isEnabled(id),
  });
}

export function useEvents(params: EventListParams) {
  return useQuery({ queryKey: ['events', params], queryFn: () => fetchEvents(params) });
}

export function useEventDetail(id: number) {
  return useQuery({
    queryKey: ['event', id],
    queryFn: () => fetchEventDetail(id),
    enabled: isEnabled(id),
  });
}

export function useTitles(params: TitleListParams) {
  return useQuery({ queryKey: ['titles', params], queryFn: () => fetchTitles(params) });
}

export function useTitleDetail(id: number) {
  return useQuery({
    queryKey: ['title', id],
    queryFn: () => fetchTitleDetail(id),
    enabled: isEnabled(id),
  });
}

export function useCurrencies(params: CurrencyListParams) {
  return useQuery({
    queryKey: ['currencies', params],
    queryFn: () => fetchCurrencies(params),
  });
}

export function useCurrencyCategories() {
  return useQuery({
    queryKey: ['currency-categories'],
    queryFn: fetchCurrencyCategories,
    staleTime: 5 * 60_000,
  });
}

export function useCurrencyDetail(id: number) {
  return useQuery({
    queryKey: ['currency', id],
    queryFn: () => fetchCurrencyDetail(id),
    enabled: isEnabled(id),
  });
}
