import { useQuery } from '@tanstack/react-query';

import { fetchSpellDetail, fetchSpellRelated, fetchSpells, type SpellListParams } from './api';

export function useSpells(params: SpellListParams) {
  return useQuery({
    queryKey: ['spells', params],
    queryFn: () => fetchSpells(params),
  });
}

export function useSpellDetail(id: number) {
  return useQuery({
    queryKey: ['spell', id],
    queryFn: () => fetchSpellDetail(id),
    enabled: Number.isInteger(id) && id > 0,
  });
}

export function useSpellRelated(id: number) {
  return useQuery({
    queryKey: ['spell-related', id],
    queryFn: () => fetchSpellRelated(id),
    enabled: Number.isInteger(id) && id > 0,
  });
}
