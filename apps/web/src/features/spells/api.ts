import type {
  PaginatedResult,
  SpellDetail,
  SpellListQuery,
  SpellRelated,
  SpellSummary,
} from '@acore-wowdb/shared';

import { apiGet } from '../../lib/api';

export type SpellListParams = Partial<SpellListQuery>;

export function fetchSpells(params: SpellListParams = {}): Promise<PaginatedResult<SpellSummary>> {
  return apiGet<PaginatedResult<SpellSummary>>('/spells', {
    q: params.q,
    school: params.school,
    class: params.class,
    category: params.category,
    mechanic: params.mechanic,
    dispel: params.dispel,
    minLevel: params.minLevel,
    maxLevel: params.maxLevel,
    skillLineId: params.skillLineId,
    glyphType: params.glyphType,
    sort: params.sort,
    page: params.page,
    pageSize: params.pageSize,
  });
}

export function fetchSpellDetail(id: number): Promise<SpellDetail> {
  return apiGet<SpellDetail>(`/spells/${id}`);
}

export function fetchSpellRelated(id: number): Promise<SpellRelated> {
  return apiGet<SpellRelated>(`/spells/${id}/related`);
}
