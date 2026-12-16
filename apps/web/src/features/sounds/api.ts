import type {
  PaginatedResult,
  SoundDetail,
  SoundListQuery,
  SoundSummary,
} from '@acore-wowdb/shared';

import { apiGet } from '../../lib/api';

export type SoundListParams = Partial<SoundListQuery>;

export function fetchSounds(params: SoundListParams = {}): Promise<PaginatedResult<SoundSummary>> {
  return apiGet<PaginatedResult<SoundSummary>>('/sounds', {
    q: params.q,
    type: params.type,
    sort: params.sort,
    page: params.page,
    pageSize: params.pageSize,
  });
}

export function fetchSoundDetail(id: number): Promise<SoundDetail> {
  return apiGet<SoundDetail>(`/sounds/${id}`);
}
